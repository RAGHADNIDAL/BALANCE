import { useState } from 'react';
import { Animated } from 'react-native';

// react-native-web 0.21 does not export RN's useAnimatedValue hook.
// A lazy state initializer keeps one animation object for each mounted component.
export function useAnimatedValue(initialValue: number): Animated.Value {
  const [value] = useState(() => new Animated.Value(initialValue));
  return value;
}
