<?php
header('Content-Type: application/json; charset=utf-8');

$spotId = isset($_GET['spot_id']) ? (int)$_GET['spot_id'] : 0;
if ($spotId <= 0) {
    http_response_code(400);
    echo json_encode(['error' => 'spot_id is required']);
    exit;
}

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();
} catch (Throwable $e) {
    error_log('get_quizzes DB error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['error' => 'DB接続失敗'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $stmt = $pdo->prepare("
        SELECT
            s.name AS spot_name,
            s.latitude,
            s.longitude,
            q.id,
            q.question_text,
            q.choice_1,
            q.choice_2,
            q.choice_3,
            q.choice_4,
            q.correct_choice,
            q.explanation,
            q.question_order
        FROM quizzes q
        JOIN spots s ON q.spot_id = s.id
        WHERE q.spot_id = :spot_id
        ORDER BY q.question_order ASC
    ");
    $stmt->execute([':spot_id' => $spotId]);
    $quizzes = $stmt->fetchAll(PDO::FETCH_ASSOC);

    echo json_encode($quizzes, JSON_UNESCAPED_UNICODE);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}