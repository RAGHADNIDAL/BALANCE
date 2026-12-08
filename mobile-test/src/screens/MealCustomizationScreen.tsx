import { Text, View } from '../i18n/ui';
import { StyleSheet } from 'react-native';

export default function MealCustomizationScreen() {
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>
        Customize Your Meal
      </Text>
      <Text style={styles.subtitle}>
        Make every meal your own.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F2',
    paddingHorizontal: 24,
    paddingTop: 70,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#042217',
  },
  subtitle: {
    fontSize: 14,
    color: '#64766B',
    marginTop: 12,
  },
});