// Keep the native SDK out of Metro's web dependency graph.
type GoogleMobileAds = typeof import('react-native-google-mobile-ads');

export const BANNER_AD_UNIT_ID = '';

export function loadGoogleMobileAds(): GoogleMobileAds | null {
  return null;
}
