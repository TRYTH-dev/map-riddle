import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, useColorScheme, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useI18n } from '@/i18n';
import type { QuizBadgeInfo } from '@/types/quiz';

const BADGE_FALLBACK_ASSET = require('@/assets/images/badge-fallback.png');

export interface BadgeAcquireAnimationProps {
  badgeInfo: QuizBadgeInfo | null;
  spotTitle: string;
}

/**
 * Reanimated (UI-thread) badge acquisition animation reproducing Web quiz.css
 * `@keyframes stampPopIn`, `@keyframes badgeGlow`, and `@keyframes textFadeUp`
 * (html/css/quiz/quiz.css:101-192) and quiz.js `renderBadgeAnimation` (lines 536-573).
 */
export function BadgeAcquireAnimation({
  badgeInfo,
  spotTitle,
}: BadgeAcquireAnimationProps) {
  const isDark = useColorScheme() === 'dark';
  const { t, formatBadgeName } = useI18n();
  const [imageFailed, setImageFailed] = useState(false);

  const popOpacity = useSharedValue(0);
  const popScale = useSharedValue(0.2);
  const popRotate = useSharedValue(-25);

  const glowScale = useSharedValue(0.9);
  const glowOpacity = useSharedValue(0.65);

  const textOpacity = useSharedValue(0);
  const textTranslateY = useSharedValue(8);

  useEffect(() => {
    // stampPopIn: 0% -> 60% (510ms) -> 80% (170ms) -> 100% (170ms) = 850ms
    popOpacity.value = withTiming(1, {
      duration: 510,
      easing: Easing.out(Easing.cubic),
    });
    popScale.value = withSequence(
      withTiming(1.12, {
        duration: 510,
        easing: Easing.out(Easing.back(1.25)),
      }),
      withTiming(0.95, {
        duration: 170,
        easing: Easing.inOut(Easing.ease),
      }),
      withTiming(1, {
        duration: 170,
        easing: Easing.out(Easing.ease),
      })
    );
    popRotate.value = withSequence(
      withTiming(6, {
        duration: 510,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(-3, {
        duration: 170,
        easing: Easing.inOut(Easing.ease),
      }),
      withTiming(0, {
        duration: 170,
        easing: Easing.out(Easing.ease),
      })
    );

    // badgeGlow: infinite alternating pulse
    glowScale.value = withRepeat(
      withTiming(1.15, {
        duration: 2000,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true
    );
    glowOpacity.value = withRepeat(
      withTiming(1, {
        duration: 2000,
        easing: Easing.inOut(Easing.ease),
      }),
      -1,
      true
    );

    // textFadeUp: 450ms delay, 500ms ease-out
    textOpacity.value = withDelay(
      450,
      withTiming(1, { duration: 500, easing: Easing.out(Easing.ease) })
    );
    textTranslateY.value = withDelay(
      450,
      withTiming(0, { duration: 500, easing: Easing.out(Easing.ease) })
    );
  }, [
    glowOpacity,
    glowScale,
    popOpacity,
    popRotate,
    popScale,
    textOpacity,
    textTranslateY,
  ]);

  const badgeAnimatedStyle = useAnimatedStyle(() => ({
    opacity: popOpacity.value,
    transform: [
      { scale: popScale.value },
      { rotate: `${popRotate.value}deg` },
    ],
  }));

  const glowAnimatedStyle = useAnimatedStyle(() => ({
    opacity: glowOpacity.value,
    transform: [{ scale: glowScale.value }],
  }));

  const textAnimatedStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textTranslateY.value }],
  }));

  const displayName = badgeInfo?.name || formatBadgeName(spotTitle);
  const imageUrl = badgeInfo?.imageUrl || '';

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? '#052E16' : '#F4FBF7',
          borderColor: isDark ? '#166534' : '#CCE8D4',
        },
      ]}
    >
      <View style={styles.imageWrapper}>
        <Animated.View
          style={[
            styles.glowRing,
            {
              backgroundColor: isDark
                ? 'rgba(250, 204, 21, 0.28)'
                : 'rgba(250, 204, 21, 0.42)',
            },
            glowAnimatedStyle,
          ]}
        />
        <Animated.View style={[styles.badgePopHolder, badgeAnimatedStyle]}>
          <Image
            source={!imageFailed && imageUrl ? { uri: imageUrl } : BADGE_FALLBACK_ASSET}
            placeholder={BADGE_FALLBACK_ASSET}
            placeholderContentFit="contain"
            contentFit="contain"
            onError={() => setImageFailed(true)}
            style={styles.badgeImage}
            accessibilityLabel={displayName}
          />
        </Animated.View>
      </View>

      <Animated.Text
        style={[
          styles.badgeText,
          { color: isDark ? '#86EFAC' : '#0B6647' },
          textAnimatedStyle,
        ]}
      >
        {t('quiz.badgeEarnedText', { name: displayName })}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderRadius: 14,
  },
  imageWrapper: {
    width: 156,
    height: 156,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  glowRing: {
    position: 'absolute',
    width: 156,
    height: 156,
    borderRadius: 78,
  },
  badgePopHolder: {
    width: 144,
    height: 144,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
  badgeImage: {
    width: 144,
    height: 144,
  },
  badgeText: {
    fontWeight: '700',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
});
