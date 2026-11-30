import { isNonNegativeMoney, isPositiveMoney } from './validation.js';
import { formatDate, formatMoney as money, formatNumber } from './formatters.js';
import { formatVarietyLabel } from './productHelpers.js';

export function hasCustomerRateOverride(product, customer) {
  if (!product || !customer?.rateOverrides?.length) {
    return false;
  }

  return customer.rateOverrides.some(
    (item) =>
      item.product === product.id ||
      (Boolean(product.variety) &&
        !item.product &&
        String(item.category || '').toLowerCase() === String(product.category || '').toLowerCase() &&
        String(item.variety || '').toLowerCase() === String(product.variety || '').toLowerCase())
  );
}

export function getCustomerPricing(product, customer) {
  if (!product) {
    return { rate: 0, rateMode: 'piece' };
  }

  const exactMatch = customer?.rateOverrides?.find((item) => item.product === product.id);
  const categoryMatch = product.variety
    ? customer?.rateOverrides?.find(
        (item) =>
          !item.product &&
          String(item.category || '').toLowerCase() === String(product.category || '').toLowerCase() &&
          String(item.variety || '').toLowerCase() === String(product.variety || '').toLowerCase()
      )
    : null;
  const override = exactMatch || categoryMatch;

  return override
    ? { rate: override.rate, rateMode: override.rateMode || 'piece' }
    : { rate: product.rate, rateMode: product.rateMode || 'piece' };
}

export function resolveAutomatedCustomerPricing(product, customer, lastRatesByProduct = {}) {
  if (!product) {
    return { rate: 0, rateMode: 'piece', source: 'base', lastBilled: null };
  }

  const baseRate = Number(product.rate || 0);
  const baseMode = product.rateMode || 'piece';
  const lastBilled = lastRatesByProduct?.[product.id] || null;

  if (
    lastBilled &&
    Number(lastBilled.rate || 0) > 0 &&
    (lastBilled.rateMode || 'piece') === baseMode &&
    Number(lastBilled.rate) + 1e-8 >= baseRate
  ) {
    return {
      rate: lastBilled.rate,
      rateMode: baseMode,
      source: 'last-bill',
      lastBilled,
    };
  }

  const decided = getCustomerPricing(product, customer);
  if (
    hasCustomerRateOverride(product, customer) &&
    (decided.rateMode || 'piece') === baseMode &&
    Number(decided.rate) + 1e-8 >= baseRate
  ) {
    return {
      rate: decided.rate,
      rateMode: baseMode,
      source: 'decided',
      lastBilled,
    };
  }

  return {
    rate: baseRate,
    rateMode: baseMode,
    source: 'base',
    lastBilled,
  };
}

export function getPacketRate(item, pricing) {
  const packagingSize = Number(item?.packagingSize || 0);
  return pricing.rateMode === 'piece' ? packagingSize * pricing.rate : pricing.rate;
}

export function getBillLineTotal(item, pricing) {
  return (
    getPacketRate(item, pricing) *
    Number(item?.packetCountPerCarton || 1) *
    Number(item?.quantity || 0)
  );
}

export function formatBillFormula(item, pricing, packetRate) {
  if (!item?.product) {
    return 'Select product';
  }

  const packetsPerCarton = item.packetCountPerCarton || 1;
  if (pricing.rateMode === 'piece') {
    return `${item.packagingSize || 'pcs/pkt'} x ${money(pricing.rate)} x ${packetsPerCarton}`;
  }

  return `${packetsPerCarton} x ${money(packetRate)}`;
}

