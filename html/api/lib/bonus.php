<?php
declare(strict_types=1);

require_once __DIR__ . '/progress.php';

const BONUS_DAILY_STAGES = [
    3 => ['coins' => 20, 'items' => []],
    5 => ['coins' => 30, 'items' => ['hint_ticket' => 1]],
    10 => ['coins' => 100, 'items' => ['range_ticket' => 1]],
    30 => ['coins' => 200, 'items' => []],
    50 => ['coins' => 300, 'items' => ['hint_ticket' => 1]],
    80 => ['coins' => 500, 'items' => []],
    100 => ['coins' => 1000, 'items' => ['range_ticket' => 1]],
];

const BONUS_STREAK_MILESTONES = [
    7 => ['coins' => 50, 'items' => []],
    30 => ['coins' => 200, 'items' => ['xp_boost' => 1]],
    100 => ['coins' => 500, 'items' => []],
];

const BONUS_NO_HINT_XP = 20;
const BONUS_FIRST_TRY_XP = 30;
const BONUS_DAILY_DISTANCE_THRESHOLD_M = 5000;
// 仕様案の下限を仮置き。金額はこの定数だけで調整可能。
const BONUS_DAILY_DISTANCE_COINS = 10;
const BONUS_PREF_COINS_PER_SPOT = 10;
const BONUS_PREF_COINS_CAP = 300;
const BONUS_CATEGORY_COINS = 200;
const BONUS_CONQUEST_MIN_SPOTS = 3;

function bonusTodayJst(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('Asia/Tokyo')))->format('Y-m-d');
}

function bonusClaim(PDO $pdo, int $userId, string $code, string $refKey): bool
{
    $stmt = $pdo->prepare('INSERT IGNORE INTO bonus_claims (user_id, bonus_code, ref_key) VALUES (?, ?, ?)');
    $stmt->execute([$userId, $code, $refKey]);
    return $stmt->rowCount() === 1;
}

function bonusCountTodayClears(PDO $pdo, int $userId, string $date): int
{
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM xp_events
        WHERE user_id = ? AND event_type = 'spot_clear' AND DATE(created_at) = ?");
    $stmt->execute([$userId, $date]);
    return (int)$stmt->fetchColumn();
}

function bonusStreakFromDates(array $dates, string $today): array
{
    $set = array_fill_keys($dates, true);
    $days = 0;
    $start = null;
    $day = new DateTimeImmutable($today, new DateTimeZone('Asia/Tokyo'));
    while (isset($set[$day->format('Y-m-d')])) {
        $start = $day->format('Y-m-d');
        $days++;
        $day = $day->modify('-1 day');
    }
    return ['days' => $days, 'start' => $start];
}

