import { useLanguage } from '../i18n/LanguageContext';
import { Pressable, Text, View } from '../i18n/ui';
import { StyleSheet } from 'react-native';

import { COLORS } from '../constants/colors';

type ScreenHeaderProps = {
  title: string;
  onBack: () => void;
  backLabel?: string;
  // 'back' shows ‹ and 'close' shows ✕
  icon?: 'back' | 'close';
};

// Round back button on the left, centered title
export default function ScreenHeader({
  title,
  onBack,
  backLabel = 'Back',
  icon = 'back',
}: ScreenHeaderProps) {
  const { isRTL } = useLanguage();
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onBack}
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel={backLabel}
      >
        <Text style={[icon === 'back' ? styles.arrow : styles.close, { writingDirection: 'ltr' }]}>
          {icon === 'back' ? (isRTL ? '›' : '‹') : '✕'}
        </Text>
      </Pressable>

      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>

      <View style={styles.spacer} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  button: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrow: {
    fontSize: 30,
    color: COLORS.ink,
    marginTop: -3,
  },
  close: {
    fontSize: 16,
    color: COLORS.ink,
    fontWeight: '700',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontFamily: 'Georgia',
    fontSize: 20,
    color: COLORS.ink,
  },
  spacer: {
    width: 42,
  },
});