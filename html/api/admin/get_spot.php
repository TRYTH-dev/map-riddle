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
requireSpotAdminUser($pdo);

$rawId = $_GET['id'] ?? null;
if (!is_string($rawId)) {
    spotAdminNotFound();
}
$trimmedId = trim($rawId);
if ($trimmedId === '' || !ctype_digit($trimmedId)) {
    spotAdminNotFound();
}
$spotId = (int)$trimmedId;
if ($spotId <= 0 || $spotId >= 2147483647) {
    spotAdminNotFound();
}

try {
    $stmtSpot = $pdo->prepare('SELECT * FROM spots WHERE id = :id LIMIT 1');
    $stmtSpot->execute([':id' => $spotId]);
    $spotRow = $stmtSpot->fetch();
    if (!$spotRow) {
        spotAdminNotFound();
    }

    $spotRow['id'] = (int)$spotRow['id'];
    if (isset($spotRow['checkin_radius_m']) && $spotRow['checkin_radius_m'] !== null) {
        $spotRow['checkin_radius_m'] = (int)$spotRow['checkin_radius_m'];
    }

    $stmtQuizzes = $pdo->prepare('
        SELECT
            id,
            question_order,
            question_text,
            choice_1,
            choice_2,
            choice_3,
            choice_4,
            correct_choice,
            explanation,
            source_url
        FROM quizzes
        WHERE spot_id = :spot_id
        ORDER BY question_order ASC, id ASC
    ');
    $stmtQuizzes->execute([':spot_id' => $spotId]);
    $quizRows = $stmtQuizzes->fetchAll();

    $quizzes = [];
    foreach ($quizRows as $q) {
        $quizzes[] = [
            'id'             => (int)$q['id'],
            'question_order' => (int)$q['question_order'],
            'question_text'  => (string)($q['question_text'] ?? ''),
            'choice_1'       => (string)($q['choice_1'] ?? ''),
            'choice_2'       => (string)($q['choice_2'] ?? ''),
            'choice_3'       => (string)($q['choice_3'] ?? ''),
            'choice_4'       => (string)($q['choice_4'] ?? ''),
            'correct_choice' => (int)$q['correct_choice'],
            'explanation'    => (string)($q['explanation'] ?? ''),
            'source_url'     => (string)($q['source_url'] ?? ''),
        ];
    }

    $stmtBadgeUsers = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE spot_id = :spot_id');
    $stmtBadgeUsers->execute([':spot_id' => $spotId]);
    $badgeUserCount = (int)$stmtBadgeUsers->fetchColumn();

    $stmtQuizLogs = $pdo->prepare('
        SELECT COUNT(*)
        FROM quiz_logs ql
        INNER JOIN quizzes q ON q.id = ql.quiz_id
        WHERE q.spot_id = :spot_id
    ');
    $stmtQuizLogs->execute([':spot_id' => $spotId]);
    $quizLogCount = (int)$stmtQuizLogs->fetchColumn();

    http_response_code(200);
    echo json_encode([
        'status'  => 'ok',
        'spot'    => $spotRow,
        'quizzes' => $quizzes,
        'impact'  => [
            'badge_user_count' => $badgeUserCount,
            'quiz_log_count'   => $quizLogCount,
        ],
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('get_spot.php error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'スポット情報の取得に失敗しました。',
    ], JSON_UNESCAPED_UNICODE);
}
