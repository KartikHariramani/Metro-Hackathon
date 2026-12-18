import request from 'supertest';
import app from '../app';
import {
  computeRouteBoundingBox,
  estimateRoadDistanceKm,
  haversineDistanceKm,
  isPointInsideExpandedBBox,
} from '../utils/geo';
import { generateNumericOtp, hashToken } from '../utils/otp';
import { extractPartSpecs } from '../integrations/aiPartExtractor';

describe('UdyogMitra Backend API, Security & Route-Matching Tests', () => {
  it('GET /health and GET /api/v1/health return 200 OK with safe metadata', async () => {
    for (const path of ['/health', '/api/v1/health']) {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('healthy');
      expect(res.body.data.database).toBe('supabase-postgresql');
    }
  });

  it('Enforces authentication (401) on all protected core and extended endpoints', async () => {
    const endpoints = [
      { method: 'get', path: '/api/v1/users/me' },
      { method: 'get', path: '/api/v1/parts/search' },
      { method: 'get', path: '/api/v1/supplier/listings' },
      { method: 'get', path: '/api/v1/deliveries/offers' },
      { method: 'get', path: '/api/v1/admin/analytics/overview' },
      { method: 'get', path: '/api/v1/sos/broadcasts' },
      { method: 'get', path: '/api/v1/borrow/my' },
      { method: 'get', path: '/api/v1/corridor/commuter/my-legs' },
      { method: 'get', path: '/api/v1/referrals/my' },
      { method: 'get', path: '/api/v1/register-scans/scans' },
      { method: 'post', path: '/api/v1/disputes' },
      { method: 'post', path: '/api/v1/reviews' },
      { method: 'get', path: '/uploads/test.jpg' },
    ] as const;

    for (const ep of endpoints) {
      const res = await request(app)[ep.method](ep.path);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('Validates Route Matching geo-corridor & bounding-box filtering (Hingna MIDC -> MIHAN -> Butibori)', () => {
    const origin: [number, number] = [78.995, 21.105];
    const destination: [number, number] = [79.002, 20.93];
    const pickup: [number, number] = [79.0011, 21.1122];
    const dropoff: [number, number] = [79.0432, 21.0598];
    const farCity: [number, number] = [72.8777, 19.076];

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

  it('Extracts part specifications, brand, category, and urgency from text', () => {
    const extracted = extractPartSpecs('SKF 6205-2RS ball bearing line stopped urgent');
    expect(extracted.suggestedBrand).toBe('SKF');
    expect(extracted.suggestedCategory).toBe('bearings');
    expect(extracted.suggestedUrgency).toBe('production_stopping');
  });
});
