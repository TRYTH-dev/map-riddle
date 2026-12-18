import { useQuery } from '@tanstack/react-query';

import { DEFAULT_RANKING_LIMIT, fetchRanking } from '@/lib/ranking-api';
import type { RankingMetric, RankingPeriod } from '@/types/ranking';

export const RANKING_QUERY_KEYS = {
  all: ['ranking'] as const,
  list: (
    period: RankingPeriod = 'total',
    metric: RankingMetric = 'level',
    limit: number = DEFAULT_RANKING_LIMIT
  ) => ['ranking', period, metric, limit] as const,
};

/**
 * Loads the ranking list (`GET /api/ranking.php`).
 * Default view matches follow-up #341 minimal scope: `period=total`, `metric=level`, `limit=50`.
 */
export function useRanking(
  period: RankingPeriod = 'total',
  metric: RankingMetric = 'level',
  limit: number = DEFAULT_RANKING_LIMIT
) {
  return useQuery({
    queryKey: RANKING_QUERY_KEYS.list(period, metric, limit),
    queryFn: ({ signal }) => fetchRanking({ period, metric, limit, signal }),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}
