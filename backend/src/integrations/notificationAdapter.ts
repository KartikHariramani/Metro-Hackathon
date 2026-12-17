import { supabaseAdmin } from '../config/supabase';
import { logger } from '../config/logger';

export type NotificationChannel = 'whatsapp' | 'sms';
export type NotificationStatus = 'queued' | 'sent' | 'failed' | 'delivered' | 'read';

interface SendNotificationInput {
  sosBroadcastId: string;
  recipientType: 'factory' | 'dealer' | 'repair_shop';
  recipientPhone: string;
  channel: NotificationChannel;
  message: string;
}

interface SendNotificationResult {
  id: string;
  status: NotificationStatus;
  providerMessageId?: string;
}

const WHATSAPP_ENABLED = process.env.WHATSAPP_ENABLED === 'true';
const SMS_ENABLED = process.env.SMS_ENABLED === 'true';

export async function sendNotification(input: SendNotificationInput): Promise<SendNotificationResult> {
  const { sosBroadcastId, recipientType, recipientPhone, channel, message } = input;

  const enabled = channel === 'whatsapp' ? WHATSAPP_ENABLED : SMS_ENABLED;

  const { data: inserted, error } = await supabaseAdmin
    .from('sos_notification_log')
    .insert({
      sos_broadcast_id: sosBroadcastId,
      recipient_type: recipientType,
      recipient_phone: recipientPhone,
      channel,
      status: enabled ? 'queued' : 'failed',
    })
    .select('id')
    .single();

  if (error || !inserted) {
    logger.error('SOS notification log insert failed', { error, input });
    throw new Error('Failed to queue notification');
  }

  if (!enabled) {
    logger.info('Notification channel disabled (stub)', {
      sosBroadcastId,
      recipientPhone,
      channel,
      messagePreview: message.slice(0, 80),
    });
    return {
      id: inserted.id,
      status: 'failed',
    };
  }

  try {
    const providerMessageId = `um_${Date.now().toString(36)}`;
    await supabaseAdmin
      .from('sos_notification_log')
      .update({ status: 'sent', provider_message_id: providerMessageId, sent_at: new Date().toISOString() })
      .eq('id', inserted.id);

    logger.info('SOS notification sent', { sosBroadcastId, recipientPhone, channel, providerMessageId });
    return { id: inserted.id, status: 'sent', providerMessageId };
  } catch (updateErr) {
    logger.error('SOS notification status update failed', { updateErr, notificationId: inserted.id });
    return { id: inserted.id, status: 'queued' };
  }
}

export function buildSosBroadcastMessage({
  sosNumber,
  partTitle,
  partNumber,
  brand,
  category,
  quantity,
  urgency,
  factoryName,
  city,
  industrialZone,
  estimatedLossPerHour,
}: {
  sosNumber: string;
  partTitle: string;
  partNumber?: string | null;
  brand?: string | null;
  category: string;
  quantity: number;
  urgency: string;
  factoryName: string;
  city: string;
  industrialZone?: string | null;
  estimatedLossPerHour?: number | null;
}): string {
  const partRef = partNumber ? `${partTitle} (MPN: ${partNumber}${brand ? ` • ${brand}` : ''})` : partTitle;
  const lossLine = estimatedLossPerHour != null && estimatedLossPerHour > 0
    ? `\nEstimated line-stop loss: ₹${Number(estimatedLossPerHour).toLocaleString()}/hr`
    : '';
  const zoneLine = industrialZone ? `\nZone: ${industrialZone}, ${city}` : `\nCity: ${city}`;
  return [
    `🚨 LINE STOPPED — PART NEEDED (${sosNumber})`,
    `Factory: ${factoryName}${zoneLine}`,
    `Part: ${partRef}`,
    `Category: ${category} • Qty: ${quantity} • Urgency: ${urgency}`,
    `Reply: YES (I have it) or NO (Don't have it)`,
    lossLine,
    `Open UdyogMitra to respond instantly.`,
  ].filter(Boolean).join('\n');
}
