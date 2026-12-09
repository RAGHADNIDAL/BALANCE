import { Text, View } from '../i18n/ui';
import { StyleSheet } from 'react-native';

import { COLORS } from '../constants/colors';
import type { Coords } from '../constants/order';
import type { OrderStatus } from '../services/api';

type LiveMapProps = {
  status: OrderStatus;
  onTheWayAt?: string;
  destination: Coords | null;
};

// Web preview only: the real map works on the phone (iOS / Android)
export default function LiveMap(_props: LiveMapProps) {
  return (
    <View style={styles.box}>
      <Text style={styles.text}>
        The live map is available on the phone app.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 220,
    borderRadius: 20,
    backgroundColor: '#E9F1E7',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  text: {
    color: COLORS.primary,
    fontSize: 13,
    textAlign: 'center',
  },
});