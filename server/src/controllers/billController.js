const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Counter = require('../models/Counter');
const Customer = require('../models/Customer');
const { Product, rateModes } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { getOrCreateSettings } = require('./settingsController');
const { formatProductDisplayName } = require('../utils/productDisplay');
const {
  normalizeSearch,
  normalizeText,
  optionalObjectId,
  parseMoney,
  parsePositiveInteger,
  requireObjectId,
} = require('../utils/validation');

function parseNonNegativeNumber(value, fieldName) {
  return parseMoney(value, fieldName);
}

function parsePositiveNumber(value, fieldName) {
  const number = Number(value || 0);

  if (!Number.isFinite(number) || number <= 0) {
    const error = new Error(`${fieldName} must be greater than zero`);
    error.statusCode = 400;
    throw error;
  }

  return number;
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function dateRangeQuery(from, to) {
  const range = {};

  if (from) {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    if (!Number.isNaN(fromDate.getTime())) {
      range.$gte = fromDate;
    }
  }

  if (to) {
    const toDate = new Date(`${to}T23:59:59.999Z`);
    if (!Number.isNaN(toDate.getTime())) {
      range.$lte = toDate;
    }
  }

  return Object.keys(range).length ? range : null;
}

function productDisplayName(product) {
  return formatProductDisplayName(product);
}

function customerRateForProduct(customer, product) {
  const exactRateOverride = (customer.rateOverrides || []).find(
    (item) => item.product?.toString?.() === product._id.toString()
  );
  const categorySizeRateOverride = product.variety
    ? (customer.rateOverrides || []).find(
        (item) =>
          !item.product &&
          String(item.category || '').toLowerCase() === String(product.category || '').toLowerCase() &&
          String(item.variety || '').toLowerCase() === String(product.variety || '').toLowerCase()
      )
    : null;
  const rateOverride = exactRateOverride || categorySizeRateOverride;

  return {
    rate: rateOverride ? rateOverride.rate : product.rate,
    rateMode: rateOverride ? rateOverride.rateMode || 'packet' : product.rateMode || 'packet',
  };
}

function packetRateFromPricing(packagingSize, pricing) {
  if (pricing.rateMode === 'piece') {
    return roundMoney(Number(packagingSize || 0) * pricing.rate);
  }

  return pricing.rate;
}

function serializeBill(bill) {
  return {
    id: bill._id.toString(),
    billNumber: bill.billNumber,
    customer: bill.customer?._id?.toString?.() || bill.customer?.toString?.(),
    customerNameSnapshot: bill.customerNameSnapshot,
    customerPhoneSnapshot: bill.customerPhoneSnapshot,
    companySnapshot: bill.companySnapshot,
    items: bill.items,
    subtotal: bill.subtotal,
    discount: bill.discount,
    tax: bill.tax,
    total: bill.total,
    paidAmount: bill.paidAmount,
    dueAmount: bill.dueAmount,
    status: bill.status,
    cancelledAt: bill.cancelledAt,
    cancelReason: bill.cancelReason,
    note: bill.note,
    createdAt: bill.createdAt,
    updatedAt: bill.updatedAt,
  };
}

async function nextBillNumber(session) {
  const counter = await Counter.findOneAndUpdate(
    { name: 'bill' },
    { $inc: { value: 1 } },
    { new: true, upsert: true, session }
  );

  return `FL-${String(counter.value).padStart(5, '0')}`;
}

async function listBills(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const customerId = optionalObjectId(req.query.customer, 'Customer id');
    const status = String(req.query.status || '').trim();
    const createdAt = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (customerId) {
      query.customer = customerId;
    }

    if (status === 'due') {
      query.dueAmount = { $gt: 0 };
    } else if (['paid', 'partial', 'unpaid', 'cancelled'].includes(status)) {
      query.status = status;
    }

    if (createdAt) {
      query.createdAt = createdAt;
    }

    if (search) {
      query.$or = [
        { billNumber: { $regex: search, $options: 'i' } },
        { customerNameSnapshot: { $regex: search, $options: 'i' } },
        { customerPhoneSnapshot: { $regex: search, $options: 'i' } },
      ];
    }

    const bills = await Bill.find(query).sort({ createdAt: -1 }).limit(100);
    res.json({ bills: bills.map(serializeBill) });
  } catch (error) {
    next(error);
  }
}

