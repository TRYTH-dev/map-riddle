import { Platform } from 'react-native';

import { OSM_USER_AGENT } from '@/constants/map';
import {
  isExcludedFacilitySpotName,
  isTemplateFacilityDescription,
  normalizeFacilityText,
} from '@/lib/facilities-api';
import type { FacilityEnrichmentData, FacilityItem } from '@/types/facilities';

/**
 * Wikipedia enrichment cache version matching Web `CACHE_VERSION` in
 * `html/kankoupage.html` (line 235, updated in PR #289).
 */
export const WIKI_CACHE_VERSION = 'v12_wiki_verify_strict';

/**
 * Maximum concurrent Wikipedia enrichment fetches matching Web
 * `startBackgroundEnrichment` (`ENRICH_CONCURRENCY = 4`, `html/kankoupage.html:973`).
 */
export const WIKI_ENRICH_CONCURRENCY = 4;

/**
 * Per-spot retry cooldown for failed Wikipedia enrichment attempts (30 seconds).
 * Failed spots may be retried on facility screen (re)focus once this cooldown elapses.
 */
export const WIKI_RETRY_COOLDOWN_MS = 30_000;

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Maximum number of recent failure records kept in memory.
 * Remove once the real-device Wikipedia enrichment failure root cause is identified and fixed.
 */
export const WIKI_MAX_FAILURE_LOG_ENTRIES = 20;

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Pipeline stage where a Wikipedia enrichment attempt failed.
 * Remove once the real-device Wikipedia enrichment failure root cause is identified and fixed.
 */
export type WikiEnrichmentFailureStage =
  | 'query1'
  | 'query2'
  | 'query1+query2'
  | 'verification'
  | 'worker';

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Structured failure record captured per failed attempt.
 * Remove once the real-device Wikipedia enrichment failure root cause is identified and fixed.
 */
export interface WikiEnrichmentFailureRecord {
  seq: number;
  cacheKey: string;
  spotId: number;
  spotName: string;
  stage: WikiEnrichmentFailureStage;
  httpStatus: number | null;
  errorName: string | null;
  errorMessage: string;
  occurredAt: number;
}

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Immutable snapshot exposed to the in-app diagnostic view.
 * Remove once the real-device Wikipedia enrichment failure root cause is identified and fixed.
 */
export interface WikiEnrichmentDiagnosticSnapshot {
  totalFailureCount: number;
  recentFailures: readonly WikiEnrichmentFailureRecord[];
}

const WIKIPEDIA_API_BASE = 'https://ja.wikipedia.org/w/api.php';
const JAPANESE_CHAR_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/;
const JAPANESE_CHAR_GLOBAL_RE = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FFF]/g;
const DISAMBIGUATION_TITLE_RE = /曖昧さ回避|の同音異義語|の一覧$/;
const DISAMBIGUATION_EXTRACT_RE = /は、曖昧さ回避|曖昧さ回避のためのページ/;
const PAREN_STRIP_RE = /（.*?）|\(.*?\)/g;
const PAREN_INNER_RE = /[（(]([^）)]+)[）)]/;
const CITY_CORE_RE = /^(.*?[市区町村])[^市区町村]*$/;

/**
 * Foreign place hints used to reject overseas articles when no domestic hint is present.
 * Exact copy of `foreignHints` in `html/kankoupage.html` (lines 478-482).
 */
