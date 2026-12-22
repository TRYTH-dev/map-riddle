<?php
declare(strict_types=1);

require_once __DIR__ . '/../html/api/lib/bonus.php';

$passCount = 0;
$failCount = 0;

function assertTrue(bool $cond, string $label): void
{
    global $passCount, $failCount;
    if ($cond) {
        $passCount++;
        echo "[PASS] $label\n";
    } else {
        $failCount++;
        echo "[FAIL] $label\n";
    }
}

$expected = [
    3 => [20, []],
    5 => [30, ['hint_ticket' => 1]],
    10 => [100, ['range_ticket' => 1]],
    30 => [200, []],
    50 => [300, ['hint_ticket' => 1]],
    80 => [500, []],
    100 => [1000, ['range_ticket' => 1]],
];
assertTrue(array_keys(BONUS_DAILY_STAGES) === array_keys($expected), 'デイリー報酬は指定の7段階');
foreach ($expected as $count => [$coins, $items]) {
    assertTrue((BONUS_DAILY_STAGES[$count] ?? null) === ['coins' => $coins, 'items' => $items],
        "本日{$count}箇所のコインとアイテム");
}

$week = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
$today = '2026-12-07';
$old = bonusStreakFromDates(array_reverse($week), $today);
assertTrue($old === ['days' => 7, 'start' => '2026-12-01'], '今日まで7日連続');
assertTrue(bonusStreakFromDates(['2026-12-05', $today], $today) === ['days' => 1, 'start' => $today],
    '昨日が抜けている場合は今日のみ');
assertTrue(bonusStreakFromDates($week, '2026-12-08') === ['days' => 0, 'start' => null], '今日は未クリア');
$newWeek = ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
$new = bonusStreakFromDates(array_merge($week, $newWeek), '2026-12-17');
assertTrue($new === ['days' => 7, 'start' => '2026-12-11'] && $new['start'] !== $old['start'],
    '再度7日連続を達成すると開始日が変わる');
assertTrue(bonusStreakFromDates(array_merge($week, ['2026-12-08']), '2026-12-08')
    === ['days' => 8, 'start' => '2026-12-01'], '7日を超えても連続日数を数える');

foreach ([2 => 0, 3 => 30, 25 => 250, 30 => 300, 45 => 300] as $count => $coins) {
    assertTrue(bonusPrefectureCoins($count) === $coins, "都道府県制覇 {$count}箇所で{$coins}コイン");
}

foreach ([0 => 3, 2 => 3, 3 => 5, 9 => 10, 99 => 100, 100 => null, 150 => null] as $count => $next) {
    assertTrue(bonusNextDailyStage($count) === $next, "bonusNextDailyStage($count)");
}

foreach ([0 => 7, 6 => 7, 7 => 30, 29 => 30, 99 => 100, 100 => null] as $days => $next) {
    assertTrue(bonusNextStreakMilestone($days) === $next, "bonusNextStreakMilestone($days)");
}

$total = $passCount + $failCount;
echo "Total: $total | PASS: $passCount | FAIL: $failCount\n";
exit($failCount > 0 ? 1 : 0);
