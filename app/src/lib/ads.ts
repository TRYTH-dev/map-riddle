import { Platform, TurboModuleRegistry } from 'react-native';
import type { TurboModule } from 'react-native';

// Production AdMob banner unit IDs.
export const BANNER_AD_UNIT_ID =
  Platform.OS === 'ios'
    ? 'ca-app-pub-5421685824522475/5334883731'
    : 'ca-app-pub-5421685824522475/9656225943';

type GoogleMobileAds = typeof import('react-native-google-mobile-ads');

let cachedSdk: GoogleMobileAds | null | undefined;

/**
 * Loads the AdMob SDK only when its native module is linked into the
 * running binary, and returns null otherwise.
 *
 * Binaries built before the AdMob SDK was added (e.g. Build 7 / 2.0.0)
 * can receive this JS through OTA updates while having no native module.
 * The SDK package calls TurboModuleRegistry.getEnforcing() while it is
 * being evaluated, so require()-ing it on such a binary breaks startup.
 * To stay completely inert there, probe with the non-enforcing
 * TurboModuleRegistry.get() first and require() the package only when
 * the native module is actually present. Any failure also resolves to
 * null, which AdBanner treats as "ads unavailable" and renders nothing
 * (the same end state as a failed ad load: no strip, no reserved space).
 */
export function loadGoogleMobileAds(): GoogleMobileAds | null {
  if (cachedSdk !== undefined) {
    return cachedSdk;
  }
  cachedSdk = null;
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    if (!TurboModuleRegistry.get<TurboModule>('RNGoogleMobileAdsModule')) {
      return null;
    }
    cachedSdk = require('react-native-google-mobile-ads') as GoogleMobileAds;
  } catch {
    cachedSdk = null;
  }
  return cachedSdk;
}
