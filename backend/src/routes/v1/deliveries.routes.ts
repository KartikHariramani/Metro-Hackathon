import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { matchDeliveryToDrivers } from '../../services/routeMatchingService';
import { emitToOrder, emitToOrg } from '../../sockets/socketServer';
import { generateNumericOtp, hashToken } from '../../utils/otp';
import {
  checkDeliveryOtpPreconditions,
  OTP_EXPIRY_HOURS,
  validateOtpFormat,
  verifyOtpHashMatch,
} from '../../services/otpVerificationService';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.get(
  '/offers',
  requireAuth,
  requireRole('driver'),
  requireVerifiedEntity,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      const { data: deliveries } = await supabaseAdmin
        .from('deliveries')
        .select('id, order_id, pickup_zone_label, dropoff_zone_label, package_weight_kg, required_by, offers')
        .eq('status', 'offered');

      const now = Date.now();
      const offers = (deliveries || [])
        .map((del) => {
          const offerList = Array.isArray(del.offers) ? del.offers : [];
          const myOffer = offerList.find(
            (o: { driverId: string; offerStatus: string; expiresAt: string }) =>
              o.driverId === driver.id &&
              o.offerStatus === 'pending' &&
              new Date(o.expiresAt).getTime() > now
          );
          if (!myOffer) return null;
          return {
            deliveryId: del.id,
            orderId: del.order_id,
            pickupZoneLabel: del.pickup_zone_label,
            dropoffZoneLabel: del.dropoff_zone_label,
            packageWeightKg: del.package_weight_kg,
            requiredBy: del.required_by,
            offer: myOffer,
          };
        })
        .filter(Boolean);

      sendSuccess(res, { offers });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/active', requireAuth, requireRole('driver'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: driver } = await supabaseAdmin
      .from('drivers')
      .select('id')
      .eq('user_id', req.user!.userId)
      .single();
    if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

    const { data: deliveries } = await supabaseAdmin
      .from('deliveries')
      .select('id, order_id, status, pickup_zone_label, dropoff_zone_label, driver_payout_amount, picked_up_at, delivered_at')
      .eq('assigned_driver_id', driver.id)
      .order('updated_at', { ascending: false });

    sendSuccess(res, { deliveries: deliveries || [] });
  } catch (error) {
    next(error);
  }
});

