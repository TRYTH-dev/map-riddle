<?php 
declare(strict_types=1);

session_start();

$config = require dirname(__DIR__, 2) .'/config/google.php';

// CSRF対策用のstateを生成
$state = bin2hex(random_bytes(32));

$_SESSION['google_oauth_state'] = $state;

// Google認証URLを作成
$params = [
    'client_id' => $config['client_id'],
    'redirect_uri' => $config['redirect_uri'],
    'response_type' => 'code',
    'scope' => implode(' ', $config['scopes']),
    'state' => $state,
    'hl' => in_array($_COOKIE['kobe_language'] ?? '', ['ja', 'zh-CN', 'ko', 'en'], true) ? $_COOKIE['kobe_language'] : 'ja',
];

// ここから追記：mypage の script.js からのアクセスの場合だけアカウント切替画面を表示
$isFromMypageScript = (
    ($_GET['from'] ?? '') === 'mypage'
    && ($_GET['src'] ?? '') === 'script.js'
);

if ($isFromMypageScript) {
    $params['prompt'] = 'select_account';
}

$authorizationUrl =
    $config['authorization_endpoint'] . '?' .
    http_build_query($params);

// Googleログイン画面へ移動
header('Location: ' . $authorizationUrl);
exit;