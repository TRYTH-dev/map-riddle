<?php
declare(strict_types=1);

/**
 * Server-side PHP CLI batch for facility Wikipedia enrichment (Slice 4h).
 *
 * Fetches verified Japanese Wikipedia extracts and thumbnails sequentially from
 * ja.wikipedia.org and stores them in `spot_wiki_enrichments`.
 *
 * Strictly CLI-only; refuses to execute under any web SAPI.
 *
 * Exit codes:
 *   0 (WIKI_EXIT_SUCCESS)      - Run completed normally
 *   1 (WIKI_EXIT_FATAL)        - Invalid CLI options, configuration/DB error, or missing table
 *   2 (WIKI_EXIT_RATE_LIMITED) - Stopped immediately due to Wikipedia HTTP 429 or HTTP 403
 *   3 (WIKI_EXIT_LOCKED)       - Another batch instance currently holds the advisory lock
 */

if (PHP_SAPI !== 'cli') {
    if (!headers_sent()) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
    }
    echo "This script must be executed from the PHP CLI.\n";
    exit(1);
}

require_once __DIR__ . '/wiki_enrichment_lib.php';
require_once dirname(__DIR__, 2) . '/html/api/lib/spot_master.php';

/**
 * Prints CLI usage instructions.
 */
function wikiPrintUsage(): void
{
    $minSleep = WIKI_MIN_SLEEP_MS;
    $defaultSleep = WIKI_DEFAULT_SLEEP_MS;
    $defaultNoMatchDays = WIKI_DEFAULT_RETRY_NO_MATCH_DAYS;
    $defaultFailedDays = WIKI_DEFAULT_RETRY_FAILED_DAYS;

    echo <<<TXT
Usage: php tools/wiki/fetch_spot_wiki_enrichments.php [OPTIONS]

Server-side batch that fetches verified Japanese Wikipedia enrichments for
eligible spots (empty or template DB description) and stores them in
`spot_wiki_enrichments`.

Options:
  --dry-run                    List/count eligible candidates without calling Wikipedia or writing to DB
  --limit=<N>                  Process at most N candidates in this run (positive integer)
  --spot-id=<ID>               Inspect/process only one specified spot_id (positive integer)
  --sleep-ms=<MS>              Delay between every Wikipedia HTTP request (default: {$defaultSleep}, minimum: {$minSleep})
  --refresh-stale-days=<DAYS>  Refresh existing `fetched` rows older than DAYS days (0 = refresh immediately)
  --retry-no-match-days=<DAYS> Retry `no_match` rows older than DAYS days (default: {$defaultNoMatchDays}; 'never' disables)
  --retry-failed-days=<DAYS>   Retry `failed` rows older than DAYS days (default: {$defaultFailedDays}; 'never' disables)
  --env-file=<PATH>            Optional .env file for DB_HOST/DB_NAME/DB_USER/DB_PASS when not in environment
  --self-test                  Run built-in offline fixture tests (no DB, no network) and exit
  --help                       Show this help message and exit

Exit codes:
  0  Completed normally
  1  Fatal error (CLI arguments, environment/DB connection, missing table, or DB write error)
  2  Stopped immediately due to Wikipedia HTTP 429 (rate limit) or HTTP 403 (block)
  3  Skipped because another batch instance already holds the advisory lock

TXT;
}

/**
 * Parses a non-negative integer CLI option, or 'never' when allowed.
 */
function wikiParseDaysOption(string $name, string $raw, bool $allowNever): ?int
{
    $trimmed = trim($raw);
    if ($allowNever && strtolower($trimmed) === 'never') {
        return null;
    }
    if (!ctype_digit($trimmed)) {
        throw new InvalidArgumentException("Invalid value for {$name}: must be a non-negative integer" . ($allowNever ? " or 'never'" : ''));
    }
    return (int)$trimmed;
}

/**
 * Parses CLI arguments strictly.
 *
 * @param list<string> $argv
 * @return array{
 *     help: bool,
 *     self_test: bool,
 *     dry_run: bool,
 *     limit: ?int,
 *     spot_id: ?int,
 *     sleep_ms: int,
 *     refresh_stale_days: ?int,
 *     retry_no_match_days: ?int,
 *     retry_failed_days: ?int,
 *     env_file: ?string
 * }
 */
