import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import BalanceLogo from '../components/BalanceLogo';
import { useCart } from '../context/CartContext';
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
}: CheckoutScreenProps) 
{
const { items, itemCount, subtotal } = useCart(); 
const [fullName, setFullName] = useState(
  initialDetails?.fullName ?? ''
);

const [phoneNumber, setPhoneNumber] = useState(
  initialDetails?.phoneNumber ?? ''
);

const [city, setCity] = useState(
  initialDetails?.city ?? ''
);

const [streetAddress, setStreetAddress] = useState(
  initialDetails?.streetAddress ?? ''
);

const [deliveryNotes, setDeliveryNotes] = useState(
  initialDetails?.deliveryNotes ?? ''
);


const [paymentMethod, setPaymentMethod] = useState<
  'cash' | 'card'
>(initialDetails?.paymentMethod ?? 'cash');



const handleReviewOrder = () => {
  // Check that the cart is not empty
  if (items.length === 0) {
    Alert.alert(
      'Empty Cart',
      'Please add a meal before continuing.'
    );
    return;
  }

  // Validate required delivery information
  if (
    !fullName.trim() ||
    !phoneNumber.trim() ||
    !city.trim() ||
    !streetAddress.trim()
  ) {
    Alert.alert(
      'Missing Information',
      'Please complete all required delivery details.'
    );
    return;
  }

  // Validate a Jordanian mobile number
  const cleanPhone = phoneNumber.replace(/[\s-]/g, '');

  if (!/^07[789]\d{7}$/.test(cleanPhone)) {
    Alert.alert(
      'Invalid Phone Number',
      'Please enter a valid Jordanian mobile number.'
    );
    return;
  }

  // Card payment is not available yet
  if (paymentMethod === 'card') {
    Alert.alert(
      'Coming Soon',
      'Please select Cash on Delivery.'
    );
    return;
  }

  // Navigate to the order review screen
  onReview({
    fullName: fullName.trim(),
    phoneNumber: cleanPhone,
    city: city.trim(),
    streetAddress: streetAddress.trim(),
    deliveryNotes: deliveryNotes.trim(),
    paymentMethod,
  });
};
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          style={styles.backButton}
        >
          <Text style={styles.backArrow}>‹</Text>
        </Pressable>

        <BalanceLogo size="small" showName />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.eyebrow}>ALMOST THERE</Text>

        <Text style={styles.title}>Checkout</Text>

        <Text style={styles.subtitle}>
          Review your order before continuing.
        </Text>

        
<View style={styles.card}>
  <Text style={styles.sectionTitle}>
    Delivery Details
  </Text>

  <Text style={styles.fieldLabel}>Full Name</Text>
  <TextInput
    style={styles.input}
    placeholder="Your full name"
    placeholderTextColor="#9BA99E"
    value={fullName}
    onChangeText={setFullName}
    autoCapitalize="words"
  />

  <Text style={styles.fieldLabel}>Phone Number</Text>
  <TextInput
    style={styles.input}
    placeholder="07XXXXXXXX"
    placeholderTextColor="#9BA99E"
    value={phoneNumber}
    onChangeText={setPhoneNumber}
    keyboardType="phone-pad"
  />

  <Text style={styles.fieldLabel}>City</Text>
  <TextInput
    style={styles.input}
    placeholder="e.g. Amman"
    placeholderTextColor="#9BA99E"
    value={city}
    onChangeText={setCity}
    autoCapitalize="words"
  />

  <Text style={styles.fieldLabel}>Street Address</Text>
  <TextInput
    style={styles.input}
    placeholder="Street, building, apartment"
    placeholderTextColor="#9BA99E"
    value={streetAddress}
    onChangeText={setStreetAddress}
  />

  <Text style={styles.fieldLabel}>
    Delivery Notes (Optional)
  </Text>
  <TextInput
    style={[styles.input, styles.notesInput]}
    placeholder="Any special delivery instructions?"
    placeholderTextColor="#9BA99E"
    value={deliveryNotes}
    onChangeText={setDeliveryNotes}
    multiline
    textAlignVertical="top"
  />
</View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            Your Order
          </Text>

          {items.length === 0 ? (
            <Text style={styles.placeholder}>
              Your cart is empty.
            </Text>
          ) : (
            items.map((item) => (
              <View key={item.id} style={styles.orderRow}>
                <View style={styles.orderInfo}>
                  <Text style={styles.mealName}>
                    {item.name}
                  </Text>

                  <Text style={styles.quantity}>
                    Quantity: {item.quantity}
                  </Text>
                </View>

                <Text style={styles.price}>
                  {(item.price * item.quantity).toFixed(2)} JOD
                </Text>
              </View>
            ))
          )}
        </View>

        
{/* Payment Method */}
<View style={styles.card}>
  <Text style={styles.sectionTitle}>
    Payment Method
  </Text>

  <Pressable
    style={[
      styles.paymentOption,
      paymentMethod === 'cash' && styles.paymentSelected,
    ]}
    onPress={() => setPaymentMethod('cash')}
    accessibilityRole="radio"
    accessibilityState={{ selected: paymentMethod === 'cash' }}
  >
    <View style={styles.paymentInfo}>
      <Text style={styles.paymentIcon}>💵</Text>
      <View style={styles.paymentTextContainer}>
        <Text style={styles.paymentTitle}>
          Cash on Delivery
        </Text>
        <Text style={styles.paymentDescription}>
          Pay when your order arrives
        </Text>
      </View>
    </View>

    <View
      style={[
        styles.radioCircle,
        paymentMethod === 'cash' && styles.radioSelected,
      ]}
    >
      {paymentMethod === 'cash' && (
        <View style={styles.radioDot} />
      )}
    </View>
  </Pressable>

  <Pressable
    style={[
      styles.paymentOption,
      paymentMethod === 'card' && styles.paymentSelected,
    ]}
    onPress={() => setPaymentMethod('card')}
    accessibilityRole="radio"
    accessibilityState={{ selected: paymentMethod === 'card' }}
  >
    <View style={styles.paymentInfo}>
      <Text style={styles.paymentIcon}>💳</Text>
      <View style={styles.paymentTextContainer}>
        <Text style={styles.paymentTitle}>
          Credit / Debit Card
        </Text>
        <Text style={styles.paymentDescription}>
          Online payment (coming soon)
        </Text>
      </View>
    </View>

    <View
      style={[
        styles.radioCircle,
        paymentMethod === 'card' && styles.radioSelected,
      ]}
    >
      {paymentMethod === 'card' && (
        <View style={styles.radioDot} />
      )}
    </View>
  </Pressable>

  {paymentMethod === 'card' && (
    <View style={styles.paymentNotice}>
      <Text style={styles.paymentNoticeText}>
        Secure card payments will be available in a future update.
        No card details are collected at this stage.
      </Text>
    </View>
  )}
