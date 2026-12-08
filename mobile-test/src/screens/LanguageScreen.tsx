import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import BalanceLogo from '../components/BalanceLogo';
import { COLORS } from '../constants/colors';
import { useLanguage } from '../i18n/LanguageContext';
import type { Language } from '../i18n/translations';

// Each language is written in its own script, on its own card
const OPTIONS: { code: Language; name: string; note: string }[] = [
  { code: 'ar', name: 'العربية', note: 'Arabic' },
  { code: 'en', name: 'English', note: 'الإنجليزية' },
];

// First screen of the app: the user picks Arabic or English.
// The title is written in both languages because the user has not
// chosen yet.
export default function LanguageScreen() {
  const { setLanguage } = useLanguage();
  const [selected, setSelected] = useState<Language>('ar');
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    await setLanguage(selected);
    setBusy(false);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.logo}>
        <BalanceLogo size="large" showSubtitle />
      </View>

      <Text style={styles.title}>اختر لغتك</Text>
      <Text style={styles.titleEn}>Choose your language</Text>

      <View style={styles.options}>
        {OPTIONS.map((option) => {
          const active = selected === option.code;
          return (
            <Pressable
              key={option.code}
              onPress={() => setSelected(option.code)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              style={[styles.card, active && styles.cardActive]}
            >
              <View style={styles.cardText}>
                <Text style={[styles.name, active && styles.nameActive]}>
                  {option.name}
                </Text>
                <Text style={[styles.note, active && styles.noteActive]}>
                  {option.note}
                </Text>
              </View>

              <View style={[styles.radio, active && styles.radioActive]}>
                {active && (
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M5 12.5l4.5 4.5L19 7.5"
                      stroke="#FFFFFF"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={confirm}
        disabled={busy}
        accessibilityRole="button"
        style={[styles.button, busy && styles.buttonBusy]}
      >
        <Text style={styles.buttonText}>
          {selected === 'ar' ? 'متابعة' : 'Continue'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: 28,
    justifyContent: 'center',
  },
  logo: {
    alignItems: 'center',
    marginBottom: 44,
  },
  title: {
    textAlign: 'center',
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.primary,
  },
  titleEn: {
    textAlign: 'center',
    marginTop: 4,
    fontSize: 15,
    color: COLORS.textSecondary,
  },
  options: {
    marginTop: 30,
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 20,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#DDE5D8',
    backgroundColor: '#FFFFFF',
  },
  cardActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#F4F8F1',
  },
  cardText: {
    flex: 1,
    alignItems: 'flex-start',
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  nameActive: {
    color: COLORS.primary,
  },
  note: {
    marginTop: 2,
    fontSize: 13,
    color: '#8A978B',
  },
  noteActive: {
    color: COLORS.moss,
  },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#C5D0C2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  button: {
    marginTop: 28,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonBusy: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});