const FOREIGN_HINTS: readonly string[] = [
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

/**
 * Base domestic keywords combined with `spot.shortArea` and `categoryName`.
 * Exact copy of `domesticHints` base list in `html/kankoupage.html` (line 486).
 */
const DOMESTIC_BASE_HINTS: readonly string[] = [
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

/**
 * Prefectures outside Hyogo/Osaka checked against the first 120 chars of extract
 * when `hasDomesticHint` is false.
 * Exact copy of `outsidePrefectures` in `html/kankoupage.html` (lines 498-506).
 */
const OUTSIDE_PREFECTURES: readonly string[] = [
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

export interface WikiApiPage {
  pageid?: number;
  title?: string;
  extract?: string;
  missing?: string | boolean;
  thumbnail?: {
    source?: string;
    width?: number;
    height?: number;
  };
}

interface WikiApiQueryResponse {
  query?: {
    pages?: Record<string, WikiApiPage>;
  };
}

export interface WikiSpotTarget {
  id: number;
  name: string;
  shortArea: string;
  categoryName: string;
  sqlDescription: string;
}

export function buildWikiCacheKey(spot: Pick<WikiSpotTarget, 'id' | 'name'>): string {
  return `${WIKI_CACHE_VERSION}_${spot.id}_${spot.name}`;
}

export function hasJapaneseChar(str: string): boolean {
  return JAPANESE_CHAR_RE.test(String(str || ''));
}

/**
 * Generates normalized spot-name search & matching variants.
 * Exact port of `buildNameVariants` in `html/kankoupage.html` (lines 400-417).
 */
export function buildWikiNameVariants(spotName: string): string[] {
  const variants = new Set<string>();
  const raw = String(spotName || '').trim();
  if (!raw) return [];

  const noParen = raw.replace(PAREN_STRIP_RE, '').trim();
  const parenInner = (raw.match(PAREN_INNER_RE) || [])[1] || '';

  for (const v of [raw, noParen, normalizeFacilityText(raw), normalizeFacilityText(noParen)]) {
    if (v && v.length >= 2) {
      variants.add(v);
    }
  }

  if (parenInner && parenInner.length >= 2) {
    variants.add(parenInner.trim());
  }

  return Array.from(variants);
}

/**
 * Rejects Wikipedia disambiguation and list pages.
 * Exact port of `isDisambiguationPage` in `html/kankoupage.html` (lines 419-426).
 */
export function isWikiDisambiguationPage(page: WikiApiPage | null | undefined): boolean {
  const title = String(page?.title || '');
  const extract = String(page?.extract || '');
  return DISAMBIGUATION_TITLE_RE.test(title) || DISAMBIGUATION_EXTRACT_RE.test(extract);
}

/**
 * Strict Wikipedia article verification matching `isVerifiedSpotWikiPage`
 * in `html/kankoupage.html` (lines 428-511, including PR #289 strict rules):
 * - Non-missing page with non-empty extract and not a disambiguation/list page
 * - Japanese characters in title, and at least 15 Japanese characters in extract
 * - Title matches a spot-name variant (short titles < 4 chars cannot match merely as a substring of spot name)
 * - First 120 chars of extract corroborate either the base spot name (>= 3 chars)
 *   or both the article title (>= 4 chars) and a spot location token
 * - Rejects foreign or outside-prefecture articles when no domestic hint matches
 */
export function isVerifiedSpotWikiPage(
  page: WikiApiPage | null | undefined,
  variants: readonly string[],
  spot: Pick<WikiSpotTarget, 'name' | 'shortArea'>,
  categoryName: string
): boolean {
  const isMissing = page?.missing !== undefined && page.missing !== false;
  if (!page || isMissing || !page.extract || isWikiDisambiguationPage(page)) {
    return false;
  }

  const title = String(page.title || '');
  const extract = String(page.extract || '');

  if (!hasJapaneseChar(title)) return false;

  const jpCharCount = (extract.match(JAPANESE_CHAR_GLOBAL_RE) || []).length;
  if (jpCharCount < 15) return false;

  const normTitle = normalizeFacilityText(title);
  const matchedName = variants.some((v) => {
    const nv = normalizeFacilityText(v);
    if (!nv || nv.length < 2) return false;
    if (normTitle === nv || normTitle.includes(nv)) return true;
    // Reject short generic/place titles that are only a substring of the spot name (Issue #289).
    return normTitle.length >= 4 && nv.includes(normTitle);
  });
  if (!matchedName) return false;

  // Require opening-text corroboration in the first 120 chars (Issue #289).
  const opening = normalizeFacilityText(extract.slice(0, 120));
  const locationTokens = String(spot.shortArea || '')
    .split(/[\s・/]+/)
    .flatMap((token) => {
      const tokens = [token];
      const cityCore = token.replace(CITY_CORE_RE, '$1');
      if (cityCore && cityCore !== token) {
        tokens.push(cityCore);
      }
      return tokens;
    })
    .map((token) => normalizeFacilityText(token))
    .filter((token) => token.length >= 2);

  const baseNorm = normalizeFacilityText(String(spot.name || '').replace(PAREN_STRIP_RE, ''));
  const nameInOpening = baseNorm.length >= 3 && opening.includes(baseNorm);
  const titleWithLocation =
    normTitle.length >= 4 &&
    opening.includes(normTitle) &&
    locationTokens.some((token) => opening.includes(token));
  if (!nameInOpening && !titleWithLocation) return false;

  const domesticHints = [spot.shortArea, categoryName, ...DOMESTIC_BASE_HINTS]
    .filter((entry): entry is string => Boolean(entry))
    .flatMap((entry) => entry.split(/[・\s/]+/))
    .filter((word) => word.length >= 2);

  const combined = `${title} ${extract}`;
  const hasDomesticHint = domesticHints.some((hint) => combined.includes(hint));
  const hasForeignHint = FOREIGN_HINTS.some((hint) => extract.slice(0, 140).includes(hint));
  if (hasForeignHint && !hasDomesticHint) return false;

  const hasOutsidePref = OUTSIDE_PREFECTURES.some((pref) => extract.slice(0, 120).includes(pref));
  if (hasOutsidePref && !hasDomesticHint) return false;

  return true;
}

/**
 * Selects the best verified Wikipedia page matching Web sorting rules
 * (`html/kankoupage.html:529-546`): exact normalized title match first, then shortest title.
 */
export function selectBestVerifiedWikiPage(
  pages: readonly WikiApiPage[],
  variants: readonly string[],
  spot: Pick<WikiSpotTarget, 'name' | 'shortArea'>,
  categoryName: string
): FacilityEnrichmentData | null {
  const candidates = pages.filter((page) =>
    isVerifiedSpotWikiPage(page, variants, spot, categoryName)
  );
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const normA = normalizeFacilityText(String(a.title || ''));
    const normB = normalizeFacilityText(String(b.title || ''));
    const aExact = variants.some((v) => normalizeFacilityText(v) === normA) ? -1 : 0;
    const bExact = variants.some((v) => normalizeFacilityText(v) === normB) ? -1 : 0;
    if (aExact !== bExact) return aExact - bExact;
    return String(a.title || '').length - String(b.title || '').length;
  });

  const best = candidates[0];
  const extract = String(best.extract || '').trim();
  if (!extract) return null;

  const thumbnailUrl =
    typeof best.thumbnail?.source === 'string' && best.thumbnail.source.trim().length > 0
      ? best.thumbnail.source.trim()
      : null;

  return {
    extract,
    thumbnailUrl,
  };
}

function buildWikipediaSearchUrl(query: string): string {
  return (
    `${WIKIPEDIA_API_BASE}?action=query` +
    `&generator=search&gsrsearch=${encodeURIComponent(query)}` +
    `&gsrlimit=6&redirects=1` +
    `&prop=extracts|pageimages` +
    `&exintro=1&explaintext=1&exchars=260` +
    `&piprop=thumbnail&pithumbsize=640` +
    `&format=json&origin=*`
  );
}

interface ExtractedWikiErrorInfo {
  httpStatus: number | null;
  errorName: string | null;
  errorMessage: string;
}

class WikiHttpError extends Error {
  readonly httpStatus: number;

  constructor(status: number, statusText?: string) {
    const suffix = statusText ? ` ${statusText}` : '';
    super(`Wikipedia API returned HTTP ${status}${suffix}`);
    this.name = 'WikiHttpError';
    this.httpStatus = status;
  }
}

class WikiVerificationError extends Error {
  readonly causeError: unknown;

  constructor(cause: unknown) {
    const info = extractWikiErrorInfo(cause);
    super(info.errorMessage);
    this.name = info.errorName ?? 'WikiVerificationError';
    this.causeError = cause;
  }
}

function extractWikiErrorInfo(err: unknown): ExtractedWikiErrorInfo {
  if (err instanceof WikiHttpError) {
    return {
      httpStatus: err.httpStatus,
      errorName: err.name,
      errorMessage: err.message,
    };
  }
  if (err instanceof WikiVerificationError) {
    return {
      httpStatus: null,
      errorName: err.name,
      errorMessage: err.message,
    };
  }
  if (err instanceof Error) {
    return {
      httpStatus: null,
      errorName: err.name || 'Error',
      errorMessage: err.message || String(err),
    };
  }
  if (typeof err === 'object' && err !== null) {
    const maybeErr = err as { name?: unknown; message?: unknown; status?: unknown };
    const httpStatus =
      typeof maybeErr.status === 'number' && Number.isFinite(maybeErr.status)
        ? maybeErr.status
        : null;
    const errorName =
      typeof maybeErr.name === 'string' && maybeErr.name.trim().length > 0
        ? maybeErr.name.trim()
        : null;
    const errorMessage =
      typeof maybeErr.message === 'string' && maybeErr.message.trim().length > 0
        ? maybeErr.message.trim()
        : String(err);
    return { httpStatus, errorName, errorMessage };
  }
  return {
    httpStatus: null,
    errorName: null,
    errorMessage: String(err),
  };
}

function formatExtractedWikiErrorSummary(info: ExtractedWikiErrorInfo): string {
  if (info.httpStatus !== null) {
    return `HTTP ${info.httpStatus} (${info.errorMessage})`;
  }
  if (info.errorName) {
    return `${info.errorName}: ${info.errorMessage}`;
  }
  return info.errorMessage;
}

/**
 * Executes a single ja.wikipedia.org Action API search and applies strict verification.
 * Throws on network/HTTP failures so callers avoid falsely caching transient errors.
 */
async function searchVerifiedSpotWiki(
  query: string,
  variants: readonly string[],
  spot: Pick<WikiSpotTarget, 'name' | 'shortArea'>,
  categoryName: string,
  signal?: AbortSignal
): Promise<FacilityEnrichmentData | null> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  // Wikimedia API policy recommends a descriptive User-Agent on native clients.
  // Omit on Web so browsers do not trigger a CORS preflight against ja.wikipedia.org.
  if (Platform.OS !== 'web') {
    headers['User-Agent'] = OSM_USER_AGENT;
  }

  const response = await fetch(buildWikipediaSearchUrl(query), {
    method: 'GET',
    headers,
    signal,
  });
  if (!response.ok) {
    throw new WikiHttpError(response.status, response.statusText);
  }

  const data = (await response.json()) as WikiApiQueryResponse;
  const pagesObj = data?.query?.pages;
  if (!pagesObj || typeof pagesObj !== 'object') {
    return null;
  }

  try {
    return selectBestVerifiedWikiPage(Object.values(pagesObj), variants, spot, categoryName);
  } catch (verifyErr) {
    throw new WikiVerificationError(verifyErr);
  }
}

