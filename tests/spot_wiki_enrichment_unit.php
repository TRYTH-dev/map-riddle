<?php
declare(strict_types=1);

/*
 * 施設 Wikipedia 補完バッチ（tools/wiki/wiki_enrichment_lib.php, fetch_spot_wiki_enrichments.php）
 * および API ヘルパ（html/api/lib/spot_master.php）のオフライン単体テスト。
 *
 * 実DBや Wikipedia への外部通信は一切行わず、フィクスチャ JSON とモック HTTP 層で検証する。
 * 実行方法: php tests/spot_wiki_enrichment_unit.php
 */

require_once __DIR__ . '/../tools/wiki/wiki_enrichment_lib.php';
require_once __DIR__ . '/../tools/wiki/fetch_spot_wiki_enrichments.php';
require_once __DIR__ . '/../html/api/lib/spot_master.php';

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

function assertThrows(callable $fn, string $label): void
{
    try {
        $fn();
        assertTrue(false, $label, '例外が発生しなかった');
    } catch (Throwable $e) {
        assertTrue(true, $label);
    }
}

$makeBody = static fn(array $pages): string => (string)json_encode(
    ['query' => ['pages' => $pages]],
    JSON_UNESCAPED_UNICODE
);

// ---------------------------------------------------------------------------
// 1. テキスト正規化・除外判定・定型文判定・資格判定
// ---------------------------------------------------------------------------
assertTrue(wikiNormalizeText('ＫＯＢＥ・ポート　タワー') === 'KOBEポートタワー', 'normalizeText: 全角英数・中黒・空白を正規化');
assertTrue(wikiIsExcludedSpotName('ハーバーセンター'), 'excluded: ハーバーセンターを除外');
assertTrue(wikiIsExcludedSpotName('新世界ジャンジャン横丁'), 'excluded: 新世界を含む名称を除外');
assertTrue(!wikiIsExcludedSpotName('神戸ポートタワー'), 'excluded: 通常スポットは除外しない');
assertTrue(wikiIsTemplateDescription(''), 'template: 空文字は定型扱い');
assertTrue(wikiIsTemplateDescription('兵庫県神戸市の観光スポット。'), 'template: 定型文に一致');
assertTrue(!wikiIsTemplateDescription('1963年に開業した世界初のパイプ構造の展望タワーです。'), 'template: 実執筆の紹介文は定型扱いにしない');
assertTrue(
    wikiIsSpotEligible(['name' => '神戸ポートタワー', 'description' => '兵庫県神戸市の観光スポット。']),
    'eligibility: 定型文スポットは補完対象'
);
assertTrue(
    !wikiIsSpotEligible(['name' => '神戸ポートタワー', 'description' => '神戸港のランドマークとして知られる赤い展望タワー。']),
    'eligibility: 実執筆 DB 説明文があるスポットは補完対象外'
);
assertTrue(
    !wikiIsSpotEligible(['name' => 'ハーバーセンター', 'description' => '']),
    'eligibility: 除外スポット名は補完対象外'
);
assertTrue(
    !wikiIsSpotEligible(['name' => '12345', 'description' => '']),
    'eligibility: 数値のみのスポット名は補完対象外'
);

// ---------------------------------------------------------------------------
// 2. クエリ構築（Query 1 エリア付き / Query 2 フォールバック）
// ---------------------------------------------------------------------------
$spot1 = [
    'id'          => 1,
    'name'        => '神戸ポートタワー',
    'description' => '兵庫県神戸市の観光スポット。',
    'category'    => 'ベイエリア',
    'prefecture'  => '兵庫県',
    'city'        => '神戸市中央区',
];
$plan1 = wikiBuildSearchPlan($spot1);
assertTrue($plan1['query1'] === '神戸ポートタワー 兵庫県 神戸市中央区', 'query plan: query1 は primaryName + prefecture + city');
assertTrue($plan1['query2'] === '神戸ポートタワー', 'query plan: query2 は primaryName 単体');

$spotNoArea = [
    'id'          => 99,
    'name'        => '洋館長屋（仏蘭西館）',
    'description' => '',
    'category'    => '歴史・建築',
    'prefecture'  => '',
    'city'        => '',
];
$planNoArea = wikiBuildSearchPlan($spotNoArea);
assertTrue($planNoArea['query1'] === '洋館長屋（仏蘭西館） 歴史', 'query plan: shortArea 空時は category 先頭要素を使用');
assertTrue(in_array('仏蘭西館', $planNoArea['variants'], true), 'variants: 括弧内テキストを候補に含む');

