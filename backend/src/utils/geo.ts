export interface BoundingBox {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const EARTH_RADIUS_KM = 6371;
const ROAD_TORTUOSITY_FACTOR = 1.35;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a: [number, number], b: [number, number]): number {
  const [lng1, lat1] = a;
  const [lng2, lat2] = b;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function estimateRoadDistanceKm(a: [number, number], b: [number, number]): number {
  return Number((haversineDistanceKm(a, b) * ROAD_TORTUOSITY_FACTOR).toFixed(2));
}

export function computeRouteBoundingBox(
  origin: [number, number],
  destination: [number, number]
): BoundingBox {
  return {
    minLng: Math.min(origin[0], destination[0]),
    minLat: Math.min(origin[1], destination[1]),
    maxLng: Math.max(origin[0], destination[0]),
    maxLat: Math.max(origin[1], destination[1]),
  };
}

export function isPointInsideExpandedBBox(
  bbox: BoundingBox,
  point: [number, number],
  bufferKm: number
): boolean {
  const degBuffer = bufferKm / 111;
  const [lng, lat] = point;
  return (
    lng >= bbox.minLng - degBuffer &&
    lng <= bbox.maxLng + degBuffer &&
    lat >= bbox.minLat - degBuffer &&
    lat <= bbox.maxLat + degBuffer
  );
}
