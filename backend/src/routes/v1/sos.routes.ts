import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import {
  createSosBroadcastSchema,
  respondToSosSchema,
  blastSosSchema,
} from '../../validators/schemas';
import { supabaseAdmin } from '../../config/supabase';
import { emitToOrg } from '../../sockets/socketServer';
import { generateHumanId } from '../../utils/otp';
import { haversineDistanceKm } from '../../utils/geo';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import {
  sendNotification,
  buildSosBroadcastMessage,
} from '../../integrations/notificationAdapter';
import { extractPartSpecs } from '../../integrations/aiPartExtractor';

const router = Router();

router.post(
  '/extract',
  requireAuth,
  requireRole('factory', 'supplier'),
  validateBody(
    z.object({ text: z.string().trim().min(3).max(2000) })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { text } = req.body as { text: string };
      const spec = extractPartSpecs(text);
      sendSuccess(res, { spec }, 'Part specs extracted', 200);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/broadcast',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(createSosBroadcastSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        partTitle,
        partNumber,
        brandPreference,
        category,
        quantity,
        urgency,
        estimatedDowntimeCostPerHour,
        aiExtractedSpecs,
        ocrExtractedText,
        images,
        voiceNoteUrl,
        searchRadiusKm,
      } = req.body;

      const { data: factoryOrg } = await supabaseAdmin
        .from('organisations')
        .select('*')
        .eq('id', req.user!.organisationId)
        .single();
      if (!factoryOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Factory organisation not found');

      const expiresAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();

      const { data: sosBroadcast, error } = await supabaseAdmin
        .from('sos_broadcasts')
        .insert({
          sos_number: generateHumanId('SOS'),
          factory_org_id: factoryOrg.id,
          created_by: req.user!.userId,
          part_title: partTitle,
          part_number: partNumber?.toUpperCase() ?? null,
          brand_preference: brandPreference ?? null,
          category,
          quantity,
          urgency,
          estimated_downtime_cost_per_hour: estimatedDowntimeCostPerHour,
          ai_extracted_specs: aiExtractedSpecs,
          ocr_extracted_text: ocrExtractedText,
          images,
          voice_note_url: voiceNoteUrl ?? null,
          delivery_lat: factoryOrg.lat,
          delivery_lng: factoryOrg.lng,
          search_radius_km: searchRadiusKm,
          expires_at: expiresAt,
        })
        .select('*')
        .single();

      if (error || !sosBroadcast) {
        throw new AppError(400, 'BROADCAST_FAILED', error?.message || 'Failed to create SOS broadcast');
      }

      await supabaseAdmin.from('notifications').insert({
        user_id: req.user!.userId,
        type: 'sos_broadcast_created',
        title: 'SOS Broadcast Created',
        message: `Line-stop SOS broadcast ${sosBroadcast.sos_number} for ${partTitle} is now open.`,
        reference_type: 'sos_broadcast',
        reference_id: sosBroadcast.id,
      });

      emitToOrg(factoryOrg.id, 'sos_broadcast:created', {
        sosBroadcastId: sosBroadcast.id,
        sosNumber: sosBroadcast.sos_number,
        partTitle,
        urgency,
      });

      sendSuccess(
        res,
        { sosBroadcast },
        'SOS broadcast created. Blast it to nearby factories, dealers & repair shops.',
        201
      );
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/broadcasts',
  requireAuth,
  requireRole('factory', 'supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let query = supabaseAdmin
        .from('sos_broadcasts')
        .select('*, organisations(name, type, city, industrial_zone, contact_phone)')
        .order('created_at', { ascending: false });

      if (req.user!.role === 'factory') {
        query = query.eq('factory_org_id', req.user!.organisationId);
      } else {
        query = query.eq('status', 'open');
      }

      const { data, error } = await query.limit(50);
      if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
      sendSuccess(res, data || []);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/broadcasts/:id',
  requireAuth,
  requireRole('factory', 'supplier'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: sosBroadcast } = await supabaseAdmin
        .from('sos_broadcasts')
        .select('*, organisations(name, type, city, industrial_zone, contact_phone)')
        .eq('id', req.params.id)
        .single();
      if (!sosBroadcast) throw new AppError(404, 'SOS_NOT_FOUND', 'SOS broadcast not found');

      const isFactory = sosBroadcast.factory_org_id === req.user!.organisationId;
      if (req.user!.role === 'factory' && !isFactory) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Access denied');
      }

      const { data: responses } = await supabaseAdmin
        .from('sos_responses')
        .select('*, profiles(full_name, role, phone), organisations(name, type)')
        .eq('sos_broadcast_id', req.params.id)
        .order('created_at', { ascending: false });

      sendSuccess(res, { sosBroadcast, responses: responses || [] });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/broadcasts/:id/respond',
  requireAuth,
  requireRole('supplier'),
  requireVerifiedEntity,
  validateBody(respondToSosSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { responseType, estimatedPrice, availableQuantity, canLendBorrow, message } = req.body;

      const { data: sosBroadcast } = await supabaseAdmin
        .from('sos_broadcasts')
        .select('id, sos_number, status, factory_org_id, part_title, urgency, estimated_downtime_cost_per_hour, responded_count')
        .eq('id', req.params.id)
        .single();
      if (!sosBroadcast) throw new AppError(404, 'SOS_NOT_FOUND', 'SOS broadcast not found');
      if (sosBroadcast.status !== 'open') {
        throw new AppError(422, 'SOS_CLOSED', 'This SOS broadcast is no longer open');
      }

      const { data: respondingOrg } = await supabaseAdmin
        .from('organisations')
        .select('id, name, type')
        .eq('id', req.user!.organisationId)
        .single();
      if (!respondingOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Organisation not found');

      const { data: response, error } = await supabaseAdmin
        .from('sos_responses')
        .insert({
          sos_broadcast_id: req.params.id,
          responding_org_id: respondingOrg.id,
          responding_user_id: req.user!.userId,
          response_type: responseType,
          estimated_price: estimatedPrice ?? null,
          available_quantity: availableQuantity ?? null,
          can_lend_borrow: canLendBorrow,
          message,
        })
        .select('*')
        .single();

      if (error || !response) {
        throw new AppError(400, 'RESPONSE_FAILED', error?.message || 'Failed to record response');
      }

      const newRespondedCount = Number((sosBroadcast as any).responded_count) + 1;
      await supabaseAdmin
        .from('sos_broadcasts')
        .update({ responded_count: newRespondedCount, status: 'responded' })
        .eq('id', req.params.id);

      emitToOrg(sosBroadcast.factory_org_id, 'sos_broadcast:responded', {
        sosBroadcastId: req.params.id,
        respondingOrg: { id: respondingOrg.id, name: respondingOrg.name, type: respondingOrg.type },
        responseType,
        message,
      });

      await supabaseAdmin.from('notifications').insert({
        user_id: req.user!.userId,
        type: 'sos_response_recorded',
        title: 'SOS Response Recorded',
        message: `You responded ${responseType === 'yes_have_it' ? 'YES' : 'NO'} to SOS ${sosBroadcast.sos_number}.`,
        reference_type: 'sos_broadcast',
        reference_id: sosBroadcast.id,
      });

      sendSuccess(res, { response }, 'SOS response recorded', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/broadcasts/:id/blast',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(blastSosSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { searchRadiusKm, includeDealers, includeRepairShops } = req.body;

      const { data: sosBroadcast } = await supabaseAdmin
        .from('sos_broadcasts')
        .select('*')
        .eq('id', req.params.id)
        .eq('factory_org_id', req.user!.organisationId)
        .single();
      if (!sosBroadcast) throw new AppError(404, 'SOS_NOT_FOUND', 'SOS broadcast not found or not yours');
      if (sosBroadcast.status !== 'open') {
        throw new AppError(422, 'SOS_CLOSED', 'Cannot blast a closed SOS broadcast');
      }

      const { data: factoryOrg } = await supabaseAdmin
        .from('organisations')
        .select('*')
        .eq('id', req.user!.organisationId)
        .single();
      if (!factoryOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Factory organisation not found');

      const { data: organisations } = await supabaseAdmin
        .from('organisations')
        .select('id, name, type, city, industrial_zone, contact_phone, lat, lng')
        .eq('verification_status', 'verified')
        .eq('is_deleted', false)
        .neq('id', factoryOrg.id)
        .in('type', ['supplier']);

      const nearby = (organisations || []).filter((o) =>
        haversineDistanceKm([factoryOrg.lng, factoryOrg.lat], [o.lng ?? 0, o.lat ?? 0]) <= searchRadiusKm
      );

      const message = buildSosBroadcastMessage({
        sosNumber: sosBroadcast.sos_number,
        partTitle: sosBroadcast.part_title,
        partNumber: sosBroadcast.part_number ?? undefined,
        brand: sosBroadcast.brand_preference ?? undefined,
        category: sosBroadcast.category,
        quantity: sosBroadcast.quantity,
        urgency: sosBroadcast.urgency,
        factoryName: factoryOrg.name,
        city: factoryOrg.city,
        industrialZone: factoryOrg.industrial_zone ?? undefined,
        estimatedLossPerHour: sosBroadcast.estimated_downtime_cost_per_hour,
      });

      const results = await Promise.all(
        nearby.map((org) => {
          const channel: 'whatsapp' | 'sms' = 'whatsapp';
          return sendNotification({
            sosBroadcastId: sosBroadcast.id,
            recipientType: 'dealer',
            recipientPhone: org.contact_phone,
            channel,
            message,
          });
        })
      );

      const sentCount = results.filter((r) => r.status === 'sent').length;

      sendSuccess(
        res,
        {
          sosBroadcastId: sosBroadcast.id,
          sosNumber: sosBroadcast.sos_number,
          recipientsNotified: nearby.length,
          messagesSent: sentCount,
          messagePreview: message,
        },
        `SOS blasted to ${sentCount} nearby dealer/repair-shop contacts via WhatsApp/SMS`,
        200
      );
    } catch (error) {
      next(error);
    }
  }
);

export default router;
