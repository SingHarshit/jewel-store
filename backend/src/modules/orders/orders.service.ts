import crypto from 'node:crypto';
import { OrderStage, OrderStatus, PaymentStatus, PaymentMethod, ReturnStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config/db.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { sendReturnConfirmationEmail } from '../../utils/emailService.js';
import { paymentService } from './payment.service.js';
import { normalizeCustomOptions } from '../catalog/category.utils.js';

function serializeReturnRequest(r: any) {
  return {
    id: r.id,
    returnNumber: r.returnNumber,
    orderId: r.orderId,
    userId: r.userId,
    items: Array.isArray(r.items) ? r.items : [],
    reason: r.reason,
    notes: r.notes ?? null,
    status: r.status,
    adminNotes: r.adminNotes ?? null,
    emailLogs: Array.isArray(r.emailLogs) ? r.emailLogs : [],
    createdAt: r.createdAt?.toISOString?.() ?? new Date().toISOString(),
    updatedAt: r.updatedAt?.toISOString?.() ?? new Date().toISOString()
  };
}

export function build8StageTimeline(
  currentStage: OrderStage,
  cadApproved: boolean = false
) {
  const stageKeys: { stage: OrderStage; label: string; description: string }[] = [
    { stage: OrderStage.SPECS_LOCKED, label: '01. Specs Locked', description: 'Your configuration has been confirmed and sent to our design studio.' },
    { stage: OrderStage.CAD_APPROVAL, label: '02. 3D CAD Render Approval', description: 'Our master jeweller has created a precision 3D CAD render. Please review and approve before casting begins.' },
    { stage: OrderStage.METAL_CASTING, label: '03. Metal Casting', description: 'Your ring is being cast in solid gold using lost-wax casting by our third-generation craftsmen.' },
    { stage: OrderStage.STONE_SELECTION, label: '04. Hand-Picked Stone Selection', description: 'Our gemologist hand-selects your stone from a curated lot to match your specifications precisely.' },
    { stage: OrderStage.MASTER_SETTING, label: '05. Master Setting', description: 'Your stone is hand-set by our master setter with loupes and precision tools.' },
    { stage: OrderStage.HAND_POLISHING, label: '06. Hand Polishing', description: 'Your piece is brought to a mirror finish using traditional hand-polishing techniques.' },
    { stage: OrderStage.QUALITY_CONTROL, label: '07. 8-Point Quality Control', description: 'Independent gemological inspection: stone security, metal integrity, finish, weight, dimensions, engraving, documentation.' },
    { stage: OrderStage.DISPATCHED, label: '08. Insured DHL Express Dispatch', description: 'Your piece ships fully insured via DHL Express with real-time tracking.' }
  ];

  const currentIdx = stageKeys.findIndex((s) => s.stage === currentStage);

  return stageKeys.map((s, idx) => ({
    stage: s.stage.toLowerCase(),
    label: s.label,
    description: s.description,
    isPending: idx > currentIdx,
    isActive: idx === currentIdx,
    requiresApproval: s.stage === OrderStage.CAD_APPROVAL && idx === currentIdx && !cadApproved,
    completedAt: idx < currentIdx ? new Date(Date.now() - (currentIdx - idx) * 86400000 * 2).toISOString() : undefined
  }));
}

export const ordersService = {
  async getAllOrders(userId: string) {
    const orders = await prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' }
        },
        returnRequests: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    return orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      items: o.items,
      totalUSD: Number(o.totalAmount),
      totalAmount: Number(o.totalAmount),
      currency: o.currency,
      orderStatus: o.orderStatus,
      paymentStatus: o.paymentStatus,
      paymentMethod: o.paymentMethod,
      razorpayOrderId: o.razorpayOrderId,
      razorpayPaymentId: o.razorpayPaymentId,
      shippingAddress: o.shippingAddress,
      orderNotes: o.orderNotes,
      cancellationReason: o.cancellationReason,
      cancelledAt: o.cancelledAt?.toISOString(),
      refundId: o.refundId,
      placedAt: o.createdAt.toISOString(),
      estimatedCompletionDate:
        o.estimatedCompletionDate?.toISOString() ??
        new Date(o.createdAt.getTime() + 21 * 86400000).toISOString(),
      currentStage: o.currentStage.toLowerCase(),
      stages: o.stages,
      trackingNumber: o.trackingNumber,
      cadRenderApproved: o.cadRenderApproved,
      cadRenderUrl: o.cadRenderUrl,
      transactions: o.transactions,
      returnRequests: (o.returnRequests || []).map(serializeReturnRequest)
    }));
  },

  async getOrderById(orderId: string, userId?: string) {
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
        ...(userId ? { userId } : {})
      },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' }
        },
        returnRequests: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!order) {
      throw new ApiError(404, `Order not found: ${orderId}`);
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      items: order.items,
      totalUSD: Number(order.totalAmount),
      totalAmount: Number(order.totalAmount),
      currency: order.currency,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      razorpayOrderId: order.razorpayOrderId,
      razorpayPaymentId: order.razorpayPaymentId,
      shippingAddress: order.shippingAddress,
      orderNotes: order.orderNotes,
      cancellationReason: order.cancellationReason,
      cancelledAt: order.cancelledAt?.toISOString(),
      refundId: order.refundId,
      placedAt: order.createdAt.toISOString(),
      estimatedCompletionDate:
        order.estimatedCompletionDate?.toISOString() ??
        new Date(order.createdAt.getTime() + 21 * 86400000).toISOString(),
      currentStage: order.currentStage.toLowerCase(),
      stages: order.stages,
      trackingNumber: order.trackingNumber,
      cadRenderApproved: order.cadRenderApproved,
      cadRenderUrl: order.cadRenderUrl,
      transactions: order.transactions,
      returnRequests: (order.returnRequests || []).map(serializeReturnRequest)
    };
  },

  /**
   * Checkout: transactional creation of order, voucher redemption, and Razorpay order initialization
   */
  async checkout(
    userId: string,
    payload: {
      items: any[];
      shippingAddress: any;
      currency?: string;
      sizingKitVoucherCode?: string;
      orderNotes?: string;
      paymentMethod?: PaymentMethod;
    }
  ) {
    if (!payload.items || payload.items.length === 0) {
      throw new ApiError(400, 'Cart cannot be empty for checkout');
    }

    // Validate required customOptions & normalize selectedOptions for any catalog product
    const productIds = Array.from(
      new Set(
        payload.items
          .map((item) => item.productId)
          .filter((id): id is string => typeof id === 'string' && id.length > 0 && id !== 'sizing-kit')
      )
    );
    const catalogProducts =
      productIds.length > 0
        ? await prisma.baseProduct.findMany({
            where: {
              OR: [{ id: { in: productIds } }, { slug: { in: productIds } }]
            },
            select: {
              id: true,
              slug: true,
              name: true,
              customOptions: true,
              isConfigurable: true,
              isReturnable: true,
              price: true,
              baseCraftsmanshipFee: true
            }
          })
        : [];

    const normalizedItems = payload.items.map((item) => {
      const matched = catalogProducts.find(
        (p) => p.id === item.productId || p.slug === item.productId
      );
      const rawSelected =
        item.selectedOptions && typeof item.selectedOptions === 'object'
          ? item.selectedOptions
          : item.config?.selectedOptions && typeof item.config.selectedOptions === 'object'
            ? item.config.selectedOptions
            : undefined;

      const selectedOptions: Record<string, string> = {};
      if (rawSelected) {
        for (const [k, v] of Object.entries(rawSelected)) {
          const key = String(k).trim();
          const val = v !== undefined && v !== null ? String(v).trim() : '';
          if (key && val) selectedOptions[key] = val;
        }
      }

      if (matched) {
        const options = normalizeCustomOptions(matched.customOptions);
        for (const opt of options) {
          if (opt.required && !selectedOptions[opt.name]) {
            throw new ApiError(
              400,
              `Please provide required option "${opt.name}" for ${matched.name}`
            );
          }
        }
      }

      const safeQty = Number.isInteger(Number(item.quantity)) && Number(item.quantity) > 0
        ? Math.min(100, Number(item.quantity))
        : 1;

      // Enforce authoritative server-side pricing for sizing kit and fixed-price catalog items
      let authoritativePrice = Number(item.priceUSD ?? item.totalPrice ?? 0);
      if (item.productId === 'sizing-kit') {
        authoritativePrice = 19;
      } else if (matched && matched.isConfigurable === false) {
        authoritativePrice = Number(matched.price ?? matched.baseCraftsmanshipFee ?? authoritativePrice);
      }

      if (!Number.isFinite(authoritativePrice) || authoritativePrice < 0) {
        throw new ApiError(400, `Invalid price for item ${item.productName || item.productId}`);
      }

      return {
        ...item,
        productName: item.productName || matched?.name || item.productId,
        isReturnable: Boolean(matched?.isReturnable ?? false),
        quantity: safeQty,
        priceUSD: authoritativePrice,
        ...(Object.keys(selectedOptions).length > 0 ? { selectedOptions } : {})
      };
    });

    return await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: userId } });
      if (!user) throw new ApiError(404, 'User not found');

      const subtotal = normalizedItems.reduce((sum, item) => {
        const itemPrice = Number(item.priceUSD ?? 0);
        const qty = Number(item.quantity || 1);
        return sum + itemPrice * qty;
      }, 0);

      // Strictly validate voucher ownership & single-use status
      let voucherDiscount = 0;
      const requestedVoucher = payload.sizingKitVoucherCode?.trim().toUpperCase();
      if (requestedVoucher) {
        const ownedVoucher = user.sizingKitVoucherCode?.trim().toUpperCase();
        if (!ownedVoucher || ownedVoucher !== requestedVoucher || user.sizingKitRedeemed) {
          throw new ApiError(400, 'Invalid or already redeemed sizing kit voucher code');
        }
        voucherDiscount = requestedVoucher.includes('35') ? 35 : 19;
        await tx.user.update({
          where: { id: userId },
          data: { sizingKitRedeemed: true }
        });
      }

      const totalAmount = Math.max(0, subtotal - voucherDiscount);
      const randomOrderNum = `${crypto.randomInt(1000, 9999)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
      const orderNumber = `HRS-${new Date().getFullYear()}-${randomOrderNum}`;

      // Initialize initial stages
      const initialStages = build8StageTimeline(OrderStage.SPECS_LOCKED, false);

      // 1. Create order in PostgreSQL
      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          userId,
          items: normalizedItems,
          totalAmount,
          currency: payload.currency || 'USD',
          orderStatus: OrderStatus.PENDING_PAYMENT,
          paymentStatus: PaymentStatus.PENDING,
          paymentMethod: payload.paymentMethod || PaymentMethod.RAZORPAY,
          currentStage: OrderStage.SPECS_LOCKED,
          stages: initialStages,
          shippingAddress: payload.shippingAddress,
          orderNotes: payload.orderNotes || null,
          cadRenderApproved: false,
          cadRenderUrl: `https://helioraelan.in/cad-renders/${orderNumber.toLowerCase()}`,
          estimatedCompletionDate: new Date(Date.now() + 7 * 86400000)
        }
      });

      // 2. Generate Razorpay Order
      const rzpOrder = await paymentService.createRazorpayOrder(
        totalAmount,
        payload.currency || 'USD',
        orderNumber,
        {
          orderId: createdOrder.id,
          orderNumber,
          userId
        }
      );

      // 3. Update order with razorpayOrderId
      const updatedOrder = await tx.order.update({
        where: { id: createdOrder.id },
        data: {
          razorpayOrderId: rzpOrder.id
        }
      });

      // 4. Create pending PaymentTransaction record
      await tx.paymentTransaction.create({
        data: {
          orderId: updatedOrder.id,
          razorpayOrderId: rzpOrder.id,
          amount: updatedOrder.totalAmount,
          currency: updatedOrder.currency,
          status: PaymentStatus.PENDING,
          method: payload.paymentMethod || 'RAZORPAY'
        }
      });

      return {
        id: updatedOrder.id,
        orderNumber: updatedOrder.orderNumber,
        items: updatedOrder.items,
        totalUSD: Number(updatedOrder.totalAmount),
        totalAmount: Number(updatedOrder.totalAmount),
        amountInCents: Math.round(Number(updatedOrder.totalAmount) * 100),
        currency: updatedOrder.currency,
        orderStatus: updatedOrder.orderStatus,
        paymentStatus: updatedOrder.paymentStatus,
        paymentMethod: updatedOrder.paymentMethod,
        razorpayOrderId: updatedOrder.razorpayOrderId,
        razorpayKeyId: env.RAZORPAY_KEY_ID,
        currentStage: updatedOrder.currentStage.toLowerCase(),
        stages: updatedOrder.stages,
        voucherApplied: voucherDiscount > 0,
        voucherDiscount,
        placedAt: updatedOrder.createdAt.toISOString()
      };
    });
  },

  /**
   * Verifies Razorpay payment signature and activates the order & manufacturing pipeline
   */
  async verifyPayment(params: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    method?: string;
    userId?: string;
  }) {
    if (params.userId) {
      const owned = await prisma.order.findFirst({
        where: {
          OR: [{ id: params.orderId }, { orderNumber: params.orderId }],
          userId: params.userId
        },
        select: { id: true }
      });
      if (!owned) {
        throw new ApiError(404, 'Order not found for payment verification');
      }
    }

    const isValid = paymentService.verifyPaymentSignature({
      razorpayOrderId: params.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      razorpaySignature: params.razorpaySignature
    });

    if (!isValid) {
      await paymentService.processPaymentFailure(params.orderId, {
        razorpayOrderId: params.razorpayOrderId,
        razorpayPaymentId: params.razorpayPaymentId,
        errorCode: 'SIGNATURE_VERIFICATION_FAILED',
        errorDescription: 'The provided Razorpay HMAC signature did not match.'
      });
      throw new ApiError(400, 'Invalid payment signature. Payment verification failed.');
    }

    return await paymentService.processPaymentSuccess(params.orderId, params);
  },

  /**
   * Reports payment failure for an order
   */
  async reportPaymentFailure(params: {
    orderId: string;
    razorpayOrderId?: string;
    razorpayPaymentId?: string;
    errorCode?: string;
    errorDescription?: string;
    metadata?: any;
    userId?: string;
  }) {
    if (params.userId) {
      const owned = await prisma.order.findFirst({
        where: {
          OR: [{ id: params.orderId }, { orderNumber: params.orderId }],
          userId: params.userId
        },
        select: { id: true }
      });
      if (!owned) {
        throw new ApiError(404, 'Order not found for recording payment failure');
      }
    }
    return await paymentService.processPaymentFailure(params.orderId, params);
  },

  /**
   * Cancels an order
   */
  async cancelOrder(orderId: string, userId?: string, reason?: string) {
    return await paymentService.cancelOrder(orderId, userId, reason);
  },

  /**
   * Refunds an order
   */
  async refundOrder(orderId: string, reason?: string, amount?: number) {
    return await paymentService.refundOrder(orderId, reason, amount);
  },

  /**
   * 3D CAD Approval: Advances order to next stage in manufacturing pipeline
   */
  async approveCad(orderId: string, userId?: string) {
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
        ...(userId ? { userId } : {})
      }
    });

    if (!order) {
      throw new ApiError(404, 'Order not found for CAD approval');
    }

    const updatedStages = build8StageTimeline(OrderStage.METAL_CASTING, true);

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        cadRenderApproved: true,
        currentStage: OrderStage.METAL_CASTING,
        stages: updatedStages,
        orderStatus: OrderStatus.IN_PRODUCTION
      }
    });

    return {
      success: true,
      message: '3D CAD render approved. Casting phase initiated.',
      order: {
        id: updated.id,
        orderNumber: updated.orderNumber,
        currentStage: updated.currentStage.toLowerCase(),
        cadRenderApproved: updated.cadRenderApproved,
        stages: updated.stages
      }
    };
  },

  /**
   * Customer submits a return request for one or more returnable items on an order.
   * Immediately confirms the return and emails the customer (4-5 days pickup notice) & store admin.
   */
  async createReturnRequest(
    orderId: string,
    userId: string,
    payload: {
      items: { itemIndex?: number; itemId?: string; productId?: string; quantity?: number }[];
      reason: string;
      notes?: string;
    }
  ) {
    const order = await prisma.order.findFirst({
      where: {
        OR: [{ id: orderId }, { orderNumber: orderId }],
        userId
      },
      include: {
        user: true,
        returnRequests: true
      }
    });

    if (!order) {
      throw new ApiError(404, 'Order not found');
    }

    if (order.orderStatus === OrderStatus.CANCELLED) {
      throw new ApiError(400, 'Cancelled orders cannot be returned');
    }

    if (order.orderStatus === OrderStatus.PENDING_PAYMENT || order.paymentStatus !== PaymentStatus.CAPTURED) {
      throw new ApiError(400, 'Only paid orders are eligible for returns');
    }

    const orderItems = Array.isArray(order.items) ? (order.items as any[]) : [];
    if (orderItems.length === 0) {
      throw new ApiError(400, 'This order has no items to return');
    }

    // Track items already part of a non-rejected return request
    const alreadyReturnedKeys = new Set<string>();
    for (const rr of order.returnRequests) {
      if (rr.status === ReturnStatus.REJECTED) continue;
      const rrItems = Array.isArray(rr.items) ? (rr.items as any[]) : [];
      for (const it of rrItems) {
        if (it.itemIndex !== undefined) alreadyReturnedKeys.add(`idx:${it.itemIndex}`);
        if (it.itemId) alreadyReturnedKeys.add(`id:${it.itemId}`);
      }
    }

    // Match requested items strictly against order items & return eligibility
    const matchedReturnItems: any[] = [];
    const seenIndices = new Set<number>();

    for (const reqItem of payload.items) {
      let matchedIndex = -1;
      if (reqItem.itemIndex !== undefined && reqItem.itemIndex >= 0 && reqItem.itemIndex < orderItems.length) {
        matchedIndex = reqItem.itemIndex;
      } else if (reqItem.itemId) {
        matchedIndex = orderItems.findIndex((oi) => oi?.id === reqItem.itemId);
      } else if (reqItem.productId) {
        matchedIndex = orderItems.findIndex((oi) => oi?.productId === reqItem.productId);
      }

      if (matchedIndex < 0) {
        throw new ApiError(400, 'One or more selected items could not be found in this order');
      }
      if (seenIndices.has(matchedIndex)) continue;
      seenIndices.add(matchedIndex);

      const orderItem = orderItems[matchedIndex];
      const itemId = orderItem?.id ? String(orderItem.id) : undefined;

      if (alreadyReturnedKeys.has(`idx:${matchedIndex}`) || (itemId && alreadyReturnedKeys.has(`id:${itemId}`))) {
        throw new ApiError(
          400,
          `A return request already exists for "${orderItem?.productName || orderItem?.sku || 'this item'}"`
        );
      }

      if (orderItem?.isReturnable !== true) {
        throw new ApiError(
          400,
          `"${orderItem?.productName || orderItem?.sku || 'This item'}" is not eligible for return`
        );
      }

      const maxQty = Math.max(1, Number(orderItem?.quantity || 1));
      const requestedQty = reqItem.quantity ? Math.min(maxQty, Math.max(1, Number(reqItem.quantity))) : maxQty;

      matchedReturnItems.push({
        itemIndex: matchedIndex,
        ...(itemId ? { itemId } : {}),
        productId: orderItem?.productId || '',
        productName: orderItem?.productName || orderItem?.sku || 'Item',
        sku: orderItem?.sku || '',
        quantity: requestedQty,
        priceUSD: Number(orderItem?.priceUSD ?? orderItem?.unitPrice ?? 0),
        selectedOptions: orderItem?.selectedOptions || undefined
      });
    }

    if (matchedReturnItems.length === 0) {
      throw new ApiError(400, 'Please select at least one returnable item');
    }

    const randomCode = `${crypto.randomInt(1000, 9999)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
    const returnNumber = `RET-${new Date().getFullYear()}-${randomCode}`;

    const created = await prisma.returnRequest.create({
      data: {
        returnNumber,
        orderId: order.id,
        userId,
        items: matchedReturnItems as unknown as Prisma.InputJsonValue,
        reason: payload.reason.trim(),
        notes: payload.notes?.trim() || null,
        status: ReturnStatus.CONFIRMED,
        emailLogs: [] as unknown as Prisma.InputJsonValue
      }
    });

    const emailResult = await sendReturnConfirmationEmail({
      returnNumber: created.returnNumber,
      orderNumber: order.orderNumber,
      currency: order.currency,
      status: created.status,
      reason: created.reason,
      notes: created.notes,
      requestedAt: created.createdAt.toISOString(),
      items: matchedReturnItems,
      customer: order.user
        ? {
            id: order.user.id,
            email: order.user.email,
            firstName: order.user.firstName,
            lastName: order.user.lastName
          }
        : null,
      shippingAddress: (order.shippingAddress as Record<string, any>) ?? {}
    });

    const logEntry = {
      sentAt: new Date().toISOString(),
      type: 'CONFIRMATION',
      subject: `Return Confirmed: ${created.returnNumber} — Pickup Partner Will Contact You in 4–5 Days`,
      message: 'Automatic return confirmation email stating the delivery partner will contact the customer within 4 to 5 days.',
      recipient: emailResult.recipient || order.user?.email || null,
      sent: Boolean(emailResult.customerEmailSent),
      storeEmailSent: Boolean(emailResult.storeEmailSent),
      reason: emailResult.reason || null,
      sentBy: 'SYSTEM'
    };

    const updated = await prisma.returnRequest.update({
      where: { id: created.id },
      data: {
        emailLogs: [logEntry] as unknown as Prisma.InputJsonValue
      }
    });

    return {
      returnRequest: serializeReturnRequest(updated),
      emailNotification: emailResult
    };
  }
};
