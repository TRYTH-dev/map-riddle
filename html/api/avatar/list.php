<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/progress.php';

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        echo json_encode([
            'status'    => 'guest',
            'logged_in' => false,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmtSelected = $pdo->prepare('
        SELECT a.code
        FROM user_avatar ua
        INNER JOIN avatars a ON a.id = ua.avatar_id
        WHERE ua.user_id = :user_id
        LIMIT 1
    ');
    $stmtSelected->execute([':user_id' => $userId]);
    $selectedRow = $stmtSelected->fetch();
    $selectedCode = ($selectedRow && isset($selectedRow['code']))
        ? (string)$selectedRow['code']
        : 'base_default';

    $stmtAvatars = $pdo->prepare('
        SELECT
            a.code,
            a.name,
            a.image_path,
            a.unlock_type,
            a.unlock_value,
            CASE WHEN uua.id IS NOT NULL THEN 1 ELSE 0 END AS is_unlocked_row
        FROM avatars a
        LEFT JOIN user_unlocked_avatars uua
            ON uua.avatar_id = a.id
           AND uua.user_id = :user_id
        ORDER BY a.unlock_value ASC, a.id ASC
    ');
    $stmtAvatars->execute([':user_id' => $userId]);

    $avatars = [];
    foreach ($stmtAvatars->fetchAll() as $row) {
        $code = (string)$row['code'];
        $unlockType = (string)$row['unlock_type'];
        $unlocked = ($unlockType === 'initial') || ((int)$row['is_unlocked_row'] === 1);

        $avatars[] = [
            'code'         => $code,
            'name'         => (string)$row['name'],
            'image_path'   => (string)$row['image_path'],
            'unlock_type'  => $unlockType,
            'unlock_value' => (int)$row['unlock_value'],
            'unlocked'     => $unlocked,
            'selected'     => ($code === $selectedCode),
        ];
    }

    echo json_encode([
        'status'    => 'success',
        'logged_in' => true,
        'avatars'   => $avatars,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('avatar/list error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'アバター一覧の取得に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
