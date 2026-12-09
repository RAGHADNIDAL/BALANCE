import { Pressable, Text, View } from '../i18n/ui';
import { Image, StyleSheet } from 'react-native';

type MealCardProps = {
  name: string;
  description: string;
  image: any;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  price: number;
  onCustomize?: () => void;
  onAddToCart: () => void;
};

export default function MealCard({
  name,
  description,
  image,
  calories,
  protein,
  carbs,
  fat,
  price,
  onCustomize,
  onAddToCart,
}: MealCardProps) {
  return (
    <View style={styles.card}>
      {/* Meal image */}
      <Image
        source={image}
        style={styles.mealImage}
        resizeMode="contain"
      />

      {/* Meal information */}
      <View style={styles.content}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.description}>{description}</Text>

        {/* Nutrition facts */}
        <View style={styles.nutritionRow}>
          <View style={styles.nutritionItem}>
            <Text style={styles.nutritionValue}>{calories}</Text>
            <Text style={styles.nutritionLabel}>kcal</Text>
          </View>

          <View style={styles.nutritionItem}>
            <Text style={styles.nutritionValue}>{protein}g</Text>
            <Text style={styles.nutritionLabel}>Protein</Text>
          </View>

          <View style={styles.nutritionItem}>
            <Text style={styles.nutritionValue}>{carbs}g</Text>
            <Text style={styles.nutritionLabel}>Carbs</Text>
          </View>

          <View style={styles.nutritionItem}>
            <Text style={styles.nutritionValue}>{fat}g</Text>
            <Text style={styles.nutritionLabel}>Fat</Text>
          </View>
        </View>

        {/* Price */}
        <View style={styles.priceRow}>
          <Text style={styles.priceLabel}>Price</Text>
          <Text style={styles.price}>
            {price.toFixed(2)} JOD
          </Text>
        </View>

        
{/* Actions */}
<View style={styles.buttonRow}>
  {onCustomize && (
    <Pressable
      style={styles.customizeButton}
      onPress={onCustomize}
      accessibilityRole="button"
    >
      <Text style={styles.customizeText}>
        Customize
      </Text>
    </Pressable>
  )}

  <Pressable
    style={styles.cartButton}
    onPress={onAddToCart}
    accessibilityRole="button"
  >
    <Text style={styles.cartText}>
      + Add to Cart
    </Text>
  </Pressable>
</View>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E1E9DD',
    overflow: 'hidden',
    marginVertical: 12,
  },

  mealImage: {
    width: '100%',
    height: 190,
    backgroundColor: '#F1F5EF',
  },

  content: {
    padding: 16,
  },

  name: {
    fontSize: 19,
    fontWeight: '800',
    color: '#042217',
  },

  description: {
    fontSize: 12,
    color: '#64766B',
    marginTop: 6,
    marginBottom: 17,
  },

  nutritionRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 18,
  },

  nutritionItem: {
    flex: 1,
    backgroundColor: '#F1F5EF',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },

  nutritionValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#042217',
  },

  nutritionLabel: {
    fontSize: 10,
    color: '#64766B',
    marginTop: 4,
  },

  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },

  priceLabel: {
    fontSize: 12,
    color: '#64766B',
  },

  price: {
    fontSize: 19,
    fontWeight: '800',
    color: '#042217',
  },

  buttonRow: {
    flexDirection: 'row',
    gap: 9,
  },

  customizeButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#042217',
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: 'center',
  },

  customizeText: {
    color: '#042217',
    fontSize: 12,
    fontWeight: '700',
  },

  cartButton: {
    flex: 1,
    backgroundColor: '#042217',
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: 'center',
  },

  cartText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
