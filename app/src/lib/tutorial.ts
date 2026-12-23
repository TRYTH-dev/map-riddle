import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const TUTORIAL_SEEN_STORAGE_KEY = 'kankore_tutorial_seen_v1';
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export async function loadTutorialSeen(): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      return window.localStorage.getItem(TUTORIAL_SEEN_STORAGE_KEY) === '1';
    }
    return (await SecureStore.isAvailableAsync()) &&
      (await SecureStore.getItemAsync(TUTORIAL_SEEN_STORAGE_KEY, options)) === '1';
  } catch {
    return false;
  }
}

export async function saveTutorialSeen(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      window.localStorage.setItem(TUTORIAL_SEEN_STORAGE_KEY, '1');
    } else if (await SecureStore.isAvailableAsync()) {
      await SecureStore.setItemAsync(TUTORIAL_SEEN_STORAGE_KEY, '1', options);
    }
  } catch {
    // Storage failures should never prevent leaving the tutorial.
  }
}
