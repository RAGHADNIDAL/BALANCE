import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { I18nManager, Platform } from 'react-native';

import { getSavedLanguage, saveLanguage } from './languageStorage';
import { setActiveLanguage } from './localize';
import { translations, type Language, type TextKey } from './translations';

type LanguageContextValue = {
  language: Language;
  isRTL: boolean;
  ready: boolean;
  hasChosenLanguage: boolean;
  t: (key: TextKey, values?: Record<string, string | number>) => string;
  setLanguage: (language: Language) => Promise<void>;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function clearSystemDirection() {
  if (Platform.OS === 'web') return;
  try {
    I18nManager.allowRTL(false);
    I18nManager.forceRTL(false);
  } catch {
    // Nothing to do
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>('en');
  const [hasChosenLanguage, setHasChosenLanguage] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    clearSystemDirection();
    getSavedLanguage().then((saved) => {
      if (cancelled) return;
      if (saved) {
        setLanguageState(saved);
        setActiveLanguage(saved);
        setHasChosenLanguage(true);
      }
      setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const setLanguage = useCallback(async (next: Language) => {
    setActiveLanguage(next);
    setLanguageState(next);
    setHasChosenLanguage(true);
    await saveLanguage(next);
  }, []);

  const value = useMemo<LanguageContextValue>(() => {
    const dictionary = translations[language];

    return {
      language,
      isRTL: language === 'ar',
      ready,
      hasChosenLanguage,
      t: (key, values) => {
        let text = dictionary[key] ?? translations.en[key] ?? key;
        if (values) {
          for (const [name, replacement] of Object.entries(values)) {
            text = text.split(`{${name}}`).join(String(replacement));
          }
        }
        return text;
      },
      setLanguage,
    };
  }, [language, ready, hasChosenLanguage, setLanguage]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

// A Modal is a separate screen layer: it does not inherit the direction of
// the app, so every Modal puts this style on its first View.
export function useDirectionStyle(): { direction: 'rtl' | 'ltr' } {
  const { isRTL } = useLanguage();
  return { direction: isRTL ? 'rtl' : 'ltr' };
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used inside LanguageProvider');
  }
  return context;
}