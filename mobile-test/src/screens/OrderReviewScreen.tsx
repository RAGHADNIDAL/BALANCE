import { Pressable, Text, View } from '../i18n/ui';
import * as Location from 'expo-location';
import { useState } from 'react';import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';

import ScreenHeader from '../components/ScreenHeader';
import { COLORS } from '../constants/colors';
import { DELIVERY_FEE, inJordan, money, type Coords } from '../constants/order';import { useCart } from '../context/CartContext';
import { cartToOrderLines, createOrder, type Order } from '../services/api';

export type DeliveryDetails = {
  fullName: string;
  phoneNumber: string;
  city: string;
  streetAddress: string;
  deliveryNotes: string;
  paymentMethod: 'cash' | 'card';
  // Set when the customer used "Use my current location"
  latitude?: number | null;
  longitude?: number | null;
};


type OrderReviewScreenProps = {
  onBack: () => void;
  // Called with the order the server created
  onPlaced: (order: Order) => void;
  deliveryDetails: DeliveryDetails;
};

export default function OrderReviewScreen({
  onBack,
  onPlaced,
  deliveryDetails,
}: OrderReviewScreenProps) {
  const { items, itemCount, subtotal } = useCart();
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const total = subtotal + DELIVERY_FEE;

  const handlePlaceOrder = async () => {
    if (placing || items.length === 0) {
      return;
    }

    setPlacing(true);
    setError(null);

    try {
      // The phone sends meals and quantities; the server works out the prices
      const note = [
        `Name: ${deliveryDetails.fullName}`,
        deliveryDetails.deliveryNotes,
      ]
        .filter(Boolean)
        .join(' | ')
        .slice(0, 300);
              // Exact location if we have it, otherwise look the address up
      let coords: Coords | null =
        deliveryDetails.latitude != null && deliveryDetails.longitude != null
          ? {
              latitude: deliveryDetails.latitude,
              longitude: deliveryDetails.longitude,
            }
          : null;

      if (!coords) {
        try {
          const found = await Location.geocodeAsync(
            `${deliveryDetails.streetAddress}, ${deliveryDetails.city}, Jordan`
          );
          if (found[0]) {
            coords = {
              latitude: found[0].latitude,
              longitude: found[0].longitude,
            };
          }
        } catch {
          // The map will show an approximate point instead
        }
      }

      if (coords && !inJordan(coords)) {
        coords = null;
      }

      const order = await createOrder({
        items: cartToOrderLines(items),
        payment_method: deliveryDetails.paymentMethod,
        delivery_address: `${deliveryDetails.streetAddress}, ${deliveryDetails.city}`,
                delivery_lat: coords?.latitude ?? null,
        delivery_lng: coords?.longitude ?? null,
        phone: deliveryDetails.phoneNumber,
        notes: note,
      });

      onPlaced(order);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not place your order. Please try again.'
      );
      setPlacing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Review order"
        onBack={onBack}
        backLabel="Back to checkout"
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Delivery */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.sectionTitle}>Delivering to</Text>
            <Pressable onPress={onBack} hitSlop={10}>
              <Text style={styles.edit}>Edit</Text>
            </Pressable>
          </View>

          <Text localize={false} style={styles.value}>{deliveryDetails.fullName}</Text>
          <Text localize={false} style={styles.line}>{deliveryDetails.phoneNumber}</Text>
          <Text localize={false} style={styles.line}>
            {deliveryDetails.streetAddress}, {deliveryDetails.city}
          </Text>
          {deliveryDetails.deliveryNotes ? (
            <Text localize={false} style={styles.note}>“{deliveryDetails.deliveryNotes}”</Text>
          ) : null}
        </View>

        {/* Meals */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Your meals</Text>

          {items.map((item) => (
            <View key={item.id} style={styles.itemRow}>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text localize={false} style={styles.line}>
                  Qty {item.quantity}
                  {item.customization.length > 0 ? ' · Customized' : ''}
                </Text>
              </View>
              <Text style={styles.itemPrice}>
                {money(item.price * item.quantity)}
              </Text>
            </View>
          ))}
        </View>

        {/* Payment */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment</Text>
          <Text localize={false} style={styles.value}>
            {deliveryDetails.paymentMethod === 'cash'
              ? 'Cash on delivery'
              : 'Credit / debit card (demo)'}
          </Text>
        </View>

        {/* Totals */}
        <View style={styles.card}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Items ({itemCount})</Text>
            <Text style={styles.summaryValue}>{money(subtotal)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Delivery fee</Text>
            <Text style={styles.summaryValue}>{money(DELIVERY_FEE)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.totalValue}>{money(total)}</Text>
          </View>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <Pressable
          style={[styles.button, placing && styles.buttonDisabled]}
          onPress={handlePlaceOrder}
          disabled={placing}
          accessibilityRole="button"
          accessibilityLabel="Place order"
        >
          {placing ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.buttonText}>
              Place order · {money(total)}
            </Text>
          )}
        </Pressable>

        <Text style={styles.footnote}>
          The final price is confirmed by our server when you place the order.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 50,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.sage,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    marginBottom: 12,
  },
  edit: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.forest,
    marginBottom: 12,
  },
  value: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  line: {
    fontSize: 12,
    color: COLORS.charcoal,
    marginTop: 4,
    lineHeight: 18,
  },
  note: {
    fontSize: 12,
    color: COLORS.moss,
    fontStyle: 'italic',
    marginTop: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  itemInfo: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
    marginStart: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.charcoal,
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.sage,
    marginBottom: 12,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  totalValue: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.ink,
  },
  errorBox: {
    backgroundColor: '#FBE9E4',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
  },
  errorText: {
    color: '#8A3B27',
    fontSize: 12,
    lineHeight: 18,
  },
  button: {
    backgroundColor: COLORS.ink,
    borderRadius: 28,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
  footnote: {
    textAlign: 'center',
    fontSize: 11,
    color: COLORS.moss,
    marginTop: 12,
    lineHeight: 17,
  },
});