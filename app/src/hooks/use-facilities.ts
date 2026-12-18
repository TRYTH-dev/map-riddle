import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { MAP_QUERY_KEYS } from '@/hooks/use-map-spots';
import { STAMPS_QUERY_KEYS } from '@/hooks/use-stamps';
import { tStatic } from '@/i18n';
import { buildFacilityCatalog } from '@/lib/facilities-api';
import {
  fetchFacilityWikiEnrichment,
  getCachedFacilityWikiEnrichment,
  recordFacilityWikiWorkerFailure,
  retryFailedFacilityEnrichments,
  startFacilityBackgroundEnrichment,
} from '@/lib/facility-wiki';
import { fetchSpots, fetchUserBadges } from '@/lib/map-api';
import type {
  FacilityCategory,
  FacilityEnrichmentData,
  FacilityItem,
} from '@/types/facilities';

/**
 * Shared TanStack Query keys for the facility directory:
 * - `MAP_QUERY_KEYS.spots` (`['map', 'spots']`) shares the `GET /api/spots.php` response with Map
 * - `STAMPS_QUERY_KEYS.userBadges` (`['map', 'userBadges']`) shares the canonical `GET /api/get_user_badges.php`
 *   acquired-badge source with Stamp Book (slice 1d), Map (slice 1b), and Quiz optimistic updates (slice 1c)
 */
export const FACILITIES_QUERY_KEYS = {
  spots: MAP_QUERY_KEYS.spots,
  userBadges: STAMPS_QUERY_KEYS.userBadges,
} as const;

export interface UseFacilitiesResult {
  facilities: FacilityItem[];
  facilitiesById: ReadonlyMap<number, FacilityItem>;
  categories: FacilityCategory[];
  hasLoadedSpots: boolean;
  isLoading: boolean;
  isFetching: boolean;
  spotsError: Error | null;
  badgeSyncError: Error | null;
  refetchAll: () => Promise<void>;
  refetchBadges: () => Promise<void>;
  /** Bumps a spot's Wikipedia enrichment to the head of the concurrency-4 queue (e.g. on modal open). */
  prioritizeEnrichment: (facility: FacilityItem) => void;
}

/**
 * Loads the facility list (`GET /api/spots.php?q=`) and canonical user badge state
 * (`GET /api/get_user_badges.php`) via TanStack Query, then runs background Wikipedia
 * enrichment (max 4 concurrent fetches) for spots with missing/template DB descriptions.
 *
 * Reuses the exact slice-1b / slice-1d query keys so quiz clears and badge refreshes
 * stay synchronized across Map, Stamp Book, and Facility pages with zero divergence.
 */
