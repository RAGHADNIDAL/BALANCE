import Svg, { Circle, Path } from 'react-native-svg';

type Props = {
  size?: number;
  color?: string;
};

// One shopping-cart icon used on every screen (instead of emoji,
// which look different on each phone).
export default function CartIcon({
  size = 22,
  color = '#042217',
}: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M2.5 3.5h2.4l2.1 11.2a1.6 1.6 0 0 0 1.6 1.3h8.6a1.6 1.6 0 0 0 1.55-1.2L20.5 8H5.7"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={9.5} cy={19.7} r={1.4} fill={color} />
      <Circle cx={16.8} cy={19.7} r={1.4} fill={color} />
    </Svg>
  );
}