function wikiParseCliArgs(array $argv): array
{
    $config = [
        'help'                => false,
        'self_test'           => false,
        'dry_run'             => false,
        'limit'               => null,
        'spot_id'             => null,
        'sleep_ms'            => WIKI_DEFAULT_SLEEP_MS,
        'refresh_stale_days'  => null,
        'retry_no_match_days' => WIKI_DEFAULT_RETRY_NO_MATCH_DAYS,
        'retry_failed_days'   => WIKI_DEFAULT_RETRY_FAILED_DAYS,
        'env_file'            => null,
    ];

    $args = array_slice($argv, 1);
    foreach ($args as $arg) {
        if ($arg === '--help' || $arg === '-h') {
            $config['help'] = true;
            continue;
        }
        if ($arg === '--self-test') {
            $config['self_test'] = true;
            continue;
        }
        if ($arg === '--dry-run') {
            $config['dry_run'] = true;
            continue;
        }
        if (str_starts_with($arg, '--limit=')) {
            $val = substr($arg, strlen('--limit='));
            if (!ctype_digit($val) || (int)$val <= 0) {
                throw new InvalidArgumentException('Invalid --limit: must be a positive integer');
            }
            $config['limit'] = (int)$val;
            continue;
        }
        if (str_starts_with($arg, '--spot-id=')) {
            $val = substr($arg, strlen('--spot-id='));
            if (!ctype_digit($val) || (int)$val <= 0) {
                throw new InvalidArgumentException('Invalid --spot-id: must be a positive integer');
            }
            $config['spot_id'] = (int)$val;
            continue;
        }
        if (str_starts_with($arg, '--sleep-ms=')) {
            $val = substr($arg, strlen('--sleep-ms='));
            if (!ctype_digit($val)) {
                throw new InvalidArgumentException('Invalid --sleep-ms: must be an integer >= ' . WIKI_MIN_SLEEP_MS);
            }
            $ms = (int)$val;
            if ($ms < WIKI_MIN_SLEEP_MS) {
                throw new InvalidArgumentException(
                    'Invalid --sleep-ms: must be at least ' . WIKI_MIN_SLEEP_MS . ' ms to respect Wikipedia rate limits'
                );
            }
            $config['sleep_ms'] = $ms;
            continue;
        }
        if (str_starts_with($arg, '--refresh-stale-days=')) {
            $val = substr($arg, strlen('--refresh-stale-days='));
            $config['refresh_stale_days'] = wikiParseDaysOption('--refresh-stale-days', $val, false);
            continue;
        }
        if (str_starts_with($arg, '--retry-no-match-days=')) {
            $val = substr($arg, strlen('--retry-no-match-days='));
            $config['retry_no_match_days'] = wikiParseDaysOption('--retry-no-match-days', $val, true);
            continue;
        }
        if (str_starts_with($arg, '--retry-failed-days=')) {
            $val = substr($arg, strlen('--retry-failed-days='));
            $config['retry_failed_days'] = wikiParseDaysOption('--retry-failed-days', $val, true);
            continue;
        }
        if (str_starts_with($arg, '--env-file=')) {
            $val = trim(substr($arg, strlen('--env-file=')));
            if ($val === '') {
                throw new InvalidArgumentException('Invalid --env-file: path cannot be empty');
            }
            $config['env_file'] = $val;
            continue;
        }

        throw new InvalidArgumentException("Unknown CLI option: {$arg}");
    }

    return $config;
}

/**
 * Runs built-in offline fixture tests (zero DB, zero network).
 */
