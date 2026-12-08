import { Pressable, Text, View } from '../i18n/ui';
import { Image, ScrollView, StyleSheet } from 'react-native';
 import CartIcon from '../components/CartIcon';
import BalanceLogo from '../components/BalanceLogo';
import { useCart } from '../context/CartContext';
import { getProductImageUrl } from '../services/api';
 
type CartScreenProps = {
  onBack: () => void;
  onCheckout: () => void;
};
 
export default function CartScreen({
  onBack,
  onCheckout,
}: CartScreenProps) {
  const {
    items,
    itemCount,
    subtotal,
    increaseQuantity,
    decreaseQuantity,
    removeItem,
  } = useCart();
 
  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Back to chat"
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>
 
        <BalanceLogo size="small" showName />
      </View>
 
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>YOUR SELECTIONS</Text>
        <Text style={styles.title}>My Cart</Text>
        <Text style={styles.subtitle}>
          Your meals, your choices.
        </Text>
 
        {/* Empty cart state */}
        {items.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
  <CartIcon size={54} color="#042217" />
</View>
            <Text style={styles.emptyTitle}>
              Your cart is empty
            </Text>
            <Text style={styles.emptyText}>
              Explore meals with BALANCE AI and add
              something delicious.
            </Text>
 
            <Pressable
              onPress={onBack}
              style={styles.exploreButton}
            >
              <Text style={styles.exploreText}>
                Explore Meals →
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.itemCount}>
              {itemCount} {itemCount === 1 ? 'item' : 'items'} in your cart
            </Text>
 
            {/* Cart items */}
            {items.map((item) => (
              <View key={item.id} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  
<View style={styles.mealIcon}>
  {getProductImageUrl(item.imageUrl ?? null) ? (
    <Image
      source={{ uri: getProductImageUrl(item.imageUrl ?? null)! }}
      style={styles.mealImage}
      resizeMode="contain"
      accessibilityLabel={item.name}
    />
  ) : item.mealId === 'chicken-power-bowl' ? (
    <Image
      source={require('../../assets/Chicken.png')}
      style={styles.mealImage}
      resizeMode="contain"
      accessibilityLabel={item.name}
    />
  ) : (
    <Text style={styles.mealEmoji}>🍽️</Text>
  )}
</View>
 
 
                  <View style={styles.itemInfo}>
                    <Text style={styles.itemName}>
                      {item.name}
                    </Text>
 
                    <Text style={styles.itemDescription}>
                      {item.customization.length > 0
                        ? 'Customized meal'
                        : 'Regular meal'}
                    </Text>
 
                    <Text style={styles.itemPrice}>
                      {item.price.toFixed(2)} JOD
                    </Text>
                  </View>
                </View>
 
                {/* Display saved ingredient choices */}
                {item.customization.length > 0 && (
                  <View style={styles.customizationBox}>
                    <Text style={styles.customizationTitle}>
                      Your customization
                    </Text>
 
                    {item.customization.map((ingredient) => (
                      <Text
                        key={ingredient.id}
                        style={styles.customizationText}
                      >
                        {ingredient.name ?? ingredient.id}: {' '}
                        {ingredient.included
                          ? `${ingredient.grams} g`
                          : 'Removed'}
                      </Text>
                    ))}
                  </View>
                )}
 
                {/* Quantity controls */}
                <View style={styles.itemBottom}>
                  <View style={styles.quantityRow}>
                    <Pressable
                      onPress={() =>
                        decreaseQuantity(item.id)
                      }
                      disabled={item.quantity <= 1}
                      style={[
                        styles.quantityButton,
                        item.quantity <= 1 &&
                          styles.disabledButton,
                      ]}
                    >
                      <Text style={styles.quantitySymbol}>−</Text>
                    </Pressable>
 
                    <Text style={styles.quantityText}>
                      {item.quantity}
                    </Text>
 
                    <Pressable
                      onPress={() =>
                        increaseQuantity(item.id)
                      }
                      style={styles.quantityButton}
                    >
                      <Text style={styles.quantitySymbol}>+</Text>
                    </Pressable>
                  </View>
 
                  <Pressable
                    onPress={() => removeItem(item.id)}
                  >
                    <Text style={styles.removeText}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
 
                <View style={styles.line} />
 
                <View style={styles.lineTotalRow}>
                  <Text style={styles.lineTotalLabel}>
                    Item total
                  </Text>
                  <Text style={styles.lineTotalValue}>
                    {(item.price * item.quantity).toFixed(2)} JOD
                  </Text>
                </View>
              </View>
            ))}
 
            {/* Order summary */}
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>
                Order Summary
              </Text>
 
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Subtotal
                </Text>
                <Text style={styles.summaryValue}>
                  {subtotal.toFixed(2)} JOD
                </Text>
              </View>
 
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Delivery
                </Text>
                <Text style={styles.summaryLabel}>
                  Calculated later
                </Text>
              </View>
 
              <View style={styles.line} />
 
              <View style={styles.summaryRow}>
                <Text style={styles.totalLabel}>
                  Total before delivery
                </Text>
                <Text style={styles.totalValue}>
                  {subtotal.toFixed(2)} JOD
                </Text>
              </View>
            </View>
            
{/* Proceed to checkout */}
<Pressable
  style={styles.checkoutPreview}
  onPress={onCheckout}
  accessibilityRole="button"
  accessibilityLabel="Proceed to checkout"
>
  <Text style={styles.checkoutText}>
    Proceed to Checkout →
  </Text>
</Pressable>
 
          </>
        )}
      </ScrollView>
    </View>
  );
}
 
