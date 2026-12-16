import request from 'supertest';
import app from '../app';
import {
  computeRouteBoundingBox,
  estimateRoadDistanceKm,
  haversineDistanceKm,
  isPointInsideExpandedBBox,
} from '../utils/geo';
import { generateNumericOtp, hashToken } from '../utils/otp';

describe('UdyogMitra Backend API, Security & Route-Matching Tests', () => {
  it('GET /api/v1/health returns 200 OK with supabase-postgresql metadata', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('supabase-postgresql');
  });

  it('Enforces authentication on protected factory, supplier, driver, and admin routes', async () => {
    const endpoints = [
      { method: 'get', path: '/api/v1/users/me' },
      { method: 'get', path: '/api/v1/parts/search' },
      { method: 'get', path: '/api/v1/supplier/listings' },
      { method: 'get', path: '/api/v1/deliveries/offers' },
      { method: 'get', path: '/api/v1/admin/analytics/overview' },
    ] as const;

    for (const ep of endpoints) {
      const res = await request(app)[ep.method](ep.path);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('Validates Route Matching geo-corridor & bounding-box filtering (Hingna MIDC -> MIHAN -> Butibori)', () => {
    const origin: [number, number] = [78.995, 21.105]; // Hingna MIDC
    const destination: [number, number] = [79.002, 20.93]; // Butibori MIDC
    const pickup: [number, number] = [79.0011, 21.1122]; // Supplier in Hingna
    const dropoff: [number, number] = [79.0432, 21.0598]; // Factory in MIHAN
    const farCity: [number, number] = [72.8777, 19.076]; // Mumbai (incompatible)

    const bbox = computeRouteBoundingBox(origin, destination);
    expect(isPointInsideExpandedBBox(bbox, pickup, 15)).toBe(true);
    expect(isPointInsideExpandedBBox(bbox, dropoff, 15)).toBe(true);
    expect(isPointInsideExpandedBBox(bbox, farCity, 15)).toBe(false);

    const straightKm = haversineDistanceKm(pickup, dropoff);
    const roadKm = estimateRoadDistanceKm(pickup, dropoff);
    expect(roadKm).toBeGreaterThan(straightKm);
  });

  it('Generates 6-digit OTPs and verifies SHA-256 hash matching', () => {
    const otp = generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
    expect(hashToken(otp)).toBe(hashToken(otp));
    expect(hashToken(otp)).not.toBe(hashToken('000000'));
  });
});
