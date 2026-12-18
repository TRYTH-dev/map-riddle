<?php
declare(strict_types=1);

/**
 * Pure Wikipedia search, verification, scheduling, and CLI bootstrap library
 * for server-side facility enrichment (Slice 4h).
 *
 * Canonical behavioral source of truth:
 *   html/kankoupage.html on origin/develop (CACHE_VERSION = "v13_wiki_verify_strict2", PR #309).
 */

const WIKI_BATCH_USER_AGENT = 'KankoreWikiBatch/1.0 (https://map-riddle.zyuuuukak1n.dev; server-side spot enrichment)';
const WIKI_API_ENDPOINT = 'https://ja.wikipedia.org/w/api.php';
const WIKI_MIN_SLEEP_MS = 1000;
const WIKI_DEFAULT_SLEEP_MS = 1200;
const WIKI_HTTP_TIMEOUT_SEC = 15;
const WIKI_DEFAULT_RETRY_NO_MATCH_DAYS = 90;
const WIKI_DEFAULT_RETRY_FAILED_DAYS = 7;
const WIKI_REFRESH_ATTEMPT_COOLDOWN_DAYS = 1;
const WIKI_ADVISORY_LOCK_NAME = 'kankore_spot_wiki_enrichments_batch';

const WIKI_EXIT_SUCCESS = 0;
const WIKI_EXIT_FATAL = 1;
const WIKI_EXIT_RATE_LIMITED = 2;
const WIKI_EXIT_LOCKED = 3;

const WIKI_EXCLUDED_SPOT_NAMES = [
    'ハーバーセンター',
    '新世界',
];

const WIKI_FOREIGN_HINTS = [
    'アメリカ合衆国',
    'カナダ',
    'イギリス',
    'フランス',
    'ドイツ',
    'イタリア',
    'オーストラリア',
    'ニュージーランド',
    '中国',
    '韓国',
    '台湾',
    'シンガポール',
    'シアトル',
    'バンクーバー',
    'サンフランシスコ',
    'ニューヨーク',
    'ロンドン',
];

const WIKI_DOMESTIC_BASE_HINTS = [
    '日本',
    '兵庫',
    '神戸',
    '大阪',
    '明石',
    '姫路',
    '赤穂',
    '西宮',
    '尼崎',
    '高砂',
    '淡路',
    '関西',
    '近畿',
    '港',
    '埠頭',
    'ビル',
    '施設',
    '公園',
    '神社',
    '寺',
    'タワー',
    '館',
    '駅',
];

const WIKI_OUTSIDE_PREFECTURES = [
    '北海道',
    '青森県',
    '岩手県',
    '宮城県',
    '秋田県',
    '山形県',
    '福島県',
    '茨城県',
    '栃木県',
    '群馬県',
    '埼玉県',
    '千葉県',
    '東京都',
    '神奈川県',
    '新潟県',
    '富山県',
    '石川県',
    '福井県',
    '山梨県',
    '長野県',
    '岐阜県',
    '静岡県',
    '愛知県',
    '三重県',
    '滋賀県',
    '京都府',
    '奈良県',
    '和歌山県',
    '鳥取県',
    '島根県',
    '岡山県',
    '広島県',
    '山口県',
    '徳島県',
    '香川県',
    '愛媛県',
    '高知県',
    '福岡県',
    '佐賀県',
    '長崎県',
    '熊本県',
    '大分県',
    '宮崎県',
    '鹿児島県',
    '沖縄県',
];

/**
 * UTF-8 character count without hard-failing if mbstring is unavailable.
 */
function wikiUtf8Length(string $str): int
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($str, 'UTF-8');
    }
    $chars = preg_split('//u', $str, -1, PREG_SPLIT_NO_EMPTY);
    return is_array($chars) ? count($chars) : strlen($str);
}

/**
 * UTF-8 substring without hard-failing if mbstring is unavailable.
 */
function wikiUtf8Substr(string $str, int $start, ?int $length = null): string
{
    if (function_exists('mb_substr')) {
        return $length === null
            ? mb_substr($str, $start, null, 'UTF-8')
            : mb_substr($str, $start, $length, 'UTF-8');
    }
    $chars = preg_split('//u', $str, -1, PREG_SPLIT_NO_EMPTY);
    if (!is_array($chars)) {
        return $length === null ? substr($str, $start) : substr($str, $start, $length);
    }
    return implode('', array_slice($chars, $start, $length));
}

/**
 * Normalizes text matching `normalizeText` in `html/kankoupage.html`:
 * - Converts full-width ASCII (`！`-`～`, U+FF01-U+FF5E) to half-width ASCII
 * - Strips middle dots (`・`, `･`) and all whitespace (including full-width space)
 * - Trims surrounding whitespace
 */
function wikiNormalizeText(string $str): string
{
    $converted = preg_replace_callback(
        '/[\x{FF01}-\x{FF5E}]/u',
        static function (array $match): string {
            $ch = $match[0];
            $code = ((ord($ch[0]) & 0x0F) << 12)
                | ((ord($ch[1]) & 0x3F) << 6)
                | (ord($ch[2]) & 0x3F);
            return chr($code - 0xFEE0);
        },
        $str
    );
    if (!is_string($converted)) {
        $converted = $str;
    }

    $stripped = preg_replace('/[・･\s\x{3000}]+/u', '', $converted);
    if (!is_string($stripped)) {
        $stripped = $converted;
    }

    return trim($stripped);
}

