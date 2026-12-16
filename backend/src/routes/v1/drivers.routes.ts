import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/profile',
  requireAuth,
  requireRole('driver'),
  validateBody(
    z.object({
      vehicleType: z.enum(['two_wheeler', 'three_wheeler', 'hatchback', 'pickup_van', 'mini_truck']),
      vehicleRegistrationNo: z.string().trim().min(4).max(20),
      licenseNumber: z.string().trim().min(5).max(30),
      licenseExpiry: z.string(),
      maxWeightKg: z.number().positive(),
      maxVolumeCm3: z.number().min(100),
      verificationDocs: z.array(z.object({ docType: z.string(), fileUrl: z.string().url() })).default([]),
    })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver, error } = await supabaseAdmin
        .from('drivers')
        .insert({
          user_id: req.user!.userId,
          vehicle_type: req.body.vehicleType,
          vehicle_registration_no: req.body.vehicleRegistrationNo.toUpperCase(),
          license_number: req.body.licenseNumber.toUpperCase(),
          license_expiry: req.body.licenseExpiry,
          max_weight_kg: req.body.maxWeightKg,
          max_volume_cm3: req.body.maxVolumeCm3,
          verification_docs: req.body.verificationDocs,
          verification_status: 'pending',
        })
        .select('*')
        .single();

      if (error) throw new AppError(400, 'DRIVER_PROFILE_FAILED', error.message);
      await supabaseAdmin.from('profiles').update({ verification_status: 'pending' }).eq('id', req.user!.userId);
      sendSuccess(res, { driver }, 'Driver profile submitted for verification', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get('/me', requireAuth, requireRole('driver'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: driver } = await supabaseAdmin
      .from('drivers')
      .select('*')
      .eq('user_id', req.user!.userId)
      .eq('is_deleted', false)
      .single();
    if (!driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver profile not found');
    sendSuccess(res, { driver });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/me/availability',
  requireAuth,
  requireRole('driver'),
  validateBody(z.object({ isAvailable: z.boolean() })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .update({ is_available: req.body.isAvailable })
        .eq('user_id', req.user!.userId)
        .select('*')
        .single();
      sendSuccess(res, { driver }, 'Availability updated');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
