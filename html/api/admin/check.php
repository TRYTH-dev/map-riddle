<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require_once dirname(__DIR__) . '/config/db.php';
require_once dirname(__DIR__) . '/lib/admin_guard.php';

if (strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? '')) !== 'GET') {
    spotAdminNotFound();
}

$pdo = getDbConnection();
$adminUser = findSpotAdminUser($pdo);
if ($adminUser === null) {
    spotAdminNotFound();
}

http_response_code(200);
echo json_encode([
    'status'        => 'ok',
    'is_spot_admin' => true,
], JSON_UNESCAPED_UNICODE);
