import { Pressable, Text, View } from '../i18n/ui';
import { StyleSheet } from 'react-native';
import DishImage from './DishImage';
import { COLORS } from '../constants/colors';
import { getProductImageUrl, type Product } from '../services/api';

type Props = {
  product: Product;
  width: number;
  added: boolean;
  onPress: () => void;
  onAdd: () => void;
};

// One meal in the 2-column grid
export default function MealGridCard({
  product,
  width,
  added,
  onPress,
  onAdd,
}: Props) {
  const dish = width - 24 - 28;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        { width },
        pressed && styles.pressed,
      ]}
      onPress={onPress}
      accessibilityLabel={product.name}
    >
      <View style={styles.topRow}>
        <Text style={styles.kcal}>
          {product.calories != null ? `${product.calories} kcal` : ''}
        </Text>
        <View style={styles.priceChip}>
          <Text style={styles.priceText}>
            {Number(product.price).toFixed(2)}
          </Text>
        </View>
      </View>

      <View style={styles.dishWrap}>
        <DishImage
          uri={getProductImageUrl(product.image_url)}
          size={dish}
          border={3}
          ringColor={COLORS.sage}
        />
      </View>

      <Text style={styles.name} numberOfLines={2}>
        {product.name}
      </Text>

      <View style={styles.bottomRow}>
        <Text style={styles.sub} numberOfLines={1}>
          {product.protein_g != null
            ? `${Math.round(Number(product.protein_g))}g protein`
            : product.category_name}
        </Text>
        <Pressable
          style={[styles.plus, added && styles.plusDone]}
          onPress={onAdd}
          hitSlop={8}
          accessibilityLabel={`Add ${product.name} to cart`}
        >
          <Text style={styles.plusText}>{added ? '✓' : '+'}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: COLORS.cream,
    padding: 12,
    shadowColor: COLORS.ink,
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  pressed: { opacity: 0.85 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 26,
  },
  kcal: { fontSize: 11, fontWeight: '600', color: COLORS.moss },
  priceChip: {
    backgroundColor: COLORS.sage,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  priceText: { fontSize: 12, fontWeight: '800', color: COLORS.ink },
  dishWrap: { alignItems: 'center', marginVertical: 8 },
  name: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: COLORS.ink,
    minHeight: 36,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  sub: { flex: 1, fontSize: 11, color: COLORS.moss, marginEnd: 8 },
  plus: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusDone: { backgroundColor: COLORS.forest },
  plusText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: -1,
  },
});