// Session-level in-memory cache (equivalent to Web `infoCache` + `sessionStorage`)
// storing verified Wikipedia enrichments or `null` for verified no-match spots.
const wikiSessionCache = new Map<string, FacilityEnrichmentData | null>();
const wikiInFlight = new Map<string, Promise<FacilityEnrichmentData | null>>();
// Session-level in-memory failure timestamp map (cacheKey -> epoch ms of latest failure)
// used to enforce the per-spot retry cooldown (no persistence).
const wikiFailedAt = new Map<string, number>();

// TEMPORARY DIAGNOSTIC (slice 4f): In-memory failure reason store and subscriber list.
// Remove this diagnostic recording block and its exports once the real-device enrichment
// failure root cause is identified and fixed.
const wikiLatestFailureByKey = new Map<string, WikiEnrichmentFailureRecord>();
let wikiFailureSeq = 0;
let wikiTotalFailureCount = 0;
let wikiRecentFailures: WikiEnrichmentFailureRecord[] = [];
let wikiDiagnosticSnapshot: WikiEnrichmentDiagnosticSnapshot = {
  totalFailureCount: 0,
  recentFailures: wikiRecentFailures,
};
const wikiFailureListeners = new Set<() => void>();

function notifyWikiFailureListeners(): void {
  for (const listener of wikiFailureListeners) {
    try {
      listener();
    } catch {
      // Never allow a UI subscriber exception to interfere with background enrichment.
    }
  }
}

