<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/**
 * app_login_codes の1行からアプリ用セッションを発行してJSONで返す。
 * exchange_token.php（深いリンク経由）と poll_exchange.php（ポーリング経由）で共用。
 * 呼び出し側でコード行の削除（消費）を済ませてから呼ぶこと。
 */
function respondWithAppSession(array $row): void
{
    startApiSession(2592000);
    $_SESSION = [];
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$row['user_id'];
    $_SESSION['email'] = (string)$row['email'];
    $_SESSION['user'] = [
        'id' => (int)$row['user_id'],
        'name' => (string)$row['display_name'],
        'email' => (string)$row['email'],
        'language' => (string)$row['language'],
        'picture' => (string)($row['picture_url'] ?? ''),
    ];
    // 契約上、セッションIDはJSONの session_token でのみ返し、Set-Cookieは使わない。
    // session_start / session_regenerate_id が積んだ Set-Cookie ヘッダーを取り除く。
    header_remove('Set-Cookie');
    echo json_encode([
        'status' => 'ok',
        'session_token' => session_id(),
        'user' => $_SESSION['user'],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
