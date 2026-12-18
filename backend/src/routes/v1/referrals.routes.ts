import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { generateHumanId } from '../../utils/otp';
import { randomBytes } from 'crypto';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

const generateCodeSchema = z.object({});

router.post(
  '/generate-code',
  requireAuth,
  validateBody(generateCodeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const code = `UM${randomBytes(3).toString('hex').toUpperCase()}`;
      const { data: referral, error } = await supabaseAdmin
        .from('referrals')
        .insert({
          referral_code: code,
          referrer_user_id: req.user!.userId,
          referrer_org_id: req.user!.organisationId ?? null,
          status: 'pending',
        })
        .select('*')
        .single();
      if (error || !referral) throw new AppError(400, 'CODE_GEN_FAILED', error?.message || 'Failed');
      sendSuccess(res, { referral }, 'Referral code generated', 201);
    } catch (error) {
      next(error);
    }
  }
);

const applyCodeSchema = z.object({
  referralCode: z.string().trim().min(4).max(20),
});

router.post(
  '/apply-code',
  requireAuth,
  requireVerifiedEntity,
  validateBody(applyCodeSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { referralCode } = req.body;

      const { data: referral } = await supabaseAdmin
        .from('referrals')
        .select('*')
        .eq('referral_code', referralCode.toUpperCase())
        .single();
      if (!referral) throw new AppError(404, 'CODE_NOT_FOUND', 'Invalid referral code');
      if (referral.referrer_user_id === req.user!.userId) {
        throw new AppError(422, 'SELF_REFERRAL', 'Cannot use your own referral code');
      }

      const { data: updated } = await supabaseAdmin
        .from('referrals')
        .update({ referred_org_id: req.user!.organisationId, referred_user_id: req.user!.userId })
        .eq('id', referral.id)
        .select('*')
        .single();

      sendSuccess(res, { referral: updated }, 'Referral code applied. Credit unlocks on first paid emergency order.', 200);
    } catch (error) {
      next(error);
    }
  }
);

const creditReferralSchema = z.object({
  referralId: z.string().uuid(),
  orderId: z.string().uuid(),
  creditAmount: z.number().min(0).default(100),
});

router.post(
  '/credit',
  requireAuth,
  validateBody(creditReferralSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { referralId, orderId, creditAmount } = req.body;

      const { data: referral } = await supabaseAdmin
        .from('referrals')
        .select('*')
        .eq('id', referralId)
        .single();
      if (!referral) throw new AppError(404, 'REFERRAL_NOT_FOUND', 'Referral not found');
      if (referral.status === 'completed') {
        throw new AppError(422, 'REFERRAL_COMPLETED', 'Referral already completed');
      }

      // Mark referral completed + award credit
      const { data: updated } = await supabaseAdmin
        .from('referrals')
        .update({
          status: 'completed',
          credit_earned: creditAmount,
          credit_paid: 0,
          first_paid_order_id: orderId,
          completed_at: new Date().toISOString(),
        })
        .eq('id', referralId)
        .select('*')
        .single();

      // Award priority credit to referrer's org
      if (referral.referrer_org_id) {
        await supabaseAdmin.from('priority_credits').upsert(
          {
            org_id: referral.referrer_org_id,
            credit_type: 'priority_credit',
            balance: creditAmount,
            total_earned: creditAmount,
            total_used: 0,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'org_id, credit_type' }
        );
      }

      // Commission: 2% of first 2 orders (emergency fee basis) — simplified flat credit
      await supabaseAdmin.from('commissions').insert({
        order_id: orderId,
        referrer_user_id: referral.referrer_user_id,
        commission_amount: creditAmount,
        commission_basis: 'emergency_fee',
        status: 'earned',
      });

      sendSuccess(res, { referral: updated }, `₹${creditAmount} priority credit awarded to referrer.`, 200);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/my',
  requireAuth,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: referrals } = await supabaseAdmin
        .from('referrals')
        .select('*')
        .eq('referrer_user_id', req.user!.userId)
        .order('created_at', { ascending: false })
        .limit(50);

      const { data: credits } = await supabaseAdmin
        .from('priority_credits')
        .select('*')
        .eq('org_id', req.user!.organisationId);

      const { data: commissions } = await supabaseAdmin
        .from('commissions')
        .select('*')
        .eq('referrer_user_id', req.user!.userId)
        .order('created_at', { ascending: false })
        .limit(50);

      sendSuccess(res, {
        referrals: referrals || [],
        credits: credits || [],
        commissions: commissions || [],
        totalCreditEarned: (referrals || []).reduce((s, r) => s + Number(r.credit_earned), 0),
        totalCommission: (commissions || []).reduce((s, c) => s + Number(c.commission_amount), 0),
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
