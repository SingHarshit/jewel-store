import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmount(amount: number, currency: string): string {
  const code = (currency || 'INR').toUpperCase();
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 2
    }).format(amount);
  } catch {
    return `${code} ${amount.toFixed(2)}`;
  }
}

export interface OrderConfirmationEmailInput {
  orderNumber: string;
  placedAt: string;
  currency: string;
  totalAmount: number;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  orderNotes?: string | null;
  customer?: {
    email?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  shippingAddress: Record<string, any> | null;
  items: any[];
}

export function getEmailServiceStatus() {
  const configured = Boolean(env.SMTP_USER.trim() && env.SMTP_PASS.trim());
  return {
    configured,
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    sender: env.SMTP_FROM.trim() || env.SMTP_USER.trim() || null,
    notificationEmail: env.ORDER_NOTIFICATION_EMAIL.trim() || 'Helioraelan.pvt.ltd@gmail.com'
  };
}

export async function sendTestEmail(): Promise<{ sent: boolean; reason?: string; to: string }> {
  const status = getEmailServiceStatus();
  if (!status.configured) {
    return {
      sent: false,
      to: status.notificationEmail,
      reason: 'SMTP_USER / SMTP_PASS are not configured in the server .env file.'
    };
  }
  const secure = env.SMTP_SECURE.toLowerCase() !== 'false' && env.SMTP_PORT === 465;
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure,
    auth: { user: env.SMTP_USER.trim(), pass: env.SMTP_PASS.trim() }
  });
  try {
    await transporter.sendMail({
      from: env.SMTP_FROM.trim() || `"Heliora Orders" <${env.SMTP_USER.trim()}>`,
      to: status.notificationEmail,
      subject: 'Heliora Order Email Check — SMTP Connected',
      text: `This is a test confirmation from Heliora (${new Date().toISOString()}). Order confirmation emails will be delivered here automatically.`
    });
    console.log(`[EmailService] Test email sent successfully to ${status.notificationEmail}`);
    return { sent: true, to: status.notificationEmail };
  } catch (err: any) {
    console.error(`[EmailService] Test email failed:`, err?.message || err);
    return { sent: false, to: status.notificationEmail, reason: err?.message || 'SMTP send failed' };
  }
}