function recordWikiFailure(
  spot: Pick<WikiSpotTarget, 'id' | 'name'>,
  cacheKey: string,
  stage: WikiEnrichmentFailureStage,
  info: ExtractedWikiErrorInfo
): void {
  const occurredAt = Date.now();

  if (!wikiSessionCache.has(cacheKey)) {
    wikiFailedAt.set(cacheKey, occurredAt);
  }

  // TEMPORARY DIAGNOSTIC (slice 4f): Capture failure reason per spot key and in the recent log.
  const record: WikiEnrichmentFailureRecord = {
    seq: ++wikiFailureSeq,
    cacheKey,
    spotId: spot.id,
    spotName: spot.name,
    stage,
    httpStatus: info.httpStatus,
    errorName: info.errorName,
    errorMessage: info.errorMessage,
    occurredAt,
  };

  wikiLatestFailureByKey.set(cacheKey, record);
  wikiTotalFailureCount += 1;
  wikiRecentFailures = [record, ...wikiRecentFailures].slice(0, WIKI_MAX_FAILURE_LOG_ENTRIES);
  wikiDiagnosticSnapshot = {
    totalFailureCount: wikiTotalFailureCount,
    recentFailures: wikiRecentFailures,
  };

  const summary = formatExtractedWikiErrorSummary(info);
  const logLine = `[facility-wiki] enrichment failed spot="${record.spotName}" (${record.cacheKey}) stage=${record.stage}: ${summary}`;
  if (stage === 'worker') {
    console.error(logLine);
  } else {
    console.warn(logLine);
  }

  notifyWikiFailureListeners();
}

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Records a worker-level exception caught outside the
 * inner query try/catch blocks so no failure can terminate or bypass observability silently.
 * Remove once the real-device failure root cause is identified.
 */
