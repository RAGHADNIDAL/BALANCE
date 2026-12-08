import { useAnimatedValue } from '../hooks/useAnimatedValue';
import { Pressable, Text, View } from '../i18n/ui';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ScrollView,
  StyleSheet,
} from 'react-native';

import { COLORS } from '../constants/colors';
import { money } from '../constants/order';
import { useCart } from '../context/CartContext';
import {
  getProductImageUrl,
  type AdviceProduct,
  type InBodyAdvice,
  type InBodyReport,
} from '../services/api';

const MINT = '#7FD6A0';
const PEACH = '#F59E6B';

type Props = {
  advice: InBodyAdvice | null | undefined;
  nutrition: InBodyReport['nutrition'];
};

// One card: what to eat more of, your daily numbers, and meals from the store
export default function NutritionAdvice({ advice, nutrition }: Props) {
  const { addItem } = useCart();
  const [addedId, setAddedId] = useState<number | null>(null);

  // The card appears softly
  const enter = useAnimatedValue(0);
  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter]);

  const handleAdd = (product: AdviceProduct) => {
    addItem({
      mealId: `product-${product.id}`,
      name: product.name,
      price: product.price,
      imageUrl: product.image_url,
      customization: [],
    });
    setAddedId(product.id);
    setTimeout(
      () => setAddedId((current) => (current === product.id ? null : current)),
      1300
    );
  };

  const headline = advice?.headline ?? 'Your daily plan';
  const reason = advice?.reason ?? '';
  const products = advice?.products ?? [];
  const focus = advice?.focus ?? 'balance';

  const macros = [
    { label: 'Calories', value: `${nutrition.calories}`, unit: 'kcal' },
    { label: 'Protein', value: `${nutrition.protein_g}`, unit: 'g' },
    { label: 'Carbs', value: `${nutrition.carbs_g}`, unit: 'g' },
    { label: 'Fat', value: `${nutrition.fat_g}`, unit: 'g' },
  ];

  return (
    <Animated.View
      style={[
        styles.card,
        {
          opacity: enter,
          transform: [
            {
              translateY: enter.interpolate({
                inputRange: [0, 1],
                outputRange: [18, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Text style={styles.eyebrow}>NUTRITION</Text>
      <Text style={styles.headline}>{headline}</Text>
      {reason ? <Text style={styles.reason}>{reason}</Text> : null}

      {/* Daily targets */}
      <View style={styles.macroRow}>
        {macros.map((item) => (
          <View key={item.label} style={styles.macro}>
            <Text style={styles.macroValue}>
              {item.value}
              <Text style={styles.macroUnit}> {item.unit}</Text>
            </Text>
            <Text style={styles.macroLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      {/* Body-fat note from the report */}
      {nutrition.notes.slice(0, 1).map((note) => (
        <View key={note.text} style={styles.noteRow}>
          <View
            style={[
              styles.noteDot,
              { backgroundColor: note.kind === 'good' ? MINT : PEACH },
            ]}
          />
          <Text style={styles.noteText}>{note.text}</Text>
        </View>
      ))}

      {products.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>FROM THE STORE</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
          >
            {products.map((product) => {
              const uri = getProductImageUrl(product.image_url);
              const added = addedId === product.id;

              // The big line already shows the main number; the small line
              // adds something different, never the same number twice.
              const detail =
                focus === 'energy'
                  ? `${Math.round(product.protein_g)}g protein`
                  : `${product.calories} kcal`;
              const share =
                focus === 'protein' && product.protein_share_percent > 0
                  ? `${product.protein_share_percent}% of daily protein`
                  : '';

              return (
                <View key={product.id} style={styles.product}>
                  <View style={styles.dish}>
                    {uri ? (
                      <Image
                        source={{ uri }}
                        style={styles.dishImage}
                        resizeMode="contain"
                      />
                    ) : null}
                  </View>

                  <Text style={styles.productName} numberOfLines={2}>
                    {product.name}
                  </Text>
                  <Text style={styles.productHighlight}>{product.highlight}</Text>
                  <Text style={styles.productDetail} numberOfLines={1}>
                    {detail}
                  </Text>
                  {share ? (
                    <Text style={styles.productDetail} numberOfLines={1}>
                      {share}
                    </Text>
                  ) : null}

                  <View style={styles.productFooter}>
                    <Text style={styles.productPrice}>{money(product.price)}</Text>
                    <Pressable
                      style={[styles.addButton, added && styles.addButtonDone]}
                      onPress={() => handleAdd(product)}
                      accessibilityRole="button"
                      accessibilityLabel={`Add ${product.name} to cart`}
                    >
                      <Text style={styles.addText}>{added ? '✓' : '+'}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.deep,
    borderRadius: 24,
    padding: 18,
    marginTop: 14,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '700',
    color: COLORS.cream,
    marginBottom: 8,
  },
  headline: {
    fontFamily: 'Georgia',
    fontSize: 26,
    lineHeight: 32,
    color: COLORS.white,
  },
  reason: {
    fontSize: 13,
    lineHeight: 20,
    color: COLORS.cream,
    marginTop: 10,
  },
  macroRow: {
    flexDirection: 'row',
    marginTop: 18,
    marginEnd: -6,
  },
  macro: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginEnd: 6,
  },
  macroValue: {
    fontSize: 17,
    fontWeight: '800',
    color: MINT,
  },
  macroUnit: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.cream,
  },
  macroLabel: {
    fontSize: 10,
    color: COLORS.cream,
    marginTop: 3,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 14,
  },
  noteDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginTop: 5,
    marginEnd: 8,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.cream,
  },
  sectionLabel: {
    fontSize: 10,
    letterSpacing: 1.5,
    fontWeight: '700',
    color: COLORS.cream,
    marginTop: 22,
    marginBottom: 10,
  },
  scroll: {
    marginHorizontal: -18,
  },
  scrollContent: {
    paddingHorizontal: 18,
  },
  product: {
    width: 148,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    padding: 12,
    marginEnd: 10,
  },
  dish: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: COLORS.forest,
    alignSelf: 'center',
    overflow: 'hidden',
    marginBottom: 10,
  },
  dishImage: {
    width: '100%',
    height: '100%',
  },
  productName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
    minHeight: 34,
  },
  productHighlight: {
    fontSize: 14,
    fontWeight: '800',
    color: MINT,
    marginTop: 6,
  },
  productDetail: {
    fontSize: 10,
    color: COLORS.cream,
    marginTop: 2,
  },
  productFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  productPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  addButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDone: {
    backgroundColor: MINT,
  },
  addText: {
    fontSize: 18,
    lineHeight: 20,
    fontWeight: '700',
    color: COLORS.ink,
  },
});