function bonusStreakForUser(PDO $pdo, int $userId, string $today): array
{
    $stmt = $pdo->prepare("SELECT DISTINCT DATE(created_at) AS clear_date FROM xp_events
        WHERE user_id = ? AND event_type = 'spot_clear' AND DATE(created_at) <= ?
        ORDER BY clear_date DESC LIMIT 400");
    $stmt->execute([$userId, $today]);
    return bonusStreakFromDates($stmt->fetchAll(PDO::FETCH_COLUMN), $today);
}

function bonusPrefectureCoins(int $spotCount): int
{
    return $spotCount < BONUS_CONQUEST_MIN_SPOTS
        ? 0 : min($spotCount * BONUS_PREF_COINS_PER_SPOT, BONUS_PREF_COINS_CAP);
}

// 呼び出し元のトランザクション内で、スポットの初回クリアXP付与後に実行する。
function bonusEvaluateOnClear(PDO $pdo, int $userId, int $spotId, array $ctx): array
{
    $bonuses = [];
    $grant = static function (string $code, string $ref, string $reason, int $coins, array $items = [])
        use ($pdo, $userId, $spotId, &$bonuses): void {
        if (!bonusClaim($pdo, $userId, $code, $ref)) {
            return;
        }
        progressGrantCoins($pdo, $userId, $coins, $reason, $spotId);
        $added = [];
        foreach ($items as $itemCode => $qty) {
            $actual = progressGrantItem($pdo, $userId, $itemCode, $qty, $reason, $spotId);
            if ($actual > 0) {
                $added[] = ['code' => $itemCode, 'quantity' => $actual];
            }
        }
        $bonuses[] = ['code' => $code, 'ref' => $ref, 'coins' => $coins, 'xp' => 0, 'items' => $added];
    };

    $today = bonusTodayJst();
    $count = bonusCountTodayClears($pdo, $userId, $today);
    if (isset(BONUS_DAILY_STAGES[$count])) {
        $stage = BONUS_DAILY_STAGES[$count];
        $grant('daily_spots', "$today:$count", 'daily_bonus', $stage['coins'], $stage['items']);
    }

    $streak = bonusStreakForUser($pdo, $userId, $today);
    $days = $streak['days'];
    if (isset(BONUS_STREAK_MILESTONES[$days])) {
        $stage = BONUS_STREAK_MILESTONES[$days];
        $grant('streak', $streak['start'] . ':' . $days, 'streak_bonus', $stage['coins'], $stage['items']);
    }

    $stmt = $pdo->prepare('SELECT prefecture, category FROM spots WHERE id = ?');
    $stmt->execute([$spotId]);
    $spot = $stmt->fetch(PDO::FETCH_ASSOC);
    foreach (['prefecture' => 'pref_conquest', 'category' => 'category_conquest'] as $column => $code) {
        $name = $spot[$column] ?? '';
        if ($name === '') {
            continue;
        }
        $stmt = $pdo->prepare("SELECT COUNT(*) AS total, COUNT(b.spot_id) AS cleared
            FROM spots s LEFT JOIN user_badges b ON b.spot_id = s.id AND b.user_id = ?
            WHERE s.$column = ?");
        $stmt->execute([$userId, $name]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        $total = (int)$row['total'];
        if ($total >= BONUS_CONQUEST_MIN_SPOTS && (int)$row['cleared'] === $total) {
            $coins = $column === 'prefecture' ? bonusPrefectureCoins($total) : BONUS_CATEGORY_COINS;
            $grant($code, $name, 'conquest_bonus', $coins);
        }
    }

    foreach ([
        ['noHint', 'no_hint_clear', BONUS_NO_HINT_XP],
        ['firstAttempt', 'first_try_clear', BONUS_FIRST_TRY_XP],
    ] as [$flag, $code, $amount]) {
        if ($ctx[$flag]) {
            $xp = progressAwardXp($pdo, $userId, $code, $spotId, 0, $amount);
            if ($xp > 0) {
                $bonuses[] = ['code' => $code, 'ref' => (string)$spotId, 'coins' => 0, 'xp' => $xp, 'items' => []];
            }
        }
    }
    return $bonuses;
}

function bonusEvaluateDailyDistance(PDO $pdo, int $userId, string $date, float $distanceM): array
{
    if ($distanceM < BONUS_DAILY_DISTANCE_THRESHOLD_M || !bonusClaim($pdo, $userId, 'daily_distance', $date)) {
        return [];
    }
    progressGrantCoins($pdo, $userId, BONUS_DAILY_DISTANCE_COINS, 'daily_bonus', null);
    return [[
        'code' => 'daily_distance', 'ref' => $date, 'coins' => BONUS_DAILY_DISTANCE_COINS,
        'xp' => 0, 'items' => [],
    ]];
}

function bonusNextDailyStage(int $todayClears): ?int
{
    foreach (array_keys(BONUS_DAILY_STAGES) as $stage) {
        if ($stage > $todayClears) {
            return $stage;
        }
    }
    return null;
}

function bonusNextStreakMilestone(int $days): ?int
{
    foreach (array_keys(BONUS_STREAK_MILESTONES) as $milestone) {
        if ($milestone > $days) {
            return $milestone;
        }
    }
    return null;
}

function bonusConquestStatus(PDO $pdo, int $userId): array
{
    $stmt = $pdo->prepare("SELECT bonus_code, ref_key, claimed_at FROM bonus_claims
        WHERE user_id = ? AND bonus_code IN ('pref_conquest', 'category_conquest')");
    $stmt->execute([$userId]);
    $claims = [];
    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $claims[$row['bonus_code']][$row['ref_key']] = $row['claimed_at'];
    }

    $units = [];
    foreach (['prefecture' => 'pref_conquest', 'category' => 'category_conquest'] as $type => $code) {
        $stmt = $pdo->prepare("SELECT s.$type AS name, COUNT(*) AS total, COUNT(b.spot_id) AS cleared
            FROM spots s LEFT JOIN user_badges b ON b.spot_id = s.id AND b.user_id = ?
            WHERE s.$type IS NOT NULL AND s.$type <> ''
            GROUP BY s.$type
            HAVING COUNT(*) >= ?");
        $stmt->execute([$userId, BONUS_CONQUEST_MIN_SPOTS]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
        usort($rows, static fn($a, $b) => strcmp($a['name'], $b['name']));
        foreach ($rows as $row) {
            $total = (int)$row['total'];
            $cleared = (int)$row['cleared'];
            $units[] = [
                'type' => $type,
                'name' => $row['name'],
                'total_spots' => $total,
                'cleared_spots' => $cleared,
                'achieved' => $cleared === $total,
                'achieved_at' => $claims[$code][$row['name']] ?? null,
            ];
        }
    }
    return $units;
}

function bonusDisplaySummary(PDO $pdo, int $userId): array
{
    $today = bonusTodayJst();
    $clears = bonusCountTodayClears($pdo, $userId, $today);
    $days = bonusStreakForUser($pdo, $userId, $today)['days'];
    $next = bonusNextDailyStage($clears);
    $conquests = [];
    foreach (bonusConquestStatus($pdo, $userId) as $unit) {
        if ($unit['achieved']) {
            $conquests[] = [
                'type' => $unit['type'],
                'name' => $unit['name'],
                'achieved_at' => $unit['achieved_at'],
            ];
        }
    }

    return [
        'today_clears' => $clears,
        'daily_stages' => array_keys(BONUS_DAILY_STAGES),
        'next_daily_stage' => $next,
        'to_next_daily_stage' => $next === null ? 0 : $next - $clears,
        'streak_days' => $days,
        'next_streak_milestone' => bonusNextStreakMilestone($days),
        'conquests' => $conquests,
    ];
}
