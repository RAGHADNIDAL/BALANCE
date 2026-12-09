import { Text, View } from '../i18n/ui';
import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

export type SegmentStatus = 'low' | 'normal' | 'high';

export type DiagramSegment = {
  key: string;
  value: number;
  status: SegmentStatus;
};

// Colors that glow on the dark panel
const STATUS_COLOR: Record<SegmentStatus, string> = {
  low: '#F59E6B',
  normal: '#7FD6A0',
  high: '#7CC4F2',
};

const STATUS_LABEL: Record<SegmentStatus, string> = {
  low: 'Low',
  normal: 'Standard',
  high: 'High',
};

const NEUTRAL = '#C7CBB8';

// The drawing is made in a 300 x 440 box and scaled to the screen
const BOX_W = 300;
const BOX_H = 440;

const HEAD =
  'M150 17 C163 17 171 28 171 41 C171 55 162 66 150 66 C138 66 129 55 129 41 C129 28 137 17 150 17 Z';
const NECK = 'M141 62 L159 62 L161 82 L139 82 Z';
const TRUNK =
  'M114 90 C128 80 172 80 186 90 L183 150 C181 172 178 192 180 214 C168 224 132 224 120 214 C122 192 119 172 117 150 Z';
// Right arm (left side of the picture); the left arm is its mirror image
const ARM =
  'M108 92 C97 94 90 104 88 120 L80 180 C78 194 76 208 78 224 L80 248 C82 257 93 257 95 248 L97 224 C99 208 102 192 104 180 L110 140 C111 120 111 104 110 94 Z';
const LEG =
  'M120 224 Q133 214 147 222 C150 262 146 302 144 340 L141 392 C140 404 123 406 121 398 L124 340 C122 302 116 262 120 224 Z';

const MIRROR = 'translate(300 0) scale(-1 1)';

type Part = {
  key: string;
  label: string;
  path: string;
  mirror?: boolean;
  // Info card (top-left corner, in drawing units)
  card: { x: number; y: number };
  // Where the thin line leaves the card and where it touches the body
  from: { x: number; y: number };
  to: { x: number; y: number };
};

const CARD_W = 74;
const CARD_H = 58;

const PARTS: Part[] = [
  {
    key: 'right_arm',
    label: 'Right Arm',
    path: ARM,
    card: { x: 4, y: 70 },
    from: { x: 78, y: 99 },
    to: { x: 89, y: 118 },
  },
  {
    key: 'left_arm',
    label: 'Left Arm',
    path: ARM,
    mirror: true,
    card: { x: 222, y: 70 },
    from: { x: 222, y: 99 },
    to: { x: 211, y: 118 },
  },
  {
    key: 'trunk',
    label: 'Trunk',
    path: TRUNK,
    card: { x: 4, y: 180 },
    from: { x: 78, y: 209 },
    to: { x: 132, y: 190 },
  },
  {
    key: 'right_leg',
    label: 'Right Leg',
    path: LEG,
    card: { x: 4, y: 300 },
    from: { x: 78, y: 329 },
    to: { x: 133, y: 305 },
  },
  {
    key: 'left_leg',
    label: 'Left Leg',
    path: LEG,
    mirror: true,
    card: { x: 222, y: 300 },
    from: { x: 222, y: 329 },
    to: { x: 167, y: 305 },
  },
];

