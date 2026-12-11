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

  const duplicateWithCountryCode = await createCustomer({ name: 'Another Buyer 2', phone: '+91 98765 43210' });
  assert.equal(duplicateWithCountryCode.status, 409);

  const cupProduct = await createProduct({ category: 'spectra', variety: '55', rateMode: 'piece', rate: 0.45 });
  assert.equal(cupProduct.status, 201);

  const updated = await request(app)
    .put(`/api/customers/${created.body.customer.id}`)
    .set('Authorization', authHeader)
    .send({
      name: 'Sharma Traders Updated',
      phone: '9876543210',
      openingDue: 999,
      rateOverrides: [{ category: 'spectra', variety: '55', rate: 0.4255, rateMode: 'piece' }],
    });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.customer.openingDue, 250);
  assert.equal(updated.body.customer.rateOverrides[0].rate, 0.4255);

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

  const inactiveDuplicate = await createCustomer({ name: 'Reactivate Check', phone: '9876543210' });
  assert.equal(inactiveDuplicate.status, 409);
  assert.match(inactiveDuplicate.body.message, /inactive customer/i);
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

test('suppliers, purchases, stock-in party/rate, and supplier payments/dues work end-to-end', async () => {
  const productRes = await createProduct({
    name: 'Paper Tea Cup',
    category: 'spectra',
    variety: '85',
    rate: 0.5,
    currentStock: 5,
  });
  assert.equal(productRes.status, 201);
  const productId = productRes.body.product.id;

  const supplierRes = await request(app)
    .post('/api/suppliers')
    .set('Authorization', authHeader)
    .send({
      name: 'Kaveri Paper Mills',
      phone: '9876501234',
      openingDue: 100,
    });
  assert.equal(supplierRes.status, 201);
  const supplierId = supplierRes.body.supplier.id;
  assert.equal(supplierRes.body.supplier.currentDue, 100);

  const dupSupplier = await request(app)
    .post('/api/suppliers')
    .set('Authorization', authHeader)
    .send({ name: 'Dup Party', phone: '9876501234' });
  assert.equal(dupSupplier.status, 409);

  const purchase1 = await request(app)
    .post('/api/purchases')
    .set('Authorization', authHeader)
    .send({
      supplier: supplierId,
      supplierBillNumber: 'INV-101',
      items: [{ product: productId, quantity: 4, rate: 500, rateMode: 'carton' }],
      paidAmount: 500,
    });
  assert.equal(purchase1.status, 201);
  assert.equal(purchase1.body.purchase.total, 2000);
  assert.equal(purchase1.body.purchase.dueAmount, 1500);
  assert.equal(purchase1.body.purchase.status, 'partial');

  const purchase2 = await request(app)
    .post('/api/purchases')
    .set('Authorization', authHeader)
    .send({
      supplier: supplierId,
      items: [{ product: productId, quantity: 2, rate: 550, rateMode: 'carton' }],
      paidAmount: 0,
    });
  assert.equal(purchase2.status, 201);
  assert.equal(purchase2.body.purchase.total, 1100);
  assert.equal(purchase2.body.purchase.status, 'unpaid');

  const productAfter = await request(app).get(`/api/products/${productId}`).set('Authorization', authHeader);
  assert.equal(productAfter.status, 200);
  assert.equal(productAfter.body.product.currentStock, 11);
  assert.equal(productAfter.body.movements[0].partyName, 'Kaveri Paper Mills');
  assert.equal(productAfter.body.movements[0].buyingRate, 550);

  const supplierAfter = await request(app).get(`/api/suppliers/${supplierId}`).set('Authorization', authHeader);
  assert.equal(supplierAfter.status, 200);
  assert.equal(supplierAfter.body.supplier.currentDue, 2700);
  assert.equal(supplierAfter.body.supplier.buyingRates[0].rate, 550);

  const overpay = await request(app)
    .post('/api/supplier-payments')
    .set('Authorization', authHeader)
    .send({ supplier: supplierId, amount: 3000, method: 'bank' });
  assert.equal(overpay.status, 400);

  const payRes = await request(app)
    .post('/api/supplier-payments')
    .set('Authorization', authHeader)
    .send({ supplier: supplierId, amount: 1800, method: 'bank', note: 'NEFT settled' });
  assert.equal(payRes.status, 201);
  // Opening due (100) is cleared first, then purchase1 (1500), then purchase2 (200)
  assert.equal(payRes.body.payment.unallocatedAmount, 100);
  assert.equal(payRes.body.payment.allocations.length, 2);
  assert.equal(payRes.body.payment.allocations[0].amount, 1500);
  assert.equal(payRes.body.payment.allocations[1].amount, 200);

  const duesRes = await request(app).get('/api/supplier-payments/dues').set('Authorization', authHeader);
  assert.equal(duesRes.status, 200);
  assert.equal(duesRes.body.dues.length, 1);
  assert.equal(duesRes.body.dues[0].currentDue, 900);
  assert.equal(duesRes.body.dues[0].unpaidPurchases, 1);

  const dashboard = await request(app).get('/api/reports/dashboard').set('Authorization', authHeader);
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.metrics.totalSupplierPayable, 900);

  // Create an unpaid purchase and cancel it cleanly
  const purchase3 = await request(app)
    .post('/api/purchases')
    .set('Authorization', authHeader)
    .send({
      supplier: supplierId,
      items: [{ product: productId, quantity: 3, rate: 550, rateMode: 'carton' }],
      paidAmount: 0,
    });
  assert.equal(purchase3.status, 201);

  const cancelRes = await request(app)
    .patch(`/api/purchases/${purchase3.body.purchase.id}/cancel`)
    .set('Authorization', authHeader)
    .send({ reason: 'Wrong entry' });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.body.purchase.status, 'cancelled');

  const productAfterCancel = await request(app).get(`/api/products/${productId}`).set('Authorization', authHeader);
  assert.equal(productAfterCancel.body.product.currentStock, 11);
});

