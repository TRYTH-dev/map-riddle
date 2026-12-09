<?php
declare(strict_types=1);

session_start();

$config = require dirname(__DIR__, 2) . '/config/google.php';

// CSRF対策用のstateを生成
$state = bin2hex(random_bytes(32));
$_SESSION['google_oauth_state'] = $state;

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