function wikiRunSelfTest(): int
{
    $pass = 0;
    $fail = 0;

    $check = static function (bool $cond, string $label, string $detail = '') use (&$pass, &$fail): void {
        if ($cond) {
            $pass++;
            echo "[PASS] {$label}\n";
        } else {
            $fail++;
            $suffix = $detail !== '' ? " ({$detail})" : '';
            echo "[FAIL] {$label}{$suffix}\n";
        }
    };

    $makeJsonBody = static function (array $pages): string {
        return (string)json_encode(['query' => ['pages' => $pages]], JSON_UNESCAPED_UNICODE);
    };

    $kobeTowerSpot = [
        'id'          => 1,
        'name'        => '神戸ポートタワー',
        'description' => '兵庫県神戸市の観光スポット。',
        'category'    => 'ベイエリア',
        'prefecture'  => '兵庫県',
        'city'        => '神戸市中央区',
    ];

    // 1. Query-1 success
    $paceCount = 0;
    $requestedUrls = [];
    $q1Success = wikiEnrichSpot(
        $kobeTowerSpot,
        static function (string $url) use ($makeJsonBody, &$requestedUrls): array {
            $requestedUrls[] = $url;
            return [
                'ok'          => true,
                'status'      => 200,
                'retry_after' => null,
                'error'       => null,
                'body'        => $makeJsonBody([
                    '101' => [
                        'pageid'    => 101,
                        'title'     => '神戸ポートタワー',
                        'extract'   => '神戸ポートタワーは、兵庫県神戸市中央区のメリケンパークにある観光タワーである。赤色の鼓型構造が特徴的。',
                        'thumbnail' => ['source' => 'https://upload.wikimedia.org/wikipedia/commons/thumb/kobe_port_tower.jpg'],
                    ],
                ]),
            ];
        },
        static function () use (&$paceCount): void {
            $paceCount++;
        }
    );
    $check($q1Success['outcome'] === 'fetched', 'Query-1 success returns outcome=fetched');
    $check(($q1Success['matched_query'] ?? '') === 'query1', 'Query-1 success stops without running Query-2');
    $check($q1Success['requests'] === 1 && $paceCount === 1, 'Query-1 success makes exactly 1 HTTP request and 1 pace tick');
    $check(($q1Success['data']['wiki_title'] ?? '') === '神戸ポートタワー', 'Query-1 extracts verified wiki_title');
    $check(
        wikiIsValidArticleUrl($q1Success['data']['wiki_url'] ?? null),
        'Query-1 derives valid HTTPS ja.wikipedia.org wiki_url'
    );
    $check(
        ($q1Success['data']['wiki_thumbnail_url'] ?? null) === 'https://upload.wikimedia.org/wikipedia/commons/thumb/kobe_port_tower.jpg',
        'Query-1 keeps valid HTTPS thumbnail URL'
    );

    // 2. Query-1 no verified result -> Query-2 fallback success
    $paceCount2 = 0;
    $callIdx = 0;
    $q2Fallback = wikiEnrichSpot(
        $kobeTowerSpot,
        static function () use ($makeJsonBody, &$callIdx): array {
            $callIdx++;
            if ($callIdx === 1) {
                return [
                    'ok'          => true,
                    'status'      => 200,
                    'retry_after' => null,
                    'error'       => null,
                    'body'        => $makeJsonBody([]),
                ];
            }
            return [
                'ok'          => true,
                'status'      => 200,
                'retry_after' => null,
                'error'       => null,
                'body'        => $makeJsonBody([
                    '202' => [
                        'pageid'  => 202,
                        'title'   => '神戸ポートタワー',
                        'extract' => '神戸ポートタワーは、兵庫県神戸市中央区にあるランドマークとして親しまれている展望タワーである。',
                    ],
                ]),
            ];
        },
        static function () use (&$paceCount2): void {
            $paceCount2++;
        }
    );
    $check($q2Fallback['outcome'] === 'fetched' && ($q2Fallback['matched_query'] ?? '') === 'query2', 'Query-1 empty -> Query-2 fallback succeeds');
    $check($q2Fallback['requests'] === 2 && $paceCount2 === 2, 'Query-2 fallback paces before both Query-1 and Query-2');
    // Test fix: the previous assertion `($x ?? 'non-null') === null` could never
    // pass, because ?? replaces a null value with 'non-null' (tautologically
    // false). The library always returns the wiki_thumbnail_url key, with null
    // when the page has no thumbnail, so assert exactly that contract.
    $check(
        array_key_exists('wiki_thumbnail_url', $q2Fallback['data'] ?? []) && $q2Fallback['data']['wiki_thumbnail_url'] === null,
        'Missing thumbnail resolves to null'
    );

    // 3. Both queries no verified result -> no_match
    $noMatch = wikiEnrichSpot(
        $kobeTowerSpot,
        static function () use ($makeJsonBody): array {
            return [
                'ok'          => true,
                'status'      => 200,
                'retry_after' => null,
                'error'       => null,
                'body'        => $makeJsonBody([]),
            ];
        },
        static function (): void {}
    );
    $check($noMatch['outcome'] === 'no_match' && $noMatch['requests'] === 2, 'Both queries empty returns no_match');

    // 4. Disambiguation and list page rejection
    $disambigPage = [
        'pageid'  => 301,
        'title'   => '神戸ポートタワー (曖昧さ回避)',
        'extract' => '神戸ポートタワーは、曖昧さ回避のためのページです。兵庫県神戸市中央区のタワーなどを指す。',
    ];
    $listPage = [
        'pageid'  => 302,
        'title'   => '神戸ポートタワーの一覧',
        'extract' => '神戸ポートタワーの一覧は、兵庫県神戸市中央区の関連項目をまとめた一覧記事である。',
    ];
    $check(wikiIsDisambiguationPage($disambigPage), 'Disambiguation page detected');
    $check(wikiIsDisambiguationPage($listPage), 'List page (の一覧) detected');
    $check(
        wikiSelectBestVerifiedPage([$disambigPage, $listPage], wikiBuildNameVariants('神戸ポートタワー'), '神戸ポートタワー', '兵庫県 神戸市中央区', 'ベイエリア') === null,
        'Disambiguation and list pages are rejected by verification'
    );

    // 5. Verification rejections (v13 extended title, v13 partial title, foreign hint)
    $ebisuSpotVariants = wikiBuildNameVariants('戎橋');
    $extendedTitlePage = [
        'pageid'  => 401,
        'title'   => '戎橋松竹',
        'extract' => '戎橋松竹は、かつて大阪府大阪市中央区の戎橋近くにあった演芸場・劇場である。',
    ];
    $check(
        !wikiIsVerifiedSpotPage($extendedTitlePage, $ebisuSpotVariants, '戎橋', '大阪府 大阪市中央区', '街並み'),
        'v13 extended title rejection blocks 戎橋松竹 for 戎橋'
    );

    $kyoryuchiVariants = wikiBuildNameVariants('神戸旧居留地');
    $partialTitlePage = [
        'pageid'  => 402,
        'title'   => '旧居留地',
        'extract' => '旧居留地は、幕末から明治にかけて兵庫県神戸市や横浜・長崎などに設けられた外国人居留地の跡地である。',
    ];
    $check(
        !wikiIsVerifiedSpotPage($partialTitlePage, $kyoryuchiVariants, '神戸旧居留地', '兵庫県 神戸市中央区', '歴史・街並み'),
        'v13 partial title guard rejects 旧居留地 when full spot name 神戸旧居留地 is absent from opening'
    );

    $foreignPage = [
        'pageid'  => 403,
        'title'   => 'ポートランド展望台',
        'extract' => 'ポートランド展望台は、アメリカ合衆国オレゴン州にある有名な展望スポットであり観光客に人気がある。',
    ];
    // Test fix: the category must be a neutral word. With '展望', the category
    // itself was picked up as a domestic hint (the word appears in the title /
    // extract as 展望台 / 展望スポット), so this fixture never exercised the
    // "no domestic hint" path and the page was accepted. 'その他' appears
    // nowhere in the title/extract and produces no domestic hint.
    $check(
        !wikiIsVerifiedSpotPage($foreignPage, wikiBuildNameVariants('ポートランド展望台'), 'ポートランド展望台', '長崎県 佐世保市', 'その他'),
        'Foreign-hint page without domestic hint is rejected'
    );

    // 6. HTTP 429 immediate stop semantics
    $calls429 = 0;
    $stop429 = wikiEnrichSpot(
        $kobeTowerSpot,
        static function () use (&$calls429): array {
            $calls429++;
            return [
                'ok'          => false,
                'status'      => 429,
                'body'        => null,
                'retry_after' => '120',
                'error'       => 'HTTP 429',
            ];
        },
        static function (): void {}
    );
    $check($stop429['outcome'] === 'stop' && $stop429['http_status'] === 429, 'HTTP 429 returns outcome=stop');
    $check(($stop429['retry_after'] ?? null) === '120', 'HTTP 429 preserves Retry-After value');
    $check($calls429 === 1, 'HTTP 429 stops immediately without issuing Query-2');

    // 7. HTTP 403 immediate stop semantics
    $calls403 = 0;
    $stop403 = wikiEnrichSpot(
        $kobeTowerSpot,
        static function () use (&$calls403): array {
            $calls403++;
            return [
                'ok'          => false,
                'status'      => 403,
                'body'        => null,
                'retry_after' => null,
                'error'       => 'HTTP 403',
            ];
        },
        static function (): void {}
    );
    $check($stop403['outcome'] === 'stop' && $stop403['http_status'] === 403 && $calls403 === 1, 'HTTP 403 stops immediately without Query-2');

    // 8. HTTP 503 transient failure is NOT no_match
    $failed503 = wikiEnrichSpot(
        $kobeTowerSpot,
        static function (): array {
            return [
                'ok'          => false,
                'status'      => 503,
                'body'        => null,
                'retry_after' => null,
                'error'       => 'HTTP 503',
            ];
        },
        static function (): void {}
    );
    $check($failed503['outcome'] === 'failed', 'Transient HTTP 503 returns outcome=failed (never no_match)');

    echo "----------------------------------------\n";
    echo 'Self-test total: ' . ($pass + $fail) . " | PASS: {$pass} | FAIL: {$fail}\n";
    return $fail > 0 ? WIKI_EXIT_FATAL : WIKI_EXIT_SUCCESS;
}

