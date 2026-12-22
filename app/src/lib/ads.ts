import { Platform } from 'react-native';

// Google TEST banner unit IDs. After AdMob registration, replace these here
// with production unit IDs from the AdMob console. The separate TEST app IDs
// live in the react-native-google-mobile-ads plugin entry in app.json.
export const BANNER_AD_UNIT_ID =
  Platform.OS === 'ios'
    ? 'ca-app-pub-3940256099942544/2934735716'
    : 'ca-app-pub-3940256099942544/6300978111';