/**
 * Returns true when a spot name is excluded from the facility directory.
 */
function wikiIsExcludedSpotName(string $name): bool
{
    $norm = wikiNormalizeText($name);
    if ($norm === '') {
        return true;
    }

    foreach (WIKI_EXCLUDED_SPOT_NAMES as $excluded) {
        $normEx = wikiNormalizeText($excluded);
        if ($norm === $normEx || str_contains($norm, $normEx)) {
            return true;
        }
    }

    return false;
}

/**
 * Returns true when a DB description is empty or matches the auto-generated
 * template description (`^.{1,15}の観光スポット。$`).
 */
function wikiIsTemplateDescription(string $description): bool
{
    $trimmed = trim($description);
    if ($trimmed === '') {
        return true;
    }
    return preg_match('/^.{1,15}の観光スポット。$/u', $trimmed) === 1;
}

/**
 * Returns true when a spot is eligible for Wikipedia enrichment.
 *
 * @param array<string, mixed> $spot
 */
function wikiIsSpotEligible(array $spot): bool
{
    $name = trim((string)($spot['name'] ?? ''));
    if ($name === '' || preg_match('/^\d+(\.\d+)?$/', $name) === 1) {
        return false;
    }
    if (wikiIsExcludedSpotName($name)) {
        return false;
    }
    return wikiIsTemplateDescription((string)($spot['description'] ?? ''));
}

/**
 * Builds the `shortArea` string matching Web (`[prefecture, city].filter(Boolean).join(" ")`)
 * and RN (`facilities-api.ts`).
 */
function wikiBuildSpotShortArea(string $prefecture, string $city): string
{
    $parts = [];
    $pref = trim($prefecture);
    $cty = trim($city);
    if ($pref !== '') {
        $parts[] = $pref;
    }
    if ($cty !== '') {
        $parts[] = $cty;
    }
    return implode(' ', $parts);
}

/**
 * Returns true if the string contains at least one Hiragana, Katakana, or Kanji character.
 */
function wikiHasJapaneseChar(string $str): bool
{
    return preg_match('/[\x{3040}-\x{309F}\x{30A0}-\x{30FF}\x{4E00}-\x{9FFF}]/u', $str) === 1;
}

/**
 * Counts Hiragana, Katakana, and Kanji characters in the string.
 */
function wikiCountJapaneseChars(string $str): int
{
    $count = preg_match_all('/[\x{3040}-\x{309F}\x{30A0}-\x{30FF}\x{4E00}-\x{9FFF}]/u', $str);
    return is_int($count) ? $count : 0;
}

/**
 * Builds spot-name variants matching `buildNameVariants` in `html/kankoupage.html`.
 *
 * @return list<string>
 */
function wikiBuildNameVariants(string $spotName): array
{
    $raw = trim($spotName);
    if ($raw === '') {
        return [];
    }

    $noParenRaw = preg_replace('/（.*?）|\(.*?\)/u', '', $raw);
    $noParen = trim(is_string($noParenRaw) ? $noParenRaw : $raw);

    $parenInner = '';
    if (preg_match('/[（(]([^）)]+)[）)]/u', $raw, $m) === 1) {
        $parenInner = $m[1];
    }

    $seen = [];
    $variants = [];
    $addVariant = static function (string $value) use (&$seen, &$variants): void {
        if ($value === '' || isset($seen[$value])) {
            return;
        }
        $seen[$value] = true;
        $variants[] = $value;
    };

    foreach ([$raw, $noParen, wikiNormalizeText($raw), wikiNormalizeText($noParen)] as $candidate) {
        if (wikiUtf8Length($candidate) >= 2) {
            $addVariant($candidate);
        }
    }

    if ($parenInner !== '' && wikiUtf8Length($parenInner) >= 2) {
        $addVariant(trim($parenInner));
    }

    return $variants;
}

/**
 * Builds query 1 (area-qualified) and query 2 (name-only fallback) matching `html/kankoupage.html`.
 *
 * @param array<string, mixed> $spot
 * @return array{
 *     variants: list<string>,
 *     primary_name: string,
 *     short_area: string,
 *     category_name: string,
 *     area_word: string,
 *     query1: ?string,
 *     query2: string
 * }
 */
function wikiBuildSearchPlan(array $spot): array
{
    $name = trim((string)($spot['name'] ?? ''));
    $prefecture = trim((string)($spot['prefecture'] ?? ''));
    $city = trim((string)($spot['city'] ?? ''));
    $categoryName = trim((string)($spot['category'] ?? ''));
    $shortArea = wikiBuildSpotShortArea($prefecture, $city);

    $variants = wikiBuildNameVariants($name);
    $primaryName = $variants[0] ?? $name;

    $areaWord = $shortArea;
    if ($areaWord === '' && $categoryName !== '') {
        $catParts = explode('・', $categoryName);
        $areaWord = trim((string)($catParts[0] ?? ''));
    }

    $query1 = $areaWord !== '' ? ($primaryName . ' ' . $areaWord) : null;
    $query2 = $primaryName;

    return [
        'variants'      => $variants,
        'primary_name'  => $primaryName,
        'short_area'    => $shortArea,
        'category_name' => $categoryName,
        'area_word'     => $areaWord,
        'query1'        => $query1,
        'query2'        => $query2,
    ];
}

