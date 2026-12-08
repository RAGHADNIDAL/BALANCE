import { localize } from '../i18n/localize';
import { Alert, Pressable, Text, TextInput, View } from '../i18n/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Image,
  type ScrollViewInstance,
} from 'react-native';
import BalanceLogo from '../components/BalanceLogo';
import VoiceScreen from '../components/VoiceScreen';
import InBodyScreen from '../components/InBodyScreen';
import { speakReply, stopSpeaking } from '../services/speech';
import AvocadoMascot, { type MascotMood } from '../components/AvocadoMascot';
import ProfileMenu, { userInitial } from '../components/ProfileMenu';
import { getAccessToken } from '../services/tokenStorage';
import MealCard from '../components/MealCard';
import {
  clearChatHistory,
  getCurrentUser,
  getChatHistory,
  type ApiUser,
  sendChatMessage,
  getProductImageUrl,
  type ChatHistoryItem,
} from '../services/api';
import type { A2UIMessage } from '../a2ui/types';
import { processMessages } from '../a2ui/processMessages';
import A2UIRenderer from '../a2ui/A2UIRenderer';
import { useCart } from '../context/CartContext';
 
import MealCustomizationCard, {
  type MealIngredient,
} from '../components/MealCustomizationCard';
import CustomizeMealSheet from '../components/CustomizeMealSheet';
import CartIcon from '../components/CartIcon';
 
 
 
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
  a2ui?: A2UIMessage[];
  isError?: boolean;
  isLocalMessage?: boolean;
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
  onOpenDashboard: () => void; 
  onLogout: () => void;
};
 
export default function AIChatScreen({
  onBack,
  onOpenCart,
  onOpenDashboard,   
  onLogout,
}: AIChatScreenProps) 
{  const [messages, setMessages] = useState<Message[]>([
    {
      id: 1,
      role: 'assistant',
      isLocalMessage: true,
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
  const [voiceOpen, setVoiceOpen] = useState(false);
  // True while the assistant is reading a reply aloud
  const [speaking, setSpeaking] = useState(false);
 
  // Stop the voice if the screen closes
  useEffect(() => () => stopSpeaking(), []);
  const [inbodyOpen, setInbodyOpen] = useState(false);
  // Mascot: eyes follow the finger, happy for a moment when the screen opens
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [heroMood, setHeroMood] = useState<MascotMood>('happy');
  const gazeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
 
  useEffect(() => {
    const t = setTimeout(() => setHeroMood('idle'), 1800);
    return () => clearTimeout(t);
  }, []);
 
  const followTouch = (e: { nativeEvent: { locationX: number; locationY: number } }) => {
    const { locationX, locationY } = e.nativeEvent;
    setGaze({
      x: Math.max(-1, Math.min(1, (locationX - 150) / 150)),
      y: Math.max(-1, Math.min(1, (locationY - 100) / 100)),
    });
    if (gazeTimer.current) clearTimeout(gazeTimer.current);
    gazeTimer.current = setTimeout(() => setGaze({ x: 0, y: 0 }), 2000);
  };
 
  const hour = new Date().getHours();
  const greetingWord =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const showHero = !messages.some((m) => m.role === 'user');
  // Control profile menu visibility
  const [profileMenuVisible, setProfileMenuVisible] = useState(false);
  const [customizingId, setCustomizingId] = useState<number | null>(null);
 
  // The logged-in user, for the profile button and menu
  const [user, setUser] = useState<ApiUser | null>(null);
  const firstName = user?.full_name?.trim().split(/\s+/)[0];
 
  useEffect(() => {
    let cancelled = false;
 
    getAccessToken()
      .then((token) => (token ? getCurrentUser(token) : null))
      .then((me) => {
        if (!cancelled && me) setUser(me);
      })
      .catch(() => {
        // The profile button keeps its default look
      });
 
    return () => {
      cancelled = true;
    };
  }, []);
 
  // Used to show the newest messages after restoring the conversation
  const scrollRef = useRef<ScrollViewInstance>(null);
 
  // Permanent memory: bring back the saved conversation when the chat opens
  useEffect(() => {
    let cancelled = false;
 
    getChatHistory()
      .then((saved) => {
        if (cancelled || saved.length === 0) return;
 
        // Saved ids are small database numbers (1, 2, 3...). The greeting
        // also has id 1, so negative ids keep every React key unique.
        const restored: Message[] = saved.map((item) => ({
          id: -item.id,
          role: item.role,
          text: item.text,
          ui: item.ui as UIBlock[],
          a2ui: item.a2ui,
        }));
 
        // Keep the greeting first and anything typed while loading last
        setMessages((current) => [
          current[0],
          ...restored,
          ...current.slice(1),
        ]);
        // The goal question was already answered in an earlier visit
        setGoalSubmitted(true);
 
        // Show the newest messages, not the beginning of the history
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: false });
        }, 250);
      })
      .catch((error) => {
        console.warn('BALANCE: could not restore the chat', error);
      });
 
    return () => {
      cancelled = true;
    };
  }, []);
 
  // Delete the saved conversation and start again
  const startNewConversation = async () => {
    try {
      await clearChatHistory();
    } catch (error) {
      console.warn('BALANCE: could not clear the chat', error);
      Alert.alert(
        'New conversation',
        'Could not clear the saved conversation. Please try again.'
      );
      return;
    }
 
    setMessages([
      {
        id: Date.now(),
        role: 'assistant',
        isLocalMessage: true,
        text:
          "Hey there! 👋 I'm your BALANCE AI companion. " +
          "Let's start with your nutrition goals.",
      },
    ]);
    setSelectedGoal('');
    setGoalSubmitted(false);
    setShowMealRecommendation(false);
    setShowCustomization(false);
  };
 
  
