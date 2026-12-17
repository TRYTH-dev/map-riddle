import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { Map2DView } from '@/components/map/Map2DView';
import { SpotCard } from '@/components/map/SpotCard';
import { Colors } from '@/constants/theme';
import { useMapSpots } from '@/hooks/use-map-spots';
import { useUserLocation } from '@/hooks/use-user-location';
import type { Coordinates, MapSpot } from '@/types/map';

export default function MapScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];

  const {
    spots,
    spotsById,
    itemEffects,
    isLoading,
    hasLoadedSpots,
    error,
    refetchAll,
  } = useMapSpots();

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

  const [selectedSpotId, setSelectedSpotId] = useState<number | null>(null);
  const hasFocusedOnceRef = useRef<boolean>(false);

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
            施設を読み込んでいます…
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
            スポット情報の読み込みに失敗しました。通信環境を確認してください。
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
              再試行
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
