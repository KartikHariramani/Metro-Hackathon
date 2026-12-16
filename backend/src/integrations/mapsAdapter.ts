import { estimateRoadDistanceKm } from '../utils/geo';
import { env } from '../config/env';

export interface RouteMetrics {
  distanceKm: number;
  durationMinutes: number;
  provider: 'external_maps' | 'haversine_fallback';
}

export const mapsAdapter = {
  async getRoadMetrics(origin: [number, number], destination: [number, number]): Promise<RouteMetrics> {
    if (env.MAPS_PROVIDER_API_KEY) {
      // Integration point for OpenRouteService / Google Distance Matrix API
    }
    const distanceKm = estimateRoadDistanceKm(origin, destination);
    const durationMinutes = Math.max(5, Math.round((distanceKm / 30) * 60));
    return { distanceKm, durationMinutes, provider: 'haversine_fallback' };
  },
};
