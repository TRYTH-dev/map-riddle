<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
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
        http_response_code(401);
        echo json_encode([
            'status'  => 'error',
            'message' => 'ログインが必要です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody !== false ? $rawBody : '', true);
    if (!is_array($body) || !isset($body['code']) || !is_string($body['code'])) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => '衣装コードが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $code = trim($body['code']);
    if ($code === '') {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => '衣装コードが不正です',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmtAvatar = $pdo->prepare('
        SELECT id, code, name, image_path, unlock_type
        FROM avatars
        WHERE code = :code
        LIMIT 1
    ');
    $stmtAvatar->execute([':code' => $code]);
    $avatarRow = $stmtAvatar->fetch();

    if (!$avatarRow) {
        http_response_code(400);
        echo json_encode([
            'status'  => 'error',
            'message' => '指定された衣装が存在しません',
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $avatarId = (int)$avatarRow['id'];
    if ((string)$avatarRow['unlock_type'] !== 'initial') {
        $stmtUnlocked = $pdo->prepare('
            SELECT 1
            FROM user_unlocked_avatars
            WHERE user_id = :user_id AND avatar_id = :avatar_id
            LIMIT 1
        ');
        $stmtUnlocked->execute([
            ':user_id'   => $userId,
            ':avatar_id' => $avatarId,
        ]);

        if ($stmtUnlocked->fetchColumn() === false) {
            http_response_code(403);
            echo json_encode([
                'status'  => 'error',
                'message' => 'この衣装はまだ解放されていません',
            ], JSON_UNESCAPED_UNICODE);
            exit;
        }
    }

    $stmtUpsert = $pdo->prepare('
        INSERT INTO user_avatar (user_id, avatar_id)
        VALUES (:user_id, :insert_avatar_id)
        ON DUPLICATE KEY UPDATE avatar_id = :update_avatar_id, updated_at = CURRENT_TIMESTAMP
    ');
    $stmtUpsert->execute([
        ':user_id'          => $userId,
        ':insert_avatar_id' => $avatarId,
        ':update_avatar_id' => $avatarId,
    ]);

    echo json_encode([
        'status' => 'success',
        'avatar' => [
            'code'       => (string)$avatarRow['code'],
            'name'       => (string)$avatarRow['name'],
            'image_path' => (string)$avatarRow['image_path'],
        ],
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('avatar/select error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => '衣装の変更に失敗しました',
    ], JSON_UNESCAPED_UNICODE);
}
