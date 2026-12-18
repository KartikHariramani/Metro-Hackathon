import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/auth';
import { requireRole, requireVerifiedEntity } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { supabaseAdmin } from '../../config/supabase';
import { createDeliveryAndMatchForOrder } from '../../services/routeMatchingService';
import { emitToOrder, emitToOrg } from '../../sockets/socketServer';
import { generateHumanId } from '../../utils/otp';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';

const router = Router();

const createOrderSchema = z.object({
  quotationId: z.string().uuid().optional(),
  supplierListingId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).optional(),
  requiredBy: z.string().optional(),
  urgency: z.enum(['normal', 'urgent', 'production_stopping']).default('normal'),
  idempotencyKey: z.string().min(8).max(100),
});

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  pending_payment: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready_for_pickup', 'cancelled'],
  ready_for_pickup: ['in_transit', 'cancelled'],
  in_transit: ['delivered', 'disputed'],
  delivered: ['completed', 'disputed'],
  completed: [],
  cancelled: [],
  disputed: ['completed', 'cancelled'],
};

router.post(
  '/',
  requireAuth,
  requireRole('factory'),
  requireVerifiedEntity,
  validateBody(createOrderSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: existingIdem } = await supabaseAdmin
        .from('orders')
        .select('id')
        .eq('idempotency_key', req.body.idempotencyKey)
        .maybeSingle();
      if (existingIdem) {
        throw new AppError(409, 'DUPLICATE_IDEMPOTENCY_KEY', 'Order with this idempotencyKey already exists');
      }

      const { data: factoryOrg } = await supabaseAdmin
        .from('organisations')
        .select('*')
        .eq('id', req.user!.organisationId)
        .single();
      if (!factoryOrg) throw new AppError(404, 'ORGANISATION_NOT_FOUND', 'Factory organisation not found');

      let supplierOrgId: string;
      let partRequestId: string | null = null;
      let quotationId: string | null = null;
      let supplierListingId: string | null = null;
      let itemSnapshot: Record<string, unknown>;
      let requiredBy: string;
      let urgency = req.body.urgency;

      if (req.body.quotationId) {
        const { data: quotation } = await supabaseAdmin
          .from('quotations')
          .select('*')
          .eq('id', req.body.quotationId)
          .single();
        if (!quotation || quotation.status !== 'submitted') {
          throw new AppError(422, 'QUOTATION_NOT_AVAILABLE', 'Quotation is not available');
        }

        const { data: partRequest } = await supabaseAdmin
          .from('part_requests')
          .select('*')
          .eq('id', quotation.part_request_id)
          .single();
        if (!partRequest || partRequest.factory_org_id !== factoryOrg.id) {
          throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Part request does not belong to your factory');
        }

        if (quotation.supplier_listing_id) {
          const { data: decremented } = await supabaseAdmin.rpc('atomic_decrement_stock', {
            p_listing_id: quotation.supplier_listing_id,
            p_qty: partRequest.quantity,
          });
          if (!decremented) {
            throw new AppError(409, 'INSUFFICIENT_STOCK', 'Supplier stock is insufficient');
          }
          supplierListingId = quotation.supplier_listing_id;
        }

        await supabaseAdmin.from('quotations').update({ status: 'accepted' }).eq('id', quotation.id);
        await supabaseAdmin
          .from('quotations')
          .update({ status: 'rejected' })
          .eq('part_request_id', partRequest.id)
          .neq('id', quotation.id)
          .eq('status', 'submitted');
        await supabaseAdmin
          .from('part_requests')
          .update({ status: 'ordered', selected_quotation_id: quotation.id })
          .eq('id', partRequest.id);

        supplierOrgId = quotation.supplier_org_id;
        partRequestId = partRequest.id;
        quotationId = quotation.id;
        requiredBy = partRequest.required_by;
        urgency = partRequest.urgency;
        itemSnapshot = {
          title: quotation.offered_part_title,
          partNumber: quotation.offered_part_number,
          brand: quotation.offered_brand,
          quantity: partRequest.quantity,
          unitPrice: quotation.unit_price,
          packageWeightKg: quotation.estimated_package_weight_kg,
          packageDimensionsCm: quotation.estimated_dimensions_cm,
        };
      } else if (req.body.supplierListingId && req.body.quantity) {
        const { data: listing } = await supabaseAdmin
          .from('supplier_listings')
          .select('*')
          .eq('id', req.body.supplierListingId)
          .single();
        if (!listing) throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found');

        const { data: decremented } = await supabaseAdmin.rpc('atomic_decrement_stock', {
          p_listing_id: listing.id,
          p_qty: req.body.quantity,
        });
        if (!decremented) {
          throw new AppError(409, 'INSUFFICIENT_STOCK', 'Requested stock quantity is unavailable');
        }

        supplierOrgId = listing.supplier_org_id;
        supplierListingId = listing.id;
        requiredBy = req.body.requiredBy || new Date(Date.now() + 8 * 3600000).toISOString();
        itemSnapshot = {
          title: listing.title,
          partNumber: listing.part_number,
          brand: listing.brand,
          quantity: req.body.quantity,
          unitPrice: listing.unit_price,
          packageWeightKg: Number((listing.package_weight_kg * req.body.quantity).toFixed(2)),
          packageDimensionsCm: {
            length: listing.package_length_cm,
            width: listing.package_width_cm,
            height: listing.package_height_cm,
          },
        };
      } else {
        throw new AppError(400, 'ORDER_SOURCE_REQUIRED', 'Provide quotationId or supplierListingId + quantity');
      }

      const { data: supplierOrg } = await supabaseAdmin
        .from('organisations')
        .select('*')
        .eq('id', supplierOrgId)
        .single();
      if (!supplierOrg) throw new AppError(404, 'SUPPLIER_NOT_FOUND', 'Supplier organisation not found');

      const partsSubtotal = Number(
        (Number(itemSnapshot.unitPrice) * Number(itemSnapshot.quantity)).toFixed(2)
      );
      const deliveryFee = 150;
      const platformFee = 50;
      const taxAmount = Number(((partsSubtotal + deliveryFee + platformFee) * 0.18).toFixed(2));
      const totalAmount = Number((partsSubtotal + deliveryFee + platformFee + taxAmount).toFixed(2));

      const { data: order, error: ordErr } = await supabaseAdmin
        .from('orders')
        .insert({
          order_number: generateHumanId('ORD'),
          idempotency_key: req.body.idempotencyKey,
          factory_org_id: factoryOrg.id,
          supplier_org_id: supplierOrg.id,
          part_request_id: partRequestId,
          quotation_id: quotationId,
          supplier_listing_id: supplierListingId,
          created_by: req.user!.userId,
          item_snapshot: itemSnapshot,
          pricing: { partsSubtotal, deliveryFee, platformFee, taxAmount, totalAmount, currency: 'INR' },
          pickup_address: {
            line1: supplierOrg.address_line1,
            city: supplierOrg.city,
            industrialZone: supplierOrg.industrial_zone,
            lat: supplierOrg.lat,
            lng: supplierOrg.lng,
          },
          delivery_address: {
            line1: factoryOrg.address_line1,
            city: factoryOrg.city,
            industrialZone: factoryOrg.industrial_zone,
            lat: factoryOrg.lat,
            lng: factoryOrg.lng,
          },
          urgency,
          required_by: requiredBy,
          status: 'confirmed',
          status_history: [
            { status: 'confirmed', changedBy: req.user!.userId, reason: 'Order confirmed', changedAt: new Date().toISOString() },
          ],
        })
        .select('*')
        .single();

      if (ordErr || !order) throw new AppError(400, 'ORDER_CREATE_FAILED', ordErr?.message || 'Order failed');

      await supabaseAdmin.from('payments').insert({
        order_id: order.id,
        payer_org_id: factoryOrg.id,
        amount: totalAmount,
        currency: 'INR',
        payment_method: 'invoice_net30',
        status: 'authorized',
      });

      emitToOrg(supplierOrg.id, 'order:created', { orderId: order.id, orderNumber: order.order_number });
      sendSuccess(res, { order }, 'Order created successfully', 201);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/',
  requireAuth,
  requireRole('factory', 'supplier', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let query = supabaseAdmin.from('orders').select('*').order('created_at', { ascending: false });
      if (req.user!.role === 'factory') query = query.eq('factory_org_id', req.user!.organisationId);
      if (req.user!.role === 'supplier') query = query.eq('supplier_org_id', req.user!.organisationId);
      const { data, error } = await query.limit(50);
      if (error) throw new AppError(400, 'FETCH_FAILED', error.message);
      const ordersList = data || [];

      if (ordersList.length === 0) {
        sendSuccess(res, []);
        return;
      }

      const orderIds = ordersList.map((o) => o.id);
      const { data: deliveriesList } = await supabaseAdmin
        .from('deliveries')
        .select('id, order_id, status, pickup_zone_label, dropoff_zone_label, pickup_otp_plain, delivery_otp_plain, assigned_driver_id')
        .in('order_id', orderIds);

      const deliveryByOrder = new Map<string, Record<string, any>>(
        (deliveriesList || []).map((d: Record<string, any>) => [String(d.order_id), d])
      );
      const role = req.user!.role;

      const enriched = ordersList.map((order: Record<string, any>) => {
        const del = deliveryByOrder.get(order.id);
        return {
          ...order,
          delivery: del
            ? {
                id: del.id,
                status: del.status,
                pickup_zone_label: del.pickup_zone_label,
                dropoff_zone_label: del.dropoff_zone_label,
                assigned_driver_id: del.assigned_driver_id,
                pickup_otp_plain: role === 'supplier' || role === 'admin' ? del.pickup_otp_plain : undefined,
                delivery_otp_plain: role === 'factory' || role === 'admin' ? del.delivery_otp_plain : undefined,
              }
            : null,
        };
      });

      sendSuccess(res, enriched);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/:id',
  requireAuth,
  requireRole('factory', 'supplier', 'admin'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: order } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('id', req.params.id)
        .single();
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

      const isFactory = order.factory_org_id === req.user!.organisationId;
      const isSupplier = order.supplier_org_id === req.user!.organisationId;
      if (req.user!.role !== 'admin' && !isFactory && !isSupplier) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Access denied');
      }

      const { data: delivery } = await supabaseAdmin
        .from('deliveries')
        .select('id, status, pickup_zone_label, dropoff_zone_label, assigned_driver_id, pickup_otp_plain, delivery_otp_plain, picked_up_at, delivered_at')
        .eq('order_id', order.id)
        .maybeSingle();

      const sanitizedDelivery = delivery
        ? {
            ...delivery,
            pickup_otp_plain: isSupplier || req.user!.role === 'admin' ? delivery.pickup_otp_plain : undefined,
            delivery_otp_plain: isFactory || req.user!.role === 'admin' ? delivery.delivery_otp_plain : undefined,
          }
        : null;

      sendSuccess(res, { order, delivery: sanitizedDelivery });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('factory', 'supplier', 'admin'),
  validateBody(
    z.object({
      status: z.enum(['preparing', 'ready_for_pickup', 'completed', 'cancelled']),
      reason: z.string().max(500).default(''),
      reportedDowntimeSavedMinutes: z.number().min(0).optional(),
    })
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { data: order } = await supabaseAdmin
        .from('orders')
        .select('*')
        .eq('id', req.params.id)
        .single();
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found');

      const role = req.user!.role;
      const isFactory = order.factory_org_id === req.user!.organisationId;
      const isSupplier = order.supplier_org_id === req.user!.organisationId;
      if (role !== 'admin' && !isFactory && !isSupplier) {
        throw new AppError(403, 'FORBIDDEN_ORG_ACCESS', 'Access denied to this order');
      }

      const nextStatus = req.body.status;
      if (role === 'supplier' && !['preparing', 'ready_for_pickup'].includes(nextStatus)) {
        throw new AppError(403, 'FORBIDDEN_STATUS_CHANGE', 'Suppliers can only transition orders to preparing or ready_for_pickup');
      }
      if (role === 'factory' && !['completed', 'cancelled'].includes(nextStatus)) {
        throw new AppError(403, 'FORBIDDEN_STATUS_CHANGE', 'Factories can only mark orders completed or cancelled');
      }

      if (!ALLOWED_TRANSITIONS[order.status]?.includes(nextStatus)) {
        throw new AppError(422, 'INVALID_STATE_TRANSITION', `Cannot transition from ${order.status} to ${nextStatus}`);
      }

      const history = Array.isArray(order.status_history) ? order.status_history : [];
      history.push({
        status: nextStatus,
        changedBy: req.user!.userId,
        reason: req.body.reason || `Transitioned to ${nextStatus}`,
        changedAt: new Date().toISOString(),
      });

      const updatePayload: Record<string, unknown> = { status: nextStatus, status_history: history };
      if (req.body.reportedDowntimeSavedMinutes !== undefined) {
        updatePayload.reported_downtime_saved_minutes = req.body.reportedDowntimeSavedMinutes;
      }

      const { data: updated } = await supabaseAdmin
        .from('orders')
        .update(updatePayload)
        .eq('id', order.id)
        .select('*')
        .single();

      if (nextStatus === 'ready_for_pickup') {
        await createDeliveryAndMatchForOrder(order.id);
      }

      emitToOrder(order.id, 'order:status_updated', { orderId: order.id, status: nextStatus });
      sendSuccess(res, { order: updated }, `Order updated to ${nextStatus}`);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
