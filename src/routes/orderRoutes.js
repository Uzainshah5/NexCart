import express from 'express';
import {
  approveReturn,
  cancelOrderItem,
  checkout,
  createDisputeSellerNote,
  createItemDispute,
  createOrderIssue,
  createPrepaidOrder,
  getOrders,
  receiveReturn,
  rejectReturn,
  resolveOrderItemDispute,
  requestReturn,
  retryReturnRefund,
  settleReturnRefund,
  retryOrderItemRefund,
  updateDisputeStatus,
  updateOrderIssue,
  updateOrderStatus,
  verifyPrepaidOrder,
  verifyBankPayment,
} from '../controllers/orderController.js';
import { receiveRazorpayWebhook } from '../controllers/paymentWebhookController.js';
import { authenticate, requireCustomer, requireRoles, requireWholesaler } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.post('/razorpay/webhook', receiveRazorpayWebhook);

router.use(authenticate);
router.post('/checkout', requireCustomer, checkout);
router.post('/prepaid/create', requireCustomer, createPrepaidOrder);
router.post('/prepaid/verify', requireCustomer, verifyPrepaidOrder);
router.get('/', requireRoles('CUSTOMER', 'WHOLESALER'), getOrders);
router.post('/:id/items/:itemId/cancel', requireCustomer, cancelOrderItem);
router.post('/:id/items/:itemId/retry-refund', requireCustomer, retryOrderItemRefund);
router.post('/:id/items/:itemId/request-return', requireCustomer, requestReturn);
router.post('/:id/items/:itemId/approve-return', requireWholesaler, approveReturn);
router.post('/:id/items/:itemId/reject-return', requireWholesaler, rejectReturn);
router.post('/:id/items/:itemId/receive-return', requireWholesaler, receiveReturn);
router.post('/:id/items/:itemId/retry-return-refund', requireWholesaler, retryReturnRefund);
router.post('/:id/items/:itemId/settle-refund', requireWholesaler, settleReturnRefund);
router.post('/:orderId/items/:itemId/disputes', requireCustomer, createItemDispute);
router.patch('/:orderId/items/:itemId/disputes/:disputeId/status', requireWholesaler, updateDisputeStatus);
router.patch('/:orderId/items/:itemId/disputes/:disputeId/resolve', requireWholesaler, resolveOrderItemDispute);
router.post('/:orderId/items/:itemId/disputes/:disputeId/internal-notes', requireWholesaler, createDisputeSellerNote);
router.put('/:id/status', requireWholesaler, updateOrderStatus);
router.post('/:id/verify-bank-payment', requireWholesaler, verifyBankPayment);
router.post('/:id/issues', requireCustomer, createOrderIssue);
router.put('/issues/:issueId', requireWholesaler, updateOrderIssue);

export default router;
