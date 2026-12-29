import nodemailer, { type SendMailOptions, type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import {
  HELIORA_SELLER,
  computeGstBreakdown,
  generateOrderInvoicePdf,
  resolveHsnCode,
  round2
} from './pdfGenerator.js';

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
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(round2(amount));
  } catch {
    return `${code} ${round2(amount).toFixed(2)}`;
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function formatIst(iso?: string | null): string {
  if (!iso) return 'Not available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not available';
  return `${d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata'
  })} IST`;
}

export interface OrderConfirmationEmailInput {
  orderId?: string | null;
  orderNumber: string;
  placedAt: string;
  currency: string;
  totalAmount: number;
  orderStatus: string;
  currentStage?: string | null;
  paymentStatus: string;
  paymentMethod?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  trackingNumber?: string | null;
  orderNotes?: string | null;
  customer?: {
    id?: string | null;
    email?: string | null;
    firstName?: string | null;
    lastName?: string | null;
    authorHandle?: string | null;
    membershipTier?: string | null;
    role?: string | null;
    createdAt?: string | null;
  } | null;
  shippingAddress: Record<string, any> | null;
  items: any[];
}

export interface OrderEmailResult {
  sent: boolean;
  storeEmailSent?: boolean;
  customerEmailSent?: boolean;
  storeRecipient?: string;
  customerRecipient?: string | null;
  invoiceAttached?: boolean;
  storeMessageId?: string;
  customerMessageId?: string;
  reason?: string;
}

function cleanEnvValue(value: string, removeAllWhitespace = false): string {
  const trimmed = String(value ?? '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
  return removeAllWhitespace ? trimmed.replace(/\s+/g, '') : trimmed;
}

function getResolvedSmtpConfig() {
  const host = cleanEnvValue(env.SMTP_HOST || 'smtp.gmail.com');
  const port = Number(env.SMTP_PORT || 465);
  const user = cleanEnvValue(env.SMTP_USER);
  const isGmail = host.toLowerCase().includes('gmail.com');
  const pass = cleanEnvValue(env.SMTP_PASS, isGmail);
  const secure = env.SMTP_SECURE.toLowerCase() !== 'false' && port === 465;
  const from = cleanEnvValue(env.SMTP_FROM) || (user ? `"Heliora" <${user}>` : '');
  const notificationEmail = cleanEnvValue(env.ORDER_NOTIFICATION_EMAIL) || HELIORA_SELLER.email;
  return { host, port, user, pass, secure, isGmail, from, notificationEmail };
}

let lastSmtpError: string | null = null;
let lastSmtpSuccessAt: string | null = null;

// ── Pooled SMTP Transporter (reused across orders for speed) ──
let cachedTransporter: Transporter | null = null;
let cachedConfigKey = '';

function buildTransport(host: string, port: number, secure: boolean, user: string, pass: string, pool: boolean): Transporter {
  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure && port === 587,
    family: 4,
    pool,
    maxConnections: pool ? 3 : 1,
    maxMessages: pool ? 50 : 5,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass }
  } as any);
}

function getTransporter(): Transporter {
  const cfg = getResolvedSmtpConfig();
  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}|${cfg.pass.length}`;

  if (cachedTransporter && cachedConfigKey === key) {
    return cachedTransporter;
  }

  if (cachedTransporter) {
    try {
      cachedTransporter.close();
    } catch {
      // ignore close errors
    }
  }

  cachedTransporter = buildTransport(cfg.host, cfg.port, cfg.secure, cfg.user, cfg.pass, true);
  cachedConfigKey = key;
  return cachedTransporter;
}

function isTransientSmtpError(err: any): boolean {
  const code = String(err?.code || '').toUpperCase();
  const responseCode = Number(err?.responseCode || 0);
  if (responseCode >= 400 && responseCode < 500) return true;
  return ['ETIMEDOUT', 'ECONNRESET', 'ECONNECTION', 'ESOCKET', 'EPIPE', 'EHOSTUNREACH'].includes(code);
}

function formatSmtpError(err: any, cfg: ReturnType<typeof getResolvedSmtpConfig>): string {
  const raw = String(err?.message || err || 'SMTP send failed');
  const code = String(err?.code || '').toUpperCase();
  const responseCode = Number(err?.responseCode || 0);

  if (code === 'EAUTH' || responseCode === 535 || /username and password not accepted|invalid login/i.test(raw)) {
    return `Gmail rejected login (${raw}). Make sure 2-Step Verification is ON for ${cfg.user} and SMTP_PASS is a valid 16-character Gmail App Password (not your regular Gmail password).`;
  }
  if (/ETIMEDOUT|ECONNECTION|ESOCKET|EHOSTUNREACH/i.test(code) || /timeout|greeting never received/i.test(raw)) {
    return `Could not reach ${cfg.host}:${cfg.port} (${raw}).`;
  }
  return raw;
}

async function sendWithRetry(
  transporter: Transporter,
  mailOptions: SendMailOptions,
  label: string
) {
  const cfg = getResolvedSmtpConfig();
  try {
    const info = await transporter.sendMail(mailOptions);
    lastSmtpError = null;
    lastSmtpSuccessAt = new Date().toISOString();
    return info;
  } catch (err: any) {
    if (!isTransientSmtpError(err)) {
      lastSmtpError = formatSmtpError(err, cfg);
      throw err;
    }
    console.warn(`[EmailService] Transient SMTP error on ${label} (${err?.code || err?.responseCode}); retrying once...`);
    await new Promise((r) => setTimeout(r, 800));
    try {
      const info = await transporter.sendMail(mailOptions);
      lastSmtpError = null;
      lastSmtpSuccessAt = new Date().toISOString();
      return info;
    } catch (retryErr: any) {
      // Automatic fallback: Gmail port 465 (SMTPS) -> port 587 (STARTTLS)
      if (cfg.isGmail && cfg.port === 465 && isTransientSmtpError(retryErr)) {
        console.warn(`[EmailService] Port 465 failed on ${label}; trying Gmail STARTTLS port 587 fallback...`);
        const fallbackTransport = buildTransport(cfg.host, 587, false, cfg.user, cfg.pass, false);
        try {
          const info = await fallbackTransport.sendMail(mailOptions);
          lastSmtpError = null;
          lastSmtpSuccessAt = new Date().toISOString();
          return info;
        } finally {
          try {
            fallbackTransport.close();
          } catch {
            // ignore
          }
        }
      }
      lastSmtpError = formatSmtpError(retryErr, cfg);
      throw retryErr;
    }
  }
}

export function getEmailServiceStatus() {
  const cfg = getResolvedSmtpConfig();
  const configured = Boolean(cfg.user && cfg.pass);
  return {
    configured,
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    sender: cfg.from || cfg.user || null,
    notificationEmail: cfg.notificationEmail,
    lastError: lastSmtpError,
    lastSuccessAt: lastSmtpSuccessAt
  };
}

export async function sendTestEmail(): Promise<{ sent: boolean; reason?: string; to: string }> {
  const cfg = getResolvedSmtpConfig();
  if (!cfg.user || !cfg.pass) {
    const reason =
      'SMTP_USER / SMTP_PASS are empty inside the backend container. Save them in EC2 .env and run: docker compose --env-file .env up -d --force-recreate backend';
    lastSmtpError = reason;
    return {
      sent: false,
      to: cfg.notificationEmail,
      reason
    };
  }
  const transporter = getTransporter();
  try {
    await sendWithRetry(
      transporter,
      {
        from: cfg.from,
        to: cfg.notificationEmail,
        subject: 'Heliora Order Email Check — SMTP Connected',
        text: `This is a test confirmation from ${HELIORA_SELLER.legalName} (${formatIst(new Date().toISOString())}). Order notifications, customer confirmations (5–7 business days delivery), and GST Tax Invoice PDFs will be sent automatically.`,
        html: `
          <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px;color:#141413;">
            <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;">
              <div style="background:#141413;padding:20px 24px;color:#f3f1ec;">
                <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#c5a880;">${escapeHtml(HELIORA_SELLER.legalName)}</div>
                <h1 style="margin:6px 0 0;font-size:18px;font-weight:600;">SMTP Email Service Connected</h1>
              </div>
              <div style="padding:22px 24px;font-size:13px;line-height:1.6;color:#2b2926;">
                <p style="margin:0 0 12px;">Your automated order email service is active and ready.</p>
                <ul style="margin:0 0 14px;padding-left:18px;">
                  <li>Full customer, account, address, item &amp; payment alerts go to <strong>${escapeHtml(cfg.notificationEmail)}</strong>.</li>
                  <li>Customer confirmations state <strong>delivery in 5 to 7 business days</strong>.</li>
                  <li>GST Tax Invoice PDFs (GSTIN: <code>${escapeHtml(HELIORA_SELLER.gstin)}</code>) attach automatically to both emails.</li>
                </ul>
                <p style="margin:0;font-size:11px;color:#6e6a63;">Checked at ${escapeHtml(formatIst(new Date().toISOString()))}</p>
              </div>
            </div>
          </div>
        `
      },
      'test-email'
    );
    console.log(`[EmailService] Test email sent successfully to ${cfg.notificationEmail}`);
    return { sent: true, to: cfg.notificationEmail };
  } catch (err: any) {
    const reason = formatSmtpError(err, cfg);
    console.error(`[EmailService] Test email failed:`, reason);
    return { sent: false, to: cfg.notificationEmail, reason };
  }
}

function buildItemsMarkup(order: OrderConfirmationEmailInput) {
  let subtotal = 0;
  let totalQty = 0;

  const itemRowsHtml = order.items
    .map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD ?? item.unitPrice ?? 0);
      const lineTotal = round2(unitPrice * qty);
      subtotal = round2(subtotal + lineTotal);
      totalQty += qty;

      const hsn = resolveHsnCode(item);
      const optionsEntries =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`)
              .join(' &middot; ')
          : '';

      return `
        <tr>
          <td style="padding:12px 10px;border-bottom:1px solid #eceae3;vertical-align:top;">
            <div style="font-weight:600;color:#141413;font-size:13px;line-height:1.4;">${escapeHtml(item.productName || item.sku || item.productId)}</div>
            <div style="font-size:11px;color:#6e6a63;margin-top:2px;">SKU: ${escapeHtml(item.sku || 'N/A')}${hsn ? ` &middot; HSN: ${escapeHtml(hsn)}` : ''}</div>
            ${optionsEntries ? `<div style="font-size:11px;color:#8a6f45;margin-top:2px;">${optionsEntries}</div>` : ''}
            ${item.engraving ? `<div style="font-size:11px;color:#57534e;font-style:italic;margin-top:2px;">Note: &ldquo;${escapeHtml(item.engraving)}&rdquo;</div>` : ''}
          </td>
          <td style="padding:12px 8px;border-bottom:1px solid #eceae3;text-align:center;vertical-align:top;font-size:13px;color:#141413;">${qty}</td>
          <td style="padding:12px 8px;border-bottom:1px solid #eceae3;text-align:right;vertical-align:top;font-size:13px;color:#46433e;white-space:nowrap;">${escapeHtml(formatAmount(unitPrice, order.currency))}</td>
          <td style="padding:12px 10px;border-bottom:1px solid #eceae3;text-align:right;vertical-align:top;font-weight:600;font-size:13px;color:#141413;white-space:nowrap;">${escapeHtml(formatAmount(lineTotal, order.currency))}</td>
        </tr>
      `;
    })
    .join('');

  const itemLinesText = order.items
    .map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD ?? item.unitPrice ?? 0);
      const lineTotal = round2(unitPrice * qty);
      const hsn = resolveHsnCode(item);
      const opts =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ')
          : '';
      return `- ${item.productName || item.sku || item.productId} (SKU: ${item.sku || 'N/A'}${hsn ? `, HSN: ${hsn}` : ''}) x${qty} @ ${formatAmount(unitPrice, order.currency)} = ${formatAmount(lineTotal, order.currency)}${opts ? ` [${opts}]` : ''}${item.engraving ? ` [Note: ${item.engraving}]` : ''}`;
    })
    .join('\n');

  return { itemRowsHtml, itemLinesText, subtotal, totalQty };
}

