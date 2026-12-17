import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import {
  DEFAULT_CHECKIN_RADIUS_M,
  EXPANDED_CHECKIN_RADIUS_M,
} from '@/constants/map';
import { Colors, Spacing } from '@/constants/theme';
import { MAP_QUERY_KEYS } from '@/hooks/use-map-spots';
import {
  getLocationPermissionInstructions,
  type LocationPermissionState,
} from '@/hooks/use-user-location';
import {
  calculateDistanceMeters,
  formatDistanceM,
  formatRemainingMinutes,
} from '@/lib/geo';
import { queryClient } from '@/lib/query-client';
import { invalidateAfterItemUse, useRangeTicket } from '@/lib/quiz-api';
import type { Coordinates, MapItemEffects, MapSpot } from '@/types/map';

const BADGE_FALLBACK_ASSET = require('@/assets/images/badge-fallback.png');

export interface SpotCardProps {
  spot: MapSpot;
  userLocation: Coordinates | null;
  permissionState: LocationPermissionState;
  canAskAgain: boolean;
  gpsStatusMessage: string | null;
  itemEffects: MapItemEffects;
  onClose: () => void;
  onRetryLocation: () => Promise<Coordinates | null>;
  onOpenSettings: () => Promise<void>;
  onOpenQuiz: (params: {
    spot: MapSpot;
    mode: 'challenge' | 'peek';
    userLocation: Coordinates | null;
  }) => void;
}

/**
 * Spot popup card matching Web map.js `buildSpotPopupElement` (lines 913-1163):
 * - Spot name, area/category, acquired badge state (+ badge thumbnail)
 * - Haversine distance from user & 50m (or active 200m ticket) check-in range state
 * - Permission instructions + retry when location is denied
 * - Quiz CTA wired to the slice-1c placeholder route
 */
