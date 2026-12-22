<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

$userId = null;
foreach ([
    $_SESSION['user']['id'] ?? null,
    $_SESSION['user_id'] ?? null,
    $_SESSION['id'] ?? null,
] as $candidateUserId) {
    if ($candidateUserId !== null && $candidateUserId !== '' && is_numeric($candidateUserId) && (int)$candidateUserId > 0) {
        $userId = (int)$candidateUserId;
        break;
    }
}

if ($userId === null) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'login required'], JSON_UNESCAPED_UNICODE);
    exit;
}

$rawBody = file_get_contents('php://input');
$body = json_decode($rawBody !== false ? $rawBody : '', true);
// 誤操作防止のため、確認フラグに加えて確認画面で「削除」と入力したことまで
// サーバー側でも必須とする（UI 側の制御だけに頼らない）。
if (
    !is_array($body) ||
    ($body['confirm'] ?? null) !== true ||
    ($body['confirm_text'] ?? null) !== '削除'
) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'confirmation required'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();
    $pdo->beginTransaction();

    // 外部キー（ON DELETE CASCADE）が無いテーブルは、先に明示的に削除する。
    // - app_login_codes: アプリ向けワンタイムコード（FK なし）
    // - user_unlocked_parts / user_avatar_parts: アバター部位の所持・装着（FK なし）
    // - user_daily_distances / user_visited_cells: 足あと集計（日別距離・訪問セル）（FK なし）
    foreach (['app_login_codes', 'user_unlocked_parts', 'user_avatar_parts', 'user_daily_distances', 'user_visited_cells'] as $table) {
        $stmt = $pdo->prepare("DELETE FROM {$table} WHERE user_id = :id");
        $stmt->execute([':id' => $userId]);
    }

    // 認証プロバイダ分離テーブル（Sign in with Apple 対応で追加される）。
    // 未適用の環境もあり得るため、存在する場合のみ削除する。
    $hasIdentities = $pdo->query(
        "SELECT COUNT(*) FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'auth_identities'"
    )->fetchColumn();
    if ((int)$hasIdentities > 0) {
        $stmt = $pdo->prepare('DELETE FROM auth_identities WHERE user_id = :id');
        $stmt->execute([':id' => $userId]);
    }

    // 通知関連のテーブルも、存在する場合のみ削除する。
    $hasTable = $pdo->prepare(
        "SELECT COUNT(*) FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?"
    );
    foreach (['push_tokens', 'announcement_reads'] as $table) {
        $hasTable->execute([$table]);
        if ((int)$hasTable->fetchColumn() > 0) {
            $stmt = $pdo->prepare("DELETE FROM {$table} WHERE user_id = :id");
            $stmt->execute([':id' => $userId]);
        }
    }

    // 残りの関連データは users への外部キー ON DELETE CASCADE で一緒に削除される:
    // user_badges / quiz_logs / user_progress / xp_events / user_avatar /
    // user_unlocked_avatars / user_items / user_item_logs / user_item_effects /
    // quiz_hint_uses / coin_logs / gacha_logs
    $stmt = $pdo->prepare('DELETE FROM users WHERE id = :id');
    $stmt->execute([':id' => $userId]);

    $pdo->commit();

    // logout.php と同じ手順でセッションを破棄
    $_SESSION = [];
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
    session_destroy();

    echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('delete_account.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'failed to delete account'], JSON_UNESCAPED_UNICODE);
}