/**
 * Builds the Japanese Wikipedia Action API search URL using the canonical query parameters.
 */
function wikiBuildApiQueryUrl(string $query): string
{
    $params = [
        'action'      => 'query',
        'generator'   => 'search',
        'gsrsearch'   => $query,
        'gsrlimit'    => '6',
        'redirects'   => '1',
        'prop'        => 'extracts|pageimages',
        'exintro'     => '1',
        'explaintext' => '1',
        'exchars'     => '260',
        'piprop'      => 'thumbnail',
        'pithumbsize' => '640',
        'format'      => 'json',
    ];

    return WIKI_API_ENDPOINT . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
}

/**
 * Returns true if the Wikipedia page is a disambiguation or list page.
 *
 * @param array<string, mixed> $page
 */
function wikiIsDisambiguationPage(array $page): bool
{
    $title = (string)($page['title'] ?? '');
    $extract = (string)($page['extract'] ?? '');

    return preg_match('/曖昧さ回避|の同音異義語|の一覧$/u', $title) === 1
        || preg_match('/は、曖昧さ回避|曖昧さ回避のためのページ/u', $extract) === 1;
}

/**
 * Verifies a Wikipedia search result page against the canonical Web `v13_wiki_verify_strict2`
 * rules (`html/kankoupage.html` on `origin/develop`, including PR #289 and PR #309).
 *
 * @param array<string, mixed> $page
 * @param list<string> $variants
 */
function wikiIsVerifiedSpotPage(
    array $page,
    array $variants,
    string $spotName,
    string $shortArea,
    string $categoryName
): bool {
    $isMissing = array_key_exists('missing', $page) && $page['missing'] !== false;
    $title = (string)($page['title'] ?? '');
    $extract = (string)($page['extract'] ?? '');

    if ($isMissing || $extract === '' || wikiIsDisambiguationPage($page)) {
        return false;
    }

    if (!wikiHasJapaneseChar($title)) {
        return false;
    }

    if (wikiCountJapaneseChars($extract) < 15) {
        return false;
    }

    $normTitle = wikiNormalizeText($title);
    $normTitleLen = wikiUtf8Length($normTitle);

    $matchedName = false;
    foreach ($variants as $variant) {
        $nv = wikiNormalizeText($variant);
        if ($nv === '' || wikiUtf8Length($nv) < 2) {
            continue;
        }
        if ($normTitle === $nv || str_contains($normTitle, $nv)) {
            $matchedName = true;
            break;
        }
        // Reject short generic/place titles that are merely a substring of the spot name (PR #289)
        if ($normTitleLen >= 4 && str_contains($nv, $normTitle)) {
            $matchedName = true;
            break;
        }
    }
    if (!$matchedName) {
        return false;
    }

    // Opening-text corroboration in the first 120 chars (PR #289 & PR #309)
    $opening = wikiNormalizeText(wikiUtf8Substr($extract, 0, 120));

    $locationTokens = [];
    $areaPieces = preg_split('/[\s・\/]+/u', $shortArea, -1, PREG_SPLIT_NO_EMPTY);
    if (is_array($areaPieces)) {
        foreach ($areaPieces as $piece) {
            $candidates = [$piece];
            $cityCore = preg_replace('/^(.*?[市区町村])[^市区町村]*$/u', '$1', $piece);
            if (is_string($cityCore) && $cityCore !== '' && $cityCore !== $piece) {
                $candidates[] = $cityCore;
            }
            foreach ($candidates as $tok) {
                $normTok = wikiNormalizeText($tok);
                if (wikiUtf8Length($normTok) >= 2) {
                    $locationTokens[] = $normTok;
                }
            }
        }
    }

    $baseRaw = preg_replace('/（.*?）|\(.*?\)/u', '', $spotName);
    $baseNorm = wikiNormalizeText(is_string($baseRaw) ? $baseRaw : $spotName);
    $baseNormLen = wikiUtf8Length($baseNorm);

    // Reject extended titles with extra proper nouns attached to the spot name (PR #309, e.g. 戎橋 -> 戎橋松竹)
    $isExtendedTitle = $baseNormLen >= 2 && $normTitle !== $baseNorm && str_contains($normTitle, $baseNorm);
    if ($isExtendedTitle) {
        return false;
    }

    // Partial titles (e.g. 神戸旧居留地 -> 旧居留地) require the full spot name in opening text (PR #309)
    $isPartialTitle = $baseNormLen >= 2 && $normTitle !== $baseNorm && str_contains($baseNorm, $normTitle);
    $nameInOpening = $baseNormLen >= 2 && str_contains($opening, $baseNorm);

    $hasLocationInOpening = false;
    foreach ($locationTokens as $tok) {
        if (str_contains($opening, $tok)) {
            $hasLocationInOpening = true;
            break;
        }
    }

    $titleWithLocation = !$isPartialTitle
        && $normTitleLen >= 4
        && str_contains($opening, $normTitle)
        && $hasLocationInOpening;

    if (!$nameInOpening && !$titleWithLocation) {
        return false;
    }

    $domesticSources = array_merge([$shortArea, $categoryName], WIKI_DOMESTIC_BASE_HINTS);
    $domesticHints = [];
    foreach ($domesticSources as $source) {
        if ($source === '') {
            continue;
        }
        $parts = preg_split('/[・\s\/]+/u', $source, -1, PREG_SPLIT_NO_EMPTY);
        if (!is_array($parts)) {
            continue;
        }
        foreach ($parts as $word) {
            if (wikiUtf8Length($word) >= 2) {
                $domesticHints[] = $word;
            }
        }
    }

    $combined = $title . ' ' . $extract;
    $hasDomesticHint = false;
    foreach ($domesticHints as $hint) {
        if (str_contains($combined, $hint)) {
            $hasDomesticHint = true;
            break;
        }
    }

    $first140 = wikiUtf8Substr($extract, 0, 140);
    $hasForeignHint = false;
    foreach (WIKI_FOREIGN_HINTS as $fh) {
        if (str_contains($first140, $fh)) {
            $hasForeignHint = true;
            break;
        }
    }
    if ($hasForeignHint && !$hasDomesticHint) {
        return false;
    }

    $first120 = wikiUtf8Substr($extract, 0, 120);
    $hasOutsidePref = false;
    foreach (WIKI_OUTSIDE_PREFECTURES as $pref) {
        if (str_contains($first120, $pref)) {
            $hasOutsidePref = true;
            break;
        }
    }
    if ($hasOutsidePref && !$hasDomesticHint) {
        return false;
    }

    return true;
}