test('bills API allows multiple lines of the same product with combined stock validation and cancel restore', async () => {
  const customerRes = await createCustomer();
  const customerId = customerRes.body.customer.id;
  const productRes = await createProduct({
    name: 'Paper Cup',
    category: 'non-spectra',
    variety: '55',
    rateMode: 'piece',
    rate: 0.19,
    currentStock: 8,
  });
  const productId = productRes.body.product.id;

  // Combined quantity (5 + 4 = 9) exceeds stock (8) -> should fail without deducting stock
  const overStock = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [
        { product: productId, quantity: 5, packagingSize: 280, packetCountPerCarton: 30, rate: 0.19, rateMode: 'piece' },
        { product: productId, quantity: 4, packagingSize: 250, packetCountPerCarton: 25, rate: 0.2, rateMode: 'piece' },
      ],
      paidAmount: 0,
    });
  assert.equal(overStock.status, 400);

  const stockAfterFail = await request(app).get(`/api/products/${productId}`).set('Authorization', authHeader);
  assert.equal(stockAfterFail.body.product.currentStock, 8);

  // Combined quantity (5 + 2 = 7) fits within stock (8)
  const multiLineBill = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [
        { product: productId, quantity: 5, packagingSize: 280, packetCountPerCarton: 30, rate: 0.19, rateMode: 'piece' },
        { product: productId, quantity: 2, packagingSize: 250, packetCountPerCarton: 25, rate: 0.2, rateMode: 'piece' },
      ],
      paidAmount: 0,
    });
  assert.equal(multiLineBill.status, 201, JSON.stringify(multiLineBill.body));
  assert.equal(multiLineBill.body.bill.items.length, 2);
  // 5*30*280*0.19 = 7980; 2*25*250*0.2 = 2500 -> total = 10480
  assert.equal(multiLineBill.body.bill.total, 10480);

  const stockAfterBill = await request(app).get(`/api/products/${productId}`).set('Authorization', authHeader);
  assert.equal(stockAfterBill.body.product.currentStock, 1);

  const cancelMulti = await request(app)
    .patch(`/api/bills/${multiLineBill.body.bill.id}/cancel`)
    .set('Authorization', authHeader)
    .send({ reason: 'Test restore' });
  assert.equal(cancelMulti.status, 200);

  const stockAfterCancel = await request(app).get(`/api/products/${productId}`).set('Authorization', authHeader);
  assert.equal(stockAfterCancel.body.product.currentStock, 8);
});

