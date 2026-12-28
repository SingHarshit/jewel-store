import crypto from 'node:crypto';
import { prisma } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendCustomOrderEmails } from '../../utils/emailService.js';

function serializeCustomOrder(row: any) {
  return {
    id: row.id,
    requestNumber: row.requestNumber,
    name: row.name,
    email: row.email,
    phone: row.phone ?? null,
    category: row.category,
    quantity: row.quantity,
    budget: row.budget,
    timeline: row.timeline,
    details: row.details,
    status: row.status,
    quotedPrice: row.quotedPrice !== null && row.quotedPrice !== undefined ? Number(row.quotedPrice) : null,
    adminNotes: row.adminNotes ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt
  };
}

export const customOrdersService = {
  async createRequest(input: {
    name: string;
    email: string;
    phone?: string | null;
    category: string;
    quantity: number;
    budget: string;
    timeline: string;
    details: string;
  }) {
    const suffix = `${crypto.randomInt(1000, 9999)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
    const requestNumber = `CUS-${new Date().getFullYear()}-${suffix}`;

    const created = await prisma.customOrderRequest.create({
      data: {
        requestNumber,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        phone: input.phone?.trim() || null,
        category: input.category.trim(),
        quantity: input.quantity,
        budget: input.budget.trim(),
        timeline: input.timeline.trim(),
        details: input.details.trim(),
        status: 'NEW'
      }
    });

    const serialized = serializeCustomOrder(created);

    // Fire-and-forget notification emails so submit stays instant and never fails on SMTP issues
    sendCustomOrderEmails(serialized).catch((err) => {
      console.error(`[CustomOrders] Email notification failed for ${requestNumber}:`, err?.message || err);
    });

    return serialized;
  },

  async listAll() {
    const rows = await prisma.customOrderRequest.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return rows.map(serializeCustomOrder);
  },

  async updateRequest(
    id: string,
    data: {
      status?: string;
      quotedPrice?: number | null;
      adminNotes?: string | null;
    }
  ) {
    const existing = await prisma.customOrderRequest.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'Custom order request not found');

    const updated = await prisma.customOrderRequest.update({
      where: { id },
      data: {
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.quotedPrice !== undefined ? { quotedPrice: data.quotedPrice } : {}),
        ...(data.adminNotes !== undefined ? { adminNotes: data.adminNotes } : {})
      }
    });
    return serializeCustomOrder(updated);
  },

  async deleteRequest(id: string) {
    const existing = await prisma.customOrderRequest.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, 'Custom order request not found');
    await prisma.customOrderRequest.delete({ where: { id } });
    return { deleted: true, id };
  }
};
