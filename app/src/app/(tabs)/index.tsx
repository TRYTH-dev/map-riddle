import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';

import { LocateErrorBanner } from '@/components/map/LocateErrorBanner';
import { Map2DView, type MapCameraFocusTarget } from '@/components/map/Map2DView';
import { SpotCard } from '@/components/map/SpotCard';
import { WelcomeGuideBanner } from '@/components/map/WelcomeGuideBanner';
import { SPOT_FOCUS_ZOOM } from '@/constants/map';
import { Colors } from '@/constants/theme';
import { useMapSpots } from '@/hooks/use-map-spots';
import { useUserLocation } from '@/hooks/use-user-location';
import { useWelcomeGuide } from '@/hooks/use-welcome-guide';
import { useI18n } from '@/i18n';
import { findMatchingSpotForMapJump } from '@/lib/facilities-api';
import type { MapJumpTarget } from '@/types/facilities';
import type { Coordinates, MapSpot } from '@/types/map';

export default function MapScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];
  const { t } = useI18n();

  const {
    spots,
    spotsById,
    userBadges,
    hasLoadedBadges,
    itemEffects,
    isLoading,
    hasLoadedSpots,
    error,
    refetchAll,
  } = useMapSpots();

  const { visible: showWelcomeGuide, dismiss: dismissWelcomeGuide } = useWelcomeGuide({
    userBadges,
    hasLoadedBadges,
  });

  const {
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
  } = useUserLocation();

  const jumpParams = useLocalSearchParams<{
    spotId?: string;
    lat?: string;
    lng?: string;
    name?: string;
    focus?: string;
    jumpTs?: string;
  }>();

  const [selectedSpotId, setSelectedSpotId] = useState<number | null>(null);
  const [focusTarget, setFocusTarget] = useState<MapCameraFocusTarget | null>(null);
  const hasFocusedOnceRef = useRef<boolean>(false);
  const lastHandledJumpKeyRef = useRef<string | null>(null);

  // Parse facility-to-map jump params matching Web `readKankouJumpParams` (map.js:1168-1194).
  const pendingJump = useMemo<MapJumpTarget | null>(() => {
    const spotIdRaw = typeof jumpParams.spotId === 'string' ? jumpParams.spotId.trim() : '';
    const latRaw = typeof jumpParams.lat === 'string' ? jumpParams.lat.trim() : '';
    const lngRaw = typeof jumpParams.lng === 'string' ? jumpParams.lng.trim() : '';
    const nameRaw = typeof jumpParams.name === 'string' ? jumpParams.name.trim() : '';
    const focusRaw = typeof jumpParams.focus === 'string' ? jumpParams.focus.trim() : '';
    const jumpTsRaw = typeof jumpParams.jumpTs === 'string' ? jumpParams.jumpTs.trim() : '';

    const hasTarget = Boolean(spotIdRaw || (latRaw && lngRaw) || nameRaw);
    if (!hasTarget) return null;

    const spotId = spotIdRaw ? Number(spotIdRaw) : NaN;
    const lat = latRaw ? Number(latRaw) : NaN;
    const lng = lngRaw ? Number(lngRaw) : NaN;

    return {
      spotId: Number.isFinite(spotId) ? spotId : null,
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      name: nameRaw,
      focus: focusRaw === '1' || focusRaw === 'true' || hasTarget,
      jumpKey: `${jumpTsRaw}|${spotIdRaw}|${latRaw}|${lngRaw}|${nameRaw}`,
    };
  }, [
    jumpParams.focus,
    jumpParams.jumpTs,
    jumpParams.lat,
    jumpParams.lng,
    jumpParams.name,
    jumpParams.spotId,
  ]);

  // Apply facility-to-map focus once spots are available (matching map.js:1246-1285).
  useEffect(() => {
    if (!pendingJump || !pendingJump.focus) return;
    if (lastHandledJumpKeyRef.current === pendingJump.jumpKey) return;
    if (!hasLoadedSpots) return;

    const matched = findMatchingSpotForMapJump(spots, spotsById, pendingJump);
    if (matched) {
      lastHandledJumpKeyRef.current = pendingJump.jumpKey;
      setSelectedSpotId(matched.spotId);
      setFocusTarget({
        lat: matched.latitude,
        lng: matched.longitude,
        zoom: SPOT_FOCUS_ZOOM,
        key: pendingJump.jumpKey,
      });
      return;
    }

    if (pendingJump.lat !== null && pendingJump.lng !== null) {
      lastHandledJumpKeyRef.current = pendingJump.jumpKey;
      setFocusTarget({
        lat: pendingJump.lat,
        lng: pendingJump.lng,
        zoom: SPOT_FOCUS_ZOOM,
        key: pendingJump.jumpKey,
      });
    }
  }, [hasLoadedSpots, pendingJump, spots, spotsById]);

  const selectedSpot =
    selectedSpotId !== null ? (spotsById.get(selectedSpotId) ?? null) : null;

  // Refresh spots/badges/item effects when returning to the Map tab or foregrounding the app
  // (matches Web map.js `pageshow` / `visibilitychange` listeners, lines 3160-3182).
  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      void refetchAll();
    }, [refetchAll])
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refetchAll();
      }
    });
    return () => subscription.remove();
  }, [refetchAll]);

  const handleSelectSpot = useCallback((spot: MapSpot | null) => {
    setSelectedSpotId(spot ? spot.spotId : null);
  }, []);

  const handleOpenQuiz = useCallback(
    ({
      spot,
      mode,
      userLocation: activePos,
    }: {
      spot: MapSpot;
      mode: 'challenge' | 'peek';
      userLocation: Coordinates | null;
    }) => {
      const params: Record<string, string> = {
        spot_id: String(spot.spotId),
        name: spot.name,
        mode,
      };
      if (activePos) {
        params.lat = String(activePos.lat);
        params.lng = String(activePos.lng);
      }
      router.push({ pathname: '/quiz', params });
    },
    []
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Map2DView
        spots={spots}
        spotsById={spotsById}
        hasLoadedSpots={hasLoadedSpots}
        selectedSpot={selectedSpot}
        focusTarget={focusTarget}
        userLocation={userLocation}
        initialGeoResolved={initialGeoResolved}
        isLocating={isLocating}
        onSelectSpot={handleSelectSpot}
        onRequestLocate={requestCurrentLocation}
      />

      {/* Initial spots loading indicator */}
      {isLoading ? (
        <View
          style={[
            styles.loadingPill,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
            },
          ]}
        >
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.text }]}>
            {t('map.loadingSpots')}
          </Text>
        </View>
      ) : null}

      {/* Spots fetch error banner with retry */}
      {error && spots.length === 0 ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.errorBackground,
              borderColor: colors.errorBorder,
            },
          ]}
        >
          <Text style={[styles.errorText, { color: colors.error }]}>
            {t('map.spotsFetchError')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void refetchAll()}
            style={({ pressed }) => [
              styles.retryButton,
              { borderColor: colors.error },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.retryButtonText, { color: colors.error }]}>
              {t('common.retry')}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Persistent location error banner (matches #locate-error) */}
      {locateErrorBanner ? (
        <LocateErrorBanner
          banner={locateErrorBanner}
          canAskAgain={canAskAgain}
          onDismiss={dismissLocateError}
          onRetry={requestCurrentLocation}
          onOpenSettings={openDeviceSettings}
        />
      ) : null}

      {/* First-login welcome guidance banner (conservative new-user inference; hidden while SpotCard is open) */}
      {showWelcomeGuide && !selectedSpot ? (
        <WelcomeGuideBanner onDismiss={dismissWelcomeGuide} />
      ) : null}

      {/* Selected spot popup card */}
      {selectedSpot ? (
        <SpotCard
          spot={selectedSpot}
          userLocation={userLocation}
          permissionState={permissionState}
          canAskAgain={canAskAgain}
          gpsStatusMessage={gpsStatusMessage}
          itemEffects={itemEffects}
          onClose={() => setSelectedSpotId(null)}
          onRetryLocation={requestCurrentLocation}
          onOpenSettings={openDeviceSettings}
          onOpenQuiz={handleOpenQuiz}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    position: 'relative',
  },
  loadingPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9999,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 6,
    elevation: 4,
  },
  loadingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  errorBanner: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 100,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  errorText: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
  retryButton: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  retryButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
});