test('bills API validates billing rate against product base rate and returns customer last billed rates', async () => {
  const customerRes = await createCustomer();
  const customerId = customerRes.body.customer.id;
  const productRes = await createProduct({
    name: 'Paper Cup',
    category: 'non-spectra',
    variety: '110',
    rateMode: 'piece',
    rate: 0.23,
    currentStock: 10,
  });
  const productId = productRes.body.product.id;

  // Below base rate (0.20 < 0.23) should be rejected
  const belowBase = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [{ product: productId, quantity: 1, packagingSize: 360, packetCountPerCarton: 30, rate: 0.2, rateMode: 'piece' }],
      paidAmount: 0,
    });
  assert.equal(belowBase.status, 400);
  assert.match(belowBase.body.message, /base rate/i);

  // Valid bill at 0.25
  const bill1 = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [{ product: productId, quantity: 1, packagingSize: 360, packetCountPerCarton: 30, rate: 0.25, rateMode: 'piece' }],
      paidAmount: 0,
    });
  assert.equal(bill1.status, 201);

  // Cancelled bill at 0.30 should be ignored by customer-last-rates
  const bill2Cancelled = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [{ product: productId, quantity: 1, packagingSize: 360, packetCountPerCarton: 30, rate: 0.3, rateMode: 'piece' }],
      paidAmount: 0,
    });
  assert.equal(bill2Cancelled.status, 201);
  await request(app)
    .patch(`/api/bills/${bill2Cancelled.body.bill.id}/cancel`)
    .set('Authorization', authHeader)
    .send({ reason: 'Wrong rate' });

  const lastRatesRes = await request(app)
    .get(`/api/bills/customer-last-rates?customer=${customerId}`)
    .set('Authorization', authHeader);
  assert.equal(lastRatesRes.status, 200);
  assert.equal(lastRatesRes.body.lastRates[productId].rate, 0.25);
  assert.equal(lastRatesRes.body.lastRates[productId].billNumber, bill1.body.bill.billNumber);
});

