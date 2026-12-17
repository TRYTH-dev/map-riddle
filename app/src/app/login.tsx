import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, Spacing } from '@/constants/theme';
import { getApiBaseUrl } from '@/lib/api';
import { signInWithApple, signInWithGoogle } from '@/lib/auth';
import type { AuthFlowPhase, AuthProvider } from '@/types/auth';

function getDisplayHost(): string {
  try {
    return new URL(getApiBaseUrl()).host;
  } catch {
    return '';
  }
}

function getPhaseLabel(phase: AuthFlowPhase): string {
  switch (phase) {
    case 'browser':
      return 'ブラウザでサインイン中...';
    case 'exchanging':
      return 'サインインを完了しています...';
    case 'polling':
      return '認証結果を確認しています...';
    default:
      return '';
  }
}

export default function LoginScreen() {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';
  const colors = Colors[isDark ? 'dark' : 'light'];

  const [activeProvider, setActiveProvider] = useState<AuthProvider | null>(null);
  const [phase, setPhase] = useState<AuthFlowPhase>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const isBusy = activeProvider !== null;
  const displayHost = getDisplayHost();

  const handleSignIn = async (provider: AuthProvider) => {
    if (isBusy) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setErrorMessage(null);
    setActiveProvider(provider);
    setPhase('browser');

    const signInFn = provider === 'google' ? signInWithGoogle : signInWithApple;
    const result = await signInFn({
      signal: controller.signal,
      onPhaseChange: setPhase,
    });

    abortControllerRef.current = null;
    setActiveProvider(null);
    setPhase('idle');

    if (!result.ok && result.reason !== 'cancelled') {
      setErrorMessage(result.message);
    }
  };

  const handleCancelPolling = () => {
    abortControllerRef.current?.abort();
  };

  const phaseLabel = getPhaseLabel(phase);

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        {/* App Title / Logo Area */}
        <View style={styles.header}>
          <View
            style={[
              styles.logoWrapper,
              {
                backgroundColor: colors.backgroundElement,
                borderColor: colors.border,
              },
            ]}>
            <Image
              source={require('@/assets/images/icon.png')}
              style={styles.logo}
              contentFit="cover"
              accessibilityLabel="観コレ アプリアイコン"
            />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>観コレ</Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            観光地コレクション
          </Text>
          <Text style={[styles.tagline, { color: colors.textSecondary }]}>
            全国の観光地を巡ってクイズ＆バッジを集めよう
          </Text>
        </View>

        {/* Sign-in Buttons & Feedback Area */}
        <View style={styles.actionsSection}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Googleでサインイン"
            accessibilityState={{ disabled: isBusy, busy: activeProvider === 'google' }}
            disabled={isBusy}
            onPress={() => void handleSignIn('google')}
            style={({ pressed }) => [
              styles.button,
              styles.googleButton,
              {
                backgroundColor: isDark ? colors.backgroundElement : '#FFFFFF',
                borderColor: colors.border,
              },
              pressed && !isBusy && styles.buttonPressed,
              isBusy && styles.buttonDisabled,
            ]}>
            {activeProvider === 'google' ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Text style={styles.googleBadge} aria-hidden>
                G
              </Text>
            )}
            <Text style={[styles.buttonText, { color: colors.text }]}>Googleでサインイン</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Appleでサインイン"
            accessibilityState={{ disabled: isBusy, busy: activeProvider === 'apple' }}
            disabled={isBusy}
            onPress={() => void handleSignIn('apple')}
            style={({ pressed }) => [
              styles.button,
              styles.appleButton,
              {
                backgroundColor: isDark ? '#FFFFFF' : '#000000',
              },
              pressed && !isBusy && styles.buttonPressed,
              isBusy && styles.buttonDisabled,
            ]}>
            {activeProvider === 'apple' ? (
              <ActivityIndicator size="small" color={isDark ? '#000000' : '#FFFFFF'} />
            ) : (
              <Text
                style={[styles.appleGlyph, { color: isDark ? '#000000' : '#FFFFFF' }]}
                aria-hidden>
                
              </Text>
            )}
            <Text style={[styles.buttonText, { color: isDark ? '#000000' : '#FFFFFF' }]}>
              Appleでサインイン
            </Text>
          </Pressable>

          {isBusy && phaseLabel.length > 0 && (
            <View style={styles.statusRow} accessibilityLiveRegion="polite">
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.statusText, { color: colors.textSecondary }]}>
                {phaseLabel}
              </Text>
              {phase === 'polling' && (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleCancelPolling}
                  hitSlop={8}
                  style={styles.cancelLink}>
                  <Text style={[styles.cancelText, { color: colors.primary }]}>キャンセル</Text>
                </Pressable>
              )}
            </View>
          )}

          {errorMessage !== null && (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              style={[
                styles.errorBox,
                {
                  backgroundColor: colors.errorBackground,
                  borderColor: colors.errorBorder,
                },
              ]}>
              <Text style={[styles.errorText, { color: colors.error }]}>{errorMessage}</Text>
            </View>
          )}
        </View>

        {/* Subtle Environment Indicator */}
        {displayHost.length > 0 && (
          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: colors.textSecondary }]}>
              接続先: {displayHost}
            </Text>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.four,
    justifyContent: 'space-between',
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  logoWrapper: {
    width: 96,
    height: 96,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: Spacing.two,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  tagline: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: Spacing.one,
    lineHeight: 20,
  },
  actionsSection: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  button: {
    height: 52,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: Spacing.three,
  },
  googleButton: {
    borderWidth: 1,
  },
  appleButton: {
    borderWidth: 0,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  googleBadge: {
    fontSize: 18,
    fontWeight: '800',
    color: '#4285F4',
  },
  appleGlyph: {
    fontSize: 19,
    fontWeight: '600',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '500',
  },
  cancelLink: {
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    paddingTop: Spacing.two,
  },
  footerText: {
    fontSize: 11,
  },
});
