const Order = require('../models/order.model');
const Product = require('../models/product.model');
const { delCache, delCachePattern } = require('../config/redis');

/**
 * @desc    Place a new order
 * @route   POST /api/orders
 * @access  Public
 */
const placeOrder = async (req, res, next) => {
  try {
    const { customerName, customerEmail, productId, quantity } = req.body;

    // Strict safety check: Never accept totalAmount from client
    if (req.body.totalAmount !== undefined) {
      return res.status(400).json({
        success: false,
        message: "Field 'totalAmount' must not be provided by client; total amount is calculated strictly on the server"
      });
    }

    // Verify quantity is a valid positive integer
    if (!quantity || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be a positive integer greater than zero'
      });
    }

    // Step 1: Verify product exists
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: `Product with ID '${productId}' not found`
      });
    }

    // Step 2: Verify product has enough stock
    if (product.stock < quantity) {
      return res.status(400).json({
        success: false,
        message: `Insufficient stock for product '${product.name}'. Requested: ${quantity}, Available: ${product.stock}`
      });
    }

    // Step 3: Calculate total on the server (product price × quantity)
    const totalAmount = Math.round(product.price * quantity * 100) / 100;

    // Step 4: Reduce stock atomically only when placing order
    const updatedProduct = await Product.findOneAndUpdate(
      { _id: productId, stock: { $gte: quantity } },
      { $inc: { stock: -quantity } },
      { new: true }
    );

    if (!updatedProduct) {
      return res.status(400).json({
        success: false,
        message: `Insufficient stock for product '${product.name}'. Could not fulfill the order.`
      });
    }

    // Invalidate product caches in Redis
    await Promise.all([
      delCache(`products:item:${productId}`),
      delCachePattern('products:list:*')
    ]);

    // Step 5: Create and save the order; rollback stock if creation fails
    let order;
    try {
      order = await Order.create({
        customerName,
        customerEmail,
        productId,
        quantity,
        totalAmount,
        status: 'PENDING'
      });
    } catch (createError) {
      await Product.findByIdAndUpdate(productId, {
        $inc: { stock: quantity }
      });
      await Promise.all([
        delCache(`products:item:${productId}`),
        delCachePattern('products:list:*')
      ]);
      throw createError;
    }

    return res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      data: order
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    List orders with pagination & optional filtering
 * @route   GET /api/orders
 * @access  Public
 */
const getOrders = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;
    const { status, customerEmail } = req.query;

    const filter = {};
    if (status) {
      filter.status = status.toUpperCase();
    }
    if (customerEmail) {
      filter.customerEmail = customerEmail.toLowerCase().trim();
    }

    const [total, orders] = await Promise.all([
      Order.countDocuments(filter),
      Order.find(filter)
        .populate('productId', 'name price category')
        .sort('-createdAt')
        .skip(skip)
        .limit(limit)
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return res.status(200).json({
      success: true,
      count: orders.length,
      total,
      page,
      totalPages,
      data: orders
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get order details by ID
 * @route   GET /api/orders/:id
 * @access  Public
 */
const getOrderById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const order = await Order.findById(id).populate('productId', 'name price category stock');

    if (!order) {
      return res.status(404).json({
        success: false,
        message: `Order with ID '${id}' not found`
      });
    }

    return res.status(200).json({
      success: true,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update order status
 * @route   PATCH /api/orders/:id/status
 * @access  Public
 */
const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: `Order with ID '${id}' not found`
      });
    }

    const previousStatus = order.status;
    const newStatus = status.toUpperCase();

    if (previousStatus === newStatus) {
      return res.status(200).json({
        success: true,
        message: `Order status is already '${newStatus}'`,
        data: order
      });
    }

    let stockDelta = 0;

    // If transitioning to CANCELLED from a non-cancelled state, restore product stock
    if (newStatus === 'CANCELLED' && previousStatus !== 'CANCELLED') {
      await Product.findByIdAndUpdate(order.productId, {
        $inc: { stock: order.quantity }
      });
      stockDelta = order.quantity;
    }

    // If transitioning from CANCELLED to PENDING or CONFIRMED, re-deduct stock
    if (previousStatus === 'CANCELLED' && (newStatus === 'CONFIRMED' || newStatus === 'PENDING')) {
      const updatedProduct = await Product.findOneAndUpdate(
        { _id: order.productId, stock: { $gte: order.quantity } },
        { $inc: { stock: -order.quantity } },
        { new: true }
      );

      if (!updatedProduct) {
        return res.status(400).json({
          success: false,
          message: 'Cannot reactivate order: insufficient product stock available'
        });
      }
      stockDelta = -order.quantity;
    }

    try {
      order.status = newStatus;
      await order.save();
    } catch (saveError) {
      if (stockDelta !== 0) {
        await Product.findByIdAndUpdate(order.productId, {
          $inc: { stock: -stockDelta }
        });
      }
      throw saveError;
    }

    if (stockDelta !== 0) {
      await Promise.all([
        delCache(`products:item:${order.productId}`),
        delCachePattern('products:list:*')
      ]);
    }

    return res.status(200).json({
      success: true,
      message: `Order status updated to '${newStatus}'`,
      data: order
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  placeOrder,
  getOrders,
  getOrderById,
  updateOrderStatus
};

