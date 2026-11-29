const dotenv = require('dotenv');
const connectDb = require('./src/config/db');
const createApp = require('./src/app');
const { Product } = require('./src/models/Product');
const { ensureOwnerUser } = require('./src/services/ownerService');

dotenv.config();

const app = createApp();
const port = process.env.PORT || 5000;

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
