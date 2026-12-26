import PDFDocument from 'pdfkit';

export const HELIORA_SELLER = {
  brandName: 'HELIORA',
  legalName: 'HELIORA ELAN PRIVATE LIMITED',
  addressLine1: 'Khasra No. 5437/1614, Chhapolo Ki Dhani Kasba',
  addressLine2: 'Jaipur, Rajasthan - 302029, India',
  state: 'Rajasthan',
  stateCode: '08',
  gstin: '08AAICH6218G1ZJ',
  pan: 'AAICH6218G',
  email: 'Helioraelan.pvt.ltd@gmail.com',
  website: 'helioraelan.in',
  gstRatePercent: 18
} as const;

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

export function round2(value: number): number {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

function formatPdfMoney(amount: number, currency: string): string {
  const code = (currency || 'INR').toUpperCase();
  const formatted = round2(amount).toLocaleString(code === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return code === 'INR' ? `Rs. ${formatted}` : `${code} ${formatted}`;
}

export function isIntraStateSupply(state?: string | null, postalCode?: string | null): boolean {
  const normalizedState = String(state || '').trim().toLowerCase();
  if (normalizedState) {
    return normalizedState === 'rajasthan' || normalizedState === 'rj' || normalizedState === 'in-rj';
  }
  const pin = String(postalCode || '').trim();
  return /^(30|31|32|33|34)\d{4}$/.test(pin);
}

export function resolveHsnCode(item: any): string | null {
  const explicit = String(item?.hsnCode || item?.hsn || '').trim();
  if (explicit) return explicit;
  const label = `${item?.productName || ''} ${item?.sku || ''}`.toLowerCase();
  // HSN 9503 applies to soft toys, dolls, amigurumi, plush & toy keychains (per Flipkart Tax Invoice)
  if (/\b(soft\s*toy|toy|doll|bunny|teddy|amigurumi|plush|keychain)\b/i.test(label)) {
    return '9503';
  }
  return null;
}

export function computeGstBreakdown(totalAmount: number, currency: string, state?: string | null, postalCode?: string | null) {
  const isInr = (currency || 'INR').toUpperCase() === 'INR';
  const gstRate = isInr ? HELIORA_SELLER.gstRatePercent : 0;
  const intraState = isInr && isIntraStateSupply(state, postalCode);
  const gross = round2(totalAmount);
  const taxableValue = isInr ? round2(gross / (1 + gstRate / 100)) : gross;
  const taxTotal = isInr ? round2(gross - taxableValue) : 0;
  const cgst = intraState ? round2(taxTotal / 2) : 0;
  const sgst = intraState ? round2(taxTotal - cgst) : 0;
  const igst = !intraState && isInr ? taxTotal : 0;
  return {
    isInr,
    gstRate,
    intraState,
    placeOfSupply: state || (intraState ? 'Rajasthan' : 'India'),
    taxTypeLabel: isInr ? (intraState ? 'CGST 9% + SGST 9%' : `IGST ${gstRate}%`) : 'N/A',
    gross,
    taxableValue,
    taxTotal,
    cgst,
    sgst,
    igst
  };
}

function drawLabeledRow(
  doc: PDFKit.PDFDocument,
  label: string,
  value: string,
  x: number,
  y: number,
  width: number
): number {
  doc
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .fillColor('#6E6A63')
    .text(`${label}: `, x, y, { continued: true, width });
  doc.font('Helvetica').fillColor('#141413').text(value, { width });
  return doc.y + 2;
}

export const generateCertificatePdf = async (_certificate: Record<string, unknown>): Promise<Buffer> => {
  throw new Error('PDF certificate generation is not configured yet');
};

/**
 * Generates a branded GST-compliant A4 Tax Invoice PDF for a confirmed Heliora order.
 * Prices on storefront are treated as GST-inclusive (18% default).
 * Intra-state orders (Rajasthan / 08) split GST into CGST 9% + SGST 9%;
 * inter-state orders charge IGST 18%.
 */
export async function generateOrderInvoicePdf(order: InvoicePdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];

    doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const left = doc.page.margins.left;
    const right = doc.page.width - doc.page.margins.right;

    const currency = (order.currency || 'INR').toUpperCase();
    const isInr = currency === 'INR';
    const gstRate = isInr ? HELIORA_SELLER.gstRatePercent : 0;

    const addr = order.shippingAddress ?? {};
    const customerName =
      addr.fullName ||
      addr.name ||
      [order.customer?.firstName, order.customer?.lastName].filter(Boolean).join(' ') ||
      'Customer';
    const customerEmail = addr.email || order.customer?.email || 'Not provided';
    const customerPhone = addr.phone || 'Not provided';
    const street = addr.street || addr.line1 || '';
    const city = addr.city || '';
    const state = addr.state || '';
    const postalCode = addr.postalCode || addr.postcode || '';
    const country = addr.country || 'India';
    const cityStatePin = [city, state, postalCode].filter(Boolean).join(', ');

    const intraState = isInr && isIntraStateSupply(state, postalCode);
    const placeOfSupply = state || (intraState ? 'Rajasthan' : country || 'India');

    const placedDate = new Date(order.placedAt).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Kolkata'
    });

    // ── Header Banner ────────────────────────────────────────
    doc.rect(0, 0, doc.page.width, 94).fill('#141413');
    doc
      .fillColor('#F3F1EC')
      .font('Helvetica-Bold')
      .fontSize(24)
      .text(HELIORA_SELLER.brandName, left, 24);
    doc
      .fillColor('#C5A880')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(HELIORA_SELLER.legalName, left, 53);
    doc
      .fillColor('#C9C5BC')
      .font('Helvetica')
      .fontSize(7.5)
      .text(`GSTIN: ${HELIORA_SELLER.gstin}  |  PAN: ${HELIORA_SELLER.pan}  |  ${HELIORA_SELLER.website}`, left, 65);

    doc
      .fillColor('#C5A880')
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('TAX INVOICE', right - 200, 24, { width: 200, align: 'right' });
    doc
      .fillColor('#E6E4DD')
      .font('Helvetica')
      .fontSize(8)
      .text(`Invoice No: INV-${order.orderNumber}`, right - 240, 46, { width: 240, align: 'right' });
    doc.text(`Order No: ${order.orderNumber}`, right - 240, 58, { width: 240, align: 'right' });
    doc.text(`Date: ${placedDate} IST`, right - 240, 70, { width: 240, align: 'right' });

    // ── Seller & Buyer Grid ──────────────────────────────────
    let y = 112;
    const colGap = 20;
    const colWidth = (pageWidth - colGap) / 2;
    const rightColX = left + colWidth + colGap;

    doc.fillColor('#8A6F45').font('Helvetica-Bold').fontSize(7.5).text('SOLD BY', left, y);
    doc.text('BILLED & SHIPPED TO', rightColX, y);
    y += 12;

    // Left: Seller details
    doc
      .fillColor('#141413')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(HELIORA_SELLER.legalName, left, y, { width: colWidth });
    let leftY = doc.y + 2;
    doc.font('Helvetica').fontSize(8).fillColor('#46433E');
    doc.text(HELIORA_SELLER.addressLine1, left, leftY, { width: colWidth });
    leftY = doc.y + 1;
    doc.text(HELIORA_SELLER.addressLine2, left, leftY, { width: colWidth });
    leftY = doc.y + 3;
    leftY = drawLabeledRow(doc, 'GSTIN', HELIORA_SELLER.gstin, left, leftY, colWidth);
    leftY = drawLabeledRow(doc, 'PAN', HELIORA_SELLER.pan, left, leftY, colWidth);
    leftY = drawLabeledRow(doc, 'State', `${HELIORA_SELLER.state} (Code ${HELIORA_SELLER.stateCode})`, left, leftY, colWidth);
    leftY = drawLabeledRow(doc, 'Support', HELIORA_SELLER.email, left, leftY, colWidth);

    // Right: Buyer details
    doc
      .fillColor('#141413')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(customerName, rightColX, y, { width: colWidth });
    let rightY = doc.y + 2;
    doc.font('Helvetica').fontSize(8).fillColor('#46433E');
    if (street) {
      doc.text(street, rightColX, rightY, { width: colWidth });
      rightY = doc.y + 1;
    }
    if (cityStatePin) {
      doc.text(cityStatePin, rightColX, rightY, { width: colWidth });
      rightY = doc.y + 1;
    }
    doc.text(country, rightColX, rightY, { width: colWidth });
    rightY = doc.y + 3;
    rightY = drawLabeledRow(doc, 'Phone', String(customerPhone), rightColX, rightY, colWidth);
    rightY = drawLabeledRow(doc, 'Email', String(customerEmail), rightColX, rightY, colWidth);
    rightY = drawLabeledRow(doc, 'Place of Supply', String(placeOfSupply), rightColX, rightY, colWidth);

    y = Math.max(leftY, rightY) + 12;

    // ── Payment & Order Meta Strip ───────────────────────────
    doc.roundedRect(left, y, pageWidth, 42, 3).fillAndStroke('#FAF9F6', '#E6E4DD');
    const stripColW = pageWidth / 4;
    const stripItems: [string, string][] = [
      ['PAYMENT STATUS', `${order.paymentStatus || 'CAPTURED'} (${order.paymentMethod || 'RAZORPAY'})`],
      ['RAZORPAY PAYMENT ID', String(order.razorpayPaymentId || 'N/A')],
      ['RAZORPAY ORDER ID', String(order.razorpayOrderId || 'N/A')],
      ['TAX TYPE', isInr ? (intraState ? 'CGST 9% + SGST 9%' : 'IGST 18%') : 'N/A']
    ];
    stripItems.forEach(([label, value], idx) => {
      const sx = left + idx * stripColW + 8;
      doc
        .fillColor('#8A6F45')
        .font('Helvetica-Bold')
        .fontSize(6.5)
        .text(label, sx, y + 9, { width: stripColW - 14 });
      doc
        .fillColor('#141413')
        .font('Helvetica')
        .fontSize(7.5)
        .text(value, sx, y + 20, { width: stripColW - 14 });
    });
    y += 52;

    // ── Estimated Delivery Highlight Bar ─────────────────────
    doc.roundedRect(left, y, pageWidth, 26, 4).fillAndStroke('#F0FBF4', '#BCE5CC');
    doc
      .fillColor('#146C3B')
      .font('Helvetica-Bold')
      .fontSize(8.5)
      .text(
        'Estimated Delivery: Your order is confirmed and will be delivered within 5 to 7 business days.',
        left + 10,
        y + 8,
        { width: pageWidth - 20, align: 'center' }
      );
    y += 38;

    // ── Tax Line Items Table ─────────────────────────────────
    // Total pageWidth on A4 with 40pt margins = 515.28pt
    const colNo = left;              // 22pt
    const colDesc = left + 22;       // 203pt
    const colQty = left + 225;       // 34pt
    const colGross = left + 259;     // 64pt
    const colTaxable = left + 323;   // 64pt
    const colGst = left + 387;       // 62pt
    const colTotal = left + 449;     // 66pt (ends at ~right)

    doc.rect(left, y, pageWidth, 24).fill('#FAF9F6');
    doc.moveTo(left, y).lineTo(right, y).strokeColor('#D0CEC8').lineWidth(0.75).stroke();
    doc.moveTo(left, y + 24).lineTo(right, y + 24).strokeColor('#D0CEC8').lineWidth(0.75).stroke();

    const gstHeader = isInr ? (intraState ? 'CGST+SGST' : `IGST ${gstRate}%`) : 'TAX';
    doc.fillColor('#141413').font('Helvetica-Bold').fontSize(7);
    doc.text('#', colNo + 5, y + 8, { width: 16 });
    doc.text('PRODUCT & DESCRIPTION', colDesc, y + 8, { width: 198 });
    doc.text('QTY', colQty, y + 8, { width: 32, align: 'center' });
    doc.text('GROSS', colGross, y + 8, { width: 60, align: 'right' });
    doc.text('TAXABLE', colTaxable, y + 8, { width: 60, align: 'right' });
    doc.text(gstHeader, colGst, y + 8, { width: 58, align: 'right' });
    doc.text('TOTAL', colTotal, y + 8, { width: 62, align: 'right' });
    y += 30;

    let totalQty = 0;
    let totalGross = 0;
    let totalTaxable = 0;
    let totalGst = 0;

    order.items.forEach((item, index) => {
      const qty = Math.max(1, Number(item.quantity || 1));
      const unitPrice = Number(item.priceUSD ?? item.unitPrice ?? 0);
      const gross = round2(unitPrice * qty);
      const taxable = isInr ? round2(gross / (1 + gstRate / 100)) : gross;
      const gstAmount = isInr ? round2(gross - taxable) : 0;
      const hsn = resolveHsnCode(item);

      totalQty += qty;
      totalGross = round2(totalGross + gross);
      totalTaxable = round2(totalTaxable + taxable);
      totalGst = round2(totalGst + gstAmount);

      const optionsText =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? Object.entries(item.selectedOptions)
              .filter(([, v]) => String(v ?? '').trim() !== '')
              .map(([k, v]) => `${k}: ${v}`)
              .join(' | ')
          : '';

      const descWidth = 196;
      const startY = y;

      doc.fillColor('#6E6A63').font('Helvetica').fontSize(8).text(String(index + 1), colNo + 5, startY, { width: 16 });
      doc
        .fillColor('#141413')
        .font('Helvetica-Bold')
        .fontSize(8.2)
        .text(String(item.productName || item.sku || item.productId), colDesc, startY, { width: descWidth });
      let descY = doc.y + 1.5;

      const metaParts = [`SKU: ${item.sku || 'N/A'}`];
      if (hsn) metaParts.push(`HSN: ${hsn}`);
      if (isInr) {
        metaParts.push(intraState ? 'CGST 9% + SGST 9%' : `IGST: ${gstRate}%`);
      }
      doc.fillColor('#6E6A63').font('Helvetica').fontSize(7).text(metaParts.join('  |  '), colDesc, descY, { width: descWidth });
      descY = doc.y + 1;

      if (optionsText) {
        doc.fillColor('#8A6F45').fontSize(7).text(optionsText, colDesc, descY, { width: descWidth });
        descY = doc.y + 1;
      }
      if (item.engraving) {
        doc.fillColor('#6E6A63').font('Helvetica-Oblique').fontSize(7).text(`Note: "${item.engraving}"`, colDesc, descY, { width: descWidth });
        descY = doc.y + 1;
      }

      doc.fillColor('#141413').font('Helvetica').fontSize(7.6);
      doc.text(String(qty), colQty, startY, { width: 32, align: 'center' });
      doc.text(formatPdfMoney(gross, currency), colGross, startY, { width: 60, align: 'right' });
      doc.text(formatPdfMoney(taxable, currency), colTaxable, startY, { width: 60, align: 'right' });
      doc.text(formatPdfMoney(gstAmount, currency), colGst, startY, { width: 58, align: 'right' });
      doc.font('Helvetica-Bold').text(formatPdfMoney(gross, currency), colTotal, startY, { width: 62, align: 'right' });

      y = Math.max(descY + 8, startY + 26);
      doc.moveTo(left, y).lineTo(right, y).strokeColor('#E6E4DD').lineWidth(0.5).stroke();
      y += 9;

      if (y > doc.page.height - 210) {
        doc.addPage();
        y = 44;
      }
    });

    // ── Tax Summary & Grand Total ────────────────────────────
    const finalTotal = round2(order.totalAmount || totalGross);
    const effectiveDiscount = round2(Math.max(0, totalGross - finalTotal));

    // Left side summary note
    const summaryStartY = y + 4;
    doc
      .fillColor('#6E6A63')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(`TOTAL QTY: ${totalQty}`, left, summaryStartY);
    doc
      .font('Helvetica')
      .fontSize(7)
      .fillColor('#6E6A63')
      .text(
        isInr
          ? 'All values are in INR and inclusive of applicable GST. Handling fee: Rs. 0.00.'
          : `All values are in ${currency}.`,
        left,
        summaryStartY + 13,
        { width: 250 }
      );

    // Right side totals box
    const totalsX = right - 235;
    const totalsValX = right - 98;
    let ty = summaryStartY;

    const addTotalRow = (label: string, val: string, color = '#141413', bold = false) => {
      doc.font('Helvetica').fontSize(8).fillColor('#6E6A63').text(label, totalsX, ty, { width: 130, align: 'right' });
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor(color).text(val, totalsValX, ty, { width: 94, align: 'right' });
      ty += 15;
    };

    if (effectiveDiscount > 0.01) {
      addTotalRow('Gross Subtotal', formatPdfMoney(totalGross, currency));
      addTotalRow('Discount', `- ${formatPdfMoney(effectiveDiscount, currency)}`, '#157A43');
    }

    if (isInr) {
      const taxBase = effectiveDiscount > 0.01 ? round2(finalTotal / (1 + gstRate / 100)) : totalTaxable;
      const taxTotal = effectiveDiscount > 0.01 ? round2(finalTotal - taxBase) : totalGst;
      addTotalRow('Taxable Value', formatPdfMoney(taxBase, currency));
      if (intraState) {
        const cgst = round2(taxTotal / 2);
        const sgst = round2(taxTotal - cgst);
        addTotalRow('CGST (9%)', formatPdfMoney(cgst, currency));
        addTotalRow('SGST (9%)', formatPdfMoney(sgst, currency));
      } else {
        addTotalRow(`IGST (${gstRate}%)`, formatPdfMoney(taxTotal, currency));
      }
    } else {
      addTotalRow('Subtotal', formatPdfMoney(totalTaxable, currency));
    }

    addTotalRow('Shipping & Packaging', 'FREE', '#157A43', true);
    ty += 3;

    doc.rect(totalsX, ty, 235, 30).fill('#141413');
    doc.fillColor('#C5A880').font('Helvetica-Bold').fontSize(8.5).text('TOTAL PAID (Incl. Tax)', totalsX + 10, ty + 11, { width: 120 });
    doc.fillColor('#F3F1EC').font('Helvetica-Bold').fontSize(10.5).text(formatPdfMoney(finalTotal, currency), totalsValX - 6, ty + 9, { width: 100, align: 'right' });
    y = Math.max(summaryStartY + 50, ty + 44);

    // ── Order Notes ──────────────────────────────────────────
    if (order.orderNotes) {
      doc.roundedRect(left, y, pageWidth, 36, 3).fillAndStroke('#FAF9F6', '#E6E4DD');
      doc.fillColor('#8A6F45').font('Helvetica-Bold').fontSize(7.5).text('ORDER NOTES', left + 10, y + 7);
      doc.fillColor('#46433E').font('Helvetica').fontSize(8).text(order.orderNotes, left + 10, y + 18, { width: pageWidth - 20 });
      y += 48;
    }

    // ── Footer: Registered Address & Authorized Signatory ────
    const footerY = Math.max(y + 12, doc.page.height - 134);
    doc.moveTo(left, footerY).lineTo(right, footerY).strokeColor('#E6E4DD').lineWidth(0.75).stroke();

    // Left registered address & support
    doc
      .fillColor('#141413')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('Seller Registered Address:', left, footerY + 12, { width: 320 });
    doc
      .fillColor('#46433E')
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        `${HELIORA_SELLER.legalName}, ${HELIORA_SELLER.addressLine1}, ${HELIORA_SELLER.addressLine2}`,
        left,
        footerY + 23,
        { width: 320 }
      );
    doc
      .fillColor('#6E6A63')
      .fontSize(7)
      .text(
        `GSTIN: ${HELIORA_SELLER.gstin}  |  PAN: ${HELIORA_SELLER.pan}`,
        left,
        footerY + 46,
        { width: 320 }
      );
    doc.text(
      `Support: ${HELIORA_SELLER.email}  |  Track: https://${HELIORA_SELLER.website}/account?tab=orders`,
      left,
      footerY + 58,
      { width: 340 }
    );
    doc
      .fillColor('#9B968D')
      .fontSize(6.5)
      .text('This is a computer-generated tax invoice issued by Heliora Elan Private Limited.', left, footerY + 74, { width: 340 });

    // Right signatory box
    const sigBoxX = right - 155;
    doc.roundedRect(sigBoxX, footerY + 10, 155, 68, 3).strokeColor('#D0CEC8').lineWidth(0.75).stroke();
    doc
      .fillColor('#141413')
      .font('Helvetica-Bold')
      .fontSize(6.8)
      .text(`For ${HELIORA_SELLER.legalName}`, sigBoxX + 6, footerY + 16, { width: 143, align: 'center' });
    doc
      .fillColor('#3B3935')
      .font('Times-Italic')
      .fontSize(14)
      .text('Rajesh Kumar', sigBoxX + 6, footerY + 38, { width: 143, align: 'center' });
    doc
      .fillColor('#6E6A63')
      .font('Helvetica')
      .fontSize(6.5)
      .text('Authorized Signatory', sigBoxX + 6, footerY + 62, { width: 143, align: 'center' });

    doc.end();
  });
}
