import { Pressable, Text, View } from '../i18n/ui';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { COLORS } from '../constants/colors';
import {
  customizeMeal,
  getMealCustomization,
  type MealCustomization,
  type MealTotals,
} from '../services/api';
import type { CustomizedIngredient } from './MealCustomizationCard';
 
export type CustomMealToCart = {
  productId: number;
  name: string;
  price: number;
  isCustomized: boolean;
  customization: CustomizedIngredient[];
  imageUrl: string | null;
};
 
type Props = {
  // null = sheet closed
  productId: number | null;
  onClose: () => void;
  onAddToCart: (meal: CustomMealToCart) => void;
};
 
function CustomizeMealSession({
  productId,
  onClose,
  onAddToCart,
}: Props) {
  const [meal, setMeal] = useState<MealCustomization | null>(null);
  const [portions, setPortions] = useState<Record<number, number>>({});
  const [totals, setTotals] = useState<MealTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
 
  // Ignore answers of old requests when the customer taps quickly
  const requestCounter = useRef(0);
 
  // Load the meal each time the sheet opens
  useEffect(() => {
    if (productId === null) return;
 
    let cancelled = false;
 
    getMealCustomization(productId)
      .then((data) => {
        if (cancelled) return;
        const defaults: Record<number, number> = {};
        data.ingredients.forEach((item) => {
          defaults[item.ingredient_id] = item.default_portions;
        });
        setMeal(data);
        setPortions(defaults);
        setTotals(data.totals);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load ingredients. Please try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
 
    return () => {
      cancelled = true;
      requestCounter.current += 1;
    };
  }, [productId]);
 
  // Ask the server for the new numbers after every change
  const recalculate = (next: Record<number, number>) => {
    if (productId === null) return;
    const ticket = ++requestCounter.current;
 
    customizeMeal(productId, next)
      .then((result) => {
        if (ticket !== requestCounter.current) return;
        setTotals(result.totals);
        setError('');
      })
      .catch(() => {
        if (ticket !== requestCounter.current) return;
        setError('Could not calculate nutrition. Check your connection.');
      });
  };
 
  const changePortions = (ingredientId: number, delta: number) => {
    if (!meal) return;
    const rule = meal.ingredients.find(
      (item) => item.ingredient_id === ingredientId
    );
    if (!rule) return;
 
    const current = portions[ingredientId] ?? rule.default_portions;
    const nextValue = Math.min(
      rule.max_portions,
      Math.max(rule.min_portions, current + delta)
    );
    if (nextValue === current) return;
 
    const next = { ...portions, [ingredientId]: nextValue };
    setPortions(next);
    recalculate(next);
  };
 
  const reset = () => {
    if (!meal) return;
    const defaults: Record<number, number> = {};
    meal.ingredients.forEach((item) => {
      defaults[item.ingredient_id] = item.default_portions;
    });
    setPortions(defaults);
    recalculate(defaults);
  };
 
  const isCustomized = meal
    ? meal.ingredients.some(
        (item) =>
          (portions[item.ingredient_id] ?? item.default_portions) !==
          item.default_portions
      )
    : false;
 
  const addToCart = () => {
    if (!meal || !totals) return;
 
    onAddToCart({
      productId: meal.product.id,
      name: meal.product.name,
      price: totals.price,
      imageUrl: meal.product.image_url,
      isCustomized,
      customization: meal.ingredients.map((item) => {
        const count = portions[item.ingredient_id] ?? item.default_portions;
        return {
          id: String(item.ingredient_id),
          name: item.name,
          grams: count * item.portion_g,
          included: count > 0,
          portions: count,
        };
      }),
    });
  };
 
  return (
    <Modal
      visible={productId !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropTouch} onPress={onClose} />
 
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title} numberOfLines={2}>
                {meal?.product.name ?? 'Customize meal'}
              </Text>
              <Text style={styles.subtitle}>
                Adjust each ingredient to update nutrition and price
              </Text>
            </View>
            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeText}>✕</Text>
            </Pressable>
          </View>
 
          {loading && (
            <ActivityIndicator
              style={styles.loader}
              color={COLORS.primary}
            />
          )}
 
          {error !== '' && <Text style={styles.error}>{error}</Text>}
 
          {meal && (
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
            >
              {meal.ingredients.map((item) => {
                const count =
                  portions[item.ingredient_id] ?? item.default_portions;
                const removed = count === 0;
                const diff = count - item.default_portions;
                const priceDiff = diff * item.price_per_portion;
 
                return (
                  <View key={item.ingredient_id} style={styles.row}>
                    <View style={styles.rowInfo}>
                      <Text
                        style={[
                          styles.ingredientName,
                          removed && styles.removedText,
                        ]}
                      >
                        {item.name}
                      </Text>
                      <Text style={styles.ingredientMeta}>
                        {removed
                          ? 'Removed'
                          : `${count * item.portion_g} g`}
                        {priceDiff !== 0
                          ? `  ·  ${priceDiff > 0 ? '+' : '-'}${Math.abs(
                              priceDiff
                            ).toFixed(2)} JOD`
                          : ''}
                      </Text>
                    </View>
 
                    <View style={styles.stepper}>
                      <Pressable
                        style={[
                          styles.stepButton,
                          count <= item.min_portions &&
                            styles.stepDisabled,
                        ]}
                        disabled={count <= item.min_portions}
                        onPress={() =>
                          changePortions(item.ingredient_id, -1)
                        }
                      >
                        <Text style={styles.stepText}>−</Text>
                      </Pressable>
 
                      <Text style={styles.count}>{count}</Text>
 
                      <Pressable
                        style={[
                          styles.stepButton,
                          count >= item.max_portions &&
                            styles.stepDisabled,
                        ]}
                        disabled={count >= item.max_portions}
                        onPress={() =>
                          changePortions(item.ingredient_id, 1)
                        }
                      >
                        <Text style={styles.stepText}>+</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
 
          {totals && (
            <View style={styles.footer}>
              <View style={styles.totalsRow}>
                <Total label="Calories" value={`${totals.calories}`} />
                <Total label="Protein" value={`${totals.protein_g}g`} />
                <Total label="Carbs" value={`${totals.carbs_g}g`} />
                <Total label="Fat" value={`${totals.fat_g}g`} />
                <Total label="Weight" value={`${totals.serving_size_g}g`} />
              </View>
 
              <View style={styles.actions}>
                <Pressable
                  style={[
                    styles.resetButton,
                    !isCustomized && styles.stepDisabled,
                  ]}
                  disabled={!isCustomized}
                  onPress={reset}
                >
                  <Text style={styles.resetText}>Reset</Text>
                </Pressable>
 
                <Pressable style={styles.addButton} onPress={addToCart}>
                  <Text style={styles.addText}>
                    Add to cart · {totals.price.toFixed(2)} JOD
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
 
function Total({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.totalBox}>
      <Text
        style={styles.totalValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Text>
      <Text style={styles.totalLabel}>{label}</Text>
    </View>
  );
}
 
const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(4, 34, 23, 0.45)',
  },
  backdropTouch: {
    flex: 1,
  },
  sheet: {
    maxHeight: '88%',
    backgroundColor: COLORS.background,
    borderTopStartRadius: 28,
    borderTopEndRadius: 28,
    paddingTop: 18,
    paddingBottom: 28,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 20,
    marginBottom: 8,
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primary,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  loader: {
    marginVertical: 40,
  },
  error: {
    marginHorizontal: 20,
    marginBottom: 8,
    color: '#B3261E',
    fontSize: 13,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 8,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  rowInfo: {
    flex: 1,
    minWidth: 0,
  },
  ingredientName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primary,
  },
  removedText: {
    textDecorationLine: 'line-through',
    color: COLORS.textSecondary,
  },
  ingredientMeta: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDisabled: {
    opacity: 0.25,
  },
  stepText: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  count: {
    minWidth: 18,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.primary,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.sage,
    gap: 14,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  totalBox: {
    flex: 1,
    backgroundColor: COLORS.sage,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  totalValue: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },
  totalLabel: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  resetButton: {
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primary,
  },
  addButton: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  addText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});

export default function CustomizeMealSheet(props: Props) {
  if (props.productId === null) return null;
  return <CustomizeMealSession key={props.productId} {...props} />;
}
