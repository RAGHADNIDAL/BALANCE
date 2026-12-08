import { Pressable, Text, View } from '../i18n/ui';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ScrollView,
  StyleSheet,
} from 'react-native';

import type { ImageSourcePropType } from 'react-native';

import { COLORS } from '../constants/colors';
import BalanceLogo from '../components/BalanceLogo';
import InBodyScreen from '../components/InBodyScreen';

// Meal data and local image assets
type Meal = {
  name: string;
  subtitle: string;
  image: ImageSourcePropType;
}; 

const meals: Meal[] = [
  {
    name: 'Chicken Power Bowl',
    subtitle: 'A colorful, balanced meal',
    image: require('../../assets/Chicken.png'),
  },
  {
    name: 'Kiwi Yogurt Parfait',
    subtitle: 'A refreshing breakfast idea',
    image: require('../../assets/snack4.png'),
  },
  {
    name: 'Berry Breakfast Bowl',
    subtitle: 'A delicious morning choice',
    image: require('../../assets/Berry.png'),
  },
  {
    name: 'Salmon & Vegetables',
    subtitle: 'Fresh and satisfying',
    image: require('../../assets/Salmon.png'),
  },
  {
    name: 'Creamy Oatmeal',
    subtitle: 'A comforting start to your day',
    image: require('../../assets/Creamy Oatmeall.png'),
  },
];

// Carousel animation settings
const AUTO_DELAY = 4000;
const TRANSITION_DURATION = 650;

// Intro animation settings
const INTRO_FADE_IN = 800;
const INTRO_HOLD = 650;
const INTRO_FADE_OUT = 550;

const normalizeIndex = (value: number) => {
  return ((value % meals.length) + meals.length) % meals.length;
};

// Button names: change them here
const BROWSE_BUTTON_LABEL = 'Order Meals';
const ASSISTANT_BUTTON_LABEL = 'Ask AI Assistant';

