import { tStatic } from '@/i18n';
import { ApiError, apiFetch, apiFetchRaw } from '@/lib/api';

export const DEBUG_STATE_API_PATH = '/api/debug/state.php';
export const DEBUG_AUTH_API_PATH = '/api/debug/auth.php';
export const DEBUG_TOGGLE_API_PATH = '/api/debug/toggle.php';

export interface DebugUserInfo {
  id: number;
  email: string;
  nickname: string | null;
}

export interface DebugProgressInfo {
  xp_total: number;
  level: number;
  coin_balance: number;
}

export interface DebugBadgesInfo {
  count: number;
  spot_ids: number[];
}

export interface DebugItemInfo {
  code: string;
  name: string;
  quantity: number;
}

export interface DebugPartsInfo {
  owned: number;
  total: number;
}

export interface DebugMockLocation {
  lat: number;
  lng: number;
}

export interface DebugStateUnregisteredResponse {
  status: 'ok';
  registered: false;
  on: false;
}

export interface DebugStateRegisteredResponse {
  status: 'ok';
  registered: true;
  on: boolean;
  user: DebugUserInfo;
  progress: DebugProgressInfo;
  badges: DebugBadgesInfo;
  items: DebugItemInfo[];
  parts: DebugPartsInfo;
  mock_location: DebugMockLocation | null;
  server_time: string;
  environment: string;
}

export type DebugStateResponse =
  | DebugStateUnregisteredResponse
  | DebugStateRegisteredResponse;

export type DebugAuthApiResponse =
  | {
      status: 'ok';
      registered: true;
      on: boolean;
    }
  | {
      status: 'error';
      message?: string;
    };

export type DebugAuthOutcome =
  | {
      ok: true;
      registered: true;
      on: boolean;
    }
  | {
      ok: false;
      status: number;
      message: string;
    };

export interface DebugToggleResponse {
  status: 'ok';
  on: boolean;
}

/**
 * Fetches the current user's staging debug mode state via `GET /api/debug/state.php`.
 * Non-staging hosts return 404 and unauthenticated sessions return 401 (`ApiError` propagates).
 */
export async function fetchDebugState(signal?: AbortSignal): Promise<DebugStateResponse> {
  const response = await apiFetch<DebugStateResponse>(DEBUG_STATE_API_PATH, {
    method: 'GET',
    signal,
  });

  if (!response || response.status !== 'ok' || typeof response.registered !== 'boolean') {
    throw new Error('Invalid debug state response.');
  }

  return response;
}

/**
 * Authenticates the current user into staging debug mode via `POST /api/debug/auth.php`.
 * Uses `apiFetchRaw` so 403 / 429 / 503 responses return their server `message` cleanly.
 * Never logs, stores, or includes the password in returned values or errors.
 */
export async function debugAuth(password: string): Promise<DebugAuthOutcome> {
  try {
    const res = await apiFetchRaw<DebugAuthApiResponse>(DEBUG_AUTH_API_PATH, {
      method: 'POST',
      json: { password },
    });

    if (res.ok && res.data && res.data.status === 'ok' && res.data.registered === true) {
      return {
        ok: true,
        registered: true,
        on: Boolean(res.data.on),
      };
    }

    const serverMsg =
      res.data &&
      'message' in res.data &&
      typeof res.data.message === 'string' &&
      res.data.message.trim().length > 0
        ? res.data.message.trim()
        : tStatic('mypage.debugAuthFailed');

    return {
      ok: false,
      status: res.status,
      message: serverMsg,
    };
  } catch (error) {
    const fallbackMessage =
      error instanceof ApiError && error.serverMessage
        ? error.serverMessage
        : tStatic('mypage.debugAuthFailed');

    return {
      ok: false,
      status: error instanceof ApiError ? (error.status ?? 0) : 0,
      message: fallbackMessage,
    };
  }
}

/**
 * Toggles the server-held debug mode ON/OFF flag via `POST /api/debug/toggle.php`.
 */
export async function debugToggle(on: boolean): Promise<DebugToggleResponse> {
  const response = await apiFetch<DebugToggleResponse>(DEBUG_TOGGLE_API_PATH, {
    method: 'POST',
    json: { on },
  });

  if (!response || response.status !== 'ok') {
    throw new Error(tStatic('mypage.debugToggleFailed'));
  }

  return {
    status: 'ok',
    on: Boolean(response.on),
  };
}