test('payments API clears opening due first, supports settlement discount, and reverses payments cleanly', async () => {
  const customerRes = await createCustomer({ openingDue: 100 });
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

  // Total due: 100 (opening) + 200 (bill1) + 300 (bill2) = 600
  // Pay 250 + 50 discount = 300 settled -> 100 opening due + 200 bill1
  const pay1 = await request(app)
    .post('/api/payments')
    .set('Authorization', authHeader)
    .send({ customer: customerId, amount: 250, discountAmount: 50, method: 'upi', note: 'Chhut settled' });
  assert.equal(pay1.status, 201, JSON.stringify(pay1.body));
  assert.equal(pay1.body.payment.amount, 250);
  assert.equal(pay1.body.payment.discountAmount, 50);
  assert.equal(pay1.body.payment.unallocatedAmount, 100);
  assert.equal(pay1.body.payment.allocations.length, 1);
  assert.equal(pay1.body.payment.allocations[0].amount, 200);

  const bill1AfterPay = await request(app).get(`/api/bills/${bill1.body.bill.id}`).set('Authorization', authHeader);
  assert.equal(bill1AfterPay.body.bill.status, 'paid');
  assert.equal(bill1AfterPay.body.bill.dueAmount, 0);

  const customerAfterPay = await request(app).get(`/api/customers/${customerId}`).set('Authorization', authHeader);
  assert.equal(customerAfterPay.body.customer.currentDue, 300);

  const dashboardAfterPay = await request(app).get('/api/reports/dashboard').set('Authorization', authHeader);
  assert.equal(dashboardAfterPay.body.metrics.todayPaid, 250);
  assert.equal(dashboardAfterPay.body.metrics.totalOutstanding, 300);

  // Reverse requires reason
  const missingReason = await request(app)
    .patch(`/api/payments/${pay1.body.payment.id}/reverse`)
    .set('Authorization', authHeader)
    .send({ reason: '   ' });
  assert.equal(missingReason.status, 400);

  const reversed = await request(app)
    .patch(`/api/payments/${pay1.body.payment.id}/reverse`)
    .set('Authorization', authHeader)
    .send({ reason: 'Wrong entry' });
  assert.equal(reversed.status, 200);
  assert.equal(reversed.body.payment.status, 'reversed');
  assert.equal(reversed.body.payment.reverseReason, 'Wrong entry');

  // Cannot reverse twice
  const reverseAgain = await request(app)
    .patch(`/api/payments/${pay1.body.payment.id}/reverse`)
    .set('Authorization', authHeader)
    .send({ reason: 'Duplicate' });
  assert.equal(reverseAgain.status, 400);

  // Bill 1 and customer due should be fully restored, and dashboard todayPaid returns to 0
  const bill1AfterReverse = await request(app).get(`/api/bills/${bill1.body.bill.id}`).set('Authorization', authHeader);
  assert.equal(bill1AfterReverse.body.bill.status, 'unpaid');
  assert.equal(bill1AfterReverse.body.bill.paidAmount, 0);
  assert.equal(bill1AfterReverse.body.bill.dueAmount, 200);

  const customerAfterReverse = await request(app).get(`/api/customers/${customerId}`).set('Authorization', authHeader);
  assert.equal(customerAfterReverse.body.customer.currentDue, 600);

  const dashboardAfterReverse = await request(app).get('/api/reports/dashboard').set('Authorization', authHeader);
  assert.equal(dashboardAfterReverse.body.metrics.todayPaid, 0);
  assert.equal(dashboardAfterReverse.body.metrics.totalOutstanding, 600);
});

