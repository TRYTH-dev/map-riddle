<?php
declare(strict_types=1);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    exit;
}
header('Cache-Control: no-store');
header('Referrer-Policy: no-referrer');
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../lib/admin_guard.php';
require_once __DIR__ . '/../lib/partner_portal.php';

session_start();
$pdo = getDbConnection();
$token = is_string($_GET['t'] ?? null) ? $_GET['t'] : null;
$partner = partnerPortalFindByToken($pdo, $token);
if (!$partner) {
    spotAdminNotFoundPage();
}

$loginId = is_string($_POST['login_id'] ?? null) ? trim($_POST['login_id']) : '';
if (!preg_match('/^.{1,191}$/usD', $loginId)) {
    $loginId = '';
}
$password = is_string($_POST['password'] ?? null) ? $_POST['password'] : '';
$ip = partnerPortalClientIp();
$url = '/partner.php?t=' . $token;
if (partnerPortalAttemptBlocked($pdo, $loginId, $ip)) {
    header('Location: ' . $url . '&err=1');
    exit;
}

$stmt = $pdo->prepare('SELECT id, login_id, password_hash FROM partner_credentials
    WHERE login_id = ? AND partner_id = ? AND is_active = 1');
$stmt->execute([$loginId, $partner['id']]);
$credential = $stmt->fetch(PDO::FETCH_ASSOC);
$success = $credential && !str_contains($password, chr(0))
    && password_verify($password, $credential['password_hash']);
partnerPortalRecordAttempt($pdo, $loginId, $ip, $success);
if (!$success) {
    header('Location: ' . $url . '&err=1');
    exit;
}

$stmt = $pdo->prepare('UPDATE partner_credentials SET last_login_at = NOW() WHERE id = ?');
$stmt->execute([$credential['id']]);
session_regenerate_id(true);
$_SESSION['partner_portal'] = [
    'partner_id' => (int)$partner['id'],
    'credential_id' => (int)$credential['id'],
    'login_id' => $credential['login_id'],
];
header('Location: ' . $url);