export function recordFacilityWikiWorkerFailure(
  spot: Pick<WikiSpotTarget, 'id' | 'name'> | null | undefined,
  error: unknown
): void {
  try {
    const spotId = typeof spot?.id === 'number' && Number.isFinite(spot.id) ? spot.id : -1;
    const spotName =
      typeof spot?.name === 'string' && spot.name.trim().length > 0 ? spot.name : '(unknown)';
    const safeSpot = { id: spotId, name: spotName };
    const cacheKey = buildWikiCacheKey(safeSpot);
    recordWikiFailure(safeSpot, cacheKey, 'worker', extractWikiErrorInfo(error));
  } catch (recordingErr) {
    console.error('[facility-wiki] failed to record worker exception:', error, recordingErr);
  }
}

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Returns the latest recorded failure reason for a spot key, if any.
 * Remove once the real-device failure root cause is identified.
 */
export function getFacilityWikiFailureForSpot(
  spot: Pick<WikiSpotTarget, 'id' | 'name'>
): WikiEnrichmentFailureRecord | null {
  return wikiLatestFailureByKey.get(buildWikiCacheKey(spot)) ?? null;
}

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Returns an immutable snapshot of recent Wikipedia enrichment
 * failures for `useSyncExternalStore` in the temporary in-app diagnostic display.
 * Remove once the real-device failure root cause is identified.
 */
export function getFacilityWikiDiagnosticSnapshot(): WikiEnrichmentDiagnosticSnapshot {
  return wikiDiagnosticSnapshot;
}

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Subscribes to failure log updates for the temporary
 * in-app diagnostic display. Remove once the real-device failure root cause is identified.
 */
export function subscribeFacilityWikiFailures(listener: () => void): () => void {
  wikiFailureListeners.add(listener);
  return () => {
    wikiFailureListeners.delete(listener);
  };
}

/**
 * TEMPORARY DIAGNOSTIC (slice 4f): Clears the displayed recent failure log entries.
 * Does not alter session enrichment cache or per-spot retry cooldown state.
 * Remove once the real-device failure root cause is identified.
 */
