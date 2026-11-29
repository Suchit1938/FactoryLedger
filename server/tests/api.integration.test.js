const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { clearTestCollections, setupTestEnv, teardownTestEnv } = require('./testDb');

let app;
let authHeader;

async function createProduct(overrides = {}) {
  const response = await request(app)
    .post('/api/products')
    .set('Authorization', authHeader)
    .send({
      name: 'Paper Tea Cup',
      category: 'Spectra',
      variety: '55',
      rateMode: 'packet',
      rate: 50,
      currentStock: 20,
      lowStockThreshold: 5,
      ...overrides,
    });

  return response;
}

async function createCustomer(overrides = {}) {
  const response = await request(app)
    .post('/api/customers')
    .set('Authorization', authHeader)
    .send({
      name: 'Sharma Traders',
      phone: '9876543210',
      address: 'Industrial Area',
      openingDue: 0,
      ...overrides,
    });

  return response;
}

test.before(async () => {
  app = await setupTestEnv();
  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'owner@test.local',
    password: 'Password123!',
  });
  assert.equal(loginRes.status, 200);
  authHeader = `Bearer ${loginRes.body.token}`;
});

test.beforeEach(async () => {
  await clearTestCollections();
});

test.after(async () => {
  await teardownTestEnv();
});

test('health and auth endpoints enforce credentials and tokens', async () => {
  const health = await request(app).get('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');

  const unauthMe = await request(app).get('/api/auth/me');
  assert.equal(unauthMe.status, 401);

  const badLogin = await request(app).post('/api/auth/login').send({
    email: 'owner@test.local',
    password: 'WrongPassword',
  });
  assert.equal(badLogin.status, 401);

  const me = await request(app).get('/api/auth/me').set('Authorization', authHeader);
  assert.equal(me.status, 200);
  assert.equal(me.body.user.email, 'owner@test.local');
});

test('settings API omits gstNumber and persists company details', async () => {
  const initial = await request(app).get('/api/settings').set('Authorization', authHeader);
  assert.equal(initial.status, 200);
  assert.equal('gstNumber' in initial.body.settings, false);

  const updated = await request(app)
    .put('/api/settings')
    .set('Authorization', authHeader)
    .send({
      companyName: 'CupWorks India',
      phone: '+91 98765 00001',
      address: 'Plot 12, Phase 2',
      logoUrl: 'https://example.com/logo.png',
      footerNote: 'Goods once sold will not be taken back.',
      billTitle: 'Factory Dispatch Slip',
      defaultTax: 0,
      defaultDiscount: 0,
    });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.settings.companyName, 'CupWorks India');
  assert.equal(updated.body.settings.phone, '919876500001');
  assert.equal('gstNumber' in updated.body.settings, false);

  const invalidLogo = await request(app)
    .put('/api/settings')
    .set('Authorization', authHeader)
    .send({
      companyName: 'CupWorks India',
      logoUrl: 'ftp://bad.example.com/logo.png',
      defaultTax: 0,
      defaultDiscount: 0,
    });
  assert.equal(invalidLogo.status, 400);
});

test('customers API handles CRUD, duplicate phone rejection, and soft deactivation', async () => {
  const created = await createCustomer({ openingDue: 250 });
  assert.equal(created.status, 201);
  assert.equal(created.body.customer.currentDue, 250);

  const duplicate = await createCustomer({ name: 'Another Buyer', phone: '98765 43210' });
  assert.equal(duplicate.status, 409);

  const list = await request(app)
    .get('/api/customers')
    .query({ search: 'Sharma', status: 'active' })
    .set('Authorization', authHeader);
  assert.equal(list.status, 200);
  assert.equal(list.body.customers.length, 1);

  const deactivated = await request(app)
    .patch(`/api/customers/${created.body.customer.id}/deactivate`)
    .set('Authorization', authHeader);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.customer.isActive, false);
});

