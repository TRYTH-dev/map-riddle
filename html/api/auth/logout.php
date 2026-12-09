<?php
declare(strict_types=1);

session_start();

// Webサイト側のセッション変数を全消去
$_SESSION = [];

// セッションCookieも無効化
if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(
        session_name(),
        '',
        time() - 42000,
        $params['path'],
        $params['domain'],
        $params['secure'],
        $params['httponly']
    );
}

session_destroy();

// JSONリクエスト（fetch）か画面遷移かで応答を切り替え
$accept = $_SERVER['HTTP_ACCEPT'] ?? '';
if (str_contains($accept, 'application/json')) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['status' => 'ok', 'logged_in' => false], JSON_UNESCAPED_UNICODE);
    exit;
}

header('Location: /index.html');
exit;