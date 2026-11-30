const mongoose = require('mongoose');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const createApp = require('../src/app');
const { Product } = require('../src/models/Product');
const { Supplier } = require('../src/models/Supplier');
const { ensureOwnerUser } = require('../src/services/ownerService');

let replSet;

async function setupTestEnv() {
  process.env.JWT_SECRET = 'test-jwt-secret-factoryledger';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.OWNER_NAME = 'Test Owner';
  process.env.OWNER_EMAIL = 'owner@test.local';
  process.env.OWNER_PASSWORD = 'Password123!';
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });

  await mongoose.connect(replSet.getUri());
  await Product.syncIndexes();
  await Supplier.syncIndexes();
  await ensureOwnerUser();

  return createApp();
}

async function clearTestCollections() {
  const collections = mongoose.connection.collections;
  for (const [name, collection] of Object.entries(collections)) {
    if (name !== 'users') {
      await collection.deleteMany({});
    }
  }
}

async function teardownTestEnv() {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
}

module.exports = {
  clearTestCollections,
  setupTestEnv,
  teardownTestEnv,
};
