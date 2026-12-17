import { useMemo } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { useGachaRates } from '@/hooks/use-items-gacha';
import { formatCoinAmount } from '@/lib/items-gacha-api';

export interface GachaRatesModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Gacha probability catalog modal reproducing Web `html/avatar.html` (`#gachaRatesModal`,
 * lines 170-179), `html/script/avatar/script.js` (`renderGachaRatesTable` /
 * `openGachaRatesModal`, lines 1099-1165), and `html/css/mypage/style.css` (lines 2208-2374).
 *
 * Fetches `GET /api/gacha/rates.php` lazily on first open and caches via TanStack Query.
 */
export function GachaRatesModal({ visible, onClose }: GachaRatesModalProps) {
  const isDark = useColorScheme() === 'dark';
  const { data, isLoading, isError, refetch } = useGachaRates(visible);

  const palette = useMemo(
    () => ({
      dialogBg: isDark ? '#1E293B' : '#FFFFFF',
      border: isDark ? '#334155' : 'rgba(226, 232, 240, 0.9)',
      headerBg: isDark ? '#0F172A' : '#F8F9FF',
      textMain: isDark ? '#F1F5F9' : '#0B1C30',
      textSub: isDark ? '#94A3B8' : '#45464E',
      closeBg: isDark ? '#0F172A' : '#FFFFFF',
      closeBorder: isDark ? '#475569' : '#CBD5E1',
      primaryBlue: isDark ? '#3B82F6' : '#0051D5',
      spinnerColor: isDark ? '#22C55E' : '#15803D',
      errorBg: isDark ? '#450A0A' : '#FEF2F2',
      errorBorder: isDark ? '#7F1D1D' : '#FCA5A5',
      errorText: isDark ? '#FCA5A5' : '#991B1B',
    }),
    [isDark]
  );

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        <Animated.View
          entering={FadeIn.duration(160)}
          style={[StyleSheet.absoluteFill, styles.backdrop]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="提供割合モーダルを閉じる"
            onPress={onClose}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>

        <Animated.View
          entering={ZoomIn.duration(180)}
          accessibilityViewIsModal
          style={[
            styles.dialog,
            {
              backgroundColor: palette.dialogBg,
              borderColor: palette.border,
            },
          ]}
        >
          <Text style={[styles.title, { color: palette.textMain }]}>提供割合</Text>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            bounces={false}
          >
            {isLoading && !data ? (
              <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={palette.spinnerColor} />
                <Text style={[styles.loadingText, { color: palette.textSub }]}>読み込み中…</Text>
              </View>
            ) : isError && !data ? (
              <View
                style={[
                  styles.errorBox,
                  {
                    backgroundColor: palette.errorBg,
                    borderColor: palette.errorBorder,
                  },
                ]}
              >
                <Text style={[styles.errorText, { color: palette.errorText }]}>
                  提供割合の取得に失敗しました
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="再試行"
                  onPress={() => void refetch()}
                  style={({ pressed }) => [
                    styles.retryButton,
                    { backgroundColor: palette.primaryBlue },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.retryButtonText}>再試行</Text>
                </Pressable>
              </View>
            ) : data ? (
              <View style={styles.body}>
                <Text style={[styles.costText, { color: palette.textSub }]}>
                  {`1回 ${formatCoinAmount(data.costCoin)}コイン`}
                </Text>

                <View style={styles.table}>
                  <View
                    style={[
                      styles.tableRow,
                      styles.tableHeaderRow,
                      {
                        backgroundColor: palette.headerBg,
                        borderBottomColor: palette.border,
                      },
                    ]}
                  >
                    <Text style={[styles.thText, styles.colName, { color: palette.textSub }]}>
                      対象
                    </Text>
                    <Text
                      style={[
                        styles.thText,
                        styles.colQty,
                        styles.numCell,
                        { color: palette.textSub },
                      ]}
                    >
                      個数
                    </Text>
                    <Text
                      style={[
                        styles.thText,
                        styles.colRate,
                        styles.numCell,
                        { color: palette.textSub },
                      ]}
                    >
                      率
                    </Text>
                  </View>

                  {data.rates.map((row) => (
                    <View
                      key={`${row.type}:${row.code}`}
                      style={[styles.tableRow, { borderBottomColor: palette.border }]}
                    >
                      <Text style={[styles.tdText, styles.colName, { color: palette.textMain }]}>
                        {row.name || row.code}
                      </Text>
                      <Text
                        style={[
                          styles.tdNumText,
                          styles.colQty,
                          styles.numCell,
                          { color: palette.textMain },
                        ]}
                      >
                        {`×${Math.max(1, Number(row.quantity || 1))}`}
                      </Text>
                      <Text
                        style={[
                          styles.tdNumText,
                          styles.colRate,
                          styles.numCell,
                          { color: palette.textMain },
                        ]}
                      >
                        {`${Number(row.rate_percent || 0)}%`}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="閉じる"
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeButton,
                {
                  backgroundColor: palette.closeBg,
                  borderColor: palette.closeBorder,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.closeButtonText, { color: palette.textMain }]}>閉じる</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  backdrop: {
    backgroundColor: 'rgba(8, 21, 52, 0.55)',
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '85%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 14,
    shadowColor: '#081534',
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.28,
    shadowRadius: 40,
    elevation: 10,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingBottom: 2,
  },
  loadingBox: {
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '500',
  },
  errorBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryButton: {
    height: 34,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    gap: 10,
  },
  costText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  table: {
    width: '100%',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  tableHeaderRow: {
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  colName: {
    flex: 1,
    paddingRight: 8,
  },
  colQty: {
    width: 52,
  },
  colRate: {
    width: 56,
  },
  numCell: {
    textAlign: 'right',
  },
  thText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tdText: {
    fontSize: 13,
  },
  tdNumText: {
    fontSize: 13,
    fontWeight: '600',
  },
  actions: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButton: {
    height: 38,
    paddingHorizontal: 24,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.8,
  },
});