test('products API validates stock rules, tracks movements, and blocks inactive stock-in', async () => {
  const negative = await createProduct({ currentStock: -5 });
  assert.equal(negative.status, 400);

  const created = await createProduct({ currentStock: 3, lowStockThreshold: 5 });
  assert.equal(created.status, 201);
  assert.equal(created.body.product.isLowStock, true);
  const productId = created.body.product.id;

  const restocked = await request(app)
    .patch(`/api/products/${productId}/stock-in`)
    .set('Authorization', authHeader)
    .send({ quantity: 10, reason: 'purchase', note: 'Morning shift' });
  assert.equal(restocked.status, 200);
  assert.equal(restocked.body.product.currentStock, 13);
  assert.equal(restocked.body.product.isLowStock, false);

  const detail = await request(app).get(`/api/products/${productId}`).set('Authorization', authHeader);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.movements.length, 2);

  await request(app).patch(`/api/products/${productId}/deactivate`).set('Authorization', authHeader);
  const inactiveStockIn = await request(app)
    .patch(`/api/products/${productId}/stock-in`)
    .set('Authorization', authHeader)
    .send({ quantity: 2, reason: 'purchase' });
  assert.equal(inactiveStockIn.status, 400);

  // Plastics category: name is required, size is optional, and distinct names do not collide
  const missingName = await createProduct({ name: '', category: 'plastics', variety: '' });
  assert.equal(missingName.status, 400);

  const flora = await createProduct({ name: 'Flora', category: 'plastics', variety: '' });
  assert.equal(flora.status, 201);
  assert.equal(flora.body.product.displayName, 'Flora (Plastics)');

  const mcd = await createProduct({ name: 'MCD', category: 'plastics', variety: '' });
  assert.equal(mcd.status, 201);
  assert.equal(mcd.body.product.displayName, 'MCD (Plastics)');

  const plasticGlass250 = await createProduct({
    name: 'Plastic Glass',
    category: 'plastics',
    variety: '250ml',
  });
  assert.equal(plasticGlass250.status, 201);
  assert.equal(plasticGlass250.body.product.displayName, 'Plastic Glass (Plastics / 250ml)');

  const duplicateFlora = await createProduct({ name: 'flora', category: 'plastics', variety: '' });
  assert.equal(duplicateFlora.status, 409);
});

test('bills API recalculates totals, rolls back insufficient stock, supports cancel, and prevents negative concurrent stock', async () => {
  const customerRes = await createCustomer();
  const customerId = customerRes.body.customer.id;

  const productA = await createProduct({
    name: 'Paper Tea Cup',
    category: 'Spectra',
    variety: '55',
    rateMode: 'packet',
    rate: 20,
    currentStock: 5,
  });
  const productB = await createProduct({
    name: 'Paper Tea Cup',
    category: 'Non-Spectra',
    variety: '85',
    rateMode: 'piece',
    rate: 0.5,
    currentStock: 2,
  });
  const plasticFlora = await createProduct({
    name: 'Flora',
    category: 'plastics',
    variety: '',
    rateMode: 'packet',
    rate: 30,
    currentStock: 4,
  });
  assert.equal(plasticFlora.status, 201);

  // Rollback check: item 1 has enough stock, item 2 does not
  const rollbackAttempt = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [
        { product: productA.body.product.id, quantity: 2, packetCountPerCarton: 10, rate: 20, rateMode: 'packet' },
        { product: productB.body.product.id, quantity: 10, packagingSize: 30, packetCountPerCarton: 10, rate: 0.5, rateMode: 'piece' },
      ],
      paidAmount: 0,
    });
  assert.equal(rollbackAttempt.status, 400);

  const productAAfterFail = await request(app)
    .get(`/api/products/${productA.body.product.id}`)
    .set('Authorization', authHeader);
  assert.equal(productAAfterFail.body.product.currentStock, 5);

  // Piece-rate bill line must supply packagingSize at billing time
  const missingPackaging = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [
        { product: productB.body.product.id, quantity: 1, packetCountPerCarton: 10, rate: 0.5, rateMode: 'piece' },
      ],
      paidAmount: 0,
    });
  assert.equal(missingPackaging.status, 400);

  // Valid bill: 2 cartons of productA (20 * 10 * 2 = 400) + 1 carton of productB (30 * 0.5 * 10 * 1 = 150) + 1 carton of Flora (30 * 5 * 1 = 150) = 700
  const billRes = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [
        { product: productA.body.product.id, quantity: 2, packetCountPerCarton: 10, rate: 20, rateMode: 'packet' },
        { product: productB.body.product.id, quantity: 1, packagingSize: 30, packetCountPerCarton: 10, rate: 0.5, rateMode: 'piece' },
        { product: plasticFlora.body.product.id, quantity: 1, packetCountPerCarton: 5, rate: 30, rateMode: 'packet' },
      ],
      discount: 50,
      tax: 0,
      paidAmount: 0,
    });
  assert.equal(billRes.status, 201, JSON.stringify(billRes.body));
  assert.equal(billRes.body.bill.subtotal, 700);
  assert.equal(billRes.body.bill.total, 650);
  assert.equal(billRes.body.bill.dueAmount, 650);
  assert.equal(billRes.body.bill.status, 'unpaid');
  assert.equal('gstNumber' in billRes.body.bill.companySnapshot, false);

  // Cancel bill restores stock and clears due
  const cancelRes = await request(app)
    .patch(`/api/bills/${billRes.body.bill.id}/cancel`)
    .set('Authorization', authHeader)
    .send({ reason: 'Wrong customer entry' });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.bill.status, 'cancelled');

  const productAAfterCancel = await request(app)
    .get(`/api/products/${productA.body.product.id}`)
    .set('Authorization', authHeader);
  assert.equal(productAAfterCancel.body.product.currentStock, 5);

  // Concurrent stock save check on productB (currently 2 in stock)
  const [race1, race2] = await Promise.all([
    request(app)
      .post('/api/bills')
      .set('Authorization', authHeader)
      .send({
        customer: customerId,
        items: [{ product: productB.body.product.id, quantity: 2, packagingSize: 30, packetCountPerCarton: 10, rate: 0.5, rateMode: 'piece' }],
        paidAmount: 0,
      }),
    request(app)
      .post('/api/bills')
      .set('Authorization', authHeader)
      .send({
        customer: customerId,
        items: [{ product: productB.body.product.id, quantity: 2, packagingSize: 30, packetCountPerCarton: 10, rate: 0.5, rateMode: 'piece' }],
        paidAmount: 0,
      }),
  ]);

  const statuses = [race1.status, race2.status].sort();
  assert.deepEqual(statuses, [201, 400]);

  const productBAfterRace = await request(app)
    .get(`/api/products/${productB.body.product.id}`)
    .set('Authorization', authHeader);
  assert.equal(productBAfterRace.body.product.currentStock, 0);
});

