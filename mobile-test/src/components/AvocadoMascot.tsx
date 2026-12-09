import { useAnimatedValue } from '../hooks/useAnimatedValue';
import { View } from '../i18n/ui';
import { useEffect, useId, useState } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from 'react-native-svg';
 
export type MascotMood = 'idle' | 'happy' | 'thinking' | 'sad';
 
type Props = {
  mood?: MascotMood;
  size?: number;
  // Where the eyes look: each value from -1 to 1
  gaze?: { x: number; y: number };
  // false = no floating/blinking (for small avatars)
  animated?: boolean;
};
 
const SHAPE =
  'M100 14 C138 14 150 64 168 108 C186 152 170 214 100 214 ' +
  'C30 214 14 152 32 108 C50 64 62 14 100 14 Z';
 
export default function AvocadoMascot({
  mood = 'idle',
  size = 120,
  gaze,
  animated = true,
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const skinId = `skin${uid}`;
  const fleshId = `flesh${uid}`;
  const pitId = `pit${uid}`;
 
  const float = useAnimatedValue(0);
  const hop = useAnimatedValue(0);
  const [blink, setBlink] = useState(false);
 
  // Gentle floating up and down
  useEffect(() => {
    if (!animated) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [animated, float]);
 
  // A small hop every time the mood becomes happy
  useEffect(() => {
    if (!animated || mood !== 'happy') return;
    Animated.sequence([
      Animated.timing(hop, {
        toValue: 1,
        duration: 170,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(hop, {
        toValue: 0,
        duration: 220,
        easing: Easing.bounce,
        useNativeDriver: true,
      }),
    ]).start();
  }, [mood, animated, hop]);
 
  // Blink every few seconds
  useEffect(() => {
    if (!animated) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (cancelled) return;
        setBlink(true);
        timer = setTimeout(() => {
          if (cancelled) return;
          setBlink(false);
          schedule();
        }, 140);
      }, 2200 + Math.random() * 2200);
    };
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [animated]);
 
  const translateY = Animated.add(
    float.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.04] }),
    hop.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.14] })
  );
 
  // Eye position
  let gx = (gaze?.x ?? 0) * 4;
  let gy = (gaze?.y ?? 0) * 3;
  if (mood === 'thinking') {
    gx = 3;
    gy = -3;
  }
  const eyes = [78 + gx, 122 + gx];
  const eyeY = 90 + gy;
 
  const drawEye = (cx: number) => {
    if (mood === 'happy') {
      // ^ ^ eyes
      return (
        <Path
          key={cx}
          d={`M${cx - 8} ${eyeY + 3} Q${cx} ${eyeY - 9} ${cx + 8} ${eyeY + 3}`}
          stroke="#1f2a1a"
          strokeWidth={4}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    if (blink) {
      return (
        <Path
          key={cx}
          d={`M${cx - 8} ${eyeY} Q${cx} ${eyeY + 5} ${cx + 8} ${eyeY}`}
          stroke="#1f2a1a"
          strokeWidth={3.5}
          strokeLinecap="round"
          fill="none"
        />
      );
    }
    return (
      <G key={cx}>
        <Ellipse cx={cx} cy={eyeY} rx={7} ry={mood === 'sad' ? 7 : 8} fill="#1f2a1a" />
        <Circle cx={cx + 2.2} cy={eyeY - 3} r={2.4} fill="#ffffff" />
      </G>
    );
  };
 
  const mouth = () => {
    switch (mood) {
      case 'happy':
        return (
          <Path
            d="M86 112 Q100 134 114 112 Z"
            fill="#7a2d2d"
            stroke="#1f2a1a"
            strokeWidth={3}
            strokeLinejoin="round"
          />
        );
      case 'thinking':
        return <Ellipse cx={104} cy={116} rx={5} ry={6} fill="#1f2a1a" />;
      case 'sad':
        return (
          <Path
            d="M88 120 Q100 108 112 120"
            stroke="#1f2a1a"
            strokeWidth={3.5}
            strokeLinecap="round"
            fill="none"
          />
        );
      default:
        return (
          <Path
            d="M89 112 Q100 124 111 112"
            stroke="#1f2a1a"
            strokeWidth={3.5}
            strokeLinecap="round"
            fill="none"
          />
        );
    }
  };
 
  const height = (size * 240) / 200;
 
  return (
    <Animated.View
      style={{ width: size, height, transform: [{ translateY }] }}
      pointerEvents="none"
    >
      <Svg width={size} height={height} viewBox="0 0 200 240">
        <Defs>
          <LinearGradient id={skinId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#4f8a35" />
            <Stop offset="1" stopColor="#2c5420" />
          </LinearGradient>
          <RadialGradient id={fleshId} cx="50%" cy="40%" r="65%">
            <Stop offset="0" stopColor="#f6f9c4" />
            <Stop offset="0.6" stopColor="#d4e68a" />
            <Stop offset="1" stopColor="#9cc654" />
          </RadialGradient>
          <RadialGradient id={pitId} cx="40%" cy="35%" r="70%">
            <Stop offset="0" stopColor="#c98a52" />
            <Stop offset="1" stopColor="#6f3d1c" />
          </RadialGradient>
        </Defs>
 
        {/* ground shadow */}
        <Ellipse cx={100} cy={228} rx={44} ry={7} fill="#000000" opacity={0.12} />
 
        {/* stem */}
        <Path d="M96 16 Q100 4 108 8 Q106 16 104 18 Z" fill="#2c5420" />
 
        {/* skin + flesh */}
        <Path d={SHAPE} fill={`url(#${skinId})`} />
        <G transform="translate(13 15.6) scale(0.87)">
          <Path d={SHAPE} fill={`url(#${fleshId})`} />
        </G>
 
        {/* pit */}
        <Circle cx={100} cy={160} r={33} fill={`url(#${pitId})`} />
        <Ellipse cx={90} cy={148} rx={9} ry={6} fill="#ffffff" opacity={0.25} />
 
        {/* cheeks */}
        <Ellipse cx={62} cy={106} rx={9} ry={6} fill="#ff8a8a" opacity={0.45} />
        <Ellipse cx={138} cy={106} rx={9} ry={6} fill="#ff8a8a" opacity={0.45} />
 
        {/* face */}
        {eyes.map(drawEye)}
        {mouth()}
 
        {/* thinking bubbles */}
        {mood === 'thinking' && (
          <G>
            <Circle cx={160} cy={44} r={5} fill="#9cc654" opacity={0.9} />
            <Circle cx={172} cy={28} r={7} fill="#9cc654" opacity={0.8} />
            <Circle cx={188} cy={8} r={9} fill="#9cc654" opacity={0.7} />
          </G>
        )}
      </Svg>
    </Animated.View>
  );
}
 
// Small wrapper for chat rows
export function MascotAvatar({ mood = 'idle' }: { mood?: MascotMood }) {
  return (
    <View style={{ width: 34, height: 41, marginEnd: 9 }}>
      <AvocadoMascot mood={mood} size={34} animated={false} />
    </View>
  );
}
 
