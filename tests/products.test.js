const request = require('supertest');
const { expect } = require('chai');
const app = require('../src/app');
const Product = require('../src/models/product.model');
const mongoose = require('mongoose');

describe('Product Management API (/api/products)', () => {
  const sampleProduct = {
    name: 'Wireless Noise-Canceling Headphones',
    description: 'High-fidelity audio with active noise cancellation',
    price: 199.99,
    category: 'Electronics',
    stock: 50
  };

  describe('POST /api/products', () => {
    it('should create a product with valid data and return 201', async () => {
      const res = await request(app)
        .post('/api/products')
        .send(sampleProduct)
        .expect(201);

      expect(res.body.success).to.be.true;
      expect(res.body.message).to.equal('Product created successfully');
      expect(res.body.data).to.have.property('id');
      expect(res.body.data.name).to.equal(sampleProduct.name);
      expect(res.body.data.price).to.equal(sampleProduct.price);
      expect(res.body.data.stock).to.equal(sampleProduct.stock);
      expect(res.body.data.category).to.equal(sampleProduct.category);
      expect(res.body.data).to.have.property('createdAt');
    });

    it('should reject creation with negative price and return 400', async () => {
      const invalidProduct = { ...sampleProduct, price: -10.5 };
      const res = await request(app)
        .post('/api/products')
        .send(invalidProduct)
        .expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal('Validation failed');
      const priceError = res.body.errors.find((err) => err.field === 'price');
      expect(priceError).to.exist;
    });

    it('should reject creation with negative stock and return 400', async () => {
      const invalidProduct = { ...sampleProduct, stock: -5 };
      const res = await request(app)
        .post('/api/products')
        .send(invalidProduct)
        .expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal('Validation failed');
      const stockError = res.body.errors.find((err) => err.field === 'stock');
      expect(stockError).to.exist;
    });

    it('should reject creation with non-integer stock and return 400', async () => {
      const invalidProduct = { ...sampleProduct, stock: 4.5 };
      const res = await request(app)
        .post('/api/products')
        .send(invalidProduct)
        .expect(400);

      expect(res.body.success).to.be.false;
      const stockError = res.body.errors.find((err) => err.field === 'stock');
      expect(stockError).to.exist;
    });

    it('should reject creation when required fields are missing', async () => {
      const res = await request(app)
        .post('/api/products')
        .send({})
        .expect(400);

      expect(res.body.success).to.be.false;
      const fields = res.body.errors.map((e) => e.field);
      expect(fields).to.include('name');
      expect(fields).to.include('price');
      expect(fields).to.include('category');
      expect(fields).to.include('stock');
    });
  });

  describe('GET /api/products', () => {
    beforeEach(async () => {
      await Product.create([
        { name: 'Laptop', price: 999.99, category: 'Computers', stock: 10 },
        { name: 'Mouse', price: 29.99, category: 'Accessories', stock: 100 },
        { name: 'Keyboard', price: 79.99, category: 'Accessories', stock: 50 }
      ]);
    });

    it('should list all products with pagination metadata', async () => {
      const res = await request(app)
        .get('/api/products')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(3);
      expect(res.body.total).to.equal(3);
      expect(res.body.data).to.be.an('array').with.lengthOf(3);
    });

    it('should support pagination via page and limit query params', async () => {
      const res = await request(app)
        .get('/api/products?page=1&limit=2')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(2);
      expect(res.body.total).to.equal(3);
      expect(res.body.page).to.equal(1);
      expect(res.body.totalPages).to.equal(2);
    });

    it('should filter products by category', async () => {
      const res = await request(app)
        .get('/api/products?category=Accessories')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(2);
      res.body.data.forEach((p) => {
        expect(p.category).to.equal('Accessories');
      });
    });

    it('should filter products by minPrice and maxPrice', async () => {
      const res = await request(app)
        .get('/api/products?minPrice=50&maxPrice=100')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(1);
      expect(res.body.data[0].name).to.equal('Keyboard');
    });

    it('should return X-Cache: MISS then X-Cache: HIT on product list', async () => {
      // First call (cache miss)
      const res1 = await request(app).get('/api/products?limit=5').expect(200);
      expect(res1.headers['x-cache']).to.equal('MISS');

      // Second call (cache hit)
      const res2 = await request(app).get('/api/products?limit=5').expect(200);
      expect(res2.headers['x-cache']).to.equal('HIT');
      expect(res2.body.data.length).to.equal(res1.body.data.length);
    });

    it('should invalidate list cache after creating a new product', async () => {
      const res1 = await request(app).get('/api/products').expect(200);
      expect(res1.headers['x-cache']).to.equal('MISS');
      expect(res1.body.total).to.equal(3);

      const res2 = await request(app).get('/api/products').expect(200);
      expect(res2.headers['x-cache']).to.equal('HIT');

      await request(app).post('/api/products').send(sampleProduct).expect(201);

      const res3 = await request(app).get('/api/products').expect(200);
      expect(res3.headers['x-cache']).to.equal('MISS');
      expect(res3.body.total).to.equal(4);
    });
  });

  describe('GET /api/products/:id', () => {
    let createdProduct;

    beforeEach(async () => {
      createdProduct = await Product.create(sampleProduct);
    });

    it('should get a single product by valid ID', async () => {
      const res = await request(app)
        .get(`/api/products/${createdProduct._id}`)
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.data.id).to.equal(createdProduct._id.toString());
      expect(res.body.data.name).to.equal(sampleProduct.name);
      expect(res.headers['x-cache']).to.equal('MISS');
    });

    it('should return X-Cache: MISS then X-Cache: HIT for single product', async () => {
      const resMiss = await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      expect(resMiss.headers['x-cache']).to.equal('MISS');

      const resHit = await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      expect(resHit.headers['x-cache']).to.equal('HIT');
      expect(resHit.body.data.name).to.equal(sampleProduct.name);
    });

    it('should invalidate cache on update and return fresh product details', async () => {
      // Populate both item and list cache
      const listMiss = await request(app).get('/api/products').expect(200);
      expect(listMiss.headers['x-cache']).to.equal('MISS');
      const itemMiss = await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      expect(itemMiss.headers['x-cache']).to.equal('MISS');

      // Confirm cache HIT before update
      const itemHit = await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      expect(itemHit.headers['x-cache']).to.equal('HIT');

      // Update product
      await request(app)
        .put(`/api/products/${createdProduct._id}`)
        .send({ name: 'Updated Fresh Name', price: 249.99 })
        .expect(200);

      // Next reads must MISS and return fresh data
      const itemAfterUpdate = await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      expect(itemAfterUpdate.headers['x-cache']).to.equal('MISS');
      expect(itemAfterUpdate.body.data.name).to.equal('Updated Fresh Name');
      expect(itemAfterUpdate.body.data.price).to.equal(249.99);

      const listAfterUpdate = await request(app).get('/api/products').expect(200);
      expect(listAfterUpdate.headers['x-cache']).to.equal('MISS');
      expect(listAfterUpdate.body.data[0].name).to.equal('Updated Fresh Name');
    });

    it('should invalidate cache on delete and return 404 afterward', async () => {
      // Populate both item and list cache
      await request(app).get('/api/products').expect(200);
      await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      const itemHit = await request(app).get(`/api/products/${createdProduct._id}`).expect(200);
      expect(itemHit.headers['x-cache']).to.equal('HIT');

      // Delete product
      await request(app).delete(`/api/products/${createdProduct._id}`).expect(200);

      // Item must return 404 (not stale cached 200) and list must MISS with 0 items
      const itemAfterDelete = await request(app).get(`/api/products/${createdProduct._id}`).expect(404);
      expect(itemAfterDelete.headers['x-cache']).to.equal('MISS');

      const listAfterDelete = await request(app).get('/api/products').expect(200);
      expect(listAfterDelete.headers['x-cache']).to.equal('MISS');
      expect(listAfterDelete.body.total).to.equal(0);
    });

    it('should return 400 for an invalid ID format', async () => {
      const res = await request(app)
        .get('/api/products/invalid-id-123')
        .expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal('Validation failed');
    });

    it('should return 404 for a non-existent product ID', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .get(`/api/products/${nonExistentId}`)
        .expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('not found');
    });
  });

  describe('PUT /api/products/:id', () => {
    let createdProduct;

    beforeEach(async () => {
      createdProduct = await Product.create(sampleProduct);
    });

    it('should update product fields successfully and return 200', async () => {
      const updates = {
        name: 'Updated Headphone Name',
        price: 179.99,
        stock: 45
      };

      const res = await request(app)
        .put(`/api/products/${createdProduct._id}`)
        .send(updates)
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.message).to.equal('Product updated successfully');
      expect(res.body.data.name).to.equal(updates.name);
      expect(res.body.data.price).to.equal(updates.price);
      expect(res.body.data.stock).to.equal(updates.stock);
    });

    it('should reject update with negative price and return 400', async () => {
      const res = await request(app)
        .put(`/api/products/${createdProduct._id}`)
        .send({ price: -25 })
        .expect(400);

      expect(res.body.success).to.be.false;
      const priceError = res.body.errors.find((err) => err.field === 'price');
      expect(priceError).to.exist;
    });

    it('should reject update with negative stock and return 400', async () => {
      const res = await request(app)
        .put(`/api/products/${createdProduct._id}`)
        .send({ stock: -1 })
        .expect(400);

      expect(res.body.success).to.be.false;
      const stockError = res.body.errors.find((err) => err.field === 'stock');
      expect(stockError).to.exist;
    });

    it('should return 400 for invalid ID format on update', async () => {
      const res = await request(app)
        .put('/api/products/invalid-id')
        .send({ price: 99 })
        .expect(400);

      expect(res.body.success).to.be.false;
    });

    it('should return 404 for non-existent product on update', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .put(`/api/products/${nonExistentId}`)
        .send({ price: 99.99 })
        .expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('not found');
    });
  });

  describe('DELETE /api/products/:id', () => {
    let createdProduct;

    beforeEach(async () => {
      createdProduct = await Product.create(sampleProduct);
    });

    it('should delete a product and return 200', async () => {
      const res = await request(app)
        .delete(`/api/products/${createdProduct._id}`)
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.message).to.equal('Product deleted successfully');

      // Verify it no longer exists
      const found = await Product.findById(createdProduct._id);
      expect(found).to.be.null;
    });

    it('should return 400 for invalid ID format on delete', async () => {
      const res = await request(app)
        .delete('/api/products/bad-id')
        .expect(400);

      expect(res.body.success).to.be.false;
    });

    it('should return 404 for non-existent product on delete', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .delete(`/api/products/${nonExistentId}`)
        .expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('not found');
    });
  });
});

