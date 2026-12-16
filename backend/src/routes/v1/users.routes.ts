import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', req.user!.userId)
      .single();

    const organisation = profile?.organisation_id
      ? (await supabaseAdmin.from('organisations').select('*').eq('id', profile.organisation_id).single()).data
      : null;

    const driver =
      profile?.role === 'driver'
        ? (await supabaseAdmin.from('drivers').select('*').eq('user_id', profile.id).eq('is_deleted', false).maybeSingle()).data
        : null;

    sendSuccess(res, { user: profile, organisation, driver });
  } catch (error) {
    next(error);
  }
});

router.patch(
  '/me',
  requireAuth,
  validateBody(z.object({ fullName: z.string().trim().min(2).max(100) })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .update({ full_name: req.body.fullName })
        .eq('id', req.user!.userId)
        .select('*')
        .single();
      sendSuccess(res, { user: profile }, 'Profile updated');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
