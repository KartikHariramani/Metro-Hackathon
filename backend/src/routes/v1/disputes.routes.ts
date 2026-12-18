import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { generateHumanId } from '../../utils/otp';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.post(
  '/',
  requireAuth,
  requireRole('factory', 'supplier', 'driver'),
  validateBody(
    z.object({
      orderId: z.string().uuid(),
      category: z.enum(['wrong_part', 'damaged_in_transit', 'delayed_delivery', 'missing_quantity', 'payment_issue', 'other']),
      description: z.string().trim().min(10).max(2000),
    })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: order } = await supabaseAdmin
        .from('orders')
        .select('id, factory_org_id, supplier_org_id, status')
        .eq('id', req.body.orderId)
        .single();
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

      const orgId = req.user!.organisationId;
      if (order.factory_org_id !== orgId && order.supplier_org_id !== orgId) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'You cannot raise a dispute on this order');
      }

      const { data: dispute, error } = await supabaseAdmin
        .from('disputes')
        .insert({
          dispute_number: generateHumanId('DSP'),
          order_id: order.id,
          raised_by_user_id: req.user!.userId,
          category: req.body.category,
          description: req.body.description,
          status: 'open',
        })
        .select('*')
        .single();

      if (error || !dispute) throw new AppError(400, 'DISPUTE_FAILED', error?.message || 'Failed to create dispute');

      await supabaseAdmin.from('orders').update({ status: 'disputed' }).eq('id', order.id);
      sendSuccess(res, { dispute }, 'Dispute raised for admin review', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    let query = supabaseAdmin.from('disputes').select('*').order('created_at', { ascending: false });
    if (req.user!.role !== 'admin') {
      query = query.eq('raised_by_user_id', req.user!.userId);
    }
    const { data, error } = await query.limit(50);
    if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
    sendSuccess(res, { disputes: data || [] });
  } catch (error) {
    next(error);
  }
});

export default router;