export function clearFacilityWikiFailureLog(): void {
  wikiTotalFailureCount = 0;
  wikiRecentFailures = [];
  wikiDiagnosticSnapshot = {
    totalFailureCount: 0,
    recentFailures: wikiRecentFailures,
  };
  notifyWikiFailureListeners();
}

interface QueuedTask {
  run: () => void;
}

let activeWikiRequests = 0;
const wikiRequestQueue: QueuedTask[] = [];

function drainWikiQueue(): void {
  while (activeWikiRequests < WIKI_ENRICH_CONCURRENCY && wikiRequestQueue.length > 0) {
    const next = wikiRequestQueue.shift();
    if (!next) break;
    activeWikiRequests++;
    next.run();
  }
}

function enqueueWikiRequest<T>(fn: () => Promise<T>, priority = false): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const task: QueuedTask = {
      run: () => {
        void Promise.resolve()
          .then(fn)
          .then(resolve, reject)
          .finally(() => {
            activeWikiRequests = Math.max(0, activeWikiRequests - 1);
            drainWikiQueue();
          });
      },
    };

    if (priority) {
      wikiRequestQueue.unshift(task);
    } else {
      wikiRequestQueue.push(task);
    }
    drainWikiQueue();
  });
}

/**
 * Synchronously reads any already-resolved session cache entry for a facility.
 * Returns `undefined` when not yet checked, `null` when checked with no verified match,
 * or the verified `FacilityEnrichmentData`.
 */
export function getCachedFacilityWikiEnrichment(
  spot: Pick<WikiSpotTarget, 'id' | 'name'>
): FacilityEnrichmentData | null | undefined {
  const key = buildWikiCacheKey(spot);
  if (!wikiSessionCache.has(key)) return undefined;
  return wikiSessionCache.get(key) ?? null;
}

/**
 * Checks whether a spot is eligible for Wikipedia background enrichment
 * matching Web `html/kankoupage.html` (lines 551-571, 701-703, 968).
 */
export function isFacilityEligibleForWikiEnrichment(
  spot: Pick<WikiSpotTarget, 'name' | 'sqlDescription'>
): boolean {
  if (isExcludedFacilitySpotName(spot.name)) return false;
  return isTemplateFacilityDescription(spot.sqlDescription);
}

/**
 * Returns true when a spot previously failed Wikipedia enrichment and is eligible
 * for retry (not cached as success or verified no-match, not currently in flight,
 * and at least `WIKI_RETRY_COOLDOWN_MS` has elapsed since its last failure).
 */
export function isFacilityWikiRetryEligible(
  spot: Pick<WikiSpotTarget, 'id' | 'name'>,
  now: number = Date.now()
): boolean {
  const key = buildWikiCacheKey(spot);
  if (wikiSessionCache.has(key) || wikiInFlight.has(key)) {
    return false;
  }
  const failedAt = wikiFailedAt.get(key);
  if (failedAt === undefined) {
    return false;
  }
  return now - failedAt >= WIKI_RETRY_COOLDOWN_MS;
}

/**
 * Fetches verified Wikipedia enrichment for a single facility spot through the shared
 * max-4 concurrent queue.
 *
 * Matches `fetchWebSummary` in `html/kankoupage.html` (lines 550-630):
 * - Skips excluded spots and spots with non-template DB descriptions
 * - Tries `${primaryName} ${areaWord}` first, then falls back to `${primaryName}`
 *   with per-query error isolation so a failure in query 1 never skips query 2
 * - Caches verified results (and verified no-match responses) for the session
 * - On network/API failure, resolves silently to `null` (keeping DB content with no error UI)
 *   and records the failure timestamp & diagnostic reason so refocus can retry after cooldown
 */
