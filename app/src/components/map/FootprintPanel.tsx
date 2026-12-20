import { ActivityIndicator, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import { Colors } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { formatLocalDateKey, getLocalStartOfDay } from '@/lib/steps';

import { localDate, resolvePeriodRange, type FootprintPeriod } from './footprintOverlayModel';
import type { useFootprintOverlay } from './useFootprintOverlay';

interface Props {
  top: number;
  footprints: ReturnType<typeof useFootprintOverlay>;
  spotsLoading: boolean;
}

export function FootprintPanel({ top, footprints, spotsLoading }: Props) {
  const { lang, t } = useI18n();
  const colors = Colors[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const { period, setPeriod, loading, overlay, selected, dismiss } = footprints;
  const now = new Date();
  const today = formatLocalDateKey(now);
  const floor = getLocalStartOfDay(now);
  floor.setFullYear(now.getFullYear() - 1);
  const earliest = formatLocalDateKey(floor);
  const range = resolvePeriodRange(period, now);
  const startKey = range.startTsMs < floor.getTime() ? earliest : formatLocalDateKey(new Date(range.startTsMs));
  const endKey = formatLocalDateKey(new Date(range.endTsMs));
  const text = { color: colors.text };
  const surface = { backgroundColor: colors.backgroundElement, borderColor: colors.border };

  function choose(next: FootprintPeriod) {
    dismiss();
    setPeriod(next);
  }

  function dateRow(start: boolean) {
    const key = start ? startKey : endKey;
    const label = t(start ? 'footprints.startDate' : 'footprints.endDate');
    function step(delta: number) {
      const date = localDate(key);
      date.setDate(date.getDate() + delta);
      const next = formatLocalDateKey(date);
      const disabled = next < (start ? earliest : startKey) || next > (start ? endKey : today);
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label + ' ' + t(delta < 0 ? 'footprints.prevDayA11y' : 'footprints.nextDayA11y')}
          disabled={disabled}
          onPress={() => choose({
            kind: 'custom',
            startKey: start ? next : startKey,
            endKey: start ? endKey : next,
          })}
          style={[styles.step, disabled && styles.disabled]}
        >
          <Text style={[text, styles.arrow]}>{delta < 0 ? '‹' : '›'}</Text>
        </Pressable>
      );
    }
    return (
      <View style={styles.row}>
        <Text style={[text, styles.label]}>{label}</Text>
        {step(-1)}
        <Text style={[text, styles.date]}>{key.replace(/-/g, '/')}</Text>
        {step(1)}
      </View>
    );
  }

  return (
    <View pointerEvents="box-none" style={[styles.container, { top }]}>
      <View style={[styles.panel, surface]}>
        <View style={styles.row}>
          {(['today', 'week', 'month', 'all'] as const).map((preset) => {
            const active = period.kind === 'preset' && period.preset === preset;
            return (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => choose({ kind: 'preset', preset })}
                style={[styles.chip, active && styles.active]}
              >
                <Text style={[styles.caption, active ? styles.white : text]}>
                  {t(`footprints.${preset}`)}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {dateRow(true)}
        {dateRow(false)}
        {loading || spotsLoading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : !overlay?.points.length && !overlay?.visitedItems.length ? (
          <Text style={[text, styles.caption]}>{t('footprints.emptyPeriod')}</Text>
        ) : null}
      </View>
      {selected ? (
        <View style={[styles.panel, surface, styles.row]}>
          <View style={styles.label}>
            <Text numberOfLines={2} style={[text, styles.name]}>✓ {selected.spot.name}</Text>
            {selected.visitDate ? (
              <Text style={[text, styles.caption]}>
                {t('footprints.visitDate', {
                  date: selected.visitDate.toLocaleDateString(lang, {
                    year: 'numeric', month: lang === 'en' ? 'short' : 'long', day: 'numeric',
                  }),
                })}
              </Text>
            ) : null}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={dismiss} style={styles.step}>
            <Text style={[text, styles.arrow]}>×</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: 12, width: 268, maxWidth: '88%', gap: 6, zIndex: 15 },
  panel: { borderRadius: 12, borderWidth: 1, padding: 7 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { borderRadius: 8, paddingHorizontal: 5, paddingVertical: 7, flexShrink: 1 },
  active: { backgroundColor: '#2563EB' },
  white: { color: '#FFFFFF' },
  caption: { fontSize: 12, fontWeight: '600' },
  label: { flex: 1, fontSize: 13 },
  date: { fontSize: 13, fontVariant: ['tabular-nums'] },
  step: { width: 36, height: 34, alignItems: 'center', justifyContent: 'center' },
  arrow: { fontSize: 22 },
  disabled: { opacity: 0.3 },
  name: { fontSize: 14, fontWeight: '700' },
});
