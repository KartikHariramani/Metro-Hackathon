import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { submitQuotationSchema } from '../../validators/schemas';
import { supabaseAdmin } from '../../config/supabase';
import { emitToOrg } from '../../sockets/socketServer';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/part-requests/:requestId/quotations',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  validateBody(submitQuotationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: partRequest } = await supabaseAdmin
        .from('part_requests')
        .select('*')
        .eq('id', req.params.requestId)
        .single();

      if (!partRequest) throw new AppError(404, 'REQUEST_NOT_FOUND', 'Part request not found');
      if (!['open', 'quoted'].includes(partRequest.status)) {
        throw new AppError(422, 'REQUEST_NOT_OPEN', 'Part request is no longer accepting quotations');
      }

      const responseTimeMinutes = Math.max(
        1,
        Math.round((Date.now() - new Date(partRequest.created_at).getTime()) / 60000)
      );

      const { data: quotation, error } = await supabaseAdmin
        .from('quotations')
        .insert({
          part_request_id: partRequest.id,
          supplier_org_id: req.user!.organisationId,
          submitted_by: req.user!.userId,
          supplier_listing_id: req.body.supplierListingId ?? null,
          offered_part_title: req.body.offeredPartTitle,
          offered_part_number: req.body.offeredPartNumber.toUpperCase(),
          offered_brand: req.body.offeredBrand,
          is_alternative_part: req.body.isAlternativePart,
          unit_price: req.body.unitPrice,
          quantity_available: req.body.quantityAvailable,
          estimated_prep_minutes: req.body.estimatedPrepMinutes,
          estimated_package_weight_kg: req.body.estimatedPackageWeightKg,
          estimated_dimensions_cm: req.body.estimatedDimensionsCm,
          notes: req.body.notes,
          valid_until: req.body.validUntil,
          response_time_minutes: responseTimeMinutes,
        })
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') {
          throw new AppError(409, 'DUPLICATE_QUOTATION', 'Quotation already submitted for this request');
        }
        throw new AppError(400, 'QUOTATION_FAILED', error.message);
      }

      await supabaseAdmin
        .from('part_requests')
        .update({ status: 'quoted', quotation_count: partRequest.quotation_count + 1 })
        .eq('id', partRequest.id);

      emitToOrg(partRequest.factory_org_id, 'quotation:received', {
        requestId: partRequest.id,
        quotationId: quotation.id,
        unitPrice: quotation.unit_price,
      });

      sendSuccess(res, { quotation }, 'Quotation submitted', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/part-requests/:requestId/quotations',
  requireAuth,
  requireRole('factory', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: quotations, error } = await supabaseAdmin
        .from('quotations')
        .select('*, organisations(id, name, city, industrial_zone, avg_rating, fulfilment_rate_pct)')
        .eq('part_request_id', req.params.requestId)
        .order('unit_price', { ascending: true });

      if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
      sendSuccess(res, { quotations: quotations || [] });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/quotations/:id/withdraw',
  requireAuth,
  requireRole('supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: quotation, error } = await supabaseAdmin
        .from('quotations')
        .update({ status: 'withdrawn' })
        .eq('id', req.params.id)
        .eq('supplier_org_id', req.user!.organisationId)
        .eq('status', 'submitted')
        .select('*')
        .single();
      if (error || !quotation) throw new AppError(404, 'QUOTATION_NOT_FOUND', 'Submitted quotation not found');
      sendSuccess(res, { quotation }, 'Quotation withdrawn');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
