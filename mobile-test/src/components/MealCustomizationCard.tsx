import { Pressable, Text, View } from '../i18n/ui';

import { useState } from 'react';
import { StyleSheet } from 'react-native';

// Ingredient data supplied by the parent component
export type MealIngredient = {
  id: string;
  name: string;
  grams: number;
  minGrams: number;
  maxGrams: number;
  stepGrams: number;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  removable?: boolean;
};

export type CustomizedIngredient = {
   id: string;
  // Display metadata only; requests continue to use ingredient IDs.
  name?: string;
  grams: number;
  included: boolean;
  // Number of portions (the server prices the order from this)
  portions?: number;
};

type Props = {
  mealName: string;
  ingredients: MealIngredient[];
  onApply: (items: CustomizedIngredient[]) => void;
  onAddToCart: (items: CustomizedIngredient[]) => void;
};

export default function MealCustomizationCard({
  mealName,
  ingredients,
  onApply,
  onAddToCart,
}: Props) {
  const [items, setItems] = useState<CustomizedIngredient[]>(
    () =>
      ingredients.map((ingredient) => ({
        id: ingredient.id,
        name: ingredient.name,
        grams: ingredient.grams,
        included: true,
      }))
  );

  // Update the selected quantity safely
  const changeQuantity = (id: string, direction: number) => {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;

        const ingredient = ingredients.find(
          (entry) => entry.id === id
        );

        if (!ingredient) return item;

        const nextGrams =
          item.grams + direction * ingredient.stepGrams;

        return {
          ...item,
          grams: Math.max(
            ingredient.minGrams,
            Math.min(ingredient.maxGrams, nextGrams)
          ),
        };
      })
    );
  };

  // Toggle an optional ingredient
  const toggleIngredient = (id: string) => {
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? { ...item, included: !item.included }
          : item
      )
    );
  };

  // Calculate estimated nutrition from ingredient data
  const nutrition = ingredients.reduce(
    (total, ingredient) => {
      const selected = items.find(
        (item) => item.id === ingredient.id
      );

      if (!selected?.included) return total;

      const factor = selected.grams / 100;

      return {
        calories:
          total.calories +
          ingredient.caloriesPer100g * factor,
        protein:
          total.protein +
          ingredient.proteinPer100g * factor,
        carbs:
          total.carbs +
          ingredient.carbsPer100g * factor,
        fat:
          total.fat +
          ingredient.fatPer100g * factor,
      };
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>
        ✦ AI2UI MEAL CUSTOMIZATION
      </Text>

      <Text style={styles.title}>
        Make it yours.
      </Text>

      <Text style={styles.subtitle}>
        Customize {mealName} to suit your preferences.
      </Text>

      {/* Editable ingredient list */}
      {ingredients.map((ingredient) => {
        const selected = items.find(
          (item) => item.id === ingredient.id
        );

        if (!selected) return null;

        const included = selected.included;

        return (
          <View
            key={ingredient.id}
            style={styles.ingredientRow}
          >
            <View style={styles.ingredientHeader}>
              <View style={styles.ingredientInfo}>
                <Text style={styles.ingredientName}>
                  {ingredient.name}
                </Text>

                <Text style={styles.ingredientAmount}>
                  {included
                    ? `${selected.grams} g`
                    : 'Removed'}
                </Text>
              </View>

              {ingredient.removable && (
                <Pressable
                  onPress={() =>
                    toggleIngredient(ingredient.id)
                  }
                  style={[
                    styles.toggleButton,
                    !included && styles.removedButton,
                  ]}
                >
                  <Text style={styles.toggleText}>
                    {included ? 'Remove' : 'Restore'}
                  </Text>
                </Pressable>
              )}
            </View>

            {included && (
              <View style={styles.quantityControls}>
                <Pressable
                  onPress={() =>
                    changeQuantity(ingredient.id, -1)
                  }
                  disabled={
                    selected.grams <= ingredient.minGrams
                  }
                  style={styles.quantityButton}
                >
                  <Text style={styles.quantitySymbol}>−</Text>
                </Pressable>

                <Text style={styles.quantityValue}>
                  {selected.grams} g
                </Text>

                <Pressable
                  onPress={() =>
                    changeQuantity(ingredient.id, 1)
                  }
                  disabled={
                    selected.grams >= ingredient.maxGrams
                  }
                  style={styles.quantityButton}
                >
                  <Text style={styles.quantitySymbol}>+</Text>
                </Pressable>
              </View>
            )}
          </View>
        );
      })}

      {/* Nutrition preview */}
      <View style={styles.nutritionBox}>
        <Text style={styles.nutritionHeading}>
          Updated nutrition
        </Text>

        <Text style={styles.estimateNote}>
          Estimates based on provided ingredient data
        </Text>

        <View style={styles.nutritionRow}>
          {[
            {
              value: Math.round(nutrition.calories),
              label: 'kcal',
            },
            {
              value: `${nutrition.protein.toFixed(1)}g`,
              label: 'Protein',
            },
            {
              value: `${nutrition.carbs.toFixed(1)}g`,
              label: 'Carbs',
            },
            {
              value: `${nutrition.fat.toFixed(1)}g`,
              label: 'Fat',
            },
          ].map((value) => (
            <View
              key={value.label}
              style={styles.nutritionItem}
            >
              <Text style={styles.nutritionValue}>
                {value.value}
              </Text>
              <Text style={styles.nutritionLabel}>
                {value.label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* Actions */}
      <Pressable
        style={styles.applyButton}
        onPress={() => onApply(items)}
      >
        <Text style={styles.applyText}>
          Apply Changes
        </Text>
      </Pressable>

      <Pressable
        style={styles.cartButton}
        onPress={() => onAddToCart(items)}
      >
        <Text style={styles.cartText}>
          Save Meal & Add to Cart →
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E1E9DD',
    padding: 16,
    marginVertical: 10,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    color: '#62836C',
    letterSpacing: 1,
    marginBottom: 10,
  },
  title: {
    fontFamily: 'Georgia',
    fontSize: 26,
    color: '#042217',
  },
  subtitle: {
    fontSize: 12,
    color: '#64766B',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 18,
  },
  ingredientRow: {
    borderTopWidth: 1,
    borderTopColor: '#E7EDE5',
    paddingVertical: 15,
  },
  ingredientHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  ingredientInfo: {
    flex: 1,
  },
  ingredientName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#042217',
  },
  ingredientAmount: {
    fontSize: 12,
    color: '#718477',
    marginTop: 5,
  },
  toggleButton: {
    backgroundColor: '#E2ECE1',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  removedButton: {
    backgroundColor: '#F3E8E3',
  },
  toggleText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#365C42',
  },
  quantityControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  quantityButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#E8F0E5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantitySymbol: {
    fontSize: 21,
    color: '#042217',
  },
  quantityValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#042217',
  },
  nutritionBox: {
    backgroundColor: '#F1F5EF',
    borderRadius: 17,
    padding: 13,
    marginTop: 8,
    marginBottom: 16,
  },
  nutritionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#042217',
  },
  estimateNote: {
    fontSize: 10,
    color: '#718477',
    marginTop: 5,
    marginBottom: 13,
  },
  nutritionRow: {
    flexDirection: 'row',
    gap: 4,
  },
  nutritionItem: {
    flex: 1,
    alignItems: 'center',
  },
  nutritionValue: {
    fontSize: 12,
    fontWeight: '800',
    color: '#042217',
  },
  nutritionLabel: {
    fontSize: 9,
    color: '#64766B',
    marginTop: 5,
  },
  applyButton: {
    borderWidth: 1,
    borderColor: '#042217',
    borderRadius: 26,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  applyText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#042217',
  },
  cartButton: {
    backgroundColor: '#042217',
    borderRadius: 26,
    paddingVertical: 15,
    alignItems: 'center',
  },
  cartText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
