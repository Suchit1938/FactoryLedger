const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const validation = require('../src/utils/validation');

test('validation exports no GST helpers', () => {
  assert.equal('normalizeGstin' in validation, false);
});

test('normalizeText trims, checks required, and enforces maxLength', () => {
  assert.equal(validation.normalizeText('  Hello  ', 20, 'Name'), 'Hello');
  assert.throws(() => validation.normalizeText('   ', 20, 'Name', { required: true }), {
    message: 'Name is required',
    statusCode: 400,
  });
  assert.throws(() => validation.normalizeText('abcdef', 5, 'Code'), {
    message: 'Code must be 5 characters or less',
    statusCode: 400,
  });
});

test('normalizePhone strips formatting and validates Indian mobile numbers', () => {
  assert.equal(validation.normalizePhone('+91 98765-43210'), '919876543210');
  assert.equal(validation.normalizePhone('9876543210'), '9876543210');
  assert.equal(validation.normalizePhone(''), '');
  assert.throws(() => validation.normalizePhone('', { required: true }), {
    message: 'Phone number is required',
  });
  assert.throws(() => validation.normalizePhone('1234567890'), {
    message: 'Phone number must be a valid Indian mobile number',
  });
});

test('normalizeUrl allows empty string and http/https URLs only', () => {
  assert.equal(validation.normalizeUrl('', 'Logo URL'), '');
  assert.equal(validation.normalizeUrl('https://example.com/logo.png', 'Logo URL'), 'https://example.com/logo.png');
  assert.throws(() => validation.normalizeUrl('javascript:alert(1)', 'Logo URL'), {
    message: 'Logo URL must be a valid http or https URL',
  });
  assert.throws(() => validation.normalizeUrl('not a url', 'Logo URL'), {
    message: 'Logo URL must be a valid http or https URL',
  });
});

test('parseMoney validates non-negative, positive, and 2-decimal precision', () => {
  assert.equal(validation.parseMoney('12.34', 'Amount'), 12.34);
  assert.equal(validation.parseMoney('0', 'Amount'), 0);
  assert.throws(() => validation.parseMoney('-1', 'Amount'), {
    message: 'Amount must be a non-negative number',
  });
  assert.throws(() => validation.parseMoney('0', 'Amount', { positive: true }), {
    message: 'Amount must be greater than zero',
  });
  assert.throws(() => validation.parseMoney('10.123', 'Amount'), {
    message: 'Amount can have at most 2 decimal places',
  });
  assert.equal(validation.parseMoney('0.3555', 'Customer rate', { positive: true, decimals: 4 }), 0.3555);
  assert.throws(() => validation.parseMoney('0.35555', 'Customer rate', { positive: true, decimals: 4 }), {
    message: 'Customer rate can have at most 4 decimal places',
  });
});

test('parsePositiveInteger accepts positive whole numbers and rejects zero/decimals', () => {
  assert.equal(validation.parsePositiveInteger('24', 'Pack size'), 24);
  assert.throws(() => validation.parsePositiveInteger(0, 'Pack size'));
  assert.throws(() => validation.parsePositiveInteger(2.5, 'Pack size'));
});

test('requireObjectId and optionalObjectId validate ObjectId strings', () => {
  const validId = new mongoose.Types.ObjectId().toString();
  assert.equal(validation.requireObjectId(validId, 'Customer id'), validId);
  assert.equal(validation.optionalObjectId('', 'Product id'), '');
  assert.throws(() => validation.requireObjectId('bad-id', 'Customer id'), {
    message: 'Customer id is invalid',
  });
});

test('normalizeSearch escapes regex special characters', () => {
  assert.equal(validation.normalizeSearch('cup (55)+.*'), 'cup \\(55\\)\\+\\.\\*');
});