/**
 * Derives the canonical HTTPS article URL on ja.wikipedia.org from an article title.
 */
function wikiBuildCanonicalArticleUrl(string $title): ?string
{
    $trimmed = trim($title);
    if ($trimmed === '') {
        return null;
    }
    $slug = str_replace(' ', '_', $trimmed);
    $encoded = str_replace('%2F', '/', rawurlencode($slug));
    $url = 'https://ja.wikipedia.org/wiki/' . $encoded;

    return wikiIsValidArticleUrl($url) ? $url : null;
}

/**
 * Validates that a URL is an HTTPS ja.wikipedia.org/wiki/... article URL.
 */
function wikiIsValidArticleUrl(?string $url): bool
{
    if ($url === null) {
        return false;
    }
    $trimmed = trim($url);
    if ($trimmed === '' || preg_match('/[\x00-\x1F\x7F\s]/', $trimmed) === 1) {
        return false;
    }
    $parts = parse_url($trimmed);
    if (!is_array($parts)) {
        return false;
    }
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    $host = strtolower((string)($parts['host'] ?? ''));
    $path = (string)($parts['path'] ?? '');

    return $scheme === 'https'
        && $host === 'ja.wikipedia.org'
        && str_starts_with($path, '/wiki/')
        && strlen($path) > strlen('/wiki/');
}

/**
 * Validates that a thumbnail URL is a well-formed HTTPS URL.
 */
function wikiIsValidHttpsUrl(?string $url): bool
{
    if ($url === null) {
        return false;
    }
    $trimmed = trim($url);
    if ($trimmed === '' || preg_match('/[\x00-\x1F\x7F\s]/', $trimmed) === 1) {
        return false;
    }
    $parts = parse_url($trimmed);
    if (!is_array($parts)) {
        return false;
    }
    $scheme = strtolower((string)($parts['scheme'] ?? ''));
    $host = (string)($parts['host'] ?? '');

    return $scheme === 'https' && $host !== '';
}

/**
 * Selects the best verified Wikipedia page from `query.pages`, matching Web ordering:
 * 1. Exact normalized title match against any name variant
 * 2. Shortest title length (UTF-8 characters)
 * 3. Deterministic tie-breaker by pageid / title
 *
 * @param array<int|string, mixed> $pages
 * @param list<string> $variants
 * @return ?array{wiki_title: string, wiki_extract: string, wiki_url: string, wiki_thumbnail_url: ?string}
 */