test('Reports cover purchases, supplier dues, and gross profit while statements track running balances', async () => {
  // Configure settings with defaultTax, defaultDiscount, upiId, bankDetails (no GST)
  const settingsRes = await request(app)
    .put('/api/settings')
    .set('Authorization', authHeader)
    .send({
      companyName: 'CupWorks Factory',
      phone: '9876543210',
      address: 'Industrial Estate',
      billTitle: 'Paper Tea Cup Bill',
      footerNote: 'Thank you',
      defaultDiscount: 10,
      defaultTax: 5,
      upiId: 'cupworks@upi',
      bankDetails: 'SBI Acc 12345 IFSC SBIN0001',
    });
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.body.settings.defaultDiscount, 10);
  assert.equal(settingsRes.body.settings.defaultTax, 5);
  assert.equal(settingsRes.body.settings.upiId, 'cupworks@upi');
  assert.equal(settingsRes.body.settings.bankDetails, 'SBI Acc 12345 IFSC SBIN0001');
  assert.equal(settingsRes.body.settings.gstNumber, undefined);

  const product = await request(app)
    .post('/api/products')
    .set('Authorization', authHeader)
    .send({
      name: 'Paper Tea Cup',
      category: 'spectra',
      variety: '85',
      packagingSize: '30',
      packetCountPerCarton: 1,
      rateMode: 'packet',
      rate: 120,
      currentStock: 0,
      lowStockThreshold: 5,
    });
  assert.equal(product.status, 201);
  const productId = product.body.product.id;

  const supplier = await request(app)
    .post('/api/suppliers')
    .set('Authorization', authHeader)
    .send({ name: 'Reel Mills', phone: '9876543222', openingDue: 200 });
  assert.equal(supplier.status, 201);
  const supplierId = supplier.body.supplier.id;

  const customer = await request(app)
    .post('/api/customers')
    .set('Authorization', authHeader)
    .send({ name: 'Tea Point', phone: '9876543211', openingDue: 100 });
  assert.equal(customer.status, 201);
  const customerId = customer.body.customer.id;

  // Purchase 10 cartons @ 80/carton = 800, paid 300 -> due 500
  const purchase = await request(app)
    .post('/api/purchases')
    .set('Authorization', authHeader)
    .send({
      supplier: supplierId,
      supplierBillNumber: 'RM-99',
      items: [{ product: productId, quantity: 10, rate: 80, rateMode: 'carton' }],
      paidAmount: 300,
    });
  assert.equal(purchase.status, 201);

  // Supplier payment 150 + 50 discount = 200 settled -> supplier due 200 + 500 - 200 = 500
  const supplierPay = await request(app)
    .post('/api/supplier-payments')
    .set('Authorization', authHeader)
    .send({ supplier: supplierId, amount: 150, discountAmount: 50, method: 'bank' });
  assert.equal(supplierPay.status, 201);

  // Bill 4 cartons @ 120/packet = 480; settings apply defaultDiscount=10 and defaultTax=5 -> total 475, paid 180 -> due 295
  const bill = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [{ product: productId, quantity: 4, rate: 120, rateMode: 'packet' }],
      paidAmount: 180,
    });
  assert.equal(bill.status, 201);
  assert.equal(bill.body.bill.total, 475);
  assert.equal(bill.body.bill.companySnapshot.upiId, 'cupworks@upi');
  assert.equal(bill.body.bill.companySnapshot.bankDetails, 'SBI Acc 12345 IFSC SBIN0001');

  // Customer payment 150 -> customer due 100 + 295 - 150 = 245
  const customerPay = await request(app)
    .post('/api/payments')
    .set('Authorization', authHeader)
    .send({ customer: customerId, amount: 150, method: 'upi' });
  assert.equal(customerPay.status, 201);

  const today = new Date().toISOString().slice(0, 10);

  const purchasesReport = await request(app)
    .get(`/api/reports/purchases?from=${today}&to=${today}`)
    .set('Authorization', authHeader);
  assert.equal(purchasesReport.status, 200);
  assert.equal(purchasesReport.body.totals.activePurchases, 1);
  assert.equal(purchasesReport.body.totals.total, 800);

  const supplierDuesReport = await request(app)
    .get('/api/reports/supplier-dues')
    .set('Authorization', authHeader);
  assert.equal(supplierDuesReport.status, 200);
  assert.equal(supplierDuesReport.body.totals.suppliers, 1);
  assert.equal(supplierDuesReport.body.totals.totalDue, 500);

  const profitReport = await request(app)
    .get(`/api/reports/profit?from=${today}&to=${today}`)
    .set('Authorization', authHeader);
  assert.equal(profitReport.status, 200);
  assert.equal(profitReport.body.totals.salesAmount, 480);
  assert.equal(profitReport.body.totals.estimatedCost, 320); // 4 * 80
  assert.equal(profitReport.body.totals.grossProfit, 160);
  assert.equal(profitReport.body.totals.marginPercent, 33.33);

  const customerStatement = await request(app)
    .get(`/api/customers/${customerId}/statement`)
    .set('Authorization', authHeader);
  assert.equal(customerStatement.status, 200);
  assert.equal(customerStatement.body.statement.openingBalance, 100);
  assert.equal(customerStatement.body.statement.totalDebit, 475);
  assert.equal(customerStatement.body.statement.totalCredit, 330); // 180 on-bill + 150 payment
  assert.equal(customerStatement.body.statement.closingBalance, 245);
  assert.equal(customerStatement.body.statement.rows.length, 3);

  const supplierStatement = await request(app)
    .get(`/api/suppliers/${supplierId}/statement`)
    .set('Authorization', authHeader);
  assert.equal(supplierStatement.status, 200);
  assert.equal(supplierStatement.body.statement.openingBalance, 200);
  assert.equal(supplierStatement.body.statement.totalDebit, 800);
  assert.equal(supplierStatement.body.statement.totalCredit, 500); // 300 on-purchase + 150 + 50 discount
  assert.equal(supplierStatement.body.statement.closingBalance, 500);
  assert.equal(supplierStatement.body.statement.rows.length, 3);
});

