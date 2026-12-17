import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';

import { Colors, Spacing } from '@/constants/theme';
import { useAuthStore } from '@/stores/auth-store';

export default function MyPagePlaceholderScreen() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];

  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.backgroundElement,
            borderColor: colors.border,
          },
        ]}>
        <Text style={[styles.cardLabel, { color: colors.textSecondary }]}>ログイン中のアカウント</Text>
        <Text style={[styles.userName, { color: colors.text }]}>
          {user?.name || 'ログイン済み'}
        </Text>
        {user?.email ? (
          <Text style={[styles.userEmail, { color: colors.textSecondary }]}>{user.email}</Text>
        ) : null}
      </View>

      <Text style={[styles.placeholderNote, { color: colors.textSecondary }]}>
        マイページの詳細は次スライスで実装予定です。
      </Text>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="ログアウト"
        accessibilityState={{ disabled: isLoggingOut, busy: isLoggingOut }}
        disabled={isLoggingOut}
        onPress={() => void handleLogout()}
        style={({ pressed }) => [
          styles.logoutButton,
          {
            backgroundColor: colors.errorBackground,
            borderColor: colors.errorBorder,
          },
          pressed && !isLoggingOut && styles.buttonPressed,
          isLoggingOut && styles.buttonDisabled,
        ]}>
        {isLoggingOut ? (
          <ActivityIndicator size="small" color={colors.error} />
        ) : (
          <Text style={[styles.logoutButtonText, { color: colors.error }]}>ログアウト</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    gap: Spacing.four,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: Spacing.three,
    gap: Spacing.one,
  },
  cardLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
  },
  userEmail: {
    fontSize: 13,
  },
  placeholderNote: {
    fontSize: 13,
  },
  logoutButton: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
