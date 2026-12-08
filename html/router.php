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

// ルート（/）にアクセスされた場合は /index.html として扱う
if ($path === '/') {
    $path = '/index.html';
}

// セッションに現在地がなければ /index.html を初期値にする
if (!isset($_SESSION['current_page'])) {
    $_SESSION['current_page'] = '/index.html';
}

$referer = $_SERVER['HTTP_REFERER'] ?? '';
// 自サイトからの遷移か判定（ポート番号が変わっても動くようにホスト名で判定）
$host = $_SERVER['HTTP_HOST'] ?? 'localhost:8000';
$is_internal_link = (strpos($referer, 'http://' . $host) === 0) 
                 || (strpos($referer, 'https://' . $host) === 0);

// Googleログインからの戻りを判定（accounts.google.com 等も含める）
$is_google_auth = (strpos($referer, 'https://accounts.google.com') === 0)
               || (strpos($referer, 'https://google.com') === 0)
               || (strpos($query, 'code=') !== false)
               || (strpos($query, 'state=') !== false);

// 1. 許可されたページリストに含まれていないURLの場合 -> 現在地へ強制リダイレクト
if (!in_array($path, $allowed_pages, true)) {
    header('Location: ' . $_SESSION['current_page']);
    exit;
}

// 2. サイト内リンク、Googleログイン戻り、または「現在表示中のページの再読み込み（F5）」の場合
if ($is_internal_link || $is_google_auth || $path === $_SESSION['current_page']) {
    // 現在地を更新
    $_SESSION['current_page'] = $path;
    
    // 画面を表示
    $target_file = __DIR__ . $path;
    if (file_exists($target_file)) {
        readfile($target_file);
        exit;
    }
}

// 3. 上記以外（URLの直接入力や外部からの直接リンク）の場合 -> 記憶している現在地へ強制リダイレクト
header('Location: ' . $_SESSION['current_page']);
exit;