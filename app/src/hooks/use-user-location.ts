import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';

import {
  INITIAL_GEO_WAIT_MS,
  LOCATION_GET_TIMEOUT_MS,
  LOCATION_WATCH_DISTANCE_INTERVAL_M,
  LOCATION_WATCH_TIME_INTERVAL_MS,
} from '@/constants/map';
import type { Coordinates } from '@/types/map';

export type LocationPermissionState = 'unknown' | 'granted' | 'denied';

export interface LocateErrorBanner {
  message: string;
  isPermissionDenied: boolean;
}

export interface UseUserLocationResult {
  userLocation: Coordinates | null;
  permissionState: LocationPermissionState;
  canAskAgain: boolean;
  gpsStatusMessage: string | null;
  locateErrorBanner: LocateErrorBanner | null;
  isLocating: boolean;
  initialGeoResolved: boolean;
  requestCurrentLocation: () => Promise<Coordinates | null>;
  dismissLocateError: () => void;
  openDeviceSettings: () => Promise<void>;
}

const GPS_DENIED_STATUS_MSG =
  '位置情報の利用が許可されていません。端末の設定で位置情報を許可してください。';
const GPS_UNAVAILABLE_STATUS_MSG =
  '現在地を特定できませんでした。電波の届く場所で再度お試しください。';
const GPS_TIMEOUT_STATUS_MSG =
  '現在地の取得がタイムアウトしました。しばらくして再度お試しください。';

/**
 * Returns OS-specific location permission instructions equivalent to Web map.js
 * `getLocationPermissionSteps` (lines 2422-2440).
 */
export function getLocationPermissionInstructions(): string {
  if (Platform.OS === 'ios') {
    return '「設定」アプリ→「プライバシーとセキュリティ」→「位置情報サービス」→「観コレ」で「このAppの使用中」を選択してください。';
  }
  if (Platform.OS === 'android') {
    return '「設定」アプリ→「アプリ」→「観コレ」→「権限」→「位置情報」で「アプリの使用中のみ許可」を選択してください。';
  }
  return '端末またはブラウザの設定で位置情報の利用を許可してください。';
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('LOCATION_TIMEOUT'));
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function toCoordinates(location: Location.LocationObject): Coordinates | null {
  const { latitude, longitude } = location.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  return { lat: latitude, lng: longitude };
}

/**
 * Foreground location permission and continuous position tracking hook matching
 * html/script/map/map.js (lines 2382-2578).
 */
