const express = require('express');
const router = express.Router();
const productController = require('../controllers/product.controller');
const validate = require('../middlewares/validate.middleware');
const {
  cacheResponse,
  buildProductListCacheKey,
  buildProductItemCacheKey
} = require('../middleware/cache.middleware');
const {
  createProductRules,
  updateProductRules,
  getProductByIdRules,
  deleteProductRules,
  listProductsQueryRules
} = require('../validators/product.validator');

// POST /api/products - Create a product
// GET /api/products - List products (cached in Redis for 60s)
router
  .route('/')
  .post(validate(createProductRules), productController.createProduct)
  .get(
    validate(listProductsQueryRules),
    cacheResponse((req) => buildProductListCacheKey(req.query)),
    productController.getProducts
  );

// GET /api/products/:id - Get one product (cached in Redis for 60s)
// PUT /api/products/:id - Update a product
// DELETE /api/products/:id - Delete a product
router
  .route('/:id')
  .get(
    validate(getProductByIdRules),
    cacheResponse((req) => buildProductItemCacheKey(req.params.id)),
    productController.getProductById
  )
  .put(validate(updateProductRules), productController.updateProduct)
  .delete(validate(deleteProductRules), productController.deleteProduct);

module.exports = router;
