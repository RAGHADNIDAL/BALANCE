import { Text, View } from '../i18n/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker, Polyline, type LatLng } from 'react-native-maps';

import { COLORS } from '../constants/colors';
import { KITCHEN, type Coords } from '../constants/order';
import type { OrderStatus } from '../services/api';

// "On the way" lasts 115 s in the demo (server: 95 s -> 210 s)
const ON_THE_WAY_MS = 115_000;

type LiveMapProps = {
  status: OrderStatus;
  // Time the order became "on the way" (from the server)
  onTheWayAt?: string;
  // Customer location; null when we could not find it
  destination: Coords | null;
};

// Used only when the customer's location is unknown: about 3 km from the kitchen
const FALLBACK_DESTINATION: Coords = {
  latitude: KITCHEN.latitude - 0.014,
  longitude: KITCHEN.longitude + 0.022,
};

// Real driving route from OSRM (free demo server, no key needed)
async function fetchRoute(from: Coords, to: Coords): Promise<LatLng[]> {
  const url =
    'https://router.project-osrm.org/route/v1/driving/' +
    `${from.longitude},${from.latitude};${to.longitude},${to.latitude}` +
    '?overview=full&geometries=geojson';

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error('Route service unavailable');
  }

  const data = await response.json();
  const coordinates = data?.routes?.[0]?.geometry?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    throw new Error('No route found');
  }

  return coordinates.map(([longitude, latitude]: [number, number]) => ({
    latitude,
    longitude,
  }));
}

// Distance in meters between two close points
function meters(a: LatLng, b: LatLng): number {
  const dy = (b.latitude - a.latitude) * 110540;
  const dx =
    (b.longitude - a.longitude) *
    111320 *
    Math.cos((a.latitude * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

// The point that is `fraction` (0 -> 1) of the way along the route
function pointAlong(route: LatLng[], fraction: number): LatLng {
  const lengths: number[] = [];
  let total = 0;
  for (let i = 1; i < route.length; i += 1) {
    const length = meters(route[i - 1], route[i]);
    lengths.push(length);
    total += length;
  }

  let target = Math.min(Math.max(fraction, 0), 1) * total;
  for (let i = 0; i < lengths.length; i += 1) {
    if (target <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] === 0 ? 0 : Math.min(target / lengths[i], 1);
      return {
        latitude:
          route[i].latitude + (route[i + 1].latitude - route[i].latitude) * t,
        longitude:
          route[i].longitude +
          (route[i + 1].longitude - route[i].longitude) * t,
      };
    }
    target -= lengths[i];
  }
  return route[route.length - 1];
}

export default function LiveMap({
  status,
  onTheWayAt,
  destination,
}: LiveMapProps) {
  const mapRef = useRef<MapView>(null);
  const latitude = destination?.latitude ?? FALLBACK_DESTINATION.latitude;
  const longitude = destination?.longitude ?? FALLBACK_DESTINATION.longitude;
  const target = useMemo(() => ({ latitude, longitude }), [latitude, longitude]);

  const [route, setRoute] = useState<LatLng[] | null>(null);
  const [approximate, setApproximate] = useState(false);
  const [progressFraction, setFraction] = useState(0);
  const fraction = status === 'delivered' ? 1 : status === 'on_the_way' ? progressFraction : 0;
  // Custom markers must be drawn once before we stop re-checking them
  const [drawMarkers, setDrawMarkers] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setDrawMarkers(false), 1200);
    return () => clearTimeout(timer);
  }, []);

  // Load the real road route once
  useEffect(() => {
    let alive = true;

    fetchRoute(KITCHEN, target)
      .then((points) => {
        if (alive) {
          setRoute(points);
          setApproximate(false);
        }
      })
      .catch(() => {
        // No internet for the route service: draw a straight line
        if (alive) {
          setRoute([KITCHEN, target]);
          setApproximate(true);
        }
      });

    return () => {
      alive = false;
    };
  }, [target]);

  // Zoom the map so the whole route is visible
  useEffect(() => {
    if (!route) {
      return;
    }
    mapRef.current?.fitToCoordinates(route, {
      edgePadding: { top: 50, right: 50, bottom: 70, left: 50 },
      animated: true,
    });
  }, [route]);

  // The rider moves while the order is "on the way"
  useEffect(() => {
    if (status !== 'on_the_way') return;

    const parsed = onTheWayAt ? new Date(onTheWayAt).getTime() : NaN;
    const startedAt = Number.isNaN(parsed) ? Date.now() : parsed;

    const update = () => {
      const progress = (Date.now() - startedAt) / ON_THE_WAY_MS;
      setFraction(Math.min(Math.max(progress, 0), 1));
    };

    const timer = setInterval(update, 500);
    return () => clearInterval(timer);
  }, [status, onTheWayAt]);

  const showRider =
    status === 'picked_up' || status === 'on_the_way' || status === 'delivered';

  const riderPosition = useMemo(
    () => (route ? pointAlong(route, fraction) : KITCHEN),
    [route, fraction]
  );

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{
          latitude: (KITCHEN.latitude + target.latitude) / 2,
          longitude: (KITCHEN.longitude + target.longitude) / 2,
          latitudeDelta: 0.06,
          longitudeDelta: 0.06,
        }}
        pitchEnabled={false}
        rotateEnabled={false}
        toolbarEnabled={false}
      >
        {route ? (
          <Polyline
            coordinates={route}
            strokeColor={COLORS.forest}
            strokeWidth={5}
          />
        ) : null}

        <Marker
          coordinate={KITCHEN}
          title="Balance kitchen"
          tracksViewChanges={drawMarkers}
        >
          <View style={[styles.pin, { backgroundColor: COLORS.forest }]}>
            <Text style={styles.pinText}>🍽</Text>
          </View>
        </Marker>

        <Marker
          coordinate={target}
          title="Your location"
          tracksViewChanges={drawMarkers}
        >
          <View style={[styles.pin, { backgroundColor: COLORS.accent }]}>
            <Text style={styles.pinText}>🏠</Text>
          </View>
        </Marker>

        {showRider ? (
          <Marker
            coordinate={riderPosition}
            title="Your rider"
            anchor={{ x: 0.5, y: 0.5 }}
            tracksViewChanges={drawMarkers}
          >
            <View style={[styles.pin, styles.riderPin]}>
              <Text style={styles.pinText}>🛵</Text>
            </View>
          </Marker>
        ) : null}
      </MapView>

      {approximate || !destination ? (
        <View style={styles.note}>
          <Text style={styles.noteText}>
            {!destination
              ? 'Approximate location (address not found)'
              : 'Approximate route (offline)'}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: 260,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.sage,
  },
  map: {
    flex: 1,
  },
  pin: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderPin: {
    backgroundColor: COLORS.ink,
  },
  pinText: {
    fontSize: 17,
  },
  note: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: COLORS.white,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  noteText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.charcoal,
  },
});