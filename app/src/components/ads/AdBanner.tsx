import { useEffect, useState } from 'react';
import { Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { BANNER_AD_UNIT_ID } from '@/lib/ads';

let initialization: Promise<unknown> | undefined;
const requestOptions = { requestNonPersonalizedAdsOnly: true };

export function AdBanner() {
  return Platform.OS === 'web' ? null : <NativeAdBanner />;
}

function NativeAdBanner() {
  const { default: mobileAds, BannerAd, BannerAdSize } = require('react-native-google-mobile-ads');
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme === 'dark' ? 'dark' : 'light'];
  const { bottom } = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    initialization ??= Promise.resolve().then(() => mobileAds().initialize());
    initialization.then(
      () => {
        if (active) setReady(true);
      },
      (error) => console.warn('AdMob initialization failed', error),
    );
    return () => {
      active = false;
    };
  }, [mobileAds]);

  if (!ready) return null;

  // Keep the native ad mounted to receive load events without reserving space.
  return (
    <View
      style={[
        styles.strip,
        loaded ? { backgroundColor: colors.background, paddingBottom: bottom } : styles.hidden,
      ]}>
      <BannerAd
        unitId={BANNER_AD_UNIT_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        requestOptions={requestOptions}
        onAdLoaded={() => setLoaded(true)}
        onAdFailedToLoad={() => setLoaded(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { alignItems: 'center' },
  hidden: { height: 0, overflow: 'hidden' },
});
