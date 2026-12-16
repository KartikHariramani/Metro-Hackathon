import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { matchDeliveryToDrivers } from '../../services/routeMatchingService';
import { emitToOrder } from '../../sockets/socketServer';
import { generateNumericOtp, hashToken } from '../../utils/otp';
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
          offers: updatedOffers,
        })
        .eq('id', req.params.id)
        .is('assigned_driver_id', null)
        .select('*')
        .maybeSingle();

      if (error || !assigned) {
        throw new AppError(409, 'DELIVERY_ALREADY_ASSIGNED', 'Delivery was already claimed by another driver');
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
  '/:id/confirm-pickup',
  requireAuth,
  requireRole('driver'),
  validateBody(z.object({ otp: z.string().trim().length(6) })),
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

      if (!delivery || delivery.pickup_otp_hash !== hashToken(req.body.otp)) {
        throw new AppError(400, 'INVALID_PICKUP_OTP', 'Invalid pickup OTP');
      }

      const { data: updated } = await supabaseAdmin
        .from('deliveries')
        .update({ status: 'in_transit', picked_up_at: new Date().toISOString() })
        .eq('id', delivery.id)
        .select('*')
        .single();

      await supabaseAdmin.from('orders').update({ status: 'in_transit' }).eq('id', delivery.order_id);
      emitToOrder(delivery.order_id, 'order:status_updated', { orderId: delivery.order_id, status: 'in_transit' });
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
  validateBody(z.object({ otp: z.string().trim().length(6), proofOfDeliveryUrl: z.string().url().optional() })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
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
        .eq('assigned_driver_id', driver.id)
        .single();

      if (!delivery || delivery.delivery_otp_hash !== hashToken(req.body.otp)) {
        throw new AppError(400, 'INVALID_DELIVERY_OTP', 'Invalid delivery OTP');
      }

      const { data: updated } = await supabaseAdmin
        .from('deliveries')
        .update({
          status: 'delivered',
          delivered_at: new Date().toISOString(),
          proof_of_delivery_url: req.body.proofOfDeliveryUrl ?? null,
        })
        .eq('id', delivery.id)
        .select('*')
        .single();

      await supabaseAdmin
        .from('drivers')
        .update({
          completed_deliveries_count: driver.completed_deliveries_count + 1,
          total_earnings: Number(driver.total_earnings) + Number(delivery.driver_payout_amount),
        })
        .eq('id', driver.id);

      await supabaseAdmin.from('orders').update({ status: 'delivered' }).eq('id', delivery.order_id);
      emitToOrder(delivery.order_id, 'order:status_updated', { orderId: delivery.order_id, status: 'delivered' });
      sendSuccess(res, { delivery: updated }, 'Delivery confirmed');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
