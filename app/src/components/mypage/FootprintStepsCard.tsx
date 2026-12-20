import { memo, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';

import type { StepsStatus } from '@/hooks/use-steps';
import { useI18n } from '@/i18n';

export interface FootprintStepsCardProps {
  status: StepsStatus;
  todaySteps: number;
  weekSteps: number;
  isRequestingPermission: boolean;
  onRequestPermission: () => void;
}

/**
 * My Page "Footprint & Steps" block (Phase 1 §2 slice 1).
 *
 * Placed directly under the progress block and above the cumulative achievements card.
 * This slice renders today's steps and this week's total (Monday 00:00 local -> now),
 * or a muted permission prompt / unavailable note when step data cannot be shown.
 * Later slices will extend this component with distance, a recording toggle, and a map link.
 */
export const FootprintStepsCard = memo(function FootprintStepsCard({
  status,
  todaySteps,
  weekSteps,
  isRequestingPermission,
  onRequestPermission,
}: FootprintStepsCardProps) {
  const isDark = useColorScheme() === 'dark';
  const { t, localeTag } = useI18n();

  const palette = useMemo(
    () => ({
      cardBg: isDark ? '#1E293B' : '#FFFFFF',
      cardBorder: isDark ? '#334155' : '#F1F5F9',
      borderLight: isDark ? '#334155' : 'rgba(226, 232, 240, 0.9)',
      tileBg: isDark ? '#0F172A' : '#F8FAFC',
      tileBorder: isDark ? '#334155' : '#E2E8F0',
      textMain: isDark ? '#F1F5F9' : '#0B1C30',
      textSub: isDark ? '#94A3B8' : '#45464E',
      secondary: isDark ? '#3B82F6' : '#0051D5',
    }),
    [isDark]
  );

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.cardBg,
          borderColor: palette.cardBorder,
        },
      ]}
    >
      <View style={[styles.header, { borderBottomColor: palette.borderLight }]}>
        <Text style={[styles.title, { color: palette.textMain }]}>
          {t('mypage.stepsTitle')}
        </Text>
      </View>

      {status === 'loading' ? (
        <View
          accessibilityRole="progressbar"
          accessibilityLabel={t('common.loadingA11y')}
          style={styles.centeredBox}
        >
          <ActivityIndicator size="small" color={palette.secondary} />
          <Text style={[styles.mutedText, { color: palette.textSub }]}>
            {t('common.loading')}
          </Text>
        </View>
      ) : status === 'unavailable' ? (
        <View
          style={[
            styles.mutedBox,
            {
              backgroundColor: palette.tileBg,
              borderColor: palette.tileBorder,
            },
          ]}
        >
          <Text style={[styles.mutedText, { color: palette.textSub }]}>
            {t('mypage.stepsUnavailable')}
          </Text>
        </View>
      ) : status === 'needs_permission' ? (
        <View
          style={[
            styles.mutedBox,
            {
              backgroundColor: palette.tileBg,
              borderColor: palette.tileBorder,
            },
          ]}
        >
          <Text style={[styles.mutedText, { color: palette.textSub }]}>
            {t('mypage.stepsPermissionPrompt')}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mypage.stepsPermissionBtn')}
            accessibilityState={{
              disabled: isRequestingPermission,
              busy: isRequestingPermission,
            }}
            disabled={isRequestingPermission}
            onPress={onRequestPermission}
            style={({ pressed }) => [
              styles.permissionBtn,
              { backgroundColor: palette.secondary },
              isRequestingPermission && styles.disabled,
              pressed && !isRequestingPermission && styles.pressed,
            ]}
          >
            {isRequestingPermission ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.permissionBtnText}>
                {t('mypage.stepsPermissionBtn')}
              </Text>
            )}
          </Pressable>
        </View>
      ) : (
        <View style={styles.statsRow}>
          <View
            accessible
            accessibilityLabel={`${t('mypage.stepsTodayLabel')} ${t('mypage.stepsValue', {
              count: todaySteps.toLocaleString(localeTag),
            })}`}
            style={[
              styles.statTile,
              {
                backgroundColor: palette.tileBg,
                borderColor: palette.tileBorder,
              },
            ]}
          >
            <Text style={[styles.statLabel, { color: palette.textSub }]}>
              {t('mypage.stepsTodayLabel')}
            </Text>
            <Text
              style={[styles.statValue, { color: palette.textMain }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {t('mypage.stepsValue', {
                count: todaySteps.toLocaleString(localeTag),
              })}
            </Text>
          </View>

          <View
            accessible
            accessibilityLabel={`${t('mypage.stepsWeekLabel')} ${t('mypage.stepsValue', {
              count: weekSteps.toLocaleString(localeTag),
            })}`}
            style={[
              styles.statTile,
              {
                backgroundColor: palette.tileBg,
                borderColor: palette.tileBorder,
              },
            ]}
          >
            <Text style={[styles.statLabel, { color: palette.textSub }]}>
              {t('mypage.stepsWeekLabel')}
            </Text>
            <Text
              style={[styles.statValue, { color: palette.textMain }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {t('mypage.stepsValue', {
                count: weekSteps.toLocaleString(localeTag),
              })}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    gap: 14,
    shadowColor: '#081534',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  centeredBox: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mutedBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 12,
  },
  mutedText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  permissionBtn: {
    minHeight: 38,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statTile: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 6,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.6,
  },
});
