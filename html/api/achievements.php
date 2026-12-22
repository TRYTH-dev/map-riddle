<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    http_response_code(405);
    echo json_encode(['status' => 'error', 'message' => 'method not allowed'], JSON_UNESCAPED_UNICODE);
    exit;
}

require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/lib/progress.php';
require_once __DIR__ . '/lib/bonus.php';

try {
    $pdo = getDbConnection();
    $userId = progressResolveSessionUserId($pdo);

    if ($userId === null) {
        http_response_code(401);
        echo json_encode(['status' => 'error', 'message' => 'login required'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $stmtCleared = $pdo->prepare("
        SELECT COUNT(*)
        FROM xp_events
        WHERE user_id = :user_id AND event_type = 'spot_clear'
    ");
    $stmtCleared->execute([':user_id' => $userId]);
    $clearedSpots = max(0, (int)$stmtCleared->fetchColumn());

    $stmtAchieved = $pdo->prepare("
        SELECT ref_spot_id, MIN(created_at) AS achieved_at
        FROM xp_events
        WHERE user_id = :user_id AND event_type = 'achievement'
        GROUP BY ref_spot_id
    ");
    $stmtAchieved->execute([':user_id' => $userId]);

    $achievedByThreshold = [];
    foreach ($stmtAchieved->fetchAll() as $row) {
        $thresholdKey = (int)$row['ref_spot_id'];
        $achievedAt = ($row['achieved_at'] !== null && $row['achieved_at'] !== '')
            ? (string)$row['achieved_at']
            : null;
        $achievedByThreshold[$thresholdKey] = $achievedAt;
    }

    $thresholds = progressAchievementThresholds();
    ksort($thresholds, SORT_NUMERIC);

    $tiers = [];
    $nextTier = null;

    foreach ($thresholds as $threshold => $bonusXp) {
        $thresholdInt = (int)$threshold;
        $bonusXpInt = (int)$bonusXp;
        $achieved = array_key_exists($thresholdInt, $achievedByThreshold);
        $achievedAt = $achieved ? $achievedByThreshold[$thresholdInt] : null;

        $tiers[] = [
            'threshold'   => $thresholdInt,
            'bonus_xp'    => $bonusXpInt,
            'achieved'    => $achieved,
            'achieved_at' => $achievedAt,
        ];

        if (!$achieved && $nextTier === null) {
            $nextTier = [
                'threshold' => $thresholdInt,
                'bonus_xp'  => $bonusXpInt,
                'remaining' => max(0, $thresholdInt - $clearedSpots),
            ];
        }
    }

    try {
        $conquests = bonusConquestStatus($pdo, $userId);
    } catch (Throwable $e) {
        error_log('achievements conquests error: ' . $e->getMessage());
        $conquests = [];
    }

    echo json_encode([
        'status'        => 'ok',
        'conquests'     => $conquests,
        'cleared_spots' => $clearedSpots,
        'tiers'         => $tiers,
        'next_tier'     => $nextTier,
    ], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('achievements.php Error: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => 'internal server error'], JSON_UNESCAPED_UNICODE);
}
