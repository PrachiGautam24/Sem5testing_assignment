const request = require('supertest');
const { expect } = require('chai');
const app = require('../src/app');
const Product = require('../src/models/product.model');
const Order = require('../src/models/order.model');
const mongoose = require('mongoose');

describe('Order Management API (/api/orders)', () => {
  let product;

  beforeEach(async () => {
    product = await Product.create({
      name: 'Mechanical Keyboard RGB',
      description: 'Hot-swappable mechanical keyboard',
      price: 120.0,
      category: 'Peripherals',
      stock: 15
    });
  });

  describe('POST /api/orders', () => {
    it('should place an order successfully, calculate total on server, and deduct stock', async () => {
      const orderPayload = {
        customerName: 'Jane Doe',
        customerEmail: 'jane.doe@example.com',
        productId: product._id.toString(),
        quantity: 3
      };

      const res = await request(app)
        .post('/api/orders')
        .send(orderPayload)
        .expect(201);

      expect(res.body.success).to.be.true;
      expect(res.body.message).to.equal('Order placed successfully');
      expect(res.body.data).to.have.property('id');
      expect(res.body.data.customerName).to.equal(orderPayload.customerName);
      expect(res.body.data.customerEmail).to.equal(orderPayload.customerEmail);
      expect(res.body.data.quantity).to.equal(3);
      // Total amount should be calculated strictly on server: 120 * 3 = 360
      expect(res.body.data.totalAmount).to.equal(360.0);
      expect(res.body.data.status).to.equal('PENDING');

      // Verify stock was reduced in database from 15 to 12
      const updatedProduct = await Product.findById(product._id);
      expect(updatedProduct.stock).to.equal(12);
    });

    it('should reject order if client attempts to provide totalAmount', async () => {
      const orderPayload = {
        customerName: 'John Hacker',
        customerEmail: 'john@example.com',
        productId: product._id.toString(),
        quantity: 2,
        totalAmount: 1.00 // Client attempts to override price
      };

      const res = await request(app)
        .post('/api/orders')
        .send(orderPayload)
        .expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.equal('Validation failed');
      const totalAmountError = res.body.errors.find((err) => err.field === 'totalAmount');
      expect(totalAmountError).to.exist;
      expect(totalAmountError.message).to.include('totalAmount');

      // Verify stock was NOT deducted
      const unchangedProduct = await Product.findById(product._id);
      expect(unchangedProduct.stock).to.equal(15);
    });

    it('should reject order if requested quantity exceeds available stock', async () => {
      const orderPayload = {
        customerName: 'Bob Smith',
        customerEmail: 'bob@example.com',
        productId: product._id.toString(),
        quantity: 20 // Available is only 15
      };

      const res = await request(app)
        .post('/api/orders')
        .send(orderPayload)
        .expect(400);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('Insufficient stock');

      // Verify stock remains untouched
      const unchangedProduct = await Product.findById(product._id);
      expect(unchangedProduct.stock).to.equal(15);
    });

    it('should reject order if product does not exist (404)', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const orderPayload = {
        customerName: 'Alice Brown',
        customerEmail: 'alice@example.com',
        productId: nonExistentId.toString(),
        quantity: 1
      };

      const res = await request(app)
        .post('/api/orders')
        .send(orderPayload)
        .expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('not found');
    });

    it('should reject order with invalid quantity (zero, negative, or decimal)', async () => {
      const zeroQty = {
        customerName: 'Test',
        customerEmail: 'test@example.com',
        productId: product._id.toString(),
        quantity: 0
      };
      await request(app).post('/api/orders').send(zeroQty).expect(400);

      const negativeQty = {
        customerName: 'Test',
        customerEmail: 'test@example.com',
        productId: product._id.toString(),
        quantity: -3
      };
      await request(app).post('/api/orders').send(negativeQty).expect(400);

      const decimalQty = {
        customerName: 'Test',
        customerEmail: 'test@example.com',
        productId: product._id.toString(),
        quantity: 2.5
      };
      await request(app).post('/api/orders').send(decimalQty).expect(400);
    });

    it('should reject order with invalid email address', async () => {
      const invalidEmail = {
        customerName: 'Test User',
        customerEmail: 'not-an-email',
        productId: product._id.toString(),
        quantity: 1
      };

      const res = await request(app)
        .post('/api/orders')
        .send(invalidEmail)
        .expect(400);

      expect(res.body.success).to.be.false;
    });

    it('should reject order with invalid product ID format', async () => {
      const invalidProductId = {
        customerName: 'Test User',
        customerEmail: 'test@example.com',
        productId: 'invalid-id-xyz',
        quantity: 1
      };

      const res = await request(app)
        .post('/api/orders')
        .send(invalidProductId)
        .expect(400);

      expect(res.body.success).to.be.false;
    });
  });

  describe('GET /api/orders', () => {
    beforeEach(async () => {
      await Order.create([
        {
          customerName: 'Customer 1',
          customerEmail: 'c1@example.com',
          productId: product._id,
          quantity: 1,
          totalAmount: 120,
          status: 'PENDING'
        },
        {
          customerName: 'Customer 2',
          customerEmail: 'c2@example.com',
          productId: product._id,
          quantity: 2,
          totalAmount: 240,
          status: 'CONFIRMED'
        },
        {
          customerName: 'Customer 3',
          customerEmail: 'c3@example.com',
          productId: product._id,
          quantity: 1,
          totalAmount: 120,
          status: 'CANCELLED'
        }
      ]);
    });

    it('should list all orders with pagination metadata', async () => {
      const res = await request(app)
        .get('/api/orders')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(3);
      expect(res.body.total).to.equal(3);
      expect(res.body.data).to.be.an('array').with.lengthOf(3);
    });

    it('should filter orders by status', async () => {
      const res = await request(app)
        .get('/api/orders?status=CONFIRMED')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(1);
      expect(res.body.data[0].status).to.equal('CONFIRMED');
    });

    it('should filter orders by customer email', async () => {
      const res = await request(app)
        .get('/api/orders?customerEmail=c2@example.com')
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.count).to.equal(1);
      expect(res.body.data[0].customerName).to.equal('Customer 2');
    });
  });

  describe('GET /api/orders/:id', () => {
    let order;

    beforeEach(async () => {
      order = await Order.create({
        customerName: 'Order Details Customer',
        customerEmail: 'details@example.com',
        productId: product._id,
        quantity: 2,
        totalAmount: 240,
        status: 'PENDING'
      });
    });

    it('should get order details by valid ID with populated product', async () => {
      const res = await request(app)
        .get(`/api/orders/${order._id}`)
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.data.id).to.equal(order._id.toString());
      expect(res.body.data.customerName).to.equal('Order Details Customer');
      expect(res.body.data.productId).to.have.property('name', product.name);
    });

    it('should return 400 for invalid order ID format', async () => {
      const res = await request(app)
        .get('/api/orders/not-a-valid-id')
        .expect(400);

      expect(res.body.success).to.be.false;
    });

    it('should return 404 for non-existent order ID', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .get(`/api/orders/${nonExistentId}`)
        .expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('not found');
    });
  });

  describe('PATCH /api/orders/:id/status', () => {
    let order;

    beforeEach(async () => {
      // Create product with stock 10
      product = await Product.create({
        name: 'Smart Watch',
        price: 250.0,
        category: 'Wearables',
        stock: 10
      });

      // Place order of quantity 2 (so stock drops to 8)
      order = await Order.create({
        customerName: 'Status Customer',
        customerEmail: 'status@example.com',
        productId: product._id,
        quantity: 2,
        totalAmount: 500,
        status: 'PENDING'
      });
      await Product.findByIdAndUpdate(product._id, { $inc: { stock: -2 } });
    });

    it('should update status to CONFIRMED successfully', async () => {
      const res = await request(app)
        .patch(`/api/orders/${order._id}/status`)
        .send({ status: 'CONFIRMED' })
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.data.status).to.equal('CONFIRMED');
    });

    it('should restore product stock when status is updated to CANCELLED', async () => {
      // Stock before cancel is 8
      let p = await Product.findById(product._id);
      expect(p.stock).to.equal(8);

      const res = await request(app)
        .patch(`/api/orders/${order._id}/status`)
        .send({ status: 'CANCELLED' })
        .expect(200);

      expect(res.body.success).to.be.true;
      expect(res.body.data.status).to.equal('CANCELLED');

      // Verify stock was restored by quantity 2 (8 + 2 = 10)
      p = await Product.findById(product._id);
      expect(p.stock).to.equal(10);
    });

    it('should reject invalid status values', async () => {
      const res = await request(app)
        .patch(`/api/orders/${order._id}/status`)
        .send({ status: 'SHIPPED' }) // SHIPPED is not allowed in PENDING, CONFIRMED, CANCELLED
        .expect(400);

      expect(res.body.success).to.be.false;
    });

    it('should return 400 for invalid ID format on status update', async () => {
      const res = await request(app)
        .patch('/api/orders/bad-id-123/status')
        .send({ status: 'CONFIRMED' })
        .expect(400);

      expect(res.body.success).to.be.false;
    });

    it('should return 404 for non-existent order on status update', async () => {
      const nonExistentId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .patch(`/api/orders/${nonExistentId}/status`)
        .send({ status: 'CONFIRMED' })
        .expect(404);

      expect(res.body.success).to.be.false;
      expect(res.body.message).to.include('not found');
    });
  });
});

