import express from 'express';
import { createOrder, getMyOrders, getSellerOrders, updateOrderStatus, cancelOrder, addRating, getOrderTracking } from '../controllers/orderController.js';
import { protect } from '../middleware/auth.js';
import { isApprovedSeller } from '../middleware/seller.js';

const router = express.Router();

router.post('/', protect, createOrder);
router.get('/my-orders', protect, getMyOrders);
router.get('/seller-orders', protect, isApprovedSeller, getSellerOrders);
router.get('/tracking/:id', protect, getOrderTracking);
router.put('/:id/status', protect, updateOrderStatus);
router.put('/:id/cancel', protect, cancelOrder);
router.post('/:id/rating', protect, addRating);

export default router;