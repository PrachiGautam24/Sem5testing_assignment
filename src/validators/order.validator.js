const { body, param, query } = require('express-validator');
const mongoose = require('mongoose');

const validateMongoId = (field = 'id') => {
  return param(field)
    .custom((val) => mongoose.Types.ObjectId.isValid(val))
    .withMessage(`Invalid order ID format: must be a 24-character hex string`);
};

const createOrderRules = [
  body('customerName')
    .exists({ checkFalsy: true })
    .withMessage('Customer name is required')
    .isString()
    .withMessage('Customer name must be a string')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Customer name must be between 1 and 100 characters'),

  body('customerEmail')
    .exists({ checkFalsy: true })
    .withMessage('Customer email is required')
    .isEmail()
    .withMessage('Customer email must be a valid email address')
    .normalizeEmail(),

  body('productId')
    .exists({ checkFalsy: true })
    .withMessage('Product ID is required')
    .custom((val) => mongoose.Types.ObjectId.isValid(val))
    .withMessage('Product ID must be a valid 24-character hex string'),

  body('quantity')
    .exists({ checkNull: true })
    .withMessage('Quantity is required')
    .isInt({ min: 1 })
    .withMessage('Quantity must be a positive integer (at least 1)'),

  body('totalAmount').custom((value, { req }) => {
    if (req.body.totalAmount !== undefined) {
      throw new Error(
        "Field 'totalAmount' must not be provided by client; total amount is calculated strictly on the server"
      );
    }
    return true;
  })
];

const updateOrderStatusRules = [
  validateMongoId('id'),

  body('status')
    .exists({ checkFalsy: true })
    .withMessage('Status is required')
    .isIn(['PENDING', 'CONFIRMED', 'CANCELLED'])
    .withMessage("Status must be one of: 'PENDING', 'CONFIRMED', 'CANCELLED'")
];

const getOrderByIdRules = [
  validateMongoId('id')
];

const listOrdersQueryRules = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be an integer between 1 and 100'),
  query('status')
    .optional()
    .isIn(['PENDING', 'CONFIRMED', 'CANCELLED'])
    .withMessage("Status filter must be one of: 'PENDING', 'CONFIRMED', 'CANCELLED'"),
  query('customerEmail')
    .optional()
    .isEmail()
    .withMessage('customerEmail filter must be a valid email address')
];

module.exports = {
  createOrderRules,
  updateOrderStatusRules,
  getOrderByIdRules,
  listOrdersQueryRules
};