function detailRow(label: string, value: string, mono = false, highlightColor?: string): string {
  const styleVal = [
    'padding:5px 0',
    'font-size:13px',
    'vertical-align:top',
    mono ? 'font-family:Consolas,Menlo,monospace;font-size:12px' : '',
    highlightColor ? `font-weight:700;color:${highlightColor}` : 'color:#141413'
  ]
    .filter(Boolean)
    .join(';');

  return `
    <tr>
      <td style="padding:5px 10px 5px 0;font-size:12px;color:#6e6a63;width:165px;vertical-align:top;">${escapeHtml(label)}</td>
      <td style="${styleVal}">${value}</td>
    </tr>
  `;
}

export async function sendOrderConfirmationEmail(
  order: OrderConfirmationEmailInput
): Promise<OrderEmailResult> {
  const cfg = getResolvedSmtpConfig();
  const storeEmail = cfg.notificationEmail;

  if (!cfg.user || !cfg.pass) {
    console.warn(
      `[EmailService] SMTP_USER / SMTP_PASS not configured; skipped order confirmation email for ${order.orderNumber} (target: ${storeEmail}).`
    );
    return {
      sent: false,
      storeEmailSent: false,
      customerEmailSent: false,
      invoiceAttached: false,
      reason: 'SMTP credentials not configured inside backend container'
    };
  }

  const transporter = getTransporter();
  const addr = order.shippingAddress ?? {};

  // Combine account + shipping details cleanly
  const accountFullName = [order.customer?.firstName, order.customer?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const shippingName = String(addr.fullName || addr.name || '').trim();
  const customerName = shippingName || accountFullName || 'Valued Customer';
  const accountEmail = cleanEnvValue(String(order.customer?.email || ''));
  const shippingEmail = cleanEnvValue(String(addr.email || ''));
  const customerEmail =
    (shippingEmail && isValidEmail(shippingEmail) ? shippingEmail : '') ||
    (accountEmail && isValidEmail(accountEmail) ? accountEmail : '');
  const secondaryCustomerEmail =
    shippingEmail &&
    accountEmail &&
    isValidEmail(shippingEmail) &&
    isValidEmail(accountEmail) &&
    shippingEmail.toLowerCase() !== accountEmail.toLowerCase()
      ? accountEmail
      : undefined;
  const customerPhone = String(addr.phone || '').trim() || 'Not provided';
  const street = String(addr.street || addr.line1 || '').trim();
  const city = String(addr.city || '').trim();
  const state = String(addr.state || '').trim();
  const postalCode = String(addr.postalCode || addr.postcode || '').trim();
  const country = String(addr.country || 'India').trim();
  const fullAddressLine = [street, city, state, postalCode, country].filter(Boolean).join(', ');
  const mapLat = typeof addr.latitude === 'number' && Number.isFinite(addr.latitude) ? addr.latitude : null;
  const mapLng = typeof addr.longitude === 'number' && Number.isFinite(addr.longitude) ? addr.longitude : null;
  const googleMapsUrl =
    String(addr.googleMapsUrl || '').trim() ||
    (mapLat !== null && mapLng !== null ? `https://www.google.com/maps?q=${mapLat},${mapLng}` : '');
  const mapAddress = String(addr.mapAddress || '').trim();

  const placedDate = formatIst(order.placedAt);
  const formattedTotal = formatAmount(order.totalAmount, order.currency);
  const gst = computeGstBreakdown(order.totalAmount, order.currency, state, postalCode);
  const { itemRowsHtml, itemLinesText, subtotal, totalQty } = buildItemsMarkup(order);
  const effectiveDiscount = round2(Math.max(0, subtotal - round2(order.totalAmount)));

  // Generate GST Tax Invoice PDF once and attach to both emails
  let invoiceBuffer: Buffer | null = null;
  try {
    invoiceBuffer = await generateOrderInvoicePdf(order);
  } catch (err: any) {
    console.error(
      `[EmailService] Failed to generate PDF invoice for ${order.orderNumber}:`,
      err?.message || err
    );
  }

  const invoiceFilename = `Heliora-Invoice-${order.orderNumber}.pdf`;
  const attachments = invoiceBuffer
    ? [
        {
          filename: invoiceFilename,
          content: invoiceBuffer,
          contentType: 'application/pdf'
        }
      ]
    : [];

  const fromAddress = cfg.from;

  // Tax summary rows shared between both emails
  const taxSummaryHtml = `
    <table style="width:100%;max-width:300px;margin-left:auto;border-collapse:collapse;font-size:13px;">
      ${
        effectiveDiscount > 0.01
          ? `<tr><td style="padding:4px 0;color:#6e6a63;">Subtotal</td><td style="padding:4px 0;text-align:right;color:#141413;">${escapeHtml(formatAmount(subtotal, order.currency))}</td></tr>
             <tr><td style="padding:4px 0;color:#6e6a63;">Discount</td><td style="padding:4px 0;text-align:right;color:#146c3b;font-weight:600;">-${escapeHtml(formatAmount(effectiveDiscount, order.currency))}</td></tr>`
          : ''
      }
      ${
        gst.isInr
          ? `<tr><td style="padding:4px 0;color:#6e6a63;">Taxable Value</td><td style="padding:4px 0;text-align:right;color:#141413;">${escapeHtml(formatAmount(gst.taxableValue, order.currency))}</td></tr>` +
            (gst.intraState
              ? `<tr><td style="padding:4px 0;color:#6e6a63;">CGST (9%)</td><td style="padding:4px 0;text-align:right;color:#141413;">${escapeHtml(formatAmount(gst.cgst, order.currency))}</td></tr>
                 <tr><td style="padding:4px 0;color:#6e6a63;">SGST (9%)</td><td style="padding:4px 0;text-align:right;color:#141413;">${escapeHtml(formatAmount(gst.sgst, order.currency))}</td></tr>`
              : `<tr><td style="padding:4px 0;color:#6e6a63;">IGST (${gst.gstRate}%)</td><td style="padding:4px 0;text-align:right;color:#141413;">${escapeHtml(formatAmount(gst.igst, order.currency))}</td></tr>`)
          : ''
      }
      <tr>
        <td style="padding:4px 0;color:#6e6a63;">Shipping &amp; Packaging</td>
        <td style="padding:4px 0;text-align:right;color:#146c3b;font-weight:600;">FREE</td>
      </tr>
      <tr>
        <td style="padding:10px 0 0;border-top:2px solid #141413;font-size:15px;font-weight:700;color:#141413;">Total Paid (Incl. Tax)</td>
        <td style="padding:10px 0 0;border-top:2px solid #141413;text-align:right;font-size:16px;font-weight:700;color:#141413;white-space:nowrap;">${escapeHtml(formattedTotal)}</td>
      </tr>
    </table>
  `;

  // ── 1. Store Owner Notification Email (Every User & Order Detail) ──
  const storeHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px 16px;color:#141413;">
      <div style="max-width:660px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:4px;overflow:hidden;">
        <!-- Header -->
        <div style="background:#141413;padding:26px 28px;color:#f3f1ec;">
          <table style="width:100%;border-collapse:collapse;">
            <tr>
              <td style="vertical-align:top;">
                <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#c5a880;font-weight:700;">${escapeHtml(HELIORA_SELLER.legalName)} &middot; New Paid Order</div>
                <h1 style="margin:6px 0 4px;font-size:22px;font-weight:600;color:#ffffff;">Order ${escapeHtml(order.orderNumber)}</h1>
                <div style="font-size:12px;color:#c9c5bc;">Placed on ${escapeHtml(placedDate)} &middot; ${totalQty} item${totalQty === 1 ? '' : 's'}</div>
              </td>
              <td style="vertical-align:top;text-align:right;">
                <span style="display:inline-block;background:#c5a880;color:#141413;font-weight:700;font-size:15px;padding:8px 14px;border-radius:4px;white-space:nowrap;">${escapeHtml(formattedTotal)}</span>
                <div style="font-size:11px;color:#7ee2a8;margin-top:6px;font-weight:600;">${escapeHtml(order.paymentStatus)}</div>
              </td>
            </tr>
          </table>
        </div>

        <div style="padding:26px 28px;">
          <!-- Registered Customer Account -->
          <div style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid #eceae3;">
            <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 10px;">Registered Customer Account</h2>
            <table style="width:100%;border-collapse:collapse;">
              ${detailRow('Account Name', escapeHtml(accountFullName || customerName))}
              ${detailRow('Account Email', accountEmail ? `<a href="mailto:${escapeHtml(accountEmail)}" style="color:#141413;">${escapeHtml(accountEmail)}</a>` : 'Not provided')}
              ${detailRow('User ID', escapeHtml(order.customer?.id || 'N/A'), true)}
              ${order.customer?.authorHandle ? detailRow('Username / Handle', escapeHtml(order.customer.authorHandle), true) : ''}
              ${detailRow('Membership Tier', escapeHtml(order.customer?.membershipTier || 'Private Client'))}
              ${order.customer?.createdAt ? detailRow('Member Since', escapeHtml(formatIst(order.customer.createdAt))) : ''}
            </table>
          </div>

          <!-- Shipping & Delivery Address -->
          <div style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid #eceae3;">
            <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 10px;">Shipping &amp; Delivery Details</h2>
            <table style="width:100%;border-collapse:collapse;">
              ${detailRow('Recipient Name', `<strong>${escapeHtml(shippingName || customerName)}</strong>`)}
              ${detailRow('Contact Phone', customerPhone !== 'Not provided' ? `<a href="tel:${escapeHtml(customerPhone)}" style="color:#141413;font-weight:600;">${escapeHtml(customerPhone)}</a>` : 'Not provided')}
              ${detailRow('Delivery Email', customerEmail ? `<a href="mailto:${escapeHtml(customerEmail)}" style="color:#141413;">${escapeHtml(customerEmail)}</a>` : 'Not provided')}
              ${detailRow('Street Address', escapeHtml(street || 'Not provided'))}
              ${detailRow('City / State / PIN', escapeHtml([city, state, postalCode].filter(Boolean).join(', ') || 'Not provided'))}
              ${detailRow('Country', escapeHtml(country))}
              ${mapAddress ? detailRow('Google Map Pin Address', escapeHtml(mapAddress)) : ''}
              ${googleMapsUrl ? detailRow('Live Map Location', `<a href="${escapeHtml(googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="color:#146c3b;font-weight:700;text-decoration:underline;">Open in Google Maps</a>${mapLat !== null && mapLng !== null ? ` <span style="color:#6e6a63;font-size:11px;">(${mapLat.toFixed(5)}, ${mapLng.toFixed(5)})</span>` : ''}`) : ''}
              ${detailRow('Place of Supply', escapeHtml(gst.placeOfSupply))}
            </table>
          </div>

          <!-- Order & Payment Metadata -->
          <div style="margin-bottom:22px;padding-bottom:18px;border-bottom:1px solid #eceae3;">
            <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 10px;">Order, Payment &amp; Tax Details</h2>
            <table style="width:100%;border-collapse:collapse;">
              ${detailRow('Order ID', escapeHtml(order.orderId || order.orderNumber), true)}
              ${detailRow('Order Status', escapeHtml(order.orderStatus))}
              ${order.currentStage ? detailRow('Fulfillment Stage', escapeHtml(order.currentStage.toUpperCase())) : ''}
              ${order.trackingNumber ? detailRow('Tracking Number', escapeHtml(order.trackingNumber), true) : ''}
              ${detailRow('Payment Status', escapeHtml(order.paymentStatus), false, '#146c3b')}
              ${detailRow('Payment Method', escapeHtml(order.paymentMethod || 'RAZORPAY'))}
              ${detailRow('Razorpay Payment ID', escapeHtml(order.razorpayPaymentId || 'N/A'), true)}
              ${detailRow('Razorpay Order ID', escapeHtml(order.razorpayOrderId || 'N/A'), true)}
              ${detailRow('GST Tax Type', escapeHtml(gst.taxTypeLabel))}
              ${detailRow('Promised Delivery', '5 to 7 business days')}
            </table>
          </div>

          <!-- Order Items -->
          <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 10px;">Ordered Items (${totalQty})</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            <thead>
              <tr style="background:#faf9f6;text-align:left;">
                <th style="padding:9px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;">Item</th>
                <th style="padding:9px 8px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;text-align:center;">Qty</th>
                <th style="padding:9px 8px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;text-align:right;">Unit Price</th>
                <th style="padding:9px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${itemRowsHtml}</tbody>
          </table>

          ${taxSummaryHtml}

          ${
            order.orderNotes
              ? `<div style="margin-top:20px;padding:12px 14px;background:#faf9f6;border-left:3px solid #c5a880;font-size:13px;color:#2b2926;"><strong>Customer Order Notes:</strong> ${escapeHtml(order.orderNotes)}</div>`
              : ''
          }

          <div style="margin-top:22px;padding:12px 14px;background:#f0fbf4;border:1px solid #bce5cc;border-radius:4px;font-size:12px;color:#146c3b;">
            ${
              invoiceBuffer
                ? `&#10003; GST Tax Invoice attached: <strong>${escapeHtml(invoiceFilename)}</strong>`
                : 'Note: PDF invoice could not be generated for this dispatch.'
            }
          </div>

          <div style="text-align:center;margin-top:24px;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/admin" style="display:inline-block;background:#141413;color:#f3f1ec;text-decoration:none;padding:12px 26px;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;border-radius:4px;">
              Open Admin Dashboard
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  const storeText = [
    `${HELIORA_SELLER.legalName} — NEW PAID ORDER`,
    `Order: ${order.orderNumber} | Placed: ${placedDate}`,
    `Total Paid: ${formattedTotal} (${order.paymentStatus})`,
    '',
    'REGISTERED CUSTOMER ACCOUNT',
    `Account Name: ${accountFullName || customerName}`,
    `Account Email: ${accountEmail || 'Not provided'}`,
    `User ID: ${order.customer?.id || 'N/A'}`,
    ...(order.customer?.authorHandle ? [`Handle: ${order.customer.authorHandle}`] : []),
    `Membership Tier: ${order.customer?.membershipTier || 'Private Client'}`,
    ...(order.customer?.createdAt ? [`Member Since: ${formatIst(order.customer.createdAt)}`] : []),
    '',
    'SHIPPING & DELIVERY ADDRESS',
    `Recipient: ${shippingName || customerName}`,
    `Phone: ${customerPhone}`,
    `Delivery Email: ${customerEmail || 'Not provided'}`,
    `Address: ${fullAddressLine || 'Not provided'}`,
    ...(mapAddress ? [`Map Address: ${mapAddress}`] : []),
    ...(googleMapsUrl ? [`Google Maps Location: ${googleMapsUrl}`] : []),
    `Place of Supply: ${gst.placeOfSupply}`,
    '',
    'ORDER, PAYMENT & TAX DETAILS',
    `Order ID: ${order.orderId || order.orderNumber}`,
    `Order Status: ${order.orderStatus}`,
    ...(order.currentStage ? [`Fulfillment Stage: ${order.currentStage.toUpperCase()}`] : []),
    `Payment Status: ${order.paymentStatus}`,
    `Payment Method: ${order.paymentMethod || 'RAZORPAY'}`,
    `Razorpay Payment ID: ${order.razorpayPaymentId || 'N/A'}`,
    `Razorpay Order ID: ${order.razorpayOrderId || 'N/A'}`,
    `Tax Type: ${gst.taxTypeLabel}`,
    ...(gst.isInr
      ? [
          `Taxable Value: ${formatAmount(gst.taxableValue, order.currency)}`,
          gst.intraState
            ? `CGST (9%): ${formatAmount(gst.cgst, order.currency)} | SGST (9%): ${formatAmount(gst.sgst, order.currency)}`
            : `IGST (${gst.gstRate}%): ${formatAmount(gst.igst, order.currency)}`
        ]
      : []),
    '',
    `ORDER ITEMS (${totalQty})`,
    itemLinesText,
    ...(order.orderNotes ? ['', `CUSTOMER ORDER NOTES: ${order.orderNotes}`] : []),
    '',
    invoiceBuffer ? `Invoice attached: ${invoiceFilename}` : '',
    `Manage order: https://${HELIORA_SELLER.website}/admin`
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  // ── 2. Customer Order Confirmation Email (5–7 Days + Invoice) ──
  const customerHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px 16px;color:#141413;">
      <div style="max-width:640px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:4px;overflow:hidden;">
        <!-- Header -->
        <div style="background:#141413;padding:28px;color:#f3f1ec;">
          <div style="font-size:10px;letter-spacing:2.4px;text-transform:uppercase;color:#c5a880;font-weight:700;">${escapeHtml(HELIORA_SELLER.brandName)} &middot; Order Confirmed</div>
          <h1 style="margin:8px 0 6px;font-size:24px;font-weight:400;color:#ffffff;">Thank you for your order, ${escapeHtml(customerName)}!</h1>
          <div style="font-size:12px;color:#c9c5bc;">Order <strong style="color:#f3f1ec;">${escapeHtml(order.orderNumber)}</strong> &middot; Placed on ${escapeHtml(placedDate)}</div>
        </div>

        <div style="padding:26px 28px;">
          <!-- 5-7 Day Delivery Callout -->
          <div style="background:#f0fbf4;border:1px solid #bce5cc;border-radius:6px;padding:18px 20px;margin-bottom:22px;">
            <div style="font-size:14px;font-weight:700;color:#146c3b;margin-bottom:5px;">
              &#10003; Confirmed &mdash; Estimated Delivery in 5 to 7 Business Days
            </div>
            <div style="font-size:13px;color:#2c5e41;line-height:1.55;">
              We&rsquo;ve received your payment and started preparing your handmade order with care. Your order will be delivered to your doorstep within <strong>5 to 7 business days</strong>.
            </div>
          </div>

          <!-- Compact Progress Steps -->
          <table style="width:100%;border-collapse:collapse;margin-bottom:24px;text-align:center;">
            <tr>
              <td style="width:25%;padding:8px 4px;border-top:3px solid #146c3b;">
                <div style="font-size:10px;font-weight:700;color:#146c3b;text-transform:uppercase;letter-spacing:0.6px;">1. Confirmed</div>
              </td>
              <td style="width:25%;padding:8px 4px;border-top:3px solid #c5a880;">
                <div style="font-size:10px;font-weight:600;color:#8a6f45;text-transform:uppercase;letter-spacing:0.6px;">2. Packed</div>
              </td>
              <td style="width:25%;padding:8px 4px;border-top:3px solid #e6e4dd;">
                <div style="font-size:10px;font-weight:600;color:#9b968d;text-transform:uppercase;letter-spacing:0.6px;">3. Shipped</div>
              </td>
              <td style="width:25%;padding:8px 4px;border-top:3px solid #e6e4dd;">
                <div style="font-size:10px;font-weight:600;color:#9b968d;text-transform:uppercase;letter-spacing:0.6px;">4. 5&ndash;7 Days</div>
              </td>
            </tr>
          </table>

          <!-- Order Summary -->
          <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 10px;">Your Order Summary</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            <thead>
              <tr style="background:#faf9f6;text-align:left;">
                <th style="padding:9px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;">Item</th>
                <th style="padding:9px 8px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;text-align:center;">Qty</th>
                <th style="padding:9px 8px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;text-align:right;">Price</th>
                <th style="padding:9px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#46433e;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${itemRowsHtml}</tbody>
          </table>

          ${taxSummaryHtml}

          <!-- Delivery & Payment Two-Column Box -->
          <table style="width:100%;border-collapse:collapse;margin-top:24px;background:#faf9f6;border:1px solid #eceae3;">
            <tr>
              <td style="width:55%;padding:16px;vertical-align:top;border-right:1px solid #eceae3;">
                <div style="font-size:10px;text-transform:uppercase;letter-spacing:1.2px;color:#8a6f45;font-weight:700;margin-bottom:6px;">Delivery Address</div>
                <div style="font-size:13px;line-height:1.55;color:#2b2926;">
                  <strong>${escapeHtml(customerName)}</strong><br/>
                  ${escapeHtml(fullAddressLine || 'Not provided')}<br/>
                  Phone: ${escapeHtml(customerPhone)}
                </div>
              </td>
              <td style="width:45%;padding:16px;vertical-align:top;">
                <div style="font-size:10px;text-transform:uppercase;letter-spacing:1.2px;color:#8a6f45;font-weight:700;margin-bottom:6px;">Payment &amp; Invoice</div>
                <div style="font-size:12px;line-height:1.6;color:#2b2926;">
                  Status: <strong style="color:#146c3b;">${escapeHtml(order.paymentStatus)}</strong><br/>
                  Method: ${escapeHtml(order.paymentMethod || 'RAZORPAY')}<br/>
                  Ref: <span style="font-family:Consolas,Menlo,monospace;font-size:11px;">${escapeHtml(order.razorpayPaymentId || 'Confirmed')}</span>
                </div>
              </td>
            </tr>
          </table>

          ${
            invoiceBuffer
              ? `<div style="margin-top:16px;padding:12px 14px;background:#ffffff;border:1px dashed #c5a880;border-radius:4px;font-size:12px;color:#46433e;text-align:center;">
                  &#128196; Your GST Tax Invoice (<strong>${escapeHtml(invoiceFilename)}</strong>) is attached to this email.
                </div>`
              : ''
          }

          <div style="text-align:center;margin:24px 0 20px;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/account?tab=orders" style="display:inline-block;background:#141413;color:#f3f1ec;text-decoration:none;padding:12px 28px;font-size:12px;font-weight:600;letter-spacing:1.5px;text-transform:uppercase;border-radius:4px;">
              Track My Order
            </a>
          </div>

          <!-- Footer -->
          <div style="border-top:1px solid #e6e4dd;padding-top:16px;font-size:11px;color:#6e6a63;line-height:1.6;text-align:center;">
            Need help? Reply to this email or write to <a href="mailto:${escapeHtml(storeEmail)}" style="color:#8a6f45;font-weight:600;">${escapeHtml(storeEmail)}</a><br/>
            <strong>${escapeHtml(HELIORA_SELLER.legalName)}</strong> &middot; ${escapeHtml(HELIORA_SELLER.addressLine1)}, ${escapeHtml(HELIORA_SELLER.addressLine2)}<br/>
            GSTIN: ${escapeHtml(HELIORA_SELLER.gstin)} &middot; PAN: ${escapeHtml(HELIORA_SELLER.pan)}
          </div>
        </div>
      </div>
    </div>
  `;

  const customerText = [
    `Hi ${customerName},`,
    '',
    `Thank you for shopping with ${HELIORA_SELLER.legalName}!`,
    `Your order ${order.orderNumber} (${placedDate}) is confirmed.`,
    '',
    'ESTIMATED DELIVERY: Your order shall be delivered within the next 5 to 7 business days.',
    invoiceBuffer ? `Your GST Tax Invoice (${invoiceFilename}) is attached to this email.` : '',
    '',
    'ORDER SUMMARY',
    itemLinesText,
    ...(gst.isInr
      ? [
          `Taxable Value: ${formatAmount(gst.taxableValue, order.currency)}`,
          gst.intraState
            ? `CGST (9%): ${formatAmount(gst.cgst, order.currency)} | SGST (9%): ${formatAmount(gst.sgst, order.currency)}`
            : `IGST (${gst.gstRate}%): ${formatAmount(gst.igst, order.currency)}`
        ]
      : []),
    'Shipping & Packaging: FREE',
    `Total Paid (Incl. Tax): ${formattedTotal}`,
    '',
    'DELIVERY ADDRESS',
    customerName,
    fullAddressLine || 'Not provided',
    `Phone: ${customerPhone}`,
    '',
    `Payment Reference: ${order.razorpayPaymentId || 'Confirmed'}`,
    `Track your order: https://${HELIORA_SELLER.website}/account?tab=orders`,
    '',
    `Need help? Reply to ${storeEmail}`,
    `${HELIORA_SELLER.legalName} | GSTIN: ${HELIORA_SELLER.gstin}`
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  // ── 3. Send BOTH emails reliably on the warmed pooled connection ──
  // Always send the Customer Confirmation + 5–7 Day Delivery + GST Invoice PDF
  // even when a test order uses the same email as the store inbox (they are distinct emails).
  let storeEmailSent = false;
  let customerEmailSent = false;
  let storeMessageId: string | undefined;
  let customerMessageId: string | undefined;
  const errors: string[] = [];

  try {
    const storeInfo = await sendWithRetry(
      transporter,
      {
        from: fromAddress,
        to: storeEmail,
        replyTo: customerEmail || undefined,
        subject: `New Order Confirmed: ${order.orderNumber} (${formattedTotal}) — ${customerName}`,
        text: storeText,
        html: storeHtml,
        attachments
      },
      `store:${order.orderNumber}`
    );
    storeEmailSent = true;
    storeMessageId = storeInfo?.messageId;
    console.log(
      `[EmailService] Store notification sent for ${order.orderNumber} to ${storeEmail} (messageId: ${storeMessageId})`
    );
  } catch (err: any) {
    const msg = formatSmtpError(err, cfg);
    errors.push(`Store email (${storeEmail}): ${msg}`);
    console.error(`[EmailService] Failed to send store email for ${order.orderNumber} to ${storeEmail}:`, msg);
  }

  if (customerEmail) {
    try {
      const custInfo = await sendWithRetry(
        transporter,
        {
          from: fromAddress,
          to: customerEmail,
          cc: secondaryCustomerEmail,
          replyTo: storeEmail,
          subject: `Order Confirmed: ${order.orderNumber} — Delivery in 5 to 7 Days | Heliora`,
          text: customerText,
          html: customerHtml,
          attachments
        },
        `customer:${order.orderNumber}`
      );
      customerEmailSent = true;
      customerMessageId = custInfo?.messageId;
      console.log(
        `[EmailService] Customer confirmation + invoice sent for ${order.orderNumber} to ${customerEmail}${secondaryCustomerEmail ? ` (cc: ${secondaryCustomerEmail})` : ''} (messageId: ${customerMessageId})`
      );
    } catch (err: any) {
      const msg = formatSmtpError(err, cfg);
      errors.push(`Customer email (${customerEmail}): ${msg}`);
      console.error(`[EmailService] Failed to send customer email for ${order.orderNumber} to ${customerEmail}:`, msg);
    }
  } else {
    const rawEmails = [shippingEmail, accountEmail].filter(Boolean).join(', ') || 'none';
    const msg = `No valid customer email found on order (raw: ${rawEmails})`;
    errors.push(msg);
    console.warn(`[EmailService] ${msg} for ${order.orderNumber}`);
  }

  console.log(
    `[EmailService] Summary ${order.orderNumber}: store=${storeEmailSent ? storeEmail : 'FAILED'} | customer=${customerEmailSent ? customerEmail : 'FAILED'} | invoice=${invoiceBuffer ? 'ATTACHED' : 'MISSING'}`
  );

  return {
    sent: storeEmailSent || customerEmailSent,
    storeEmailSent,
    customerEmailSent,
    storeRecipient: storeEmail,
    customerRecipient: customerEmail || null,
    invoiceAttached: Boolean(invoiceBuffer),
    ...(storeMessageId ? { storeMessageId } : {}),
    ...(customerMessageId ? { customerMessageId } : {}),
    ...(errors.length > 0 ? { reason: errors.join(' | ') } : {})
  };
}

export interface CustomOrderEmailInput {
  requestNumber: string;
  name: string;
  email: string;
  phone?: string | null;
  category: string;
  quantity: number;
  budget: string;
  timeline: string;
  details: string;
  createdAt: string;
}

export async function sendCustomOrderEmails(req: CustomOrderEmailInput): Promise<void> {
  const cfg = getResolvedSmtpConfig();
  if (!cfg.user || !cfg.pass) {
    console.warn(`[EmailService] SMTP not configured; skipped custom order email for ${req.requestNumber}`);
    return;
  }

  const transporter = getTransporter();
  const storeEmail = cfg.notificationEmail;
  const placedAt = formatIst(req.createdAt);

  const storeHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3ede3;padding:24px 16px;color:#1f1b18;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e5ddd0;border-radius:4px;overflow:hidden;">
        <div style="background:#1f1b18;padding:22px 26px;color:#fbf8f3;">
          <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#c49b66;font-weight:700;">${escapeHtml(HELIORA_SELLER.legalName)} &middot; Custom Order Request</div>
          <h1 style="margin:6px 0 2px;font-size:20px;font-weight:600;color:#ffffff;">${escapeHtml(req.requestNumber)}</h1>
          <div style="font-size:12px;color:#c9c0b5;">Received ${escapeHtml(placedAt)}</div>
        </div>
        <div style="padding:24px 26px;">
          <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
            ${detailRow('Customer Name', `<strong>${escapeHtml(req.name)}</strong>`)}
            ${detailRow('Email', `<a href="mailto:${escapeHtml(req.email)}" style="color:#1f1b18;">${escapeHtml(req.email)}</a>`)}
            ${detailRow('Phone / WhatsApp', req.phone ? `<a href="tel:${escapeHtml(req.phone)}" style="color:#1f1b18;">${escapeHtml(req.phone)}</a>` : 'Not provided')}
            ${detailRow('Category', escapeHtml(req.category))}
            ${detailRow('Quantity', String(req.quantity))}
            ${detailRow('Estimated Budget', escapeHtml(req.budget))}
            ${detailRow('Timeline', escapeHtml(req.timeline))}
          </table>
          <div style="padding:14px;background:#fbf8f3;border-left:3px solid #c49b66;font-size:13px;line-height:1.6;color:#1f1b18;white-space:pre-wrap;">
            <strong>Customer Request Details:</strong><br/>${escapeHtml(req.details)}
          </div>
          <div style="text-align:center;margin-top:22px;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/admin?tab=custom-orders" style="display:inline-block;background:#1f1b18;color:#fbf8f3;text-decoration:none;padding:11px 24px;font-size:12px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;border-radius:4px;">
              Open Custom Orders in Admin
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  try {
    await sendWithRetry(
      transporter,
      {
        from: cfg.from,
        to: storeEmail,
        replyTo: isValidEmail(req.email) ? req.email : undefined,
        subject: `New Custom Order Request: ${req.requestNumber} — ${req.category} (${req.name})`,
        text: `CUSTOM ORDER REQUEST ${req.requestNumber}\nName: ${req.name}\nEmail: ${req.email}\nPhone: ${req.phone || 'N/A'}\nCategory: ${req.category}\nQuantity: ${req.quantity}\nBudget: ${req.budget}\nTimeline: ${req.timeline}\n\nDetails:\n${req.details}`,
        html: storeHtml
      },
      `custom-store:${req.requestNumber}`
    );
    console.log(`[EmailService] Custom order alert sent to ${storeEmail} for ${req.requestNumber}`);
  } catch (err: any) {
    console.error(`[EmailService] Failed custom order store email for ${req.requestNumber}:`, formatSmtpError(err, cfg));
  }

  if (isValidEmail(req.email)) {
    const customerHtml = `
      <div style="font-family:Arial,Helvetica,sans-serif;background:#f3ede3;padding:24px 16px;color:#1f1b18;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5ddd0;border-radius:4px;overflow:hidden;">
          <div style="background:#1f1b18;padding:24px 26px;color:#fbf8f3;">
            <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#c49b66;font-weight:700;">HELIORA &middot; Custom Order Received</div>
            <h1 style="margin:6px 0 4px;font-size:21px;font-weight:400;color:#ffffff;">Thank you, ${escapeHtml(req.name)}!</h1>
            <div style="font-size:12px;color:#c9c0b5;">Request Ref: <strong style="color:#fbf8f3;">${escapeHtml(req.requestNumber)}</strong></div>
          </div>
          <div style="padding:24px 26px;font-size:13px;line-height:1.6;color:#2b2622;">
            <p style="margin:0 0 14px;">We&rsquo;ve received your custom handmade request for <strong>${escapeHtml(req.category)}</strong> (Qty: ${req.quantity}). Our Jaipur team will review your details and reach out shortly with pricing, colors, and delivery timelines.</p>
            <div style="padding:14px;background:#fbf8f3;border:1px solid #e5ddd0;border-radius:4px;margin-bottom:16px;white-space:pre-wrap;">${escapeHtml(req.details)}</div>
            <p style="margin:0;font-size:12px;color:#6b6259;">Want to share reference photos? Simply reply to this email or message us on WhatsApp at <strong>+91 78788 94597</strong> mentioning <strong>${escapeHtml(req.requestNumber)}</strong>.</p>
          </div>
        </div>
      </div>
    `;
    try {
      await sendWithRetry(
        transporter,
        {
          from: cfg.from,
          to: req.email,
          replyTo: storeEmail,
          subject: `We received your Heliora custom order request (${req.requestNumber})`,
          text: `Hi ${req.name},\n\nWe received your custom handmade order request (${req.requestNumber}) for ${req.category} (Qty: ${req.quantity}).\n\nOur team will review it and get back to you with a quote and timeline.\nTo share photos, reply to ${storeEmail} or WhatsApp +91 78788 94597.\n\n— Team Heliora`,
          html: customerHtml
        },
        `custom-customer:${req.requestNumber}`
      );
      console.log(`[EmailService] Custom order confirmation sent to ${req.email} for ${req.requestNumber}`);
    } catch (err: any) {
      console.error(`[EmailService] Failed custom order customer email for ${req.requestNumber}:`, formatSmtpError(err, cfg));
    }
  }
}

// ── Return Order Emails ──────────────────────────────────────

export interface ReturnEmailItem {
  productName?: string;
  productId?: string;
  sku?: string;
  quantity?: number;
  priceUSD?: number;
  selectedOptions?: Record<string, any>;
}

export interface ReturnConfirmationEmailInput {
  returnNumber: string;
  orderNumber: string;
  currency: string;
  status: string;
  reason: string;
  notes?: string | null;
  requestedAt: string;
  items: ReturnEmailItem[];
  customer?: {
    id?: string | null;
    email?: string | null;
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  shippingAddress?: Record<string, any> | null;
}

export interface ReturnEmailDispatchResult {
  sent: boolean;
  storeEmailSent?: boolean;
  customerEmailSent?: boolean;
  recipient?: string | null;
  storeRecipient?: string;
  reason?: string;
}

function buildReturnItemsHtml(items: ReturnEmailItem[], currency: string) {
  return items
    .map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD || 0);
      const opts =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`)
              .join(' &middot; ')
          : '';
      return `
        <tr>
          <td style="padding:10px;border-bottom:1px solid #eceae3;font-size:13px;color:#141413;">
            <strong>${escapeHtml(item.productName || item.sku || item.productId || 'Item')}</strong>
            ${item.sku ? `<div style="font-size:11px;color:#6e6a63;margin-top:2px;">SKU: ${escapeHtml(item.sku)}</div>` : ''}
            ${opts ? `<div style="font-size:11px;color:#8a6f45;margin-top:2px;">${opts}</div>` : ''}
          </td>
          <td style="padding:10px;border-bottom:1px solid #eceae3;text-align:center;font-size:13px;color:#141413;">${qty}</td>
          <td style="padding:10px;border-bottom:1px solid #eceae3;text-align:right;font-size:13px;color:#141413;white-space:nowrap;">${escapeHtml(formatAmount(unitPrice * qty, currency))}</td>
        </tr>
      `;
    })
    .join('');
}

export async function sendReturnConfirmationEmail(
  input: ReturnConfirmationEmailInput
): Promise<ReturnEmailDispatchResult> {
  const cfg = getResolvedSmtpConfig();
  const storeEmail = cfg.notificationEmail;

  if (!cfg.user || !cfg.pass) {
    console.warn(`[EmailService] SMTP not configured; skipped return confirmation email for ${input.returnNumber}`);
    return {
      sent: false,
      storeEmailSent: false,
      customerEmailSent: false,
      reason: 'SMTP credentials not configured inside backend container'
    };
  }

  const transporter = getTransporter();
  const addr = input.shippingAddress ?? {};
  const accountFullName = [input.customer?.firstName, input.customer?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  const customerName = String(addr.fullName || addr.name || '').trim() || accountFullName || 'Valued Customer';
  const accountEmail = cleanEnvValue(String(input.customer?.email || ''));
  const shippingEmail = cleanEnvValue(String(addr.email || ''));
  const customerEmail =
    (shippingEmail && isValidEmail(shippingEmail) ? shippingEmail : '') ||
    (accountEmail && isValidEmail(accountEmail) ? accountEmail : '');
  const phone = String(addr.phone || '').trim() || 'Not provided';
  const street = String(addr.street || addr.line1 || '').trim();
  const city = String(addr.city || '').trim();
  const state = String(addr.state || '').trim();
  const postalCode = String(addr.postalCode || addr.postcode || '').trim();
  const country = String(addr.country || 'India').trim();
  const fullAddress = [street, city, state, postalCode, country].filter(Boolean).join(', ');
  const mapLat = typeof addr.latitude === 'number' && Number.isFinite(addr.latitude) ? addr.latitude : null;
  const mapLng = typeof addr.longitude === 'number' && Number.isFinite(addr.longitude) ? addr.longitude : null;
  const googleMapsUrl =
    String(addr.googleMapsUrl || '').trim() ||
    (mapLat !== null && mapLng !== null ? `https://www.google.com/maps?q=${mapLat},${mapLng}` : '');

  const requestedDate = formatIst(input.requestedAt);
  const itemsHtml = buildReturnItemsHtml(input.items, input.currency || 'INR');
  const itemsText = input.items
    .map((item) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      return `- ${item.productName || item.sku || item.productId || 'Item'} x${qty} (${formatAmount(Number(item.priceUSD || 0) * qty, input.currency || 'INR')})`;
    })
    .join('\n');

  const customerHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px 16px;color:#141413;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:4px;overflow:hidden;">
        <div style="background:#141413;padding:26px 28px;color:#f3f1ec;">
          <div style="font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:#c5a880;font-weight:700;">${escapeHtml(HELIORA_SELLER.brandName)} &middot; Return Confirmed</div>
          <h1 style="margin:8px 0 6px;font-size:22px;font-weight:400;color:#ffffff;">Your return has been confirmed</h1>
          <div style="font-size:12px;color:#c9c5bc;">Return Ref: <strong style="color:#f3f1ec;">${escapeHtml(input.returnNumber)}</strong> &middot; Order ${escapeHtml(input.orderNumber)}</div>
        </div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 16px;font-size:14px;color:#2b2926;">Hi ${escapeHtml(customerName)},</p>
          <div style="background:#f0fbf4;border:1px solid #bce5cc;border-radius:6px;padding:18px 20px;margin-bottom:22px;">
            <div style="font-size:14px;font-weight:700;color:#146c3b;margin-bottom:6px;">
              &#10003; Return Confirmed &mdash; Pickup Partner Will Contact You in 4 to 5 Days
            </div>
            <div style="font-size:13px;color:#2c5e41;line-height:1.55;">
              Your return request for order <strong>${escapeHtml(input.orderNumber)}</strong> has been confirmed. Our delivery partner will contact you in the next <strong>4 to 5 days</strong> to schedule pickup from your address. Please keep the item(s) unused and securely packed in their original packaging.
            </div>
          </div>

          <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 10px;">Items Being Returned</h2>
          <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
            <thead>
              <tr style="background:#faf9f6;text-align:left;">
                <th style="padding:8px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;color:#46433e;">Item</th>
                <th style="padding:8px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;color:#46433e;text-align:center;">Qty</th>
                <th style="padding:8px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;color:#46433e;text-align:right;">Value</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>

          <div style="background:#faf9f6;border:1px solid #eceae3;padding:14px 16px;font-size:12px;line-height:1.6;color:#2b2926;margin-bottom:18px;">
            <div><strong>Reason:</strong> ${escapeHtml(input.reason)}</div>
            ${input.notes ? `<div><strong>Notes:</strong> ${escapeHtml(input.notes)}</div>` : ''}
            <div><strong>Pickup Address:</strong> ${escapeHtml(fullAddress || 'Not provided')}</div>
            <div><strong>Contact Phone:</strong> ${escapeHtml(phone)}</div>
            <div><strong>Requested On:</strong> ${escapeHtml(requestedDate)}</div>
          </div>

          <p style="margin:0 0 18px;font-size:12px;color:#6e6a63;line-height:1.6;">
            We will send you email updates as your return progresses through pickup, inspection, and refund.
          </p>

          <div style="text-align:center;margin:22px 0;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/account?tab=orders" style="display:inline-block;background:#141413;color:#f3f1ec;text-decoration:none;padding:11px 26px;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;border-radius:4px;">
              View My Orders
            </a>
          </div>

          <div style="border-top:1px solid #e6e4dd;padding-top:14px;font-size:11px;color:#6e6a63;text-align:center;line-height:1.6;">
            Questions? Reply to this email or write to <a href="mailto:${escapeHtml(storeEmail)}" style="color:#8a6f45;font-weight:600;">${escapeHtml(storeEmail)}</a><br/>
            <strong>${escapeHtml(HELIORA_SELLER.legalName)}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  const customerText = [
    `Hi ${customerName},`,
    '',
    `Your return request (${input.returnNumber}) for order ${input.orderNumber} has been CONFIRMED.`,
    '',
    'PICKUP TIMELINE: Our delivery partner will contact you in the next 4 to 5 days to arrange pickup.',
    'Please keep the item(s) unused and securely packed in their original packaging.',
    '',
    'ITEMS BEING RETURNED:',
    itemsText,
    '',
    `Reason: ${input.reason}`,
    ...(input.notes ? [`Notes: ${input.notes}`] : []),
    `Pickup Address: ${fullAddress || 'Not provided'}`,
    `Phone: ${phone}`,
    '',
    `We will email you updates regarding your return status.`,
    `Need help? Reply to ${storeEmail}`,
    `— Team ${HELIORA_SELLER.brandName}`
  ].join('\n');

  const storeHtml = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px 16px;color:#141413;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:4px;overflow:hidden;">
        <div style="background:#141413;padding:22px 26px;color:#f3f1ec;">
          <div style="font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#c5a880;font-weight:700;">${escapeHtml(HELIORA_SELLER.legalName)} &middot; Return Request Confirmed</div>
          <h1 style="margin:6px 0 2px;font-size:20px;font-weight:600;color:#ffffff;">${escapeHtml(input.returnNumber)} (Order ${escapeHtml(input.orderNumber)})</h1>
          <div style="font-size:12px;color:#c9c5bc;">Submitted ${escapeHtml(requestedDate)}</div>
        </div>
        <div style="padding:22px 26px;">
          <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
            ${detailRow('Customer Name', `<strong>${escapeHtml(customerName)}</strong>`)}
            ${detailRow('Customer Email', customerEmail ? `<a href="mailto:${escapeHtml(customerEmail)}" style="color:#141413;">${escapeHtml(customerEmail)}</a>` : 'Not provided')}
            ${detailRow('Phone', phone !== 'Not provided' ? `<a href="tel:${escapeHtml(phone)}" style="color:#141413;">${escapeHtml(phone)}</a>` : 'Not provided')}
            ${detailRow('Pickup Address', escapeHtml(fullAddress || 'Not provided'))}
            ${googleMapsUrl ? detailRow('Google Maps Pin', `<a href="${escapeHtml(googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="color:#146c3b;font-weight:700;">Open Pickup Location in Google Maps</a>`) : ''}
            ${detailRow('Reason', escapeHtml(input.reason))}
            ${input.notes ? detailRow('Customer Notes', escapeHtml(input.notes)) : ''}
            ${detailRow('Status', escapeHtml(input.status), false, '#146c3b')}
          </table>
          <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
            <thead>
              <tr style="background:#faf9f6;text-align:left;">
                <th style="padding:8px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;color:#46433e;">Item</th>
                <th style="padding:8px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;color:#46433e;text-align:center;">Qty</th>
                <th style="padding:8px 10px;border-top:1px solid #d0cec8;border-bottom:1px solid #d0cec8;font-size:11px;text-transform:uppercase;color:#46433e;text-align:right;">Value</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>
          <div style="text-align:center;margin-top:20px;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/admin?tab=returns" style="display:inline-block;background:#141413;color:#f3f1ec;text-decoration:none;padding:11px 24px;font-size:12px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;border-radius:4px;">
              Manage Return in Admin
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  let customerEmailSent = false;
  let storeEmailSent = false;
  const errors: string[] = [];

  try {
    await sendWithRetry(
      transporter,
      {
        from: cfg.from,
        to: storeEmail,
        replyTo: customerEmail || undefined,
        subject: `Return Confirmed: ${input.returnNumber} (Order ${input.orderNumber}) — ${customerName}`,
        text: `RETURN CONFIRMED ${input.returnNumber}\nOrder: ${input.orderNumber}\nCustomer: ${customerName} (${customerEmail || 'N/A'}, ${phone})\nPickup Address: ${fullAddress}\n${googleMapsUrl ? `Google Maps: ${googleMapsUrl}\n` : ''}Reason: ${input.reason}\n${input.notes ? `Notes: ${input.notes}\n` : ''}\nItems:\n${itemsText}`,
        html: storeHtml
      },
      `return-store:${input.returnNumber}`
    );
    storeEmailSent = true;
  } catch (err: any) {
    errors.push(`Store email: ${formatSmtpError(err, cfg)}`);
    console.error(`[EmailService] Failed return store email for ${input.returnNumber}:`, formatSmtpError(err, cfg));
  }

  if (customerEmail) {
    try {
      await sendWithRetry(
        transporter,
        {
          from: cfg.from,
          to: customerEmail,
          replyTo: storeEmail,
          subject: `Return Confirmed: ${input.returnNumber} — Pickup Partner Will Contact You in 4–5 Days | Heliora`,
          text: customerText,
          html: customerHtml
        },
        `return-customer:${input.returnNumber}`
      );
      customerEmailSent = true;
    } catch (err: any) {
      errors.push(`Customer email: ${formatSmtpError(err, cfg)}`);
      console.error(`[EmailService] Failed return customer email for ${input.returnNumber}:`, formatSmtpError(err, cfg));
    }
  } else {
    errors.push('No valid customer email found on order');
  }

  return {
    sent: customerEmailSent || storeEmailSent,
    storeEmailSent,
    customerEmailSent,
    recipient: customerEmail || null,
    storeRecipient: storeEmail,
    ...(errors.length > 0 ? { reason: errors.join(' | ') } : {})
  };
}

export interface ReturnUpdateEmailInput {
  returnNumber: string;
  orderNumber: string;
  status: string;
  subject: string;
  message: string;
  customerEmail: string;
  customerName: string;
  items: ReturnEmailItem[];
  currency: string;
}

export async function sendReturnUpdateEmail(
  input: ReturnUpdateEmailInput
): Promise<ReturnEmailDispatchResult> {
  const cfg = getResolvedSmtpConfig();
  const storeEmail = cfg.notificationEmail;

  if (!cfg.user || !cfg.pass) {
    return {
      sent: false,
      customerEmailSent: false,
      recipient: input.customerEmail,
      reason: 'SMTP credentials not configured inside backend container'
    };
  }

  if (!isValidEmail(input.customerEmail)) {
    return {
      sent: false,
      customerEmailSent: false,
      recipient: input.customerEmail,
      reason: `Invalid customer email address: ${input.customerEmail}`
    };
  }

  const transporter = getTransporter();
  const itemsHtml = buildReturnItemsHtml(input.items, input.currency || 'INR');
  const statusLabel = input.status.replace(/_/g, ' ');
  const messageHtml = escapeHtml(input.message).replace(/\r?\n/g, '<br/>');

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px 16px;color:#141413;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:4px;overflow:hidden;">
        <div style="background:#141413;padding:24px 28px;color:#f3f1ec;">
          <div style="font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:#c5a880;font-weight:700;">${escapeHtml(HELIORA_SELLER.brandName)} &middot; Return Update</div>
          <h1 style="margin:6px 0 4px;font-size:21px;font-weight:400;color:#ffffff;">${escapeHtml(input.returnNumber)} &mdash; ${escapeHtml(statusLabel)}</h1>
          <div style="font-size:12px;color:#c9c5bc;">Order ${escapeHtml(input.orderNumber)}</div>
        </div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 14px;font-size:14px;color:#2b2926;">Hi ${escapeHtml(input.customerName || 'Valued Customer')},</p>
          <div style="background:#faf9f6;border-left:3px solid #c5a880;padding:16px 18px;font-size:13px;line-height:1.65;color:#2b2926;margin-bottom:20px;">
            ${messageHtml}
          </div>
          <div style="margin-bottom:14px;font-size:12px;color:#46433e;">
            <strong>Current Return Status:</strong> <span style="color:#146c3b;font-weight:700;">${escapeHtml(statusLabel)}</span>
          </div>
          ${input.items.length > 0 ? `
            <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 8px;">Return Items</h2>
            <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
              <tbody>${itemsHtml}</tbody>
            </table>
          ` : ''}
          <div style="text-align:center;margin:22px 0;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/account?tab=orders" style="display:inline-block;background:#141413;color:#f3f1ec;text-decoration:none;padding:11px 26px;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;border-radius:4px;">
              View My Orders
            </a>
          </div>
          <div style="border-top:1px solid #e6e4dd;padding-top:14px;font-size:11px;color:#6e6a63;text-align:center;line-height:1.6;">
            Need help? Reply to this email or write to <a href="mailto:${escapeHtml(storeEmail)}" style="color:#8a6f45;font-weight:600;">${escapeHtml(storeEmail)}</a><br/>
            <strong>${escapeHtml(HELIORA_SELLER.legalName)}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  try {
    await sendWithRetry(
      transporter,
      {
        from: cfg.from,
        to: input.customerEmail,
        replyTo: storeEmail,
        subject: input.subject,
        text: `Hi ${input.customerName || 'Valued Customer'},\n\nReturn Update for ${input.returnNumber} (Order ${input.orderNumber})\nStatus: ${statusLabel}\n\n${input.message}\n\nNeed help? Reply to ${storeEmail}\n— Team ${HELIORA_SELLER.brandName}`,
        html
      },
      `return-update:${input.returnNumber}`
    );
    return {
      sent: true,
      customerEmailSent: true,
      recipient: input.customerEmail
    };
  } catch (err: any) {
    const reason = formatSmtpError(err, cfg);
    console.error(`[EmailService] Failed return update email for ${input.returnNumber}:`, reason);
    return {
      sent: false,
      customerEmailSent: false,
      recipient: input.customerEmail,
      reason
    };
  }
}

export interface CustomerOrderEmailInput {
  orderNumber: string;
  subject: string;
  message: string;
  customerEmail: string;
  customerName: string;
  items?: ReturnEmailItem[];
  currency?: string;
}

export async function sendCustomerOrderUpdateEmail(
  input: CustomerOrderEmailInput
): Promise<ReturnEmailDispatchResult> {
  const cfg = getResolvedSmtpConfig();
  const storeEmail = cfg.notificationEmail;

  if (!cfg.user || !cfg.pass) {
    return {
      sent: false,
      customerEmailSent: false,
      recipient: input.customerEmail,
      reason: 'SMTP credentials not configured inside backend container'
    };
  }

  if (!isValidEmail(input.customerEmail)) {
    return {
      sent: false,
      customerEmailSent: false,
      recipient: input.customerEmail,
      reason: `Invalid customer email address: ${input.customerEmail}`
    };
  }

  const transporter = getTransporter();
  const items = Array.isArray(input.items) ? input.items : [];
  const itemsHtml = items.length > 0 ? buildReturnItemsHtml(items, input.currency || 'INR') : '';
  const messageHtml = escapeHtml(input.message).replace(/\r?\n/g, '<br/>');

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f3f1ec;padding:24px 16px;color:#141413;">
      <div style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e6e4dd;border-radius:4px;overflow:hidden;">
        <div style="background:#141413;padding:24px 28px;color:#f3f1ec;">
          <div style="font-size:10px;letter-spacing:2.2px;text-transform:uppercase;color:#c5a880;font-weight:700;">${escapeHtml(HELIORA_SELLER.brandName)} &middot; Order Update</div>
          <h1 style="margin:6px 0 4px;font-size:21px;font-weight:400;color:#ffffff;">${escapeHtml(input.subject)}</h1>
          <div style="font-size:12px;color:#c9c5bc;">Order ${escapeHtml(input.orderNumber)}</div>
        </div>
        <div style="padding:26px 28px;">
          <p style="margin:0 0 14px;font-size:14px;color:#2b2926;">Hi ${escapeHtml(input.customerName || 'Valued Customer')},</p>
          <div style="background:#faf9f6;border-left:3px solid #c5a880;padding:16px 18px;font-size:13px;line-height:1.65;color:#2b2926;margin-bottom:20px;">
            ${messageHtml}
          </div>
          ${itemsHtml ? `
            <h2 style="font-size:11px;text-transform:uppercase;letter-spacing:1.4px;color:#8a6f45;margin:0 0 8px;">Order Items</h2>
            <table style="width:100%;border-collapse:collapse;margin-bottom:18px;">
              <tbody>${itemsHtml}</tbody>
            </table>
          ` : ''}
          <div style="text-align:center;margin:22px 0;">
            <a href="https://${escapeHtml(HELIORA_SELLER.website)}/account?tab=orders" style="display:inline-block;background:#141413;color:#f3f1ec;text-decoration:none;padding:11px 26px;font-size:12px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;border-radius:4px;">
              View My Order
            </a>
          </div>
          <div style="border-top:1px solid #e6e4dd;padding-top:14px;font-size:11px;color:#6e6a63;text-align:center;line-height:1.6;">
            Need help? Reply to this email or write to <a href="mailto:${escapeHtml(storeEmail)}" style="color:#8a6f45;font-weight:600;">${escapeHtml(storeEmail)}</a><br/>
            <strong>${escapeHtml(HELIORA_SELLER.legalName)}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  try {
    await sendWithRetry(
      transporter,
      {
        from: cfg.from,
        to: input.customerEmail,
        replyTo: storeEmail,
        subject: input.subject,
        text: `Hi ${input.customerName || 'Valued Customer'},\n\nUpdate regarding your order ${input.orderNumber}:\n\n${input.message}\n\nView your order: https://${HELIORA_SELLER.website}/account?tab=orders\nNeed help? Reply to ${storeEmail}\n— Team ${HELIORA_SELLER.brandName}`,
        html
      },
      `order-custom-email:${input.orderNumber}`
    );
    return {
      sent: true,
      customerEmailSent: true,
      recipient: input.customerEmail
    };
  } catch (err: any) {
    const reason = formatSmtpError(err, cfg);
    console.error(`[EmailService] Failed custom order email for ${input.orderNumber}:`, reason);
    return {
      sent: false,
      customerEmailSent: false,
      recipient: input.customerEmail,
      reason
    };
  }
}
