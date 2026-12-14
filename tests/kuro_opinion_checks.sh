#!/usr/bin/env bash
# ==============================================================================
# 「クロに意見を聞く」API（/api/kuro_opinion.php）curl 統合チェック
#
# 環境変数:
#   BASE_URL           対象ベースURL（デフォルト: http://localhost:8000）
#   KURO_OPINION_TOKEN post_opinion 用トークン（必須: 環境変数 or .env から読込）
#   RUN_TIMEOUT_CHECKS 1 を指定すると待機して実時間タイムアウト遷移も検証
#   TIMEOUT_WAIT_SEC   タイムアウト検証の待機秒数（デフォルト: 3）
# ==============================================================================
set -u

BASE_URL="${BASE_URL:-http://localhost:8000}"
BASE_URL="${BASE_URL%/}"
RUN_TIMEOUT_CHECKS="${RUN_TIMEOUT_CHECKS:-0}"
TIMEOUT_WAIT_SEC="${TIMEOUT_WAIT_SEC:-3}"

if [ -z "${KURO_OPINION_TOKEN:-}" ] && [ -f ".env" ]; then
  KURO_OPINION_TOKEN="$(grep -E '^[[:space:]]*KURO_OPINION_TOKEN=' .env | tail -n 1 | cut -d'=' -f2- | tr -d '\r' | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")"
fi

if [ -z "${KURO_OPINION_TOKEN:-}" ]; then
  echo "ERROR: KURO_OPINION_TOKEN が未設定です。環境変数または .env に設定してください。" >&2
  exit 1
fi

PASS_COUNT=0
FAIL_COUNT=0
TOTAL_COUNT=0

TMP_BODY="$(mktemp)"
COOKIE_JAR="$(mktemp)"
cleanup() {
  rm -f "$TMP_BODY" "$COOKIE_JAR"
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

extract_json_string() {
  local key="$1"
  local file="$2"
  sed -n "s/.*\"${key}\"[[:space:]]*:[[:space:]]*\"\([^\"]*\)\".*/\1/p" "$file" | head -n 1
}

# 1. 本番ホスト偽装 -> 404
STATUS_1="$(curl -s -o "$TMP_BODY" -w "%{http_code}" -H "Host: map-riddle.zyuuuukak1n.dev" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_1" = "404" ]; then
  report_result 1 "GET /api/kuro_opinion.php (本番Hostガード)" "HTTP ${STATUS_1}"
else
  report_result 0 "GET /api/kuro_opinion.php (本番Hostガード)" "expected 404, got HTTP ${STATUS_1}"
fi

# 2. GET 初期状態取得 + client_token 取得
STATUS_2="$(curl -s -c "$COOKIE_JAR" -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
CLIENT_TOKEN="$(extract_json_string "client_token" "$TMP_BODY")"
if [ "$STATUS_2" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"idle"' "$TMP_BODY" && [ -n "$CLIENT_TOKEN" ]; then
  report_result 1 "GET /api/kuro_opinion.php (初期状態 idle + client_token)" "HTTP ${STATUS_2}"
else
  report_result 0 "GET /api/kuro_opinion.php (初期状態 idle + client_token)" "HTTP ${STATUS_2}, body=$(cat "$TMP_BODY")"
fi

# 3. トークン無し POST -> 403
STATUS_3="$(curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -d '{"action":"standby"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_3" = "403" ]; then
  report_result 1 "POST /api/kuro_opinion.php (トークン無し)" "HTTP ${STATUS_3}"
else
  report_result 0 "POST /api/kuro_opinion.php (トークン無し)" "expected 403, got HTTP ${STATUS_3}"
fi

# 4. 不正トークン POST -> 403
STATUS_4="$(curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: wrong-token" -d '{"action":"standby"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_4" = "403" ]; then
  report_result 1 "POST /api/kuro_opinion.php (不正トークン)" "HTTP ${STATUS_4}"