$apiUrl = wikiBuildApiQueryUrl('神戸ポートタワー 兵庫県 神戸市中央区');
assertTrue(str_starts_with($apiUrl, 'https://ja.wikipedia.org/w/api.php?'), 'API URL: ja.wikipedia.org/w/api.php を使用');
assertTrue(str_contains($apiUrl, 'generator=search') && str_contains($apiUrl, 'gsrlimit=6') && str_contains($apiUrl, 'pithumbsize=640'), 'API URL: 必須パラメータを保持');

// ---------------------------------------------------------------------------
// 3. Query-1 成功 / Query-1→Query-2 フォールバック / 両方未ヒット(no_match)
// ---------------------------------------------------------------------------
$paceTicks = 0;
$resQ1 = wikiEnrichSpot(
    $spot1,
    static fn(string $url): array => [
        'ok'          => true,
        'status'      => 200,
        'retry_after' => null,
        'error'       => null,
        'body'        => $makeBody([
            '10' => [
                'pageid'    => 10,
                'title'     => '神戸ポートタワー',
                'extract'   => '神戸ポートタワーは、兵庫県神戸市中央区のメリケンパークにある観光タワーである。赤色の鼓型構造が特徴的。',
                'thumbnail' => ['source' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/tower.jpg'],
            ],
        ]),
    ],
    static function () use (&$paceTicks): void {
        $paceTicks++;
    }
);
assertTrue($resQ1['outcome'] === 'fetched' && ($resQ1['matched_query'] ?? '') === 'query1', 'Query-1 成功: outcome=fetched (query1)');
assertTrue($resQ1['requests'] === 1 && $paceTicks === 1, 'Query-1 成功: リクエスト1回で終了');
assertTrue(wikiIsValidArticleUrl($resQ1['data']['wiki_url'] ?? null), 'Query-1 成功: 正規の ja.wikipedia.org HTTPS URL を生成');
assertTrue(($resQ1['data']['wiki_thumbnail_url'] ?? null) === 'https://upload.wikimedia.org/wikipedia/commons/thumb/tower.jpg', 'Query-1 成功: HTTPS サムネイルを保持');

// Query-1 未検証 → Query-2 成功
$q2Step = 0;
$paceTicks2 = 0;
$resQ2 = wikiEnrichSpot(
    $spot1,
    static function (string $url) use (&$q2Step, $makeBody): array {
        $q2Step++;
        if ($q2Step === 1) {
            return [
                'ok' => true, 'status' => 200, 'retry_after' => null, 'error' => null,
                'body' => $makeBody([
                    '11' => [
                        'pageid'  => 11,
                        'title'   => '神戸ポートタワー (曖昧さ回避)',
                        'extract' => '神戸ポートタワーは、曖昧さ回避のためのページです。複数の項目が存在します。',
                    ],
                ]),
            ];
        }
        return [
            'ok' => true, 'status' => 200, 'retry_after' => null, 'error' => null,
            'body' => $makeBody([
                '12' => [
                    'pageid'    => 12,
                    'title'     => '神戸ポートタワー',
                    'extract'   => '神戸ポートタワーは、兵庫県神戸市中央区に建つ観光ランドマークであり、1963年に開業した展望タワーである。',
                    'thumbnail' => ['source' => 'http://insecure.example.com/bad.jpg'],
                ],
            ]),
        ];
    },
    static function () use (&$paceTicks2): void {
        $paceTicks2++;
    }
);
assertTrue($resQ2['outcome'] === 'fetched' && ($resQ2['matched_query'] ?? '') === 'query2', 'Query-1 拒否 → Query-2 フォールバック成功');
assertTrue($resQ2['requests'] === 2 && $paceTicks2 === 2, 'Query-2 フォールバック: 両リクエスト前にペーシング実行');
// テスト修正: 以前は ?? 'invalid' と書かれており、値が null のときに 'invalid' へ
// 置換されるため === null が恒等的に false になっていた（セルフテスト側と同種の
// 書き誤り）。ライブラリは wiki_thumbnail_url キーを常に返し、非 HTTPS の場合は
// 値が null になる仕様なので、その形（キー存在＋値 === null）で検証する。
assertTrue(
    array_key_exists('wiki_thumbnail_url', $resQ2['data'] ?? []) && $resQ2['data']['wiki_thumbnail_url'] === null,
    '非 HTTPS サムネイル URL は null にサニタイズ'
);

// 両方未ヒット -> no_match
$resNoMatch = wikiEnrichSpot(
    $spot1,
    static fn(): array => [
        'ok' => true, 'status' => 200, 'retry_after' => null, 'error' => null,
        'body' => $makeBody([]),
    ],
    static function (): void {}
);
assertTrue($resNoMatch['outcome'] === 'no_match' && $resNoMatch['requests'] === 2, '両方未ヒット時は no_match');

// ---------------------------------------------------------------------------
// 4. 検証・拒否ルール（曖昧さ回避・一覧・v13 拡張/部分タイトル・海外・他県・短文）
// ---------------------------------------------------------------------------
assertTrue(
    !wikiIsVerifiedSpotPage(
        [
            'pageid'  => 100,
            'title'   => '神戸ポートタワーの一覧',
            'extract' => '神戸ポートタワーの一覧は、兵庫県神戸市中央区に関連する施設の一覧記事である。',
        ],
        wikiBuildNameVariants('神戸ポートタワー'),
        '神戸ポートタワー',
        '兵庫県 神戸市中央区',
        'ベイエリア'
    ),
    '拒否: 一覧記事（の一覧）'
);

assertTrue(
    !wikiIsVerifiedSpotPage(
        [
            'pageid'  => 101,
            'title'   => '戎橋松竹',
            'extract' => '戎橋松竹は、かつて大阪府大阪市中央区の戎橋付近にあった演芸場・劇場である。',
        ],
        wikiBuildNameVariants('戎橋'),
        '戎橋',
        '大阪府 大阪市中央区',
        '街並み'
    ),
    '拒否 (v13): 拡張タイトル 戎橋松竹 は 戎橋 に対して不採用'
);

assertTrue(
    wikiIsVerifiedSpotPage(
        [
            'pageid'  => 102,
            'title'   => '戎橋',
            'extract' => '戎橋は、大阪府大阪市中央区の道頓堀川に架かる歴史的な橋梁であり、難波の代表的な観光地である。',
        ],
        wikiBuildNameVariants('戎橋'),
        '戎橋',
        '大阪府 大阪市中央区',
        '街並み'
    ),
    '採用 (v13): 2文字スポット 戎橋 は冒頭裏付けで採用'
);

assertTrue(
    !wikiIsVerifiedSpotPage(
        [
            'pageid'  => 103,
            'title'   => '旧居留地',
            'extract' => '旧居留地は、幕末から明治にかけて兵庫県神戸市や横浜などに設けられた外国人居留地の跡地である。',
        ],
        wikiBuildNameVariants('神戸旧居留地'),
        '神戸旧居留地',
        '兵庫県 神戸市中央区',
        '歴史・街並み'
    ),
    '拒否 (v13): 部分タイトル 旧居留地 はスポット名全文が冒頭に無いため不採用'
);

assertTrue(
    !wikiIsVerifiedSpotPage(
        [
            'pageid'  => 104,
            'title'   => 'ポートランド展望台',
            'extract' => 'ポートランド展望台は、アメリカ合衆国オレゴン州にある有名な観光スポットであり景色が美しい。',
        ],
        wikiBuildNameVariants('ポートランド展望台'),
        'ポートランド展望台',
        '長崎県 佐世保市',
        // テスト修正: カテゴリは中立な語にする。以前の '展望' はカテゴリ自体が
        // 国内ヒントとして拾われ（タイトル・抜粋中の 展望台／展望スポット に一致）、
        // 「国内ヒント無し」の経路を検証できていなかった。'その他' はタイトル・
        // 抜粋のどこにも現れず、国内ヒントを生まない。
        'その他'
    ),
    '拒否: 国内ヒント無しの海外記事'
);

assertTrue(
    !wikiIsVerifiedSpotPage(
        [
            'pageid'  => 105,
            'title'   => '白鳥城跡',
            'extract' => '白鳥城跡は、北海道にある歴史的な城跡であり、豊かな自然に囲まれている場所である。',
        ],
        wikiBuildNameVariants('白鳥城跡'),
        '白鳥城跡',
        '岡山県 備前市',
        '史跡'
    ),
    '拒否: 国内ヒント無しの他都道府県記事'
);

assertTrue(
    !wikiIsVerifiedSpotPage(
        [
            'pageid'  => 106,
            'title'   => '神戸ポートタワー',
            'extract' => '神戸ポートタワーです。',
        ],
        wikiBuildNameVariants('神戸ポートタワー'),
        '神戸ポートタワー',
        '兵庫県 神戸市中央区',
        'ベイエリア'
    ),
    '拒否: 日本語15文字未満の短文 extract'
);

// 候補順位付け（完全一致 > 短いタイトル）
$best = wikiSelectBestVerifiedPage(
    [
        [
            'pageid'  => 201,
            'title'   => '生田神社（兵庫県）',
            'extract' => '生田神社（兵庫県）は、兵庫県神戸市中央区にある古社であり、縁結びの神として知られている。',
        ],
        [
            'pageid'  => 202,
            'title'   => '生田神社',
            'extract' => '生田神社は、兵庫県神戸市中央区にある神社。神戸を代表する古社として多くの参拝客が訪れる。',
        ],
    ],
    wikiBuildNameVariants('生田神社'),
    '生田神社',
    '兵庫県 神戸市中央区',
    '神社仏閣'
);
assertTrue(($best['wiki_title'] ?? '') === '生田神社', '候補選定: 正規化完全一致が最優先される');

// ---------------------------------------------------------------------------
// 5. HTTP 429 / 403 即時停止・HTTP 5xx 失敗分類
// ---------------------------------------------------------------------------
$calls429 = 0;
$stop429 = wikiEnrichSpot(
    $spot1,
    static function () use (&$calls429): array {
        $calls429++;
        return ['ok' => false, 'status' => 429, 'body' => null, 'retry_after' => '60', 'error' => 'HTTP 429'];
    },
    static function (): void {}
);
assertTrue($stop429['outcome'] === 'stop' && $stop429['http_status'] === 429, 'HTTP 429: outcome=stop');
assertTrue($stop429['retry_after'] === '60', 'HTTP 429: Retry-After ヘッダを保持');
assertTrue($calls429 === 1, 'HTTP 429: Query-2 へ進まず即座に停止');

$calls403 = 0;
$stop403 = wikiEnrichSpot(
    $spot1,
    static function () use (&$calls403): array {
        $calls403++;
        return ['ok' => false, 'status' => 403, 'body' => null, 'retry_after' => null, 'error' => 'HTTP 403'];
    },
    static function (): void {}
);
assertTrue($stop403['outcome'] === 'stop' && $stop403['http_status'] === 403 && $calls403 === 1, 'HTTP 403: Query-2 へ進まず即座に停止');

// Query-1 が HTTP 503 で失敗、Query-2 が空結果 -> no_match にせず failed 扱い
$q1ErrStep = 0;
$resPartialErr = wikiEnrichSpot(
    $spot1,
    static function () use (&$q1ErrStep, $makeBody): array {
        $q1ErrStep++;
        if ($q1ErrStep === 1) {
            return ['ok' => false, 'status' => 503, 'body' => null, 'retry_after' => null, 'error' => 'HTTP 503'];
        }
        return ['ok' => true, 'status' => 200, 'body' => $makeBody([]), 'retry_after' => null, 'error' => null];
    },
    static function (): void {}
);
assertTrue($resPartialErr['outcome'] === 'failed', 'Query-1 503 + Query-2 空結果は no_match にせず failed');

// ---------------------------------------------------------------------------
// 6. スケジューリング・リトライ・リフレッシュ判定 & CLI 引数検証
// ---------------------------------------------------------------------------
$nowTs = strtotime('2026-12-18 12:00:00');
$defaultPolicy = [
    'refresh_stale_days'    => null,
    'retry_no_match_days'   => 90,
    'retry_failed_days'     => 7,
    'refresh_cooldown_days' => 1,
];
assertTrue(
    wikiShouldProcessCandidate($spot1, null, $defaultPolicy, $nowTs)['process'] === true,
    'schedule: 未試行の資格スポットは処理対象'
);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'fetched', 'fetched_at' => '2026-01-01 00:00:00', 'last_attempt_at' => '2026-01-01 00:00:00'], $defaultPolicy, $nowTs)['process'] === false,
    'schedule: デフォルト補完では既存 fetched をスキップ'
);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'no_match', 'fetched_at' => null, 'last_attempt_at' => '2026-12-10 00:00:00'], $defaultPolicy, $nowTs)['process'] === false,
    'schedule: 最近の no_match は週次実行でスキップ'
);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'no_match', 'fetched_at' => null, 'last_attempt_at' => '2026-08-01 00:00:00'], $defaultPolicy, $nowTs)['process'] === true,
    'schedule: 90日以上経過した no_match は再試行対象'
);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'failed', 'fetched_at' => null, 'last_attempt_at' => '2026-12-17 00:00:00'], $defaultPolicy, $nowTs)['process'] === false,
    'schedule: 7日未満の failed はクールダウン中'
);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'failed', 'fetched_at' => null, 'last_attempt_at' => '2026-12-01 00:00:00'], $defaultPolicy, $nowTs)['process'] === true,
    'schedule: 7日以上経過した failed は再試行対象'
);
$stalePolicy = array_merge($defaultPolicy, ['refresh_stale_days' => 90]);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'fetched', 'fetched_at' => '2026-08-01 00:00:00', 'last_attempt_at' => '2026-08-01 00:00:00'], $stalePolicy, $nowTs)['process'] === true,
    'schedule: --refresh-stale-days=90 で古い fetched を更新対象に含める'
);
assertTrue(
    wikiShouldProcessCandidate($spot1, ['status' => 'fetched', 'fetched_at' => '2026-08-01 00:00:00', 'last_attempt_at' => '2026-12-18 11:00:00'], $stalePolicy, $nowTs)['process'] === false,
    'schedule: リフレッシュ直後のクールダウン中は再試行を抑止'
);

