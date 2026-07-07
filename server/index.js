const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDb = require('./src/config/db');
const authRoutes = require('./src/routes/authRoutes');
const billRoutes = require('./src/routes/billRoutes');
const customerRoutes = require('./src/routes/customerRoutes');
const paymentRoutes = require('./src/routes/paymentRoutes');
const productRoutes = require('./src/routes/productRoutes');
const reportRoutes = require('./src/routes/reportRoutes');
const settingsRoutes = require('./src/routes/settingsRoutes');
const { Product } = require('./src/models/Product');
const { ensureOwnerUser } = require('./src/services/ownerService');

dotenv.config();

const app = express();
const port = process.env.PORT || 5000;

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

async function start() {
  await connectDb();
  await Product.syncIndexes();
  await ensureOwnerUser();

  app.listen(port, () => {
    console.log(`FactoryLedger API running on port ${port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start FactoryLedger API:', error.message);
  process.exit(1);
});
