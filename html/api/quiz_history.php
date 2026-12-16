<?php
declare(strict_types=1);

session_start();
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode([
        'status'  => 'error',
        'message' => 'Method Not Allowed',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

$rawSpotId = $_GET['spot_id'] ?? null;
$spotId = is_string($rawSpotId) && preg_match('/^[1-9][0-9]*$/', trim($rawSpotId))
    ? filter_var(trim($rawSpotId), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
    : false;

if ($spotId === false) {
    http_response_code(400);
    echo json_encode([
        'status'  => 'error',
        'message' => 'spot_id は正の整数で指定してください',
    ], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/progress.php';

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        echo json_encode([
            'status'    => 'guest',
            'logged_in' => false,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmt = $pdo->prepare('
        SELECT
            q.id AS quiz_id,
            q.question_text,
            q.choice_1,
            q.choice_2,
            q.choice_3,
            q.choice_4,
            q.correct_choice,
            q.explanation,
            ql.selected_choice,
            ql.is_correct,
            ql.answered_at
        FROM quizzes q
        INNER JOIN quiz_logs ql
            ON ql.quiz_id = q.id
           AND ql.user_id = :user_id
        WHERE q.spot_id = :spot_id
          AND NOT EXISTS (
              SELECT 1
              FROM quiz_logs ql2
              WHERE ql2.user_id = ql.user_id
                AND ql2.quiz_id = ql.quiz_id
                AND (
                    ql2.answered_at > ql.answered_at
                    OR (ql2.answered_at = ql.answered_at AND ql2.id > ql.id)
                )
          )
        ORDER BY q.id ASC
    ');
    $stmt->execute([
        ':user_id' => $userId,
        ':spot_id' => (int)$spotId,
    ]);

    $items = [];
    foreach ($stmt->fetchAll() as $row) {
        $items[] = [
            'quiz_id'         => (int)$row['quiz_id'],
            'question_text'   => (string)($row['question_text'] ?? ''),
            'choices'         => [
                (string)($row['choice_1'] ?? ''),
                (string)($row['choice_2'] ?? ''),
                (string)($row['choice_3'] ?? ''),
                (string)($row['choice_4'] ?? ''),
            ],
            'correct_choice'  => (int)$row['correct_choice'],
            'selected_choice' => (int)$row['selected_choice'],
            'is_correct'      => ((int)$row['is_correct'] === 1),
            'explanation'     => (string)($row['explanation'] ?? ''),
            'answered_at'     => (string)($row['answered_at'] ?? ''),
        ];
    }

    echo json_encode([
        'status'  => 'success',
        'spot_id' => (int)$spotId,
        'items'   => $items,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('quiz_history error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode([
        'status'  => 'error',
        'message' => 'クイズ履歴取得エラー',
    ], JSON_UNESCAPED_UNICODE);
}
