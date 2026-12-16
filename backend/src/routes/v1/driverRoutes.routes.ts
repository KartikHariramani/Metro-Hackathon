import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { computeRouteBoundingBox } from '../../utils/geo';
import { matchDeliveryToDrivers } from '../../services/routeMatchingService';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/',
  requireAuth,
  requireRole('driver'),
  requireVerifiedEntity,
  validateBody(
    z.object({
      originAddress: z.string().trim().min(2),
      originCoordinates: z.tuple([z.number(), z.number()]),
      destinationAddress: z.string().trim().min(2),
      destinationCoordinates: z.tuple([z.number(), z.number()]),
      departureTime: z.string(),
      estimatedArrivalTime: z.string(),
      maxDetourKm: z.number().min(1).max(50).default(15),
      availableWeightKg: z.number().positive(),
      availableVolumeCm3: z.number().min(100),
    })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('*')
        .eq('user_id', req.user!.userId)
        .single();
      if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver profile not found');

      if (req.body.availableWeightKg > driver.max_weight_kg) {
        throw new AppError(400, 'CAPACITY_EXCEEDED', 'Available weight exceeds vehicle capacity');
      }

      const bbox = computeRouteBoundingBox(req.body.originCoordinates, req.body.destinationCoordinates);
      const { data: route, error } = await supabaseAdmin
        .from('driver_routes')
        .insert({
          driver_id: driver.id,
          origin_address: req.body.originAddress,
          origin_lng: req.body.originCoordinates[0],
          origin_lat: req.body.originCoordinates[1],
          destination_address: req.body.destinationAddress,
          destination_lng: req.body.destinationCoordinates[0],
          destination_lat: req.body.destinationCoordinates[1],
          route_bbox: bbox,
          departure_time: req.body.departureTime,
          estimated_arrival_time: req.body.estimatedArrivalTime,
          max_detour_km: req.body.maxDetourKm,
          available_weight_kg: req.body.availableWeightKg,
          available_volume_cm3: req.body.availableVolumeCm3,
          status: 'scheduled',
        })
        .select('*')
        .single();

      if (error || !route) throw new AppError(400, 'ROUTE_CREATE_FAILED', error?.message || 'Failed');

      const { data: pendingDeliveries } = await supabaseAdmin
        .from('deliveries')
        .select('id')
        .eq('status', 'matching');

      for (const d of pendingDeliveries || []) {
        await matchDeliveryToDrivers(d.id);
      }

      sendSuccess(res, { route }, 'Route published', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get('/', requireAuth, requireRole('driver'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: driver } = await supabaseAdmin
      .from('drivers')
      .select('id')
      .eq('user_id', req.user!.userId)
      .single();
    if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

    const { data: routes } = await supabaseAdmin
      .from('driver_routes')
      .select('*')
      .eq('driver_id', driver.id)
      .order('departure_time', { ascending: false });

    sendSuccess(res, { routes: routes || [] });
  } catch (error) {
    next(error);
  }
});

export default router;
