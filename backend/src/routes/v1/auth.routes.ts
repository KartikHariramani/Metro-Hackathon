import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { supabaseAdmin, supabasePublic } from '../../config/supabase';
import { validateBody } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import { loginSchema, registerSchema } from '../../validators/schemas';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import { env } from '../../config/env';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { fullName, email, phone, password, role } = req.body;
      const lowerEmail = email.toLowerCase();

      const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: lowerEmail,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, role },
      });

      if (authErr || !authData.user) {
        throw new AppError(400, 'REGISTRATION_FAILED', authErr?.message || 'Unable to register user');
      }

      const { data: profile, error: profErr } = await supabaseAdmin
        .from('profiles')
        .insert({
          id: authData.user.id,
          full_name: fullName,
          email: lowerEmail,
          phone,
          role,
          verification_status: 'pending',
        })
        .select('*')
        .single();

      if (profErr) {
        await supabaseAdmin.auth.admin.deleteUser(authData.user.id).catch(() => {});
        throw new AppError(409, 'PROFILE_CREATION_FAILED', profErr.message);
      }

      const { data: sessionData } = await supabasePublic.auth.signInWithPassword({
        email: lowerEmail,
        password,
      });

      sendSuccess(
        res,
        {
          user: profile,
          accessToken: sessionData.session?.access_token ?? null,
          refreshToken: sessionData.session?.refresh_token ?? null,
          requiresEmailConfirmation: !sessionData.session,
        },
        'Account registered successfully',
        201
      );
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;
      const { data, error } = await supabasePublic.auth.signInWithPassword({
        email: email.toLowerCase(),
        password,
      });

      if (error || !data.session || !data.user) {
        throw new AppError(401, 'INVALID_CREDENTIALS', error?.message || 'Invalid email or password');
      }

      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .single();

      sendSuccess(
        res,
        {
          user: profile,
          accessToken: data.session.access_token,
          refreshToken: data.session.refresh_token,
        },
        'Login successful'
      );
    } catch (error) {
      next(error);
    }
  }
);

router.post('/logout', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await supabaseAdmin.auth.admin.signOut(req.user!.accessToken);
    sendSuccess(res, { loggedOut: true }, 'Logged out');
  } catch (error) {
    next(error);
  }
});

router.post(
  '/forgot-password',
  authLimiter,
  validateBody(z.object({ email: z.string().email() })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await supabasePublic.auth.resetPasswordForEmail(req.body.email.toLowerCase());
      sendSuccess(res, { sent: true }, 'Password recovery email dispatched if account exists');
    } catch (error) {
      next(error);
    }
  }
);

export default router;
