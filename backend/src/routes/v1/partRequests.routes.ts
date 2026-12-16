import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { createRequestSchema } from '../../validators/schemas';
import { supabaseAdmin } from '../../config/supabase';
import { emitToOrg } from '../../sockets/socketServer';
import { generateHumanId } from '../../utils/otp';
import { haversineDistanceKm } from '../../utils/geo';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(createRequestSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (new Date(req.body.requiredBy) <= new Date()) {
        throw new AppError(400, 'INVALID_DEADLINE', 'requiredBy must be in the future');
      }

      const { data: factoryOrg } = await supabaseAdmin
        .from('organisations')
        .select('*')
        .eq('id', req.user!.organisationId)
        .single();
      if (!factoryOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Factory organisation not found');

      const { data: partRequest, error } = await supabaseAdmin
        .from('part_requests')
        .insert({
          request_number: generateHumanId('REQ'),
          factory_org_id: factoryOrg.id,
          created_by: req.user!.userId,
          part_title: req.body.partTitle,
          part_number: req.body.partNumber?.toUpperCase() ?? null,
          brand_preference: req.body.brandPreference ?? null,
          allow_equivalent: req.body.allowEquivalent,
          category: req.body.category,
          quantity: req.body.quantity,
          urgency: req.body.urgency,
          required_by: req.body.requiredBy,
          max_budget_per_unit: req.body.maxBudgetPerUnit ?? null,
          description: req.body.description,
          delivery_address: {
            line1: factoryOrg.address_line1,
            city: factoryOrg.city,
            industrialZone: factoryOrg.industrial_zone,
            state: factoryOrg.state,
            postalCode: factoryOrg.postal_code,
          },
          delivery_lat: factoryOrg.lat,
          delivery_lng: factoryOrg.lng,
          search_radius_km: req.body.searchRadiusKm,
        })
        .select('*')
        .single();

      if (error || !partRequest) throw new AppError(400, 'REQUEST_FAILED', error?.message || 'Failed');

      const { data: suppliers } = await supabaseAdmin
        .from('organisations')
        .select('id, lat, lng')
        .eq('type', 'supplier')
        .eq('verification_status', 'verified')
        .eq('is_deleted', false);

      const nearby = (suppliers || []).filter(
        (s) =>
          haversineDistanceKm([factoryOrg.lng, factoryOrg.lat], [s.lng, s.lat]) <=
          req.body.searchRadiusKm
      );

      for (const sup of nearby) {
        emitToOrg(sup.id, 'part_request:new', {
          requestId: partRequest.id,
          requestNumber: partRequest.request_number,
          partTitle: partRequest.part_title,
          urgency: partRequest.urgency,
        });
      }

      sendSuccess(res, { partRequest, notifiedSuppliersCount: nearby.length }, 'Part request created', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/',
  requireAuth,
  requireRole('factory', 'supplier', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let query = supabaseAdmin
        .from('part_requests')
        .select('*')
        .order('created_at', { ascending: false });

      if (req.user!.role === 'factory') {
        query = query.eq('factory_org_id', req.user!.organisationId);
      } else if (req.user!.role === 'supplier') {
        query = query.in('status', ['open', 'quoted']);
      }

      const { data, error } = await query.limit(50);
      if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
      sendSuccess(res, data || []);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/cancel',
  requireAuth,
  requireRole('factory'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: existing } = await supabaseAdmin
        .from('part_requests')
        .select('status')
        .eq('id', req.params.id)
        .eq('factory_org_id', req.user!.organisationId)
        .single();

      if (!existing) throw new AppError(404, 'REQUEST_NOT_FOUND', 'Part request not found');
      if (!['open', 'quoted'].includes(existing.status)) {
        throw new AppError(422, 'CANNOT_CANCEL_ORDERED_REQUEST', 'Cannot cancel request');
      }

      const { data: updated } = await supabaseAdmin
        .from('part_requests')
        .update({ status: 'cancelled' })
        .eq('id', req.params.id)
        .select('*')
        .single();
      sendSuccess(res, { partRequest: updated }, 'Part request cancelled');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
