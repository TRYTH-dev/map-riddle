<?php
declare(strict_types=1);

/*
 * 教室モニターダッシュボード「クロに意見を聞く」状態共有 API（ステージング専用）。
 * GET:  現在の状態とブラウザ用セッショントークンを取得する。
 * POST: 状態遷移（standby / post_opinion / idle）を実行する。
 */

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$config = require __DIR__ . '/config/kuro_opinion.php';
require_once __DIR__ . '/lib/kuro_opinion_logic.php';

function kuroRespondJson(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

// 1. ステージング / ローカルホスト限定ガード（本番ホストでは存在を匂わせないため 404）
$host = kuroNormalizeHost((string)($_SERVER['HTTP_HOST'] ?? ''));
if (!in_array($host, $config['allowed_hosts'], true)) {
    kuroRespondJson(['status' => 'error', 'message' => 'not found'], 404);
}

// 2. ブラウザ操作向けの同一セッション簡易トークンを用意
if (session_status() === PHP_SESSION_NONE) {
    session_start([
        'cookie_httponly' => true,
        'cookie_samesite' => 'Lax',
    ]);
}
if (
    !isset($_SESSION['kuro_opinion_client_token']) ||
    !is_string($_SESSION['kuro_opinion_client_token']) ||
    $_SESSION['kuro_opinion_client_token'] === ''
) {
    $_SESSION['kuro_opinion_client_token'] = bin2hex(random_bytes(16));
}
$sessionToken = $_SESSION['kuro_opinion_client_token'];

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$now = time();

// 3. GET: 現在の状態を取得
if ($method === 'GET') {
    $state = kuroReadState($config['state_file'], $now);
    $payload = array_merge(
        ['status' => 'ok'],
        kuroBuildPublicState($state, $now),
        ['client_token' => $sessionToken]
    );
    kuroRespondJson($payload, 200);
}

// 4. POST 以外は 405
if ($method !== 'POST') {
    header('Allow: GET, POST');
    kuroRespondJson(['status' => 'error', 'message' => 'method not allowed'], 405);
}

// 5. リクエストボディ解析
$rawBody = (string)file_get_contents('php://input');
$input = null;
if (trim($rawBody) === '' && !empty($_POST)) {
    $input = $_POST;
} else {
    $decoded = json_decode($rawBody, true);
    if (is_array($decoded)) {
        $input = $decoded;
    }
}
if (!is_array($input)) {
    kuroRespondJson(['status' => 'error', 'message' => 'invalid json body'], 400);
}

$action = trim((string)($input['action'] ?? ''));
if (!in_array($action, ['standby', 'post_opinion', 'idle'], true)) {
    kuroRespondJson(['status' => 'error', 'message' => 'invalid action'], 400);
}

// 6. トークン抽出（ヘッダ優先、なければボディ）
$providedToken = trim((string)($_SERVER['HTTP_X_KURO_TOKEN'] ?? ''));
if ($providedToken === '') {
    $authHeader = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (preg_match('/^\s*Bearer\s+(.+)\s*$/i', $authHeader, $matches) === 1) {
        $providedToken = trim($matches[1]);
    }
}
if ($providedToken === '' && isset($input['token']) && is_string($input['token'])) {
    $providedToken = trim($input['token']);
}

// 7. 簡易トークン検証
$serverToken = (string)($config['token'] ?? '');
$matchesServerToken = (
    $serverToken !== '' &&
    $providedToken !== '' &&
    hash_equals($serverToken, $providedToken)
);

$originHeader = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));
$sameOriginOk = true;
if ($originHeader !== '') {
    $originHost = kuroNormalizeHost((string)(parse_url($originHeader, PHP_URL_HOST) ?? ''));
    $sameOriginOk = ($originHost !== '' && $originHost === $host);
}
$matchesSessionToken = (
    $sessionToken !== '' &&
    $providedToken !== '' &&
    $sameOriginOk &&
    hash_equals($sessionToken, $providedToken)
);

if ($action === 'post_opinion') {
    if ($serverToken === '') {
        kuroRespondJson(['status' => 'error', 'message' => 'server token not configured'], 503);
    }
    if (!$matchesServerToken) {
        kuroRespondJson(['status' => 'error', 'message' => 'invalid token'], 403);
    }
} else {
    if (!$matchesServerToken && !$matchesSessionToken) {
        kuroRespondJson(['status' => 'error', 'message' => 'invalid token'], 403);
    }
}

// 8. 連投制限消費前の入力・状態事前チェック
$text = isset($input['text']) && is_string($input['text']) ? $input['text'] : '';
if ($action === 'post_opinion') {
    $trimmedText = trim($text);
    if ($trimmedText === '') {
        kuroRespondJson(['status' => 'error', 'message' => 'text is required'], 400);
    }
    $textLen = function_exists('mb_strlen') ? mb_strlen($trimmedText, 'UTF-8') : strlen($trimmedText);
    if ($textLen > (int)$config['max_text_length']) {
        kuroRespondJson(['status' => 'error', 'message' => 'text too long'], 400);
    }
} elseif ($action === 'standby') {
    $currentState = kuroReadState($config['state_file'], $now);
    if ($currentState['state'] === 'answering') {
        kuroRespondJson(
            array_merge(
                ['status' => 'error', 'message' => 'cannot enter standby while answering'],
                kuroBuildPublicState($currentState, $now)
            ),
            409
        );
    }
}

// 9. 同一IPの短時間連投制限
$clientIp = kuroResolveClientIp($_SERVER);
$rateResult = kuroCheckAndRecordRateLimit(
    $config['rate_limit_file'],
    $clientIp,
    $action,
    (int)$config['rate_limit_sec'],
    $now
);
if (!$rateResult['allowed']) {
    if (($rateResult['error'] ?? '') === 'write_failed') {
        kuroRespondJson(['status' => 'error', 'message' => 'rate limit storage error'], 500);
    }
    $retryAfter = (int)$rateResult['retry_after'];
    header('Retry-After: ' . $retryAfter);
    kuroRespondJson(
        [
            'status' => 'error',
            'message' => 'rate limit exceeded',
            'retry_after' => $retryAfter,
        ],
        429
    );
}

// 10. 状態遷移の実行と永続化
$result = kuroTransitionState($config['state_file'], $action, $text, $config, $now);
if (!$result['ok']) {
    $errPayload = ['status' => 'error', 'message' => (string)($result['message'] ?? 'transition failed')];
    if (isset($result['state']) && is_array($result['state'])) {
        $errPayload = array_merge($errPayload, kuroBuildPublicState($result['state'], $now));
    }
    kuroRespondJson($errPayload, (int)$result['http_status']);
}

$publicState = kuroBuildPublicState($result['state'], $now);
kuroRespondJson(array_merge(['status' => 'ok'], $publicState), 200);
