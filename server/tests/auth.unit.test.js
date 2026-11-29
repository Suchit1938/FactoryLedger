const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const requireAuth = require('../src/middleware/authMiddleware');
const { signAuthToken, verifyAuthToken } = require('../src/utils/tokens');

test('tokens sign and verify owner claims', () => {
  process.env.JWT_SECRET = 'test-secret-key-for-unit-tests';
  process.env.JWT_EXPIRES_IN = '1h';

  const id = new mongoose.Types.ObjectId();
  const token = signAuthToken({ _id: id, email: 'owner@factoryledger.local' });
  const decoded = verifyAuthToken(token);

  assert.equal(decoded.sub, id.toString());
  assert.equal(decoded.email, 'owner@factoryledger.local');
});

test('requireAuth rejects missing, malformed, and expired tokens with 401', async () => {
  process.env.JWT_SECRET = 'test-secret-key-for-unit-tests';

  const runMiddleware = (headers) =>
    new Promise((resolve) => {
      const req = { headers };
      requireAuth(req, {}, (err) => resolve({ err, req }));
    });

  const missing = await runMiddleware({});
  assert.equal(missing.err.statusCode, 401);
  assert.equal(missing.err.message, 'Authentication required');

  const malformed = await runMiddleware({ authorization: 'Basic abc' });
  assert.equal(malformed.err.statusCode, 401);

  const expiredToken = jwt.sign(
    { sub: new mongoose.Types.ObjectId().toString(), email: 'owner@factoryledger.local' },
    process.env.JWT_SECRET,
    { expiresIn: -10 }
  );
  const expired = await runMiddleware({ authorization: `Bearer ${expiredToken}` });
  assert.equal(expired.err.statusCode, 401);
  assert.equal(expired.err.message, 'Session expired');
});

test('requireAuth attaches req.user when token and user are valid', async () => {
  process.env.JWT_SECRET = 'test-secret-key-for-unit-tests';
  const id = new mongoose.Types.ObjectId();
  const token = signAuthToken({ _id: id, email: 'owner@factoryledger.local' });

  const originalFindById = User.findById;
  const fakeUser = { _id: id, name: 'Owner', email: 'owner@factoryledger.local' };
  User.findById = () => ({
    select: async () => fakeUser,
  });

  try {
    const result = await new Promise((resolve) => {
      const req = { headers: { authorization: `Bearer ${token}` } };
      requireAuth(req, {}, (err) => resolve({ err, req }));
    });

    assert.equal(result.err, undefined);
    assert.equal(result.req.user, fakeUser);
  } finally {
    User.findById = originalFindById;
  }
});