</View>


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
              Calculated later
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

{/* Review order button */}
<Pressable
  style={styles.reviewButton}
  onPress={handleReviewOrder}
  accessibilityRole="button"
  accessibilityLabel="Review order"
>
  <Text style={styles.reviewButtonText}>
    Review Order →
  </Text>
</Pressable>

        <View style={styles.checkoutNotice}>
          <Text style={styles.checkoutNoticeText}>
            This is a checkout preview.
            No orders or payments are processed yet.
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
    paddingBottom: 45,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 2,
    color: '#718977',
    fontWeight: '700',
    marginBottom: 10,
  },
  title: {
    fontFamily: 'Georgia',
    fontSize: 36,
    color: '#042217',
  },
  subtitle: {
    fontSize: 14,
    color: '#64766B',
    marginTop: 8,
    marginBottom: 24,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E1E9DD',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#042217',
    marginBottom: 16,
  },
  placeholder: {
    fontSize: 13,
    color: '#64766B',
    lineHeight: 21,
  },
  infoBox: {
    backgroundColor: '#F1F5EF',
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
  },
  infoText: {
    fontSize: 12,
    color: '#526B59',
    lineHeight: 19,
  },
  orderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  orderInfo: {
    flex: 1,
  },
  mealName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#042217',
  },
  quantity: {
    fontSize: 12,
    color: '#718477',
    marginTop: 5,
  },
  price: {
    fontSize: 13,
    color: '#042217',
    fontWeight: '700',
    marginLeft: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  summaryLabel: {
    fontSize: 13,
    color: '#64766B',
  },
  summaryValue: {
    fontSize: 13,
    color: '#042217',
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: '#E4EBE1',
    marginBottom: 16,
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
  checkoutNotice: {
    backgroundColor: '#E2ECE1',
    padding: 18,
    borderRadius: 18,
    marginTop: 8,
  },
  checkoutNoticeText: {
    fontSize: 12,
    color: '#376148',
    textAlign: 'center',
    lineHeight: 20,
  },
  fieldLabel: {
  fontSize: 12,
  fontWeight: '700',
  color: '#042217',
  marginBottom: 8,
  marginTop: 10,
},

input: {
  backgroundColor: '#F6F8F2',
  borderWidth: 1,
  borderColor: '#DFE8DC',
  borderRadius: 13,
  paddingHorizontal: 14,
  paddingVertical: 13,
  fontSize: 14,
  color: '#042217',
  marginBottom: 8,
},

notesInput: {
  minHeight: 90,
},

paymentOption: {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  backgroundColor: '#F6F8F2',
  borderWidth: 1.5,
  borderColor: '#E1E9DD',
  borderRadius: 16,
  padding: 15,
  marginBottom: 12,
},

paymentSelected: {
  backgroundColor: '#EDF4EA',
  borderColor: '#376148',
},

paymentInfo: {
  flex: 1,
  flexDirection: 'row',
  alignItems: 'center',
},

paymentIcon: {
  fontSize: 25,
  marginRight: 12,
},

paymentTextContainer: {
  flex: 1,
},

paymentTitle: {
  color: '#042217',
  fontSize: 13,
  fontWeight: '700',
},

paymentDescription: {
  color: '#718477',
  fontSize: 11,
  marginTop: 5,
},

radioCircle: {
  width: 21,
  height: 21,
  borderRadius: 11,
  borderWidth: 2,
  borderColor: '#A8B9AA',
  alignItems: 'center',
  justifyContent: 'center',
  marginLeft: 10,
},

radioSelected: {
  borderColor: '#376148',
},

radioDot: {
  width: 11,
  height: 11,
  borderRadius: 6,
  backgroundColor: '#376148',
},

paymentNotice: {
  backgroundColor: '#FFF6E9',
  padding: 13,
  borderRadius: 12,
  marginTop: 2,
},

paymentNoticeText: {
  color: '#846740',
  fontSize: 11,
  lineHeight: 18,
},
reviewButton: {
  backgroundColor: '#042217',
  borderRadius: 25,
  paddingVertical: 18,
  alignItems: 'center',
  justifyContent: 'center',
  marginTop: 8,
  marginBottom: 14,
},

reviewButtonText: {
  color: '#FFFFFF',
  fontSize: 15,
  fontWeight: '800',
},
});
