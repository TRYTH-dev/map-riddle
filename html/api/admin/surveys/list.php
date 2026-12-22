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


    $surveys = $query('SELECT s.*,
        (SELECT COUNT(*) FROM survey_questions WHERE survey_id = s.id) AS question_count,
        (SELECT COUNT(*) FROM survey_responses WHERE survey_id = s.id) AS response_count
        FROM surveys s ORDER BY s.id DESC')->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode(['status' => 'ok', 'surveys' => $surveys], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
