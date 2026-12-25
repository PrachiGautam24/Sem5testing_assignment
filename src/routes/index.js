const express = require('express');
const router = express.Router();
const productRoutes = require('./product.routes');
const orderRoutes = require('./order.routes');
const mongoose = require('mongoose');
const { isConnected: isRedisConnected } = require('../config/redis');

// Health Check Endpoint
router.get('/health', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  const redisStatus = isRedisConnected() ? 'connected' : 'offline/bypassed';

  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    services: {
      mongodb: dbStatus,
      redis: redisStatus
    }
  });
});

// Mount Resource Routes
router.use('/products', productRoutes);
router.use('/orders', orderRoutes);

module.exports = router;

