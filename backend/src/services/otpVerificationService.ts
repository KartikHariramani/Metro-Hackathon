import { AppError } from '../utils/AppError';
import { hashToken, normalizeOtpInput } from '../utils/otp';

export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCKOUT_MINUTES = 15;
export const OTP_EXPIRY_HOURS = 24;

export type OtpStage = 'pickup' | 'delivery';

export interface DeliveryOtpRecord {
  id: string;
  order_id: string;
  status: string;
  assigned_driver_id: string | null;
  driver_payout_amount: number;
  pickup_otp_hash: string | null;
  delivery_otp_hash: string | null;
  pickup_otp_expires_at: string | null;
  delivery_otp_expires_at: string | null;
  pickup_otp_attempts: number;
  delivery_otp_attempts: number;
  pickup_otp_locked_until: string | null;
  delivery_otp_locked_until: string | null;
  pickup_verified_at: string | null;
  delivery_verified_at: string | null;
}

export function validateOtpFormat(rawOtp: unknown): string {
  const normalized = normalizeOtpInput(rawOtp);
  if (!/^\d{6}$/.test(normalized)) {
    throw new AppError(400, 'INVALID_OTP_FORMAT', 'OTP must be a 6-digit numeric code');
  }
  return normalized;
}

export function checkDeliveryOtpPreconditions(
  delivery: DeliveryOtpRecord | null,
  driverId: string,
  stage: OtpStage,
  now: Date = new Date()
): void {
  if (!delivery) {
    throw new AppError(404, 'DELIVERY_NOT_FOUND', 'Delivery not found');
  }

  if (!delivery.assigned_driver_id || delivery.assigned_driver_id !== driverId) {
    throw new AppError(403, 'DRIVER_NOT_ASSIGNED', 'Driver is not assigned to this delivery');
  }

  if (stage === 'pickup') {
    if (delivery.pickup_verified_at || ['picked_up', 'in_transit', 'delivered'].includes(delivery.status)) {
      throw new AppError(409, 'DELIVERY_ALREADY_VERIFIED', 'Pickup has already been verified');
    }
    if (!['assigned', 'en_route_to_pickup'].includes(delivery.status)) {
      throw new AppError(422, 'VERIFICATION_NOT_ALLOWED', 'Pickup verification is not allowed in current status');
    }
    if (delivery.pickup_otp_locked_until && new Date(delivery.pickup_otp_locked_until) > now) {
      throw new AppError(429, 'MAX_ATTEMPTS_EXCEEDED', 'Too many invalid pickup OTP attempts. Try again later.');
    }
    if (delivery.pickup_otp_expires_at && new Date(delivery.pickup_otp_expires_at) < now) {
      throw new AppError(410, 'OTP_EXPIRED', 'Pickup OTP has expired');
    }
    if (!delivery.pickup_otp_hash) {
      throw new AppError(422, 'VERIFICATION_NOT_ALLOWED', 'No active pickup OTP found for this delivery');
    }
  } else {
    if (delivery.delivery_verified_at || delivery.status === 'delivered') {
      throw new AppError(409, 'DELIVERY_ALREADY_VERIFIED', 'Delivery has already been verified');
    }
    if (!['picked_up', 'in_transit'].includes(delivery.status)) {
      throw new AppError(
        422,
        'VERIFICATION_NOT_ALLOWED',
        'Driver must confirm supplier pickup before verifying factory delivery'
      );
    }
    if (delivery.delivery_otp_locked_until && new Date(delivery.delivery_otp_locked_until) > now) {
      throw new AppError(429, 'MAX_ATTEMPTS_EXCEEDED', 'Too many invalid delivery OTP attempts. Try again later.');
    }
    if (delivery.delivery_otp_expires_at && new Date(delivery.delivery_otp_expires_at) < now) {
      throw new AppError(410, 'OTP_EXPIRED', 'Delivery OTP has expired');
    }
    if (!delivery.delivery_otp_hash) {
      throw new AppError(422, 'VERIFICATION_NOT_ALLOWED', 'No active delivery OTP found for this delivery');
    }
  }
}

export function verifyOtpHashMatch(
  delivery: DeliveryOtpRecord,
  stage: OtpStage,
  normalizedOtp: string,
  now: Date = new Date()
): { valid: boolean; nextAttempts: number; lockedUntil: string | null } {
  const expectedHash = stage === 'pickup' ? delivery.pickup_otp_hash : delivery.delivery_otp_hash;
  const currentAttempts = stage === 'pickup' ? delivery.pickup_otp_attempts : delivery.delivery_otp_attempts;

  if (expectedHash === hashToken(normalizedOtp)) {
    return { valid: true, nextAttempts: 0, lockedUntil: null };
  }

  const nextAttempts = (currentAttempts || 0) + 1;
  const lockedUntil =
    nextAttempts >= OTP_MAX_ATTEMPTS
      ? new Date(now.getTime() + OTP_LOCKOUT_MINUTES * 60 * 1000).toISOString()
      : null;

  return { valid: false, nextAttempts, lockedUntil };
}