assertThrows(
    static fn() => wikiParseCliArgs(['script.php', '--sleep-ms=999']),
    'CLI: --sleep-ms < 1000 を拒否'
);
$parsedArgs = wikiParseCliArgs(['script.php', '--dry-run', '--limit=10', '--spot-id=5', '--sleep-ms=1500', '--refresh-stale-days=90']);
assertTrue(
    $parsedArgs['dry_run'] === true && $parsedArgs['limit'] === 10 && $parsedArgs['spot_id'] === 5 && $parsedArgs['sleep_ms'] === 1500 && $parsedArgs['refresh_stale_days'] === 90,
    'CLI: 正常オプションを正しく解釈'
);

// ---------------------------------------------------------------------------
// 7. API コントラクトヘルパ（html/api/lib/spot_master.php）
// ---------------------------------------------------------------------------
$nullWiki = spotMasterExtractWikiFields([], false);
assertTrue(
    array_keys($nullWiki) === ['wiki_title', 'wiki_extract', 'wiki_url', 'wiki_thumbnail_url', 'wiki_fetched_at']
    && $nullWiki['wiki_title'] === null
    && $nullWiki['wiki_extract'] === null
    && $nullWiki['wiki_url'] === null
    && $nullWiki['wiki_thumbnail_url'] === null
    && $nullWiki['wiki_fetched_at'] === null,
    'API helper: テーブル未存在時は 5 項目すべて null'
);

