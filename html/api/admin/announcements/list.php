<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(200);
    exit;
}

function announcementListError(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    announcementListError(405, 'method not allowed');
}

try {
    require_once dirname(__DIR__, 2) . '/config/db.php';
    require_once dirname(__DIR__, 2) . '/lib/admin_guard.php';

    $pdo = getDbConnection();
    requireSpotAdminUser($pdo);


    $stmt = $pdo->prepare('SELECT * FROM announcements ORDER BY id DESC LIMIT 100');
    $stmt->execute();
    $rows = [];
    while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
        foreach (['id', 'created_by', 'partner_id', 'priority'] as $field) {
            if (isset($row[$field])) {
                $row[$field] = (int)$row[$field];
            }
        }
        $row['is_popup'] = (bool)$row['is_popup'];
        $rows[] = $row;
    }

    echo json_encode(['status' => 'ok', 'announcements' => $rows], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('[admin/announcements/list] ' . $e->getMessage());
    announcementListError(500, 'internal server error');
}