test('Warehouse rent, expenses, net profit balance, godowns, physical count, credit limit, staff role, and backup work end-to-end', async () => {
  // Configure monthlyWarehouseRent and multiple warehouse locations
  const settingsRes = await request(app)
    .put('/api/settings')
    .set('Authorization', authHeader)
    .send({
      companyName: 'CupTrading Co',
      monthlyWarehouseRent: 100,
      warehouseLocations: ['Main Godown', 'Shop Floor'],
    });
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.body.settings.monthlyWarehouseRent, 100);
  assert.deepEqual(settingsRes.body.settings.warehouseLocations, ['Main Godown', 'Shop Floor']);

  const product = await request(app)
    .post('/api/products')
    .set('Authorization', authHeader)
    .send({
      name: 'Paper Tea Cup',
      category: 'spectra',
      variety: '55',
      rate: 100,
      currentStock: 0,
      lowStockThreshold: 5,
    });
  const productId = product.body.product.id;

  const supplier = await request(app)
    .post('/api/suppliers')
    .set('Authorization', authHeader)
    .send({ name: 'Mill One', phone: '9876543300' });
  const supplierId = supplier.body.supplier.id;

  // Purchase 10 cartons @ 60 = 600
  const purchase = await request(app)
    .post('/api/purchases')
    .set('Authorization', authHeader)
    .send({
      supplier: supplierId,
      items: [{ product: productId, quantity: 10, rate: 60, rateMode: 'carton' }],
      paidAmount: 600,
    });
  assert.equal(purchase.status, 201);

  // Transfer 3 cartons to Shop Floor
  const transfer = await request(app)
    .post(`/api/products/${productId}/transfer`)
    .set('Authorization', authHeader)
    .send({ fromLocation: 'Main Godown', toLocation: 'Shop Floor', quantity: 3 });
  assert.equal(transfer.status, 200);
  assert.equal(transfer.body.product.currentStock, 10);
  assert.equal(transfer.body.product.locationStocks.length, 2);

  // Physical stock count reduces stock from 10 to 9
  const physicalCount = await request(app)
    .post('/api/products/physical-count')
    .set('Authorization', authHeader)
    .send({
      items: [{ product: productId, countedStock: 9 }],
      reason: 'wastage',
      note: '1 damaged carton',
    });
  assert.equal(physicalCount.status, 200);
  assert.equal(physicalCount.body.updatedCount, 1);

  const productsAfterCount = await request(app).get('/api/products').set('Authorization', authHeader);
  assert.equal(productsAfterCount.body.products[0].currentStock, 9);
  assert.equal(productsAfterCount.body.summary.totalStockValue, 540); // 9 * 60

  // Customer with creditLimit and follow-up date
  const customer = await request(app)
    .post('/api/customers')
    .set('Authorization', authHeader)
    .send({ name: 'Bazar Chai', phone: '9876543311', creditLimit: 150 });
  const customerId = customer.body.customer.id;
  assert.equal(customer.body.customer.creditLimit, 150);

  const bill = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [{ product: productId, quantity: 2, rate: 100, rateMode: 'packet' }],
      paidAmount: 0,
    });
  assert.equal(bill.status, 201); // revenue 200, cost 120, gross profit 80

  const followUp = await request(app)
    .patch(`/api/customers/${customerId}/follow-up`)
    .set('Authorization', authHeader)
    .send({ followUpDate: new Date().toISOString().slice(0, 10), followUpNote: 'Will pay Friday' });
  assert.equal(followUp.status, 200);

  const dues = await request(app).get('/api/payments/dues').set('Authorization', authHeader);
  assert.equal(dues.body.dues[0].creditLimit, 150);
  assert.equal(dues.body.dues[0].followUpNote, 'Will pay Friday');

  // Log monthly warehouse rent (100) + other expense (20) -> total expenses 120, net profit 80 - 120 = -40
  const rentMonth = new Date().toISOString().slice(0, 7);
  const rentRes = await request(app)
    .post('/api/expenses/log-monthly-rent')
    .set('Authorization', authHeader)
    .send({ month: rentMonth, method: 'bank' });
  assert.equal(rentRes.status, 201);

  const dupRent = await request(app)
    .post('/api/expenses/log-monthly-rent')
    .set('Authorization', authHeader)
    .send({ month: rentMonth, method: 'bank' });
  assert.equal(dupRent.status, 409);

  const otherExpense = await request(app)
    .post('/api/expenses')
    .set('Authorization', authHeader)
    .send({ title: 'Tempo Freight', category: 'transport', amount: 20, method: 'cash' });
  assert.equal(otherExpense.status, 201);

  const today = new Date().toISOString().slice(0, 10);
  const profit = await request(app)
    .get(`/api/reports/profit?from=${today}&to=${today}`)
    .set('Authorization', authHeader);
  assert.equal(profit.status, 200);
  assert.equal(profit.body.totals.grossProfit, 80);
  assert.equal(profit.body.totals.warehouseRent, 100);
  assert.equal(profit.body.totals.otherExpenses, 20);
  assert.equal(profit.body.totals.netProfit, -40);

  // Staff role creation & permissions
  const staffCreate = await request(app)
    .post('/api/staff')
    .set('Authorization', authHeader)
    .send({ name: 'Counter Clerk', email: 'clerk@test.local', password: 'Password123!' });
  assert.equal(staffCreate.status, 201);

  const staffLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'clerk@test.local', password: 'Password123!' });
  assert.equal(staffLogin.status, 200);
  assert.equal(staffLogin.body.user.role, 'staff');
  const staffHeader = `Bearer ${staffLogin.body.token}`;

  const staffBillAllowed = await request(app).get('/api/bills').set('Authorization', staffHeader);
  assert.equal(staffBillAllowed.status, 200);

  const staffBlockedProfit = await request(app)
    .get(`/api/reports/profit?from=${today}&to=${today}`)
    .set('Authorization', staffHeader);
  assert.equal(staffBlockedProfit.status, 403);

  const staffBlockedExpenses = await request(app).get('/api/expenses').set('Authorization', staffHeader);
  assert.equal(staffBlockedExpenses.status, 403);

  const staffBlockedBackup = await request(app).get('/api/admin/backup').set('Authorization', staffHeader);
  assert.equal(staffBlockedBackup.status, 403);

  // Owner backup & audit logs
  const backup = await request(app).get('/api/admin/backup').set('Authorization', authHeader);
  assert.equal(backup.status, 200);
  assert.equal(backup.body.counts.expenses, 2);
  assert.equal(backup.body.data.products.length, 1);

  const logs = await request(app).get('/api/admin/audit-logs').set('Authorization', authHeader);
  assert.equal(logs.status, 200);
  assert.ok(logs.body.logs.some((log) => log.action === 'backup_exported'));
  assert.ok(logs.body.logs.some((log) => log.action === 'warehouse_rent_logged'));
});