// viaVoice = the question was spoken, so the reply is spoken too
const sendMessage = useCallback(async (text: string, viaVoice = false) => {
  const cleanText = text.trim();
 
  if (!cleanText || isSending) return;
  // Last 8 messages, plus the names of the products that were shown
  const history: ChatHistoryItem[] = messages.slice(-8).map((m) => {
    const shown: string[] = [];
    for (const block of m.ui ?? []) {
      if (block.type === 'product_card') {
        shown.push(block.product.name);
      } else if (block.type === 'product_list') {
        shown.push(...block.products.map((p) => p.name));
      }
    }
    return { role: m.role, text: m.text, shown_products: shown };
  });
  stopSpeaking();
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
    const response = await sendChatMessage(cleanText, history);
    console.log("BALANCE CHAT RESPONSE:", JSON.stringify(response));
    // Show the assistant's reply and generated UI
    setMessages((current) => [
      ...current,
      {
        id: timestamp + 1,
        role: 'assistant',
        text: response.text,
        ui: response.ui,
        a2ui: response.a2ui,
      },
    ]);
 
    // Spoken question -> spoken short reply (the cards stay on screen)
    if (viaVoice) {
      speakReply(response.text, setSpeaking);
    }
  } catch (error) {
    console.error('BALANCE chat error:', error);
 
    setMessages((current) => [
      ...current,
      {
        id: timestamp + 1,
        role: 'assistant',
        text: 'Sorry, I could not connect to BALANCE. Please try again.',
        isError: true,
      },
    ]);
  } finally {
    setIsSending(false);
  }
}, [isSending, messages]);
 
 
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
        isLocalMessage: true,
        text: goal.label,
      },
      {
        id: timestamp + 1,
        role: 'assistant',
        isLocalMessage: true,
        text:
          `Your goal: ${goal.label}. Tell me a little more about your food preferences.`,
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
        <View style={styles.cartIndicatorRow}>
      <CartIcon size={18} color="#042217" />
      <Text style={styles.cartIndicatorText}>{itemCount}</Text>
    </View>
  </Pressable>
 
  {/* Profile menu button */}
  <Pressable
    style={styles.profileButton}
    onPress={() => setProfileMenuVisible(true)}
    accessibilityRole="button"
    accessibilityLabel="Open profile menu"
  >
    <Text style={styles.profileInitial}>
      {userInitial(user?.full_name)}
    </Text>
  </Pressable>
</View>
 
 
      {/* Chat messages */}
     
<ScrollView
  ref={scrollRef}
  style={styles.chatArea}
  contentContainerStyle={styles.chatContent}
  keyboardShouldPersistTaps="handled"
>
 
        <Text style={styles.sectionLabel}>
          YOUR PERSONAL NUTRITION COMPANION
        </Text>
 
       
{showHero && (
  <View
    style={styles.hero}
    onTouchStart={followTouch}
    onTouchMove={followTouch}
  >
    <AvocadoMascot mood={heroMood} size={140} gaze={gaze} />
    <Text style={styles.heroTitle}>
      {greetingWord}{firstName ? `, ${firstName}` : ''}!
    </Text>
    <Text style={styles.heroSubtitle}>
      I&apos;m your BALANCE AI companion. What are we eating today?
    </Text>
    <View style={styles.chipRow}>
      {[
        'Show me everything in the store',
        'A high-protein lunch',
        'What is avocado good for?',
      ].map((chip) => (
        <Pressable
          key={chip}
          style={styles.chip}
          onPress={() => sendMessage(localize(chip))}
          disabled={isSending}
        >
          <Text style={styles.chipText}>{chip}</Text>
        </Pressable>
      ))}
    </View>
  </View>
)}
 
{messages.map((message, index) =>
  showHero && index === 0 ? null : (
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
          <AvocadoMascot
            mood={message.isError ? 'sad' : 'idle'}
            size={30}
            animated={false}
          />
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
        <Text localize={message.isLocalMessage === true || message.isError === true}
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
      message.ui.length > 0 &&
      !(message.a2ui && message.a2ui.length > 0) && (
        <View style={styles.generatedUIContainer}>
          <DynamicUIRenderer
            blocks={message.ui}
            onAddProduct={(product) => {
              addItem({
                mealId: `product-${product.productId}`,
                name: product.name,
                price: product.price,
                imageUrl: product.image_url,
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
 
    {/* A2UI surfaces (the old UI is only a fallback when a2ui is empty) */}
    {message.role === 'assistant' &&
      message.a2ui &&
      message.a2ui.length > 0 && (
        <View style={styles.generatedUIContainer}>
          <A2UIRenderer
            surfaces={processMessages(message.a2ui)}
            onAction={(name, context) => {
                            if (name === 'customize_meal') {
                const customizeId = Number(context.productId);
                if (Number.isFinite(customizeId)) {
                  setCustomizingId(customizeId);
                }
                return;
              }
              if (name !== 'add_to_cart') return;
 
              const productId = Number(context.productId);
              const productName = String(context.name ?? '');
              const price = Number(context.price);
              const imageUrl =
                typeof context.imageUrl === 'string'
                  ? context.imageUrl
                  : null;
 
              if (!Number.isFinite(productId) || !Number.isFinite(price)) {
                return;
              }
 
              addItem({
                mealId: `product-${productId}`,
                name: productName,
                price,
                imageUrl,
                customization: [],
              });
 
              Alert.alert(
                'Added to Cart',
                `${productName} has been added to your cart.`
              );
            }}
          />
        </View>
      )}
  </View>
)
)}
 
{isSending && (
  <View style={styles.messageContainer}>
    <View style={styles.messageRow}>
      <View style={styles.avatar}>
        <AvocadoMascot mood="thinking" size={30} />
      </View>
      <View style={[styles.bubble, styles.assistantBubble]}>
        <Text style={styles.messageText}>Typing…</Text>
      </View>
    </View>
  </View>
)}
 
 
 
        {/* AI2UI interactive goal card */}
        {!goalSubmitted && (
          <View style={styles.goalCard}>
            <Text style={styles.cardEyebrow}>
              ✦ PERSONALIZE YOUR EXPERIENCE
            </Text>
 
            <Text style={styles.cardTitle}>
              What&apos;s your main goal?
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
        {speaking && (
          <Pressable style={styles.stopVoice} onPress={() => stopSpeaking()}>
            <Text style={styles.stopVoiceText}>🔊  Stop voice</Text>
          </Pressable>
        )}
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
            onPress={() => {
              stopSpeaking();
              setVoiceOpen(true);
            }}
            disabled={isSending}
            style={styles.micInputButton}
            accessibilityLabel="Talk to BALANCE"
          >
            <Text style={styles.micInputText}>🎤</Text>
          </Pressable>
 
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
<InBodyScreen visible={inbodyOpen} onClose={() => setInbodyOpen(false)} />
 
<VoiceScreen
  visible={voiceOpen}
  onClose={() => setVoiceOpen(false)}
  onSend={(text) => {
    setVoiceOpen(false);
    sendMessage(text, true);
  }}
/>
 
  <CustomizeMealSheet
  productId={customizingId}
  onClose={() => setCustomizingId(null)}
  onAddToCart={(meal) => {
    addItem({
      mealId: `product-${meal.productId}`,
      name: meal.isCustomized ? `${meal.name} (Custom)` : meal.name,
      price: meal.price,
      imageUrl: meal.imageUrl,
      customization: meal.isCustomized ? meal.customization : [],
    });
    setCustomizingId(null);
    setTimeout(() => {
      Alert.alert(
        'Added to Cart',
        `${meal.name} has been added to your cart.`
      );
    }, 400);
  }}
/>    
{/* Show the profile menu when requested */}
{profileMenuVisible && (
 
<ProfileMenu
  onClose={() => setProfileMenuVisible(false)}
  userName={user?.full_name}
  userEmail={user?.email}
  onOpenInBody={() => {
    setProfileMenuVisible(false);
    setInbodyOpen(true);
  }}
    onOpenDashboard={() => {
    setProfileMenuVisible(false);
    onOpenDashboard();
  }}
  onNewChat={() => {
    Alert.alert(
      'New conversation',
      'This deletes your saved conversation. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Start new',
          style: 'destructive',
          onPress: () => {
            setProfileMenuVisible(false);
            startNewConversation();
          },
        },
      ]
    );
  }}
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
 
  hero: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 22,
  },
 
  heroTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#042217',
    marginTop: 8,
    textAlign: 'center',
  },
 
  heroSubtitle: {
    fontSize: 15,
    color: '#4B5D53',
    marginTop: 6,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
 
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 16,
  },
 
  chip: {
    backgroundColor: '#E2ECE1',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 9,
    margin: 4,
  },
 
  chipText: {
    color: '#042217',
    fontSize: 13,
    fontWeight: '600',
  },
 
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: 'hidden',
    backgroundColor: '#E2ECE1',
    justifyContent: 'center',
    alignItems: 'center',
    marginEnd: 9,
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
    borderTopStartRadius: 5,
  },
 
  userBubble: {
    backgroundColor: '#042217',
    borderBottomEndRadius: 5,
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
    marginStart: 43,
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
    marginEnd: 10,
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
    marginStart: 8,
  },
 
  stopVoice: {
    alignSelf: 'center',
    backgroundColor: '#042217',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 8,
  },
 
  stopVoiceText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
 
  micInputButton: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: '#E2ECE1',
    alignItems: 'center',
    justifyContent: 'center',
    marginStart: 8,
  },
 
  micInputText: {
    fontSize: 17,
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
 
  profileInitial: {
    fontSize: 18,
    fontWeight: '800',
    color: '#042217',
  },
    mealRecommendation: {
    marginTop: 12,
    marginStart: 43,
  },
 
  mealSectionTitle: {
    color: '#042217',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  customizationSection: {
  marginTop: 12,
  marginStart: 43,
},
cartIndicator: {
  backgroundColor: '#E2ECE1',
  borderRadius: 20,
  paddingHorizontal: 10,
  paddingVertical: 9,
  marginEnd: 8,
},
 cartIndicatorRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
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
  paddingStart: 43,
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