router.post(
  '/:id/accept',
  requireAuth,
  requireRole('driver'),
  requireVerifiedEntity,
  validateBody(z.object({ driverRouteId: z.string().uuid() })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      const { data: deliveryCheck } = await supabaseAdmin
        .from('deliveries')
        .select('*')
        .eq('id', req.params.id)
        .single();
      if (!deliveryCheck) throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Delivery not found');

      const offerList = Array.isArray(deliveryCheck.offers) ? deliveryCheck.offers : [];
      const matchingOffer = offerList.find(
        (o: { driverId: string; driverRouteId: string; offerStatus: string }) =>
          o.driverId === driver.id &&
          o.driverRouteId === req.body.driverRouteId &&
          o.offerStatus === 'pending'
      );
      if (!matchingOffer) throw new AppError(422, 'OFFER_NOT_FOUND', 'No valid pending offer');

      const pickupOtp = generateNumericOtp(6);
      const deliveryOtp = generateNumericOtp(6);
      const otpExpiresAt = new Date(Date.now() + OTP_EXPIRY_HOURS * 60 * 60 * 1000).toISOString();
      const updatedOffers = offerList.map((o: { driverId: string }) =>
        o.driverId === driver.id ? { ...o, offerStatus: 'accepted' } : o
      );

      // Atomic conditional update: only succeeds if assigned_driver_id IS NULL
      const { data: assigned, error } = await supabaseAdmin
        .from('deliveries')
        .update({
          status: 'assigned',
          assigned_driver_id: driver.id,
          assigned_route_id: matchingOffer.driverRouteId,
          assigned_at: new Date().toISOString(),
          driver_payout_amount: matchingOffer.payoutAmount,
          estimated_detour_km: matchingOffer.detourKm,
          pickup_otp_hash: hashToken(pickupOtp),
          delivery_otp_hash: hashToken(deliveryOtp),
          pickup_otp_plain: pickupOtp,
          delivery_otp_plain: deliveryOtp,
          pickup_otp_expires_at: otpExpiresAt,
          delivery_otp_expires_at: otpExpiresAt,
          pickup_otp_attempts: 0,
          delivery_otp_attempts: 0,
          pickup_otp_locked_until: null,
          delivery_otp_locked_until: null,
          pickup_verified_at: null,
          delivery_verified_at: null,
          offers: updatedOffers,
        })
        .eq('id', req.params.id)
        .is('assigned_driver_id', null)
        .select('*')
        .maybeSingle();

      if (error || !assigned) {
        throw new AppError(409, 'DELIVERY_ALREADY_ASSIGNED', 'Delivery was already claimed by another driver');
      }

      // Deduct reserved capacity from the driver's active route
      const { data: routeRow } = await supabaseAdmin
        .from('driver_routes')
        .select('available_weight_kg, available_volume_cm3')
        .eq('id', matchingOffer.driverRouteId)
        .single();
      if (routeRow) {
        await supabaseAdmin
          .from('driver_routes')
          .update({
            available_weight_kg: Math.max(0, Number(routeRow.available_weight_kg) - Number(assigned.package_weight_kg)),
            available_volume_cm3: Math.max(0, Number(routeRow.available_volume_cm3) - Number(assigned.package_volume_cm3)),
          })
          .eq('id', matchingOffer.driverRouteId);
      }

      emitToOrder(assigned.order_id, 'delivery:assigned', { deliveryId: assigned.id, driverId: driver.id });
      sendSuccess(res, { delivery: assigned }, 'Delivery assigned successfully');
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/reject',
  requireAuth,
  requireRole('driver'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      const { data: del } = await supabaseAdmin
        .from('deliveries')
        .select('offers')
        .eq('id', req.params.id)
        .single();
      if (del) {
        const updatedOffers = (del.offers || []).map((o: { driverId: string }) =>
          o.driverId === driver.id ? { ...o, offerStatus: 'rejected' } : o
        );
        await supabaseAdmin.from('deliveries').update({ offers: updatedOffers }).eq('id', req.params.id);
        await matchDeliveryToDrivers(String(req.params.id));
      }
      sendSuccess(res, { rejected: true }, 'Offer declined');
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/cancel-assignment',
  requireAuth,
  requireRole('driver'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('*')
        .eq('id', req.params.id)
        .eq('assigned_driver_id', driver.id)
        .single();
      if (!delivery) throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Assigned delivery not found');
      if (!['assigned', 'en_route_to_pickup'].includes(delivery.status)) {
        throw new AppError(422, 'CANNOT_CANCEL_AFTER_PICKUP', 'Cannot cancel assignment after part has been picked up');
      }

      if (delivery.assigned_route_id) {
        const { data: routeRow } = await supabaseAdmin
          .from('driver_routes')
          .select('available_weight_kg, available_volume_cm3')
          .eq('id', delivery.assigned_route_id)
          .single();
        if (routeRow) {
          await supabaseAdmin
            .from('driver_routes')
            .update({
              available_weight_kg: Number(routeRow.available_weight_kg) + Number(delivery.package_weight_kg),
              available_volume_cm3: Number(routeRow.available_volume_cm3) + Number(delivery.package_volume_cm3),
            })
            .eq('id', delivery.assigned_route_id);
        }
      }

      const offerList = Array.isArray(delivery.offers) ? delivery.offers : [];
      const updatedOffers = offerList.map((o: { driverId: string }) =>
        o.driverId === driver.id ? { ...o, offerStatus: 'rejected' } : o
      );

      await supabaseAdmin
        .from('deliveries')
        .update({
          status: 'matching',
          assigned_driver_id: null,
          assigned_route_id: null,
          assigned_at: null,
          pickup_otp_hash: null,
          delivery_otp_hash: null,
          pickup_otp_plain: null,
          delivery_otp_plain: null,
          offers: updatedOffers,
        })
        .eq('id', delivery.id);

      await matchDeliveryToDrivers(delivery.id);
      emitToOrder(delivery.order_id, 'delivery:reassigned', { deliveryId: delivery.id });
      sendSuccess(res, { cancelled: true }, 'Assignment cancelled and delivery returned to matching pool');
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/confirm-pickup',
  requireAuth,
  requireRole('driver'),
  validateBody(z.object({ otp: z.string().min(1) })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const normalizedOtp = validateOtpFormat(req.body.otp);
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();

      checkDeliveryOtpPreconditions(delivery, driver.id, 'pickup');
      const check = verifyOtpHashMatch(delivery!, 'pickup', normalizedOtp);
      if (!check.valid) {
        await supabaseAdmin
          .from('deliveries')
          .update({
            pickup_otp_attempts: check.nextAttempts,
            pickup_otp_locked_until: check.lockedUntil,
          })
          .eq('id', delivery!.id);

        if (check.lockedUntil) {
          throw new AppError(429, 'MAX_ATTEMPTS_EXCEEDED', 'Maximum pickup OTP attempts exceeded. Locked for 15 minutes.');
        }
        throw new AppError(400, 'INVALID_PICKUP_OTP', 'Invalid pickup OTP');
      }

      const nowIso = new Date().toISOString();
      const { data: updated } = await supabaseAdmin
        .from('deliveries')
        .update({
          status: 'in_transit',
          picked_up_at: nowIso,
          pickup_verified_at: nowIso,
          pickup_otp_plain: null,
          pickup_otp_attempts: 0,
          pickup_otp_locked_until: null,
        })
        .eq('id', delivery!.id)
        .in('status', ['assigned', 'en_route_to_pickup'])
        .is('pickup_verified_at', null)
        .select('*')
        .maybeSingle();

      if (!updated) {
        throw new AppError(409, 'DELIVERY_ALREADY_VERIFIED', 'Pickup has already been verified');
      }

      await supabaseAdmin.from('orders').update({ status: 'in_transit' }).eq('id', delivery!.order_id);
      emitToOrder(delivery!.order_id, 'order:status_updated', { orderId: delivery!.order_id, status: 'in_transit' });
      sendSuccess(res, { delivery: updated }, 'Pickup confirmed');
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/confirm-delivery',
  requireAuth,
  requireRole('driver'),
  validateBody(z.object({ otp: z.string().min(1), proofOfDeliveryUrl: z.string().url().optional() })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const normalizedOtp = validateOtpFormat(req.body.otp);
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('*')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('*')
        .eq('id', req.params.id)
        .maybeSingle();

      checkDeliveryOtpPreconditions(delivery, driver.id, 'delivery');
      const check = verifyOtpHashMatch(delivery!, 'delivery', normalizedOtp);
      if (!check.valid) {
        await supabaseAdmin
          .from('deliveries')
          .update({
            delivery_otp_attempts: check.nextAttempts,
            delivery_otp_locked_until: check.lockedUntil,
          })
          .eq('id', delivery!.id);

        if (check.lockedUntil) {
          throw new AppError(429, 'MAX_ATTEMPTS_EXCEEDED', 'Maximum delivery OTP attempts exceeded. Locked for 15 minutes.');
        }
        throw new AppError(400, 'INVALID_DELIVERY_OTP', 'Invalid delivery OTP');
      }

      const nowIso = new Date().toISOString();
      const { data: updated } = await supabaseAdmin
        .from('deliveries')
        .update({
          status: 'delivered',
          delivered_at: nowIso,
          delivery_verified_at: nowIso,
          delivery_otp_plain: null,
          delivery_otp_attempts: 0,
          delivery_otp_locked_until: null,
          proof_of_delivery_url: req.body.proofOfDeliveryUrl ?? null,
        })
        .eq('id', delivery!.id)
        .in('status', ['picked_up', 'in_transit'])
        .is('delivery_verified_at', null)
        .select('*')
        .maybeSingle();

      if (!updated) {
        throw new AppError(409, 'DELIVERY_ALREADY_VERIFIED', 'Delivery has already been verified');
      }

      await supabaseAdmin
        .from('drivers')
        .update({
          completed_deliveries_count: driver.completed_deliveries_count + 1,
          total_earnings: Number(driver.total_earnings) + Number(delivery!.driver_payout_amount),
        })
        .eq('id', driver.id);

      await supabaseAdmin.from('orders').update({ status: 'delivered' }).eq('id', delivery!.order_id);
      emitToOrder(delivery!.order_id, 'order:status_updated', { orderId: delivery!.order_id, status: 'delivered' });
      sendSuccess(res, { delivery: updated }, 'Delivery confirmed');
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/location',
  requireAuth,
  requireRole('driver'),
  requireVerifiedEntity,
  validateBody(
    z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracyM: z.number().int().min(0).optional().nullable(),
    })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { lat, lng, accuracyM } = req.body;

      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('id')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      // Find active delivery assigned to this driver
      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('id, order_id, status, assigned_driver_id')
        .eq('assigned_driver_id', driver.id)
        .in('status', ['assigned', 'en_route_to_pickup', 'picked_up', 'in_transit'])
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!delivery) {
        throw new AppError(404, 'NO_ACTIVE_DELIVERY', 'No active delivery found for this driver');
      }

      // Upsert latest driver location
      const { error: locErr } = await supabaseAdmin.from('driver_locations').upsert(
        {
          driver_id: driver.id,
          order_id: delivery.order_id,
          lat,
          lng,
          source: 'gps',
          accuracy_m: accuracyM ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'driver_id' }
      );
      if (locErr) throw new AppError(500, 'LOCATION_SAVE_FAILED', locErr.message);

      // Append ping history
      await supabaseAdmin.from('delivery_location_pings').insert({
        delivery_id: delivery.id,
        driver_id: driver.id,
        lat,
        lng,
        recorded_at: new Date().toISOString(),
      });

      // Broadcast live location to everyone in the order room
      emitToOrder(delivery.order_id, 'delivery:location_updated', {
        deliveryId: delivery.id,
        orderId: delivery.order_id,
        driverId: driver.id,
        lat,
        lng,
        recordedAt: new Date().toISOString(),
        status: delivery.status,
      });

      // Notify org rooms so dashboard listeners can refresh
      const { data: order } = await supabaseAdmin
        .from('orders')
        .select('factory_org_id, supplier_org_id')
        .eq('id', delivery.order_id)
        .single();
      if (order) {
        emitToOrg(order.factory_org_id, 'delivery:location_updated', {
          deliveryId: delivery.id,
          driverId: driver.id,
          lat,
          lng,
          status: delivery.status,
        });
        emitToOrg(order.supplier_org_id, 'delivery:location_updated', {
          deliveryId: delivery.id,
          driverId: driver.id,
          lat,
          lng,
          status: delivery.status,
        });
      }

      sendSuccess(res, { deliveryId: delivery.id, lat, lng }, 'Location updated');
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/:id/tracking',
  requireAuth,
  requireRole('factory', 'supplier', 'driver', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('*, orders(id, order_number, factory_org_id, supplier_org_id, item_snapshot, urgency, required_by, status)')
        .eq('id', req.params.id)
        .single();
      if (!delivery) throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Delivery not found');

      const order = (delivery as any).orders;
      const isFactory = order?.factory_org_id === req.user!.organisationId;
      const isSupplier = order?.supplier_org_id === req.user!.organisationId;
      const isAdmin = req.user!.role === 'admin';

      // Driver must be the assigned driver
      let isAssignedDriver = false;
      if (req.user!.role === 'driver') {
        const { data: drv } = await supabaseAdmin
          .from('drivers')
          .select('id')
          .eq('user_id', req.user!.userId)
          .single();
        isAssignedDriver = Boolean(drv && drv.id === delivery.assigned_driver_id);
      }

      if (!isAdmin && !isFactory && !isSupplier && !isAssignedDriver) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Access denied');
      }

      // Latest driver location (stored by order_id)
      const { data: location } = await supabaseAdmin
        .from('driver_locations')
        .select('lat, lng, source, accuracy_m, updated_at')
        .eq('order_id', delivery.order_id)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      // Recent ping history (last 50)
      const { data: pings } = await supabaseAdmin
        .from('delivery_location_pings')
        .select('lat, lng, recorded_at')
        .eq('delivery_id', delivery.id)
        .order('recorded_at', { ascending: false })
        .limit(50);

      // Driver profile for display
      let driverProfile = null;
      if (delivery.assigned_driver_id) {
        const { data: drv } = await supabaseAdmin
          .from('drivers')
          .select('vehicle_type, vehicle_registration_no, rating_avg, completed_deliveries_count')
          .eq('id', delivery.assigned_driver_id)
          .single();
        driverProfile = drv;
      }

      sendSuccess(res, {
        delivery: {
          id: delivery.id,
          status: delivery.status,
          pickup_zone_label: delivery.pickup_zone_label,
          dropoff_zone_label: delivery.dropoff_zone_label,
          package_weight_kg: delivery.package_weight_kg,
          required_by: delivery.required_by,
          picked_up_at: delivery.picked_up_at,
          delivered_at: delivery.delivered_at,
          driver_payout_amount: delivery.driver_payout_amount,
          estimated_detour_km: delivery.estimated_detour_km,
        },
        order: {
          id: order?.id ?? delivery.order_id,
          order_number: order?.order_number ?? null,
          item_snapshot: order?.item_snapshot,
          urgency: order?.urgency,
          required_by: order?.required_by,
          status: order?.status,
        },
        driver: driverProfile,
        location,
        route: (pings || []).reverse(),
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
