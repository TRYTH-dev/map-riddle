#!/usr/bin/env bash
# ==============================================================================
# 主要APIの正常系・異常系チェック（curl）
#
# 環境変数:
#   BASE_URL           対象ベースURL（デフォルト: http://localhost:8000）
#   TEST_DB_CONTAINER  Check 14 (spots.category確認用) の一時スポット投入先コンテナ名
#                      （デフォルト: tryth-local-db。存在しない/別ホスト時はスキップ、手動投入可）
#   TEST_DB_USER       DBユーザー（デフォルト: tryth_user）
#   TEST_DB_PASS       DBパスワード（デフォルト: tryth_pass）
#   TEST_DB_NAME       DB名（デフォルト: tryth_db）
#
# 前提:
#   - spots id=1（神戸ポートタワー: 34.6826, 135.1867）およびクイズ2問がDBに存在すること
#   - GET /api/get_quizzes.php はサーバー側距離ゲートあり（座標必須・範囲外は403）
#   - Check 14 は id>39 のDBスポットが必要。TEST_DB_CONTAINER が起動中であれば
#     スクリプト内で id=9999 を自動投入し終了時（trap）に自動削除します。
# ==============================================================================
set -u

BASE_URL="${BASE_URL:-http://localhost:8000}"
BASE_URL="${BASE_URL%/}"
TEST_DB_CONTAINER="${TEST_DB_CONTAINER:-tryth-local-db}"
TEST_DB_USER="${TEST_DB_USER:-tryth_user}"
TEST_DB_PASS="${TEST_DB_PASS:-tryth_pass}"
TEST_DB_NAME="${TEST_DB_NAME:-tryth_db}"

PASS_COUNT=0
FAIL_COUNT=0
TOTAL_COUNT=0
INSERTED_TEMP_SPOT=0

TMP_BODY="$(mktemp)"
cleanup() {
  rm -f "$TMP_BODY"
  if [ "$INSERTED_TEMP_SPOT" -eq 1 ]; then
    docker exec "$TEST_DB_CONTAINER" mysql -u"$TEST_DB_USER" -p"$TEST_DB_PASS" "$TEST_DB_NAME" \
      -e "DELETE FROM spots WHERE id = 9999;" >/dev/null 2>&1 || true
  fi
}
trap cleanup EXIT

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

# 3. GET /api/get_quizzes.php?spot_id=1&lat=34.6826&lng=135.1867 -> 200 & 2件
STATUS_3="$(curl -s -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/get_quizzes.php?spot_id=1&lat=34.6826&lng=135.1867" || printf '000')"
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

# 12. GET /api/get_quizzes.php?spot_id=1&lat=34.6826&lng=135.1867 (正答・解説非漏えい)
STATUS_12="$(curl -s -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/get_quizzes.php?spot_id=1&lat=34.6826&lng=135.1867" || printf '000')"
if [ "$STATUS_12" = "200" ] && ! grep -Eq '"correct_choice"|"explanation"' "$TMP_BODY"; then
  report_result 1 "GET /api/get_quizzes.php?spot_id=1 (正答・解説非漏えい)" "HTTP ${STATUS_12}, no correct_choice/explanation"
else
  report_result 0 "GET /api/get_quizzes.php?spot_id=1 (正答・解説非漏えい)" "HTTP ${STATUS_12}, leaked or invalid"
fi

# 13. POST /api/save_quiz_result.php (正常系: 座標内・全問正解 -> is_cleared=true & results 2件)
PAYLOAD_13='{"spot_id":1,"lat":34.6826,"lng":135.1867,"answers":[{"question_order":1,"selected_choice":2},{"question_order":2,"selected_choice":1}]}'
STATUS_13="$(curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -d "$PAYLOAD_13" "${BASE_URL}/api/save_quiz_result.php" || printf '000')"
RES_CORRECT_CNT="$(grep -o '"is_correct"[[:space:]]*:[[:space:]]*true' "$TMP_BODY" | wc -l | tr -d ' ')"
RES_EXP_CNT="$(grep -o '"explanation"[[:space:]]*:' "$TMP_BODY" | wc -l | tr -d ' ')"
if [ "$STATUS_13" = "200" ] \
  && grep -Eq '"is_cleared"[[:space:]]*:[[:space:]]*true' "$TMP_BODY" \
  && [ "$RES_CORRECT_CNT" = "2" ] \
  && [ "$RES_EXP_CNT" = "2" ]; then
  report_result 1 "POST /api/save_quiz_result.php (正常系・サーバー採点results)" "HTTP ${STATUS_13}, is_cleared=true, results=${RES_CORRECT_CNT}"
else
  report_result 0 "POST /api/save_quiz_result.php (正常系・サーバー採点results)" "HTTP ${STATUS_13}, is_correct=${RES_CORRECT_CNT}, explanation=${RES_EXP_CNT}"
fi

# 14. GET /api/spots.php (categoryフィールド返却確認)
if command -v docker >/dev/null 2>&1 && docker exec "$TEST_DB_CONTAINER" mysqladmin ping -u"$TEST_DB_USER" -p"$TEST_DB_PASS" >/dev/null 2>&1; then
  if docker exec "$TEST_DB_CONTAINER" mysql -u"$TEST_DB_USER" -p"$TEST_DB_PASS" --default-character-set=utf8mb4 "$TEST_DB_NAME" \
    -e "INSERT INTO spots (id, name, description, category, latitude, longitude, checkin_radius_m, badge_name, badge_image_url) VALUES (9999, 'APIチェック用スポット', 'temp', 'テスト', 34.6826000, 135.1867000, 50, 'temp', '/ico/ico.png') ON DUPLICATE KEY UPDATE category='テスト';" >/dev/null 2>&1; then
    INSERTED_TEMP_SPOT=1
  fi
fi

STATUS_14="$(curl -s -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/spots.php" || printf '000')"
if [ "$STATUS_14" = "200" ] && grep -Eq '"category"[[:space:]]*:' "$TMP_BODY"; then
  report_result 1 "GET /api/spots.php (category項目確認)" "HTTP ${STATUS_14}, category present"
else
  report_result 0 "GET /api/spots.php (category項目確認)" "HTTP ${STATUS_14}, category missing or no id>39 spot"
fi

# 15. GET /api/get_quizzes.php?spot_id=1 (座標なし) -> 403
check_http "GET /api/get_quizzes.php?spot_id=1 (座標なし)" "GET" "/api/get_quizzes.php?spot_id=1" "403" || true

printf -- '----------------------------------------\n'
printf 'Total: %d | PASS: %d | FAIL: %d\n' "$TOTAL_COUNT" "$PASS_COUNT" "$FAIL_COUNT"

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi
exit 0
