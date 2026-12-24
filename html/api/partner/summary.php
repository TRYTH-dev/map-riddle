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
    require_once __DIR__ . '/../lib/partner_portal.php';
    startApiSession();
    $userId = (int)($_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? 0);
    $pdo = getDbConnection();

    $query = static function (string $sql, array $params = []) use ($pdo): PDOStatement {
        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    };


    $pdo->beginTransaction();
    $partner = partnerPortalSessionPartner($pdo);
    $requestedId = isset($_GET['partner_id']) ? (int)$_GET['partner_id'] : null;
    if ($partner && $requestedId !== null && (int)$partner['id'] !== $requestedId) {
        tieupError(403, 'access denied');
    }
    if (!$partner) {
        if ($userId <= 0) {
            tieupError(401, 'login required');
        }
        $partner = $query('SELECT p.id, p.name FROM partners p
            JOIN partner_members m ON m.partner_id = p.id
            WHERE m.user_id = ? AND p.is_active = 1 AND (? IS NULL OR p.id = ?) LIMIT 1',
            [$userId, $requestedId, $requestedId])->fetch(PDO::FETCH_ASSOC);
    }
    if (!$partner) {
        $pdo->commit();
        echo json_encode(['status' => 'ok', 'partner' => null], JSON_UNESCAPED_UNICODE);
        exit;
    }
    $params = [$partner['id']];
    $spots = $query('SELECT s.id AS spot_id, s.name,
        (SELECT COUNT(*) FROM user_badges b WHERE b.spot_id = s.id) AS badge_count,
        COUNT(l.id) AS quiz_attempts, COALESCE(SUM(l.is_correct = 1), 0) AS quiz_clears
        FROM partner_spots ps JOIN spots s ON s.id = ps.spot_id
        LEFT JOIN quizzes q ON q.spot_id = s.id
        LEFT JOIN quiz_logs l ON l.quiz_id = q.id
        WHERE ps.partner_id = ? GROUP BY s.id, s.name ORDER BY s.id', $params)->fetchAll(PDO::FETCH_ASSOC);
    foreach ($spots as &$spot) {
        $spot['quiz_clears'] = (int)$spot['quiz_clears'];
    }
    unset($spot);

    $surveys = $query("SELECT s.id, s.title, s.status, s.reward_coins,
        (SELECT COUNT(*) FROM survey_responses r WHERE r.survey_id = s.id) AS response_count
        FROM surveys s WHERE s.partner_id = ? AND s.status IN ('published', 'closed')
        ORDER BY s.id DESC", $params)->fetchAll(PDO::FETCH_ASSOC);
    foreach ($surveys as &$survey) {
        $questions = $query("SELECT q.id, q.type, q.title, q.options_json, COUNT(a.id) AS answer_count,
            AVG(CASE WHEN q.type = 'rating' THEN CAST(a.value_text AS UNSIGNED) END) AS rating_average
            FROM survey_questions q LEFT JOIN survey_answers a ON a.question_id = q.id
            WHERE q.survey_id = ? GROUP BY q.id, q.type, q.title, q.options_json, q.sort_order
            ORDER BY q.sort_order, q.id", [$survey['id']])->fetchAll(PDO::FETCH_ASSOC);
        foreach ($questions as &$q) {
            $average = $q['rating_average'];
            $options = json_decode($q['options_json'] ?? '[]', true);
            unset($q['options_json'], $q['rating_average']);
            if ($q['type'] === 'rating') {
                $q['rating_average'] = $average === null ? null : (float)$average;
                $q['rating_count'] = (int)$q['answer_count'];
            } elseif (in_array($q['type'], ['single', 'multi'], true)) {
                $counts = array_fill_keys($options, 0);
                $answers = $query('SELECT value_text FROM survey_answers WHERE question_id = ?', [$q['id']]);
                while ($row = $answers->fetch(PDO::FETCH_ASSOC)) {
                    $selected = $q['type'] === 'multi'
                        ? json_decode($row['value_text'], true) : [$row['value_text']];
                    foreach ($selected as $option) {
                        if (isset($counts[$option])) {
                            $counts[$option]++;
                        }
                    }
                }
                $q['option_counts'] = (object)$counts;
            }
        }
        unset($q);
        $survey['questions'] = $questions;
    }
    unset($survey);
    $pdo->commit();

    echo json_encode(['status' => 'ok', 'partner' => $partner, 'spots' => $spots, 'surveys' => $surveys], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log(__FILE__ . ' ' . $e->getMessage());
    tieupError(500, 'internal server error');
}
