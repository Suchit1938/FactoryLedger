const express = require('express');
const cors = require('cors');
const adminRoutes = require('./routes/adminRoutes');
const authRoutes = require('./routes/authRoutes');
const billRoutes = require('./routes/billRoutes');
const customerRoutes = require('./routes/customerRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const productRoutes = require('./routes/productRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');
const reportRoutes = require('./routes/reportRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const staffRoutes = require('./routes/staffRoutes');
const supplierPaymentRoutes = require('./routes/supplierPaymentRoutes');
const supplierRoutes = require('./routes/supplierRoutes');

function isAllowedOrigin(origin) {
  if (!origin) {
    return true;
  }

  const configuredOrigins = String(process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (configuredOrigins.includes(origin)) {
    return true;
  }

  return (
    process.env.NODE_ENV !== 'production' &&
    /^http:\/\/(localhost|127\.0\.0\.1):517\d$/.test(origin)
  );
}

function createApp() {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'FactoryLedger API' });
  });

  app.use('/api/admin', adminRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/bills', billRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/expenses', expenseRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/purchases', purchaseRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/supplier-payments', supplierPaymentRoutes);
  app.use('/api/suppliers', supplierRoutes);

  app.use((err, _req, res, _next) => {
    const isDuplicateProduct =
      err.code === 11000 &&
      err.keyPattern?.name &&
      err.keyPattern?.category &&
      err.keyPattern?.variety;
    const status = isDuplicateProduct ? 409 : err.statusCode || 500;

    res.status(status).json({
      message: isDuplicateProduct
        ? 'This product is already added with the same name, category, and size'
        : err.message || 'Something went wrong',
    });
  });

  return app;
}

module.exports = createApp;
