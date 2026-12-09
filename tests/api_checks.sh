#!/usr/bin/env bash
set -u

BASE_URL="${BASE_URL:-http://localhost:8000}"
BASE_URL="${BASE_URL%/}"

PASS_COUNT=0
FAIL_COUNT=0
TOTAL_COUNT=0

TMP_BODY="$(mktemp)"
trap 'rm -f "$TMP_BODY"' EXIT

report_result() {
  local ok="$1"
  local name="$2"
  local detail="$3"
  TOTAL_COUNT=$((TOTAL_COUNT + 1))
  if [ "$ok" -eq 1 ]; then
    PASS_COUNT=$((PASS_COUNT + 1))
    printf '[PASS] %s (%s)\n' "$name" "$detail"
  else
    FAIL_COUNT=$((FAIL_COUNT + 1))
    printf '[FAIL] %s (%s)\n' "$name" "$detail"
  fi
}

check_http() {
  local name="$1"
  local method="$2"
  local path="$3"
  local expected_status="$4"
  local body_data="${5:-}"
  local extra_header="${6:-}"

  local -a curl_args=(-s -o "$TMP_BODY" -w "%{http_code}" -X "$method")
  if [ -n "$extra_header" ]; then
    curl_args+=(-H "$extra_header")
  fi
  if [ -n "$body_data" ]; then
    curl_args+=(-H "Content-Type: application/json" -d "$body_data")
  fi

  local status
  status="$(curl "${curl_args[@]}" "${BASE_URL}${path}" || printf '000')"

  if [ "$status" = "$expected_status" ]; then
    report_result 1 "$name" "HTTP ${status}"
    return 0
  else
    report_result 0 "$name" "expected HTTP ${expected_status}, got HTTP ${status}"
    return 1
  fi
}

# 1. GET /api/spots.php -> 200 & status=success
STATUS_1="$(curl -s -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/spots.php" || printf '000')"
if [ "$STATUS_1" = "200" ] && grep -Eq '"status"[[:space:]]*:[[:space:]]*"success"' "$TMP_BODY"; then
  report_result 1 "GET /api/spots.php (通常応答)" "HTTP ${STATUS_1}, status=success"
else
  report_result 0 "GET /api/spots.php (通常応答)" "HTTP ${STATUS_1}, unexpected body"
fi

# 2. GET /api/get_quizzes.php (パラメータなし) -> 400
check_http "GET /api/get_quizzes.php (パラメータなし)" "GET" "/api/get_quizzes.php" "400" || true

# 3. GET /api/get_quizzes.php?spot_id=1 -> 200 & 2件
STATUS_3="$(curl -s -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/get_quizzes.php?spot_id=1" || printf '000')"
Q_COUNT="$(grep -o '"question_text"' "$TMP_BODY" | wc -l | tr -d ' ')"
if [ "$STATUS_3" = "200" ] && [ "$Q_COUNT" = "2" ]; then
  report_result 1 "GET /api/get_quizzes.php?spot_id=1 (2件取得)" "HTTP ${STATUS_3}, count=${Q_COUNT}"
else
  report_result 0 "GET /api/get_quizzes.php?spot_id=1 (2件取得)" "HTTP ${STATUS_3}, count=${Q_COUNT}"
fi

# 4. POST /api/save_quiz_result.php (不正JSON) -> 400
check_http "POST /api/save_quiz_result.php (不正JSON)" "POST" "/api/save_quiz_result.php" "400" '{invalid' || true

# 5. POST /api/save_quiz_result.php (座標なし) -> 400
check_http "POST /api/save_quiz_result.php (座標なし)" "POST" "/api/save_quiz_result.php" "400" '{"spot_id":1,"answers":[]}' || true

# 6. POST /api/save_quiz_result.php (半径外座標) -> 403
check_http "POST /api/save_quiz_result.php (半径外座標)" "POST" "/api/save_quiz_result.php" "403" '{"spot_id":1,"lat":35.6812,"lng":139.7671,"answers":[]}' || true

# 7. GET /api/stats.php (未ログイン) -> 401
check_http "GET /api/stats.php (未ログイン)" "GET" "/api/stats.php" "401" || true

# 8. POST /api/update_profile.php (未ログイン) -> 401
check_http "POST /api/update_profile.php (未ログイン)" "POST" "/api/update_profile.php" "401" '{"name":"test"}' || true

# 9. POST /api/debug_badges.php (本番ホスト偽装) -> 404
check_http "POST /api/debug_badges.php (Host偽装)" "POST" "/api/debug_badges.php" "404" '{"action":"grant","spot_id":1}' "Host: map-riddle.zyuuuukak1n.dev" || true

# 10. POST /api/debug_reset.php (本番ホスト偽装) -> 404
check_http "POST /api/debug_reset.php (Host偽装)" "POST" "/api/debug_reset.php" "404" '{"scope":"logs"}' "Host: map-riddle.zyuuuukak1n.dev" || true

# 11. POST /api/delete_account.php (未ログイン) -> 401
check_http "POST /api/delete_account.php (未ログイン)" "POST" "/api/delete_account.php" "401" '{"confirm":true}' || true

printf -- '----------------------------------------\n'
printf 'Total: %d | PASS: %d | FAIL: %d\n' "$TOTAL_COUNT" "$PASS_COUNT" "$FAIL_COUNT"

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi
exit 0