export default function WelcomeScreen({
  onBrowseMeals,
  onAskAssistant,
}: {
  // Main button: go to the meals page
  onBrowseMeals: () => void;
  // Second button: go to the AI assistant chat
  onAskAssistant: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
    // The free InBody analysis opens as a full screen
  const [inbodyOpen, setInbodyOpen] = useState(false);

  // Intro screen visibility
const [showIntro, setShowIntro] = useState(false);

  // Intro animation values
  const introOpacity = useRef(new Animated.Value(0)).current;
  const introScale = useRef(new Animated.Value(0.88)).current;

  // Current visible meal index
  const indexRef = useRef(0);

  // Prevent overlapping meal transitions
  const busyRef = useRef(false);

  // Keep all meal images mounted
  const imageOpacity = useRef(
    meals.map((_, i) => new Animated.Value(i === 0 ? 1 : 0))
  ).current;

  const imageRotation = useRef(
    meals.map(() => new Animated.Value(0))
  ).current;

  const imageScale = useRef(
    meals.map(() => new Animated.Value(1))
  ).current;

  // Meal information animation
  const infoOpacity = useRef(new Animated.Value(1)).current;

  // Automatic carousel timer
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const animationRef = useRef<Animated.CompositeAnimation | null>(
    null
  );

  // Clear the pending automatic transition
  const clearAutoTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  // Play the intro logo animation once
  useEffect(() => {
    const introAnimation = Animated.sequence([
      // Reveal the logo with a gentle scale effect
      Animated.parallel([
        Animated.timing(introOpacity, {
          toValue: 1,
          duration: INTRO_FADE_IN,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),

        Animated.timing(introScale, {
          toValue: 1,
          duration: INTRO_FADE_IN,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),

      // Keep the logo fully visible
      Animated.delay(INTRO_HOLD),

      // Fade out the logo
      Animated.timing(introOpacity, {
        toValue: 0,
        duration: INTRO_FADE_OUT,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    introAnimation.start(({ finished }) => {
      if (finished) {
        setShowIntro(false);
      }
    });

    return () => {
      introAnimation.stop();
    };
  }, [introOpacity, introScale]);

  // Change the selected meal with a smooth crossfade
  const changeMeal = useCallback(
    (requestedIndex: number) => {
      if (busyRef.current) {
        return;
      }

      const nextIndex = normalizeIndex(requestedIndex);
      const previousIndex = indexRef.current;

      if (nextIndex === previousIndex) {
        return;
      }

      // Cancel any pending automatic transition
      clearAutoTimer();

      busyRef.current = true;

      const outgoingOpacity = imageOpacity[previousIndex];
      const incomingOpacity = imageOpacity[nextIndex];

      const outgoingRotation = imageRotation[previousIndex];
      const incomingRotation = imageRotation[nextIndex];

      const outgoingScale = imageScale[previousIndex];
      const incomingScale = imageScale[nextIndex];

      // Prepare the incoming image
      incomingOpacity.setValue(0);
      incomingRotation.setValue(-1);
      incomingScale.setValue(0.92);

      // Prepare the outgoing image
      outgoingOpacity.setValue(1);
      outgoingRotation.setValue(0);
      outgoingScale.setValue(1);

      // Hide the previous meal details
      Animated.timing(infoOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }).start();

      // Animate both meal images simultaneously
      const transition = Animated.parallel([
        Animated.timing(outgoingOpacity, {
          toValue: 0,
          duration: TRANSITION_DURATION,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),

        Animated.timing(incomingOpacity, {
          toValue: 1,
          duration: TRANSITION_DURATION,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),

        Animated.timing(outgoingRotation, {
          toValue: 1,
          duration: TRANSITION_DURATION,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),

        Animated.timing(incomingRotation, {
          toValue: 0,
          duration: TRANSITION_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),

        Animated.timing(outgoingScale, {
          toValue: 0.92,
          duration: TRANSITION_DURATION,
          useNativeDriver: true,
        }),

        Animated.timing(incomingScale, {
          toValue: 1,
          duration: TRANSITION_DURATION,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);

      animationRef.current = transition;

      transition.start(({ finished }) => {
        animationRef.current = null;

        if (!finished) {
          busyRef.current = false;
          return;
        }

        // Ensure that only the selected image is visible
        imageOpacity.forEach((value, i) => {
          value.setValue(i === nextIndex ? 1 : 0);
        });

        // Reset rotation and scale values
        imageRotation.forEach((value) => {
          value.setValue(0);
        });

        imageScale.forEach((value) => {
          value.setValue(1);
        });

        // Update the active meal after the image transition
        indexRef.current = nextIndex;
        setIndex(nextIndex);

        // Reveal the matching meal information
        Animated.timing(infoOpacity, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }).start(() => {
          busyRef.current = false;
        });
      });
    },
    [
      clearAutoTimer,
      imageOpacity,
      imageRotation,
      imageScale,
      infoOpacity,
    ]
  );

  // Start automatic meal rotation only after the intro ends
  useEffect(() => {
    clearAutoTimer();

    if (!showIntro && playing) {
      timerRef.current = setTimeout(() => {
        changeMeal(indexRef.current + 1);
      }, AUTO_DELAY);
    }

    return () => {
      clearAutoTimer();
    };
  }, [
    index,
    playing,
    showIntro,
    changeMeal,
    clearAutoTimer,
  ]);

  // Clean up running animations and timers
  useEffect(() => {
    return () => {
      clearAutoTimer();
      animationRef.current?.stop();
    };
  }, [clearAutoTimer]);

  // Navigate to the previous meal
  const goPrevious = () => {
    changeMeal(indexRef.current - 1);
  };

  // Navigate to the next meal
  const goNext = () => {
    changeMeal(indexRef.current + 1);
  };

  // Toggle automatic meal rotation
  const togglePlaying = () => {
    setPlaying((current) => !current);
  };

  return (
    <View style={styles.root}>
      {/* Main welcome screen */}
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Brand header */}
        <View style={styles.header}>
          <View style={styles.brandContainer}>
            <BalanceLogo
              size="medium"
              showName={true}
              showSubtitle={true}
            />
          </View>

          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              AI-POWERED
            </Text>
          </View>
        </View>


        {/* Main heading */}
        <View style={styles.hero}>
          <Text style={styles.title}>
  <Text style={styles.titleItalic}>Eat well.</Text>
  {'\n'}
  <Text style={styles.titleItalic}>Feel more you.</Text>
</Text>

          <Text style={styles.description}>
            Personalized nutrition that fits your life.
          </Text>
        </View>

        {/* Animated meal carousel */}
        <View style={styles.carouselArea}>
          {/* Decorative green circles */}
          <View style={styles.outerCircle}>
            <View style={styles.innerCircle} />
          </View>

          {/* All images remain mounted during transitions */}
          {meals.map((meal, mealIndex) => {
            const rotate = imageRotation[mealIndex].interpolate({
              inputRange: [-1, 0, 1],
              outputRange: ['-12deg', '0deg', '12deg'],
            });

            return (
              <Animated.Image
                key={meal.name}
                source={meal.image}
                resizeMode="contain"
                style={[
                  styles.foodImage,
                  {
                    opacity: imageOpacity[mealIndex],
                    transform: [
                      { rotate },
                      { scale: imageScale[mealIndex] },
                    ],
                  },
                ]}
              />
            );
          })}

          {/* Floating decorative badge */}
          <View style={styles.decorativeBadge}>
            <Text style={styles.decorativeText}>
              ✦ Fresh inspiration
            </Text>
          </View>
        </View>

        {/* Animated meal information */}
        <Animated.View
          style={[
            styles.mealInfo,
            { opacity: infoOpacity },
          ]}
        >
          <Text style={styles.mealName}>
            {meals[index].name}
          </Text>

          <Text style={styles.mealSubtitle}>
            {meals[index].subtitle}
          </Text>
        </Animated.View>

        {/* Carousel navigation */}
        <View style={styles.controls}>
          {/* Previous meal button */}
          <Pressable
            style={({ pressed }) => [
              styles.arrowButton,
              pressed && styles.pressedButton,
            ]}
            onPress={goPrevious}
            accessibilityRole="button"
            accessibilityLabel="Previous meal"
          >
            <Text style={styles.arrowText}>‹</Text>
          </Pressable>

          {/* Meal indicators */}
          <View style={styles.dots}>
            {meals.map((meal, i) => (
              <Pressable
                key={meal.name}
                onPress={() => changeMeal(i)}
                style={[
                  styles.dot,
                  index === i && styles.activeDot,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Show ${meal.name}`}
                accessibilityState={{
                  selected: index === i,
                }}
              />
            ))}
          </View>

          {/* Next meal button */}
          <Pressable
            style={({ pressed }) => [
              styles.arrowButton,
              pressed && styles.pressedButton,
            ]}
            onPress={goNext}
            accessibilityRole="button"
            accessibilityLabel="Next meal"
          >
            <Text style={styles.arrowText}>›</Text>
          </Pressable>
        </View>

        {/* Automatic rotation control */}
        <Pressable
          style={styles.playButton}
          onPress={togglePlaying}
          accessibilityRole="button"
          accessibilityLabel={
            playing ? 'Pause rotation' : 'Play rotation'
          }
        >
          <Text style={styles.playText}>
            {playing
              ? 'Ⅱ Pause rotation'
              : '▶ Play rotation'}
          </Text>
        </Pressable>

        {/* Primary action - the meals page (easiest way) */}
        <Pressable
          style={({ pressed }) => [
            styles.mainButton,
            pressed && styles.pressedButton,
          ]}
          onPress={onBrowseMeals}
          accessibilityRole="button"
          accessibilityLabel={BROWSE_BUTTON_LABEL}
        >
          <Text style={styles.mainButtonText}>
            {BROWSE_BUTTON_LABEL} →
          </Text>
        </Pressable>

        {/* Second row: AI assistant + InBody, side by side */}
        <View style={styles.secondaryRow}>
          <Pressable
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.pressedButton,
            ]}
            onPress={onAskAssistant}
            accessibilityRole="button"
            accessibilityLabel={ASSISTANT_BUTTON_LABEL}
          >
            <Text
              style={styles.secondaryText}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              ✧ {ASSISTANT_BUTTON_LABEL}
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.pressedButton,
            ]}
            onPress={() => setInbodyOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Free InBody analysis"
          >
            <Text
              style={styles.secondaryText}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              ◈ InBody Analysis
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <InBodyScreen
        visible={inbodyOpen}
        onClose={() => setInbodyOpen(false)}
      />


      {/* Animated intro overlay */}
      {showIntro && (
        <View style={styles.introOverlay}>
          <Animated.Image
            source={require('../../assets/Image/logobalancee.png')}
            resizeMode="contain"
            style={[
              styles.introLogo,
              {
                opacity: introOpacity,
                transform: [
                  { scale: introScale },
                ],
              },
            ]}
            accessibilityLabel="BALANCE animated intro logo"
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Root container
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  // Main screen
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 70,
    paddingBottom: 45,
  },

  // Intro overlay
  
introOverlay: {
  position: 'absolute',
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  backgroundColor: COLORS.background,
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 100,
  elevation: 100,
},

  // Intro logo
  introLogo: {
    width: '85%',
    maxWidth: 350,
    height: 145,
  },
  // Header layout
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 34,
    gap: 8,
  },

  // Brand logo and name
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
  },

  brandLogo: {
    width: 50,
    height: 48,
    marginEnd: 1,
    tintColor: '#042217',
  },

  brandInfo: {
    justifyContent: 'center',
    flexShrink: 1,
  },

  brandName: {
    fontSize: 21,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.primary,
  },

  brandSubtitle: {
    fontSize: 7,
    fontWeight: '600',
    letterSpacing: 0.6,
    color: COLORS.textSecondary,
    marginTop: 4,
  },

  // AI badge
  badge: {
    backgroundColor: COLORS.sage,
    borderRadius: 30,
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexShrink: 0,
  },

  badgeText: {
    color: COLORS.primary,
    fontSize: 9,
    fontWeight: '700',
  },

  // Main heading and description
  hero: {
    alignItems: 'center',
    paddingHorizontal: 4,
  },

  title: {
  fontSize: 34,
  lineHeight: 44,
  textAlign: 'center',
  color: '#042217',
},

titleItalic: {
  fontFamily: 'Georgia',
  fontStyle: 'italic',
  color: '#042217',
},
  description: {
    color: COLORS.textSecondary,
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 14,
    marginBottom: 8,
  },

  // Carousel container
  carouselArea: {
    height: 345,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },

  // Large green circle
  outerCircle: {
    width: 320,
    height: 310,
    borderRadius: 155,
    borderWidth: 1,
    borderColor: '#CBDACB',
    backgroundColor: '#E9F1E7',
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Smaller decorative circle
  innerCircle: {
    width: 245,
    height: 245,
    borderRadius: 123,
    borderWidth: 1,
    borderColor: '#D3E0D1',
  },

  // Food images
  foodImage: {
    width: 340,
    height: 350,
    position: 'absolute',
    alignSelf: 'center',
  },

  // Floating label
  decorativeBadge: {
    position: 'absolute',
    right: 0,
    top: 37,
    backgroundColor: COLORS.white,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 18,
    elevation: 3,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },

  decorativeText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '600',
  },

  // Meal details
  mealInfo: {
    alignItems: 'center',
    gap: 7,
  },

  mealName: {
    fontSize: 23,
    color: COLORS.primary,
    fontFamily: 'serif',
    textAlign: 'center',
  },

  mealSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    textAlign: 'center',
  },

  // Carousel controls
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 22,
    marginBottom: 7,
  },

  arrowButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },

  arrowText: {
    fontSize: 29,
    color: COLORS.primary,
    lineHeight: 34,
  },

  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },

  dot: {
    width: 9,
    height: 9,
    backgroundColor: '#C5D3C6',
    borderRadius: 10,
  },

  activeDot: {
    width: 24,
    backgroundColor: COLORS.primary,
  },

  // Playback control
  playButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 12,
  },

  playText: {
    fontSize: 12,
    color: COLORS.textSecondary,
  },

  // Primary button
  mainButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 35,
    paddingVertical: 19,
    alignItems: 'center',
  },

  mainButtonText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },

   // Row that holds the two small buttons
  secondaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
  },

  // Small outlined button (thin green frame)
  secondaryButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.forest,
    borderRadius: 30,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },

  secondaryText: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: '600',
  },

  // Feedback message
  feedback: {
    color: COLORS.primary,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 10,
  },

  // Press interaction
  pressedButton: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
    // Free InBody button
  freeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.forest,
    borderRadius: 35,
    paddingVertical: 16,
    marginTop: 4,
  },
  freeButtonText: {
    color: COLORS.primary,
    fontSize: 20,
    fontWeight: '900',
  },
  freeBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginStart: 10,
  },
  freeBadgeText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
    // InBody button: same look as the assistant button, but closer to it
  inbodyButton: {
    paddingHorizontal: 18,
    paddingBottom: 18,
    paddingTop: 0,
    alignItems: 'center',
  },
});