export function validateBillLine(line, product, options = {}) {
  const { isDraft = false, items = [], excludeIndex = -1 } = options;
  const errors = {};
  const quantity = Number(line.quantity || 0);
  const rate = Number(line.rate || 0);
  const rateMode = line.rateMode || 'piece';
  const packagingSize = Number(line.packagingSize || 0);
  const packetsPerCarton = Number(line.packetCountPerCarton || 0);

  if (isDraft) {
    if (!line.product) {
      errors.product = 'Select a product before adding it to the bill';
    } else if (!product) {
      errors.product = 'Selected product is no longer available';
    }
  } else if (!product) {
    errors.product = 'Product removed';
  }

  const otherLinesQuantity = items.reduce((sum, item, idx) => {
    if (idx === excludeIndex || item.product !== line.product) {
      return sum;
    }
    const q = Number(item.quantity || 0);
    return Number.isFinite(q) && q > 0 ? sum + q : sum;
  }, 0);
  const remainingStock = product ? Math.max(0, Number(product.currentStock || 0) - otherLinesQuantity) : 0;

  if (!line.quantity) {
    errors.quantity = 'Cartons are required';
  } else if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.quantity = 'Cartons must be greater than zero';
  } else if (product && quantity > remainingStock) {
    errors.quantity = isDraft
      ? otherLinesQuantity > 0
        ? `${product.displayName} has only ${remainingStock} cartons left (${product.currentStock} in stock, ${otherLinesQuantity} in bill)`
        : `${product.displayName} has only ${product.currentStock} cartons in stock`
      : otherLinesQuantity > 0
        ? `Only ${remainingStock} cartons left (${product.currentStock} in stock)`
        : `Only ${product.currentStock} cartons in stock`;
  }

  const hasPackaging = Boolean(String(line.packagingSize || '').trim());
  if (rateMode === 'piece' && !hasPackaging) {
    errors.packagingSize = isDraft ? 'Pieces per packet is required' : 'Pcs/pkt required';
  } else if ((rateMode === 'piece' || hasPackaging) && (!Number.isInteger(packagingSize) || packagingSize < 1)) {
    errors.packagingSize = isDraft ? 'Pieces per packet must be a whole number' : 'Whole number >= 1';
  }

  if (!String(line.packetCountPerCarton || '').trim()) {
    errors.packetCountPerCarton = isDraft ? 'Packets per carton is required' : 'Pkts/ctn required';
  } else if (!Number.isInteger(packetsPerCarton) || packetsPerCarton < 1) {
    errors.packetCountPerCarton = isDraft ? 'Packets per carton must be a whole number' : 'Whole number >= 1';
  }

  if (!line.rate) {
    errors.rate = 'Rate is required';
  } else if (!Number.isFinite(rate) || rate <= 0) {
    errors.rate = 'Rate must be greater than zero';
  } else if (!isPositiveMoney(line.rate, 4)) {
    errors.rate = isDraft ? 'Rate can have at most 4 decimal places' : 'Use at most 4 decimal places';
  } else if (product && Number.isFinite(Number(product.rate))) {
    const productBaseRate = Number(product.rate || 0);
    const productRateMode = product.rateMode || 'piece';
    let comparableRate = rate;
    if (rateMode !== productRateMode && packagingSize > 0) {
      comparableRate = productRateMode === 'piece' ? rate / packagingSize : rate * packagingSize;
    }
    if (comparableRate + 1e-8 < productBaseRate) {
      errors.rate = isDraft
        ? `Rate cannot be less than base rate (${formatSlipRate(productBaseRate)})`
        : `Min base rate ${formatSlipRate(productBaseRate)}`;
    }
  }

  return errors;
}

export function validateBillSummary({ customerId, items, paidAmount, total, note }) {
  const errors = {};

  if (!customerId) {
    errors.customer = 'Select a customer';
  }

  if (items.length === 0) {
    errors.items = 'Add at least one product';
  } else if (items.length > 50) {
    errors.items = 'A bill can contain at most 50 product lines';
  }

  if (Number(paidAmount || 0) < 0) {
    errors.paidAmount = 'Paid amount cannot be negative';
  } else if (!isNonNegativeMoney(paidAmount)) {
    errors.paidAmount = 'Paid amount can have at most 2 decimal places';
  } else if (Number(paidAmount || 0) > total) {
    errors.paidAmount = 'Paid amount cannot be greater than total';
  }

  if (note.length > 500) {
    errors.note = 'Bill note must be 500 characters or less';
  }

  return errors;
}

