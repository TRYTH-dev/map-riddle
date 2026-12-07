<?php
session_start();

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$query = $_SERVER['QUERY_STRING'] ?? '';

$allowed_pages = [
    '/index.html',
    '/map.html',
    '/badge.html',
    '/dashboard.html',
    '/mypage.html',
    '/privacy.html',
    '/quiz.html'
];

if (!isset($_SESSION['current_page'])) {
    $_SESSION['current_page'] = '/index.html';
}

$referer = $_SERVER['HTTP_REFERER'] ?? '';
$is_internal_link = (strpos($referer, 'http://localhost:8000') === 0);

// Googleログインからの戻り（RefererがGoogle、またはURLに code= や state= が付いている場合）を判定
$is_google_auth = (strpos($referer, 'https://google.com') === 0)
               || (strpos($query, 'code=') !== false)
               || (strpos($query, 'state=') !== false);

// サイト内リンク、またはGoogleログインからの戻りの場合は「現在地」を更新する
if (($is_internal_link || $is_google_auth) && in_array($path, $allowed_pages, true)) {
    $_SESSION['current_page'] = $path;
}

// 初回アクセス時の処理
if (empty($referer) && $_SESSION['current_page'] === '/index.html' && in_array($path, $allowed_pages, true)) {
    $_SESSION['current_page'] = $path;
}

// 記憶している画面を表示する
$target_file = __DIR__ . $_SESSION['current_page'];
if (file_exists($target_file)) {
    readfile($target_file);
} else {
    readfile(__DIR__ . '/index.html');
}