export function useFacilities(): UseFacilitiesResult {
  const spotsQuery = useQuery({
    queryKey: FACILITIES_QUERY_KEYS.spots,
    queryFn: ({ signal }) => fetchSpots(null, signal),
    staleTime: 60_000,
  });

  const badgesQuery = useQuery({
    queryKey: FACILITIES_QUERY_KEYS.userBadges,
    queryFn: ({ signal }) => fetchUserBadges(signal),
    staleTime: 30_000,
  });

  const [enrichmentBySpotId, setEnrichmentBySpotId] = useState<
    Record<number, FacilityEnrichmentData>
  >({});

  const isMountedRef = useRef<boolean>(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const baseCatalog = useMemo(
    () =>
      spotsQuery.data
        ? buildFacilityCatalog(spotsQuery.data, badgesQuery.data)
        : { facilities: [], categories: [] },
    [spotsQuery.data, badgesQuery.data]
  );

  // Build a stable candidate list keyed only on `spotsQuery.data` so badge refreshes
  // do not restart Wikipedia background enrichment.
  const baseSpotsOnly = useMemo(
    () => (spotsQuery.data ? buildFacilityCatalog(spotsQuery.data).facilities : []),
    [spotsQuery.data]
  );

  const baseSpotsOnlyRef = useRef<FacilityItem[]>(baseSpotsOnly);
  baseSpotsOnlyRef.current = baseSpotsOnly;
  const hasFocusedOnceRef = useRef<boolean>(false);

  const applyEnrichment = useCallback((spotId: number, enrichment: FacilityEnrichmentData) => {
    if (!isMountedRef.current) return;
    setEnrichmentBySpotId((prev) => {
      const existing = prev[spotId];
      if (
        existing &&
        existing.extract === enrichment.extract &&
        existing.thumbnailUrl === enrichment.thumbnailUrl
      ) {
        return prev;
      }
      return {
        ...prev,
        [spotId]: enrichment,
      };
    });
  }, []);

  // Defer background enrichment until after initial DB-based list render (matching Web
  // requestIdleCallback / setTimeout(..., 0) in html/kankoupage.html:1007-1011).
  useEffect(() => {
    if (baseSpotsOnly.length === 0) return;

    let controller: { cancel: () => void } | null = null;
    const timer = setTimeout(() => {
      controller = startFacilityBackgroundEnrichment(baseSpotsOnly, applyEnrichment);
    }, 0);

    return () => {
      clearTimeout(timer);
      controller?.cancel();
    };
  }, [applyEnrichment, baseSpotsOnly]);

  // Retry previously failed Wikipedia enrichments whenever the facilities tab/screen
  // regains focus, subject to the per-spot cooldown (`WIKI_RETRY_COOLDOWN_MS`, 30s).
  // Skips initial focus on mount because the effect above handles the initial run.
  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      const spots = baseSpotsOnlyRef.current;
      if (spots.length === 0) return;

      const controller = retryFailedFacilityEnrichments(spots, applyEnrichment);
      return () => {
        controller.cancel();
      };
    }, [applyEnrichment])
  );

  const prioritizeEnrichment = useCallback(
    (facility: FacilityItem) => {
      if (!facility.needsEnrichment) return;
      const cached = getCachedFacilityWikiEnrichment(facility);
      if (cached !== undefined) {
        if (cached) {
          applyEnrichment(facility.id, cached);
        }
        return;
      }

      void fetchFacilityWikiEnrichment(facility, { priority: true })
        .then((fetched) => {
          if (fetched) {
            applyEnrichment(facility.id, fetched);
          }
        })
        .catch((error: unknown) => {
          recordFacilityWikiWorkerFailure(facility, error);
        });
    },
    [applyEnrichment]
  );

  // Preserve per-item object identity for unchanged spots so React.memo(FacilityCard)
  // only re-renders the specific card whose enrichment arrived.
  const mergedCacheRef = useRef<
    Map<
      number,
      {
        base: FacilityItem;
        enrichment: FacilityEnrichmentData | null;
        merged: FacilityItem;
      }
    >
  >(new Map());

  const facilities = useMemo(() => {
    const prevCache = mergedCacheRef.current;
    const nextCache = new Map<
      number,
      {
        base: FacilityItem;
        enrichment: FacilityEnrichmentData | null;
        merged: FacilityItem;
      }
    >();

    const mergedList = baseCatalog.facilities.map((item) => {
      const enrichment =
        enrichmentBySpotId[item.id] ?? getCachedFacilityWikiEnrichment(item) ?? null;
      const prevEntry = prevCache.get(item.id);
      if (
        prevEntry &&
        prevEntry.base === item &&
        prevEntry.enrichment === enrichment
      ) {
        nextCache.set(item.id, prevEntry);
        return prevEntry.merged;
      }

      const merged: FacilityItem = enrichment ? { ...item, enrichment } : item;
      nextCache.set(item.id, { base: item, enrichment, merged });
      return merged;
    });

    mergedCacheRef.current = nextCache;
    return mergedList;
  }, [baseCatalog.facilities, enrichmentBySpotId]);

  const facilitiesById = useMemo(() => {
    const map = new Map<number, FacilityItem>();
    for (const item of facilities) {
      map.set(item.id, item);
    }
    return map;
  }, [facilities]);

  const refetchSpots = spotsQuery.refetch;
  const refetchUserBadges = badgesQuery.refetch;

  const refetchAll = useCallback(async () => {
    await Promise.all([refetchSpots(), refetchUserBadges()]);
  }, [refetchSpots, refetchUserBadges]);

  const refetchBadges = useCallback(async () => {
    await refetchUserBadges();
  }, [refetchUserBadges]);

  const spotsError =
    spotsQuery.isError && !spotsQuery.data
      ? spotsQuery.error instanceof Error
        ? spotsQuery.error
        : new Error(tStatic('facilities.errorTitle'))
      : null;

  const badgeSyncError = badgesQuery.isError
    ? badgesQuery.error instanceof Error
      ? badgesQuery.error
      : new Error(tStatic('stamps.syncError'))
    : null;

  return {
    facilities,
    facilitiesById,
    categories: baseCatalog.categories,
    hasLoadedSpots: spotsQuery.isSuccess,
    isLoading: spotsQuery.isLoading,
    isFetching: spotsQuery.isFetching || badgesQuery.isFetching,
    spotsError,
    badgeSyncError,
    refetchAll,
    refetchBadges,
    prioritizeEnrichment,
  };
}
