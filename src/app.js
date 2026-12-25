const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const apiRoutes = require('./routes/index');
const notFound = require('./middlewares/notFound.middleware');
const errorHandler = require('./middlewares/errorHandler.middleware');

const app = express();

// Security Middlewares
app.use(helmet());
app.use(cors());

// Request Parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));

// Logging (skip in test mode to keep test output clean)
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Root endpoint info
app.get('/', (req, res) => {
  res.status(200).json({
    name: 'E-Commerce Product and Order API',
    version: '1.0.0',
    documentation: '/api/health',
    endpoints: {
      products: '/api/products',
      orders: '/api/orders'
    }
  });
});

// Mount API routes under /api
app.use('/api', apiRoutes);

// 404 Handler for undefined routes
app.use(notFound);

// Centralized Global Error Handler
app.use(errorHandler);

module.exports = app;

