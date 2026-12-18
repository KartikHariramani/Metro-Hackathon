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
  '/',
  requireAuth,
  requireRole('factory'),
  validateBody(
    z.object({
      orderId: z.string().uuid(),
      targetType: z.enum(['supplier', 'driver']),
      rating: z.number().int().min(1).max(5),
      comment: z.string().max(500).default(''),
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
      if (order.factory_org_id !== req.user!.organisationId) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Access denied');
      }
      if (!['delivered', 'completed'].includes(order.status)) {
        throw new AppError(422, 'ORDER_NOT_DELIVERED', 'Reviews can only be submitted after delivery');
      }

      let targetId = order.supplier_org_id;
      if (req.body.targetType === 'driver') {
        const { data: delivery } = await supabaseAdmin
          .from('deliveries')
          .select('assigned_driver_id')
          .eq('order_id', order.id)
          .maybeSingle();
        if (!delivery?.assigned_driver_id) {
          throw new AppError(404, 'DRIVER_NOT_ASSIGNED', 'No assigned driver to review for this order');
        }
        targetId = delivery.assigned_driver_id;
      }

      const { data: review, error } = await supabaseAdmin
        .from('reviews')
        .insert({
          order_id: order.id,
          reviewer_user_id: req.user!.userId,
          target_type: req.body.targetType,
          target_id: targetId,
          rating: req.body.rating,
          comment: req.body.comment,
        })
        .select('*')
        .single();

      if (error) {
        if (error.code === '23505') throw new AppError(409, 'ALREADY_REVIEWED', 'You have already reviewed this party for this order');
        throw new AppError(400, 'REVIEW_FAILED', error.message);
      }

      // Recompute average rating on target table
      const { data: allReviews } = await supabaseAdmin
        .from('reviews')
        .select('rating')
        .eq('target_type', req.body.targetType)
        .eq('target_id', targetId);
      if (allReviews && allReviews.length > 0) {
        const avg = Number(
          (allReviews.reduce((s: number, r: { rating: number }) => s + r.rating, 0) / allReviews.length).toFixed(2)
        );
        if (req.body.targetType === 'supplier') {
          await supabaseAdmin.from('organisations').update({ avg_rating: avg }).eq('id', targetId);
        } else {
          await supabaseAdmin.from('drivers').update({ rating_avg: avg }).eq('id', targetId);
        }
      }

      sendSuccess(res, { review }, 'Review submitted', 201);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
