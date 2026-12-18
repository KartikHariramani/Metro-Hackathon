import {
  checkDeliveryOtpPreconditions,
  DeliveryOtpRecord,
  OTP_MAX_ATTEMPTS,
  validateOtpFormat,
  verifyOtpHashMatch,
} from '../services/otpVerificationService';
import { hashToken } from '../utils/otp';
import { AppError } from '../utils/AppError';

function makeDelivery(overrides: Partial<DeliveryOtpRecord> = {}): DeliveryOtpRecord {
  const future = new Date(Date.now() + 3600 * 1000).toISOString();
  return {
    id: 'del-001',
    order_id: 'ord-001',
    status: 'assigned',
    assigned_driver_id: 'drv-1',
    driver_payout_amount: 150,
    pickup_otp_hash: hashToken('012345'),
    delivery_otp_hash: hashToken('098765'),
    pickup_otp_expires_at: future,
    delivery_otp_expires_at: future,
    pickup_otp_attempts: 0,
    delivery_otp_attempts: 0,
    pickup_otp_locked_until: null,
    delivery_otp_locked_until: null,
    pickup_verified_at: null,
    delivery_verified_at: null,
    ...overrides,
  };
}

describe('OTP Verification Lifecycle & Security Tests', () => {
  it('Normalizes whitespace and preserves leading zeros in 6-digit OTPs', () => {
    expect(validateOtpFormat(' 012 345 ')).toBe('012345');
    expect(validateOtpFormat('000007')).toBe('000007');
    expect(() => validateOtpFormat('12345')).toThrow(AppError);
    expect(() => validateOtpFormat('abcdef')).toThrow(AppError);
  });

  it('Accepts valid pickup OTP (with leading zero) and valid delivery OTP in sequence', () => {
    const pickupDel = makeDelivery({ status: 'assigned' });
    expect(() => checkDeliveryOtpPreconditions(pickupDel, 'drv-1', 'pickup')).not.toThrow();
    const pickupRes = verifyOtpHashMatch(pickupDel, 'pickup', validateOtpFormat(' 012345 '));
    expect(pickupRes.valid).toBe(true);

    const transitDel = makeDelivery({
      status: 'in_transit',
      pickup_verified_at: new Date().toISOString(),
    });
    expect(() => checkDeliveryOtpPreconditions(transitDel, 'drv-1', 'delivery')).not.toThrow();
    const dropRes = verifyOtpHashMatch(transitDel, 'delivery', validateOtpFormat('098 765'));
    expect(dropRes.valid).toBe(true);
  });

  it('Rejects delivery OTP before pickup OTP has been verified (422)', () => {
    const del = makeDelivery({ status: 'assigned' });
    expect(() => checkDeliveryOtpPreconditions(del, 'drv-1', 'delivery')).toThrow('Driver must confirm supplier pickup');
  });

  it('Rejects wrong driver, unassigned driver, and missing delivery', () => {
    const del = makeDelivery();
    expect(() => checkDeliveryOtpPreconditions(null, 'drv-1', 'pickup')).toThrow('Delivery not found');
    expect(() => checkDeliveryOtpPreconditions(del, 'drv-other', 'pickup')).toThrow('Driver is not assigned');
    expect(() =>
      checkDeliveryOtpPreconditions(makeDelivery({ assigned_driver_id: null }), 'drv-1', 'pickup')
    ).toThrow('Driver is not assigned');
  });

  it('Rejects expired OTPs (410) and already-verified replay attempts (409)', () => {
    const expired = makeDelivery({
      pickup_otp_expires_at: new Date(Date.now() - 60000).toISOString(),
    });
    expect(() => checkDeliveryOtpPreconditions(expired, 'drv-1', 'pickup')).toThrow('Pickup OTP has expired');

    const replayed = makeDelivery({
      status: 'delivered',
      delivery_verified_at: new Date().toISOString(),
    });
    expect(() => checkDeliveryOtpPreconditions(replayed, 'drv-1', 'delivery')).toThrow('already been verified');
  });

  it('Locks out after OTP_MAX_ATTEMPTS failed attempts and rejects during lockout', () => {
    const del = makeDelivery({ delivery_otp_attempts: OTP_MAX_ATTEMPTS - 1, status: 'in_transit' });
    const failed = verifyOtpHashMatch(del, 'delivery', '999999');
    expect(failed.valid).toBe(false);
    expect(failed.nextAttempts).toBe(OTP_MAX_ATTEMPTS);
    expect(failed.lockedUntil).not.toBeNull();

    const lockedDel = makeDelivery({
      status: 'in_transit',
      delivery_otp_locked_until: failed.lockedUntil,
    });
    expect(() => checkDeliveryOtpPreconditions(lockedDel, 'drv-1', 'delivery')).toThrow(
      'Too many invalid delivery OTP attempts'
    );
  });
});
