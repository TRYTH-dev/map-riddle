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

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    $limit = isset($_GET['limit']) && is_numeric($_GET['limit'])
        ? max(1, min(100, (int)$_GET['limit']))
        : 50;

    // バッジ数と合計得点（stats.phpと同じ計算式）でランキング
    $stmt = $pdo->prepare(
        'SELECT
            u.id AS user_id,
            u.name AS user_name,
            COALESCE(b.badge_count, 0) AS badge_count,
            COALESCE(s.total_score, 0) AS total_score
         FROM users u
         LEFT JOIN (
            SELECT user_id, COUNT(*) AS badge_count
            FROM user_badges
            GROUP BY user_id
         ) b ON b.user_id = u.id
         LEFT JOIN (
            SELECT user_id, SUM(spot_score) AS total_score
            FROM (
                SELECT
                    ql.user_id,
                    q.spot_id,
                    ROUND(
                        COUNT(DISTINCT CASE WHEN ql.is_correct = 1 THEN q.id END)
                        / COUNT(DISTINCT q.id) * 100
                    ) AS spot_score
                FROM quizzes q
                INNER JOIN quiz_logs ql ON ql.quiz_id = q.id
                GROUP BY ql.user_id, q.spot_id
            ) per_spot
            GROUP BY user_id
         ) s ON s.user_id = u.id
         ORDER BY total_score DESC, badge_count DESC, u.id ASC
         LIMIT :limit'
    );
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->execute();

    $ranking = [];
    $rank = 0;
    $prevScore = null;
    $prevBadges = null;
    foreach ($stmt->fetchAll() as $i => $row) {
        $score = (int)$row['total_score'];
        $badges = (int)$row['badge_count'];
        if ($score !== $prevScore || $badges !== $prevBadges) {
            $rank = $i + 1;
            $prevScore = $score;
            $prevBadges = $badges;
        }
        $ranking[] = [
            'rank' => $rank,
            'user_id' => (int)$row['user_id'],
            'user_name' => (string)$row['user_name'],
            'badge_count' => $badges,
            'total_score' => $score,
            'is_me' => $userId !== null && (int)$row['user_id'] === $userId,
        ];
    }

    echo json_encode([
        'status' => 'ok',
        'ranking' => $ranking,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('ranking.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
