// Delivery fee shown before the order is placed.
// The server is the source of truth and charges the same amount.
export const DELIVERY_FEE = 1;

export function money(value: number | string): string {
  return `${Number(value).toFixed(2)} JOD`;
}

// ---------------------------------------------------------------------
// Map: where the food starts and where we are allowed to deliver
// ---------------------------------------------------------------------
export type Coords = { latitude: number; longitude: number };

// Balance kitchen (Amman). Change these two numbers to your real kitchen:
// in Google Maps press and hold on the place, the numbers appear at the top.
export const KITCHEN: Coords = { latitude: 31.9632, longitude: 35.9106 };

// Rough box around Jordan, used to reject a wrong geocoding result
export function inJordan(point: Coords): boolean {
  return (
    point.latitude >= 29.1 &&
    point.latitude <= 33.5 &&
    point.longitude >= 34.9 &&
    point.longitude <= 39.4
  );
}