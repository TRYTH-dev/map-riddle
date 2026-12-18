import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useColorScheme,
  View,
  type ListRenderItemInfo,
} from 'react-native';

import { MaxContentWidth } from '@/constants/theme';
import { useRanking } from '@/hooks/use-ranking';
import { useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';
import type { RankingRow } from '@/types/ranking';

/**
 * Minimal Ranking screen (follow-up #341):
 * - Fetches `GET /api/ranking.php?period=total&metric=level&limit=50` via `useRanking`.
 * - Renders a simple list of (rank, nickname, `Lv {value}`), highlighting the row where `isMe` is true.
 * - Includes loading, error (with retry), empty, and pull-to-refresh states matching existing RN screens.
 * - Period/metric tabs, steps/stamps metrics, and nickname registration modal are intentionally omitted
 *   and deferred to the Web PR #346 follow-up port.
 */
export default function RankingScreen() {
  const isDark = useColorScheme() === 'dark';
  const { t } = useI18n();

  const rankingQuery = useRanking('total', 'level');
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);

  const refetchRanking = rankingQuery.refetch;

  const handlePullRefresh = useCallback(async () => {
    setIsManualRefreshing(true);
    try {
      await refetchRanking();
    } finally {
      setIsManualRefreshing(false);
    }
  }, [refetchRanking]);

  const palette = useMemo(
    () => ({
      pageBg: isDark ? '#0F172A' : '#F8F9FF',
      cardBg: isDark ? '#1E293B' : '#FFFFFF',
      cardBorder: isDark ? '#334155' : '#E2E8F0',
      divider: isDark ? '#334155' : '#F1F5F9',
      meRowBg: isDark ? '#064E3B' : '#ECFDF5',
      textMain: isDark ? '#F1F5F9' : '#0B1C30',
      textSub: isDark ? '#94A3B8' : '#45464E',
      rankText: isDark ? '#CBD5E1' : '#334155',
      valueText: isDark ? '#34D399' : '#0F766E',
      spinnerColor: isDark ? '#22C55E' : '#15803D',
      retryBtnBg: isDark ? '#3B82F6' : '#0051D5',
      errorText: isDark ? '#F87171' : '#DC2626',
    }),
    [isDark]
  );

  const rows = rankingQuery.data?.ranking ?? [];
  const isInitialLoading = rankingQuery.isLoading && !rankingQuery.data;
  const isErrorWithoutData = rankingQuery.isError && !rankingQuery.data;
  const isUnauthorized =
    rankingQuery.error instanceof ApiError && rankingQuery.error.status === 401;

  const formatRankLabel = useCallback(
    (rank: number): string => {
      if (rank === 1) return '🥇';
      if (rank === 2) return '🥈';
      if (rank === 3) return '🥉';
      return t('ranking.rankNumber', { rank });
    },
    [t]
  );

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<RankingRow>) => {
      const isFirst = index === 0;
      const isLast = index === rows.length - 1;
      const rankLabel = formatRankLabel(item.rank);
      const displayNickname = item.isMe
        ? `${item.nickname}${t('ranking.meSuffix')}`
        : item.nickname;
      const valueLabel = t('ranking.levelValue', { value: item.value });

      return (
        <View
          accessibilityLabel={`${rankLabel} ${displayNickname} ${valueLabel}`}
          style={[
            styles.row,
            {
              backgroundColor: item.isMe ? palette.meRowBg : palette.cardBg,
              borderColor: palette.cardBorder,
            },
            isFirst && styles.rowFirst,
            isLast && styles.rowLast,
            !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.divider },
          ]}
        >
          <Text
            style={[
              styles.rankCell,
              { color: palette.rankText },
              item.rank <= 3 && styles.medalRankCell,
            ]}
          >
            {rankLabel}
          </Text>

          <Text
            numberOfLines={1}
            style={[
              styles.nicknameCell,
              { color: palette.textMain },
              item.isMe && styles.meNicknameText,
            ]}
          >
            {displayNickname}
          </Text>

          <Text style={[styles.valueCell, { color: palette.valueText }]}>
            {valueLabel}
          </Text>
        </View>
      );
    },
    [formatRankLabel, palette, rows.length, t]
  );

  const keyExtractor = useCallback((item: RankingRow) => String(item.userId), []);

  const renderEmptyState = useCallback(() => {
    if (isInitialLoading) {
      return (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={t('common.loadingA11y')}
          style={[
            styles.stateCard,
            {
              backgroundColor: palette.cardBg,
              borderColor: palette.cardBorder,
            },
          ]}
        >
          <ActivityIndicator size="large" color={palette.spinnerColor} />
          <Text style={[styles.stateText, { color: palette.textSub }]}>
            {t('common.loading')}
          </Text>
        </View>
      );
    }

    if (isErrorWithoutData) {
      return (
        <View
          style={[
            styles.stateCard,
            {
              backgroundColor: palette.cardBg,
              borderColor: palette.cardBorder,
            },
          ]}
        >
          <Text style={[styles.errorText, { color: palette.errorText }]}>
            {isUnauthorized ? t('common.loginRequired') : t('ranking.loadError')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
            onPress={() => void refetchRanking()}
            style={({ pressed }) => [
              styles.retryButton,
              { backgroundColor: palette.retryBtnBg },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.retryButtonText}>{t('common.retry')}</Text>
          </Pressable>
        </View>
      );
    }

    return (
      <View
        style={[
          styles.stateCard,
          {
            backgroundColor: palette.cardBg,
            borderColor: palette.cardBorder,
          },
        ]}
      >
        <Text style={[styles.stateText, { color: palette.textSub }]}>
          {t('ranking.empty')}
        </Text>
      </View>
    );
  }, [
    isErrorWithoutData,
    isInitialLoading,
    isUnauthorized,
    palette,
    refetchRanking,
    t,
  ]);

  return (
    <FlatList
      data={isInitialLoading || isErrorWithoutData ? [] : rows}
      renderItem={renderItem}
      keyExtractor={keyExtractor}
      ListEmptyComponent={renderEmptyState}
      style={[styles.list, { backgroundColor: palette.pageBg }]}
      contentContainerStyle={styles.listContent}
      refreshControl={
        <RefreshControl
          refreshing={isManualRefreshing}
          onRefresh={() => void handlePullRefresh()}
          tintColor={palette.spinnerColor}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 36,
  },
  row: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  rowFirst: {
    borderTopWidth: 1,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  rowLast: {
    borderBottomWidth: 1,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  rankCell: {
    width: 48,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '800',
    flexShrink: 0,
  },
  medalRankCell: {
    fontSize: 18,
  },
  nicknameCell: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '500',
  },
  meNicknameText: {
    fontWeight: '700',
  },
  valueCell: {
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 0,
  },
  stateCard: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  stateText: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 4,
    height: 38,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
});