const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F2',
  },
  header: {
    paddingHorizontal: 22,
    paddingTop: 60,
    paddingBottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#DFE8DC',
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 14,
  },
  backArrow: {
    fontSize: 31,
    lineHeight: 36,
    color: '#042217',
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 50,
  },
  eyebrow: {
    color: '#718977',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 10,
  },
  title: {
    fontFamily: 'Georgia',
    fontSize: 36,
    color: '#042217',
  },
  subtitle: {
    color: '#64766B',
    fontSize: 14,
    marginTop: 9,
    marginBottom: 24,
  },
  itemCount: {
    color: '#526B59',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 14,
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E1E9DD',
    padding: 24,
    alignItems: 'center',
    marginTop: 20,
  },
   emptyIcon: {
   marginBottom: 15,
  },  
  emptyTitle: {
    color: '#042217',
    fontSize: 21,
    fontWeight: '800',
  },
  emptyText: {
    color: '#64766B',
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 22,
  },
  exploreButton: {
    backgroundColor: '#042217',
    borderRadius: 25,
    paddingHorizontal: 25,
    paddingVertical: 15,
  },
  exploreText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 23,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E1E9DD',
    marginBottom: 16,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mealIcon: {
    width: 64,
    height: 64,
    borderRadius: 18,
    backgroundColor: '#F1F5EF',
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: 13,
  },
  mealEmoji: {
    fontSize: 30,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    color: '#042217',
    fontSize: 16,
    fontWeight: '800',
  },
  itemDescription: {
    color: '#64766B',
    fontSize: 12,
    marginTop: 6,
  },
  itemPrice: {
    color: '#042217',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 8,
  },
  customizationBox: {
    backgroundColor: '#F1F5EF',
    padding: 13,
    borderRadius: 14,
    marginTop: 15,
  },
  customizationTitle: {
    color: '#042217',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 7,
  },
  customizationText: {
    color: '#4F6757',
    fontSize: 11,
    lineHeight: 19,
    textTransform: 'capitalize',
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 19,
  },
  quantityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  quantityButton: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.4,
  },
  quantitySymbol: {
    fontSize: 20,
    color: '#042217',
  },
  quantityText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#042217',
  },
  removeText: {
    color: '#A35D50',
    fontSize: 12,
    fontWeight: '700',
  },
  line: {
    height: 1,
    backgroundColor: '#E4EBE1',
    marginVertical: 16,
  },
  lineTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lineTotalLabel: {
    color: '#718477',
    fontSize: 12,
  },
  lineTotalValue: {
    color: '#042217',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: '#E1E9DD',
    marginTop: 6,
  },
  summaryTitle: {
    color: '#042217',
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 20,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryLabel: {
    color: '#64766B',
    fontSize: 12,
  },
  summaryValue: {
    color: '#042217',
    fontSize: 13,
    fontWeight: '700',
  },
  totalLabel: {
    color: '#042217',
    fontSize: 13,
    fontWeight: '800',
  },
  totalValue: {
    color: '#042217',
    fontSize: 16,
    fontWeight: '800',
  },
  checkoutPreview: {
    backgroundColor: '#E2ECE1',
    borderRadius: 28,
    paddingVertical: 17,
    alignItems: 'center',
    marginTop: 21,
  },
  checkoutText: {
    color: '#376148',
    fontWeight: '700',
    fontSize: 13,
  },
  mealImage: {
  width: 64,
  height: 64,
},
});
 
