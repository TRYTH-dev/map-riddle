import { tStatic } from '@/i18n';
import { apiFetch } from '@/lib/api';
import type {
  RankingApiResponse,
  RankingData,
  RankingMetric,
  RankingPeriod,
  RankingRow,
} from '@/types/ranking';

export const RANKING_API_PATH = '/api/ranking.php';
export const DEFAULT_RANKING_LIMIT = 50;

export interface FetchRankingOptions {
  period?: RankingPeriod;
  metric?: RankingMetric;
  limit?: number;
  signal?: AbortSignal;
}

/**
 * Fetches ranking rows via `GET /api/ranking.php?period=...&metric=...&limit=...`.
 * Uses the app's existing `apiFetch` client (PHPSESSID session cookie auth).
 * Source of truth: `html/api/ranking.php` (merged via Web PR #346).
 */
export async function fetchRanking(
  options: FetchRankingOptions = {}
): Promise<RankingData> {
  const period: RankingPeriod = options.period ?? 'total';
  const metric: RankingMetric = options.metric ?? 'level';
  const limit = options.limit ?? DEFAULT_RANKING_LIMIT;

  const response = await apiFetch<RankingApiResponse>(RANKING_API_PATH, {
    method: 'GET',
    query: {
      period,
      metric,
      limit,
    },
    signal: options.signal,
  });

  if (!response || response.status !== 'ok' || !Array.isArray(response.ranking)) {
    throw new Error(response?.message || tStatic('ranking.loadError'));
  }

  const ranking: RankingRow[] = response.ranking.map((row) => ({
    rank: Number(row.rank) || 0,
    userId: Number(row.user_id) || 0,
    nickname: typeof row.nickname === 'string' ? row.nickname : '',
    value: Number(row.value) || 0,
    isMe: row.is_me === true,
  }));

  const myNickname =
    typeof response.my_nickname === 'string' && response.my_nickname.trim().length > 0
      ? response.my_nickname
      : null;

  return {
    period,
    metric,
    myNickname,
    ranking,
  };
}
