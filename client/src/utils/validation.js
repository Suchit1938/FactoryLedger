export function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '');
}

export function isValidIndianPhone(value) {
  const phone = normalizePhone(value);
  return /^(?:91)?[6-9]\d{9}$/.test(phone);
}

export function isValidGstin(value) {
  const gstin = String(value || '').trim().toUpperCase();
  return !gstin || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin);
}

export function isValidHttpUrl(value) {
  const url = String(value || '').trim();

  if (!url) {
    return true;
  }

  try {
    const parsed = new URL(url);
    return ['http:', 'https:'].includes(parsed.protocol);
  } catch (_error) {
    return false;
  }
}

export function hasMoneyPrecision(value, decimals = 2) {
  const number = Number(value || 0);
  const scale = 10 ** decimals;
  return Number.isFinite(number) && Math.abs(number * scale - Math.round(number * scale)) < 1e-8;
}

export function isPositiveMoney(value, decimals = 2) {
  return Number(value || 0) > 0 && hasMoneyPrecision(value, decimals);
}

export function isNonNegativeMoney(value, decimals = 2) {
  return Number(value || 0) >= 0 && hasMoneyPrecision(value, decimals);
}

export function isValidDateRange(from, to) {
  const fromDate = new Date(from);
  const toDate = new Date(to);

  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || fromDate > toDate) {
    return false;
  }

  return toDate.getTime() - fromDate.getTime() <= 366 * 86400000;
}