/**
 * Loads existing rows from `spot_wiki_enrichments` keyed by `spot_id`.
 *
 * @return array<int, array<string, mixed>>
 */
function wikiLoadExistingEnrichments(PDO $pdo, ?int $onlySpotId = null): array
{
    if ($onlySpotId !== null) {
        $stmt = $pdo->prepare(
            'SELECT spot_id, status, wiki_title, fetched_at, last_attempt_at FROM spot_wiki_enrichments WHERE spot_id = :spot_id'
        );
        $stmt->execute([':spot_id' => $onlySpotId]);
    } else {
        $stmt = $pdo->query(
            'SELECT spot_id, status, wiki_title, fetched_at, last_attempt_at FROM spot_wiki_enrichments'
        );
    }

    $map = [];
    foreach ($stmt->fetchAll() as $row) {
        $map[(int)$row['spot_id']] = $row;
    }
    return $map;
}

/**
 * Acquires the single-instance MySQL advisory lock (non-blocking).
 */
function wikiAcquireAdvisoryLock(PDO $pdo): bool
{
    $stmt = $pdo->prepare('SELECT GET_LOCK(:lock_name, 0)');
    $stmt->execute([':lock_name' => WIKI_ADVISORY_LOCK_NAME]);
    return (int)$stmt->fetchColumn() === 1;
}

