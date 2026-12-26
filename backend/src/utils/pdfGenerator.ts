import PDFDocument from 'pdfkit';

export interface InvoicePdfInput {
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

function formatPdfMoney(amount: number, currency: string): string {
  const code = (currency || 'INR').toUpperCase();
  const formatted = Number(amount || 0).toLocaleString(code === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return code === 'INR' ? `Rs. ${formatted}` : `${code} ${formatted}`;
}

export const generateCertificatePdf = async (_certificate: Record<string, unknown>): Promise<Buffer> => {
  throw new Error('PDF certificate generation is not configured yet');
};

/**
 * Generates a branded PDF invoice for a confirmed Heliora order.
 */
export async function generateOrderInvoicePdf(order: InvoicePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;

    const addr = order.shippingAddress ?? {};
    const customerName =
      addr.fullName ||
      addr.name ||
      [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ') ||
      'Customer';
    const customerEmail = addr.email || order.customer?.email || 'Not provided';
    const customerPhone = addr.phone || 'Not provided';
    const street = addr.street || addr.line1 || '';
    const cityStatePin = [
      addr.city,
      addr.state,
      addr.postalCode || addr.postcode
    ]
      .filter(Boolean)
      .join(', ');
    const country = addr.country || 'India';
    const placedDate = new Date(order.placedAt).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata'
    });

    // ── Header Banner ────────────────────────────────────────
    doc.rect(0, 0, doc.page.width, 96).fill('#141413');
    doc
      .fillColor('#F3F1EC')
      .font('Helvetica-Bold')
      .fontSize(24)
      .text('HELIORA', left, 28, { continued: false });
    doc
      .fillColor('#C5A880')
      .font('Helvetica')
      .fontSize(8.5)
      .text('HANDMADE GOODS & CURATED FINDS  |  HELIORAELAN.IN', left, 58);

    doc
      .fillColor('#C5A880')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('INVOICE', right - 180, 28, { width: 180, align: 'right' });
    doc
      .fillColor('#E6E4DD')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Invoice No: INV-${order.orderNumber}`, right - 220, 48, { width: 220, align: 'right' });
    doc.text(`Date: ${placedDate} IST`, right - 220, 61, { width: 220, align: 'right' });

    // ── Customer & Order Details ─────────────────────────────
    let y = 120;
    const colWidth = pageWidth / 2 - 12;

    doc.fillColor('#8A6F45').font('Helvetica-Bold').fontSize(8).text('BILLED & SHIPPED TO', left, y);
    doc.text('ORDER & PAYMENT SUMMARY', left + colWidth + 24, y);
    y += 14;

    doc.fillColor('#141413').font('Helvetica-Bold').fontSize(10).text(customerName, left, y, { width: colWidth });
    let leftY = doc.y + 3;
    doc.font('Helvetica').fontSize(9).fillColor('#46433E');
    if (street) {
      doc.text(street, left, leftY, { width: colWidth });
      leftY = doc.y + 2;
    }
    if (cityStatePin) {
      doc.text(cityStatePin, left, leftY, { width: colWidth });
      leftY = doc.y + 2;
    }
    doc.text(country, left, leftY, { width: colWidth });
    leftY = doc.y + 4;
    doc.text(`Phone: ${customerPhone}`, left, leftY, { width: colWidth });
    leftY = doc.y + 2;
    doc.text(`Email: ${customerEmail}`, left, leftY, { width: colWidth });
    leftY = doc.y;

    const rx = left + colWidth + 24;
    let rightY = y;
    const metaRows: [string, string][] = [
      ['Order Number', order.orderNumber],
      ['Order Status', order.orderStatus || 'PLACED'],
      ['Payment Status', order.paymentStatus || 'CAPTURED'],
      ['Payment Method', order.paymentMethod || 'RAZORPAY'],
      ['Razorpay Payment ID', order.razorpayPaymentId || 'N/A'],
      ['Razorpay Order ID', order.razorpayOrderId || 'N/A'],
      ['Estimated Delivery', '5 to 7 Business Days']
    ];
    for (const [label, val] of metaRows) {
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#6E6A63').text(`${label}: `, rx, rightY, { continued: true, width: colWidth });
      doc.font('Helvetica').fillColor('#141413').text(String(val), { width: colWidth });
      rightY = doc.y + 2;
    }

    y = Math.max(leftY, rightY) + 22;

    // ── Estimated Delivery Highlight Bar ─────────────────────
    doc.roundedRect(left, y, pageWidth, 30, 4).fillAndStroke('#F0FBF4', '#BCE5CC');
    doc
      .fillColor('#146C3B')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(
        'Estimated Delivery: Your order is confirmed and will be delivered within 5 to 7 business days.',
        left + 12,
        y + 10,
        { width: pageWidth - 24, align: 'center' }
      );
    y += 46;

    // ── Line Items Table ─────────────────────────────────────
    const colNo = left;
    const colDesc = left + 28;
    const colQty = right - 190;
    const colUnit = right - 140;
    const colTotal = right - 74;

    doc.rect(left, y, pageWidth, 24).fill('#FAF9F6');
    doc.moveTo(left, y).lineTo(right, y).strokeColor('#D0CEC8').lineWidth(0.75).stroke();
    doc.moveTo(left, y + 24).lineTo(right, y + 24).strokeColor('#D0CEC8').lineWidth(0.75).stroke();

    doc.fillColor('#141413').font('Helvetica-Bold').fontSize(8);
    doc.text('#', colNo + 6, y + 8, { width: 20 });
    doc.text('ITEM DESCRIPTION', colDesc, y + 8, { width: colQty - colDesc - 8 });
    doc.text('QTY', colQty, y + 8, { width: 42, align: 'center' });
    doc.text('UNIT PRICE', colUnit, y + 8, { width: 64, align: 'right' });
    doc.text('AMOUNT', colTotal, y + 8, { width: 70, align: 'right' });
    y += 30;

    let subtotal = 0;
    order.items.forEach((item, index) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD ?? item.unitPrice ?? 0);
      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;

      const optionsText =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${k}: ${v}`)
              .join('  |  ')
          : '';

