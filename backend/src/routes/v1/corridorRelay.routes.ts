import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { generateNumericOtp, hashToken } from '../../utils/otp';
import { emitToOrder, emitToOrg } from '../../sockets/socketServer';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

const selectTierSchema = z.object({
  deliveryId: z.string().uuid(),
  tier: z.enum(['tier1_midc', 'tier2_corridor']),
  tier1RunnerType: z.enum(['security_peon', 'midc_runner', 'own_bike']).optional(),
  tier1RunnerName: z.string().max(100).optional().nullable(),
});

router.post(
  '/select-tier',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(selectTierSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { deliveryId, tier, tier1RunnerType, tier1RunnerName } = req.body;

      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('*, orders(factory_org_id, supplier_org_id)')
        .eq('id', deliveryId)
        .single();
      if (!delivery) throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Delivery not found');

      const order = (delivery as any).orders;
      if (order.factory_org_id !== req.user!.organisationId) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Delivery does not belong to your factory');
      }

      const updatePayload: Record<string, unknown> = { delivery_tier: tier };
      if (tier === 'tier1_midc') {
        updatePayload.tier1_runner_type = tier1RunnerType ?? 'own_bike';
        updatePayload.tier1_runner_name = tier1RunnerName ?? null;
      }

      const { data: updated } = await supabaseAdmin
        .from('deliveries')
        .update(updatePayload)
        .eq('id', deliveryId)
        .select('*')
        .single();

      const handlingFee = tier === 'tier2_corridor' ? 20 : 0; // ₹20 hub handling fee for corridor
      await supabaseAdmin
        .from('deliveries')
        .update({ handling_fee_paise: handlingFee * 100 })
        .eq('id', deliveryId);

      // If tier2, create relay legs
      if (tier === 'tier2_corridor') {
        const legOTP = generateNumericOtp(6);
        await supabaseAdmin.from('relay_legs').insert([
          {
            delivery_id: deliveryId,
            leg_number: 1,
            leg_type: 'hub_drop',
            from_location: 'City Dealer',
            to_location: 'Chhatrapati Square Hub',
            otp: legOTP,
            status: 'at_hub',
          },
          {
            delivery_id: deliveryId,
            leg_number: 2,
            leg_type: 'bus_carry',
            from_location: 'Chhatrapati Square Hub',
            to_location: 'Butibori Stop Hub',
            otp: generateNumericOtp(6),
            status: 'at_hub',
          },
          {
            delivery_id: deliveryId,
            leg_number: 3,
            leg_type: 'last_mile_dash',
            from_location: 'Butibori Stop Hub',
            to_location: 'Factory Gate',
            otp: generateNumericOtp(6),
            status: 'at_hub',
          },
        ]);
      }

      sendSuccess(
        res,
        { delivery: updated, tier },
        `Delivery tier set to ${tier === 'tier1_midc' ? 'Tier 1 (MIDC bike, <5 km)' : 'Tier 2 (Corridor Relay Express ~45-60 min)'}`,
        200
      );
    } catch (error) {
      next(error);
    }
  }
);

const assignCourierSchema = z.object({
  legId: z.string().uuid(),
  courierId: z.string().uuid(),
});

router.post(
  '/relay-legs/:id/assign-courier',
  requireAuth,
  requireRole('factory', 'admin'),
  validateBody(assignCourierSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courierId } = req.body;

      const { data: leg } = await supabaseAdmin
        .from('relay_legs')
        .select('*, deliveries(order_id, delivery_tier)')
        .eq('id', req.params.id)
        .single();
      if (!leg) throw new AppError(404, 'LEG_NOT_FOUND', 'Relay leg not found');

      const { data: updated } = await supabaseAdmin
        .from('relay_legs')
        .update({ handled_by: courierId, status: 'in_transit_bus', started_at: new Date().toISOString() })
        .eq('id', req.params.id)
        .select('*')
        .single();

      emitToOrder((leg as any).deliveries.order_id, 'relay_leg:courier_assigned', {
        legId: leg.id,
        courierId,
        status: 'in_transit_bus',
      });

      sendSuccess(res, { leg: updated }, 'Commuter courier assigned to relay leg.');
    } catch (error) {
      next(error);
    }
  }
);

const verifyLegOtpSchema = z.object({
  otp: z.string().trim().length(6),
});

