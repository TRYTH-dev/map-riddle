<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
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

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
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

    $data = json_decode(file_get_contents('php://input'));
    if (!is_object($data)) {
        tieupError(400, 'invalid body');
    }
    $id = $data->id ?? null;
    if ((!is_int($id) || $id <= 0)) {
        tieupError(400, 'invalid id');
    }
    $pdo->beginTransaction();
    if (!$query('SELECT id FROM surveys WHERE id = ? FOR UPDATE', [$id])->fetchColumn()) {
        tieupError(404, 'not found');
    }
    $query('DELETE a FROM survey_answers a JOIN survey_responses r ON r.id = a.response_id
        WHERE r.survey_id = ?', [$id]);
    $query('DELETE FROM survey_responses WHERE survey_id = ?', [$id]);
    $query('DELETE FROM survey_questions WHERE survey_id = ?', [$id]);
    $query('DELETE FROM surveys WHERE id = ?', [$id]);
    $pdo->commit();
    echo json_encode(['status' => 'ok'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
