import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import BalanceLogo from '../components/BalanceLogo';
import { useCart } from '../context/CartContext';

export type DeliveryDetails = {
  fullName: string;
  phoneNumber: string;
  city: string;
  streetAddress: string;
  deliveryNotes: string;
  paymentMethod: 'cash' | 'card';
};

type OrderReviewScreenProps = {
  onBack: () => void;
  onConfirm: () => void;
  deliveryDetails: DeliveryDetails;
};

export default function OrderReviewScreen({
  onBack,
  onConfirm,
  deliveryDetails,
}: OrderReviewScreenProps) {
  const { items, itemCount, subtotal } = useCart();

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Back to checkout"
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>

        <BalanceLogo size="small" showName />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>ONE LAST LOOK</Text>

        <Text style={styles.title}>
          Review Your Order
        </Text>

        <Text style={styles.subtitle}>
          Make sure everything looks right before confirming.
        </Text>

        {/* Delivery information */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Delivery Information
          </Text>

          <Text style={styles.label}>Full Name</Text>
          <Text style={styles.value}>
            {deliveryDetails.fullName}
          </Text>

          <Text style={styles.label}>Phone Number</Text>
          <Text style={styles.value}>
            {deliveryDetails.phoneNumber}
          </Text>

          <Text style={styles.label}>Address</Text>
          <Text style={styles.value}>
            {deliveryDetails.streetAddress},
            {' '}{deliveryDetails.city}
          </Text>

          {deliveryDetails.deliveryNotes.trim() !== '' && (
            <>
              <Text style={styles.label}>
                Delivery Notes
              </Text>
              <Text style={styles.value}>
                {deliveryDetails.deliveryNotes}
              </Text>
            </>
          )}
        </View>

        {/* Order items */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Your Meals
          </Text>

          {items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>
                  {item.name}
                </Text>
                <Text style={styles.itemQuantity}>
                  Qty: {item.quantity}
                  {item.customization.length > 0
                    ? ' • Customized'
                    : ''}
                </Text>
              </View>

              <Text style={styles.itemPrice}>
                {(item.price * item.quantity).toFixed(2)} JOD
              </Text>
            </View>
          ))}
        </View>

        {/* Payment information */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Payment Method
          </Text>

          <Text style={styles.value}>
            {deliveryDetails.paymentMethod === 'cash'
              ? 'Cash on Delivery'
              : 'Credit / Debit Card'}
          </Text>
        </View>

        {/* Summary */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Order Summary
          </Text>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Items ({itemCount})
            </Text>
            <Text style={styles.summaryValue}>
              {subtotal.toFixed(2)} JOD
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              Delivery Fee
            </Text>
            <Text style={styles.summaryLabel}>
              Not calculated
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>
              Total before delivery
            </Text>
            <Text style={styles.totalValue}>
              {subtotal.toFixed(2)} JOD
            </Text>
          </View>
        </View>

{/* Confirm demo order */}
<Pressable
  style={styles.confirmButton}
  onPress={onConfirm}
  accessibilityRole="button"
  accessibilityLabel="Confirm demo order"
>
  <Text style={styles.confirmButtonText}>
    Confirm Order (Demo) →
  </Text>
</Pressable>

        {/* Preview notice */}
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            This is an order review preview.
            No real order will be placed or charged.
          </Text>
        </View>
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
    marginRight: 14,
  },
  backArrow: {
    fontSize: 31,
    color: '#042217',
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
    fontSize: 32,
    color: '#042217',
  },
  subtitle: {
    fontSize: 14,
    color: '#64766B',
    marginTop: 10,
    marginBottom: 25,
    lineHeight: 21,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E1E9DD',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 17,
    color: '#042217',
    fontWeight: '800',
    marginBottom: 17,
  },
  label: {
    fontSize: 11,
    color: '#718477',
    marginBottom: 4,
  },
  value: {
    fontSize: 14,
    color: '#042217',
    fontWeight: '600',
    marginBottom: 16,
    lineHeight: 21,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#042217',
  },
  itemQuantity: {
    color: '#718477',
    fontSize: 12,
    marginTop: 5,
  },
  itemPrice: {
    fontSize: 13,
    color: '#042217',
    fontWeight: '700',
    marginLeft: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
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
  divider: {
    height: 1,
    backgroundColor: '#E4EBE1',
    marginVertical: 5,
    marginBottom: 17,
  },
  totalLabel: {
    fontSize: 13,
    color: '#042217',
    fontWeight: '800',
  },
  totalValue: {
    fontSize: 16,
    color: '#042217',
    fontWeight: '800',
  },
  notice: {
    backgroundColor: '#E2ECE1',
    borderRadius: 17,
    padding: 18,
  },
  noticeText: {
    color: '#376148',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 20,
  },
  
confirmButton: {
  backgroundColor: '#042217',
  borderRadius: 26,
  paddingVertical: 18,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 8,
  marginBottom: 15,
},

confirmButtonText: {
  color: '#FFFFFF',
  fontSize: 15,
  fontWeight: '800',
},

});
