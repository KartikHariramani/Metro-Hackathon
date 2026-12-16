import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { createOrganisationSchema } from '../../validators/schemas';
import { supabaseAdmin } from '../../config/supabase';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/',
  requireAuth,
  requireRole('factory', 'supplier'),
  validateBody(createOrganisationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.user!.organisationId) {
        throw new AppError(409, 'ORGANISATION_ALREADY_LINKED', 'Organisation already linked');
      }
      if (req.body.type !== req.user!.role) {
        throw new AppError(400, 'ROLE_TYPE_MISMATCH', `Organisation type must match role (${req.user!.role})`);
      }

      const { data: org, error } = await supabaseAdmin
        .from('organisations')
        .insert({
          name: req.body.name,
          type: req.body.type,
          gst_number: req.body.gstNumber ?? null,
          business_reg_number: req.body.businessRegNumber ?? null,
          industry_sector: req.body.industrySector ?? null,
          contact_email: req.body.contactEmail,
          contact_phone: req.body.contactPhone,
          address_line1: req.body.addressLine1,
          address_line2: req.body.addressLine2,
          city: req.body.city,
          industrial_zone: req.body.industrialZone,
          state: req.body.state,
          postal_code: req.body.postalCode,
          country: req.body.country,
          lat: req.body.lat,
          lng: req.body.lng,
          verification_docs: req.body.verificationDocs,
          verification_status: 'pending',
        })
        .select('*')
        .single();

      if (error || !org) {
        throw new AppError(400, 'ORG_CREATE_FAILED', error?.message || 'Unable to create organisation');
      }

      await supabaseAdmin
        .from('profiles')
        .update({ organisation_id: org.id, org_role: 'owner', verification_status: 'pending' })
        .eq('id', req.user!.userId);

      await supabaseAdmin.from('audit_logs').insert({
        actor_user_id: req.user!.userId,
        actor_role: req.user!.role,
        action: 'ORG_CREATED',
        target_table: 'organisations',
        target_id: org.id,
        metadata: { type: org.type, name: org.name },
      });

      sendSuccess(res, { organisation: org }, 'Organisation submitted for verification', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/me',
  requireAuth,
  requireRole('factory', 'supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user!.organisationId) {
        throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'No organisation linked');
      }
      const { data: org } = await supabaseAdmin
        .from('organisations')
        .select('*')
        .eq('id', req.user!.organisationId)
        .single();
      sendSuccess(res, { organisation: org });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
