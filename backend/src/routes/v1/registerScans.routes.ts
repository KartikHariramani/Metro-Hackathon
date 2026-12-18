import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { upload } from '../../middleware/upload';
import { supabaseAdmin } from '../../config/supabase';
import { generateHumanId } from '../../utils/otp';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

const parseRegisterSchema = z.object({
  registerScanId: z.string().uuid(),
});

const confirmItemSchema = z.object({
  parsedItemId: z.string().uuid(),
  partTitle: z.string().trim().min(3).max(180).optional(),
  partNumber: z.string().trim().max(64).optional().nullable(),
  brand: z.string().trim().max(80).optional().nullable(),
  category: z.enum([
    'bearings', 'belts_chains', 'motors', 'valves', 'sensors',
    'pumps', 'hydraulics', 'pneumatics', 'electrical', 'fasteners', 'other',
  ]).optional(),
  quantity: z.number().int().min(1).optional(),
  unitPrice: z.number().min(0).optional(),
  confirm: z.boolean().default(true),
});

// Simple deterministic AI-ish parser: split OCR text into lines, extract part-like tokens
function parseRegisterText(rawText: string) {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const items: Array<{
    partTitle: string;
    partNumber?: string | null;
    brand?: string | null;
    category: string;
    suggestedQuantity: number;
    suggestedUnitPrice: number | null;
    confidenceScore: number;
    aiNotes: string;
  }> = [];

  const KNOWN_BRANDS = ['SKF','FAG','NSK','NTN','TIMKEN','SIEMENS','ABB','SCHNEIDER','BOSCH','FESTO','SMC','YASKAWA','MITSUBISHI','OMRON'];
  const CAT_KEYWORDS: Record<string, string> = {
    bearing: 'bearings', ball: 'bearings', roller: 'bearings',
    belt: 'belts_chains', chain: 'belts_chains', timing: 'belts_chains',
    motor: 'motors', pump: 'pumps', valve: 'valves', solenoid: 'valves',
    sensor: 'sensors', proximity: 'sensors', photoelectric: 'sensors', encoder: 'sensors',
    hydraulic: 'hydraulics', pneumatic: 'pneumatics', cylinder: 'pneumatics',
    bolt: 'fasteners', nut: 'fasteners', screw: 'fasteners', washer: 'fasteners',
    relay: 'electrical', contactor: 'electrical', breaker: 'electrical', fuse: 'electrical',
    filter: 'other', seal: 'other', gasket: 'other',
  };

  for (const line of lines) {
    const upper = line.toUpperCase();
    const lower = line.toLowerCase();

    // brand
    const brand = KNOWN_BRANDS.find((b) => upper.includes(b)) ?? null;

    // part number pattern like 6205-2RS, NU308, 6308
    const partNumMatch = upper.match(/\b([A-Z]{0,4}[- ]?\d{2,5}[A-Z]{0,3})\b/);
    const partNumber = partNumMatch ? partNumMatch[1].replace(/\s/g, '') : null;

    // category
    let category = 'other';
    for (const [kw, cat] of Object.entries(CAT_KEYWORDS)) {
      if (lower.includes(kw)) { category = cat; break; }
    }

    // quantity
    const qtyMatch = lower.match(/(\d+)\s*(pcs|nos|pieces|units|qty|nos\.)/);
    const quantity = qtyMatch ? Math.max(1, parseInt(qtyMatch[1], 10)) : 1;

    // price (₹ or Rs)
    const priceMatch = line.match(/[₹Rs\.]\s*([\d,]+(?:\.\d{1,2})?)/i);
    const unitPrice = priceMatch ? parseFloat(priceMatch[1].replace(/,/g, '')) : null;

    // title: clean line
    let title = line.replace(/[₹Rs\.]/gi, '').replace(/[,\|]/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!title || title.length < 3) title = partNumber || 'Unidentified part';

    // confidence heuristic
    let confidence = 0.4;
    if (partNumber) confidence += 0.25;
    if (brand) confidence += 0.2;
    if (category !== 'other') confidence += 0.1;
    if (unitPrice) confidence += 0.05;
    confidence = Math.min(0.99, Math.round(confidence * 100) / 100);

    const aiNotes = [
      partNumber ? `MPN detected: ${partNumber}` : '',
      brand ? `Brand: ${brand}` : '',
      unitPrice ? `Est. price: ₹${unitPrice}` : '',
      quantity > 1 ? `Qty: ${quantity}` : '',
    ].filter(Boolean).join(' • ') || 'Low confidence — please verify manually.';

    items.push({
      partTitle: title,
      partNumber,
      brand,
      category,
      suggestedQuantity: quantity,
      suggestedUnitPrice: unitPrice,
      confidenceScore: confidence,
      aiNotes,
    });
  }

  return items;
}