export default function BodyDiagram({
  segments,
  width,
}: {
  segments: DiagramSegment[];
  width?: number;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const panelWidth = width ?? screenWidth - 40;
  const scale = panelWidth / BOX_W;
  const panelHeight = BOX_H * scale;

  const byKey = Object.fromEntries(segments.map((s) => [s.key, s]));

  // The cards appear one after the other
  const [fades] = useState(() => PARTS.map(() => new Animated.Value(0)));
  useEffect(() => {
    Animated.stagger(
      110,
      fades.map((fade) =>
        Animated.timing(fade, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        })
      )
    ).start();
  }, [fades]);

  const colorOf = (key: string) => {
    const seg = byKey[key];
    return seg ? STATUS_COLOR[seg.status] : NEUTRAL;
  };

  return (
    <View style={[styles.panel, { width: panelWidth, height: panelHeight }]}>
      <Svg width={panelWidth} height={panelHeight} viewBox={`0 0 ${BOX_W} ${BOX_H}`}>
        <Defs>
          <RadialGradient id="panelBg" cx="50%" cy="45%" r="65%">
            <Stop offset="0" stopColor="#2F5A47" />
            <Stop offset="1" stopColor="#0F1F17" />
          </RadialGradient>
          <RadialGradient id="halo" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#7FD6A0" stopOpacity="0.28" />
            <Stop offset="1" stopColor="#7FD6A0" stopOpacity="0" />
          </RadialGradient>
        </Defs>

        <Rect width={BOX_W} height={BOX_H} rx={22} fill="url(#panelBg)" />
        <Ellipse cx={150} cy={220} rx={95} ry={195} fill="url(#halo)" />

        {/* Head and neck */}
        <Path d={HEAD} fill={NEUTRAL} fillOpacity={0.25} stroke={NEUTRAL} strokeWidth={1.5} />
        <Path
          d={NECK}
          fill={NEUTRAL}
          fillOpacity={0.18}
          stroke={NEUTRAL}
          strokeOpacity={0.6}
          strokeWidth={1}
        />

        {/* Body parts: soft glow underneath, colored outline on top */}
        {PARTS.map((part) => {
          const color = colorOf(part.key);
          return (
            <G key={part.key} transform={part.mirror ? MIRROR : undefined}>
              <Path
                d={part.path}
                fill={color}
                fillOpacity={0.22}
                stroke={color}
                strokeOpacity={0.18}
                strokeWidth={8}
                strokeLinejoin="round"
              />
              <Path
                d={part.path}
                fill={color}
                fillOpacity={0.14}
                stroke={color}
                strokeWidth={1.6}
                strokeLinejoin="round"
              />
            </G>
          );
        })}

        {/* Thin "x-ray" lines: spine, ribs, pelvis and joints */}
        <G
          stroke="#FFFFFF"
          strokeOpacity={0.35}
          strokeWidth={1}
          fill="none"
          strokeLinecap="round"
        >
          <Path d="M150 84 L150 218" />
          <Path d="M150 100 Q134 102 126 112" />
          <Path d="M150 100 Q166 102 174 112" />
          <Path d="M150 118 Q132 120 124 130" />
          <Path d="M150 118 Q168 120 176 130" />
          <Path d="M150 136 Q134 138 128 148" />
          <Path d="M150 136 Q166 138 172 148" />
          <Path d="M124 214 Q150 196 176 214" />
          <Circle cx={116} cy={96} r={3} />
          <Circle cx={184} cy={96} r={3} />
          <Circle cx={86} cy={180} r={3} />
          <Circle cx={214} cy={180} r={3} />
          <Circle cx={132} cy={334} r={3.5} />
          <Circle cx={168} cy={334} r={3.5} />
        </G>

        {/* Lines from each card to its body part */}
        {PARTS.map((part) => {
          const color = colorOf(part.key);
          return (
            <G key={`line-${part.key}`}>
              <Line
                x1={part.from.x}
                y1={part.from.y}
                x2={part.to.x}
                y2={part.to.y}
                stroke={color}
                strokeOpacity={0.8}
                strokeWidth={1}
                strokeDasharray="2 3"
              />
              <Circle cx={part.to.x} cy={part.to.y} r={2.6} fill={color} />
            </G>
          );
        })}
      </Svg>

      {/* Info cards */}
      {PARTS.map((part, index) => {
        const seg = byKey[part.key];
        if (!seg) {
          return null;
        }
        const color = STATUS_COLOR[seg.status];
        return (
          <Animated.View
            key={part.key}
            style={[
              styles.card,
              {
                left: part.card.x * scale,
                top: part.card.y * scale,
                width: CARD_W * scale,
                height: CARD_H * scale,
                opacity: fades[index],
                transform: [
                  {
                    translateY: fades[index].interpolate({
                      inputRange: [0, 1],
                      outputRange: [10, 0],
                    }),
                  },
                ],
              },
            ]}
          >
            <Text style={styles.cardLabel} numberOfLines={1}>
              {part.label}
            </Text>
            <Text style={styles.cardValue}>{Math.round(seg.value)}%</Text>
            <Text style={[styles.cardStatus, { color }]}>
              {STATUS_LABEL[seg.status]}
            </Text>
          </Animated.View>
        );
      })}

      {/* Legend */}
      <View style={styles.legend}>
        {(
          [
            ['low', 'Below 90'],
            ['normal', 'Normal'],
            ['high', 'Above 110'],
          ] as [SegmentStatus, string][]
        ).map(([status, label]) => (
          <View key={status} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: STATUS_COLOR[status] }]} />
            <Text style={styles.legendText}>{label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    alignSelf: 'center',
    borderRadius: 24,
    overflow: 'hidden',
  },
  card: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 14,
    paddingHorizontal: 9,
    justifyContent: 'center',
  },
  cardLabel: {
    fontSize: 10,
    color: '#C7CBB8',
    fontWeight: '600',
  },
  cardValue: {
    fontSize: 20,
    color: '#FFFFFF',
    fontWeight: '800',
    marginTop: 1,
  },
  cardStatus: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  legend: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    marginRight: 5,
  },
  legendText: {
    fontSize: 10,
    color: '#C7CBB8',
  },
});