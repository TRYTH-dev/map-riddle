import { memo, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import {
  clearFacilityWikiFailureLog,
  getFacilityWikiDiagnosticSnapshot,
  subscribeFacilityWikiFailures,
  WIKI_MAX_FAILURE_LOG_ENTRIES,
  type WikiEnrichmentFailureRecord,
  type WikiEnrichmentFailureStage,
} from '@/lib/facility-wiki';

const STAGE_LABELS: Record<WikiEnrichmentFailureStage, string> = {
  query1: 'query1 (エリア付検索)',
  query2: 'query2 (施設名検索)',
  'query1+query2': 'query1+query2 (両方失敗)',
  verification: 'verification (検証処理)',
  worker: 'worker (ワーカー処理)',
};

function formatFailureTime(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatFailureDetail(record: WikiEnrichmentFailureRecord): string {
  if (record.httpStatus !== null) {
    return `HTTP ${record.httpStatus} / ${record.errorMessage}`;
  }
  if (record.errorName) {
    return `${record.errorName}: ${record.errorMessage}`;
  }
  return record.errorMessage;
}

/**
 * TEMPORARY DIAGNOSTIC COMPONENT (slice 4f)
 *
 * 実機での施設Wikipedia補完失敗の原因調査のための一時的な開発者向け診断表示です。
 * 根本原因が特定・修正され次第、このコンポーネントおよび `facility-wiki.ts` の診断記録処理を
 * 削除してください。
 *
 * 開発者専用の一時表示のため、文言は日本語のみ（i18n対象外）としています。
 */
export const WikiEnrichmentDiagnostics = memo(function WikiEnrichmentDiagnostics() {
  const isDark = useColorScheme() === 'dark';
  const [expanded, setExpanded] = useState(false);

  const snapshot = useSyncExternalStore(
    subscribeFacilityWikiFailures,
    getFacilityWikiDiagnosticSnapshot,
    getFacilityWikiDiagnosticSnapshot
  );

  const palette = useMemo(
    () => ({
      triggerText: isDark ? '#64748B' : '#94A3B8',
      panelBg: isDark ? '#0B1220' : '#F1F5F9',
      panelBorder: isDark ? '#1E293B' : '#CBD5E1',
      titleText: isDark ? '#94A3B8' : '#475569',
      mutedText: isDark ? '#64748B' : '#64748B',
      itemBorder: isDark ? '#1E293B' : '#E2E8F0',
      spotText: isDark ? '#CBD5E1' : '#334155',
      detailText: isDark ? '#94A3B8' : '#475569',
      stageBg: isDark ? '#1E293B' : '#E2E8F0',
      stageText: isDark ? '#94A3B8' : '#475569',
      clearBg: isDark ? '#1E293B' : '#E2E8F0',
      clearText: isDark ? '#94A3B8' : '#475569',
    }),
    [isDark]
  );

  const countSummary =
    snapshot.totalFailureCount > snapshot.recentFailures.length
      ? `最新${snapshot.recentFailures.length}件 / 累計${snapshot.totalFailureCount}件`
      : `${snapshot.recentFailures.length}件`;

  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((prev) => !prev)}
        hitSlop={8}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <Text style={[styles.triggerText, { color: palette.triggerText }]}>
          {expanded ? '▾' : '▸'} [一時診断] Wiki補完ログ ({countSummary})
        </Text>
      </Pressable>

      {expanded ? (
        <View
          style={[
            styles.panel,
            {
              backgroundColor: palette.panelBg,
              borderColor: palette.panelBorder,
            },
          ]}
        >
          <View style={styles.panelHeader}>
            <Text style={[styles.panelTitle, { color: palette.titleText }]}>
              Wikipedia補完 失敗履歴（最新{WIKI_MAX_FAILURE_LOG_ENTRIES}件・開発用一時表示）
            </Text>
            {snapshot.recentFailures.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={clearFacilityWikiFailureLog}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.clearButton,
                  { backgroundColor: palette.clearBg },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.clearButtonText, { color: palette.clearText }]}>
                  クリア
                </Text>
              </Pressable>
            ) : null}
          </View>

          {snapshot.recentFailures.length === 0 ? (
            <Text style={[styles.emptyText, { color: palette.mutedText }]}>
              失敗レコードはありません。施設一覧タブを開いた後にここで確認できます。
            </Text>
          ) : (
            <View style={styles.list}>
              {snapshot.recentFailures.map((record, index) => (
                <View
                  key={record.seq}
                  style={[
                    styles.item,
                    index > 0 && {
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: palette.itemBorder,
                    },
                  ]}
                >
                  <View style={styles.itemTopRow}>
                    <Text
                      style={[styles.spotText, { color: palette.spotText }]}
                      numberOfLines={1}
                    >
                      {record.spotName} (#{record.spotId})
                    </Text>
                    <Text style={[styles.timeText, { color: palette.mutedText }]}>
                      {formatFailureTime(record.occurredAt)}
                    </Text>
                  </View>

                  <View style={styles.stageRow}>
                    <View style={[styles.stagePill, { backgroundColor: palette.stageBg }]}>
                      <Text style={[styles.stageText, { color: palette.stageText }]}>
                        {STAGE_LABELS[record.stage]}
                      </Text>
                    </View>
                  </View>

                  <Text
                    selectable
                    style={[styles.detailText, { color: palette.detailText }]}
                  >
                    {formatFailureDetail(record)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
});

const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 2,
    paddingBottom: 8,
    gap: 8,
  },
  trigger: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  triggerText: {
    fontSize: 11,
    fontWeight: '500',
  },
  panel: {
    width: '100%',
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  panelTitle: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  clearButton: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  clearButtonText: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  emptyText: {
    fontSize: 11,
    lineHeight: 16,
  },
  list: {
    gap: 6,
  },
  item: {
    paddingTop: 6,
    gap: 3,
  },
  itemTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  spotText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 10.5,
    fontFamily: MONO_FONT,
  },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stagePill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  stageText: {
    fontSize: 10,
    fontFamily: MONO_FONT,
  },
  detailText: {
    fontSize: 10.5,
    lineHeight: 15,
    fontFamily: MONO_FONT,
  },
  pressed: {
    opacity: 0.65,
  },
});
