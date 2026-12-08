import { Text, View } from '../i18n/ui';

import { Image, StyleSheet } from 'react-native';

type BalanceLogoProps = {
  size?: 'small' | 'medium' | 'large';
  showName?: boolean;
  showSubtitle?: boolean;
};

export default function BalanceLogo({
  size = 'medium',
  showName = true,
  showSubtitle = false,
}: BalanceLogoProps) {
  const logoSize =
    size === 'small' ? 38 : size === 'large' ? 68 : 50;

  return (
    <View style={styles.container}>
      <Image
        source={require('../../assets/Image/logobalancee.png')}
        style={{
          width: logoSize,
          height: logoSize,
          tintColor: '#042217',
        }}
        resizeMode="contain"
      />

      {showName && (
        <View style={styles.textContainer}>
          <Text style={styles.brandName}>BALANCE</Text>

          {showSubtitle && (
            <Text style={styles.subtitle}>
              PERSONALIZED NUTRITION
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    direction: 'ltr',

  },
  textContainer: {
    marginStart: 2,
  },
  brandName: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: '#042217',
  },
  subtitle: {
    fontSize: 7,
    color: '#64766B',
    marginTop: 4,
  },
});
