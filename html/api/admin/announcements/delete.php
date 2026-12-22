<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function announcementDeleteError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    announcementDeleteError(405, 'method not allowed');
}

try {
    require_once dirname(__DIR__, 2) . '/config/db.php';
    require_once dirname(__DIR__, 2) . '/lib/admin_guard.php';

    $pdo = getDbConnection();
    requireSpotAdminUser($pdo);

    $input = json_decode((string)file_get_contents('php://input'));
    if (!$input instanceof stdClass) {
        announcementDeleteError(400, 'invalid payload');
    }
    if (!is_int($input->id ?? null) || $input->id <= 0) {
        announcementDeleteError(400, 'invalid id');
    }

    $pdo->beginTransaction();
    $stmt = $pdo->prepare('DELETE FROM announcement_reads WHERE announcement_id = ?');
    $stmt->execute([$input->id]);
    $stmt = $pdo->prepare('DELETE FROM announcements WHERE id = ?');
    $stmt->execute([$input->id]);
    if ($stmt->rowCount() === 0) {
        $pdo->rollBack();
        announcementDeleteError(404, 'announcement not found');
    }
    $pdo->commit();

    echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('[admin/announcements/delete] ' . $e->getMessage());
    announcementDeleteError(500, 'internal server error');
}
