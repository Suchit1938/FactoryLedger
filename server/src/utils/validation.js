const mongoose = require('mongoose');

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function normalizeText(value, maxLength, fieldName, { required = false } = {}) {
  const text = String(value || '').trim();

  if (required && !text) {
    throw badRequest(`${fieldName} is required`);
  }

  if (maxLength && text.length > maxLength) {
    throw badRequest(`${fieldName} must be ${maxLength} characters or less`);
  }

  return text;
}

function normalizeSearch(value, fieldName = 'Search') {
  const search = normalizeText(value, 80, fieldName);
  return search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function requireObjectId(value, fieldName) {
  const id = String(value || '').trim();

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw badRequest(`${fieldName} is invalid`);
  }

  return id;
}

function optionalObjectId(value, fieldName) {
  if (!value) {
    return '';
  }

  return requireObjectId(value, fieldName);
}

function normalizePhone(value, { required = false } = {}) {
  const phone = String(value || '').replace(/\D/g, '');

  if (required && !phone) {
    throw badRequest('Phone number is required');
  }

  if (phone && !/^(?:91)?[6-9]\d{9}$/.test(phone)) {
    throw badRequest('Phone number must be a valid Indian mobile number');
  }

  return phone;
}

function normalizeUrl(value, fieldName) {
  const url = normalizeText(value, 500, fieldName);

  if (!url) {
    return '';
  }

  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Invalid protocol');
    }
  } catch (_error) {
    throw badRequest(`${fieldName} must be a valid http or https URL`);
  }

  return url;
}

function parseMoney(value, fieldName, { positive = false, decimals = 2 } = {}) {
  const amount = Number(value || 0);
  const scale = 10 ** decimals;

  if (!Number.isFinite(amount) || amount < 0 || (positive && amount <= 0)) {
    throw badRequest(`${fieldName} must be ${positive ? 'greater than zero' : 'a non-negative number'}`);
  }

  if (Math.abs(amount * scale - Math.round(amount * scale)) > 1e-8) {
    throw badRequest(`${fieldName} can have at most ${decimals} decimal places`);
  }

  return Math.round((amount + Number.EPSILON) * scale) / scale;
}

function parsePositiveInteger(value, fieldName) {
  const number = Number(value);

  if (!Number.isInteger(number) || number <= 0) {
    throw badRequest(`${fieldName} must be a whole number greater than zero`);
  }

  return number;
}

module.exports = {
  badRequest,
  normalizePhone,
  normalizeSearch,
  normalizeText,
  normalizeUrl,
  optionalObjectId,
  parseMoney,
  parsePositiveInteger,
  requireObjectId,
};