export function useUserLocation(): UseUserLocationResult {
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null);
  const [permissionState, setPermissionState] = useState<LocationPermissionState>('unknown');
  const [canAskAgain, setCanAskAgain] = useState<boolean>(true);
  const [gpsStatusMessage, setGpsStatusMessage] = useState<string | null>(null);
  const [locateErrorBanner, setLocateErrorBanner] = useState<LocateErrorBanner | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [initialGeoResolved, setInitialGeoResolved] = useState<boolean>(false);

  const watchSubscriptionRef = useRef<Location.LocationSubscription | null>(null);
  const initialTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMountedRef = useRef<boolean>(true);

  const clearInitialTimer = useCallback(() => {
    if (initialTimerRef.current !== null) {
      clearTimeout(initialTimerRef.current);
      initialTimerRef.current = null;
    }
  }, []);

  const applyLocationFix = useCallback(
    (coords: Coordinates) => {
      if (!isMountedRef.current) return;
      clearInitialTimer();
      setUserLocation(coords);
      setPermissionState('granted');
      setGpsStatusMessage(null);
      setLocateErrorBanner(null);
      setInitialGeoResolved(true);
    },
    [clearInitialTimer]
  );

  const startWatchingLocation = useCallback(async () => {
    if (watchSubscriptionRef.current) {
      return;
    }
    try {
      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: LOCATION_WATCH_TIME_INTERVAL_MS,
          distanceInterval: LOCATION_WATCH_DISTANCE_INTERVAL_M,
        },
        (location) => {
          const coords = toCoordinates(location);
          if (coords) {
            applyLocationFix(coords);
          }
        }
      );

      if (!isMountedRef.current) {
        sub.remove();
        return;
      }
      watchSubscriptionRef.current = sub;
    } catch {
      if (!isMountedRef.current) return;
      setGpsStatusMessage(GPS_UNAVAILABLE_STATUS_MSG);
      setInitialGeoResolved(true);
    }
  }, [applyLocationFix]);

  useEffect(() => {
    isMountedRef.current = true;

    // Match map.js:2383-2387: wait at most INITIAL_GEO_WAIT_MS (3000ms) for initial GPS fix.
    initialTimerRef.current = setTimeout(() => {
      initialTimerRef.current = null;
      if (isMountedRef.current) {
        setInitialGeoResolved(true);
      }
    }, INITIAL_GEO_WAIT_MS);

    const bootstrap = async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!isMountedRef.current) return;

        setCanAskAgain(perm.canAskAgain);

        if (perm.status !== Location.PermissionStatus.GRANTED) {
          clearInitialTimer();
          setPermissionState('denied');
          setGpsStatusMessage(GPS_DENIED_STATUS_MSG);
          setInitialGeoResolved(true);
          return;
        }

        setPermissionState('granted');

        // Fast non-blocking check so initial camera can center within 3s when a recent fix exists.
        try {
          const lastKnown = await Location.getLastKnownPositionAsync({
            maxAge: 30_000,
          });
          if (lastKnown && isMountedRef.current) {
            const coords = toCoordinates(lastKnown);
            if (coords) {
              applyLocationFix(coords);
            }
          }
        } catch {
          // Ignore and rely on watchPositionAsync below.
        }

        await startWatchingLocation();
      } catch {
        if (!isMountedRef.current) return;
        clearInitialTimer();
        setGpsStatusMessage(GPS_UNAVAILABLE_STATUS_MSG);
        setInitialGeoResolved(true);
      }
    };

    void bootstrap();

    return () => {
      isMountedRef.current = false;
      clearInitialTimer();
      watchSubscriptionRef.current?.remove();
      watchSubscriptionRef.current = null;
    };
  }, [applyLocationFix, clearInitialTimer, startWatchingLocation]);

  const requestCurrentLocation = useCallback(async (): Promise<Coordinates | null> => {
    setIsLocating(true);
    setLocateErrorBanner(null);

    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== Location.PermissionStatus.GRANTED && perm.canAskAgain) {
        perm = await Location.requestForegroundPermissionsAsync();
      }

      if (!isMountedRef.current) return null;
      setCanAskAgain(perm.canAskAgain);

      if (perm.status !== Location.PermissionStatus.GRANTED) {
        setPermissionState('denied');
        setGpsStatusMessage(GPS_DENIED_STATUS_MSG);
        setLocateErrorBanner({
          message: '位置情報の利用が許可されていません。',
          isPermissionDenied: true,
        });
        setInitialGeoResolved(true);
        return null;
      }

      setPermissionState('granted');
      await startWatchingLocation();

      const position = await withTimeout(
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        }),
        LOCATION_GET_TIMEOUT_MS
      );

      const coords = toCoordinates(position);
      if (!coords) {
        throw new Error('INVALID_COORDS');
      }

      applyLocationFix(coords);
      return coords;
    } catch (error) {
      if (!isMountedRef.current) return null;
      const isTimeout = error instanceof Error && error.message === 'LOCATION_TIMEOUT';
      setGpsStatusMessage(isTimeout ? GPS_TIMEOUT_STATUS_MSG : GPS_UNAVAILABLE_STATUS_MSG);
      setLocateErrorBanner({
        message: isTimeout
          ? '現在地の取得がタイムアウトしました。'
          : '現在地を特定できませんでした。',
        isPermissionDenied: false,
      });
      return null;
    } finally {
      if (isMountedRef.current) {
        setIsLocating(false);
      }
    }
  }, [applyLocationFix, startWatchingLocation]);

  const dismissLocateError = useCallback(() => {
    setLocateErrorBanner(null);
  }, []);

  const openDeviceSettings = useCallback(async () => {
    try {
      await Linking.openSettings();
    } catch {
      // Ignore if platform cannot open settings.
    }
  }, []);

  return {
    userLocation,
    permissionState,
    canAskAgain,
    gpsStatusMessage,
    locateErrorBanner,
    isLocating,
    initialGeoResolved,
    requestCurrentLocation,
    dismissLocateError,
    openDeviceSettings,
  };
}
