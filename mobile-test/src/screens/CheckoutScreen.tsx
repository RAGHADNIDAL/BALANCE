import { Alert, Pressable, Text, TextInput, View } from '../i18n/ui';
import * as Location from 'expo-location';
import { useState } from 'react';import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
} from 'react-native';

import ScreenHeader from '../components/ScreenHeader';
import { COLORS } from '../constants/colors';
import { DELIVERY_FEE, inJordan, money, type Coords } from '../constants/order';import { useCart } from '../context/CartContext';
import { getProductImageUrl } from '../services/api';
import type { DeliveryDetails } from './OrderReviewScreen';

type CheckoutScreenProps = {
  onBack: () => void;
  onReview: (details: DeliveryDetails) => void;
  initialDetails?: DeliveryDetails | null;
};

export default function CheckoutScreen({
  onBack,
  onReview,
  initialDetails,
}: CheckoutScreenProps) {
  const { items, itemCount, subtotal } = useCart();

  const [fullName, setFullName] = useState(initialDetails?.fullName ?? '');
  const [phoneNumber, setPhoneNumber] = useState(
    initialDetails?.phoneNumber ?? ''
  );
  const [city, setCity] = useState(initialDetails?.city ?? '');
  const [streetAddress, setStreetAddress] = useState(
    initialDetails?.streetAddress ?? ''
  );
  const [deliveryNotes, setDeliveryNotes] = useState(
    initialDetails?.deliveryNotes ?? ''
  );
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>(
    initialDetails?.paymentMethod ?? 'cash'
  );

  // Exact spot of the customer (from the phone's GPS)
  const [coords, setCoords] = useState<Coords | null>(
    initialDetails?.latitude != null && initialDetails?.longitude != null
      ? {
          latitude: initialDetails.latitude,
          longitude: initialDetails.longitude,
        }
      : null
  );
  const [locating, setLocating] = useState(false);

  const total = subtotal + DELIVERY_FEE;

  const handleUseLocation = async () => {
    setLocating(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert(
          'Location is off',
          'Allow location access to use this, or type your address.'
        );
        return;
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const here = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };

      if (!inJordan(here)) {
        Alert.alert(
          'Outside Jordan',
          'We deliver inside Jordan only. Please type your address.'
        );
        return;
      }

      setCoords(here);

      // Fill the empty address fields from the location
      try {
        const [place] = await Location.reverseGeocodeAsync(here);
        if (place) {
          if (!city.trim()) {
            setCity(place.city ?? place.subregion ?? place.region ?? '');
          }
          if (!streetAddress.trim()) {
            setStreetAddress(
              [place.street ?? place.name, place.district]
                .filter(Boolean)
                .join(', ')
            );
          }
        }
      } catch {
        // The customer can type the address instead
      }
    } catch {
      Alert.alert('Could not get your location', 'Please type your address.');
    } finally {
      setLocating(false);
    }
  };
  const handleReviewOrder = () => {
    if (items.length === 0) {
      Alert.alert('Empty cart', 'Please add a meal before continuing.');
      return;
    }

    if (
      !fullName.trim() ||
      !phoneNumber.trim() ||
      !city.trim() ||
      !streetAddress.trim()
    ) {
      Alert.alert(
        'Missing information',
        'Please complete all required delivery details.'
      );
      return;
    }

    // Jordanian mobile number: 07X XXXXXXX
    const cleanPhone = phoneNumber.replace(/[\s-]/g, '');

    if (!/^07[789]\d{7}$/.test(cleanPhone)) {
      Alert.alert(
        'Invalid phone number',
        'Please enter a valid Jordanian mobile number, for example 0791234567.'
      );
      return;
    }

    onReview({
      fullName: fullName.trim(),
      phoneNumber: cleanPhone,
      city: city.trim(),
      streetAddress: streetAddress.trim(),
      deliveryNotes: deliveryNotes.trim(),
      paymentMethod,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
    });
  };
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader title="Checkout" onBack={onBack} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Delivery details */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Delivery details</Text>
                    <Pressable
            style={[styles.locationButton, coords && styles.locationDone]}
            onPress={handleUseLocation}
            disabled={locating}
            accessibilityRole="button"
            accessibilityLabel="Use my current location"
          >
            <Text style={styles.locationText}>
              {locating
                ? 'Finding you…'
                : coords
                  ? '✓ Location saved · tap to update'
                  : '📍 Use my current location'}
            </Text>
          </Pressable>

          <Text style={styles.fieldLabel}>Full name</Text>
          <TextInput
            style={styles.input}
            placeholder="Your full name"
            placeholderTextColor={COLORS.moss}
            value={fullName}
            onChangeText={setFullName}
            autoCapitalize="words"
          />

          <Text style={styles.fieldLabel}>Phone number</Text>
          <TextInput
            style={styles.input}
            placeholder="07XXXXXXXX"
            placeholderTextColor={COLORS.moss}
            value={phoneNumber}
            onChangeText={setPhoneNumber}
            keyboardType="phone-pad"
          />

          <Text style={styles.fieldLabel}>City</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Amman"
            placeholderTextColor={COLORS.moss}
            value={city}
            onChangeText={(text) => {
              setCity(text);
              setCoords(null);
            }}            autoCapitalize="words"
          />

          <Text style={styles.fieldLabel}>Street address</Text>
          <TextInput
            style={styles.input}
            placeholder="Street, building, apartment"
            placeholderTextColor={COLORS.moss}
            value={streetAddress}
            onChangeText={(text) => {
              setStreetAddress(text);
              setCoords(null);
            }}          />

          <Text style={styles.fieldLabel}>Notes for the rider (optional)</Text>
          <TextInput
            style={[styles.input, styles.notesInput]}
            placeholder="Any special delivery instructions?"
            placeholderTextColor={COLORS.moss}
            value={deliveryNotes}
            onChangeText={setDeliveryNotes}
            multiline
            maxLength={200}
            textAlignVertical="top"
          />
        </View>

        {/* Order items */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Your order</Text>

          {items.length === 0 ? (
            <Text style={styles.muted}>Your cart is empty.</Text>
          ) : (
            items.map((item) => {
              const uri = getProductImageUrl(item.imageUrl ?? null);
              return (
                <View key={item.id} style={styles.orderRow}>
                  <View style={styles.thumb}>
                    {uri ? (
                      <Image
                        source={{ uri }}
                        style={styles.thumbImage}
                        resizeMode="contain"
                      />
                    ) : null}
                  </View>

                  <View style={styles.orderInfo}>
                    <Text style={styles.mealName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.muted}>
                      {item.quantity} ×{' '}
                      {item.customization.length > 0 ? 'Customized' : 'Regular'}
                    </Text>
                  </View>

                  <Text style={styles.price}>
                    {money(item.price * item.quantity)}
                  </Text>
                </View>
              );
            })
          )}
        </View>

        {/* Payment */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Payment method</Text>

          <PayOption
            title="Cash on delivery"
            description="Pay the rider when your order arrives"
            icon="💵"
            selected={paymentMethod === 'cash'}
            onPress={() => setPaymentMethod('cash')}
          />
          <PayOption
            title="Credit / debit card"
            description="Demo only: no card details are collected"
            icon="💳"
            selected={paymentMethod === 'card'}
            onPress={() => setPaymentMethod('card')}
          />
        </View>

        {/* Totals */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Summary</Text>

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

        <Pressable
          style={styles.button}
          onPress={handleReviewOrder}
          accessibilityRole="button"
          accessibilityLabel="Review order"
        >
          <Text style={styles.buttonText}>Review order</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type PayOptionProps = {
  title: string;
  description: string;
  icon: string;
  selected: boolean;
  onPress: () => void;
};

function PayOption({
  title,
  description,
  icon,
  selected,
  onPress,
}: PayOptionProps) {
  return (
    <Pressable
      style={[styles.payOption, selected && styles.payOptionSelected]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
    >
      <Text style={styles.payIcon}>{icon}</Text>

      <View style={styles.payText}>
        <Text style={styles.payTitle}>{title}</Text>
        <Text style={styles.payDescription}>{description}</Text>
      </View>

      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
    </Pressable>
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    marginBottom: 12,
  },
  muted: {
    fontSize: 12,
    color: COLORS.moss,
    marginTop: 3,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.charcoal,
    marginBottom: 7,
    marginTop: 10,
  },
  input: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.sage,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 14,
    color: COLORS.ink,
  },
    locationButton: {
    backgroundColor: COLORS.sage,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginBottom: 4,
  },
  locationDone: {
    backgroundColor: COLORS.cream,
  },
  locationText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  notesInput: {
    minHeight: 80,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.sage,
    overflow: 'hidden',
    marginEnd: 12,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  orderInfo: {
    flex: 1,
  },
  mealName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.ink,
  },
  price: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
    marginStart: 10,
  },
  payOption: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1.5,
    borderColor: COLORS.sage,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  payOptionSelected: {
    borderColor: COLORS.forest,
    backgroundColor: COLORS.sage,
  },
  payIcon: {
    fontSize: 24,
    marginEnd: 12,
  },
  payText: {
    flex: 1,
  },
  payTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.ink,
  },
  payDescription: {
    fontSize: 11,
    color: COLORS.charcoal,
    marginTop: 3,
  },
  radio: {
    width: 21,
    height: 21,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: COLORS.moss,
    alignItems: 'center',
    justifyContent: 'center',
    marginStart: 10,
  },
  radioSelected: {
    borderColor: COLORS.forest,
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: COLORS.forest,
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
  button: {
    backgroundColor: COLORS.ink,
    borderRadius: 28,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
});