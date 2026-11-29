const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const billRoutes = require('./routes/billRoutes');
const customerRoutes = require('./routes/customerRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const productRoutes = require('./routes/productRoutes');
const reportRoutes = require('./routes/reportRoutes');
const settingsRoutes = require('./routes/settingsRoutes');

function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'FactoryLedger API' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/bills', billRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use((err, _req, res, _next) => {
    const isDuplicateProduct =
      err.code === 11000 &&
      err.keyPattern?.category &&
      err.keyPattern?.variety &&
      err.keyPattern?.packagingSize;
    const status = isDuplicateProduct ? 409 : err.statusCode || 500;

    res.status(status).json({
      message: isDuplicateProduct
        ? 'This product is already added with the same category, cup size, cups per packet, and packets per carton'
        : err.message || 'Something went wrong',
    });
  });

  return app;
}

module.exports = createApp;
