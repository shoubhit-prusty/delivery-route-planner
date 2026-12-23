const EARTH_RADIUS_KM = 6371;
const ROAD_FACTOR = 1.3; // roads are longer than a straight line (assumption)
const SPEED_KMPH = 20; // average scooter speed in city traffic (assumption)

const toRadians = (degrees) => (degrees * Math.PI) / 180;

// Straight-line distance between two map points (the haversine formula).
export function distanceKm(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function travelMinutes(a, b) {
  return ((distanceKm(a, b) * ROAD_FACTOR) / SPEED_KMPH) * 60;
}

// The graph: travel[i][j] = minutes from place i to place j.
export function buildTravelTable(places) {
  return places.map((from) => places.map((to) => travelMinutes(from, to)));
}