function wikiSelectBestVerifiedPage(
    array $pages,
    array $variants,
    string $spotName,
    string $shortArea,
    string $categoryName
): ?array {
    $candidates = [];
    foreach ($pages as $page) {
        if (!is_array($page)) {
            continue;
        }
        if (wikiIsVerifiedSpotPage($page, $variants, $spotName, $shortArea, $categoryName)) {
            $candidates[] = $page;
        }
    }

    if (count($candidates) === 0) {
        return null;
    }

    $normVariants = [];
    foreach ($variants as $v) {
        $normVariants[] = wikiNormalizeText($v);
    }

    usort(
        $candidates,
        static function (array $a, array $b) use ($normVariants): int {
            $titleA = (string)($a['title'] ?? '');
            $titleB = (string)($b['title'] ?? '');
            $normA = wikiNormalizeText($titleA);
            $normB = wikiNormalizeText($titleB);

            $aExact = in_array($normA, $normVariants, true) ? -1 : 0;
            $bExact = in_array($normB, $normVariants, true) ? -1 : 0;
            if ($aExact !== $bExact) {
                return $aExact <=> $bExact;
            }

            $lenCmp = wikiUtf8Length($titleA) <=> wikiUtf8Length($titleB);
            if ($lenCmp !== 0) {
                return $lenCmp;
            }

            return ((int)($a['pageid'] ?? 0)) <=> ((int)($b['pageid'] ?? 0));
        }
    );

    $best = $candidates[0];
    $wikiTitle = trim((string)($best['title'] ?? ''));
    $wikiExtract = trim((string)($best['extract'] ?? ''));
    if ($wikiTitle === '' || $wikiExtract === '') {
        return null;
    }

    $wikiUrl = wikiBuildCanonicalArticleUrl($wikiTitle);
    if ($wikiUrl === null) {
        return null;
    }

    $rawThumb = null;
    if (isset($best['thumbnail']) && is_array($best['thumbnail']) && isset($best['thumbnail']['source'])) {
        $candidateThumb = trim((string)$best['thumbnail']['source']);
        if (wikiIsValidHttpsUrl($candidateThumb)) {
            $rawThumb = $candidateThumb;
        }
    }

    return [
        'wiki_title'         => $wikiTitle,
        'wiki_extract'       => $wikiExtract,
        'wiki_url'           => $wikiUrl,
        'wiki_thumbnail_url' => $rawThumb,
    ];
}

/**
 * Parses a Wikipedia Action API JSON body and returns the pages array, or an error string.
 *
 * @return array{ok: true, pages: array<int|string, mixed>}|array{ok: false, error: string}
 */
function wikiDecodeApiResponse(string $body): array
{
    try {
        $decoded = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => 'Invalid JSON response: ' . $e->getMessage()];
    }

    if (!is_array($decoded)) {
        return ['ok' => false, 'error' => 'Unexpected non-object JSON response'];
    }

    if (isset($decoded['error']) && is_array($decoded['error'])) {
        $code = (string)($decoded['error']['code'] ?? 'api_error');
        $info = (string)($decoded['error']['info'] ?? 'MediaWiki API error');
        return ['ok' => false, 'error' => "MediaWiki API error ({$code}): {$info}"];
    }

    $pages = [];
    if (isset($decoded['query']) && is_array($decoded['query']) && isset($decoded['query']['pages']) && is_array($decoded['query']['pages'])) {
        $pages = $decoded['query']['pages'];
    }

    return ['ok' => true, 'pages' => $pages];
}

/**
 * Executes the query-1 -> query-2 Wikipedia enrichment pipeline for a single spot
 * using injectable HTTP and pacing callables.
 *
 * `$httpGet(string $url)` must return:
 *   `['ok' => bool, 'status' => ?int, 'body' => ?string, 'retry_after' => ?string, 'error' => ?string]`
 *
 * @param array<string, mixed> $spot
 * @param callable(string): array{ok: bool, status: ?int, body: ?string, retry_after: ?string, error: ?string} $httpGet
 * @param callable(): void $paceBeforeRequest
 * @return array{
 *     outcome: 'fetched'|'no_match'|'failed'|'stop',
 *     data?: array{wiki_title: string, wiki_extract: string, wiki_url: string, wiki_thumbnail_url: ?string},
 *     matched_query?: 'query1'|'query2',
 *     http_status: ?int,
 *     retry_after: ?string,
 *     error: ?string,
 *     requests: int
 * }
 */
function wikiEnrichSpot(array $spot, callable $httpGet, callable $paceBeforeRequest): array
{
    $plan = wikiBuildSearchPlan($spot);
    $spotName = trim((string)($spot['name'] ?? ''));

    $steps = [];
    if ($plan['query1'] !== null) {
        $steps[] = ['stage' => 'query1', 'query' => $plan['query1']];
    }
    $steps[] = ['stage' => 'query2', 'query' => $plan['query2']];

    $requests = 0;
    $errors = [];
    $lastHttpStatus = null;

    foreach ($steps as $step) {
        $paceBeforeRequest();
        $requests++;

        $url = wikiBuildApiQueryUrl($step['query']);
        $resp = $httpGet($url);

        $status = isset($resp['status']) && is_int($resp['status']) ? $resp['status'] : null;
        $retryAfter = isset($resp['retry_after']) && is_string($resp['retry_after']) && trim($resp['retry_after']) !== ''
            ? trim($resp['retry_after'])
            : null;
        $lastHttpStatus = $status;

        // Immediate stop on HTTP 429 (rate limit) or HTTP 403 (User-Agent / IP block)
        if ($status === 429 || $status === 403) {
            return [
                'outcome'     => 'stop',
                'http_status' => $status,
                'retry_after' => $retryAfter,
                'error'       => "Wikipedia API returned HTTP {$status}" . ($retryAfter !== null ? " (Retry-After: {$retryAfter})" : ''),
                'requests'    => $requests,
            ];
        }

        if (empty($resp['ok']) || $status !== 200 || !isset($resp['body']) || !is_string($resp['body'])) {
            $errDetail = (string)($resp['error'] ?? ($status !== null ? "HTTP {$status}" : 'Network error'));
            $errors[] = "{$step['stage']}: {$errDetail}";
            continue;
        }

        $decoded = wikiDecodeApiResponse($resp['body']);
        if (!$decoded['ok']) {
            $errors[] = "{$step['stage']}: {$decoded['error']}";
            continue;
        }

        $selected = wikiSelectBestVerifiedPage(
            $decoded['pages'],
            $plan['variants'],
            $spotName,
            $plan['short_area'],
            $plan['category_name']
        );

        if ($selected !== null) {
            return [
                'outcome'       => 'fetched',
                'data'          => $selected,
                'matched_query' => $step['stage'],
                'http_status'   => 200,
                'retry_after'   => null,
                'error'         => null,
                'requests'      => $requests,
            ];
        }
    }

    if (count($errors) > 0) {
        return [
            'outcome'     => 'failed',
            'http_status' => $lastHttpStatus,
            'retry_after' => null,
            'error'       => wikiUtf8Substr(implode(' / ', $errors), 0, 250),
            'requests'    => $requests,
        ];
    }

    return [
        'outcome'     => 'no_match',
        'http_status' => $lastHttpStatus ?? 200,
        'retry_after' => null,
        'error'       => null,
        'requests'    => $requests,
    ];
}