export function fetchFacilityWikiEnrichment(
  spot: WikiSpotTarget,
  options?: { priority?: boolean; signal?: AbortSignal; allowRetry?: boolean }
): Promise<FacilityEnrichmentData | null> {
  if (!isFacilityEligibleForWikiEnrichment(spot)) {
    return Promise.resolve(null);
  }

  const cacheKey = buildWikiCacheKey(spot);
  if (wikiSessionCache.has(cacheKey)) {
    return Promise.resolve(wikiSessionCache.get(cacheKey) ?? null);
  }

  const existing = wikiInFlight.get(cacheKey);
  if (existing) {
    return existing;
  }

  const signal = options?.signal;
  if (signal?.aborted) {
    return Promise.resolve(null);
  }

  const lastFailedAt = wikiFailedAt.get(cacheKey);
  if (lastFailedAt !== undefined) {
    if (!options?.allowRetry || Date.now() - lastFailedAt < WIKI_RETRY_COOLDOWN_MS) {
      return Promise.resolve(null);
    }
  }

  const promise = enqueueWikiRequest(async () => {
    try {
      if (wikiSessionCache.has(cacheKey)) {
        return wikiSessionCache.get(cacheKey) ?? null;
      }
      if (signal?.aborted) {
        return null;
      }

      const variants = buildWikiNameVariants(spot.name);
      const primaryName = variants[0] || spot.name;
      const areaWord =
        spot.shortArea || (spot.categoryName ? spot.categoryName.split('・')[0] : '') || '';

      let result: FacilityEnrichmentData | null = null;
      let query1Failure: {
        stage: 'query1' | 'verification';
        info: ExtractedWikiErrorInfo;
      } | null = null;
      let query2Failure: {
        stage: 'query2' | 'verification';
        info: ExtractedWikiErrorInfo;
      } | null = null;

      if (areaWord) {
        try {
          result = await searchVerifiedSpotWiki(
            `${primaryName} ${areaWord}`,
            variants,
            spot,
            spot.categoryName,
            signal
          );
        } catch (err) {
          // Isolate query 1 failures so query 2 (spot-name-only fallback) still runs.
          query1Failure = {
            stage: err instanceof WikiVerificationError ? 'verification' : 'query1',
            info: extractWikiErrorInfo(err),
          };
        }
      }

      if (!result && !signal?.aborted) {
        try {
          result = await searchVerifiedSpotWiki(
            primaryName,
            variants,
            spot,
            spot.categoryName,
            signal
          );
        } catch (err) {
          query2Failure = {
            stage: err instanceof WikiVerificationError ? 'verification' : 'query2',
            info: extractWikiErrorInfo(err),
          };
        }
      }

      if (signal?.aborted) {
        return null;
      }

      if (result) {
        wikiFailedAt.delete(cacheKey);
        wikiLatestFailureByKey.delete(cacheKey);
        wikiSessionCache.set(cacheKey, result);
        return result;
      }

      if (query1Failure || query2Failure) {
        // Failure silently keeps DB content (matching Web kankoupage.html:992-994; no error UI)
        // and records the failure timestamp + reason so refocus can retry after cooldown.
        let stage: WikiEnrichmentFailureStage;
        let info: ExtractedWikiErrorInfo;

        if (query1Failure && query2Failure) {
          if (query1Failure.stage === 'verification' || query2Failure.stage === 'verification') {
            stage = 'verification';
            info =
              query2Failure.stage === 'verification' ? query2Failure.info : query1Failure.info;
          } else {
            stage = 'query1+query2';
            const q1Summary = formatExtractedWikiErrorSummary(query1Failure.info);
            const q2Summary = formatExtractedWikiErrorSummary(query2Failure.info);
            info =
              q1Summary === q2Summary
                ? query2Failure.info
                : {
                    httpStatus: query2Failure.info.httpStatus ?? query1Failure.info.httpStatus,
                    errorName: query2Failure.info.errorName ?? query1Failure.info.errorName,
                    errorMessage: `Q1: ${q1Summary} / Q2: ${q2Summary}`,
                  };
          }
        } else if (query1Failure) {
          stage = query1Failure.stage;
          info = query1Failure.info;
        } else {
          stage = query2Failure!.stage;
          info = query2Failure!.info;
        }

        recordWikiFailure(spot, cacheKey, stage, info);
        return null;
      }

      wikiFailedAt.delete(cacheKey);
      wikiLatestFailureByKey.delete(cacheKey);
      wikiSessionCache.set(cacheKey, null);
      return null;
    } catch (err) {
      if (!signal?.aborted) {
        recordWikiFailure(spot, cacheKey, 'worker', extractWikiErrorInfo(err));
      }
      return null;
    }
  }, options?.priority ?? false).finally(() => {
    wikiInFlight.delete(cacheKey);
  });

  wikiInFlight.set(cacheKey, promise);
  return promise;
}

