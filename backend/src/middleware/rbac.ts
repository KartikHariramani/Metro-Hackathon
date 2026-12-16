import { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { AppError } from '../utils/AppError';
import { UserRole } from './auth';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN_ROLE', 'Insufficient role permissions'));
      return;
    }
    next();
  };
}

export async function requireVerifiedEntity(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    if (req.user.role === 'admin') {
      next();
      return;
    }

    if (req.user.role === 'factory' || req.user.role === 'supplier') {
      if (!req.user.organisationId) {
        throw new AppError(403, 'ONBOARDING_INCOMPLETE', 'Please complete organisation onboarding first');
      }
      const { data: org } = await supabaseAdmin
        .from('organisations')
        .select('verification_status')
        .eq('id', req.user.organisationId)
        .single();
      if (!org || org.verification_status !== 'verified') {
        throw new AppError(403, 'ORGANISATION_NOT_VERIFIED', 'Organisation verification is required');
      }
    }

    if (req.user.role === 'driver') {
      const { data: driver } = await supabaseAdmin
        .from('drivers')
        .select('verification_status')
        .eq('user_id', req.user.userId)
        .eq('is_deleted', false)
        .single();
      if (!driver || driver.verification_status !== 'verified') {
        throw new AppError(403, 'DRIVER_NOT_VERIFIED', 'Driver verification is required');
      }
    }

    next();
  } catch (error) {
    next(error);
  }
}