export async function sendOrderConfirmationEmail(
  order: OrderConfirmationEmailInput
): Promise<{ sent: boolean; reason?: string }> {
  const smtpUser = env.SMTP_USER.trim();
  const smtpPass = env.SMTP_PASS.trim();
  const storeEmail = env.ORDER_NOTIFICATION_EMAIL.trim() || 'Helioraelan.pvt.ltd@gmail.com';

  if (!smtpUser || !smtpPass) {
    console.warn(
      `[EmailService] SMTP_USER / SMTP_PASS not configured; skipped order confirmation email for ${order.orderNumber} (target: ${storeEmail}).`
    );
    return { sent: false, reason: 'SMTP credentials not configured' };
  }

  const secure = env.SMTP_SECURE.toLowerCase() !== 'false' && env.SMTP_PORT === 465;
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure,
    auth: {
      user: smtpUser,
      pass: smtpPass
    }
  });

  const addr = order.shippingAddress ?? {};
  const customerName =
    addr.fullName ||
    addr.name ||
    [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ') ||
    'Customer';
  const customerEmail = addr.email || order.customer?.email || '';
  const customerPhone = addr.phone || 'Not provided';
  const street = addr.street || addr.line1 || '';
  const city = addr.city || '';
  const state = addr.state || '';
  const postalCode = addr.postalCode || addr.postcode || '';
  const country = addr.country || '';

  const fullAddressLine = [street, city, state, postalCode, country].filter(Boolean).join(', ');
  const formattedTotal = formatAmount(order.totalAmount, order.currency);
  const placedDate = new Date(order.placedAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  });

  const itemRowsHtml = order.items
    .map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD ?? item.unitPrice ?? 0);
      const lineTotal = unitPrice * qty;
      const optionsEntries =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`)
              .join(' · ')
          : '';
      const specSummary =
        item.isConfigurable !== false && item.config?.metalPurity
          ? `${escapeHtml(item.config.metalPurity)} ${escapeHtml(item.config.metalColor || '')} · ${escapeHtml(item.config.caratWeight || '')}ct ${escapeHtml(item.config.stone || '')}`
          : '';

      return `
        <tr>
          <td style="padding:10px 8px;border-bottom:1px solid #e6e4dd;vertical-align:top;">
            <div style="font-weight:600;color:#141413;">${escapeHtml(item.productName || item.sku || item.productId)}</div>
            <div style="font-size:12px;color:#6e6a63;">SKU: ${escapeHtml(item.sku || 'N/A')}</div>
            ${specSummary ? `<div style="font-size:12px;color:#6e6a63;">Spec: ${specSummary}</div>` : ''}
            ${optionsEntries ? `<div style="font-size:12px;color:#8a6f45;">${optionsEntries}</div>` : ''}
            ${item.engraving ? `<div style="font-size:12px;color:#6e6a63;font-style:italic;">Note/Engraving: "${escapeHtml(item.engraving)}"</div>` : ''}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e6e4dd;text-align:center;vertical-align:top;">${qty}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e6e4dd;text-align:right;vertical-align:top;">${escapeHtml(formatAmount(unitPrice, order.currency))}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e6e4dd;text-align:right;vertical-align:top;font-weight:600;">${escapeHtml(formatAmount(lineTotal, order.currency))}</td>
        </tr>
      `;
    })
    .join('');

  const itemLinesText = order.items
    .map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD ?? item.unitPrice ?? 0);
      const lineTotal = unitPrice * qty;
      const opts =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ')
          : '';
      return `- ${item.productName || item.sku || item.productId} (SKU: ${item.sku || 'N/A'}) x${qty} @ ${formatAmount(unitPrice, order.currency)} = ${formatAmount(lineTotal, order.currency)}${opts ? ` [${opts}]` : ''}${item.engraving ? ` [Note: ${item.engraving}]` : ''}`;
    })
    .join('\n');

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px;color:#141413;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;">
        <div style="background:#141413;padding:24px 28px;color:#f3f1ec;">
          <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#c5a880;">Heliora · Order Confirmation</div>
          <h1 style="margin:6px 0 0;font-size:22px;font-weight:400;">Order ${escapeHtml(order.orderNumber)}</h1>
          <div style="font-size:12px;color:#c9c5bc;margin-top:4px;">Placed on ${escapeHtml(placedDate)} IST</div>
        </div>

        <div style="padding:24px 28px;">
          <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:1.2px;color:#8a6f45;margin:0 0 10px;">Customer &amp; Delivery Address</h2>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
            <tr><td style="padding:3px 0;color:#6e6a63;width:140px;">Customer Name</td><td style="padding:3px 0;font-weight:600;">${escapeHtml(customerName)}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Email</td><td style="padding:3px 0;">${escapeHtml(customerEmail || 'Not provided')}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Phone</td><td style="padding:3px 0;">${escapeHtml(customerPhone)}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Delivery Address</td><td style="padding:3px 0;">${escapeHtml(fullAddressLine || 'Not provided')}</td></tr>
          </table>

          <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:1.2px;color:#8a6f45;margin:0 0 10px;">Payment Details</h2>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
            <tr><td style="padding:3px 0;color:#6e6a63;width:140px;">Order Status</td><td style="padding:3px 0;">${escapeHtml(order.orderStatus)}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Payment Status</td><td style="padding:3px 0;font-weight:600;color:#2d8a5a;">${escapeHtml(order.paymentStatus)}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Payment Method</td><td style="padding:3px 0;">${escapeHtml(order.paymentMethod || 'RAZORPAY')}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Razorpay Order ID</td><td style="padding:3px 0;font-family:monospace;">${escapeHtml(order.razorpayOrderId || 'N/A')}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Razorpay Payment ID</td><td style="padding:3px 0;font-family:monospace;">${escapeHtml(order.razorpayPaymentId || 'N/A')}</td></tr>
            <tr><td style="padding:3px 0;color:#6e6a63;">Total Paid</td><td style="padding:3px 0;font-weight:700;font-size:15px;">${escapeHtml(formattedTotal)}</td></tr>
          </table>

          <h2 style="font-size:13px;text-transform:uppercase;letter-spacing:1.2px;color:#8a6f45;margin:0 0 10px;">Order Items</h2>
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
            <thead>
              <tr style="background:#faf9f6;text-align:left;">
                <th style="padding:8px;border-bottom:1px solid #d0cec8;">Item</th>
                <th style="padding:8px;border-bottom:1px solid #d0cec8;text-align:center;">Qty</th>
                <th style="padding:8px;border-bottom:1px solid #d0cec8;text-align:right;">Price</th>
                <th style="padding:8px;border-bottom:1px solid #d0cec8;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${itemRowsHtml}</tbody>
          </table>

          <div style="text-align:right;font-size:16px;font-weight:700;padding-top:8px;">
            Grand Total: ${escapeHtml(formattedTotal)}
          </div>

          ${
            order.orderNotes
              ? `<div style="margin-top:18px;padding:12px;background:#faf9f6;border-left:3px solid #c5a880;font-size:13px;"><strong>Order Notes:</strong> ${escapeHtml(order.orderNotes)}</div>`
              : ''
          }
        </div>
      </div>
    </div>
  `;

  const text = [
    `HELIORA ORDER CONFIRMATION — ${order.orderNumber}`,
    `Placed on: ${placedDate} IST`,
    '',
    'CUSTOMER & DELIVERY ADDRESS',
    `Name: ${customerName}`,
    `Email: ${customerEmail || 'Not provided'}`,
    `Phone: ${customerPhone}`,
    `Address: ${fullAddressLine || 'Not provided'}`,
    '',
    'PAYMENT DETAILS',
    `Order Status: ${order.orderStatus}`,
    `Payment Status: ${order.paymentStatus}`,
    `Method: ${order.paymentMethod || 'RAZORPAY'}`,
    `Razorpay Order ID: ${order.razorpayOrderId || 'N/A'}`,
    `Razorpay Payment ID: ${order.razorpayPaymentId || 'N/A'}`,
    `Total Paid: ${formattedTotal}`,
    '',
    'ORDER ITEMS',
    itemLinesText,
    '',
    ...(order.orderNotes ? [`ORDER NOTES: ${order.orderNotes}`] : [])
  ].join('\n');

  const recipients = [storeEmail];
  const fromAddress = env.SMTP_FROM.trim() || `"Heliora Orders" <${smtpUser}>`;

  try {
    const info = await transporter.sendMail({
      from: fromAddress,
      to: recipients,
      replyTo: customerEmail || undefined,
      subject: `New Order Confirmed: ${order.orderNumber} (${formattedTotal}) — ${customerName}`,
      text,
      html
    });
    console.log(
      `[EmailService] Sent order confirmation for ${order.orderNumber} to ${storeEmail} (messageId: ${info.messageId})`
    );
    return { sent: true };
  } catch (err: any) {
    console.error(`[EmailService] Failed to send order confirmation for ${order.orderNumber}:`, err?.message || err);
    return { sent: false, reason: err?.message || 'SMTP send failed' };
  }
}
