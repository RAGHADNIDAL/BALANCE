import { signOutFromGoogle } from './src/services/googleSignIn';
import { LanguageProvider, useLanguage } from './src/i18n/LanguageContext';
import LanguageScreen from './src/screens/LanguageScreen';
import LanguageSwitcher from './src/i18n/LanguageSwitcher';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { View } from './src/i18n/ui';
import { StatusBar } from 'expo-status-bar';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';

import WelcomeScreen from './src/screens/WelcomeScreen';
import AuthScreen from './src/screens/AuthScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import AIChatScreen from './src/screens/AIChatScreen';
import ProductsScreen from './src/screens/ProductsScreen';
import CartScreen from './src/screens/CartScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import OrderReviewScreen from './src/screens/OrderReviewScreen';
import OrderTrackingScreen from './src/screens/OrderTrackingScreen';
import DashboardScreen from './src/screens/DashboardScreen';

import { CartProvider, useCart } from './src/context/CartContext';
import type { DeliveryDetails } from './src/screens/OrderReviewScreen';
import {
  getAccessToken,
  deleteAccessToken,
} from './src/services/tokenStorage';
import { getCurrentUser, type Order } from './src/services/api';

// The original Adobe Express animation
const introVideo = require('./assets/videos/balance-intro.mp4');

function AnimatedLogoIntro({
  onFinish,
}: {
  onFinish: () => void;
}) {
  // Create a video player for the intro
  const player = useVideoPlayer(introVideo, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.muted = true;
    videoPlayer.play();
  });

  // Open the welcome page when the video finishes
  useEventListener(player, 'playToEnd', () => {
    onFinish();
  });

  // Avoid getting stuck if the video cannot play
  useEventListener(player, 'statusChange', ({ status }) => {
    if (status === 'error') {
      onFinish();
    }
  });

  return (
    <View style={styles.introScreen}>
      <StatusBar style="dark" />

      <VideoView
        player={player}
        style={styles.introVideo}
        nativeControls={false}
        contentFit="contain"
      />
    </View>
  );
}

