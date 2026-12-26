import { env } from '../config/env.js';
import { HELIORA_SELLER, round2 } from './pdfGenerator.js';

export interface OrderWhatsAppInput {
  orderNumber: string;
  currency: string;
  totalAmount: number;
  razorpayPaymentId?: string | null;
  customer?: {
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  shippingAddress: Record<string, any> | null;
  items: any[];
}

export interface WhatsAppSendResult {
  sent: boolean;
  configured?: boolean;
  notOnWhatsApp?: boolean;
  to?: string | null;
  messageId?: string;
  reason?: string;
}

function cleanEnvValue(value?: string): string {
  return String(value ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

function getWhatsAppConfig() {
  const officialNumber = cleanEnvValue(env.WHATSAPP_OFFICIAL_NUMBER || '917878894597').replace(/\D/g, '') || '917878894597';
  const accessToken = cleanEnvValue(env.WHATSAPP_ACCESS_TOKEN);
  const phoneNumberId = cleanEnvValue(env.WHATSAPP_PHONE_NUMBER_ID);
  const apiVersion = cleanEnvValue(env.WHATSAPP_API_VERSION || 'v21.0');
  const templateName = cleanEnvValue(env.WHATSAPP_TEMPLATE_NAME);
  const templateLang = cleanEnvValue(env.WHATSAPP_TEMPLATE_LANG || 'en');
  return { officialNumber, accessToken, phoneNumberId, apiVersion, templateName, templateLang };
}

let lastWhatsAppError: string | null = null;
let lastWhatsAppSuccessAt: string | null = null;

/**
 * Normalizes a customer phone number to E.164 digits without '+'.
 * Defaults 10-digit numbers (and leading-0 11-digit numbers) to India (+91).
 */
export function normalizeWhatsAppPhone(raw?: string | null): string | null {
  const digits = String(raw ?? '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits[1])) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits[2])) {
    return digits;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return null;
}

function formatMoney(amount: number, currency: string): string {
  const code = (currency || 'INR').toUpperCase();
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 2
    }).format(round2(amount));
  } catch {
    return `${code} ${round2(amount).toFixed(2)}`;
  }
}

export function buildWhatsAppOrderMessage(order: OrderWhatsAppInput): string {
  const addr = order.shippingAddress ?? {};
  const customerName =
    String(addr.fullName || addr.name || '').trim() ||
    [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ').trim() ||
    'Valued Customer';
  const totalText = formatMoney(order.totalAmount, order.currency);
  const itemSummary = (Array.isArray(order.items) ? order.items : [])
    .map((item) => `• ${item.productName || item.sku || item.productId} x${Math.max(1, Number(item.quantity || 1))}`)
    .join('\n');
  const addressLine = [
    addr.street || addr.line1,
    addr.city,
    addr.state,
    addr.postalCode || addr.postcode
  ]
    .filter(Boolean)
    .join(', ');

  return [
    `Hello ${customerName}! 🎉`,
    '',
    `Thank you for your order with *${HELIORA_SELLER.brandName}*! Your payment is confirmed.`,
    '',
    `🧾 *Order No:* ${order.orderNumber}`,
    `💰 *Total Paid:* ${totalText}`,
    ...(order.razorpayPaymentId ? [`✅ *Payment Ref:* ${order.razorpayPaymentId}`] : []),
    '',
    '*Items:*',
    itemSummary || '• Handmade Order',
    '',
    ...(addressLine ? [`📍 *Delivery Address:* ${addressLine}`, ''] : []),
    '🚚 *Estimated Delivery:* Your order will be delivered within *5 to 7 business days*.',
    '📄 Your GST Tax Invoice has been sent to your registered email.',
    '',
    `Track your order: https://${HELIORA_SELLER.website}/account?tab=orders`,
    `Need help? Reply here or email ${HELIORA_SELLER.email}`
  ].join('\n');
}

function isNotOnWhatsAppError(errorCode: number | undefined, errorMessage: string): boolean {
  // Meta Cloud API error codes for unreachable / non-WhatsApp numbers
  if (errorCode && [131026, 131030, 131051, 130472, 100].includes(errorCode)) {
    if (errorCode !== 100) return true;
  }
  return /not a whatsapp|not registered on whatsapp|recipient phone number not in allowed list|message undeliverable|invalid parameter.*to/i.test(
    errorMessage
  );
}

export function getWhatsAppServiceStatus() {
  const cfg = getWhatsAppConfig();
  const configured = Boolean(cfg.accessToken && cfg.phoneNumberId);
  return {
    configured,
    officialNumber: `+${cfg.officialNumber}`,
    hasTemplate: Boolean(cfg.templateName),
    templateName: cfg.templateName || null,
    lastError: lastWhatsAppError,
    lastSuccessAt: lastWhatsAppSuccessAt
  };
}

async function callMetaMessagesApi(toDigits: string, payload: Record<string, any>): Promise<WhatsAppSendResult> {
  const cfg = getWhatsAppConfig();
  const url = `https://graph.facebook.com/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      ...payload
    }),
    signal: AbortSignal.timeout(10000)
  });

  const data: any = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errCode = Number(data?.error?.code || 0) || undefined;
    const errMsg = String(data?.error?.error_data?.details || data?.error?.message || `HTTP ${response.status}`);
    if (isNotOnWhatsAppError(errCode, errMsg)) {
      console.warn(
        `[WhatsAppService] Recipient +${toDigits} skipped (not on WhatsApp / undeliverable): ${errMsg}`
      );
      return {
        sent: false,
        configured: true,
        notOnWhatsApp: true,
        to: `+${toDigits}`,
        reason: `Number +${toDigits} is not reachable on WhatsApp — skipped safely.`
      };
    }
    lastWhatsAppError = errMsg;
    console.error(`[WhatsAppService] Meta API error for +${toDigits} (code ${errCode || 'unknown'}):`, errMsg);
    return {
      sent: false,
      configured: true,
      to: `+${toDigits}`,
      reason: errMsg
    };
  }

  const messageId = data?.messages?.[0]?.id;
  lastWhatsAppError = null;
  lastWhatsAppSuccessAt = new Date().toISOString();
  console.log(
    `[WhatsAppService] Message sent from +${cfg.officialNumber} to +${toDigits} (messageId: ${messageId})`
  );
  return {
    sent: true,
    configured: true,
    to: `+${toDigits}`,
    messageId
  };
}

/**
 * Sends an automated WhatsApp order confirmation from Heliora's official number
 * (+91 78788 94597) via Meta WhatsApp Cloud API.
 * Gracefully skips if Meta credentials are missing or the customer phone is not on WhatsApp.
 */
export async function sendOrderWhatsAppConfirmation(
  order: OrderWhatsAppInput
): Promise<WhatsAppSendResult> {
  const cfg = getWhatsAppConfig();
  const toDigits = normalizeWhatsAppPhone(order.shippingAddress?.phone);

  if (!toDigits) {
    return {
      sent: false,
      configured: Boolean(cfg.accessToken && cfg.phoneNumberId),
      to: null,
      reason: 'No valid phone number provided on order'
    };
  }

  if (!cfg.accessToken || !cfg.phoneNumberId) {
    console.warn(
      `[WhatsAppService] WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID not configured; skipped WhatsApp for ${order.orderNumber} (+${toDigits}).`
    );
    return {
      sent: false,
      configured: false,
      to: `+${toDigits}`,
      reason: 'WhatsApp Cloud API credentials not configured in EC2 .env'
    };
  }

  try {
    const addr = order.shippingAddress ?? {};
    const customerName =
      String(addr.fullName || addr.name || '').trim() ||
      [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ').trim() ||
      'Customer';
    const totalText = formatMoney(order.totalAmount, order.currency);
    const itemsCompact = (Array.isArray(order.items) ? order.items : [])
      .map((item) => `${item.productName || item.sku || item.productId} x${Math.max(1, Number(item.quantity || 1))}`)
      .join(', ')
      .slice(0, 120);

    // Approved Meta template (required for business-initiated order confirmations)
    if (cfg.templateName) {
      return await callMetaMessagesApi(toDigits, {
        type: 'template',
        template: {
          name: cfg.templateName,
          language: { code: cfg.templateLang },
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: customerName },
                { type: 'text', text: order.orderNumber },
                { type: 'text', text: itemsCompact || 'Handmade Order' },
                { type: 'text', text: totalText },
                { type: 'text', text: '5 to 7 business days' }
              ]
            }
          ]
        }
      });
    }

    // Direct text fallback (works in test/24h customer-initiated session window)
    return await callMetaMessagesApi(toDigits, {
      type: 'text',
      text: {
        preview_url: false,
        body: buildWhatsAppOrderMessage(order)
      }
    });
  } catch (err: any) {
    const reason = err?.message || 'WhatsApp request failed';
    lastWhatsAppError = reason;
    console.error(`[WhatsAppService] Failed sending WhatsApp for ${order.orderNumber}:`, reason);
    return {
      sent: false,
      configured: true,
      to: `+${toDigits}`,
      reason
    };
  }
}

export async function sendTestWhatsApp(rawPhone: string): Promise<WhatsAppSendResult> {
  const cfg = getWhatsAppConfig();
  const toDigits = normalizeWhatsAppPhone(rawPhone);
  if (!toDigits) {
    return {
      sent: false,
      configured: Boolean(cfg.accessToken && cfg.phoneNumberId),
      to: null,
      reason: 'Please enter a valid phone number (e.g. 9876543210 or +919876543210).'
    };
  }
  if (!cfg.accessToken || !cfg.phoneNumberId) {
    return {
      sent: false,
      configured: false,
      to: `+${toDigits}`,
      reason: 'Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to EC2 .env to activate automated WhatsApp messages from +91 78788 94597.'
    };
  }
  try {
    return await callMetaMessagesApi(toDigits, {
      type: 'text',
      text: {
        preview_url: false,
        body: `✅ Heliora WhatsApp Cloud API test successful from +${cfg.officialNumber}. Automated order confirmations (5 to 7 business days delivery) are active!`
      }
    });
  } catch (err: any) {
    const reason = err?.message || 'WhatsApp test send failed';
    lastWhatsAppError = reason;
    return { sent: false, configured: true, to: `+${toDigits}`, reason };
  }
}