/**
 * Releases the single-instance MySQL advisory lock.
 */
function wikiReleaseAdvisoryLock(PDO $pdo): void
{
    try {
        $stmt = $pdo->prepare('SELECT RELEASE_LOCK(:lock_name)');
        $stmt->execute([':lock_name' => WIKI_ADVISORY_LOCK_NAME]);
    } catch (Throwable $e) {
        fwrite(STDERR, '[WARN] Failed to release advisory lock: ' . $e->getMessage() . "\n");
    }
}

/**
 * Main CLI runner.
 *
 * @param list<string> $argv
 */
function wikiMain(array $argv): int
{
    try {
        $config = wikiParseCliArgs($argv);
    } catch (InvalidArgumentException $e) {
        fwrite(STDERR, '[ERROR] ' . $e->getMessage() . "\n");
        fwrite(STDERR, "Run with --help for usage.\n");
        return WIKI_EXIT_FATAL;
    }

    if ($config['help']) {
        wikiPrintUsage();
        return WIKI_EXIT_SUCCESS;
    }

    if ($config['self_test']) {
        return wikiRunSelfTest();
    }

    $startedAt = microtime(true);

    try {
        $pdo = wikiCreateCliDbConnection($config['env_file']);
    } catch (Throwable $e) {
        fwrite(STDERR, '[FATAL] Database connection failed: ' . $e->getMessage() . "\n");
        return WIKI_EXIT_FATAL;
    }

    if (!spotMasterHasWikiEnrichmentsTable($pdo)) {
        fwrite(
            STDERR,
            "[FATAL] Table `spot_wiki_enrichments` does not exist. Apply db/migrations/20261218_add_spot_wiki_enrichments.sql first.\n"
        );
        return WIKI_EXIT_FATAL;
    }

    $lockAcquired = false;
    if (!$config['dry_run']) {
        try {
            $lockAcquired = wikiAcquireAdvisoryLock($pdo);
        } catch (Throwable $e) {
            fwrite(STDERR, '[FATAL] Failed to acquire advisory lock: ' . $e->getMessage() . "\n");
            return WIKI_EXIT_FATAL;
        }
        if (!$lockAcquired) {
            fwrite(STDERR, '[LOCKED] Another Wikipedia enrichment batch instance is already running. Exiting.\n');
            return WIKI_EXIT_LOCKED;
        }
    }

    $summary = [
        'examined'      => 0,
        'skipped'       => 0,
        'processed'     => 0,
        'fetched'       => 0,
        'no_match'      => 0,
        'failed'        => 0,
        'http_requests' => 0,
        'stopped_reason'=> null,
    ];
    $exitCode = WIKI_EXIT_SUCCESS;

    try {
        // Reuse canonical spot master logic (already ordered by id ASC)
        $allSpots = fetchSpotsMaster($pdo);
        if ($config['spot_id'] !== null) {
            $allSpots = array_values(array_filter(
                $allSpots,
                static fn(array $s): bool => (int)$s['id'] === $config['spot_id']
            ));
            if (count($allSpots) === 0) {
                fwrite(STDERR, "[FATAL] Spot ID {$config['spot_id']} not found in spots table.\n");
                return WIKI_EXIT_FATAL;
            }
        }

        $existingMap = wikiLoadExistingEnrichments($pdo, $config['spot_id']);

        $policy = [
            'refresh_stale_days'    => $config['refresh_stale_days'],
            'retry_no_match_days'   => $config['retry_no_match_days'],
            'retry_failed_days'     => $config['retry_failed_days'],
            'refresh_cooldown_days' => WIKI_REFRESH_ATTEMPT_COOLDOWN_DAYS,
        ];
        $nowTs = time();

        $queue = [];
        foreach ($allSpots as $spot) {
            $summary['examined']++;
            $spotId = (int)$spot['id'];
            $existing = $existingMap[$spotId] ?? null;
            $decision = wikiShouldProcessCandidate($spot, $existing, $policy, $nowTs);
            if (!$decision['process']) {
                $summary['skipped']++;
                if ($config['spot_id'] !== null) {
                    echo sprintf(
                        "[SKIP] spot_id=%d name=%s reason=%s\n",
                        $spotId,
                        (string)$spot['name'],
                        $decision['reason']
                    );
                }
                continue;
            }
            $queue[] = ['spot' => $spot, 'reason' => $decision['reason']];
        }

        if ($config['limit'] !== null && count($queue) > $config['limit']) {
            $summary['skipped'] += count($queue) - $config['limit'];
            $queue = array_slice($queue, 0, $config['limit']);
        }

        if ($config['dry_run']) {
            echo sprintf(
                "[DRY-RUN] Candidates selected: %d (examined=%d skipped=%d)\n",
                count($queue),
                $summary['examined'],
                $summary['skipped']
            );
            foreach ($queue as $item) {
                $spot = $item['spot'];
                $plan = wikiBuildSearchPlan($spot);
                echo sprintf(
                    "  spot_id=%d reason=%s name=%s q1=%s q2=%s\n",
                    (int)$spot['id'],
                    $item['reason'],
                    (string)$spot['name'],
                    $plan['query1'] ?? '(none)',
                    $plan['query2']
                );
            }
            return WIKI_EXIT_SUCCESS;
        }

        // Strict sequential pacing: at least $sleepMs (>= 1000 ms) between EVERY Wikipedia HTTP request
        $sleepMs = $config['sleep_ms'];
        $lastRequestNs = null;
        $paceBeforeRequest = static function () use ($sleepMs, &$lastRequestNs): void {
            if ($lastRequestNs !== null) {
                $elapsedMs = (hrtime(true) - $lastRequestNs) / 1_000_000.0;
                $remainingMs = $sleepMs - $elapsedMs;
                if ($remainingMs > 0) {
                    usleep((int)ceil($remainingMs * 1000));
                }
            }
            $lastRequestNs = hrtime(true);
        };

        $httpGet = static fn(string $url): array => wikiHttpGet($url, WIKI_HTTP_TIMEOUT_SEC);

        foreach ($queue as $item) {
            $spot = $item['spot'];
            $spotId = (int)$spot['id'];
            $spotName = (string)$spot['name'];
            $spotStart = microtime(true);

            $result = wikiEnrichSpot($spot, $httpGet, $paceBeforeRequest);
            $summary['http_requests'] += $result['requests'];
            $elapsedMs = (int)round((microtime(true) - $spotStart) * 1000);

            if ($result['outcome'] === 'stop') {
                $retryPart = $result['retry_after'] !== null ? " retry_after={$result['retry_after']}" : '';
                $summary['stopped_reason'] = sprintf(
                    'HTTP %d at spot_id=%d%s',
                    (int)($result['http_status'] ?? 0),
                    $spotId,
                    $retryPart
                );
                fwrite(
                    STDERR,
                    sprintf(
                        "[STOP] spot_id=%d name=%s http_status=%s%s elapsed_ms=%d — stopping immediately without altering current spot row.\n",
                        $spotId,
                        $spotName,
                        (string)($result['http_status'] ?? 'unknown'),
                        $retryPart,
                        $elapsedMs
                    )
                );
                $exitCode = WIKI_EXIT_RATE_LIMITED;
                break;
            }

            // Match DB session timezone (Asia/Tokyo in compose/prod, consistent with CURRENT_TIMESTAMP)
            $nowSql = date('Y-m-d H:i:s');

            if ($result['outcome'] === 'fetched' && isset($result['data'])) {
                wikiSaveFetchedEnrichment(
                    $pdo,
                    $spotId,
                    $result['data'],
                    (int)($result['http_status'] ?? 200),
                    $nowSql
                );
                $summary['processed']++;
                $summary['fetched']++;
                echo sprintf(
                    "[FETCHED] spot_id=%d name=%s title=%s stage=%s http=%d elapsed_ms=%d\n",
                    $spotId,
                    $spotName,
                    $result['data']['wiki_title'],
                    (string)($result['matched_query'] ?? 'unknown'),
                    (int)($result['http_status'] ?? 200),
                    $elapsedMs
                );
            } elseif ($result['outcome'] === 'no_match') {
                wikiSaveNonFetchedAttempt(
                    $pdo,
                    $spotId,
                    'no_match',
                    $result['http_status'],
                    null,
                    $nowSql
                );
                $summary['processed']++;
                $summary['no_match']++;
                echo sprintf(
                    "[NO_MATCH] spot_id=%d name=%s http=%s elapsed_ms=%d\n",
                    $spotId,
                    $spotName,
                    (string)($result['http_status'] ?? 200),
                    $elapsedMs
                );
            } else {
                wikiSaveNonFetchedAttempt(
                    $pdo,
                    $spotId,
                    'failed',
                    $result['http_status'],
                    $result['error'],
                    $nowSql
                );
                $summary['processed']++;
                $summary['failed']++;
                fwrite(
                    STDERR,
                    sprintf(
                        "[FAILED] spot_id=%d name=%s http=%s reason=%s elapsed_ms=%d\n",
                        $spotId,
                        $spotName,
                        (string)($result['http_status'] ?? 'none'),
                        (string)($result['error'] ?? 'unknown'),
                        $elapsedMs
                    )
                );
            }
        }
    } catch (Throwable $e) {
        fwrite(STDERR, '[FATAL] Unhandled error during batch execution: ' . $e->getMessage() . "\n");
        $exitCode = WIKI_EXIT_FATAL;
    } finally {
        if ($lockAcquired) {
            wikiReleaseAdvisoryLock($pdo);
        }
    }

    $totalSec = round(microtime(true) - $startedAt, 2);
    echo sprintf(
        "[SUMMARY] examined=%d skipped=%d processed=%d fetched=%d no_match=%d failed=%d http_requests=%d stopped=%s elapsed_sec=%.2f exit_code=%d\n",
        $summary['examined'],
        $summary['skipped'],
        $summary['processed'],
        $summary['fetched'],
        $summary['no_match'],
        $summary['failed'],
        $summary['http_requests'],
        $summary['stopped_reason'] ?? 'none',
        $totalSec,
        $exitCode
    );

    return $exitCode;
}

if (realpath((string)($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) {
    exit(wikiMain($argv));
}
