import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Image,
  TextInput,
  View,
} from 'react-native';
import BalanceLogo from '../components/BalanceLogo';
import ProfileMenu from '../components/ProfileMenu';
import MealCard from '../components/MealCard';
import {
  sendChatMessage,
  getProductImageUrl,
} from '../services/api';import { useCart } from '../context/CartContext';

import MealCustomizationCard, {
  type MealIngredient,
} from '../components/MealCustomizationCard';



type ProductCardData = {
  productId: number;
  name: string;
  description: string;
  image_url: string | null;
  price: number;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
};

type UIBlock =
  | {
      type: 'product_card';
      product: ProductCardData;
    }
  | {
      type: 'product_list';
      products: ProductCardData[];
    }
  | {
      type: 'meal_customization';
      mealId: number;
    };

type Message = {
  id: number;
  role: 'assistant' | 'user';
  text: string;
  ui?: UIBlock[];
};

type DynamicUIRendererProps = {
  blocks: UIBlock[];
  onAddProduct: (product: ProductCardData) => void;
};

function DynamicUIRenderer({
  blocks,
  onAddProduct,
}: DynamicUIRendererProps) {
  return (
    <View>
      {blocks.map((block, blockIndex) => {
        if (block.type === 'meal_customization') {
          return (
            <Text key={`customization-${blockIndex}`}>
              Meal customization will be available soon.
            </Text>
          );
        }

        const products =
          block.type === 'product_card'
            ? [block.product]
            : block.products;

        return (
          <View key={`products-${blockIndex}`}>
            {products.map((product) => (
              <View
                key={product.productId}
                style={styles.productCard}
              >

{getProductImageUrl(product.image_url) ? (
  <Image
    source={{
      uri: getProductImageUrl(product.image_url)!,
    }}
    style={{
      width: '100%',
      height: 190,
      borderRadius: 16,
      marginBottom: 14,
      backgroundColor: '#F1F5EF',
    }}
    resizeMode="contain"
  />
) : (
  <View
    style={{
      height: 190,
      borderRadius: 16,
      backgroundColor: '#F1F5EF',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
    }}
  >
    <Text style={{ color: '#718477' }}>
      No image available
    </Text>
  </View>
)}

                <Text style={styles.cardTitle}>
                  {product.name}
                </Text>

                <Text style={styles.cardDescription}>
                  {product.description}
                </Text>

                
{/* Nutrition information */}
<View style={styles.productNutritionRow}>
  {[
    {
      label: 'Calories',
      value: product.calories != null
        ? `${product.calories}`
        : '—',
      unit: 'kcal',
    },
    {
      label: 'Protein',
      value: product.protein != null
        ? `${product.protein}g`
        : '—',
      unit: '',
    },
    {
      label: 'Carbs',
      value: product.carbs != null
        ? `${product.carbs}g`
        : '—',
      unit: '',
    },
    {
      label: 'Fat',
      value: product.fat != null
        ? `${product.fat}g`
        : '—',
      unit: '',
    },
  ].map((item) => (
    <View
      key={item.label}
      style={styles.productNutritionItem}
    >
      <Text style={styles.productNutritionValue}>
        {item.value}
      </Text>

      <Text style={styles.productNutritionLabel}>
        {item.label}
      </Text>

      {item.unit ? (
        <Text style={styles.productNutritionUnit}>
          {item.unit}
        </Text>
      ) : null}
    </View>
  ))}
</View>


                
{/* Product price */}
<View style={styles.productPriceRow}>
  <View>
    <Text style={styles.productPriceLabel}>
      TOTAL PRICE
    </Text>

    <Text style={styles.productPrice}>
      {product.price.toFixed(2)} JOD
    </Text>
  </View>

  <Text style={styles.productAvailability}>
    ● Available
  </Text>
</View>


                <Pressable
                  style={styles.continueButton}
                  onPress={() => onAddProduct(product)}
                  accessibilityRole="button"
                >
                  <Text style={styles.continueText}>
                    + Add to Cart
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}


const goals = [
  { id: 'health', label: 'Eat healthier', icon: '🥑' },
  { id: 'weight', label: 'Manage my weight', icon: '⚖️' },
  { id: 'muscle', label: 'Build muscle', icon: '💪' },
  { id: 'energy', label: 'Improve my energy', icon: '✨' },
];

const chickenBowlIngredients: MealIngredient[] = [
  {
    id: 'chicken',
    name: 'Grilled Chicken',
    grams: 120,
    minGrams: 80,
    maxGrams: 220,
    stepGrams: 20,
    caloriesPer100g: 165,
    proteinPer100g: 31,
    carbsPer100g: 0,
    fatPer100g: 3.6,
  },
  {
    id: 'rice',
    name: 'Cooked Rice',
    grams: 150,
    minGrams: 50,
    maxGrams: 250,
    stepGrams: 25,
    caloriesPer100g: 130,
    proteinPer100g: 2.7,
    carbsPer100g: 28,
    fatPer100g: 0.3,
  },
  {
    id: 'avocado',
    name: 'Avocado',
    grams: 50,
    minGrams: 25,
    maxGrams: 100,
    stepGrams: 25,
    caloriesPer100g: 160,
    proteinPer100g: 2,
    carbsPer100g: 8.5,
    fatPer100g: 14.7,
    removable: true,
  },
  {
    id: 'vegetables',
    name: 'Fresh Vegetables',
    grams: 100,
    minGrams: 50,
    maxGrams: 200,
    stepGrams: 25,
    caloriesPer100g: 30,
    proteinPer100g: 2,
    carbsPer100g: 6,
    fatPer100g: 0.3,
    removable: true,
  },
];

type AIChatScreenProps = {
  onBack: () => void;
  onOpenCart: () => void;
  onLogout: () => void;
};

export default function AIChatScreen({
  onBack,
  onOpenCart,
   onLogout,
}: AIChatScreenProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: 'assistant',
      text:
        "Hey there! 👋 I'm your BALANCE AI companion. " +
        "Let's start with your nutrition goals.",
    },
  ]);
  const { addItem, itemCount } = useCart();
  
  const [selectedGoal, setSelectedGoal] = useState('');
  const [goalSubmitted, setGoalSubmitted] = useState(false);
  const [showMealRecommendation, setShowMealRecommendation] = useState(false);
  const [showCustomization, setShowCustomization] = useState(false);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  // Control profile menu visibility
  const [profileMenuVisible, setProfileMenuVisible] = useState(false);

  
const sendMessage = async (text: string) => {
  const cleanText = text.trim();

  if (!cleanText || isSending) return;

  setIsSending(true);

  const timestamp = Date.now();

  // Show the user's message immediately
  setMessages((current) => [
    ...current,
    {
      id: timestamp,
      role: 'user',
      text: cleanText,
    },
  ]);

  setInput('');

  try {
    // Send the request to FastAPI
    const response = await sendChatMessage(cleanText);
    console.log("BALANCE CHAT RESPONSE:", JSON.stringify(response));
    // Show the assistant's reply and generated UI
    setMessages((current) => [
      ...current,
      {
        id: timestamp + 1,
        role: 'assistant',
        text: response.text,
        ui: response.ui,
      },
    ]);
  } catch (error) {
    console.error('BALANCE chat error:', error);

    setMessages((current) => [
      ...current,
      {
        id: timestamp + 1,
        role: 'assistant',
        text: 'Sorry, I could not connect to BALANCE. Please try again.',
      },
    ]);
  } finally {
    setIsSending(false);
  }
};


  const submitGoal = () => {
    const goal = goals.find(
      (item) => item.id === selectedGoal
    );

    if (!goal) return;

    setGoalSubmitted(true);
setShowMealRecommendation(false);

    const timestamp = Date.now();

    setMessages((current) => [
      ...current,
      {
        id: timestamp,
        role: 'user',
        text: goal.label,
      },
      {
        id: timestamp + 1,
        role: 'assistant',
        text:
          `Great! Your goal is to ${goal.label.toLowerCase()}. ` +
          "Tell me a little more about your food preferences.",
      },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      

{/* Chat header */}
<View style={styles.header}>
  {/* Back button */}
  <Pressable
    onPress={onBack}
    style={styles.headerButton}
    accessibilityRole="button"
    accessibilityLabel="Back"
  >
    <Text style={styles.backArrow}>‹</Text>
  </Pressable>

  {/* BALANCE logo */}
  <View style={styles.headerLogo}>
    <BalanceLogo
      size="small"
      showName={true}
      showSubtitle={false}
    />
  </View>

  {/* Shopping cart */}
  <Pressable
    style={styles.cartIndicator}
    onPress={onOpenCart}
    accessibilityRole="button"
    accessibilityLabel={`Open cart, ${itemCount} items`}
  >
    <Text style={styles.cartIndicatorText}>
      🛒 {itemCount}
    </Text>
  </Pressable>

  {/* Profile menu button */}
  <Pressable
    style={styles.profileButton}
    onPress={() => setProfileMenuVisible(true)}
    accessibilityRole="button"
    accessibilityLabel="Open profile menu"
  >
    <Text style={styles.profileIcon}>♙</Text>
  </Pressable>
</View>


      {/* Chat messages */}
     
<ScrollView
  style={styles.chatArea}
  contentContainerStyle={styles.chatContent}
  keyboardShouldPersistTaps="handled"
>

        <Text style={styles.sectionLabel}>
          YOUR PERSONAL NUTRITION COMPANION
        </Text>

       
{messages.map((message) => (
  <View key={message.id} style={styles.messageContainer}>
    {/* Text message row */}
    <View
      style={[
        styles.messageRow,
        message.role === 'user' && styles.userRow,
      ]}
    >
      {message.role === 'assistant' && (
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>✦</Text>
        </View>
      )}

      <View
        style={[
          styles.bubble,
          message.role === 'user'
            ? styles.userBubble
            : styles.assistantBubble,
        ]}
      >
        <Text
          style={[
            styles.messageText,
            message.role === 'user' && styles.userMessageText,
          ]}
        >
          {message.text}
        </Text>
      </View>
    </View>

    {/* Generated UI below the message, not beside it */}
    {message.role === 'assistant' &&
      message.ui &&
      message.ui.length > 0 && (
        <View style={styles.generatedUIContainer}>
          <DynamicUIRenderer
            blocks={message.ui}
            
onAddProduct={(product) => {
  addItem({
    mealId: `product-${product.productId}`,
    name: product.name,
    price: product.price,
    customization: [],
  });

  Alert.alert(
    'Added to Cart',
    `${product.name} has been added to your cart.`
  );
}}

          />
        </View>
      )}
  </View>
))}



        {/* AI2UI interactive goal card */}
        {!goalSubmitted && (
          <View style={styles.goalCard}>
            <Text style={styles.cardEyebrow}>
              ✦ PERSONALIZE YOUR EXPERIENCE
            </Text>

            <Text style={styles.cardTitle}>
              What's your main goal?
            </Text>


            <View style={styles.goalOptions}>
              {goals.map((goal) => {
                const selected = selectedGoal === goal.id;

                return (
                  <Pressable
                    key={goal.id}
                    onPress={() => setSelectedGoal(goal.id)}
                    style={[
                      styles.goalOption,
                      selected && styles.selectedOption,
                    ]}
                  >
                    <Text style={styles.goalIcon}>
                      {goal.icon}
                    </Text>

                    <Text style={styles.goalLabel}>
                      {goal.label}
                    </Text>

                    <Text style={styles.radioIcon}>
                      {selected ? '●' : '○'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={submitGoal}
              disabled={!selectedGoal}
              style={[
                styles.continueButton,
                !selectedGoal && styles.disabledButton,
              ]}
            >
              <Text style={styles.continueText}>
                Continue →
              </Text>
            </Pressable>
          </View>
        )}
        

        {/* AI2UI meal recommendation */}
        {showMealRecommendation && (
          <View style={styles.mealRecommendation}>
            <Text style={styles.mealSectionTitle}>
              ✦ Recommended for you
            </Text>

            <MealCard
              name="Chicken Power Bowl"
              description="A colorful, balanced meal"
              image={require('../../assets/Chicken.png')}
              calories={520}
              protein={42}
              carbs={48}
              fat={17}
              price={5.5}
              onCustomize={() => setShowCustomization(true)}
              
onAddToCart={() => {
  addItem({
    mealId: 'chicken-power-bowl',
    name: 'Chicken Power Bowl',
    price: 5.5,
    customization: [],
  });
}}

            />
          </View>
        )}
        
{/* AI2UI interactive meal customization */}
{showCustomization && (
  <View style={styles.customizationSection}>
    <MealCustomizationCard
      mealName="Chicken Power Bowl"
      ingredients={chickenBowlIngredients}
      onApply={(updatedItems) => {
        // The selected customization can be saved later
        console.log('Applied customization:', updatedItems);
        setShowCustomization(false);
      }}
      
onAddToCart={(updatedItems) => {
  addItem({
    mealId: 'chicken-power-bowl',
    name: 'Chicken Power Bowl',
    price: 5.5,
    customization: updatedItems,
  });

  setShowCustomization(false);
}}

    />
  </View>
)}

      </ScrollView>

      {/* Chat input */}
      <View style={styles.inputArea}>
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.input}
            placeholder="Ask BALANCE anything..."
            placeholderTextColor="#91A296"
            value={input}
            onChangeText={setInput}
            multiline
          />

          <Pressable
            onPress={() => sendMessage(input)}
            disabled={!input.trim() || isSending}
            style={[
              styles.sendButton,
              !input.trim() && styles.disabledButton,
            ]}
          >
            <Text style={styles.sendText}>➤</Text>
          </Pressable>
        </View>

        <Text style={styles.inputHint}>
          Your wellness journey, made personal.
        </Text>
      </View>
      
{/* Show the profile menu when requested */}
{profileMenuVisible && (
 
<ProfileMenu
  onClose={() => setProfileMenuVisible(false)}
  onLogout={() => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: () => {
            setProfileMenuVisible(false);
            onLogout();
          },
        },
      ]
    );
  }}
/>

)}

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F6F8F2',
  },

  header: {
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E9DE',
  },

  aiBadge: {
    backgroundColor: '#E2ECE1',
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },

  aiBadgeText: {
    color: '#042217',
    fontWeight: '800',
    fontSize: 12,
  },

  chatArea: {
    flex: 1,
  },

  chatContent: {
    paddingHorizontal: 18,
    paddingTop: 25,
    paddingBottom: 30,
  },

  sectionLabel: {
    textAlign: 'center',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: '#809385',
    marginBottom: 28,
  },

  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 18,
  },

  userRow: {
    justifyContent: 'flex-end',
  },

  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E2ECE1',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 9,
  },

  avatarText: {
    fontSize: 20,
    color: '#042217',
  },

  bubble: {
    maxWidth: '83%',
    padding: 15,
    borderRadius: 18,
  },

  assistantBubble: {
    backgroundColor: '#E6EEE3',
    borderTopLeftRadius: 5,
  },

  userBubble: {
    backgroundColor: '#042217',
    borderBottomRightRadius: 5,
  },

  messageText: {
    fontSize: 13,
    color: '#315240',
    lineHeight: 21,
  },

  userMessageText: {
    color: '#FFFFFF',
  },

  goalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 23,
    padding: 19,
    marginLeft: 43,
    borderWidth: 1,
    borderColor: '#E1E9DD',
  },

  cardEyebrow: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#6A8E74',
    marginBottom: 12,
  },

  cardTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#042217',
    marginBottom: 7,
  },

  cardDescription: {
    fontSize: 12,
    color: '#718477',
    marginBottom: 18,
  },

  goalOptions: {
    gap: 9,
    marginBottom: 18,
  },

  goalOption: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E1E9DE',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FCFDFB',
  },

  selectedOption: {
    backgroundColor: '#EAF3E8',
    borderColor: '#72977D',
  },

  goalIcon: {
    fontSize: 19,
    marginRight: 10,
  },

  goalLabel: {
    flex: 1,
    fontSize: 12,
    color: '#264B35',
    fontWeight: '600',
  },

  radioIcon: {
    fontSize: 18,
    color: '#527D5B',
  },

  continueButton: {
    backgroundColor: '#042217',
    paddingVertical: 15,
    borderRadius: 25,
    alignItems: 'center',
  },

  disabledButton: {
    opacity: 0.4,
  },

  continueText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
  },

  inputArea: {
    backgroundColor: '#F6F8F2',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 30 : 15,
    borderTopWidth: 1,
    borderTopColor: '#E0E9DE',
  },

  inputContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#DFE8DC',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    minHeight: 52,
  },

  input: {
    flex: 1,
    fontSize: 13,
    color: '#042217',
    paddingVertical: 12,
    maxHeight: 110,
  },

  sendButton: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: '#042217',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },

  sendText: {
    color: '#FFFFFF',
    fontSize: 19,
  },

  inputHint: {
    fontSize: 10,
    color: '#93A296',
    textAlign: 'center',
    marginTop: 9,
  },
  
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  backArrow: {
    fontSize: 31,
    lineHeight: 36,
    color: '#042217',
  },

  headerLogo: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileIcon: {
    fontSize: 26,
    color: '#042217',
  },
    mealRecommendation: {
    marginTop: 12,
    marginLeft: 43,
  },

  mealSectionTitle: {
    color: '#042217',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  customizationSection: {
  marginTop: 12,
  marginLeft: 43,
},
cartIndicator: {
  backgroundColor: '#E2ECE1',
  borderRadius: 20,
  paddingHorizontal: 10,
  paddingVertical: 9,
  marginRight: 8,
},

cartIndicatorText: {
  color: '#042217',
  fontSize: 13,
  fontWeight: '700',
},
messageContainer: {
  width: '100%',
  marginBottom: 18,
},

generatedUIContainer: {
  width: '100%',
  paddingLeft: 43,
},
productCard: {
  backgroundColor: '#FFFFFF',
  borderRadius: 23,
  padding: 16,
  borderWidth: 1,
  borderColor: '#E1E9DD',
  marginBottom: 14,
  width: '100%',
},

productNutritionRow: {
  flexDirection: 'row',
  gap: 5,
  marginBottom: 18,
},

productNutritionItem: {
  flex: 1,
  minWidth: 0,
  backgroundColor: '#F1F5EF',
  borderRadius: 12,
  paddingVertical: 11,
  paddingHorizontal: 2,
  alignItems: 'center',
},

productNutritionValue: {
  fontSize: 13,
  fontWeight: '800',
  color: '#042217',
},

productNutritionLabel: {
  fontSize: 9,
  color: '#64766B',
  marginTop: 5,
},

productNutritionUnit: {
  fontSize: 9,
  color: '#64766B',
  marginTop: 2,
},

productPriceRow: {
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
  paddingTop: 16,
  marginBottom: 18,
  borderTopWidth: 1,
  borderTopColor: '#E7EDE5',
},

productPriceLabel: {
  fontSize: 10,
  fontWeight: '700',
  color: '#718477',
  letterSpacing: 1,
  marginBottom: 5,
},

productPrice: {
  fontSize: 23,
  fontWeight: '800',
  color: '#042217',
},

productAvailability: {
  fontSize: 11,
  fontWeight: '700',
  color: '#527D5B',
},


});