/**
 * Decides whether a spot candidate should be processed under the current run policy.
 *
 * @param array<string, mixed> $spot
 * @param ?array<string, mixed> $existingRow
 * @param array{
 *     refresh_stale_days: ?int,
 *     retry_no_match_days: ?int,
 *     retry_failed_days: ?int,
 *     refresh_cooldown_days: int
 * } $policy
 * @return array{process: bool, reason: string}
 */
function wikiShouldProcessCandidate(array $spot, ?array $existingRow, array $policy, int $nowTs): array
{
    if (!wikiIsSpotEligible($spot)) {
        return ['process' => false, 'reason' => 'ineligible'];
    }

    if ($existingRow === null) {
        return ['process' => true, 'reason' => 'missing'];
    }

    $status = (string)($existingRow['status'] ?? '');
    $fetchedAtTs = isset($existingRow['fetched_at']) && is_string($existingRow['fetched_at'])
        ? strtotime($existingRow['fetched_at'])
        : false;
    $lastAttemptTs = isset($existingRow['last_attempt_at']) && is_string($existingRow['last_attempt_at'])
        ? strtotime($existingRow['last_attempt_at'])
        : false;

    if ($status === 'fetched') {
        $staleDays = $policy['refresh_stale_days'];
        if ($staleDays === null) {
            return ['process' => false, 'reason' => 'already_fetched'];
        }
        if ($staleDays <= 0) {
            return ['process' => true, 'reason' => 'stale_refresh'];
        }
        if ($fetchedAtTs === false || ($nowTs - $fetchedAtTs) < ($staleDays * 86400)) {
            return ['process' => false, 'reason' => 'fresh'];
        }
        // Prevent immediately retrying a stale refresh whose prior attempt just failed/no-matched
        if (
            $lastAttemptTs !== false
            && $lastAttemptTs > $fetchedAtTs
            && ($nowTs - $lastAttemptTs) < ($policy['refresh_cooldown_days'] * 86400)
        ) {
            return ['process' => false, 'reason' => 'refresh_cooldown'];
        }
        return ['process' => true, 'reason' => 'stale_refresh'];
    }

    if ($status === 'no_match') {
        $retryDays = $policy['retry_no_match_days'];
        if ($retryDays === null) {
            return ['process' => false, 'reason' => 'no_match_cached'];
        }
        if ($retryDays <= 0 || $lastAttemptTs === false || ($nowTs - $lastAttemptTs) >= ($retryDays * 86400)) {
            return ['process' => true, 'reason' => 'retry_no_match'];
        }
        return ['process' => false, 'reason' => 'no_match_cooldown'];
    }

    if ($status === 'failed') {
        $retryDays = $policy['retry_failed_days'];
        if ($retryDays === null) {
            return ['process' => false, 'reason' => 'failed_skipped'];
        }
        if ($retryDays <= 0 || $lastAttemptTs === false || ($nowTs - $lastAttemptTs) >= ($retryDays * 86400)) {
            return ['process' => true, 'reason' => 'retry_failed'];
        }
        return ['process' => false, 'reason' => 'failed_cooldown'];
    }

    return ['process' => true, 'reason' => 'unknown_status'];
}

/**
 * Performs a single HTTPS GET request to Wikipedia using cURL (preferred) or PHP stream fallback.
 *
 * @return array{ok: bool, status: ?int, body: ?string, retry_after: ?string, error: ?string}
 */
