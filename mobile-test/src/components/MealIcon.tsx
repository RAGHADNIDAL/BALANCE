import Svg, { Circle, Path } from 'react-native-svg';
import type { MealTabKey } from '../constants/mealTabs';

type Props = {
  name: MealTabKey;
  size?: number;
  color?: string;
};

// Simple line icons for the meal categories (no extra package needed)
export default function MealIcon({
  name,
  size = 26,
  color = '#1E3A2E',
}: Props) {
  const line = {
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'breakfast' && (
        <>
          {/* cup + steam */}
          <Path d="M4 10h12v3.5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V10z" {...line} />
          <Path d="M16 11h1.2a2.4 2.4 0 0 1 0 4.8H16" {...line} />
          <Path d="M8 3.5v3M12 3.5v3" {...line} />
          <Path d="M5 21h10" {...line} />
        </>
      )}
      {name === 'lunch' && (
        <>
          {/* bowl */}
          <Path d="M3 11.5h18a8 8 0 0 1-8 8h-2a8 8 0 0 1-8-8z" {...line} />
          <Path d="M8 8.5c0-1.7 1.8-3 4-3s4 1.3 4 3" {...line} />
          <Path d="M9 22h6" {...line} />
        </>
      )}
      {name === 'dinner' && (
        <>
          {/* plate with fork and knife */}
          <Circle cx={12} cy={12} r={5} {...line} />
          <Path d="M3.5 4v5.5a1.5 1.5 0 0 0 3 0V4M5 4v16" {...line} />
          <Path d="M20.5 4c-2 1.5-2.5 5-.5 7.5V20" {...line} />
        </>
      )}
      {name === 'sweet' && (
        <>
          {/* cupcake */}
          <Path d="M6 12.5h12l-1.4 7.5H7.4L6 12.5z" {...line} />
          <Path
            d="M5.5 12.5a3.5 3.5 0 0 1 2.2-3.2 4.3 4.3 0 0 1 8.6 0 3.5 3.5 0 0 1 2.2 3.2"
            {...line}
          />
          <Circle cx={12} cy={4.2} r={1.1} {...line} />
        </>
      )}
      {name === 'salad' && (
        <>
          {/* leaf */}
          <Path d="M5 19C5 10.5 10 5 19.5 4.5 19.5 14 14 19.5 5 19z" {...line} />
          <Path d="M5 19l8-8" {...line} />
        </>
      )}
    </Svg>
  );
}