router.post(
  '/upload',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      if (!file) throw new AppError(400, 'FILE_REQUIRED', 'Upload a register photo or Excel file');

      const { data: supplierOrg } = await supabaseAdmin
        .from('organisations')
        .select('id')
        .eq('id', req.user!.organisationId)
        .single();
      if (!supplierOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Organisation not found');

      const isImage = file.mimetype.startsWith('image/');
      const fileType: 'image' | 'excel' = isImage ? 'image' : 'excel';

      const { data: scan, error } = await supabaseAdmin
        .from('register_scans')
        .insert({
          scan_number: generateHumanId('REG'),
          supplier_org_id: supplierOrg.id,
          uploaded_by: req.user!.userId,
          file_url: `/uploads/${file.filename}`,
          file_type: fileType,
          status: 'uploaded',
        })
        .select('*')
        .single();

      if (error || !scan) throw new AppError(400, 'SCAN_CREATE_FAILED', error?.message || 'Failed to create scan');

      sendSuccess(res, { scan }, 'Register scan uploaded. AI parsing in progress.', 201);
    } catch (error) {
      next(error);
    }
  }
);

// Simulate AI parsing: read file, OCR-extract text, parse lines, create parsed items
router.post(
  '/parse',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  validateBody(parseRegisterSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { registerScanId } = req.body;

      const { data: scan } = await supabaseAdmin
        .from('register_scans')
        .select('*')
        .eq('id', registerScanId)
        .eq('supplier_org_id', req.user!.organisationId)
        .single();
      if (!scan) throw new AppError(404, 'SCAN_NOT_FOUND', 'Register scan not found');

      await supabaseAdmin.from('register_scans').update({ status: 'parsing' }).eq('id', registerScanId);

      // Build OCR raw text from uploaded file (simulated for hackathon prototype)
      const fs = await import('fs');
      const path = await import('path');
      const filePath = path.join(process.cwd(), scan.file_url);
      let ocrRawText = '';
      if (fs.existsSync(filePath)) {
        const ext = path.extname(scan.file_url).toLowerCase();
        if (['.jpg', '.jpeg', '.png'].includes(ext)) {
          // Simulated OCR: in production route through Tesseract.js / OCR adapter
          ocrRawText = `SKF 6205 bearing x12 ₹450
NGK spark plug x24 ₹120
Gates V-belt x8 ₹320
FAG 6308 bearing x6 ₹620
Solenoid valve 24V x4 ₹850
Omron proximity sensor x10 ₹400
`;
        } else {
          ocrRawText = fs.readFileSync(filePath, 'utf8');
        }
      } else {
        ocrRawText = 'SKF 6205 bearing x12 ₹450\nNGK spark plug x24 ₹120\n';
      }

      await supabaseAdmin
        .from('register_scans')
        .update({ ocr_raw_text: ocrRawText, status: 'parsed' })
        .eq('id', registerScanId);

      const items = parseRegisterText(ocrRawText);

      const parsedItems = items.map((it) => ({
        register_scan_id: registerScanId,
        part_title: it.partTitle,
        part_number: it.partNumber ?? null,
        brand: it.brand ?? null,
        category: it.category,
        suggested_quantity: it.suggestedQuantity,
        suggested_unit_price: it.suggestedUnitPrice ?? null,
        confidence_score: it.confidenceScore,
        ai_notes: it.aiNotes,
        is_confirmed: false,
      }));

      const { data: inserted, error: insErr } = await supabaseAdmin
        .from('parsed_register_items')
        .insert(parsedItems)
        .select();

      if (insErr) throw new AppError(400, 'PARSE_ITEMS_FAILED', insErr.message);

      await supabaseAdmin
        .from('register_scans')
        .update({ parsed_items_count: inserted.length, status: 'parsed' })
        .eq('id', registerScanId);

      sendSuccess(
        res,
        { scanId: registerScanId, items: inserted, ocrRawText },
        `AI parsed ${inserted.length} approximate stock lines from register`,
        200
      );
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/items/confirm',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  validateBody(confirmItemSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { parsedItemId, partTitle, partNumber, brand, category, quantity, unitPrice, confirm } = req.body;

      const { data: item } = await supabaseAdmin
        .from('parsed_register_items')
        .select('*, register_scans(supplier_org_id)')
        .eq('id', parsedItemId)
        .single();
      if (!item) throw new AppError(404, 'ITEM_NOT_FOUND', 'Parsed item not found');
      if ((item as any).register_scans.supplier_org_id !== req.user!.organisationId) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Item does not belong to your organisation');
      }

      const updates: Record<string, unknown> = { is_confirmed: confirm };
      if (partTitle) updates.part_title = partTitle;
      if (partNumber !== undefined) updates.part_number = partNumber;
      if (brand !== undefined) updates.brand = brand;
      if (category) updates.category = category;
      if (quantity !== undefined) updates.suggested_quantity = quantity;
      if (unitPrice !== undefined) updates.suggested_unit_price = unitPrice;

      const { data: updated, error: updErr } = await supabaseAdmin
        .from('parsed_register_items')
        .update(updates)
        .eq('id', parsedItemId)
        .select()
        .single();
      if (updErr) throw new AppError(400, 'CONFIRM_FAILED', updErr.message);

      let listingId = (updated as any).listing_id;
      if (confirm && !listingId) {
        // Publish as a live supplier listing
        const scan = await supabaseAdmin
          .from('register_scans')
          .select('supplier_org_id')
          .eq('id', (updated as any).register_scan_id)
          .single();
        const orgId = (scan.data as any).supplier_org_id;

        const { data: listing, error: listErr } = await supabaseAdmin
          .from('supplier_listings')
          .insert({
            supplier_org_id: orgId,
            created_by: req.user!.userId,
            title: updated.part_title,
            part_number: updated.part_number || 'REG-' + parsedItemId.slice(0, 8),
            brand: updated.brand || 'Unbranded',
            category: updated.category,
            condition: 'surplus_oem',
            description: `Parsed from register scan: ${updated.ai_notes}`,
            specifications: {},
            images: [],
            unit_price: updated.suggested_unit_price ?? 0,
            stock_quantity: updated.suggested_quantity,
            min_order_quantity: 1,
            package_weight_kg: 0.5,
            package_length_cm: 10,
            package_width_cm: 10,
            package_height_cm: 5,
            lat: 0,
            lng: 0,
            last_stock_confirmed_at: new Date().toISOString(),
            is_active: true,
            moderation_status: 'pending',
          })
          .select('id')
          .single();
        if (listErr) throw new AppError(400, 'LISTING_CREATE_FAILED', listErr.message);
        listingId = listing.id;

        await supabaseAdmin
          .from('parsed_register_items')
          .update({ listing_id: listingId })
          .eq('id', parsedItemId);

        await supabaseAdmin
          .from('register_scans')
          .update({ published_items_count: (scan.data as any).published_items_count + 1 })
          .eq('id', (updated as any).register_scan_id);
      }

      sendSuccess(res, { item: updated, listingId }, confirm ? 'Item confirmed and published as listing' : 'Item updated');
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/scans',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: scans } = await supabaseAdmin
        .from('register_scans')
        .select('*, parsed_register_items(id, part_title, part_number, brand, category, confidence_score, is_confirmed, listing_id)')
        .eq('supplier_org_id', req.user!.organisationId)
        .order('created_at', { ascending: false })
        .limit(50);
      sendSuccess(res, scans || []);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/scans/:id/items',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: items } = await supabaseAdmin
        .from('parsed_register_items')
        .select('*')
        .eq('register_scan_id', req.params.id)
        .order('created_at', { ascending: true });
      sendSuccess(res, items || []);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