router.post(
  '/relay-legs/:id/verify-otp',
  requireAuth,
  validateBody(verifyLegOtpSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const normalizedOtp = String(req.body.otp ?? '').replace(/[\s-]+/g, '').trim();

      const { data: leg } = await supabaseAdmin
        .from('relay_legs')
        .select('*, deliveries(order_id)')
        .eq('id', req.params.id)
        .single();
      if (!leg) throw new AppError(404, 'LEG_NOT_FOUND', 'Relay leg not found');
      if (leg.status === 'completed' || leg.otp_verified_at) {
        throw new AppError(409, 'LEG_ALREADY_VERIFIED', 'Relay leg OTP already verified');
      }

      if (leg.otp !== normalizedOtp) {
        throw new AppError(400, 'INVALID_OTP', 'Invalid handoff OTP');
      }

      const nextStatus: Record<string, string> = {
        at_hub: 'in_transit_bus',
        in_transit_bus: 'at_drop_hub',
        at_drop_hub: 'last_mile',
        last_mile: 'completed',
      };

      const { data: updated } = await supabaseAdmin
        .from('relay_legs')
        .update({
          status: nextStatus[leg.status] || 'completed',
          otp_verified_at: new Date().toISOString(),
          completed_at: nextStatus[leg.status] === 'completed' ? new Date().toISOString() : null,
        })
        .eq('id', leg.id)
        .select('*')
        .single();

      // If all legs completed, mark delivery delivered
      if (nextStatus[leg.status] === 'completed') {
        const { data: legs } = await supabaseAdmin
          .from('relay_legs')
          .select('status')
          .eq('delivery_id', leg.delivery_id);
        const allDone = (legs || []).every((l) => l.status === 'completed');
        if (allDone) {
          await supabaseAdmin
            .from('deliveries')
            .update({ status: 'delivered', delivered_at: new Date().toISOString() })
            .eq('id', leg.delivery_id);
          await supabaseAdmin
            .from('orders')
            .update({ status: 'delivered' })
            .eq('id', (leg as any).deliveries.order_id);
          emitToOrder((leg as any).deliveries.order_id, 'order:status_updated', {
            orderId: (leg as any).deliveries.order_id,
            status: 'delivered',
          });
        }
      }

      emitToOrder((leg as any).deliveries.order_id, 'relay_leg:verified', {
        legId: leg.id,
        legType: leg.leg_type,
        status: updated.status,
      });

      sendSuccess(res, { leg: updated }, `Handoff OTP verified for ${leg.leg_type}.`);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/relay-legs/:deliveryId',
  requireAuth,
  requireRole('factory', 'supplier', 'driver', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: legs } = await supabaseAdmin
        .from('relay_legs')
        .select('*, commuter_couriers(full_name, phone)')
        .eq('delivery_id', req.params.deliveryId)
        .order('leg_number', { ascending: true });
      sendSuccess(res, legs || []);
    } catch (error) {
      next(error);
    }
  }
);

// Commuter courier registration
const registerCourierSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(10).max(16),
  busRoute: z.string().trim().default('Chhatrapati Square → Butibori/MIHAN'),
  boardingStop: z.string().trim().default('Chhatrapati Square'),
  alightingStop: z.string().trim().default('Butibori'),
  idProofUrl: z.string().url().optional().nullable(),
});

router.post(
  '/commuter/register',
  requireAuth,
  requireRole('driver', 'admin'),
  requireVerifiedEntity,
  validateBody(registerCourierSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { fullName, phone, busRoute, boardingStop, alightingStop, idProofUrl } = req.body;

      const { data: userProfile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('id', req.user!.userId)
        .single();
      if (!userProfile) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found');

      const { data: courier, error } = await supabaseAdmin
        .from('commuter_couriers')
        .insert({
          user_id: userProfile.id,
          full_name: fullName,
          phone,
          bus_route: busRoute,
          usual_boarding_stop: boardingStop,
          usual_alighting_stop: alightingStop,
          id_proof_url: idProofUrl ?? null,
          verification_status: 'registered',
        })
        .select('*')
        .single();

      if (error || !courier) throw new AppError(400, 'COURIER_REGISTER_FAILED', error?.message || 'Failed to register courier');

      sendSuccess(res, { courier }, 'Commuter courier registered. Awaiting verification.', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/commuter/my-legs',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Find courier by user_id
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('id')
        .eq('id', req.user!.userId)
        .single();
      if (!profile) throw new AppError(404, 'PROFILE_NOT_FOUND', 'Profile not found');

      const { data: courier } = await supabaseAdmin
        .from('commuter_couriers')
        .select('id')
        .eq('user_id', profile.id)
        .single();
      if (!courier) {
        return sendSuccess(res, [], 'Not registered as a commuter courier.');
      }

      const { data: legs } = await supabaseAdmin
        .from('relay_legs')
        .select('*, deliveries(order_id, delivery_tier, pickup_zone_label, dropoff_zone_label)')
        .eq('handled_by', courier.id)
        .order('created_at', { ascending: false });
      sendSuccess(res, legs || []);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
