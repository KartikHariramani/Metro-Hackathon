import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { createListingSchema, updateListingSchema } from '../../validators/schemas';
import { supabaseAdmin } from '../../config/supabase';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  validateBody(createListingSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: org } = await supabaseAdmin
        .from('organisations')
        .select('id, lat, lng')
        .eq('id', req.user!.organisationId)
        .single();
      if (!org) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Supplier organisation not found');

      const { data: listing, error } = await supabaseAdmin
        .from('supplier_listings')
        .insert({
          supplier_org_id: org.id,
          created_by: req.user!.userId,
          title: req.body.title,
          part_number: req.body.partNumber.toUpperCase(),
          alternate_part_numbers: req.body.alternatePartNumbers,
          brand: req.body.brand,
          category: req.body.category,
          condition: req.body.condition,
          description: req.body.description,
          specifications: req.body.specifications,
          images: req.body.images,
          unit_price: req.body.unitPrice,
          stock_quantity: req.body.stockQuantity,
          min_order_quantity: req.body.minOrderQuantity,
          package_weight_kg: req.body.packageWeightKg,
          package_length_cm: req.body.packageLengthCm,
          package_width_cm: req.body.packageWidthCm,
          package_height_cm: req.body.packageHeightCm,
          lat: org.lat,
          lng: org.lng,
          last_stock_confirmed_at: new Date().toISOString(),
        })
        .select('*')
        .single();

      if (error) throw new AppError(400, 'LISTING_CREATE_FAILED', error.message);
      sendSuccess(res, { listing }, 'Spare part listing published', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/',
  requireAuth,
  requireRole('supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: items, error } = await supabaseAdmin
        .from('supplier_listings')
        .select('*')
        .eq('supplier_org_id', req.user!.organisationId)
        .eq('is_deleted', false)
        .order('updated_at', { ascending: false });

      if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
      sendSuccess(res, items || []);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id',
  requireAuth,
  requireRole('supplier'),
  validateBody(updateListingSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const patch: Record<string, unknown> = {};
      if (req.body.title !== undefined) patch.title = req.body.title;
      if (req.body.unitPrice !== undefined) patch.unit_price = req.body.unitPrice;
      if (req.body.stockQuantity !== undefined) {
        patch.stock_quantity = req.body.stockQuantity;
        patch.last_stock_confirmed_at = new Date().toISOString();
      }
      if (req.body.isActive !== undefined) patch.is_active = req.body.isActive;

      const { data: listing, error } = await supabaseAdmin
        .from('supplier_listings')
        .update(patch)
        .eq('id', req.params.id)
        .eq('supplier_org_id', req.user!.organisationId)
        .eq('is_deleted', false)
        .select('*')
        .single();

      if (error || !listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
      sendSuccess(res, { listing }, 'Listing updated');
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/:id/confirm-stock',
  requireAuth,
  requireRole('supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: listing, error } = await supabaseAdmin
        .from('supplier_listings')
        .update({ last_stock_confirmed_at: new Date().toISOString() })
        .eq('id', req.params.id)
        .eq('supplier_org_id', req.user!.organisationId)
        .eq('is_deleted', false)
        .select('last_stock_confirmed_at')
        .single();

      if (error || !listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');
      sendSuccess(res, { lastStockConfirmedAt: listing.last_stock_confirmed_at }, 'Stock confirmed');
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  '/:id',
  requireAuth,
  requireRole('supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await supabaseAdmin
        .from('supplier_listings')
        .update({ is_deleted: true, deleted_at: new Date().toISOString(), is_active: false })
        .eq('id', req.params.id)
        .eq('supplier_org_id', req.user!.organisationId);
      sendSuccess(res, { deleted: true }, 'Listing removed');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
