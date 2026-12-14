<?php
declare(strict_types=1);

/*
 * 「クロに意見を聞く」ロジック（状態遷移・TTLタイムアウト・連投制限・ホスト正規化）の単体テスト。
 * 実行方法: php tests/kuro_opinion_unit.php
 */

require_once __DIR__ . '/../html/api/lib/kuro_opinion_logic.php';

$passCount = 0;
$failCount = 0;

function assertTrue(bool $cond, string $label, string $detail = ''): void
{
    global $passCount, $failCount;
    if ($cond) {
        $passCount++;
        echo "[PASS] {$label}\n";
    } else {
        $failCount++;
        $suffix = $detail !== '' ? " ({$detail})" : '';
        echo "[FAIL] {$label}{$suffix}\n";
    }
}

$tmpDir = sys_get_temp_dir() . '/kuro_unit_' . bin2hex(random_bytes(4));
mkdir($tmpDir, 0775, true);
$stateFile = $tmpDir . '/state.json';
$rateFile = $tmpDir . '/ratelimit.json';

register_shutdown_function(static function () use ($tmpDir, $stateFile, $rateFile): void {
    @unlink($stateFile);
    @unlink($rateFile);
    @rmdir($tmpDir);
});

// 1. 設定ファイルのデフォルト値確認
$oldToken = getenv('KURO_OPINION_TOKEN');
$oldStandby = getenv('KURO_OPINION_STANDBY_TTL');
$oldAnswering = getenv('KURO_OPINION_ANSWERING_TTL');
$oldRate = getenv('KURO_OPINION_RATE_LIMIT_SEC');
putenv('KURO_OPINION_STANDBY_TTL');
putenv('KURO_OPINION_ANSWERING_TTL');
putenv('KURO_OPINION_RATE_LIMIT_SEC');
$defaultConfig = require __DIR__ . '/../html/api/config/kuro_opinion.php';
assertTrue($defaultConfig['standby_ttl'] === 180, 'デフォルト standby_ttl が 180 秒');
assertTrue($defaultConfig['answering_ttl'] === 90, 'デフォルト answering_ttl が 90 秒');
assertTrue($defaultConfig['rate_limit_sec'] === 10, 'デフォルト rate_limit_sec が 10 秒');
assertTrue(in_array('stage-map-riddle.zyuuuukak1n.dev', $defaultConfig['allowed_hosts'], true), 'ステージングホストが許可リストに含まれる');
assertTrue(!in_array('map-riddle.zyuuuukak1n.dev', $defaultConfig['allowed_hosts'], true), '本番ホストが許可リストに含まれない');
if ($oldToken !== false) { putenv("KURO_OPINION_TOKEN={$oldToken}"); }
if ($oldStandby !== false) { putenv("KURO_OPINION_STANDBY_TTL={$oldStandby}"); }
if ($oldAnswering !== false) { putenv("KURO_OPINION_ANSWERING_TTL={$oldAnswering}"); }
if ($oldRate !== false) { putenv("KURO_OPINION_RATE_LIMIT_SEC={$oldRate}"); }

$cfg = [
    'standby_ttl' => 180,
    'answering_ttl' => 90,
    'max_text_length' => 2000,
];
$t0 = 1700000000;

// 2. 初期状態
$s0 = kuroReadState($stateFile, $t0);
assertTrue($s0['state'] === 'idle', '初期状態が idle');

// 3. idle -> standby
$rStandby = kuroTransitionState($stateFile, 'standby', '', $cfg, $t0);
assertTrue($rStandby['ok'] && $rStandby['http_status'] === 200, 'idle -> standby が成功');
assertTrue($rStandby['state']['state'] === 'standby' && $rStandby['state']['expires_at'] === $t0 + 180, 'standby expires_at が +180秒');

// 4. standby タイムアウト境界: 179秒時点では有効、180秒時点で idle へ自動復帰
$s179 = kuroReadState($stateFile, $t0 + 179);
assertTrue($s179['state'] === 'standby', 'standby 経過179秒時点ではまだ standby');
$pub179 = kuroBuildPublicState($s179, $t0 + 179);
assertTrue($pub179['remaining_sec'] === 1, 'standby 経過179秒時点の remaining_sec が 1');

$s180 = kuroReadState($stateFile, $t0 + 180);
assertTrue($s180['state'] === 'idle', 'standby 経過180秒時点で自動的に idle へ戻る');