test('payments API allocates FIFO across oldest unpaid bills and updates reports', async () => {
  const customerRes = await createCustomer();
  const customerId = customerRes.body.customer.id;

  const productRes = await createProduct({
    rateMode: 'packet',
    rate: 100,
    packetCountPerCarton: 1,
    currentStock: 10,
  });
  const productId = productRes.body.product.id;

  const bill1 = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({ customer: customerId, items: [{ product: productId, quantity: 2, rate: 100, rateMode: 'packet' }], paidAmount: 0 });
  const bill2 = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({ customer: customerId, items: [{ product: productId, quantity: 3, rate: 100, rateMode: 'packet' }], paidAmount: 0 });
  assert.equal(bill1.status, 201);
  assert.equal(bill2.status, 201);

  const overpay = await request(app)
    .post('/api/payments')
    .set('Authorization', authHeader)
    .send({ customer: customerId, amount: 600, method: 'upi' });
  assert.equal(overpay.status, 400);

  const payment = await request(app)
    .post('/api/payments')
    .set('Authorization', authHeader)
    .send({ customer: customerId, amount: 350, method: 'upi', note: 'Part settlement' });
  assert.equal(payment.status, 201);
  assert.equal(payment.body.payment.allocations.length, 2);
  assert.equal(payment.body.payment.allocations[0].amount, 200);
  assert.equal(payment.body.payment.allocations[1].amount, 150);

  const updatedBill1 = await request(app)
    .get(`/api/bills/${bill1.body.bill.id}`)
    .set('Authorization', authHeader);
  const updatedBill2 = await request(app)
    .get(`/api/bills/${bill2.body.bill.id}`)
    .set('Authorization', authHeader);
  assert.equal(updatedBill1.body.bill.status, 'paid');
  assert.equal(updatedBill2.body.bill.status, 'partial');
  assert.equal(updatedBill2.body.bill.dueAmount, 150);

  const dashboard = await request(app).get('/api/reports/dashboard').set('Authorization', authHeader);
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.metrics.totalOutstanding, 150);
  assert.equal(dashboard.body.metrics.todaySales, 500);
});
