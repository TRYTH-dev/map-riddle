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

    $data = json_decode(file_get_contents('php://input'));
    if (!is_object($data)) {
        tieupError(400, 'invalid body');
    }
    $id = $data->survey_id ?? null;
    if ((!is_int($id) || $id <= 0)) {
        tieupError(400, 'invalid id');
    }

    if (!is_object($data->answers ?? null)) {
        tieupError(400, 'answers must be an object');
    }
    $pdo->beginTransaction();
    $survey = $query("SELECT id, title, description, reward_coins, partner_id FROM surveys
        WHERE id = ? AND status = 'published'
        AND (starts_at IS NULL OR starts_at <= NOW())
        AND (ends_at IS NULL OR ends_at > NOW()) FOR UPDATE", [$id])->fetch(PDO::FETCH_ASSOC);
    if (!$survey) {
        tieupError(404, 'survey not found');
    }
    $responded = (bool)$query('SELECT id FROM survey_responses WHERE survey_id = ? AND user_id = ?',
        [$id, $userId])->fetchColumn();
    $questions = $query('SELECT id, type, title, options_json, is_required FROM survey_questions
        WHERE survey_id = ? ORDER BY sort_order, id', [$id])->fetchAll(PDO::FETCH_ASSOC);
    if ($responded) {
        tieupError(409, 'already responded');
    }
    $answers = (array)$data->answers;
    $rows = [];
    foreach ($questions as $q) {
        $qid = $q['id'];
        $required = (bool)$q['is_required'];
        if (!array_key_exists($qid, $answers)) {
            if ($required) {
                tieupError(400, "missing answer for $qid");
            }
            continue;
        }
        $value = $answers[$qid];
        unset($answers[$qid]);
        $options = json_decode($q['options_json'] ?? '[]', true);
        switch ($q['type']) {
            case 'single':
                if (!is_string($value) || !in_array($value, $options, true)) {
                    tieupError(400, 'invalid selection');
                }
                break;
            case 'multi':
                if (!is_array($value) || ($required && !$value)) {
                    tieupError(400, 'invalid selections');
                }
                $seen = [];
                foreach ($value as $item) {
                    if (!is_string($item) || !in_array($item, $options, true) || isset($seen[$item])) {
                        tieupError(400, 'invalid or repeated option');
                    }
                    $seen[$item] = true;
                }
                $value = json_encode($value, JSON_UNESCAPED_UNICODE);
                break;
            case 'text':
                if (!is_string($value) || ($required && trim($value) === '')
                    || !preg_match('/^.{0,1000}$/usD', $value)) {
                    tieupError(400, 'invalid text');
                }
                break;
            case 'rating':
                if (!is_int($value) || $value < 1 || $value > 5) {
                    tieupError(400, 'invalid rating');
                }
                $value = (string)$value;
                break;
            default:
                tieupError(400, 'unknown question type');
        }
        $rows[$qid] = $value;
    }
    if ($answers) {
        tieupError(400, 'unknown question');
    }
    try {
        $query('INSERT INTO survey_responses (survey_id, user_id) VALUES (?, ?)', [$id, $userId]);
    } catch (PDOException $e) {
        if (($e->errorInfo[1] ?? null) === 1062) {
            tieupError(409, 'already responded');
        }
        throw $e;
    }
    $responseId = (int)$pdo->lastInsertId();
    $insert = $pdo->prepare('INSERT INTO survey_answers (response_id, question_id, value_text) VALUES (?, ?, ?)');
    foreach ($rows as $qid => $value) {
        $insert->execute([$responseId, $qid, $value]);
    }
    $reward = (int)$survey['reward_coins'];
    if ($reward > 0) {
        require_once __DIR__ . '/../lib/progress.php';
        progressGrantCoins($pdo, $userId, $reward, 'survey_reward', $id);
    }
    $pdo->commit();
    echo json_encode(['status' => 'ok', 'reward_coins' => $reward], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