else
  report_result 0 "POST /api/kuro_opinion.php (不正トークン)" "expected 403, got HTTP ${STATUS_4}"
fi

# 5. ブラウザ用トークンで post_opinion -> 403 (サーバー用トークン必須)
STATUS_5="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${CLIENT_TOKEN}" -d '{"action":"post_opinion","text":"test"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_5" = "403" ]; then
  report_result 1 "POST post_opinion (ブラウザトークン拒否)" "HTTP ${STATUS_5}"
else
  report_result 0 "POST post_opinion (ブラウザトークン拒否)" "expected 403, got HTTP ${STATUS_5}"
fi

# 6. 不正 action -> 400
STATUS_6="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${KURO_OPINION_TOKEN}" -d '{"action":"bogus"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_6" = "400" ]; then
  report_result 1 "POST /api/kuro_opinion.php (不正action)" "HTTP ${STATUS_6}"
else
  report_result 0 "POST /api/kuro_opinion.php (不正action)" "expected 400, got HTTP ${STATUS_6}"
fi

# 7. post_opinion 空テキスト -> 400
STATUS_7="$(curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${KURO_OPINION_TOKEN}" -d '{"action":"post_opinion","text":"   "}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_7" = "400" ]; then
  report_result 1 "POST post_opinion (空テキスト拒否)" "HTTP ${STATUS_7}"
else
  report_result 0 "POST post_opinion (空テキスト拒否)" "expected 400, got HTTP ${STATUS_7}"
fi

# 8. ブラウザトークンで standby へ遷移 -> 200
STATUS_8="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${CLIENT_TOKEN}" -d '{"action":"standby"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_8" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"standby"' "$TMP_BODY"; then
  report_result 1 "POST action=standby (idle -> standby)" "HTTP ${STATUS_8}"
else
  report_result 0 "POST action=standby (idle -> standby)" "HTTP ${STATUS_8}, body=$(cat "$TMP_BODY")"
fi

# 9. GET で standby 確認
STATUS_9="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_9" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"standby"' "$TMP_BODY"; then
  report_result 1 "GET /api/kuro_opinion.php (standby 共有確認)" "HTTP ${STATUS_9}"
else
  report_result 0 "GET /api/kuro_opinion.php (standby 共有確認)" "HTTP ${STATUS_9}, body=$(cat "$TMP_BODY")"
fi

# 10. 連続 standby POST -> 429 (連投制限)
STATUS_10="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${CLIENT_TOKEN}" -d '{"action":"standby"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_10" = "429" ] && grep -Eq '"retry_after"[[:space:]]*:' "$TMP_BODY"; then
  report_result 1 "POST action=standby (連投制限 429)" "HTTP ${STATUS_10}"
else
  report_result 0 "POST action=standby (連投制限 429)" "expected 429, got HTTP ${STATUS_10}, body=$(cat "$TMP_BODY")"
fi

# 11. サーバートークンで post_opinion (XSS文字列テスト含む) -> 200 answering
STATUS_11="$(printf '%s' '{"action":"post_opinion","text":"テスト意見 <script>alert(1)</script>"}' | curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${KURO_OPINION_TOKEN}" --data-binary @- "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_11" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"answering"' "$TMP_BODY"; then
  report_result 1 "POST action=post_opinion (standby -> answering)" "HTTP ${STATUS_11}"
else
  report_result 0 "POST action=post_opinion (standby -> answering)" "HTTP ${STATUS_11}, body=$(cat "$TMP_BODY")"
fi

# 12. GET で answering と text を確認
STATUS_12="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_12" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"answering"' "$TMP_BODY" && grep -q 'テスト意見' "$TMP_BODY"; then
  report_result 1 "GET /api/kuro_opinion.php (answering & text 取得)" "HTTP ${STATUS_12}"
else
  report_result 0 "GET /api/kuro_opinion.php (answering & text 取得)" "HTTP ${STATUS_12}, body=$(cat "$TMP_BODY")"
fi

