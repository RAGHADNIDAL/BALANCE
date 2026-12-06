import type { Product } from '../services/api';

// The sections of the meals page, in display order.
// To rename a tab, change only its `label`.
export type MealTabKey =
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'sweet'
  | 'salad';

// `short` is the small name under the tab icon
export const MEAL_TABS: {
  key: MealTabKey;
  label: string;
  short: string;
}[] = [
  { key: 'breakfast', label: 'Breakfast', short: 'Breakfast' },
  { key: 'lunch', label: 'Lunch', short: 'Lunch' },
  { key: 'dinner', label: 'Dinner', short: 'Dinner' },
  { key: 'sweet', label: 'Sweets & Snacks', short: 'Sweets' },
  { key: 'salad', label: 'Salad', short: 'Salad' },
];

// meal_type values that belong to a tab (snack is merged with sweet)
const TAB_BY_MEAL_TYPE: Record<string, MealTabKey> = {
  breakfast: 'breakfast',
  lunch: 'lunch',
  dinner: 'dinner',
  sweet: 'sweet',
  snack: 'sweet',
  dessert: 'sweet',
  salad: 'salad',
};

// Used only when a product has no meal_type yet
const TAB_BY_CATEGORY: Record<string, MealTabKey> = {
  'breakfast-lunchbox': 'breakfast',
  'healthy-desserts': 'sweet',
  'salads-bowls': 'salad',
};

// Every product belongs to exactly ONE tab (no duplicates).
// meal_type from the database wins; the category is the fallback.
export function productTab(product: Product): MealTabKey | null {
  const mealType = (product.meal_type ?? '').toLowerCase();
  return (
    TAB_BY_MEAL_TYPE[mealType] ??
    TAB_BY_CATEGORY[product.category_slug ?? ''] ??
    null
  );
}