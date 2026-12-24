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

// period: total（累計）/ weekly（週間・直近7日）/ daily（デイリー・今日）
// metric: level（レベル・累計のみ）/ stamps（スタンプ）/ steps（歩数）
$period = $_GET['period'] ?? 'total';
$metric = $_GET['metric'] ?? 'level';
$allowed = [
    'total' => ['level', 'stamps', 'steps'],
    'weekly' => ['stamps', 'steps'],
    'daily' => ['stamps', 'steps'],
];
if (!isset($allowed[$period]) || !in_array($metric, $allowed[$period], true)) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => 'invalid period or metric'], JSON_UNESCAPED_UNICODE);
    exit;
}

$limit = isset($_GET['limit']) && is_numeric($_GET['limit'])
    ? max(1, min(100, (int)$_GET['limit']))
    : 50;

require_once __DIR__ . '/config/db.php';

try {
    $pdo = getDbConnection();

    // 自分のニックネーム登録状況（初回登録モーダル判定用）
    $stmtMe = $pdo->prepare('SELECT nickname FROM users WHERE id = :id');
    $stmtMe->execute([':id' => $userId]);
    $myNickname = $stmtMe->fetchColumn();
    $myNickname = ($myNickname === false || $myNickname === null || $myNickname === '')
        ? null
        : (string)$myNickname;

    // 期間の開始日時（weekly=直近7日、daily=今日0時）
    $since = null;
    if ($period === 'weekly') {
        $since = date('Y-m-d 00:00:00', strtotime('-6 days'));
    } elseif ($period === 'daily') {
        $since = date('Y-m-d 00:00:00');
    }

    if ($metric === 'level') {
        $sql = 'SELECT
                    u.id AS user_id,
                    u.nickname AS nickname,
                    COALESCE(p.level, 1) AS value,
                    COALESCE(p.xp_total, 0) AS sub_value
                FROM users u
                LEFT JOIN user_progress p ON p.user_id = u.id
                WHERE u.nickname IS NOT NULL AND u.nickname <> \'\'
                ORDER BY value DESC, sub_value DESC, u.id ASC
                LIMIT :limit';
        $stmt = $pdo->prepare($sql);
    } elseif ($metric === 'stamps') {
        $sql = 'SELECT
                    u.id AS user_id,
                    u.nickname AS nickname,
                    COUNT(b.id) AS value,
                    0 AS sub_value
                FROM users u
                LEFT JOIN user_badges b ON b.user_id = u.id'
                . ($since !== null ? ' AND b.acquired_at >= :since' : '') . '
                WHERE u.nickname IS NOT NULL AND u.nickname <> \'\'
                GROUP BY u.id, u.nickname
                ORDER BY value DESC, u.id ASC
                LIMIT :limit';
        $stmt = $pdo->prepare($sql);
        if ($since !== null) {
            $stmt->bindValue(':since', $since);
        }
    } else { // steps
        $sql = 'SELECT
                    u.id AS user_id,
                    u.nickname AS nickname,
                    COALESCE(SUM(s.steps), 0) AS value,
                    0 AS sub_value
                FROM users u
                LEFT JOIN user_steps_daily s ON s.user_id = u.id'
                . ($since !== null ? ' AND s.step_date >= DATE(:since)' : '') . '
                WHERE u.nickname IS NOT NULL AND u.nickname <> \'\'
                GROUP BY u.id, u.nickname
                ORDER BY value DESC, u.id ASC
                LIMIT :limit';
        $stmt = $pdo->prepare($sql);
        if ($since !== null) {
            $stmt->bindValue(':since', $since);
        }
    }
    $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $stmt->execute();

    $ranking = [];
    $rank = 0;
    $prevValue = null;
    $prevSub = null;
    foreach ($stmt->fetchAll() as $i => $row) {
        $value = (int)$row['value'];
        $sub = (int)$row['sub_value'];
        if ($value !== $prevValue || $sub !== $prevSub) {
            $rank = $i + 1;
            $prevValue = $value;
            $prevSub = $sub;
        }
        $ranking[] = [
            'rank' => $rank,
            'user_id' => (int)$row['user_id'],
            'nickname' => (string)$row['nickname'],
            'value' => $value,
            'is_me' => (int)$row['user_id'] === $userId,
        ];
    }

    echo json_encode([
        'status' => 'ok',
        'period' => $period,
        'metric' => $metric,
        'my_nickname' => $myNickname,
        'ranking' => $ranking,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('ranking.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
