import { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AppError } from '../utils/AppError';

export type UserRole = 'factory' | 'supplier' | 'driver' | 'admin';
export type VerificationStatus = 'unverified' | 'pending' | 'verified' | 'rejected' | 'suspended';

export interface AuthUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  organisationId: string | null;
  verificationStatus: VerificationStatus;
  accessToken: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

export async function requireAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Missing or malformed authorization header');
    }

    const token = authHeader.slice(7).trim();
    const { data: authData, error: authErr } = await supabaseAdmin.auth.getUser(token);
    if (authErr || !authData?.user) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired Supabase access token');
    }

    const { data: profile, error: profileErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, role, organisation_id, verification_status, is_deleted')
      .eq('id', authData.user.id)
      .single();

    if (profileErr || !profile || profile.is_deleted) {
      throw new AppError(401, 'PROFILE_NOT_FOUND', 'User profile not found or deactivated');
    }

    if (profile.verification_status === 'suspended') {
      throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Account has been suspended by administrator');
    }

    req.user = {
      userId: profile.id,
      email: profile.email,
      role: profile.role as UserRole,
      organisationId: profile.organisation_id,
      verificationStatus: profile.verification_status as VerificationStatus,
      accessToken: token,
    };
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication failed'));
  }
}
