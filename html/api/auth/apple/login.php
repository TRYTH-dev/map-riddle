<?php
declare(strict_types=1);

// Apple のコールバックは form_post（appleid.apple.com からのクロスサイトPOST）で
// 戻ってくるため、セッションCookieには SameSite=None; Secure が必要になる。
// この Cookie 設定は Apple ログインのフロー内でのみ使う（他画面には影響させない）。
session_set_cookie_params([
    'lifetime' => 0,
    'path' => '/',
    'secure' => (getenv('SESSION_COOKIE_SECURE') ?: '1') !== '0',
    'httponly' => true,
    'samesite' => 'None',
]);
session_start();
require_once dirname(__DIR__, 2) . '/lib/auth_return.php';
authReturnCapture();

function showAppleUnavailable(): void
{
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ログイン</title><link rel="stylesheet" href="/script/i18n/language.css">
<script src="/script/i18n/catalog.js"></script>
<script src="/script/i18n/language.js"></script></head><body><main class="auth-message"><select class="kobe-language" aria-label="言語" data-language><option lang="ja" value="ja">日本語</option><option lang="zh-CN" value="zh-CN">简体中文</option><option lang="ko" value="ko">한국어</option><option lang="en" value="en">English</option></select><p>Apple サインインは現在利用できません。</p><a href="/index.html">ログイン画面に戻る</a></main></body></html>';
    exit;
}

try {
    $config = require dirname(__DIR__, 2) . '/config/apple.php';
} catch (Throwable $e) {
    error_log('Apple login config error: ' . $e->getMessage());
    http_response_code(503);
    showAppleUnavailable();
}

// CSRF対策用のstateと、id_token のリプレイ対策用 nonce を生成
$state = bin2hex(random_bytes(32));
$_SESSION['apple_oauth_state'] = $state;
$nonce = bin2hex(random_bytes(16));
$_SESSION['apple_oauth_nonce'] = $nonce;

// アプリ（Android / iOS）向け: アプリが生成したログイン試行IDと秘密のハッシュを
// セッションに保持する。深いリンクでアプリに戻れなかった場合に、アプリが
// poll_exchange.php で結果を受け取るための紐付けに使う（Google ログインと同じ形式）。
// 形式を満たさない場合はアプリ向けの紐付けを行わず、通常のWebログインとして扱う。
$attemptId = (string)($_GET['attempt_id'] ?? '');
$attemptSecretHash = (string)($_GET['attempt_secret_hash'] ?? '');
$client = (string)($_GET['client'] ?? '');
if (($client === 'android' || $client === 'ios')
    && preg_match('/^[A-Za-z0-9_-]{16,64}$/', $attemptId) === 1
    && preg_match('/^[a-f0-9]{64}$/', $attemptSecretHash) === 1
) {
    $_SESSION['apple_oauth_attempt'] = [
        'attempt_id' => $attemptId,
        'attempt_secret_hash' => $attemptSecretHash,
    ];
} else {
    unset($_SESSION['apple_oauth_attempt']);
}

// Apple 認証URLを作成。scope を要求する場合は response_mode=form_post が必須。
$params = [
    'client_id'     => $config['services_id'],
    'redirect_uri'  => $config['redirect_uri'],
    'response_type' => 'code',
    'response_mode' => 'form_post',
    'scope'         => 'name email',
    'state'         => $state,
    'nonce'         => $nonce,
];

$authorizationUrl =
    $config['authorization_endpoint'] . '?' .
    http_build_query($params);

// Apple ログイン画面へ移動
header('Location: ' . $authorizationUrl);
exit;
