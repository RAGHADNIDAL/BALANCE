import { getActiveLanguage } from '../i18n/localize';
import { Pressable, Text, View } from '../i18n/ui';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';

import InBodyScreen from '../components/InBodyScreen';
import ScreenHeader from '../components/ScreenHeader';
import { COLORS } from '../constants/colors';
import {
  getDashboard,
  getInBodyHistory,
  getInBodyRecord,
  getProductImageUrl,
  type DashboardData,
  type InBodyHistoryItem,
  type InBodyRecord,
} from '../services/api';
type DashboardScreenProps = {
  onBack: () => void;
  onBrowseMeals: () => void;
};

// ---------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// "2026-11-22" -> "Sun" (built from the parts, so no time zone surprises)
function weekdayOf(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleDateString(getActiveLanguage() === 'ar' ? 'ar-JO' : 'en-GB', { day: 'numeric', month: 'short' });
}
const VERDICT_COLORS = {
  good: '#2F6B3F',
  bad: '#B42318',
  same: '#6B7F67',
};

const OVERALL_TEXT = {
  improving: 'Improving',
  steady: 'Steady',
  needs_attention: 'Needs attention',
};

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const MEAL_LABELS: Record<string, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  salad: 'Salads',
  sweet: 'Sweets',
  snack: 'Snacks',
  other: 'Other',
};

const MEAL_COLORS: Record<string, string> = {
  breakfast: '#F3B89C',
  lunch: '#6B9E6F',
  dinner: '#1E3A2E',
  salad: '#B7D28A',
  sweet: '#E8A6B8',
  snack: '#E8A6B8',
  other: '#C7CBB8',
};

const STATUS_LABELS: Record<string, string> = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  picked_up: 'Picked up',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

function statusColors(status: string): { bg: string; text: string } {
  if (status === 'delivered') return { bg: '#DDEBD8', text: '#2F6B3F' };
  if (status === 'cancelled') return { bg: '#F6DCD8', text: '#B42318' };
  return { bg: '#FBEFC9', text: '#8A6A12' };
}

// ---------------------------------------------------------------------
// Donut chart (drawn with SVG circles)
// ---------------------------------------------------------------------
function Donut({
  slices,
  size = 124,
}: {
  slices: { color: string; percent: number }[];
  size?: number;
}) {
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;


  return (
    <Svg width={size} height={size}>
      {/* start at 12 o'clock */}
      <G rotation="-90" origin={`${center}, ${center}`}>
        {/* grey background ring */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="#E6EADD"
          strokeWidth={stroke}
          fill="none"
        />

        {slices.map((slice, index) => {
          const used = Math.min(circumference, slices.slice(0, index).reduce(
            (sum, item) => sum + circumference * item.percent / 100, 0
          ));
          // never paint past the end of the ring (rounded percentages)
          const length = Math.min(
            (circumference * slice.percent) / 100,
            circumference - used
          );
          const circle = (
            <Circle
              key={index}
              cx={center}
              cy={center}
              r={radius}
              stroke={slice.color}
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-used}
            />
          );
          return circle;
        })}
      </G>
    </Svg>
  );
}

