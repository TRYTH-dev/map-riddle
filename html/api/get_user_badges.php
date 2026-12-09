<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();
    $userId = null;

    // 1. セッションに email がある場合は users テーブルの正規 id を最優先で取得
    $email = $_SESSION['user']['email'] ?? $_SESSION['email'] ?? null;
    if (!empty($email)) {
        $uStmt = $pdo->prepare('SELECT id FROM users WHERE email = :email LIMIT 1');
        $uStmt->execute([':email' => trim((string)$email)]);
        $userRow = $uStmt->fetch();
        if ($userRow && isset($userRow['id'])) {
            $userId = (int)$userRow['id'];
            $_SESSION['user_id'] = $userId;
        }
    }

    // 2. email で引けなかった場合のみセッションの user_id を使用
    if ($userId === null) {
        $rawUserId = $_SESSION['user_id'] ?? $_SESSION['id'] ?? $_SESSION['user']['id'] ?? null;
        if ($rawUserId !== null && ctype_digit((string)$rawUserId) && (int)$rawUserId > 0) {
            $userId = (int)$rawUserId;
        }
    }

    // 未ログインの場合
    if ($userId === null) {
        echo json_encode([
            'status'    => 'ok',
            'logged_in' => false,
            'badges'    => [],
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    // 3. init.sql の user_badges 定義（spot_id, acquired_at）に合わせて取得
    $stmt = $pdo->prepare(
        "SELECT spot_id, DATE_FORMAT(acquired_at, '%Y.%m.%d') AS earned_date
         FROM user_badges
         WHERE user_id = :user_id
         ORDER BY spot_id ASC"
    );
    $stmt->execute([':user_id' => $userId]);
    $badges = $stmt->fetchAll();

    echo json_encode([
        'status'    => 'ok',
        'logged_in' => true,
        'user_id'   => $userId,
        'badges'    => $badges,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('get_user_badges error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'    => 'error',
        'logged_in' => false,
        'message'   => $e->getMessage(),
        'badges'    => [],
    ], JSON_UNESCAPED_UNICODE);
}