export function formatSlipRate(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) {
    return '0';
  }
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function extractPiecesPerPacket(unitSnapshot) {
  const match = String(unitSnapshot || '').match(/\d+/);
  return match ? Number(match[0]) : 0;
}

export function formatCustomerSlipProductHeading(item) {
  if (!item) {
    return 'Item';
  }

  const category = String(item.categorySnapshot || '').trim().toLowerCase();
  const sizeLabel = formatVarietyLabel(item.varietySnapshot);
  const rawName = String(item.productNameSnapshot || '')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .trim();
  const isGenericPaperCup = /^(paper\s+(tea\s+)?cup)$/i.test(rawName);

  if (category === 'spectra') {
    if (sizeLabel) {
      return isGenericPaperCup || !rawName
        ? `${sizeLabel} Spectra`
        : `${rawName} ${sizeLabel} Spectra`;
    }
    return `${rawName || 'Product'} Spectra`;
  }

  if (category === 'non-spectra') {
    if (sizeLabel) {
      return isGenericPaperCup || !rawName ? sizeLabel : `${rawName} ${sizeLabel}`;
    }
    return rawName || 'Product';
  }

  if (category === 'plastics') {
    if (sizeLabel && rawName && !rawName.toLowerCase().includes(sizeLabel.toLowerCase())) {
      return `${rawName} ${sizeLabel}`;
    }
    return rawName || sizeLabel || 'Product';
  }

  if (sizeLabel) {
    return rawName && !isGenericPaperCup ? `${rawName} ${sizeLabel}` : sizeLabel;
  }

  return rawName || String(item.productNameSnapshot || 'Item').trim();
}

export function formatCustomerSlipLineSpec(item) {
  if (!item) {
    return '';
  }

  const cartons = formatNumber(item.quantity);
  const packetsPerCarton = formatNumber(item.packetCountPerCartonSnapshot || 1);
  const pcsPerPacket = extractPiecesPerPacket(item.unitSnapshot);
  const rateText = formatSlipRate(item.rateSnapshot);

  if (item.rateModeSnapshot !== 'packet' && pcsPerPacket > 0) {
    return `${cartons} X ${packetsPerCarton} X ${pcsPerPacket} X ${rateText}`;
  }

  return `${cartons} X ${packetsPerCarton} X ${rateText}`;
}

export function groupBillItemsForCustomerSlip(items = []) {
  const groups = [];
  const groupIndexByKey = new Map();

  for (const item of items) {
    const heading = formatCustomerSlipProductHeading(item);
    const key = heading.toLowerCase();

    if (groupIndexByKey.has(key)) {
      groups[groupIndexByKey.get(key)].items.push(item);
    } else {
      groupIndexByKey.set(key, groups.length);
      groups.push({ heading, items: [item] });
    }
  }

  return groups;
}

export function buildCustomerBillText(bill) {
  if (!bill) {
    return '';
  }

  const companyName = bill.companySnapshot?.companyName || 'FactoryLedger';
  const groups = groupBillItemsForCustomerSlip(bill.items || []);
  const lines = [
    'श्री',
    companyName,
    `Party: ${bill.customerNameSnapshot}`,
    `Date: ${formatDate(bill.createdAt)}`,
    '',
  ];

  for (const group of groups) {
    lines.push(group.heading);
    for (const item of group.items) {
      lines.push(`  ${formatCustomerSlipLineSpec(item)} = ${money(item.lineTotal)}`);
    }
  }

  lines.push('');
  if (Number(bill.discount || 0) > 0 || Number(bill.tax || 0) > 0) {
    lines.push(`Subtotal: ${money(bill.subtotal)}`);
    if (Number(bill.discount || 0) > 0) {
      lines.push(`Discount: ${money(bill.discount)}`);
    }
    if (Number(bill.tax || 0) > 0) {
      lines.push(`Tax: ${money(bill.tax)}`);
    }
  }
  lines.push(`Total: ${money(bill.total)}`);

  return lines.join('\n');
}
