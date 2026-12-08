import { Text, View } from '../i18n/ui';
import { Image } from 'react-native';
import { COLORS } from '../constants/colors';

// A round dish: the whole photo sits INSIDE the circle (with a little
// breathing room) instead of being cropped by it.
export default function DishImage({
  uri,
  size,
  border = 0,
  ringColor = COLORS.cream,
  fit = 0.86,
}: {
  uri: string | null;
  size: number;
  border?: number;
  ringColor?: string;
  fit?: number; // photo size compared with the circle
}) {
  const inner = size - border * 2;
  const photo = inner * fit;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: border,
        borderColor: ringColor,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: photo, height: photo }}
          resizeMode="contain"
        />
      ) : (
        <Text style={{ fontSize: size * 0.4 }}>🥗</Text>
      )}
    </View>
  );
}