<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit;
}

function tieupError(int $code, string $message): void
{
    global $pdo;
    if ($pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    http_response_code($code);
    echo json_encode(['status' => 'error', 'message' => $message], JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    tieupError(405, 'method not allowed');
}

try {
    require_once __DIR__ . '/../../config/db.php';
    require_once __DIR__ . '/../../lib/admin_guard.php';
    if (session_status() === PHP_SESSION_NONE) {
        session_start();
    }
    $pdo = getDbConnection();
    $admin = requireSpotAdminUser($pdo);
    $query = static function (string $sql, array $params = []) use ($pdo): PDOStatement {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    };


    $partners = $query('SELECT * FROM partners ORDER BY id DESC')->fetchAll(PDO::FETCH_ASSOC);
    $members = $query('SELECT partner_id, user_id FROM partner_members')->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_COLUMN);
    $spots = $query('SELECT partner_id, spot_id FROM partner_spots')->fetchAll(PDO::FETCH_GROUP | PDO::FETCH_COLUMN);
    foreach ($partners as &$partner) {
        $partner['member_user_ids'] = array_map('intval', $members[$partner['id']] ?? []);
        $partner['spot_ids'] = array_map('intval', $spots[$partner['id']] ?? []);
    }
    unset($partner);

    echo json_encode(['status' => 'ok', 'partners' => $partners], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
