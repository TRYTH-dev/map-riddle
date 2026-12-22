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

function campaignCancelError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    campaignCancelError(405, 'method not allowed');
}

try {
    require_once dirname(__DIR__, 2) . '/config/db.php';
    require_once dirname(__DIR__, 2) . '/lib/admin_guard.php';

    $pdo = getDbConnection();
    requireSpotAdminUser($pdo);

    $input = json_decode((string)file_get_contents('php://input'));
    if (!$input instanceof stdClass) {
        campaignCancelError(400, 'invalid payload');
    }
    if (!is_int($input->id ?? null) || $input->id <= 0) {
        campaignCancelError(400, 'invalid id');
    }

    $stmt = $pdo->prepare("UPDATE push_campaigns SET status = 'canceled' WHERE id = ? AND status = 'scheduled'");
    $stmt->execute([$input->id]);
    if ($stmt->rowCount() === 0) {
        campaignCancelError(409, 'campaign is not cancelable');
    }

    echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[admin/campaigns/cancel] ' . $e->getMessage());
    campaignCancelError(500, 'internal server error');
}
