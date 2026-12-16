import { supabaseAdmin } from '../config/supabase';
import { mapsAdapter } from '../integrations/mapsAdapter';
import { isPointInsideExpandedBBox } from '../utils/geo';
import { emitToUser } from '../sockets/socketServer';

const OFFER_TTL_MINUTES = 10;
const BASE_PAYOUT_INR = 90;
const PER_KM_DETOUR_RATE_INR = 15;

export async function matchDeliveryToDrivers(deliveryId: string): Promise<number> {
  const { data: delivery } = await supabaseAdmin
    .from('deliveries')
    .select('*')
    .eq('id', deliveryId)
    .single();

  if (!delivery || !['matching', 'offered'].includes(delivery.status)) {
    return 0;
  }

  const { data: verifiedDrivers } = await supabaseAdmin
    .from('drivers')
    .select('id, user_id, rating_avg')
    .eq('verification_status', 'verified')
    .eq('is_available', true)
    .eq('is_deleted', false);

  if (!verifiedDrivers || verifiedDrivers.length === 0) return 0;

  const driverMap = new Map(verifiedDrivers.map((d) => [d.id as string, d]));
  const existingOffers = Array.isArray(delivery.offers) ? delivery.offers : [];
  const excludedDriverIds = new Set(
    existingOffers
      .filter((o: { offerStatus: string }) => o.offerStatus === 'rejected')
      .map((o: { driverId: string }) => o.driverId)
  );

  const { data: candidateRoutes } = await supabaseAdmin
    .from('driver_routes')
    .select('*')
    .in('driver_id', verifiedDrivers.map((d) => d.id))
    .in('status', ['scheduled', 'active'])
    .gte('available_weight_kg', delivery.package_weight_kg)
    .gte('available_volume_cm3', delivery.package_volume_cm3)
    .lte('departure_time', delivery.required_by);

  if (!candidateRoutes || candidateRoutes.length === 0) return 0;

  const scoredCandidates: Array<{
    driverId: string;
    driverUserId: string;
    driverRouteId: string;
    detourKm: number;
    additionalMinutes: number;
    matchScore: number;
    payoutAmount: number;
  }> = [];

  const requiredByMs = new Date(delivery.required_by).getTime();

  for (const route of candidateRoutes) {
    if (excludedDriverIds.has(route.driver_id)) continue;
    const driver = driverMap.get(route.driver_id);
    if (!driver) continue;

    const pickupCoords: [number, number] = [delivery.pickup_lng, delivery.pickup_lat];
    const dropoffCoords: [number, number] = [delivery.dropoff_lng, delivery.dropoff_lat];

    if (
      !isPointInsideExpandedBBox(route.route_bbox, pickupCoords, route.max_detour_km) ||
      !isPointInsideExpandedBBox(route.route_bbox, dropoffCoords, route.max_detour_km)
    ) {
      continue;
    }

    const originCoords: [number, number] = [route.origin_lng, route.origin_lat];
    const destCoords: [number, number] = [route.destination_lng, route.destination_lat];

    const [baseM, leg1, leg2, leg3] = await Promise.all([
      mapsAdapter.getRoadMetrics(originCoords, destCoords),
      mapsAdapter.getRoadMetrics(originCoords, pickupCoords),
      mapsAdapter.getRoadMetrics(pickupCoords, dropoffCoords),
      mapsAdapter.getRoadMetrics(dropoffCoords, destCoords),
    ]);

    const detourKm = Number(
      Math.max(0, leg1.distanceKm + leg2.distanceKm + leg3.distanceKm - baseM.distanceKm).toFixed(2)
    );
    if (detourKm > route.max_detour_km) continue;

    const additionalMinutes = Math.max(
      10,
      leg1.durationMinutes + leg2.durationMinutes + leg3.durationMinutes - baseM.durationMinutes + 10
    );

    const startTime = Math.max(Date.now(), new Date(route.departure_time).getTime());
    const etaMs = startTime + (leg1.durationMinutes + leg2.durationMinutes + 10) * 60000;
    if (etaMs > requiredByMs) continue;

    const detourScore = 50 * (1 - detourKm / route.max_detour_km);
    const totalWindowMs = Math.max(1, requiredByMs - startTime);
    const marginRatio = Math.min(1, (requiredByMs - etaMs) / totalWindowMs);
    const matchScore = Number((detourScore + 30 * marginRatio + 20 * (Number(driver.rating_avg) / 5)).toFixed(1));
    const payoutAmount = Math.round(BASE_PAYOUT_INR + detourKm * PER_KM_DETOUR_RATE_INR);

    scoredCandidates.push({
      driverId: driver.id,
      driverUserId: driver.user_id,
      driverRouteId: route.id,
      detourKm,
      additionalMinutes,
      matchScore,
      payoutAmount,
    });
  }

  scoredCandidates.sort((a, b) => b.matchScore - a.matchScore);
  const topThree = scoredCandidates.slice(0, 3);
  if (topThree.length === 0) return 0;

  const expiresAt = new Date(Date.now() + OFFER_TTL_MINUTES * 60 * 1000).toISOString();
  const newOffers = topThree.map((c) => ({
    driverId: c.driverId,
    driverRouteId: c.driverRouteId,
    detourKm: c.detourKm,
    additionalMinutes: c.additionalMinutes,
    matchScore: c.matchScore,
    payoutAmount: c.payoutAmount,
    offerStatus: 'pending',
    offeredAt: new Date().toISOString(),
    expiresAt,
  }));

  await supabaseAdmin
    .from('deliveries')
    .update({
      offers: [...existingOffers, ...newOffers],
      status: 'offered',
    })
    .eq('id', delivery.id);

  for (const c of topThree) {
    emitToUser(c.driverUserId, 'delivery:offer', {
      deliveryId: delivery.id,
      pickupZoneLabel: delivery.pickup_zone_label,
      dropoffZoneLabel: delivery.dropoff_zone_label,
      detourKm: c.detourKm,
      additionalMinutes: c.additionalMinutes,
      payoutAmount: c.payoutAmount,
      expiresAt,
    });
  }

  return topThree.length;
}

export async function createDeliveryAndMatchForOrder(orderId: string): Promise<void> {
  const { data: order } = await supabaseAdmin.from('orders').select('*').eq('id', orderId).single();
  if (!order) return;

  const { data: existing } = await supabaseAdmin
    .from('deliveries')
    .select('id')
    .eq('order_id', order.id)
    .maybeSingle();

  let deliveryId = existing?.id;

  if (!deliveryId) {
    const dims = order.item_snapshot.packageDimensionsCm || { length: 10, width: 10, height: 10 };
    const volumeCm3 = dims.length * dims.width * dims.height;

    const { data: inserted } = await supabaseAdmin
      .from('deliveries')
      .insert({
        order_id: order.id,
        pickup_lat: order.pickup_address.lat,
        pickup_lng: order.pickup_address.lng,
        dropoff_lat: order.delivery_address.lat,
        dropoff_lng: order.delivery_address.lng,
        pickup_zone_label: order.pickup_address.industrialZone || order.pickup_address.city,
        dropoff_zone_label: order.delivery_address.industrialZone || order.delivery_address.city,
        package_weight_kg: order.item_snapshot.packageWeightKg,
        package_volume_cm3: volumeCm3,
        required_by: order.required_by,
        status: 'matching',
      })
      .select('id')
      .single();

    deliveryId = inserted?.id;
  }

  if (deliveryId) {
    await matchDeliveryToDrivers(deliveryId);
  }
}