      const descWidth = colQty - colDesc - 8;
      const startY = y;

      doc.fillColor('#6E6A63').font('Helvetica').fontSize(8.5).text(String(index + 1), colNo + 6, startY, { width: 20 });
      doc.fillColor('#141413').font('Helvetica-Bold').fontSize(9).text(String(item.productName || item.sku || item.productId), colDesc, startY, { width: descWidth });
      let descY = doc.y + 2;
      doc.fillColor('#6E6A63').font('Helvetica').fontSize(7.5).text(`SKU: ${item.sku || 'N/A'}`, colDesc, descY, { width: descWidth });
      descY = doc.y + 1;
      if (optionsText) {
        doc.fillColor('#8A6F45').text(optionsText, colDesc, descY, { width: descWidth });
        descY = doc.y + 1;
      }
      if (item.engraving) {
        doc.fillColor('#6E6A63').font('Helvetica-Oblique').text(`Note: "${item.engraving}"`, colDesc, descY, { width: descWidth });
        descY = doc.y + 1;
      }

      doc.fillColor('#141413').font('Helvetica').fontSize(8.5);
      doc.text(String(qty), colQty, startY, { width: 42, align: 'center' });
      doc.text(formatPdfMoney(unitPrice, order.currency), colUnit, startY, { width: 64, align: 'right' });
      doc.font('Helvetica-Bold').text(formatPdfMoney(lineTotal, order.currency), colTotal, startY, { width: 70, align: 'right' });

      y = Math.max(descY + 8, startY + 26);
      doc.moveTo(left, y).lineTo(right, y).strokeColor('#E6E4DD').lineWidth(0.5).stroke();
      y += 10;

      if (y > doc.page.height - 170) {
        doc.addPage();
        y = 48;
      }
    });

    // ── Totals Box ───────────────────────────────────────────
    y += 6;
    const totalsX = right - 220;
    const totalsValX = right - 98;

    doc.font('Helvetica').fontSize(9).fillColor('#6E6A63');
    doc.text('Subtotal', totalsX, y, { width: 115, align: 'right' });
    doc.fillColor('#141413').text(formatPdfMoney(subtotal, order.currency), totalsValX, y, { width: 94, align: 'right' });
    y += 18;

    doc.fillColor('#6E6A63').text('Shipping & Packaging', totalsX, y, { width: 115, align: 'right' });
    doc.fillColor('#157A43').font('Helvetica-Bold').text('FREE', totalsValX, y, { width: 94, align: 'right' });
    y += 22;

    doc.rect(totalsX, y, 220, 30).fill('#141413');
    doc.fillColor('#C5A880').font('Helvetica-Bold').fontSize(9.5).text('TOTAL PAID', totalsX + 12, y + 10, { width: 100 });
    doc.fillColor('#F3F1EC').font('Helvetica-Bold').fontSize(11).text(formatPdfMoney(order.totalAmount, order.currency), totalsValX - 6, y + 9, { width: 100, align: 'right' });
    y += 46;

    // ── Order Notes ──────────────────────────────────────────
    if (order.orderNotes) {
      doc.roundedRect(left, y, pageWidth, 40, 3).fillAndStroke('#FAF9F6', '#E6E4DD');
      doc.fillColor('#8A6F45').font('Helvetica-Bold').fontSize(8).text('ORDER NOTES', left + 10, y + 8);
      doc.fillColor('#46433E').font('Helvetica').fontSize(8.5).text(order.orderNotes, left + 10, y + 20, { width: pageWidth - 20 });
      y += 54;
    }

    // ── Footer ───────────────────────────────────────────────
    const footerY = Math.max(y + 16, doc.page.height - 96);
    doc.moveTo(left, footerY).lineTo(right, footerY).strokeColor('#E6E4DD').lineWidth(0.75).stroke();
    doc
      .fillColor('#141413')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('Thank you for shopping handmade with Heliora!', left, footerY + 12, { width: pageWidth, align: 'center' });
    doc
      .fillColor('#6E6A63')
      .font('Helvetica')
      .fontSize(8)
      .text(
        'Questions about your order? Reply to Helioraelan.pvt.ltd@gmail.com  |  Track orders at https://helioraelan.in/account?tab=orders',
        left,
        footerY + 26,
        { width: pageWidth, align: 'center' }
      );
    doc
      .fillColor('#9B968D')
      .fontSize(7.5)
      .text('This is a computer-generated invoice and does not require a physical signature.', left, footerY + 40, { width: pageWidth, align: 'center' });

    doc.end();
  });
}
