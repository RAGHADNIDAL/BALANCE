import { Pressable, Text, View } from '../i18n/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import BalanceLogo from '../components/BalanceLogo';
import CartIcon from '../components/CartIcon';
import MealIcon from '../components/MealIcon';
import MealGridCard from '../components/MealGridCard';
import MealDetailModal from '../components/MealDetailModal';
import FloatingAssistantButton from '../components/FloatingAssistantButton';
import { type CustomMealToCart } from '../components/CustomizeMealSheet';
import { useCart } from '../context/CartContext';
import { COLORS } from '../constants/colors';
import {
  MEAL_TABS,
  productTab,
  type MealTabKey,
} from '../constants/mealTabs';
import {
  getProducts,
  getProductImageUrl,
  type Product,
} from '../services/api';

const SIDE = 20; // screen side padding
const GAP = 14; // gap between the two columns

type Props = {
  onBack: () => void;
  onOpenAssistant: () => void;
  onOpenCart: () => void;
};

export default function ProductsScreen({
  onBack,
  onOpenAssistant,
  onOpenCart,
}: Props) {
  const { width } = useWindowDimensions();
  const { addItem, itemCount } = useCart();
  const cardWidth = (width - SIDE * 2 - GAP) / 2;

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<MealTabKey>('breakfast');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [addedId, setAddedId] = useState<number | null>(null);
  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    getProducts()
      .then((list) => {
        if (cancelled) return;
        setProducts(list.filter((p) => p.is_available));
        // open the first tab that has meals
        const first = MEAL_TABS.find((t) =>
          list.some((p) => p.is_available && productTab(p) === t.key)
        );
        if (first) setTab(first.key);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load the meals.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () => () => {
      if (addedTimer.current) clearTimeout(addedTimer.current);
    },
    []
  );

  const visible = useMemo(
    () => products.filter((p) => productTab(p) === tab),
    [products, tab]
  );
  const detail = products.find((p) => p.id === detailId) ?? null;
  const tabLabel = MEAL_TABS.find((t) => t.key === tab)?.label ?? '';

  const addPlain = (p: Product) => {
    addItem({
      mealId: `product-${p.id}`,
      name: p.name,
      price: Number(p.price),
      customization: [],
      imageUrl: getProductImageUrl(p.image_url),
    });
    // show a check mark for a moment
    setAddedId(p.id);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAddedId(null), 1300);
  };

  const addCustom = (meal: CustomMealToCart) => {
    addItem({
      mealId: `product-${meal.productId}`,
      name: meal.isCustomized ? `${meal.name} (Custom)` : meal.name,
      price: meal.price,
      imageUrl: meal.imageUrl,
      customization: meal.isCustomized ? meal.customization : [],
    });
    // the meal page stays open: show "Added" on its button
    setAddedId(meal.productId);
    if (addedTimer.current) clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAddedId(null), 1300);
  };

  return (
    <View style={styles.screen}>
      {/* soft background shapes */}
      <View pointerEvents="none" style={styles.blobTop} />
      <View pointerEvents="none" style={styles.blobBottom} />

      {/* header */}
      <View style={styles.header}>
        <Pressable style={styles.roundButton} onPress={onBack}>
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <BalanceLogo size="small" />
        <Pressable
          style={styles.roundButton}
          onPress={onOpenCart}
          accessibilityLabel="Open cart"
        >
          <CartIcon size={22} color={COLORS.ink} />
          {itemCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{itemCount}</Text>
            </View>
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* greeting */}
        <View style={styles.greeting}>
          <Text style={styles.hello}>Hey there</Text>
          <Text style={styles.question}>What would you like today?</Text>
        </View>

        {/* category icons */}
        <View style={styles.tabs}>
          {MEAL_TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable
                key={t.key}
                style={styles.tab}
                onPress={() => setTab(t.key)}
                accessibilityLabel={t.label}
              >
                <View
                  style={[styles.tabIcon, active && styles.tabIconActive]}
                >
                  <MealIcon
                    name={t.key}
                    size={26}
                    color={active ? COLORS.cream : COLORS.forest}
                  />
                </View>
                <Text
                  style={[styles.tabLabel, active && styles.tabLabelActive]}
                  numberOfLines={1}
                >
                  {t.short}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* meals */}
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={COLORS.forest} />
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.emptyText}>{error}</Text>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.emptyTitle}>Coming soon</Text>
            <Text style={styles.emptyText}>
              New meals are on their way to this section.
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {visible.map((p) => (
              <MealGridCard
                key={p.id}
                product={p}
                width={cardWidth}
                added={addedId === p.id}
                onPress={() => setDetailId(p.id)}
                onAdd={() => addPlain(p)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      <MealDetailModal
        product={detail}
        categoryLabel={tabLabel.toUpperCase()}
        added={detail !== null && addedId === detail.id}
        onClose={() => setDetailId(null)}
        onAdd={addPlain}
        onAddCustom={addCustom}
      />

      <FloatingAssistantButton onPress={onOpenAssistant} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingTop: 56,
  },
  blobTop: {
    position: 'absolute',
    top: -120,
    right: -110,
    width: 310,
    height: 310,
    borderRadius: 155,
    backgroundColor: COLORS.cream,
    opacity: 0.5,
  },
  blobBottom: {
    position: 'absolute',
    bottom: 60,
    left: -140,
    width: 290,
    height: 290,
    borderRadius: 145,
    backgroundColor: COLORS.moss,
    opacity: 0.14,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    paddingBottom: 12,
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
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: COLORS.forest,
    borderWidth: 2,
    borderColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },

  content: { paddingBottom: 140 },

  greeting: { paddingHorizontal: SIDE, marginTop: 6 },
  hello: { fontSize: 14, color: COLORS.moss, fontWeight: '600' },
  question: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    color: COLORS.ink,
    marginTop: 2,
  },

  tabs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SIDE,
    marginTop: 20,
    marginBottom: 22,
  },
  tab: { width: 62, alignItems: 'center' },
  tabIcon: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconActive: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  tabLabel: { fontSize: 12, color: COLORS.moss, marginTop: 7 },
  tabLabelActive: { color: COLORS.ink, fontWeight: '800' },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    paddingHorizontal: SIDE,
  },

  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 70,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.charcoal,
    marginTop: 6,
    textAlign: 'center',
  },
});