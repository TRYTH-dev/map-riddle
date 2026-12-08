<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';

$rawUserId = $_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? null;
if ($rawUserId === null) {
    echo json_encode([
        'status' => 'ok',
        'badges' => [],
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = getDbConnection();
    $stmt = $pdo->prepare(
        "SELECT spot_id, DATE_FORMAT(acquired_at, '%Y.%m.%d') AS earned_date
         FROM user_badges
         WHERE user_id = :user_id
         ORDER BY spot_id ASC"
    );
    $stmt->execute([':user_id' => (int)$rawUserId]);
    $badges = $stmt->fetchAll();

    echo json_encode([
        'status' => 'ok',
        'badges' => $badges,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('get_user_badges error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'badges' => [],
    ], JSON_UNESCAPED_UNICODE);
}
