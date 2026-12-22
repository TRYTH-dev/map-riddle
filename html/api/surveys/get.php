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
    require_once __DIR__ . '/../config/db.php';
    require_once __DIR__ . '/../lib/bootstrap.php';
    startApiSession();
    $userId = (int)($_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? 0);
    if ($userId <= 0) {
        tieupError(401, 'login required');
    }
    $pdo = getDbConnection();

    $query = static function (string $sql, array $params = []) use ($pdo): PDOStatement {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    };


    $id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
    if (!$id || $id < 1) {
        tieupError(404, 'survey not found');
    }
    $pdo->beginTransaction();
    $survey = $query("SELECT id, title, description, reward_coins, partner_id FROM surveys
        WHERE id = ? AND status = 'published'
        AND (starts_at IS NULL OR starts_at <= NOW())
        AND (ends_at IS NULL OR ends_at > NOW())", [$id])->fetch(PDO::FETCH_ASSOC);
    if (!$survey) {
        tieupError(404, 'survey not found');
    }
    $responded = (bool)$query('SELECT id FROM survey_responses WHERE survey_id = ? AND user_id = ?',
        [$id, $userId])->fetchColumn();
    $questions = $query('SELECT id, type, title, options_json, is_required FROM survey_questions
        WHERE survey_id = ? ORDER BY sort_order, id', [$id])->fetchAll(PDO::FETCH_ASSOC);
    foreach ($questions as &$q) {
        $q['options'] = json_decode($q['options_json'] ?? 'null', true);
        $q['is_required'] = (bool)$q['is_required'];
        unset($q['options_json']);
    }
    unset($q);
    $pdo->commit();

    echo json_encode(['status' => 'ok', 'survey' => $survey, 'questions' => $questions, 'already_responded' => $responded], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
