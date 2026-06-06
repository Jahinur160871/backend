import Order from '../models/Order.js';
import Product from '../models/Product.js';

const createOrder = async (req, res) => {
  try {
    const { products, deliveryAddress, contactNumber, couponCode, couponDiscount, originalAmount, totalAmount } = req.body;
    if (!products || products.length === 0) return res.status(400).json({ message: 'No products in order' });
    let orderTotal = 0;
    const orderProducts = [];
    for (const item of products) {
      const product = await Product.findById(item.productId);
      if (!product) return res.status(404).json({ message: `Product not found` });
      if (product.status !== 'active') return res.status(400).json({ message: `${product.title} is not available` });
      orderTotal += item.price * item.quantity;
      orderProducts.push({ productId: item.productId, size: item.size || null, quantity: item.quantity, price: item.price, originalPrice: item.originalPrice || item.price, discountApplied: (item.originalPrice || item.price) - item.price, sellerId: product.sellerId });
    }
    const order = await Order.create({ buyerId: req.user._id, products: orderProducts, totalAmount: totalAmount || orderTotal, originalAmount: originalAmount || orderTotal, couponCode: couponCode || '', couponDiscount: couponDiscount || 0, deliveryAddress, contactNumber, estimatedDeliveryTime: new Date(Date.now() + 2 * 60 * 60 * 1000) });
    order.statusHistory.push({ status: 'pending', updatedBy: req.user._id, note: 'Order placed successfully' });
    await order.save();
    res.status(201).json(order);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ buyerId: req.user._id }).populate('products.productId', 'title images').sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

const getSellerOrders = async (req, res) => {
  try {
    const orders = await Order.find({ 'products.sellerId': req.user._id }).populate('products.productId', 'title images').populate('buyerId', 'name email').sort({ createdAt: -1 });
    const filteredOrders = orders.map(order => ({ ...order._doc, products: order.products.filter(p => p.sellerId.toString() === req.user._id.toString()) }));
    res.json(filteredOrders);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { status, note } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.status === 'cancelled') return res.status(400).json({ message: 'Cannot update cancelled order' });
    let isAuthorized = false;
    if (req.user.email === process.env.ADMIN_EMAIL) isAuthorized = true;
    else { const ownsProduct = order.products.some(p => p.sellerId.toString() === req.user._id.toString()); if (ownsProduct) isAuthorized = true; }
    if (!isAuthorized) return res.status(403).json({ message: 'Not authorized to update this order' });
    await order.updateStatus(status, req.user._id, note);
    res.json({ order, message: `Order status updated to ${status}` });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

const cancelOrder = async (req, res) => {
  try {
    const { reason } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    let isAuthorized = false, userRole = '';
    if (req.user.email === process.env.ADMIN_EMAIL) { isAuthorized = true; userRole = 'admin'; }
    else if (order.buyerId.toString() === req.user._id.toString()) { isAuthorized = true; userRole = 'buyer'; }
    else { const ownsProduct = order.products.some(p => p.sellerId.toString() === req.user._id.toString()); if (ownsProduct) { isAuthorized = true; userRole = 'seller'; } }
    if (!isAuthorized) return res.status(403).json({ message: 'Not authorized to cancel this order' });
    if (order.status === 'delivered') return res.status(400).json({ message: 'Cannot cancel delivered order' });
    if (order.status === 'cancelled') return res.status(400).json({ message: 'Order already cancelled' });
    await order.cancelOrder(req.user._id, reason || 'No reason provided', userRole);
    res.json({ order, message: 'Order cancelled successfully', cancelledBy: userRole });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const addRating = async (req, res) => {
  try {
    const { rating, comment } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    if (order.buyerId.toString() !== req.user._id.toString()) return res.status(403).json({ message: 'Only the buyer can rate this order' });
    if (order.status !== 'delivered') return res.status(400).json({ message: 'Can only rate after delivery' });
    if (order.rating) return res.status(400).json({ message: 'Order already rated' });
    order.rating = rating;
    order.ratingComment = comment;
    order.statusHistory.push({ status: 'rated', updatedBy: req.user._id, note: `Rating: ${rating} stars - ${comment || 'No comment'}` });
    await order.save();
    const productIds = [...new Set(order.products.map(p => p.productId.toString()))];
    for (const productId of productIds) {
      const product = await Product.findById(productId);
      if (product) {
        const ratedOrders = await Order.find({ 'products.productId': productId, rating: { $exists: true, $ne: null } });
        const totalRatings = ratedOrders.length;
        const sumRatings = ratedOrders.reduce((sum, o) => sum + (o.rating || 0), 0);
        const averageRating = totalRatings > 0 ? sumRatings / totalRatings : 0;
        product.rating = parseFloat(averageRating.toFixed(1));
        product.ratingCount = totalRatings;
        await product.save();
      }
    }
    res.json({ message: 'Rating added successfully', order });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

const getOrderTracking = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).populate('products.productId', 'title images').populate('buyerId', 'name email').populate('cancelledBy', 'name');
    if (!order) return res.status(404).json({ message: 'Order not found' });
    const isBuyer = order.buyerId._id.toString() === req.user._id.toString();
    const isSeller = order.products.some(p => p.sellerId.toString() === req.user._id.toString());
    const isAdmin = req.user.email === process.env.ADMIN_EMAIL;
    if (!isBuyer && !isSeller && !isAdmin) return res.status(403).json({ message: 'Not authorized to track this order' });
    res.json(order);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

export { createOrder, getMyOrders, getSellerOrders, updateOrderStatus, cancelOrder, addRating, getOrderTracking };