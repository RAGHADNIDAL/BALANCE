import { getActiveLanguage } from '../i18n/localize';
import { Alert, Pressable, Text, View } from '../i18n/ui';
import { useEffect, useRef, useState } from 'react';import {
  Animated,
  Easing,
  Linking,
  ScrollView,
  StyleSheet,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import LiveMap from '../components/LiveMap';
import ScreenHeader from '../components/ScreenHeader';
import { COLORS } from '../constants/colors';
import { money } from '../constants/order';
import {
  cancelOrder,
  getOrder,
  type Order,
  type OrderStage,
} from '../services/api';

type OrderTrackingScreenProps = {
  order: Order; // the order the server just created
  onDone: () => void;
};

// How often we ask the server for the newest order status
const POLL_MS = 5000;

const STAGE_LABELS: Record<OrderStage, string> = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  picked_up: 'Picked up',
  on_the_way: 'On the way',
  delivered: 'Delivered',
};

const HEADLINES: Record<Order['status'], [string, string]> = {
  confirmed: ['Order confirmed', 'Sending it to the kitchen'],
  preparing: ['Preparing your meal', 'Fresh and made just for you'],
  picked_up: ['Rider picked it up', 'Getting ready to leave'],
  on_the_way: ['On the way to you', 'Your rider is heading to your door'],
  delivered: ['Delivered', 'Enjoy your meal!'],
  cancelled: ['Order cancelled', 'You have not been charged'],
};

function clockTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString(getActiveLanguage() === 'ar' ? 'ar-JO' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------------
// Small line icons
// ---------------------------------------------------------------------
function StageIcon({
  stage,
  color,
  size = 20,
}: {
  stage: OrderStage;
  color: string;
  size?: number;
}) {
  const common = {
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {stage === 'confirmed' && <Path d="M5 12.5l4.5 4.5L19 7.5" {...common} />}
      {stage === 'preparing' && (
        <>
          <Path d="M5 11h14v6a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-6z" {...common} />
          <Path d="M3 11h18" {...common} />
          <Path d="M9 4c0 1.5 1 1.5 1 3M14 4c0 1.5 1 1.5 1 3" {...common} />
        </>
      )}
      {stage === 'picked_up' && (
        <>
          <Path d="M6 8h12l1 12H5L6 8z" {...common} />
          <Path d="M9 8a3 3 0 0 1 6 0" {...common} />
        </>
      )}
      {stage === 'on_the_way' && (
        <>
          <Circle cx="6" cy="17" r="2.5" {...common} />
          <Circle cx="18" cy="17" r="2.5" {...common} />
          <Path d="M8.5 17h5l2-6h-3M15.5 11l1.5 6M7 8h4" {...common} />
        </>
      )}
      {stage === 'delivered' && (
        <>
          <Path d="M4 11l8-7 8 7" {...common} />
          <Path d="M6 10v10h12V10" {...common} />
          <Path d="M10 20v-5h4v5" {...common} />
        </>
      )}
    </Svg>
  );
}

function PhoneIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}
// ---------------------------------------------------------------------
export default function OrderTrackingScreen({
  order: firstOrder,
  onDone,
}: OrderTrackingScreenProps) {
  const [order, setOrder] = useState<Order>(firstOrder);
  const [cancelling, setCancelling] = useState(false);

  const finished = order.status === 'delivered' || order.status === 'cancelled';

  // Ask the server for the newest status every 5 seconds
  useEffect(() => {
    if (finished) {
      return;
    }

    let alive = true;
    const timer = setInterval(async () => {
      try {
        const next = await getOrder(order.id);
        if (alive) {
          setOrder(next);
        }
      } catch {
        // A short network problem: try again on the next tick
      }
    }, 
       POLL_MS);

    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [order.id, finished]);

  // Screen enters softly
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter]);

  // Blinking "live" dot
  const pulse = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // Progress bar between the five stages
  const bar = useRef(
    new Animated.Value(Math.max(order.stage_index, 0) / 4)
  ).current;
  useEffect(() => {
    Animated.timing(bar, {
      toValue: Math.max(order.stage_index, 0) / 4,
      duration: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [order.stage_index, bar]);


  const canCancel =
    order.status === 'confirmed' || order.status === 'preparing';

  const [headline, subline] = HEADLINES[order.status];

  const handleCancel = () => {
    Alert.alert('Cancel order?', 'You can only cancel before pickup.', [
      { text: 'Keep order', style: 'cancel' },
      {
        text: 'Cancel order',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            setOrder(await cancelOrder(order.id));
          } catch (err) {
            Alert.alert(
              'Could not cancel',
              err instanceof Error ? err.message : 'Please try again.'
            );
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);
  };

  const handleCall = async () => {
    if (!order.driver) {
      return;
    }
    try {
      await Linking.openURL(`tel:${order.driver.phone}`);
    } catch {
      Alert.alert('Cannot call', `Rider phone: ${order.driver.phone}`);
    }
  };

  const eventTime = (status: OrderStage) => {
    const event = order.events.find((e) => e.status === status);
    return event ? clockTime(event.at) : '';
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={`Order #${order.id}`}
        onBack={onDone}
        icon="close"
        backLabel="Close tracking"
      />

      <Animated.View
        style={{
          flex: 1,
          opacity: enter,
          transform: [
            {
              translateY: enter.interpolate({
                inputRange: [0, 1],
                outputRange: [24, 0],
              }),
            },
          ],
        }}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* ETA panel */}
          <View style={styles.hero}>
            <View style={styles.heroText}>
              <View style={styles.liveRow}>
                {!finished ? (
                  <Animated.View style={[styles.liveDot, { opacity: pulse }]} />
                ) : null}
                <Text style={styles.liveText}>
                  {finished ? order.status.toUpperCase() : 'LIVE TRACKING'}
                </Text>
              </View>
              <Text style={styles.headline}>{headline}</Text>
              <Text style={styles.subline}>{subline}</Text>
            </View>

            {!finished ? (
              <View style={styles.eta}>
                <Text style={styles.etaNumber}>
                  {order.minutes_left > 0 ? order.minutes_left : '<1'}
                </Text>
                <Text style={styles.etaUnit}>min</Text>
              </View>
            ) : (
              <View style={styles.eta}>
                <Text style={styles.etaNumber}>
                  {order.status === 'delivered' ? '✓' : '✕'}
                </Text>
              </View>
            )}
          </View>

                    {/* Map */}
          {order.status !== 'cancelled' ? (
            <View style={styles.mapWrap}>
              <LiveMap
                status={order.status}
                onTheWayAt={
                  order.events.find((e) => e.status === 'on_the_way')?.at
                }
                destination={
                  order.delivery_lat != null && order.delivery_lng != null
                    ? {
                        latitude: order.delivery_lat,
                        longitude: order.delivery_lng,
                      }
                    : null
                }
              />
            </View>
          ) : null}
          {/* Stage progress */}
          {order.status !== 'cancelled' ? (
            <View style={styles.card}>
              <View style={styles.stageRow}>
                <View style={styles.track}>
                  <Animated.View
                    style={[
                      styles.trackFill,
                      {
                        width: bar.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['0%', '100%'],
                        }),
                      },
                    ]}
                  />
                </View>

                {order.stages.map((stage, index) => {
                  const done = index <= order.stage_index;
                  const current = index === order.stage_index;
                  return (
                    <View key={stage} style={styles.stageCell}>
                      <View
                        style={[
                          styles.stageCircle,
                          done && styles.stageDone,
                          current && styles.stageCurrent,
                        ]}
                      >
                        <StageIcon
                          stage={stage}
                          color={done ? COLORS.white : COLORS.moss}
                        />
                      </View>
                      <Text
                        style={[styles.stageLabel, done && styles.stageLabelOn]}
                        numberOfLines={1}
                      >
                        {STAGE_LABELS[stage]}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Rider */}
          {order.driver ? (
            <View style={[styles.card, styles.riderCard]}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {order.driver.name.charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={styles.riderInfo}>
                <Text style={styles.riderName}>{order.driver.name}</Text>
                <Text style={styles.riderMeta}>
                  {order.driver.vehicle} · {order.driver.plate}
                </Text>
              </View>

              <Pressable
                style={styles.callButton}
                onPress={handleCall}
                accessibilityRole="button"
                accessibilityLabel="Call the rider"
              >
                <PhoneIcon color={COLORS.white} />
              </Pressable>
            </View>
          ) : null}

          {/* Timeline */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Order status</Text>

            {order.stages.map((stage, index) => {
              const time = eventTime(stage);
              const done = time !== '' || index <= order.stage_index;
              const last = index === order.stages.length - 1;
              return (
                <View key={stage} style={styles.timelineRow}>
                  <View style={styles.timelineLeft}>
                    <View style={[styles.dot, done && styles.dotOn]} />
                    {!last ? (
                      <View style={[styles.line, done && styles.lineOn]} />
                    ) : null}
                  </View>
                  <Text style={[styles.timelineLabel, done && styles.timelineLabelOn]}>
                    {STAGE_LABELS[stage]}
                  </Text>
                  <Text style={styles.timelineTime}>{time}</Text>
                </View>
              );
            })}

            {order.status === 'cancelled' ? (
              <View style={styles.timelineRow}>
                <View style={styles.timelineLeft}>
                  <View style={[styles.dot, styles.dotCancel]} />
                </View>
                <Text style={[styles.timelineLabel, styles.timelineLabelOn]}>
                  Cancelled
                </Text>
                <Text style={styles.timelineTime}>
                  {clockTime(
                    order.events.find((e) => e.status === 'cancelled')?.at ?? ''
                  )}
                </Text>
              </View>
            ) : null}
          </View>

          {/* Order details */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Your order</Text>

            {order.items.map((item, index) => (
              <View key={`${item.name}-${index}`} style={styles.itemRow}>
                <Text style={styles.itemName} numberOfLines={2}>
                  {item.quantity} × {item.name}
                  {item.customized ? ' (custom)' : ''}
                </Text>
                <Text style={styles.itemPrice}>
                  {money(Number(item.unit_price) * item.quantity)}
                </Text>
              </View>
            ))}

            <View style={styles.divider} />

            <View style={styles.itemRow}>
              <Text style={styles.summaryLabel}>Delivery fee</Text>
              <Text style={styles.summaryLabel}>{money(order.delivery_fee)}</Text>
            </View>
            <View style={styles.itemRow}>
              <Text style={styles.totalLabel}>Total</Text>
              <Text style={styles.totalLabel}>{money(order.total)}</Text>
            </View>

            <Text style={styles.addressLabel}>
              {order.payment_method === 'cash' ? 'Cash on delivery' : 'Card (demo)'}
              {' · '}
              {order.delivery_address}
            </Text>
          </View>

          {canCancel ? (
            <Pressable
              style={styles.cancelButton}
              onPress={handleCancel}
              disabled={cancelling}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>
                {cancelling ? 'Cancelling…' : 'Cancel order'}
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            style={styles.doneButton}
            onPress={onDone}
            accessibilityRole="button"
          >
            <Text style={styles.doneText}>
              {finished ? 'Back to menu' : 'Back to menu (keep tracking later)'}
            </Text>
          </Pressable>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 50,
  },
  hero: {
    backgroundColor: COLORS.deep,
    borderRadius: 24,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  heroText: {
    flex: 1,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
    marginEnd: 7,
  },
  liveText: {
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '700',
    color: COLORS.cream,
  },
  headline: {
    fontFamily: 'Georgia',
    fontSize: 22,
    color: COLORS.white,
  },
  subline: {
    fontSize: 12,
    color: COLORS.cream,
    marginTop: 5,
  },
  eta: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: COLORS.forest,
    marginStart: 14,
  },
  etaNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.white,
  },
  etaUnit: {
    fontSize: 11,
    color: COLORS.cream,
    marginTop: -3,
  },
  mapWrap: {
    marginBottom: 14,
  },
  map: {
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.sage,
  },
  mapChip: {
    position: 'absolute',
    backgroundColor: COLORS.white,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  mapChipText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.ink,
  },
  rider: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.ink,
    borderWidth: 3,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.sage,
  },
  stageRow: {
    flexDirection: 'row',
  },
  track: {
    position: 'absolute',
    top: 21,
    left: '10%',
    width: '80%',
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.sage,
    overflow: 'hidden',
  },
  trackFill: {
    height: 3,
    backgroundColor: COLORS.forest,
  },
  stageCell: {
    flex: 1,
    alignItems: 'center',
  },
  stageCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageDone: {
    backgroundColor: COLORS.forest,
  },
  stageCurrent: {
    backgroundColor: COLORS.ink,
  },
  stageLabel: {
    fontSize: 9.5,
    color: COLORS.moss,
    marginTop: 7,
    textAlign: 'center',
  },
  stageLabelOn: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  riderCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.ink,
  },
  riderInfo: {
    flex: 1,
    marginStart: 12,
  },
  riderName: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  riderMeta: {
    fontSize: 12,
    color: COLORS.charcoal,
    marginTop: 3,
  },
  callButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.ink,
    marginBottom: 14,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: 38,
  },
  timelineLeft: {
    width: 22,
    alignItems: 'center',
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.cream,
    backgroundColor: COLORS.white,
    marginTop: 2,
  },
  dotOn: {
    borderColor: COLORS.forest,
    backgroundColor: COLORS.forest,
  },
  dotCancel: {
    borderColor: '#B5523A',
    backgroundColor: '#B5523A',
  },
  line: {
    width: 2,
    flex: 1,
    backgroundColor: COLORS.sage,
    marginVertical: 2,
  },
  lineOn: {
    backgroundColor: COLORS.forest,
  },
  timelineLabel: {
    flex: 1,
    fontSize: 13,
    color: COLORS.moss,
    marginStart: 8,
  },
  timelineLabelOn: {
    color: COLORS.ink,
    fontWeight: '700',
  },
  timelineTime: {
    fontSize: 12,
    color: COLORS.charcoal,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  itemName: {
    flex: 1,
    fontSize: 13,
    color: COLORS.ink,
    fontWeight: '600',
    marginEnd: 10,
  },
  itemPrice: {
    fontSize: 13,
    color: COLORS.ink,
    fontWeight: '700',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.sage,
    marginVertical: 6,
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.charcoal,
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.ink,
  },
  addressLabel: {
    fontSize: 11,
    color: COLORS.moss,
    marginTop: 6,
    lineHeight: 17,
  },
  cancelButton: {
    borderWidth: 1.5,
    borderColor: '#B5523A',
    borderRadius: 28,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 12,
  },
  cancelText: {
    color: '#B5523A',
    fontWeight: '800',
    fontSize: 14,
  },
  doneButton: {
    backgroundColor: COLORS.ink,
    borderRadius: 28,
    paddingVertical: 18,
    alignItems: 'center',
  },
  doneText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 15,
  },
});