function BalanceApp() {
  const { clearCart } = useCart();
  const { ready, hasChosenLanguage } = useLanguage();
  // Track whether the user is authenticated
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // Identify each authenticated session
  const [sessionVersion, setSessionVersion] = useState(0);
  
  // Manage navigation between application screens
  const [currentScreen, setCurrentScreen] = useState<
    | 'welcome'
    | 'auth'
    | 'forgot'
    | 'chat'
    | 'products'
    | 'cart'
    | 'checkout'
    | 'review'
    | 'tracking'
    | 'dashboard'
  >('welcome');

  // Which screen the cart's back button returns to
  const [cartReturn, setCartReturn] = useState<'products' | 'chat'>('chat');

  // Which screen the meals page's back button returns to
  const [productsReturn, setProductsReturn] = useState<
    'welcome' | 'dashboard'
  >('welcome');

  // Where to go after the user logs in: the button they pressed first
  const [afterLogin, setAfterLogin] = useState<'products' | 'chat'>('chat');

  // Store delivery details while navigating
  const [deliveryDetails, setDeliveryDetails] =
    useState<DeliveryDetails | null>(null);

  // The order being tracked
  const [activeOrder, setActiveOrder] = useState<Order | null>(null);

  // Skip intro video on web only
  const [introFinished, setIntroFinished] = useState(
    Platform.OS === 'web'
  );

  // Log out and clear user-specific data
  const handleLogout = async () => {
    try {
      // Remove the saved JWT from secure storage
      await deleteAccessToken();
      await signOutFromGoogle();

      // Mark the user as logged out
      setIsAuthenticated(false);
      // Reset session-specific screens
      setSessionVersion((version) => version + 1);
      // Clear shopping cart, checkout data and the tracked order
      clearCart();
      setDeliveryDetails(null);
      setActiveOrder(null);

      // Return to the login screen
      setCurrentScreen('auth');
    } catch (error) {
      console.error('Unable to complete logout', error);
    }
  };

  // Check for a previously authenticated session
  const [sessionChecked, setSessionChecked] = useState(
    Platform.OS === 'web'
  );

  useEffect(() => {
    if (Platform.OS === 'web') {
      return;
    }

    let cancelled = false;

    async function restoreSession() {
      try {
        const token = await getAccessToken();

        if (!token) {
          return;
        }

        const user = await getCurrentUser(token);

        if (!cancelled && user) {
          // The backend verified the saved access token
          setIsAuthenticated(true);
          setCurrentScreen('chat');
        }
      } catch {
        // Keep the current screen if verification fails
      } finally {
        if (!cancelled) {
          setSessionChecked(true);
        }
      }
    }

    restoreSession();

    return () => {
      cancelled = true;
    };
  }, 
  []);


  if (!ready) return <View style={styles.introScreen} />;
  if (!hasChosenLanguage) return <LanguageScreen />;

  // Wait for native session verification
  if (!sessionChecked) {
    return (
      <View style={styles.introScreen}>
        <StatusBar style="dark" />
      </View>
    );
  }

  // Show the animated logo before the welcome screen
  if (!introFinished) {
    return (
      <AnimatedLogoIntro
        onFinish={() => setIntroFinished(true)}
      />
    );
  }

  return (
    <View style={styles.appContainer}>
      <LanguageSwitcher />
      <StatusBar style="dark" />

      {currentScreen === 'welcome' ? (
        <WelcomeScreen
          onBrowseMeals={() => {
            // The meals page returns to the welcome page
            setProductsReturn('welcome');

            if (isAuthenticated) {
              setCurrentScreen('products');
            } else {
              setAfterLogin('products');
              setCurrentScreen('auth');
            }
          }}
          onAskAssistant={() => {
            if (isAuthenticated) {
              setCurrentScreen('chat');
            } else {
              setAfterLogin('chat');
              setCurrentScreen('auth');
            }
          }}
        />
      ) : currentScreen === 'auth' ? (
        <AuthScreen
          onBack={() => setCurrentScreen('welcome')}
          onContinue={() => {
            setIsAuthenticated(true);
            setCurrentScreen(afterLogin);
          }}
          onForgotPassword={() => setCurrentScreen('forgot')}
        />
      ) : currentScreen === 'forgot' ? (
        <ForgotPasswordScreen
          onBack={() => setCurrentScreen('auth')}
          onDone={() => setCurrentScreen('auth')}
        />
      ) : currentScreen === 'products' ? (
        <ProductsScreen
          onBack={() => setCurrentScreen(productsReturn)}
          onOpenAssistant={() => setCurrentScreen('chat')}
          onOpenCart={() => {
            setCartReturn('products');
            setCurrentScreen('cart');
          }}
        />
      ) : currentScreen === 'chat' ? (
        <AIChatScreen
          key={sessionVersion}
        onBack={() => setCurrentScreen('welcome')}
        onOpenCart={() => {
           setCartReturn('chat');
           setCurrentScreen('cart');
      }}
          onOpenDashboard={() => setCurrentScreen('dashboard')}
          onLogout={handleLogout}
        />
      ) : currentScreen === 'dashboard' ? (
        <DashboardScreen
          onBack={() => setCurrentScreen('chat')}
          onBrowseMeals={() => {
            // The meals page returns to the dashboard
            setProductsReturn('dashboard');
            setCurrentScreen('products');
          }}
        />
      ) : currentScreen === 'cart' ? (
        <CartScreen
          onBack={() => setCurrentScreen(cartReturn)}
          onCheckout={() => setCurrentScreen('checkout')}
        />
      ) : currentScreen === 'checkout' ? (
        <CheckoutScreen
          onBack={() => setCurrentScreen('cart')}
          initialDetails={deliveryDetails}
          onReview={(details) => {
            setDeliveryDetails(details);
            setCurrentScreen('review');
          }}
        />
      ) : currentScreen === 'review' && deliveryDetails ? (
        <OrderReviewScreen
          deliveryDetails={deliveryDetails}
          onBack={() => setCurrentScreen('checkout')}
          onPlaced={(order) => {
            clearCart();
            setActiveOrder(order);
            setCurrentScreen('tracking');
          }}
        />
      ) : currentScreen === 'tracking' && activeOrder ? (
        <OrderTrackingScreen
          order={activeOrder}
          onDone={() => setCurrentScreen('products')}
        />
      ) : (
        // Safety net: a screen name that does not match shows the
        // welcome page, never the checkout by mistake
        <WelcomeScreen
          onBrowseMeals={() => {
            setProductsReturn('welcome');
            setCurrentScreen(isAuthenticated ? 'products' : 'auth');
          }}
          onAskAssistant={() =>
            setCurrentScreen(isAuthenticated ? 'chat' : 'auth')
          }
        />
      )}
    </View>
  );
}

export default function App() {
  return (
    <LanguageProvider>
    <CartProvider>
    <BalanceApp />
    </CartProvider>
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: '#F5F7F2',
  },

  introScreen: {
    flex: 1,
    backgroundColor: '#F5F7F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  introVideo: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F5F7F2',
    
  },
});