<?php
declare(strict_types=1);

header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/admin_guard.php';
require_once __DIR__ . '/../lib/partner_portal.php';

session_start();
unset($_SESSION['partner_portal']);
$pdo = getDbConnection();
$token = is_string($_GET['t'] ?? null) ? $_GET['t'] : null;
$partner = partnerPortalFindByToken($pdo, $token);
if (!$partner) {
    spotAdminNotFoundPage();
}
header('Location: /partner.php?t=' . $token);