function wikiHttpGet(string $url, int $timeoutSec = WIKI_HTTP_TIMEOUT_SEC): array
{
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        if ($ch === false) {
            return [
                'ok'          => false,
                'status'      => null,
                'body'        => null,
                'retry_after' => null,
                'error'       => 'curl_init failed',
            ];
        }

        $retryAfter = null;
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => $timeoutSec,
            CURLOPT_CONNECTTIMEOUT => min(10, $timeoutSec),
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT      => WIKI_BATCH_USER_AGENT,
            CURLOPT_HTTPHEADER     => [
                'Accept: application/json',
            ],
            CURLOPT_HEADERFUNCTION => static function ($curlHandle, string $headerLine) use (&$retryAfter): int {
                $len = strlen($headerLine);
                $parts = explode(':', $headerLine, 2);
                if (count($parts) === 2 && strtolower(trim($parts[0])) === 'retry-after') {
                    $retryAfter = trim($parts[1]);
                }
                return $len;
            },
        ]);

        $body = curl_exec($ch);
        $curlErrno = curl_errno($ch);
        $curlError = curl_error($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);

        if ($curlErrno !== 0 || !is_string($body)) {
            return [
                'ok'          => false,
                'status'      => $status > 0 ? $status : null,
                'body'        => null,
                'retry_after' => $retryAfter,
                'error'       => $curlError !== '' ? $curlError : "cURL error #{$curlErrno}",
            ];
        }

        return [
            'ok'          => $status >= 200 && $status < 300,
            'status'      => $status > 0 ? $status : null,
            'body'        => $body,
            'retry_after' => $retryAfter,
            'error'       => ($status >= 200 && $status < 300) ? null : "HTTP {$status}",
        ];
    }

    // Stream fallback when cURL extension is unavailable
    $context = stream_context_create([
        'http' => [
            'method'          => 'GET',
            'timeout'         => $timeoutSec,
            'ignore_errors'   => true,
            'follow_location' => 0,
            'header'          => "User-Agent: " . WIKI_BATCH_USER_AGENT . "\r\nAccept: application/json\r\n",
        ],
        'ssl' => [
            'verify_peer'      => true,
            'verify_peer_name' => true,
        ],
    ]);

    $body = @file_get_contents($url, false, $context);
    $headers = isset($http_response_header) && is_array($http_response_header) ? $http_response_header : [];

    $status = null;
    $retryAfter = null;
    foreach ($headers as $line) {
        if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m) === 1) {
            $status = (int)$m[1];
        } elseif (stripos($line, 'Retry-After:') === 0) {
            $retryAfter = trim(substr($line, strlen('Retry-After:')));
        }
    }

    if (!is_string($body) || $status === null) {
        return [
            'ok'          => false,
            'status'      => $status,
            'body'        => null,
            'retry_after' => $retryAfter,
            'error'       => 'HTTP stream request failed',
        ];
    }

    return [
        'ok'          => $status >= 200 && $status < 300,
        'status'      => $status,
        'body'        => $body,
        'retry_after' => $retryAfter,
        'error'       => ($status >= 200 && $status < 300) ? null : "HTTP {$status}",
    ];
}

/**
 * Loads KEY=VALUE pairs from an optional .env file into an associative array
 * without modifying process environment variables or logging values.
 *
 * @return array<string, string>
 */
function wikiLoadEnvFile(string $path): array
{
    if (!is_file($path) || !is_readable($path)) {
        throw new RuntimeException("Env file is not readable: {$path}");
    }

    $lines = file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if (!is_array($lines)) {
        throw new RuntimeException("Failed to read env file: {$path}");
    }

    $values = [];
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));
        if (
            strlen($val) >= 2
            && (
                (str_starts_with($val, '"') && str_ends_with($val, '"'))
                || (str_starts_with($val, "'") && str_ends_with($val, "'"))
            )
        ) {
            $val = substr($val, 1, -1);
        }
        if ($key !== '') {
            $values[$key] = $val;
        }
    }

    return $values;
}

/**
 * Creates a CLI-safe PDO connection without including `html/api/config/db.php`
 * (which emits HTTP JSON headers and exits on failure).
 *
 * Reads DB_HOST, DB_PORT (optional, default 3306), DB_NAME (or MYSQL_DATABASE),
 * DB_USER (or MYSQL_USER), and DB_PASS (or MYSQL_PASSWORD) from environment or optional .env file.
 * Never embeds default credentials.
 */
function wikiCreateCliDbConnection(?string $envFilePath = null): PDO
{
    $fileEnv = $envFilePath !== null ? wikiLoadEnvFile($envFilePath) : [];

    $readVar = static function (array $names) use ($fileEnv): string {
        foreach ($names as $name) {
            $envVal = getenv($name);
            if ($envVal !== false && trim($envVal) !== '') {
                return trim($envVal);
            }
            if (isset($fileEnv[$name]) && trim($fileEnv[$name]) !== '') {
                return trim($fileEnv[$name]);
            }
        }
        return '';
    };

    $host = $readVar(['DB_HOST']);
    $port = $readVar(['DB_PORT']);
    $name = $readVar(['DB_NAME', 'MYSQL_DATABASE']);
    $user = $readVar(['DB_USER', 'MYSQL_USER']);
    $pass = $readVar(['DB_PASS', 'MYSQL_PASSWORD']);

    $missing = [];
    if ($host === '') {
        $missing[] = 'DB_HOST';
    }
    if ($name === '') {
        $missing[] = 'DB_NAME (or MYSQL_DATABASE)';
    }
    if ($user === '') {
        $missing[] = 'DB_USER (or MYSQL_USER)';
    }
    if ($pass === '') {
        $missing[] = 'DB_PASS (or MYSQL_PASSWORD)';
    }

    if (count($missing) > 0) {
        throw new RuntimeException(
            'Missing required database configuration environment variables: ' . implode(', ', $missing)
        );
    }

    $dsn = "mysql:host={$host};dbname={$name};charset=utf8mb4";
    if ($port !== '') {
        if (!ctype_digit($port)) {
            throw new RuntimeException('Invalid DB_PORT value (must be numeric)');
        }
        $dsn = "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4";
    }

    return new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ]);
}

