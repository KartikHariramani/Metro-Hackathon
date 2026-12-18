import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth } from '../../middleware/auth';
import { supabaseAdmin } from '../../config/supabase';
import { sendSuccess } from '../../utils/response';

const router = Router();

router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    let query = supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('user_id', req.user!.userId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (req.query.unreadOnly === 'true') {
      query = query.eq('is_read', false);
    }

    const { data: notifications } = await query;
    const { count } = await supabaseAdmin
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', req.user!.userId)
      .eq('is_read', false);

    sendSuccess(res, { notifications: notifications || [], unreadCount: count || 0 });
  } catch (error) {
    next(error);
  }
});

router.patch('/read-all', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('user_id', req.user!.userId)
      .eq('is_read', false);
    sendSuccess(res, { updated: true });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await supabaseAdmin
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .eq('user_id', req.user!.userId);
    sendSuccess(res, { updated: true });
  } catch (error) {
    next(error);
  }
});

export default router;
