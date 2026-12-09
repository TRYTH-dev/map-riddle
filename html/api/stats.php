<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

$rawUserId = $_SESSION['user']['id'] ?? $_SESSION['user_id'] ?? $_SESSION['id'] ?? null;
$userId = ($rawUserId !== null && $rawUserId !== '' && is_numeric($rawUserId) && (int)$rawUserId > 0)
    ? (int)$rawUserId
    : null;

if ($userId === null) {
    http_response_code(401);
    echo json_encode(['status' => 'error', 'message' => 'login required'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    // 獲得バッジ数
    $stmtBadges = $pdo->prepare('SELECT COUNT(*) FROM user_badges WHERE user_id = :uid');
    $stmtBadges->execute([':uid' => $userId]);
    $totalBadges = (int)$stmtBadges->fetchColumn();

    // 総スポット数
    $totalSpots = (int)$pdo->query('SELECT COUNT(*) FROM spots')->fetchColumn();

    // 総解答数・正解数
    $stmtAnswers = $pdo->prepare(
        'SELECT
            COUNT(*) AS total_answers,
            COALESCE(SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct_answers
         FROM quiz_logs
         WHERE user_id = :uid'
    );
    $stmtAnswers->execute([':uid' => $userId]);
    $answerRow = $stmtAnswers->fetch();
    $totalAnswers = (int)($answerRow['total_answers'] ?? 0);
    $correctAnswers = (int)($answerRow['correct_answers'] ?? 0);
    $correctRate = $totalAnswers === 0 ? 0 : round(($correctAnswers / $totalAnswers) * 100, 1);

    // 合計得点：1問以上解答したスポットごとに「ユニーク正解クイズ数 / そのスポットの問題総数 * 100」を四捨五入して合算
    $stmtSpotScores = $pdo->prepare(
        'SELECT
            q.spot_id,
            COUNT(DISTINCT q.id) AS total_quizzes,
            COUNT(DISTINCT CASE WHEN ql.id IS NOT NULL THEN q.id END) AS answered_quizzes,
            COUNT(DISTINCT CASE WHEN ql.is_correct = 1 THEN q.id END) AS correct_quizzes
         FROM quizzes q
         LEFT JOIN quiz_logs ql ON ql.quiz_id = q.id AND ql.user_id = :uid
         GROUP BY q.spot_id
         HAVING answered_quizzes > 0'
    );
    $stmtSpotScores->execute([':uid' => $userId]);
    $totalScore = 0;
    foreach ($stmtSpotScores->fetchAll() as $row) {
        $totalQ = (int)$row['total_quizzes'];
        if ($totalQ > 0) {
            $totalScore += (int)round(((int)$row['correct_quizzes'] / $totalQ) * 100);
        }
    }

    // 最近の解答履歴（新しい順最大20件）
    $stmtHistory = $pdo->prepare(
        'SELECT
            q.spot_id,
            s.name AS spot_name,
            ql.quiz_id,
            ql.is_correct,
            ql.answered_at
         FROM quiz_logs ql
         INNER JOIN quizzes q ON q.id = ql.quiz_id
         INNER JOIN spots s ON s.id = q.spot_id
         WHERE ql.user_id = :uid
         ORDER BY ql.answered_at DESC, ql.id DESC
         LIMIT 20'
    );
    $stmtHistory->execute([':uid' => $userId]);
    $history = [];
    foreach ($stmtHistory->fetchAll() as $r) {
        $history[] = [
            'spot_id' => (int)$r['spot_id'],
            'spot_name' => (string)$r['spot_name'],
            'quiz_id' => (int)$r['quiz_id'],
            'is_correct' => ((int)$r['is_correct'] === 1),
            'answered_at' => (string)$r['answered_at'],
        ];
    }

    echo json_encode([
        'status' => 'ok',
        'total_badges' => $totalBadges,
        'total_spots' => $totalSpots,
        'total_answers' => $totalAnswers,
        'correct_answers' => $correctAnswers,
        'correct_rate' => $correctRate,
        'total_score' => $totalScore,
        'history' => $history,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('stats.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