test('daily register and cashbook reconcile bills, payments, purchases, expenses, and staff scoping', async () => {
  // Set starting opening cash & bank balances
  const settingsRes = await request(app)
    .put('/api/settings')
    .set('Authorization', authHeader)
    .send({
      companyName: 'CupWorks India',
      defaultTax: 0,
      defaultDiscount: 0,
      openingCashBalance: 1000,
      openingBankBalance: 5000,
    });
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.body.settings.openingCashBalance, 1000);
  assert.equal(settingsRes.body.settings.openingBankBalance, 5000);

  const productRes = await createProduct({ currentStock: 50, rate: 50 });
  const productId = productRes.body.product.id;
  const customerRes = await createCustomer({ phone: '9876543999' });
  const customerId = customerRes.body.customer.id;
  const supplierRes = await request(app)
    .post('/api/suppliers')
    .set('Authorization', authHeader)
    .send({ name: 'Reel Mills', phone: '9876501122' });
  const supplierId = supplierRes.body.supplier.id;

  // Create a bill with 200 paid at counter (cash) and 300 due
  const billRes = await request(app)
    .post('/api/bills')
    .set('Authorization', authHeader)
    .send({
      customer: customerId,
      items: [{ product: productId, quantity: 10, rate: 50, rateMode: 'packet' }],
      paidAmount: 200,
    });
  assert.equal(billRes.status, 201);
  const billId = billRes.body.bill.id;

  // Later customer pays remaining 300 via UPI (must not double-count the 200 paid at creation)
  const payRes = await request(app)
    .post('/api/payments')
    .set('Authorization', authHeader)
    .send({ customer: customerId, bill: billId, amount: 300, method: 'upi' });
  assert.equal(payRes.status, 201);

  // Purchase with 150 paid at creation (cash), plus 100 supplier payment via bank
  const purchaseRes = await request(app)
    .post('/api/purchases')
    .set('Authorization', authHeader)
    .send({
      supplier: supplierId,
      items: [{ product: productId, quantity: 5, rate: 80, rateMode: 'carton' }],
      paidAmount: 150,
    });
  assert.equal(purchaseRes.status, 201);
  const purchaseId = purchaseRes.body.purchase.id;

  const spRes = await request(app)
    .post('/api/supplier-payments')
    .set('Authorization', authHeader)
    .send({ supplier: supplierId, purchase: purchaseId, amount: 100, method: 'bank' });
  assert.equal(spRes.status, 201);

  // Cash expense 40 + UPI expense 60
  const expCash = await request(app)
    .post('/api/expenses')
    .set('Authorization', authHeader)
    .send({ title: 'Loader Chai', category: 'other', amount: 40, method: 'cash' });
  assert.equal(expCash.status, 201);

  const expUpi = await request(app)
    .post('/api/expenses')
    .set('Authorization', authHeader)
    .send({ title: 'Auto Freight', category: 'transport', amount: 60, method: 'upi' });
  assert.equal(expUpi.status, 201);

  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const registerRes = await request(app)
    .get(`/api/reports/daily-register?from=${today}&to=${today}`)
    .set('Authorization', authHeader);
  assert.equal(registerRes.status, 200);

  const { cashbook, summary, entries } = registerRes.body;
  // Cash: +200 (bill at creation) -150 (purchase at creation) -40 (cash expense) = +10 net -> closing 1010
  assert.equal(cashbook.cashIn, 200);
  assert.equal(cashbook.cashOut, 190);
  assert.equal(cashbook.netCash, 10);
  assert.equal(cashbook.openingCash, 1000);
  assert.equal(cashbook.closingCash, 1010);

  // Bank/UPI: +300 (UPI payment) -100 (bank supplier payment) -60 (UPI expense) = +140 net -> closing 5140
  assert.equal(cashbook.bankIn, 300);
  assert.equal(cashbook.bankOut, 160);
  assert.equal(cashbook.netBank, 140);
  assert.equal(cashbook.openingBank, 5000);
  assert.equal(cashbook.closingBank, 5140);

  assert.equal(summary.billsCount, 1);
  assert.equal(summary.salesTotal, 500);
  assert.equal(summary.purchasesCount, 1);
  assert.equal(summary.expensesCount, 2);
  assert.equal(entries.length, 6);

  // Verify staff role only sees sales & collections, never purchases/expenses/opening balances
  const staffCreate = await request(app)
    .post('/api/staff')
    .set('Authorization', authHeader)
    .send({ name: 'Register Staff', email: 'regstaff@test.local', password: 'Password123!' });
  assert.equal(staffCreate.status, 201);

  const staffLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'regstaff@test.local', password: 'Password123!' });
  const staffHeader = `Bearer ${staffLogin.body.token}`;

  const staffRegister = await request(app)
    .get(`/api/reports/daily-register?from=${today}&to=${today}`)
    .set('Authorization', staffHeader);
  assert.equal(staffRegister.status, 200);
  assert.equal(staffRegister.body.isOwner, false);
  assert.equal(staffRegister.body.cashbook.cashIn, 200);
  assert.equal(staffRegister.body.cashbook.bankIn, 300);
  assert.equal(staffRegister.body.cashbook.cashOut, 0);
  assert.equal(staffRegister.body.cashbook.openingCash, null);
  assert.equal(staffRegister.body.entries.length, 2);
  assert.ok(staffRegister.body.entries.every((e) => e.entryType === 'bill' || e.entryType === 'payment'));
});
