import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isStoreBuild } from '@/lib/build-channel';
import {
  debugAuth,
  debugToggle,
  fetchDebugState,
  type DebugAuthOutcome,
  type DebugStateResponse,
  type DebugToggleResponse,
} from '@/lib/debug-api';

/**
 * Uses the `['profile', ...]` prefix so existing profile-wide invalidations
 * (quiz submit, item use, avatar equip) also keep the debug status display current.
 */
export const DEBUG_QUERY_KEYS = {
  state: ['profile', 'debugState'] as const,
};

/**
 * Fetches the staging debug mode state (`GET /api/debug/state.php`).
 * Disabled in store builds (`Updates.channel === 'production'`) via `isStoreBuild()`
 * and configured with `retry: false` so 404/401 responses fail fast without retries.
 */
export function useDebugState(enabled = true) {
  return useQuery<DebugStateResponse, Error>({
    queryKey: DEBUG_QUERY_KEYS.state,
    queryFn: ({ signal }) => fetchDebugState(signal),
    enabled: enabled && !isStoreBuild(),
    staleTime: 0,
    retry: false,
  });
}

/**
 * Submits the shared staging debug password (`POST /api/debug/auth.php`).
 * Invalidates the debug state query on success so registered status loads immediately.
 */
export function useDebugAuth() {
  const queryClient = useQueryClient();

  return useMutation<DebugAuthOutcome, Error, string>({
    mutationFn: (password: string) => debugAuth(password),
    onSuccess: async (outcome) => {
      if (outcome.ok) {
        await queryClient.invalidateQueries({ queryKey: DEBUG_QUERY_KEYS.state });
      }
    },
  });
}

/**
 * Flips the server-session debug ON/OFF state (`POST /api/debug/toggle.php`)
 * and updates/invalidates the debug state query.
 */
export function useDebugToggle() {
  const queryClient = useQueryClient();

  return useMutation<DebugToggleResponse, Error, boolean>({
    mutationFn: (on: boolean) => debugToggle(on),
    onSuccess: async (result) => {
      queryClient.setQueryData<DebugStateResponse>(DEBUG_QUERY_KEYS.state, (prev) => {
        if (!prev || !prev.registered) {
          return prev;
        }
        return {
          ...prev,
          on: result.on,
        };
      });
      await queryClient.invalidateQueries({ queryKey: DEBUG_QUERY_KEYS.state });
    },
  });
}
