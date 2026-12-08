import { Pressable, Text, View } from '../i18n/ui';
import { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import DishImage from './DishImage';
import CustomizeMealSheet, {
  type CustomMealToCart,
} from './CustomizeMealSheet';
import { COLORS } from '../constants/colors';
import { getProductImageUrl, type Product } from '../services/api';

type Props = {
  product: Product | null; // null = closed
  categoryLabel: string;
  added: boolean;
  onClose: () => void;
  onAdd: (product: Product) => void;
  onAddCustom: (meal: CustomMealToCart) => void;
};

const whole = (value: string | number) => String(Math.round(Number(value)));

// Full-screen meal page: dish, nutrition circles, details, price bar
export default function MealDetailModal({
  product,
  categoryLabel,
  added,
  onClose,
  onAdd,
  onAddCustom,
}: Props) {
  const { width } = useWindowDimensions();
  // smaller plate, the same for every meal
  const dish = Math.min(width * 0.5, 210);
  // the customize sheet opens ON TOP of this page (the page stays open)
  const [customizeId, setCustomizeId] = useState<number | null>(null);

  const facts: { label: string; value: string }[] = [];
  if (product) {
    if (product.calories != null)
      facts.push({ label: 'kcal', value: String(product.calories) });
    if (product.protein_g != null)
      facts.push({ label: 'protein', value: `${whole(product.protein_g)}g` });
    if (product.carbs_g != null)
      facts.push({ label: 'carbs', value: `${whole(product.carbs_g)}g` });
    if (product.fat_g != null)
      facts.push({ label: 'fat', value: `${whole(product.fat_g)}g` });
  }

  return (
    <Modal
      visible={!!product}
      animationType="slide"
      onRequestClose={onClose}
    >
      {product && (
        <View style={styles.screen}>
          {/* soft background shapes */}
          <View pointerEvents="none" style={styles.blobTop} />
          <View pointerEvents="none" style={styles.blobBottom} />

          <View style={styles.topBar}>
            <Pressable
              style={styles.roundButton}
              onPress={onClose}
              accessibilityLabel="Back"
            >
              <Text style={styles.backText}>‹</Text>
            </Pressable>
            <Text style={styles.topTitle}>{categoryLabel}</Text>
            <View style={styles.roundButton} />
          </View>

          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.name}>{product.name}</Text>
            <Text style={styles.subtitle}>{product.category_name}</Text>

            <View style={styles.dishArea}>
              <View
                style={[
                  styles.dishHalo,
                  {
                    width: dish * 1.14,
                    height: dish * 1.14,
                    borderRadius: dish * 0.57,
                  },
                ]}
              />
              <View style={styles.dishShadow}>
                <DishImage
                  uri={getProductImageUrl(product.image_url)}
                  size={dish}
                  border={4}
                  ringColor={COLORS.white}
                  fit={1.04}
                />
              </View>
            </View>

            {facts.length > 0 && (
              <>
                <Text style={styles.section}>Nutrition</Text>
                <View style={styles.factsRow}>
                  {facts.map((f) => (
                    <View key={f.label} style={styles.fact}>
                      <Text style={styles.factValue}>{f.value}</Text>
                      <Text style={styles.factLabel}>{f.label}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {product.description ? (
              <>
                <Text style={styles.section}>Details</Text>
                <Text style={styles.description}>
                  {product.description}
                </Text>
              </>
            ) : null}
          </ScrollView>

          {/* price + add to cart */}
          <View style={styles.bar}>
            {product.customizable && (
                            <Pressable
                style={styles.customize}
                onPress={() => setCustomizeId(product.id)}
                accessibilityRole="button"
                accessibilityLabel="Customize this meal"
              >
                <Text
                  style={styles.customizeText}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  ✎ Customize
                </Text>
              </Pressable>
            )}
            <View style={styles.barRow}>
              <View>
                <Text style={styles.priceLabel}>TOTAL</Text>
                <Text style={styles.price}>
                  {Number(product.price).toFixed(2)}
                  <Text style={styles.currency}> JOD</Text>
                </Text>
              </View>
              <Pressable
                style={[styles.addButton, added && styles.addButtonDone]}
                onPress={() => onAdd(product)}
              >
                <Text style={styles.addText}>
                  {added ? '✓ Added' : 'Add to cart'}
                </Text>
              </Pressable>
            </View>
          </View>

          <CustomizeMealSheet
            productId={customizeId}
            onClose={() => setCustomizeId(null)}
            onAddToCart={(meal) => {
              onAddCustom(meal);
              setCustomizeId(null);
            }}
          />
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  blobTop: {
    position: 'absolute',
    top: -110,
    right: -100,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: COLORS.cream,
    opacity: 0.5,
  },
  blobBottom: {
    position: 'absolute',
    bottom: 120,
    left: -130,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: COLORS.moss,
    opacity: 0.14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 56,
    paddingBottom: 8,
  },
  roundButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: { fontSize: 26, color: COLORS.ink, marginTop: -3 },
  topTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: COLORS.moss,
  },

  content: { paddingHorizontal: 24, paddingBottom: 190 },
  name: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: COLORS.ink,
    textAlign: 'center',
    marginTop: 8,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.moss,
    textAlign: 'center',
    marginTop: 6,
  },

  dishArea: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 30,
    marginBottom: 28,
  },
  dishHalo: {
    position: 'absolute',
    backgroundColor: COLORS.sage,
  },
  dishShadow: {
    borderRadius: 999,
    shadowColor: COLORS.ink,
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },

  section: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
    marginBottom: 12,
  },
  factsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  fact: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factValue: { fontSize: 16, fontWeight: '800', color: COLORS.ink },
  factLabel: { fontSize: 11, color: COLORS.moss, marginTop: 1 },
  description: {
    fontSize: 14,
    lineHeight: 22,
    color: COLORS.charcoal,
  },

  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopStartRadius: 30,
    borderTopEndRadius: 30,
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: 34,
    shadowColor: COLORS.ink,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -6 },
    elevation: 12,
  },
  customize: {
    height: 42,
    borderRadius: 21,
    borderWidth: 1.4,
    borderColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  customizeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.forest,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 18,
  },
  priceLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.moss,
  },
  price: { fontSize: 26, fontWeight: '800', color: COLORS.ink },
  currency: { fontSize: 13, fontWeight: '600' },
  addButton: {
    flex: 1,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDone: { backgroundColor: COLORS.forest },
  addText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});