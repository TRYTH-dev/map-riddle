<?php
declare(strict_types=1);

session_start();
require_once dirname(__DIR__, 2) . '/lib/auth_return.php';
authReturnCapture();

$config = require dirname(__DIR__, 2) . '/config/google.php';

// CSRF対策用のstateを生成
$state = bin2hex(random_bytes(32));
$_SESSION['google_oauth_state'] = $state;

// アプリ（Android / iOS）向け: アプリが生成したログイン試行IDと秘密のハッシュをセッションに保持する。
// 深いリンクでアプリに戻れなかった場合に、アプリが poll_exchange.php で
// 結果を受け取るための紐付けに使う（秘密自体は送られてこない）。
// 形式を満たさない場合はAndroid向けの紐付けを行わず、通常のWebログインとして扱う。
$attemptId = (string)($_GET['attempt_id'] ?? '');
$attemptSecretHash = (string)($_GET['attempt_secret_hash'] ?? '');
if (in_array($_GET['client'] ?? '', ['android', 'ios'], true)
    && preg_match('/^[A-Za-z0-9_-]{16,64}$/', $attemptId) === 1
    && preg_match('/^[a-f0-9]{64}$/', $attemptSecretHash) === 1
) {
    $_SESSION['google_oauth_attempt'] = [
        'attempt_id' => $attemptId,
        'attempt_secret_hash' => $attemptSecretHash,
    ];
} else {
    unset($_SESSION['google_oauth_attempt']);
}

// Google認証URLを作成（常にアカウント選択画面を表示して切り替え可能にする）
$params = [
    'client_id'     => $config['client_id'],
    'redirect_uri'  => $config['redirect_uri'],
    'response_type' => 'code',
    'scope'         => implode(' ', $config['scopes']),
    'state'         => $state,
    'prompt'        => 'select_account',
    'hl'            => in_array($_COOKIE['kobe_language'] ?? '', ['ja', 'zh-CN', 'ko', 'en'], true) ? $_COOKIE['kobe_language'] : 'ja',
];

$authorizationUrl =
    $config['authorization_endpoint'] . '?' .
    http_build_query($params);

// Googleログイン画面へ移動
header('Location: ' . $authorizationUrl);
exit;