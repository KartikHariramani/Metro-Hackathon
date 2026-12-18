import { Router, Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { supabaseAdmin } from '../../config/supabase';
import { extractNameplateInfo } from '../../integrations/ocrAdapter';
import { haversineDistanceKm } from '../../utils/geo';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../utils/AppError';

const router = Router();
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, and WEBP images are supported'));
    }
  },
});

function computeFreshnessStatus(confirmedAt: string): 'fresh' | 'aging' | 'stale' {
  const ageHours = (Date.now() - new Date(confirmedAt).getTime()) / (1000 * 60 * 60);
  if (ageHours <= 24) return 'fresh';
  if (ageHours <= 168) return 'aging';
  return 'stale';
}

router.get(
  '/search',
  requireAuth,
  requireRole('factory', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = (req.query.q as string | undefined)?.trim();
      const category = req.query.category as string | undefined;
      const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
      const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
      const radiusKm = Math.min(250, Math.max(1, Number(req.query.radiusKm) || 50));

      let query = supabaseAdmin
        .from('supplier_listings')
        .select(
          '*, organisations!inner(id, name, city, industrial_zone, avg_rating, fulfilment_rate_pct, verification_status)'
        )
        .eq('is_active', true)
        .eq('is_deleted', false)
        .eq('moderation_status', 'approved')
        .gt('stock_quantity', 0)
        .eq('organisations.verification_status', 'verified');

      if (category) query = query.eq('category', category);
      if (q) {
        query = query.or(`title.ilike.%${q}%,part_number.ilike.%${q}%,brand.ilike.%${q}%`);
      }

      const { data: listings, error } = await query.limit(100);
      if (error) throw new AppError(400, 'SEARCH_FAILED', error.message);

      let enriched = (listings || []).map((item) => {
        const distanceKm =
          lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng)
            ? Number(haversineDistanceKm([lng, lat], [item.lng, item.lat]).toFixed(2))
            : null;
        return {
          ...item,
          distanceKm,
          freshnessStatus: computeFreshnessStatus(item.last_stock_confirmed_at),
        };
      });

      if (lat !== undefined && lng !== undefined && !Number.isNaN(lat) && !Number.isNaN(lng)) {
        enriched = enriched.filter((i) => i.distanceKm === null || i.distanceKm <= radiusKm);
        enriched.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
      }

      sendSuccess(res, enriched);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/smart-identify',
  requireAuth,
  requireRole('factory'),
  upload.single('image'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) throw new AppError(400, 'IMAGE_REQUIRED', 'Please upload a nameplate image');
      const ocrResult = await extractNameplateInfo(req.file.buffer, req.file.originalname);

      let matchingListings: unknown[] = [];
      if (ocrResult.suggestedPartNumber) {
        const { data } = await supabaseAdmin
          .from('supplier_listings')
          .select('*, organisations!inner(id, name, city, industrial_zone, avg_rating, fulfilment_rate_pct, verification_status)')
          .eq('is_active', true)
          .eq('is_deleted', false)
          .eq('moderation_status', 'approved')
          .eq('organisations.verification_status', 'verified')
          .gt('stock_quantity', 0)
          .ilike('part_number', `%${ocrResult.suggestedPartNumber}%`)
          .limit(5);
        matchingListings = (data || []).map((item: Record<string, any>) => ({
          ...item,
          freshnessStatus: computeFreshnessStatus(item.last_stock_confirmed_at),
        }));
      }

      sendSuccess(res, { ...ocrResult, matchingListings });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
