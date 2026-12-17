import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';

import { Colors, Spacing } from '@/constants/theme';

/**
 * Quiz route placeholder for slice 1b.
 * Full check-in gate & quiz gameplay is implemented in slice 1c.
 */
export default function QuizPlaceholderScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];

  const params = useLocalSearchParams<{
    spot_id?: string;
    name?: string;
    lat?: string;
    lng?: string;
    mode?: string;
  }>();

  const spotName = params.name || 'スポット';
  const spotId = params.spot_id || '-';
  const modeLabel = params.mode === 'peek' ? 'おためしモード' : '挑戦モード';

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.badge, { color: colors.primary }]}>{modeLabel}</Text>
        <Text style={[styles.title, { color: colors.text }]}>{spotName}</Text>
        <Text style={[styles.meta, { color: colors.textSecondary }]}>
          スポットID: {spotId}
        </Text>
        <Text style={[styles.description, { color: colors.textSecondary }]}>
          クイズ出題・採点・バッジ獲得演出は次スライス（slice 1c）で実装予定です。
        </Text>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => router.back()}
        style={({ pressed }) => [
          styles.backButton,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.backButtonText, { color: colors.onPrimary }]}>
          マップに戻る
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.four,
    gap: Spacing.two,
  },
  badge: {
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  meta: {
    fontSize: 13,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: Spacing.one,
  },
  backButton: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
