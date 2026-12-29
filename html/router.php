<?php
session_start();

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$query = $_SERVER['QUERY_STRING'] ?? '';

$allowed_pages = [
    '/index.html',
    '/map.html',
    '/badge.html',
    '/kankoupage.html',
    '/dashboard.html',
    '/mypage.html',
    '/ranking.html',
    '/nickname.html',
    '/avatar.html',
    '/privacy.html',
    '/delete-account.html',
    '/terms.html',
    '/share.html',
    '/quiz.html',
    '/footprints.html',
    '/tutorial.html',
    '/survey.html',
    '/announcements.html'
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

// ★追加: badge.sql の読み込みを許可する（kankoupage.html 等の同期用）
if ($path === '/badge.sql' && file_exists(__DIR__ . '/badge.sql')) {
    header('Content-Type: text/plain; charset=utf-8');
    readfile(__DIR__ . '/badge.sql');
    exit;
}

// 1. 許可されたページリストに含まれていないURLの場合 -> 404ページを返す（Issue #150 A案）
if (!in_array($path, $allowed_pages, true)) {
    http_response_code(404);
    $not_found_file = __DIR__ . '/404.html';
    if (file_exists($not_found_file)) {
        readfile($not_found_file);
    } else {
        echo '404 Not Found';
    }
    exit;
}

// 2. 許可リストに含まれるページはRefererの有無を問わずそのまま表示し、現在地を更新
$target_file = __DIR__ . $path;
if (file_exists($target_file)) {
    $_SESSION['current_page'] = $path;
    readfile($target_file);
    exit;
}

// 3. ファイルが存在しない場合 -> 404ページを返す（Issue #150 A案）
http_response_code(404);
$not_found_file = __DIR__ . '/404.html';
if (file_exists($not_found_file)) {
    readfile($not_found_file);
} else {
    echo '404 Not Found';
}
exit;