async function getBill(req, res, next) {
  try {
    const bill = await Bill.findById(requireObjectId(req.params.id, 'Bill id'));

    if (!bill) {
      return res.status(404).json({ message: 'Bill not found' });
    }

    res.json({ bill: serializeBill(bill) });
  } catch (error) {
    next(error);
  }
}

async function createBill(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let savedBill;

    await session.withTransaction(async () => {
      const customerId = requireObjectId(req.body.customer, 'Customer id');
      const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
      const settings = await getOrCreateSettings();
      const discount =
        req.body.discount === undefined
          ? settings.defaultDiscount
          : parseNonNegativeNumber(req.body.discount, 'Discount');
      const tax =
        req.body.tax === undefined ? settings.defaultTax : parseNonNegativeNumber(req.body.tax, 'Tax');
      const paidAmount = parseNonNegativeNumber(req.body.paidAmount, 'Paid amount');

      if (rawItems.length === 0) {
        const error = new Error('At least one product is required');
        error.statusCode = 400;
        throw error;
      }

      if (rawItems.length > 50) {
        const error = new Error('A bill can contain at most 50 product lines');
        error.statusCode = 400;
        throw error;
      }

      const productIds = rawItems.map((item) => requireObjectId(item.product, 'Product id'));
      if (new Set(productIds).size !== productIds.length) {
        const error = new Error('A product can be added only once per bill');
        error.statusCode = 400;
        throw error;
      }

      const customer = await Customer.findById(customerId).session(session);
      if (!customer || !customer.isActive) {
        const error = new Error('Active customer not found');
        error.statusCode = 400;
        throw error;
      }

      const items = [];
      const movementPayloads = [];
      let subtotal = 0;

      for (const rawItem of rawItems) {
        const productId = requireObjectId(rawItem.product, 'Product id');
        const quantity = parsePositiveNumber(rawItem.quantity, 'Quantity');

        const product = await Product.findById(productId).session(session);
        if (!product || !product.isActive) {
          const error = new Error('Active product not found');
          error.statusCode = 400;
          throw error;
        }

        if (product.currentStock < quantity) {
          const error = new Error(`${productDisplayName(product)} has only ${product.currentStock} in stock`);
          error.statusCode = 400;
          throw error;
        }

        const defaultPricing = customerRateForProduct(customer, product);
        const submittedRateMode = String(rawItem.rateMode || defaultPricing.rateMode || 'piece').trim().toLowerCase();
        const pricing = {
          rate: rawItem.rate === undefined ? defaultPricing.rate : parsePositiveNumber(rawItem.rate, 'Rate'),
          rateMode: rateModes.includes(submittedRateMode) ? submittedRateMode : defaultPricing.rateMode,
        };
        const rawPackagingSize = rawItem.packagingSize ?? rawItem.cupsPerPacket;
        const hasPackagingSize =
          rawPackagingSize !== undefined && rawPackagingSize !== null && String(rawPackagingSize).trim() !== '';
        const packagingSize =
          pricing.rateMode === 'piece'
            ? parsePositiveInteger(
                hasPackagingSize ? rawPackagingSize : product.packagingSize,
                'Pieces per packet'
              )
            : hasPackagingSize
              ? parsePositiveInteger(rawPackagingSize, 'Pieces per packet')
              : 0;
        const rawPacketCount = rawItem.packetCountPerCarton ?? rawItem.packetsPerCarton;
        const hasPacketCount =
          rawPacketCount !== undefined && rawPacketCount !== null && String(rawPacketCount).trim() !== '';
        const packetCountPerCarton = parsePositiveInteger(
          hasPacketCount ? rawPacketCount : product.packetCountPerCarton || 1,
          'Packets per carton'
        );
        const effectivePacketRate = packetRateFromPricing(packagingSize, pricing);
        const lineTotal = roundMoney(effectivePacketRate * packetCountPerCarton * quantity);
        subtotal = roundMoney(subtotal + lineTotal);
        const previousStock = product.currentStock;
        const newStock = roundMoney(previousStock - quantity);

        product.currentStock = newStock;
        await product.save({ session });

        items.push({
          product: product._id,
          productNameSnapshot: productDisplayName(product),
          categorySnapshot: product.category,
          varietySnapshot: product.variety || '',
          unitSnapshot: packagingSize > 0 ? `${packagingSize} pcs` : 'packet',
          rateSnapshot: pricing.rate,
          rateModeSnapshot: pricing.rateMode,
          packetCountPerCartonSnapshot: packetCountPerCarton,
          effectivePacketRateSnapshot: effectivePacketRate,
          quantity,
          lineTotal,
        });

        movementPayloads.push({
          product: product._id,
          type: 'out',
          quantity,
          previousStock,
          newStock,
          reason: 'sale',
          note: 'Bill sale',
          createdBy: req.user._id,
        });
      }

      if (discount > subtotal) {
        const error = new Error('Discount cannot be greater than subtotal');
        error.statusCode = 400;
        throw error;
      }

      const total = roundMoney(subtotal - discount + tax);
      if (paidAmount > total) {
        const error = new Error('Paid amount cannot be greater than bill total');
        error.statusCode = 400;
        throw error;
      }

      const dueAmount = roundMoney(total - paidAmount);
      const status = dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
      const billNumber = await nextBillNumber(session);

      const [bill] = await Bill.create(
        [
          {
            billNumber,
            customer: customer._id,
            customerNameSnapshot: customer.name,
            customerPhoneSnapshot: customer.phone,
            companySnapshot: {
              companyName: settings.companyName,
              address: settings.address,
              phone: settings.phone,
              logoUrl: settings.logoUrl,
              footerNote: settings.footerNote,
              billTitle: settings.billTitle,
            },
            items,
            subtotal,
            discount,
            tax,
            total,
            paidAmount,
            dueAmount,
            status,
            note: normalizeText(req.body.note, 500, 'Note'),
            createdBy: req.user._id,
          },
        ],
        { session }
      );

      await StockMovement.create(
        movementPayloads.map((movement) => ({ ...movement, bill: bill._id })),
        { session, ordered: true }
      );

      customer.currentDue = roundMoney(customer.currentDue + dueAmount);
      await customer.save({ session });
      savedBill = bill;
    });

    res.status(201).json({ bill: serializeBill(savedBill) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function cancelBill(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let cancelledBill;

    await session.withTransaction(async () => {
      const bill = await Bill.findById(requireObjectId(req.params.id, 'Bill id')).session(session);

      if (!bill) {
        const error = new Error('Bill not found');
        error.statusCode = 404;
        throw error;
      }

      if (bill.status === 'cancelled') {
        const error = new Error('Bill is already cancelled');
        error.statusCode = 400;
        throw error;
      }

      if (bill.paidAmount > 0) {
        const error = new Error('Bills with recorded payments cannot be cancelled. Reverse or adjust the payment first.');
        error.statusCode = 400;
        throw error;
      }

      const reason = normalizeText(req.body.reason, 500, 'Cancel reason');
      if (!reason) {
        const error = new Error('Cancel reason is required');
        error.statusCode = 400;
        throw error;
      }

      for (const item of bill.items) {
        const product = await Product.findById(item.product).session(session);
        if (!product) {
          continue;
        }

        const previousStock = product.currentStock;
        const newStock = roundMoney(previousStock + Number(item.quantity || 0));
        product.currentStock = newStock;
        await product.save({ session });

        await StockMovement.create(
          [
            {
              product: product._id,
              type: 'in',
              quantity: item.quantity,
              previousStock,
              newStock,
              reason: 'return',
              note: `Cancelled ${bill.billNumber}: ${reason}`,
              bill: bill._id,
              createdBy: req.user._id,
            },
          ],
          { session }
        );
      }

      const customer = await Customer.findById(bill.customer).session(session);
      if (customer) {
        customer.currentDue = roundMoney(Math.max(0, customer.currentDue - bill.dueAmount));
        await customer.save({ session });
      }

      bill.dueAmount = 0;
      bill.status = 'cancelled';
      bill.cancelledAt = new Date();
      bill.cancelReason = reason;
      await bill.save({ session });
      cancelledBill = bill;
    });

    res.json({ bill: serializeBill(cancelledBill) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

module.exports = {
  cancelBill,
  createBill,
  getBill,
  listBills,
};