/**
 * Persists a single spot's verified enrichment in its own transaction.
 *
 * @param array{wiki_title: string, wiki_extract: string, wiki_url: string, wiki_thumbnail_url: ?string} $data
 */
function wikiSaveFetchedEnrichment(PDO $pdo, int $spotId, array $data, int $httpStatus, string $nowSql): void
{
    $sql = "
        INSERT INTO spot_wiki_enrichments (
            spot_id,
            status,
            wiki_title,
            wiki_extract,
            wiki_url,
            wiki_thumbnail_url,
            fetched_at,
            last_attempt_at,
            last_http_status,
            last_error
        ) VALUES (
            :spot_id,
            'fetched',
            :wiki_title_ins,
            :wiki_extract_ins,
            :wiki_url_ins,
            :wiki_thumbnail_url_ins,
            :fetched_at_ins,
            :last_attempt_at_ins,
            :http_status_ins,
            NULL
        )
        ON DUPLICATE KEY UPDATE
            status = 'fetched',
            wiki_title = :wiki_title_upd,
            wiki_extract = :wiki_extract_upd,
            wiki_url = :wiki_url_upd,
            wiki_thumbnail_url = :wiki_thumbnail_url_upd,
            fetched_at = :fetched_at_upd,
            last_attempt_at = :last_attempt_at_upd,
            last_http_status = :http_status_upd,
            last_error = NULL
    ";

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            ':spot_id'                => $spotId,
            ':wiki_title_ins'         => $data['wiki_title'],
            ':wiki_extract_ins'       => $data['wiki_extract'],
            ':wiki_url_ins'           => $data['wiki_url'],
            ':wiki_thumbnail_url_ins' => $data['wiki_thumbnail_url'],
            ':fetched_at_ins'         => $nowSql,
            ':last_attempt_at_ins'    => $nowSql,
            ':http_status_ins'        => $httpStatus,
            ':wiki_title_upd'         => $data['wiki_title'],
            ':wiki_extract_upd'       => $data['wiki_extract'],
            ':wiki_url_upd'           => $data['wiki_url'],
            ':wiki_thumbnail_url_upd' => $data['wiki_thumbnail_url'],
            ':fetched_at_upd'         => $nowSql,
            ':last_attempt_at_upd'    => $nowSql,
            ':http_status_upd'        => $httpStatus,
        ]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/**
 * Persists a verified `no_match` or transient `failed` attempt in its own transaction.
 *
 * CRITICAL INVARIANT: If the spot already has a verified enrichment (`wiki_extract IS NOT NULL
 * AND fetched_at IS NOT NULL`), existing `status`, `wiki_title`, `wiki_extract`, `wiki_url`,
 * `wiki_thumbnail_url`, and `fetched_at` are preserved unchanged — only attempt metadata
 * (`last_attempt_at`, `last_http_status`, `last_error`) is updated.
 */
function wikiSaveNonFetchedAttempt(
    PDO $pdo,
    int $spotId,
    string $status,
    ?int $httpStatus,
    ?string $errorMessage,
    string $nowSql
): void {
    if ($status !== 'no_match' && $status !== 'failed') {
        throw new InvalidArgumentException("Unsupported non-fetched status: {$status}");
    }

    $safeError = $errorMessage !== null ? wikiUtf8Substr(trim($errorMessage), 0, 250) : null;

    $sql = "
        INSERT INTO spot_wiki_enrichments (
            spot_id,
            status,
            wiki_title,
            wiki_extract,
            wiki_url,
            wiki_thumbnail_url,
            fetched_at,
            last_attempt_at,
            last_http_status,
            last_error
        ) VALUES (
            :spot_id,
            :status_ins,
            NULL,
            NULL,
            NULL,
            NULL,
            NULL,
            :last_attempt_at_ins,
            :http_status_ins,
            :last_error_ins
        )
        ON DUPLICATE KEY UPDATE
            status = IF(wiki_extract IS NOT NULL AND fetched_at IS NOT NULL, status, :status_upd),
            last_attempt_at = :last_attempt_at_upd,
            last_http_status = :http_status_upd,
            last_error = :last_error_upd
    ";

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare($sql);
        $stmt->execute([
            ':spot_id'             => $spotId,
            ':status_ins'          => $status,
            ':last_attempt_at_ins' => $nowSql,
            ':http_status_ins'     => $httpStatus,
            ':last_error_ins'      => $safeError,
            ':status_upd'          => $status,
            ':last_attempt_at_upd' => $nowSql,
            ':http_status_upd'     => $httpStatus,
            ':last_error_upd'      => $safeError,
        ]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}