export interface BackgroundEnrichmentController {
  cancel: () => void;
}

/**
 * Starts background Wikipedia enrichment over eligible (`needsEnrichment`) spots
 * with at most 4 concurrent workers, matching `startBackgroundEnrichment` in
 * `html/kankoupage.html` (lines 968-1002).
 */
export function startFacilityBackgroundEnrichment(
  facilities: readonly FacilityItem[],
  onEnriched: (spotId: number, enrichment: FacilityEnrichmentData) => void
): BackgroundEnrichmentController {
  const spotsToEnrich = facilities.filter(
    (spot) => spot.needsEnrichment && isFacilityEligibleForWikiEnrichment(spot)
  );

  let cancelled = false;
  if (spotsToEnrich.length === 0) {
    return { cancel: () => {} };
  }

  let nextIndex = 0;

  const runWorker = async () => {
    while (!cancelled && nextIndex < spotsToEnrich.length) {
      const spot = spotsToEnrich[nextIndex++];
      if (!spot) continue;

      try {
        const cached = getCachedFacilityWikiEnrichment(spot);
        if (cached !== undefined) {
          if (cached && !cancelled) {
            onEnriched(spot.id, cached);
          }
          continue;
        }

        const fetched = await fetchFacilityWikiEnrichment(spot, { allowRetry: true });
        if (!cancelled && fetched) {
          onEnriched(spot.id, fetched);
        }
      } catch (error) {
        recordFacilityWikiWorkerFailure(spot, error);
      }
    }
  };

  const workerCount = Math.min(WIKI_ENRICH_CONCURRENCY, spotsToEnrich.length);
  for (let i = 0; i < workerCount; i++) {
    void runWorker().catch((error) => {
      recordFacilityWikiWorkerFailure(null, error);
    });
  }

  return {
    cancel: () => {
      cancelled = true;
    },
  };
}

/**
 * Retries Wikipedia enrichment for spots whose earlier attempt failed and whose
 * per-spot cooldown (`WIKI_RETRY_COOLDOWN_MS`) has elapsed.
 * Uses the same max-4 concurrent queue as initial background enrichment.
 */
export function retryFailedFacilityEnrichments(
  facilities: readonly FacilityItem[],
  onEnriched: (spotId: number, enrichment: FacilityEnrichmentData) => void
): BackgroundEnrichmentController {
  const now = Date.now();
  const spotsToRetry = facilities.filter(
    (spot) =>
      spot.needsEnrichment &&
      isFacilityEligibleForWikiEnrichment(spot) &&
      isFacilityWikiRetryEligible(spot, now)
  );

  let cancelled = false;
  if (spotsToRetry.length === 0) {
    return { cancel: () => {} };
  }

  let nextIndex = 0;

  const runWorker = async () => {
    while (!cancelled && nextIndex < spotsToRetry.length) {
      const spot = spotsToRetry[nextIndex++];
      if (!spot) continue;

      try {
        if (!isFacilityWikiRetryEligible(spot)) {
          continue;
        }

        const fetched = await fetchFacilityWikiEnrichment(spot, { allowRetry: true });
        if (fetched) {
          onEnriched(spot.id, fetched);
        }
      } catch (error) {
        recordFacilityWikiWorkerFailure(spot, error);
      }
    }
  };

  const workerCount = Math.min(WIKI_ENRICH_CONCURRENCY, spotsToRetry.length);
  for (let i = 0; i < workerCount; i++) {
    void runWorker().catch((error) => {
      recordFacilityWikiWorkerFailure(null, error);
    });
  }

  return {
    cancel: () => {
      cancelled = true;
    },
  };
}