# 13. 連続 post_opinion POST -> 429 (連投制限)
STATUS_13="$(printf '%s' '{"action":"post_opinion","text":"連投テスト"}' | curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${KURO_OPINION_TOKEN}" --data-binary @- "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_13" = "429" ]; then
  report_result 1 "POST action=post_opinion (連投制限 429)" "HTTP ${STATUS_13}"
else
  report_result 0 "POST action=post_opinion (連投制限 429)" "expected 429, got HTTP ${STATUS_13}"
fi

# 14. ブラウザトークンで idle へ戻す -> 200
STATUS_14="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${CLIENT_TOKEN}" -d '{"action":"idle"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_14" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"idle"' "$TMP_BODY"; then
  report_result 1 "POST action=idle (answering -> idle)" "HTTP ${STATUS_14}"
else
  report_result 0 "POST action=idle (answering -> idle)" "HTTP ${STATUS_14}, body=$(cat "$TMP_BODY")"
fi

# 15. GET で idle 確認
STATUS_15="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
if [ "$STATUS_15" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"idle"' "$TMP_BODY"; then
  report_result 1 "GET /api/kuro_opinion.php (idle 復帰確認)" "HTTP ${STATUS_15}"
else
  report_result 0 "GET /api/kuro_opinion.php (idle 復帰確認)" "HTTP ${STATUS_15}, body=$(cat "$TMP_BODY")"
fi

# 16. オプション: 実時間タイムアウト遷移確認 (短い TTL 環境用)
if [ "$RUN_TIMEOUT_CHECKS" = "1" ]; then
  sleep "$TIMEOUT_WAIT_SEC"
  STATUS_16A="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${CLIENT_TOKEN}" -d '{"action":"standby"}' "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
  if [ "$STATUS_16A" = "200" ]; then
    sleep "$TIMEOUT_WAIT_SEC"
    STATUS_16B="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
    if [ "$STATUS_16B" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"idle"' "$TMP_BODY"; then
      report_result 1 "standby TTL タイムアウト自動復帰" "HTTP ${STATUS_16B}, state=idle"
    else
      report_result 0 "standby TTL タイムアウト自動復帰" "HTTP ${STATUS_16B}, body=$(cat "$TMP_BODY")"
    fi
  else
    report_result 0 "standby TTL タイムアウト事前遷移" "HTTP ${STATUS_16A}, body=$(cat "$TMP_BODY")"
  fi

  STATUS_17A="$(printf '%s' '{"action":"post_opinion","text":"タイムアウト確認"}' | curl -s -o "$TMP_BODY" -w "%{http_code}" -X POST -H "Content-Type: application/json" -H "X-Kuro-Token: ${KURO_OPINION_TOKEN}" --data-binary @- "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
  if [ "$STATUS_17A" = "200" ]; then
    sleep "$TIMEOUT_WAIT_SEC"
    STATUS_17B="$(curl -s -b "$COOKIE_JAR" -o "$TMP_BODY" -w "%{http_code}" "${BASE_URL}/api/kuro_opinion.php" || printf '000')"
    if [ "$STATUS_17B" = "200" ] && grep -Eq '"state"[[:space:]]*:[[:space:]]*"idle"' "$TMP_BODY"; then
      report_result 1 "answering TTL タイムアウト自動復帰" "HTTP ${STATUS_17B}, state=idle"
    else
      report_result 0 "answering TTL タイムアウト自動復帰" "HTTP ${STATUS_17B}, body=$(cat "$TMP_BODY")"
    fi
  else
    report_result 0 "answering TTL タイムアウト事前遷移" "HTTP ${STATUS_17A}, body=$(cat "$TMP_BODY")"
  fi
fi

printf -- '----------------------------------------\n'
printf 'Total: %d | PASS: %d | FAIL: %d\n' "$TOTAL_COUNT" "$PASS_COUNT" "$FAIL_COUNT"

if [ "$FAIL_COUNT" -gt 0 ]; then
  exit 1
fi
exit 0
