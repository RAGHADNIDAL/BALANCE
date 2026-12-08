import { Pressable, Text, View } from '../i18n/ui';
import { StyleSheet } from 'react-native';
import AvocadoMascot from './AvocadoMascot';

type Props = {
  onPress: () => void;
  label?: string;
};

// A floating shortcut to the AI assistant, shown on top of other screens
export default function FloatingAssistantButton({
  onPress,
  label = 'Ask AI Assistant',
}: Props) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.avatar}>
        <AvocadoMascot mood="idle" size={30} animated={false} />
      </View>
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: 18,
    bottom: 28,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#042217',
    borderRadius: 30,
    paddingVertical: 8,
    paddingStart: 8,
    paddingEnd: 18,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  pressed: { opacity: 0.85 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#E2ECE1',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 10,
  },
  label: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});