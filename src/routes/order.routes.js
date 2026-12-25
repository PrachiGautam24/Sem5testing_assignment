const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const validate = require('../middlewares/validate.middleware');
const {
  createOrderRules,
  updateOrderStatusRules,
  getOrderByIdRules,
  listOrdersQueryRules
} = require('../validators/order.validator');

// POST /api/orders - Place an order
// GET /api/orders - List orders
router
  .route('/')
  .post(validate(createOrderRules), orderController.placeOrder)
  .get(validate(listOrdersQueryRules), orderController.getOrders);

// GET /api/orders/:id - Get order details
router
  .route('/:id')
  .get(validate(getOrderByIdRules), orderController.getOrderById);

// PATCH /api/orders/:id/status - Update order status
router
  .route('/:id/status')
  .patch(validate(updateOrderStatusRules), orderController.updateOrderStatus);

module.exports = router;

