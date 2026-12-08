import { Pressable, Text, View } from 'react-native';
import { useLanguage } from './LanguageContext';

/** The same control is available before login and throughout checkout. */
export default function LanguageSwitcher() {
  const { language, setLanguage } = useLanguage();
  return <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 18, paddingVertical: 6, backgroundColor: '#F5F7F2' }}>
    <Pressable accessibilityRole="button" accessibilityLabel={language === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
      onPress={() => { void setLanguage(language === 'ar' ? 'en' : 'ar'); }}
      style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16, borderWidth: 1, borderColor: '#CCD8CD' }}>
      <Text style={{ color: '#042217', fontWeight: '600' }}>{language === 'ar' ? 'English' : 'العربية'}</Text>
    </Pressable>
  </View>;
}
