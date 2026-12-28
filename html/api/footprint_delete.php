<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/progress.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'login required'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $tables = ['user_visited_cells', 'user_daily_distances', 'user_steps_daily'];
    $deleted = [];

    $pdo->beginTransaction();
    foreach ($tables as $table) {
        $exists = $pdo->prepare(
            'SELECT COUNT(*) FROM information_schema.TABLES
              WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :table'
        );
        $exists->execute([':table' => $table]);
        if ((int)$exists->fetchColumn() === 0) {
            $deleted[$table] = 0;
            continue;
        }
        $stmt = $pdo->prepare("DELETE FROM {$table} WHERE user_id = :user_id");
        $stmt->execute([':user_id' => $userId]);
        $deleted[$table] = $stmt->rowCount();
    }
    $pdo->commit();

    echo json_encode(['status' => 'success', 'deleted' => $deleted], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('footprint_delete error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => '足あと削除エラー'], JSON_UNESCAPED_UNICODE);
}
