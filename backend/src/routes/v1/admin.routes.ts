import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();
router.use(requireAuth, requireRole('admin'));

const decisionSchema = z.object({
  decision: z.enum(['verified', 'rejected', 'suspended']),
  reason: z.string().max(500).default(''),
});

router.get('/verifications/pending', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [{ data: organisations }, { data: drivers }] = await Promise.all([
      supabaseAdmin.from('organisations').select('*').eq('verification_status', 'pending').eq('is_deleted', false),
      supabaseAdmin.from('drivers').select('*, profiles(full_name, email, phone)').eq('verification_status', 'pending').eq('is_deleted', false),
    ]);
    sendSuccess(res, { organisations: organisations || [], drivers: drivers || [] });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/organisations/:id/verify',
  validateBody(decisionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: org, error } = await supabaseAdmin
        .from('organisations')
        .update({
          verification_status: req.body.decision,
          verified_by: req.user!.userId,
          verified_at: new Date().toISOString(),
          rejection_reason: req.body.decision === 'rejected' ? req.body.reason : null,
        })
        .eq('id', req.params.id)
        .select('*')
        .single();

      if (error || !org) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Organisation not found');

      await supabaseAdmin
        .from('profiles')
        .update({ verification_status: req.body.decision })
        .eq('organisation_id', org.id);

      await supabaseAdmin.from('audit_logs').insert({
        actor_user_id: req.user!.userId,
        actor_role: 'admin',
        action: `ORG_${req.body.decision.toUpperCase()}`,
        target_table: 'organisations',
        target_id: org.id,
        metadata: { reason: req.body.reason },
      });

      sendSuccess(res, { verificationStatus: org.verification_status, organisation: org });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/drivers/:id/verify',
  validateBody(decisionSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: driver, error } = await supabaseAdmin
        .from('drivers')
        .update({
          verification_status: req.body.decision,
          verified_by: req.user!.userId,
          verified_at: new Date().toISOString(),
        })
        .eq('id', req.params.id)
        .select('*')
        .single();

      if (error || !driver) throw new AppError(404, 'DRIVER_NOT_FOUND', 'Driver not found');

      await supabaseAdmin
        .from('profiles')
        .update({ verification_status: req.body.decision })
        .eq('id', driver.user_id);

      await supabaseAdmin.from('audit_logs').insert({
        actor_user_id: req.user!.userId,
        actor_role: 'admin',
        action: `DRIVER_${req.body.decision.toUpperCase()}`,
        target_table: 'drivers',
        target_id: driver.id,
        metadata: { reason: req.body.reason },
      });

      sendSuccess(res, { verificationStatus: driver.verification_status, driver });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/analytics/overview', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [factories, suppliers, drivers, listings, activeOrders, completedOrders, disputes] = await Promise.all([
      supabaseAdmin.from('organisations').select('*', { count: 'exact', head: true }).eq('type', 'factory').eq('is_deleted', false),
      supabaseAdmin.from('organisations').select('*', { count: 'exact', head: true }).eq('type', 'supplier').eq('is_deleted', false),
      supabaseAdmin.from('drivers').select('*', { count: 'exact', head: true }).eq('is_deleted', false),
      supabaseAdmin.from('supplier_listings').select('*', { count: 'exact', head: true }).eq('is_deleted', false).eq('is_active', true),
      supabaseAdmin.from('orders').select('*', { count: 'exact', head: true }).in('status', ['confirmed', 'preparing', 'ready_for_pickup', 'in_transit']),
      supabaseAdmin.from('orders').select('*', { count: 'exact', head: true }).in('status', ['delivered', 'completed']),
      supabaseAdmin.from('disputes').select('*', { count: 'exact', head: true }).in('status', ['open', 'under_review']),
    ]);

    sendSuccess(res, {
      kpis: {
        factoriesCount: factories.count || 0,
        suppliersCount: suppliers.count || 0,
        driversCount: drivers.count || 0,
        listingsCount: listings.count || 0,
        activeOrdersCount: activeOrders.count || 0,
        completedOrdersCount: completedOrders.count || 0,
        openDisputesCount: disputes.count || 0,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get('/disputes', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: disputes } = await supabaseAdmin.from('disputes').select('*').order('created_at', { ascending: false });
    sendSuccess(res, { disputes: disputes || [] });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/disputes/:id/resolve',
  validateBody(z.object({ status: z.enum(['resolved', 'closed']), resolutionNotes: z.string().min(5) })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: dispute, error } = await supabaseAdmin
        .from('disputes')
        .update({
          status: req.body.status,
          resolution_notes: req.body.resolutionNotes,
          assigned_admin_id: req.user!.userId,
          resolved_at: new Date().toISOString(),
        })
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error || !dispute) throw new AppError(404, 'DISPUTE_NOT_FOUND', 'Dispute not found');

      await supabaseAdmin.from('audit_logs').insert({
        actor_user_id: req.user!.userId,
        actor_role: 'admin',
        action: `DISPUTE_${req.body.status.toUpperCase()}`,
        target_table: 'disputes',
        target_id: dispute.id,
        metadata: { resolutionNotes: req.body.resolutionNotes },
      });

      sendSuccess(res, { dispute });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/listings', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: listings, error } = await supabaseAdmin
      .from('supplier_listings')
      .select('*, organisations(name, city)')
      .eq('is_deleted', false)
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
    sendSuccess(res, { listings: listings || [] });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/listings/:id/moderate',
  validateBody(z.object({ moderationStatus: z.enum(['approved', 'flagged', 'removed']), reason: z.string().max(300).default('') })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: listing, error } = await supabaseAdmin
        .from('supplier_listings')
        .update({
          moderation_status: req.body.moderationStatus,
          is_active: req.body.moderationStatus === 'approved',
        })
        .eq('id', req.params.id)
        .select('*')
        .single();
      if (error || !listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');

      await supabaseAdmin.from('audit_logs').insert({
        actor_user_id: req.user!.userId,
        actor_role: 'admin',
        action: `LISTING_${req.body.moderationStatus.toUpperCase()}`,
        target_table: 'supplier_listings',
        target_id: listing.id,
        metadata: { reason: req.body.reason },
      });

      sendSuccess(res, { listing });
    } catch (error) {
      next(error);
    }
  }
);

router.get('/audit-logs', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: logs } = await supabaseAdmin.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(50);
    sendSuccess(res, { logs: logs || [] });
  } catch (error) {
    next(error);
  }
});

export default router;
