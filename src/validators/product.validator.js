const { body, param, query } = require('express-validator');
const mongoose = require('mongoose');

const validateMongoId = (field = 'id') => {
  return param(field)
    .custom((val) => mongoose.Types.ObjectId.isValid(val))
    .withMessage(`Invalid product ID format: must be a 24-character hex string`);
};

const createProductRules = [
  body('name')
    .exists({ checkFalsy: true })
    .withMessage('Product name is required')
    .isString()
    .withMessage('Product name must be a string')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Product name must be between 1 and 200 characters'),

  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim(),

  body('price')
    .exists({ checkNull: true })
    .withMessage('Price is required')
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number (0 or greater)'),

  body('category')
    .exists({ checkFalsy: true })
    .withMessage('Category is required')
    .isString()
    .withMessage('Category must be a string')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Category must be between 1 and 100 characters'),

  body('stock')
    .exists({ checkNull: true })
    .withMessage('Stock is required')
    .isInt({ min: 0 })
    .withMessage('Stock must be a non-negative integer (0 or greater)')
];

const updateProductRules = [
  validateMongoId('id'),

  body('name')
    .optional()
    .isString()
    .withMessage('Product name must be a string')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Product name must be between 1 and 200 characters'),

  body('description')
    .optional()
    .isString()
    .withMessage('Description must be a string')
    .trim(),

  body('price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number (0 or greater)'),

  body('category')
    .optional()
    .isString()
    .withMessage('Category must be a string')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Category must be between 1 and 100 characters'),

  body('stock')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Stock must be a non-negative integer (0 or greater)'),

  body().custom((value, { req }) => {
    const allowedFields = ['name', 'description', 'price', 'category', 'stock'];
    const hasAtLeastOne = allowedFields.some((field) => req.body[field] !== undefined);
    if (!hasAtLeastOne) {
      throw new Error('At least one field (name, description, price, category, stock) must be provided for update');
    }
    return true;
  })
];

const getProductByIdRules = [
  validateMongoId('id')
];

const deleteProductRules = [
  validateMongoId('id')
];

const listProductsQueryRules = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be an integer between 1 and 100'),
  query('category')
    .optional()
    .isString()
    .trim(),
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('minPrice must be non-negative'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('maxPrice must be non-negative')
];

module.exports = {
  createProductRules,
  updateProductRules,
  getProductByIdRules,
  deleteProductRules,
  listProductsQueryRules
};

