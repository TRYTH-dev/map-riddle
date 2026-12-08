<?php
declare(strict_types=1);

session_start();

// セッション変数を空にする
$_SESSION = [];

// セッションクッキーがあれば期限切れにして削除する
if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(
        session_name(),
        '',
        time() - 42000,
        $params['path'],
        $params['domain'],
        (bool)$params['secure'],
        (bool)$params['httponly']
    );
}

// セッションを破棄する
session_destroy();

header('Content-Type: application/json; charset=utf-8');
echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
