import { useEffect } from 'react';
import { checkBackendHealth } from './src/services/api';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';

import WelcomeScreen from './src/screens/WelcomeScreen';
import AuthScreen from './src/screens/AuthScreen';
import AIChatScreen from './src/screens/AIChatScreen';
import CartScreen from './src/screens/CartScreen';
import CheckoutScreen from './src/screens/CheckoutScreen';
import OrderReviewScreen from './src/screens/OrderReviewScreen';
import OrderConfirmationScreen from './src/screens/OrderConfirmationScreen';

import { CartProvider, useCart } from './src/context/CartContext';
import type { DeliveryDetails } from './src/screens/OrderReviewScreen';
import {
  getAccessToken,
  deleteAccessToken,
} from './src/services/tokenStorage';
import { getCurrentUser } from './src/services/api';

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
  // Track whether the user is authenticated
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // Identify each authenticated session
  const [sessionVersion, setSessionVersion] = useState(0);

  // Manage navigation between application screens
  const [currentScreen, setCurrentScreen] = useState<
    | 'welcome'
    | 'auth'
    | 'chat'
    | 'cart'
    | 'checkout'
    | 'review'
    | 'confirmation'
  >('welcome');

  // Store delivery details while navigating
  const [deliveryDetails, setDeliveryDetails] =
    useState<DeliveryDetails | null>(null);

  // Skip intro video on web only
  const [introFinished, setIntroFinished] = useState(
    Platform.OS === 'web'
  );
  
  // Log out and remove user-specific temporary data
// Log out and clear user-specific data
const handleLogout = async () => {
  try {
    // Remove the saved JWT from secure storage
    await deleteAccessToken();

    // Mark the user as logged out
    setIsAuthenticated(false);
   // Reset session-specific screens
    setSessionVersion((version) => version + 1);
    // Clear shopping cart and checkout data
    clearCart();
    setDeliveryDetails(null);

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
  }, []);

// Wait for native session verification
if (!sessionChecked) {
  return (
    <View style={styles.introScreen}>
      <StatusBar style="dark" />
    </View>
  );
}
// Prevent unauthenticated users from viewing protected screens
const protectedScreens = [
  'chat',
  'cart',
  'checkout',
  'review',
  'confirmation',
];

const activeScreen =
  !isAuthenticated && protectedScreens.includes(currentScreen)
    ? 'auth'
    : currentScreen;
  // Show the animated logo before the welcome screen
  if (!introFinished) {
    return (
      <AnimatedLogoIntro
        onFinish={() => setIntroFinished(true)}
      />
    );
  }

  // Share shopping cart data across all application screens
  return (
    <View style={styles.appContainer}>
        <StatusBar style="dark" />

        {currentScreen === 'welcome' ? (
          <WelcomeScreen
            onStart={() => setCurrentScreen('auth')}
          />
        ) : currentScreen === 'auth' ? (
<AuthScreen
  onBack={() => setCurrentScreen('welcome')}
  onContinue={() => {
    setIsAuthenticated(true);
    setCurrentScreen('chat');
  }}
/>        ) : currentScreen === 'chat' ? (
          
<AIChatScreen
  key={sessionVersion}
  onBack={handleLogout}
  onOpenCart={() => setCurrentScreen('cart')}
  onLogout={handleLogout}
/>

        ) : currentScreen === 'cart' ? (
          <CartScreen
            onBack={() => setCurrentScreen('chat')}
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
            onConfirm={() => setCurrentScreen('confirmation')}
          />
        ) : currentScreen === 'confirmation' ? (
          <OrderConfirmationScreen
            onBackToChat={() => setCurrentScreen('chat')}
          />
        ) : (
          <CheckoutScreen
            onBack={() => setCurrentScreen('cart')}
            initialDetails={deliveryDetails}
            onReview={(details) => {
              setDeliveryDetails(details);
              setCurrentScreen('review');
            }}
          />
        )}
          </View>
  );
}
export default function App() {
  return (
    <CartProvider>
      <BalanceApp />
    </CartProvider>
  );
}
const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: '#F6F8F2',
  },

  introScreen: {
    flex: 1,
    backgroundColor: '#F6F8F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  introVideo: {
    width: '100%',
    height: '100%',
    backgroundColor: '#F6F8F2',
  },
});
