export function formatMoney(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

export function formatRate(value, minDecimals = 2) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 4,
    minimumFractionDigits: minDecimals,
  });
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  });
}

export function formatDate(value) {
  if (!value) {
    return '-';
  }

  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

export function billAgeInDays(bill) {
  if (!bill?.createdAt) {
    return 0;
  }

  return Math.max(0, Math.floor((Date.now() - new Date(bill.createdAt).getTime()) / 86400000));
}

export function billLedgerStatus(bill) {
  if (bill.dueAmount > 0 && billAgeInDays(bill) >= 30) {
    return 'overdue';
  }

  return bill.status;
}