$noMatchApi = spotMasterExtractWikiFields([
    'wiki_status'  => 'no_match',
    'wiki_title'   => 'should-not-leak',
    'wiki_extract' => 'should-not-leak',
], true);
assertTrue($noMatchApi['wiki_extract'] === null && $noMatchApi['wiki_title'] === null, 'API helper: status != fetched は外部露出しない');

$fetchedApi = spotMasterExtractWikiFields([
    'wiki_status'        => 'fetched',
    'wiki_title'         => '神戸ポートタワー',
    'wiki_extract'       => '神戸ポートタワーは兵庫県神戸市にある展望タワーである。',
    'wiki_url'           => 'https://ja.wikipedia.org/wiki/%E7%A5%9E%E6%88%B8%E3%83%9D%E3%83%BC%E3%83%88%E3%82%BF%E3%83%AF%E3%83%BC',
    'wiki_thumbnail_url' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/tower.jpg',
    'wiki_fetched_at'    => '2026-12-18 12:00:00',
], true);
assertTrue(
    $fetchedApi['wiki_title'] === '神戸ポートタワー'
    && $fetchedApi['wiki_url'] !== null
    && $fetchedApi['wiki_thumbnail_url'] !== null
    && $fetchedApi['wiki_fetched_at'] === '2026-12-18 12:00:00',
    'API helper: fetched 行から 5 項目を正しく抽出'
);

$unsafeUrlApi = spotMasterExtractWikiFields([
    'wiki_status'        => 'fetched',
    'wiki_title'         => 'テスト',
    'wiki_extract'       => 'テスト概要',
    'wiki_url'           => 'javascript:alert(1)',
    'wiki_thumbnail_url' => 'http://example.com/img.png',
    'wiki_fetched_at'    => '2026-12-18 12:00:00',
], true);
assertTrue(
    $unsafeUrlApi['wiki_url'] === null && $unsafeUrlApi['wiki_thumbnail_url'] === null,
    'API helper: 不正 URL / 非 HTTPS サムネイルを null に無害化'
);

// 8. 組み込み --self-test モードも通ることを確認
assertTrue(wikiRunSelfTest() === WIKI_EXIT_SUCCESS, 'CLI --self-test: exit 0');

echo "----------------------------------------\n";
echo 'Total: ' . ($passCount + $failCount) . " | PASS: {$passCount} | FAIL: {$failCount}\n";
exit($failCount > 0 ? 1 : 0);
