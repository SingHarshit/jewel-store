import { asyncHandler } from '../../utils/asyncHandler.js';
import { adminService } from './admin.service.js';

export const adminOrdersController = {
  getAll: asyncHandler(async (_req, res) => {
    const orders = await adminService.getAllOrders();
    res.status(200).json(orders);
  }),

  updateStage: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { stage, trackingNumber } = req.body;
    const order = await adminService.updateOrderStage(id, stage, trackingNumber);
    res.status(200).json(order);
  }),

  resendEmail: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.resendOrderEmail(id);
    if (result.sent) {
      res.status(200).json(result);
    } else {
      res.status(400).json({
        ...result,
        error: { message: result.reason || 'Could not send order email' }
      });
    }
  }),

  emailStatus: asyncHandler(async (_req, res) => {
    res.status(200).json(adminService.getEmailStatus());
  }),

  sendTestEmail: asyncHandler(async (_req, res) => {
    const result = await adminService.sendAdminTestEmail();
    if (result.sent) {
      res.status(200).json(result);
    } else {
      res.status(400).json({
        ...result,
        error: { message: result.reason || 'SMTP test email failed' }
      });
    }
  }),

  resendWhatsApp: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.resendOrderWhatsApp(id);
    if (result.sent || result.notOnWhatsApp) {
      res.status(200).json(result);
    } else {
      res.status(400).json({
        ...result,
        error: { message: result.reason || 'Could not send WhatsApp confirmation' }
      });
    }
  }),

  whatsappStatus: asyncHandler(async (_req, res) => {
    res.status(200).json(adminService.getWhatsAppStatus());
  }),

  sendTestWhatsApp: asyncHandler(async (req, res) => {
    const toPhone = String(req.body?.phone || '').trim();
    const result = await adminService.sendAdminTestWhatsApp(toPhone);
    if (result.sent) {
      res.status(200).json(result);
    } else {
      res.status(400).json({
        ...result,
        error: { message: result.reason || 'WhatsApp test message failed' }
      });
    }
  }),

  issueVaultCertificate: asyncHandler(async (req, res) => {
    const cert = await adminService.issueVaultCertificate(req.body);
    res.status(201).json(cert);
  }),

  updateReturnOptions: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const order = await adminService.updateOrderItemReturnOptions(id, req.body.items);
    res.status(200).json(order);
  }),

  getAllReturns: asyncHandler(async (_req, res) => {
    const returns = await adminService.getAllReturnRequests();
    res.status(200).json(returns);
  }),

  updateReturn: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.updateReturnRequest(id, req.body, req.user?.email);
    res.status(200).json(result);
  }),

  sendReturnEmail: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.sendReturnUpdateEmailToCustomer(id, req.body, req.user?.email);
    if (result.emailNotification?.sent) {
      res.status(200).json(result);
    } else {
      res.status(400).json({
        ...result,
        error: { message: result.emailNotification?.reason || 'Could not send return update email' }
      });
    }
  }),

  sendCustomOrderEmail: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.sendCustomOrderEmail(id, req.body);
    if (result.sent) {
      res.status(200).json(result);
    } else {
      res.status(400).json({
        ...result,
        error: { message: result.reason || 'Could not send customer email' }
      });
    }
  }),

  delete: asyncHandler(async (req, res) => {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminService.deleteOrder(id);
    res.status(200).json(result);
  })
};