// 5. standby -> answering (post_opinion)
$t1 = $t0 + 300;
kuroTransitionState($stateFile, 'standby', '', $cfg, $t1);
$rAns = kuroTransitionState($stateFile, 'post_opinion', 'クロからのテスト意見 <script>alert(1)</script>', $cfg, $t1 + 5);
assertTrue($rAns['ok'] && $rAns['http_status'] === 200, 'standby -> answering が成功');
assertTrue($rAns['state']['state'] === 'answering', '状態が answering に遷移');
assertTrue($rAns['state']['expires_at'] === $t1 + 5 + 90, 'answering expires_at が +90秒');
assertTrue(strpos((string)$rAns['state']['opinion_id'], 'op_') === 0, 'opinion_id が発番される');

// 6. answering 中の standby 拒否 (409)
$rConflict = kuroTransitionState($stateFile, 'standby', '', $cfg, $t1 + 10);
assertTrue(!$rConflict['ok'] && $rConflict['http_status'] === 409, 'answering 中の standby 遷移は 409 で拒否');

// 7. answering タイムアウト境界: 89秒時点では有効、90秒時点で idle へ自動復帰し text も消去
$sAns89 = kuroReadState($stateFile, $t1 + 5 + 89);
assertTrue($sAns89['state'] === 'answering' && $sAns89['text'] !== '', 'answering 経過89秒時点では有効');
$sAns90 = kuroReadState($stateFile, $t1 + 5 + 90);
assertTrue($sAns90['state'] === 'idle' && $sAns90['text'] === '', 'answering 経過90秒時点で idle に戻り text も空になる');

// 8. answering -> idle (手動閉じる)
kuroTransitionState($stateFile, 'post_opinion', '手動クローズテスト', $cfg, $t1 + 200);
$rIdle = kuroTransitionState($stateFile, 'idle', '', $cfg, $t1 + 205);
assertTrue($rIdle['ok'] && $rIdle['state']['state'] === 'idle' && $rIdle['state']['text'] === '', 'answering -> idle 手動遷移が成功');

// 9. バリデーション: 空文字・長文超過・不正action
$rEmpty = kuroTransitionState($stateFile, 'post_opinion', '   ', $cfg, $t1 + 210);
assertTrue(!$rEmpty['ok'] && $rEmpty['http_status'] === 400, '空テキストの post_opinion は 400');

$longText = str_repeat('あ', 2001);
$rLong = kuroTransitionState($stateFile, 'post_opinion', $longText, $cfg, $t1 + 210);
assertTrue(!$rLong['ok'] && $rLong['http_status'] === 400, '2000文字超の post_opinion は 400');

$rInvalidAct = kuroTransitionState($stateFile, 'unknown_action', '', $cfg, $t1 + 210);
assertTrue(!$rInvalidAct['ok'] && $rInvalidAct['http_status'] === 400, '不正な action は 400');

// 10. 連投制限 (同一IP・同一actionは10秒制限、別action・別IPは許可)
$rl1 = kuroCheckAndRecordRateLimit($rateFile, '203.0.113.10', 'standby', 10, $t0);
assertTrue($rl1['allowed'] === true, '連投制限: 初回 standby は許可');

$rl2 = kuroCheckAndRecordRateLimit($rateFile, '203.0.113.10', 'standby', 10, $t0 + 9);
assertTrue($rl2['allowed'] === false && $rl2['retry_after'] === 1, '連投制限: 9秒後の同一IP同一actionは拒否(retry_after=1)');

$rlOtherAction = kuroCheckAndRecordRateLimit($rateFile, '203.0.113.10', 'post_opinion', 10, $t0 + 1);
assertTrue($rlOtherAction['allowed'] === true, '連投制限: 同一IPでも別action (post_opinion) は許可');

$rlOtherIp = kuroCheckAndRecordRateLimit($rateFile, '203.0.113.11', 'standby', 10, $t0 + 1);
assertTrue($rlOtherIp['allowed'] === true, '連投制限: 別IPからの standby は許可');

$rl3 = kuroCheckAndRecordRateLimit($rateFile, '203.0.113.10', 'standby', 10, $t0 + 10);
assertTrue($rl3['allowed'] === true, '連投制限: 10秒後は同一IP同一actionも再び許可');

// 11. ホスト名正規化
assertTrue(kuroNormalizeHost('STAGE-MAP-RIDDLE.zyuuuukak1n.dev:443') === 'stage-map-riddle.zyuuuukak1n.dev', 'ホスト名正規化(大文字・ポート)');
assertTrue(kuroNormalizeHost('localhost:8000') === 'localhost', 'ホスト名正規化(localhost:8000)');
assertTrue(kuroNormalizeHost('[::1]:8080') === '::1', 'ホスト名正規化(IPv6)');

echo "----------------------------------------\n";
echo "Total: " . ($passCount + $failCount) . " | PASS: {$passCount} | FAIL: {$failCount}\n";
exit($failCount > 0 ? 1 : 0);