export function SpotCard({
  spot,
  userLocation,
  permissionState,
  canAskAgain,
  gpsStatusMessage,
  itemEffects,
  onClose,
  onRetryLocation,
  onOpenSettings,
  onOpenQuiz,
}: SpotCardProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = Colors[isDark ? 'dark' : 'light'];

  // Re-evaluate expiring ticket timers every 15s while the card is open.
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [isUsingRangeTicket, setIsUsingRangeTicket] = useState<boolean>(false);
  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => clearInterval(interval);
  }, []);

  const baseAllowedRadiusM = spot.allowedRadiusM || DEFAULT_CHECKIN_RADIUS_M;
  const rangeTicketQty = Math.max(0, Number(itemEffects.quantities.range_ticket || 0));
  const rawRangeEffect = itemEffects.radiusExpandBySpotId[spot.spotId];
  const rangeRemainingSec =
    rawRangeEffect !== undefined
      ? Math.floor((rawRangeEffect.expiresAtMs - nowMs) / 1000)
      : 0;
  const activeRangeEffect = rangeRemainingSec > 0 ? rawRangeEffect : null;

  const rawPeekEffect = itemEffects.peekBySpotId[spot.spotId];
  const peekRemainingSec =
    rawPeekEffect !== undefined
      ? Math.floor((rawPeekEffect.expiresAtMs - nowMs) / 1000)
      : 0;
  const activePeekEffect = peekRemainingSec > 0 ? rawPeekEffect : null;

  const effectiveAllowedRadiusM = activeRangeEffect
    ? activeRangeEffect.radiusM
    : baseAllowedRadiusM;

  const distanceM = userLocation
    ? calculateDistanceMeters(
        userLocation.lat,
        userLocation.lng,
        spot.latitude,
        spot.longitude
      )
    : spot.presetDistanceM;

  const isWithinRange = distanceM !== null && distanceM <= effectiveAllowedRadiusM;
  const canChallenge = isWithinRange;
  const canPeek = !canChallenge && Boolean(activePeekEffect);

  let statusText: string;
  let statusColor: string;
  let statusBold = false;

  if (distanceM === null) {
    statusColor = colors.textSecondary;
    if (activeRangeEffect) {
      const mins = formatRemainingMinutes(rangeRemainingSec);
      statusText = gpsStatusMessage
        ? `チケット効果中（${effectiveAllowedRadiusM}m圏内・残り約${mins}分）／現在地を取得できませんでした。${gpsStatusMessage}`
        : `チケット効果中（${effectiveAllowedRadiusM}m圏内・残り約${mins}分）／現在地を取得中…`;
    } else {
      statusText = gpsStatusMessage
        ? `現在地を取得できませんでした。${gpsStatusMessage}`
        : '現在地を取得中…（圏内で挑戦可能）';
    }
  } else if (isWithinRange) {
    statusColor = isDark ? '#4ADE80' : '#15803D';
    statusBold = true;
    if (activeRangeEffect) {
      const mins = formatRemainingMinutes(rangeRemainingSec);
      statusText = `チケット効果中（${effectiveAllowedRadiusM}m圏内・残り約${mins}分）／圏内OK！（現在地から ${formatDistanceM(distanceM)}）`;
    } else {
      statusText = `圏内OK！（現在地から ${formatDistanceM(distanceM)}）`;
    }
  } else {
    statusColor = isDark ? '#F87171' : '#B91C1C';
    const remainingM = Math.max(0, distanceM - effectiveAllowedRadiusM);
    if (activeRangeEffect) {
      const mins = formatRemainingMinutes(rangeRemainingSec);
      statusText = `チケット効果中：あと ${formatDistanceM(remainingM)} 近づこう（${effectiveAllowedRadiusM}m圏内・残り約${mins}分）`;
    } else {
      statusText = `あと ${formatDistanceM(remainingM)} 近づこう（現在 ${formatDistanceM(distanceM)}）`;
    }
  }

  const canShowRangeTicketButton =
    !activeRangeEffect &&
    itemEffects.loggedIn &&
    distanceM !== null &&
    distanceM > baseAllowedRadiusM &&
    rangeTicketQty >= 1;

  const handleUseRangeTicket = () => {
    if (isUsingRangeTicket) return;
    Alert.alert(
      '範囲拡大チケット',
      '範囲拡大チケットを1枚使います。30分間、このスポットの判定範囲が200mに広がります。使用した時点で消費され、アプリを閉じても時間は進みます。よろしいですか？',
      [
        { text: 'キャンセル', style: 'cancel' },
        {
          text: '使う',
          onPress: () => {
            void (async () => {
              setIsUsingRangeTicket(true);
              try {
                const outcome = await useRangeTicket(spot.spotId);
                const data = outcome.data;
                if (!outcome.ok || !data || data.status !== 'success') {
                  Alert.alert(
                    'エラー',
                    data?.message || '範囲拡大チケットの使用に失敗しました'
                  );
                  return;
                }

                if (data.consumed === false) {
                  Alert.alert(
                    'お知らせ',
                    data.message || '管理者アカウントではチケットは消費されません'
                  );
                  return;
                }

                const remSec = Math.max(1, Number(data.effect?.remaining_sec || 1800));
                const effRadiusM =
                  Number(data.effect?.radius_m) || EXPANDED_CHECKIN_RADIUS_M;
                const nextRemaining =
                  typeof data.remaining === 'number' && Number.isFinite(data.remaining)
                    ? Math.max(0, data.remaining)
                    : Math.max(0, rangeTicketQty - 1);

                const now = Date.now();
                queryClient.setQueryData<MapItemEffects>(
                  MAP_QUERY_KEYS.itemEffects,
                  (prev) => {
                    const base: MapItemEffects = prev ?? {
                      loggedIn: true,
                      quantities: {},
                      radiusExpandBySpotId: {},
                      peekBySpotId: {},
                    };
                    return {
                      ...base,
                      loggedIn: true,
                      quantities: {
                        ...base.quantities,
                        range_ticket: nextRemaining,
                      },
                      radiusExpandBySpotId: {
                        ...base.radiusExpandBySpotId,
                        [spot.spotId]: {
                          radiusM: effRadiusM,
                          expiresAt: data.effect?.expires_at || '',
                          expiresAtMs: now + remSec * 1000,
                        },
                      },
                    };
                  }
                );
                setNowMs(now);
                void invalidateAfterItemUse();
              } catch {
                Alert.alert('エラー', '範囲拡大チケットの使用に失敗しました');
              } finally {
                setIsUsingRangeTicket(false);
              }
            })();
          },
        },
      ]
    );
  };

  const handleQuizPress = () => {
    if (canPeek) {
      onOpenQuiz({ spot, mode: 'peek', userLocation });
      return;
    }

    // Re-verify latest distance matching Web map.js `navigateToQuiz` (lines 953-966).
    if (!userLocation) {
      Alert.alert(
        '現在地を取得できていません',
        '位置情報を許可してください。'
      );
      return;
    }

    const latestDistance = calculateDistanceMeters(
      userLocation.lat,
      userLocation.lng,
      spot.latitude,
      spot.longitude
    );
    if (latestDistance > effectiveAllowedRadiusM) {
      Alert.alert(
        '範囲外です',
        `ピンから離れています（現在 ${formatDistanceM(latestDistance)} / 許可 ${effectiveAllowedRadiusM}m 以内）。`
      );
      return;
    }

    onOpenQuiz({ spot, mode: 'challenge', userLocation });
  };

  const areaLabel = [spot.prefecture, spot.city].filter(Boolean).join(' ');

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      style={[
        styles.card,
        {
          backgroundColor: colors.background,
          borderColor: colors.border,
        },
      ]}
    >
      {/* Header row: badge preview + title + acquired status + close */}
      <View style={styles.headerRow}>
        {spot.isAcquired ? (
          <View style={styles.badgeThumbWrapper}>
            <Image
              source={{ uri: spot.badgeImageUrl }}
              placeholder={BADGE_FALLBACK_ASSET}
              placeholderContentFit="contain"
              contentFit="contain"
              style={styles.badgeThumb}
              accessibilityLabel={`${spot.name} の獲得バッジ`}
            />
          </View>
        ) : (
          <View
            style={[
              styles.unacquiredPinIcon,
              { backgroundColor: isDark ? '#1E3A8A' : '#EFF6FF' },
            ]}
          >
            <SymbolView
              name={{ ios: 'mappin.circle.fill', android: 'location_on', web: 'location_on' }}
              tintColor="#2563EB"
              size={22}
            />
          </View>
        )}

        <View style={styles.titleBlock}>
          <View style={styles.badgeRow}>
            <View
              style={[
                styles.acquiredPill,
                spot.isAcquired
                  ? { backgroundColor: isDark ? '#064E3B' : '#DCFCE7' }
                  : { backgroundColor: colors.backgroundElement },
              ]}
            >
              <Text
                style={[
                  styles.acquiredPillText,
                  {
                    color: spot.isAcquired
                      ? isDark
                        ? '#6EE7B7'
                        : '#15803D'
                      : colors.textSecondary,
                  },
                ]}
              >
                {spot.isAcquired
                  ? spot.earnedDate && spot.earnedDate !== '獲得済み'
                    ? `獲得済み・${spot.earnedDate}`
                    : '獲得済み'
                  : '未獲得'}
              </Text>
            </View>
            {spot.category ? (
              <Text style={[styles.categoryText, { color: colors.textSecondary }]} numberOfLines={1}>
                {spot.category}
              </Text>
            ) : null}
          </View>

          <Text style={[styles.spotName, { color: colors.text }]} numberOfLines={2}>
            {spot.name}
          </Text>

          {areaLabel ? (
            <Text style={[styles.areaText, { color: colors.textSecondary }]} numberOfLines={1}>
              {areaLabel}
            </Text>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="スポットカードを閉じる"
          onPress={onClose}
          hitSlop={10}
          style={({ pressed }) => [
            styles.closeButton,
            { backgroundColor: colors.backgroundElement },
            pressed && styles.pressed,
          ]}
        >
          <SymbolView
            name={{ ios: 'xmark', android: 'close', web: 'close' }}
            tintColor={colors.textSecondary}
            size={14}
          />
        </Pressable>
      </View>

      {/* Distance & challenge range status */}
      <View
        style={[
          styles.statusBox,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: colors.border,
          },
        ]}
      >
        <Text
          style={[
            styles.statusText,
            { color: statusColor, fontWeight: statusBold ? '700' : '500' },
          ]}
        >
          {statusText}
        </Text>
        <Text style={[styles.radiusNote, { color: colors.textSecondary }]}>
          チェックイン半径: {effectiveAllowedRadiusM}m
        </Text>
      </View>

      {/* Permission guide when location is denied (matches map.js:1035-1038) */}
      {distanceM === null && permissionState === 'denied' ? (
        <View
          style={[
            styles.guideBox,
            {
              backgroundColor: colors.backgroundElement,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.guideText, { color: colors.text }]}>
            位置情報の許可手順：{getLocationPermissionInstructions()}
          </Text>
          <View style={styles.guideActions}>
            {!canAskAgain ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void onOpenSettings()}
                style={({ pressed }) => [
                  styles.guideSecondaryBtn,
                  { borderColor: colors.border, backgroundColor: colors.background },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.guideSecondaryBtnText, { color: colors.text }]}>
                  設定を開く
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => void onRetryLocation()}
              style={({ pressed }) => [
                styles.guideRetryBtn,
                { backgroundColor: colors.background },
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.guideRetryBtnText}>現在地を再取得</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {/* Range expansion ticket area matching map.js:1040-1134 */}
      {activeRangeEffect ? (
        <View
          style={[
            styles.ticketStatusBox,
            {
              backgroundColor: isDark ? '#172554' : '#EFF6FF',
              borderColor: isDark ? '#1D4ED8' : '#BFDBFE',
            },
          ]}
        >
          <Text
            style={[
              styles.ticketStatusText,
              { color: isDark ? '#93C5FD' : '#1D4ED8' },
            ]}
          >
            範囲拡大チケット効果中（残り約{formatRemainingMinutes(rangeRemainingSec)}分）
          </Text>
        </View>
      ) : canShowRangeTicketButton ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{
            disabled: isUsingRangeTicket,
            busy: isUsingRangeTicket,
          }}
          disabled={isUsingRangeTicket}
          onPress={handleUseRangeTicket}
          style={({ pressed }) => [
            styles.ticketUseButton,
            {
              backgroundColor: isDark ? '#1E293B' : '#FFFBEB',
              borderColor: isDark ? '#D97706' : '#F59E0B',
            },
            isUsingRangeTicket && styles.disabledTicketBtn,
            pressed && !isUsingRangeTicket && styles.pressed,
          ]}
        >
          {isUsingRangeTicket ? (
            <ActivityIndicator size="small" color={isDark ? '#FBBF24' : '#B45309'} />
          ) : (
            <Text
              style={[
                styles.ticketUseButtonText,
                { color: isDark ? '#FDE68A' : '#92400E' },
              ]}
            >
              範囲拡大チケットを使う（残り{rangeTicketQty}枚）
            </Text>
          )}
        </Pressable>
      ) : null}

      {/* Quiz CTA matching map.js:1136-1158 */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canChallenge && !canPeek }}
        disabled={!canChallenge && !canPeek}
        onPress={handleQuizPress}
        style={({ pressed }) => [
          styles.quizButton,
          canChallenge
            ? styles.quizButtonChallenge
            : canPeek
              ? styles.quizButtonPeek
              : { backgroundColor: isDark ? '#334155' : '#CBD5E1' },
          pressed && (canChallenge || canPeek) && styles.pressed,
        ]}
      >
        <Text
          style={[
            styles.quizButtonText,
            {
              color:
                canChallenge || canPeek
                  ? '#FFFFFF'
                  : isDark
                    ? '#94A3B8'
                    : '#64748B',
            },
          ]}
        >
          {canChallenge
            ? 'クイズへ進む'
            : canPeek
              ? 'おためしで見る'
              : `半径${effectiveAllowedRadiusM}m以内で挑戦可能`}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: Spacing.three,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 14,
    elevation: 8,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  badgeThumbWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#10B981',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  badgeThumb: {
    width: '100%',
    height: '100%',
  },
  unacquiredPinIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
    gap: 3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  acquiredPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999,
  },
  acquiredPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  categoryText: {
    fontSize: 11,
    fontWeight: '500',
  },
  spotName: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 21,
  },
  areaText: {
    fontSize: 12,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  statusText: {
    fontSize: 13,
    lineHeight: 18,
  },
  radiusNote: {
    fontSize: 11,
  },
  guideBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 8,
  },
  guideText: {
    fontSize: 12,
    lineHeight: 17,
  },
  guideActions: {
    flexDirection: 'row',
    gap: 8,
  },
  guideSecondaryBtn: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideSecondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  guideRetryBtn: {
    flex: 1,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideRetryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  ticketStatusBox: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  ticketStatusText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  ticketUseButton: {
    minHeight: 38,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ticketUseButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  disabledTicketBtn: {
    opacity: 0.6,
  },
  quizButton: {
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  quizButtonChallenge: {
    backgroundColor: '#2563EB',
  },
  quizButtonPeek: {
    backgroundColor: '#0284C7',
  },
  quizButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
});
