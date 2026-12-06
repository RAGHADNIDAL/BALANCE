import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import type { Language } from './translations';

const LANGUAGE_KEY = 'balance_language';

// The language the user chose (null = not chosen yet)
export async function getSavedLanguage(): Promise<Language | null> {
  try {
    const value =
      Platform.OS === 'web'
        ? globalThis.localStorage?.getItem(LANGUAGE_KEY)
        : await SecureStore.getItemAsync(LANGUAGE_KEY);

    return value === 'ar' || value === 'en' ? value : null;
  } catch {
    return null;
  }
}

export async function saveLanguage(language: Language): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(LANGUAGE_KEY, language);
      return;
    }
    await SecureStore.setItemAsync(LANGUAGE_KEY, language);
  } catch {
    // The language still works for this session
  }
}