// ---------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------
export default function DashboardScreen({
  onBack,
  onBrowseMeals,
}: DashboardScreenProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => getDashboard()
    .then(dashboard => { setError(''); setData(dashboard); })
    .catch(error => { setError(error instanceof Error ? error.message : 'Could not load your dashboard.'); })
    .finally(() => { setLoading(false); setRefreshing(false); }), []);

  useEffect(() => {
    load();
  }, [load]);
  
  // ---- InBody progress (a failure here never breaks the dashboard) ----
  const [scans, setScans] = useState<InBodyHistoryItem[] | null>(null);
  const [latest, setLatest] = useState<InBodyRecord | null>(null);
  const [showInBody, setShowInBody] = useState(false);

  const loadBody = useCallback(() => getInBodyHistory()
    .then(async history => {
      const record = history.length ? await getInBodyRecord(history[0].id) : null;
      setScans(history);
      setLatest(record);
    })
    .catch(() => { setScans(null); setLatest(null); }), []);

  useEffect(() => {
    loadBody();
  }, [loadBody]);

  const firstName = data?.user.full_name?.trim().split(' ')[0] ?? '';

  // ---- loading and error states ----
  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="My Dashboard" onBack={onBack} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.deep} />
        </View>
      </View>
    );
  }

  if (!data) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="My Dashboard" onBack={onBack} />
        <View style={styles.center}>
          <Text style={styles.errorText}>
            {error || 'Could not load your dashboard.'}
          </Text>
          <Pressable
            style={styles.retryButton}
            onPress={() => {
              setLoading(true);
              load();
            }}
          >
            <Text style={styles.retryText}>Try again</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ---- numbers for the screen ----
  const { totals, this_week: week, meal_mix: mix } = data;
  const maxCalories = Math.max(...data.week.map((d) => d.calories), 1);
  const mealsDiff = week.meals - week.meals_last_week;
  const isEmpty = totals.orders_count === 0;

  const tiles = [
    {
      key: 'orders',
      label: 'Orders',
      value: String(totals.orders_count),
      note: 'placed so far',
      bg: '#E5EEDF',
    },
    {
      key: 'meals',
      label: 'Meals',
      value: String(totals.meals_count),
      note: `${mealsDiff >= 0 ? '+' : ''}${mealsDiff} vs last week`,
      bg: '#F8E6DB',
    },
    {
      key: 'spent',
      label: 'Spent',
      value: totals.total_spent.toFixed(2),
      note: 'JOD in total',
      bg: '#FAF0D2',
    },
    {
      key: 'streak',
      label: 'Streak',
      value: String(totals.streak_days),
      note: totals.streak_days === 1 ? 'day in a row' : 'days in a row',
      bg: '#E2ECEF',
    },
  ];

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My Dashboard" onBack={onBack} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); void load(); }}
          />
        }
      >
        {/* Greeting card */}
        <View style={styles.hero}>
          <Text style={styles.heroGreeting}>
            {greeting()}
            {firstName ? `, ${firstName}` : ''}!
          </Text>
          <Text style={styles.heroSub}>
            {isEmpty
              ? 'Place your first order and your dashboard will fill up.'
              : 'Here is your week with BALANCE.'}
          </Text>

          <View style={styles.heroNumbers}>
            <View>
              <Text style={styles.heroValue}>
                {week.calories.toLocaleString()}
              </Text>
              <Text style={styles.heroLabel}>kcal this week</Text>
            </View>
            <View>
              <Text style={styles.heroValue}>{week.protein_g}g</Text>
              <Text style={styles.heroLabel}>protein this week</Text>
            </View>
          </View>

          <Pressable style={styles.heroButton} onPress={onBrowseMeals}>
            <Text style={styles.heroButtonText}>Order a meal →</Text>
          </Pressable>
        </View>

        {/* Stat tiles */}
        <View style={styles.tileGrid}>
          {tiles.map((tile) => (
            <View
              key={tile.key}
              style={[styles.tile, { backgroundColor: tile.bg }]}
            >
              <Text style={styles.tileLabel}>{tile.label}</Text>
              <Text style={styles.tileValue}>{tile.value}</Text>
              <Text style={styles.tileNote}>{tile.note}</Text>
            </View>
          ))}
        </View>
                {/* InBody progress */}
        <View style={styles.card}>
          <View style={styles.bodyHead}>
            <Text style={[styles.cardTitle, styles.bodyTitle]}>
              Body progress
            </Text>
            <Pressable
              style={styles.scanButton}
              onPress={() => setShowInBody(true)}
            >
              <Text style={styles.scanButtonText}>
                {scans && scans.length ? 'New scan' : 'Scan now'}
              </Text>
            </Pressable>
          </View>

          {!scans || scans.length === 0 || !latest ? (
            <Text style={styles.emptyText}>
              No InBody scan yet. Scan your result sheet and BALANCE will
              track your changes and compare every new scan with the last one.
            </Text>
          ) : (
            (() => {
              const progress = latest.report.progress ?? null;
              const stats = [
                { key: 'weight_kg', label: 'Weight', unit: 'kg' },
                { key: 'fat_percent', label: 'Body fat', unit: '%' },
                { key: 'muscle_kg', label: 'Muscle', unit: 'kg' },
              ];
              return (
                <>
                  <Text style={styles.bodyDate}>
                    Last scan {shortDate(latest.created_at)} · {scans.length}{' '}
                    {scans.length === 1 ? 'scan' : 'scans'} saved
                  </Text>

                  <View style={styles.bodyStats}>
                    {stats.map((stat) => {
                      const change = progress?.changes.find(
                        (c) => c.key === stat.key
                      );
                      return (
                        <View key={stat.key} style={styles.bodyStat}>
                          <Text style={styles.bodyStatLabel}>{stat.label}</Text>
                          <Text style={styles.bodyStatValue}>
                            {latest.values[stat.key]}
                            <Text style={styles.bodyStatUnit}>
                              {' '}
                              {stat.unit}
                            </Text>
                          </Text>
                          {change ? (
                            <Text
                              style={[
                                styles.bodyStatChange,
                                { color: VERDICT_COLORS[change.verdict] },
                              ]}
                            >
                              {change.change > 0
                                ? '▲ +'
                                : change.change < 0
                                ? '▼ '
                                : '• '}
                              {change.change} {stat.unit}
                            </Text>
                          ) : (
                            <Text style={styles.bodyStatChange}> </Text>
                          )}
                        </View>
                      );
                    })}
                  </View>

                  {progress ? (
                    <View style={styles.coachBox}>
                      <Text
                        style={[
                          styles.coachTitle,
                          {
                            color:
                              progress.overall === 'needs_attention'
                                ? VERDICT_COLORS.bad
                                : VERDICT_COLORS.good,
                          },
                        ]}
                      >
                        {OVERALL_TEXT[progress.overall]}
                        {progress.days_between !== null
                          ? ` · ${progress.days_between} days since your last scan`
                          : ''}
                      </Text>
                      <Text style={styles.coachText}>
                        {progress.coach_note ?? progress.summary.join(' ')}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[styles.emptyText, styles.bodyHint]}>
                      Scan again later and you will see what changed.
                    </Text>
                  )}
                </>
              );
            })()
          )}
        </View>

        {/* Weekly calories */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Calories this week</Text>

          <View style={styles.barsRow}>
            {data.week.map((day, index) => {
              const isToday = index === data.week.length - 1;
              const height = day.calories
                ? Math.max((day.calories / maxCalories) * 110, 8)
                : 4;
              return (
                <View key={day.date} style={styles.barColumn}>
                  <Text style={styles.barValue}>
                    {day.calories ? day.calories : ''}
                  </Text>
                  <View
                    style={[
                      styles.bar,
                      {
                        height,
                        backgroundColor: day.calories
                          ? isToday
                            ? COLORS.deep
                            : '#8FB08A'
                          : '#E6EADD',
                      },
                    ]}
                  />
                  <Text
                    style={[styles.barLabel, isToday && styles.barLabelToday]}
                  >
                    {weekdayOf(day.date)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Meal mix */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>What you order</Text>

          {mix.length === 0 ? (
            <Text style={styles.emptyText}>No meals ordered yet.</Text>
          ) : (
            <View style={styles.donutRow}>
              <Donut
                slices={mix.map((m) => ({
                  color: MEAL_COLORS[m.type] ?? MEAL_COLORS.other,
                  percent: m.percent,
                }))}
              />

              <View style={styles.legend}>
                {mix.map((m) => (
                  <View key={m.type} style={styles.legendRow}>
                    <View
                      style={[
                        styles.dot,
                        {
                          backgroundColor:
                            MEAL_COLORS[m.type] ?? MEAL_COLORS.other,
                        },
                      ]}
                    />
                    <Text style={styles.legendName}>
                      {MEAL_LABELS[m.type] ?? m.type}
                    </Text>
                    <Text style={styles.legendPercent}>{m.percent}%</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* Top meals */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Your favorites</Text>

          {data.top_meals.length === 0 ? (
            <Text style={styles.emptyText}>
              Your most ordered meals will appear here.
            </Text>
          ) : (
            data.top_meals.map((meal, index) => {
              const uri = getProductImageUrl(meal.image_url);
              return (
                <View
                  key={meal.name}
                  style={[styles.listRow, index > 0 && styles.listDivider]}
                >
                  {uri ? (
                    <Image source={{ uri }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbEmpty]} />
                  )}
                  <View style={styles.listText}>
                    <Text style={styles.listTitle} numberOfLines={1}>
                      {meal.name}
                    </Text>
                    <Text style={styles.listSub}>
                      Ordered {meal.count} {meal.count === 1 ? 'time' : 'times'}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Recent orders */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent orders</Text>

          {data.recent_orders.length === 0 ? (
            <Text style={styles.emptyText}>No orders yet.</Text>
          ) : (
            data.recent_orders.map((order, index) => {
              const colors = statusColors(order.status);
              const uri = getProductImageUrl(order.first_image);
              return (
                <View
                  key={order.id}
                  style={[styles.listRow, index > 0 && styles.listDivider]}
                >
                  {uri ? (
                    <Image source={{ uri }} style={styles.thumb} />
                  ) : (
                    <View style={[styles.thumb, styles.thumbEmpty]} />
                  )}
                  <View style={styles.listText}>
                    <Text style={styles.listTitle} numberOfLines={1}>
                      {order.first_item ?? `Order #${order.id}`}
                      {order.item_count > 1
                        ? ` +${order.item_count - 1} more`
                        : ''}
                    </Text>
                    <Text style={styles.listSub}>
                      {shortDate(order.created_at)} · {order.total} JOD
                    </Text>
                  </View>
                  <View
                    style={[styles.badge, { backgroundColor: colors.bg }]}
                  >
                    <Text style={[styles.badgeText, { color: colors.text }]}>
                      {STATUS_LABELS[order.status] ?? order.status}
                    </Text>
                  </View>
                </View>
              );
            })
          )}
        </View>
         </ScrollView>

      {/* The same InBody screen as the chat menu */}
      <InBodyScreen
        visible={showInBody}
        onClose={() => {
          setShowInBody(false);
          loadBody();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: 20, paddingBottom: 50 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  errorText: {
    color: '#B42318',
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 30,
  },
  retryButton: {
    marginTop: 16,
    backgroundColor: COLORS.ink,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 24,
  },
  retryText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },

  // Greeting card
  hero: {
    backgroundColor: COLORS.deep,
    borderRadius: 26,
    padding: 22,
    marginTop: 6,
  },
  heroGreeting: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  heroSub: {
    color: COLORS.cream,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 6,
  },
  heroNumbers: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingEnd: 30,
  },
  heroValue: { color: '#FFFFFF', fontSize: 26, fontWeight: '800' },
  heroLabel: { color: COLORS.cream, fontSize: 11, marginTop: 2 },
  heroButton: {
    alignSelf: 'flex-start',
    backgroundColor: '#F2F3EA',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 22,
    marginTop: 20,
  },
  heroButtonText: { color: COLORS.ink, fontWeight: '800', fontSize: 13 },

  // Stat tiles (2 x 2)
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  tile: {
    width: '48%',
    borderRadius: 22,
    padding: 16,
    marginBottom: 12,
  },
  tileLabel: { color: COLORS.charcoal, fontSize: 12, fontWeight: '600' },
  tileValue: {
    color: COLORS.ink,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 6,
  },
  tileNote: { color: COLORS.moss, fontSize: 11, marginTop: 2 },

  // Cards
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    marginTop: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E6EBE3',
  },
  cardTitle: {
    color: COLORS.ink,
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 14,
  },
  emptyText: { color: COLORS.moss, fontSize: 12 },
    // InBody progress card
  bodyHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  bodyTitle: { marginBottom: 0 },
  scanButton: {
    backgroundColor: COLORS.deep,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
  },
  scanButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  bodyDate: { color: COLORS.moss, fontSize: 11, marginBottom: 12 },
  bodyStats: { flexDirection: 'row', gap: 8 },
  bodyStat: {
    flex: 1,
    backgroundColor: '#F4F7EF',
    borderRadius: 16,
    padding: 12,
  },
  bodyStatLabel: { color: COLORS.moss, fontSize: 11 },
  bodyStatValue: {
    color: COLORS.ink,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 4,
  },
  bodyStatUnit: { fontSize: 11, fontWeight: '600', color: COLORS.moss },
  bodyStatChange: {
    color: COLORS.moss,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  coachBox: {
    backgroundColor: '#EEF4EA',
    borderRadius: 16,
    padding: 14,
    marginTop: 12,
  },
  coachTitle: { fontSize: 12, fontWeight: '800', marginBottom: 6 },
  coachText: { color: COLORS.charcoal, fontSize: 12, lineHeight: 18 },
  bodyHint: { marginTop: 12 },

  // Bar chart
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 160,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  bar: { width: 22, borderRadius: 11 },
  barValue: { fontSize: 9, color: COLORS.moss, marginBottom: 4 },
  barLabel: { fontSize: 10, color: COLORS.moss, marginTop: 6 },
  barLabelToday: { color: COLORS.ink, fontWeight: '800' },

  // Donut
  donutRow: { flexDirection: 'row', alignItems: 'center' },
  legend: { flex: 1, marginStart: 18 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginEnd: 8 },
  legendName: { flex: 1, color: COLORS.charcoal, fontSize: 12 },
  legendPercent: { color: COLORS.ink, fontSize: 12, fontWeight: '700' },

  // Lists
  listRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  listDivider: { borderTopWidth: 1, borderTopColor: '#EEF1E8' },
  thumb: { width: 46, height: 46, borderRadius: 23, marginEnd: 12 },
  thumbEmpty: { backgroundColor: COLORS.sage },
  listText: { flex: 1 },
  listTitle: { color: COLORS.ink, fontSize: 13, fontWeight: '700' },
  listSub: { color: COLORS.moss, fontSize: 11, marginTop: 3 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  badgeText: { fontSize: 10, fontWeight: '800' },
});