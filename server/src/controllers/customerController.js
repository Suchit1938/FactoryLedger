const Customer = require('../models/Customer');
const Bill = require('../models/Bill');
const Payment = require('../models/Payment');
const { Product, rateModes } = require('../models/Product');
const {
  normalizePhone,
  normalizeSearch,
  normalizeText,
  optionalObjectId,
  parseMoney,
  requireObjectId,
} = require('../utils/validation');

function parseAmount(value, fieldName) {
  return parseMoney(value, fieldName);
}

function toTitleCase(value) {
  return String(value || '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function productDisplayName(product) {
  const categoryLabel = toTitleCase(product.category);
  return `${product.name} ${categoryLabel} ${product.variety}ml - ${product.packagingSize} cups/packet - ${product.packetCountPerCarton} packets/carton`;
}

function serializeCustomer(customer, summary = {}) {
  return {
    id: customer._id.toString(),
    name: customer.name,
    phone: customer.phone,
    address: customer.address,
    openingDue: customer.openingDue,
    currentDue: customer.currentDue,
    notes: customer.notes,
    rateOverrides: (customer.rateOverrides || []).map((rateOverride) => ({
      product: rateOverride.product?.toString?.() || (rateOverride.product ? String(rateOverride.product) : ''),
      productNameSnapshot: rateOverride.productNameSnapshot || '',
      category: rateOverride.category,
      categoryLabelSnapshot: rateOverride.categoryLabelSnapshot,
      variety: rateOverride.variety,
      rate: rateOverride.rate,
      rateMode: rateOverride.rateMode || 'packet',
    })),
    isActive: customer.isActive,
    totalBills: summary.totalBills || 0,
    lastBillAt: summary.lastBillAt || null,
    lastPaymentAt: summary.lastPaymentAt || null,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

async function buildRateOverrides(rawRateOverrides) {
  const rows = Array.isArray(rawRateOverrides) ? rawRateOverrides : [];
  const cleanRows = rows
    .map((row) => ({
      product: optionalObjectId(row.product, 'Product id'),
      category: normalizeText(row.category, 40, 'Product category').toLowerCase(),
      variety: normalizeText(row.variety, 10, 'Cup size ml'),
      rate: parseAmount(row.rate, 'Customer product rate'),
      rateMode: rateModes.includes(String(row.rateMode || 'piece').trim().toLowerCase())
        ? String(row.rateMode || 'piece').trim().toLowerCase()
        : 'piece',
    }))
    .filter((row) => row.product || (row.category && row.variety));

  const invalidRate = cleanRows.find((row) => row.rate <= 0);
  if (invalidRate) {
    const error = new Error('Customer rate must be greater than zero');
    error.statusCode = 400;
    throw error;
  }

  const rateKeys = cleanRows.map((row) => row.product || `${row.category}|${row.variety.toLowerCase()}`);
  if (new Set(rateKeys).size !== rateKeys.length) {
    const error = new Error('A category and cup size can have only one decided rate for a customer');
    error.statusCode = 400;
    throw error;
  }

  if (cleanRows.length === 0) {
    return [];
  }

  const uniqueProductIds = Array.from(new Set(cleanRows.map((row) => row.product).filter(Boolean)));
  const products = await Product.find({ _id: { $in: uniqueProductIds }, isActive: true });
  const productById = new Map(products.map((product) => [product._id.toString(), product]));
  const categorySizeRows = cleanRows.filter((row) => !row.product);

  if (categorySizeRows.length) {
    const existingCombinations = await Product.find({
      isActive: true,
      $or: categorySizeRows.map((row) => ({ category: row.category, variety: row.variety })),
    }).select('category variety');
    const existingKeys = new Set(
      existingCombinations.map((product) => `${product.category.toLowerCase()}|${String(product.variety).toLowerCase()}`)
    );
    const missingCombination = categorySizeRows.find(
      (row) => !existingKeys.has(`${row.category.toLowerCase()}|${row.variety.toLowerCase()}`)
    );

    if (missingCombination) {
      const error = new Error('Customer pricing can only use category and cup size combinations already added in products');
      error.statusCode = 400;
      throw error;
    }
  }

  return cleanRows.map((row) => {
    const product = row.product ? productById.get(row.product) : null;

    if (row.product && !product) {
      const error = new Error('Active product not found for customer decided rate');
      error.statusCode = 400;
      throw error;
    }

    const category = product ? product.category : row.category;
    const variety = product ? product.variety : row.variety;

    return {
      product: product?._id,
      productNameSnapshot: product ? productDisplayName(product) : '',
      category,
      categoryLabelSnapshot: toTitleCase(category),
      variety,
      rate: row.rate,
      rateMode: row.rateMode,
    };
  });
}

async function buildCustomerPayload(body, userId, existingCustomer) {
  const name = normalizeText(body.name, 100, 'Customer name');
  const phone = normalizePhone(body.phone, { required: true });

  if (!name) {
    const error = new Error('Customer name is required');
    error.statusCode = 400;
    throw error;
  }

  if (!phone) {
    const error = new Error('Customer phone is required');
    error.statusCode = 400;
    throw error;
  }

  const openingDue =
    existingCustomer && body.openingDue === undefined
      ? existingCustomer.openingDue
      : parseAmount(body.openingDue, 'Opening due');

  return {
    name,
    phone,
    address: normalizeText(body.address, 500, 'Address'),
    openingDue,
    currentDue: existingCustomer ? existingCustomer.currentDue : openingDue,
    notes: normalizeText(body.notes, 500, 'Notes'),
    rateOverrides:
      body.rateOverrides === undefined && existingCustomer
        ? existingCustomer.rateOverrides
        : await buildRateOverrides(body.rateOverrides),
    createdBy: userId,
  };
}

async function ensureUniquePhone(phone, excludedId) {
  const duplicate = await Customer.findOne({
    phone,
    ...(excludedId ? { _id: { $ne: excludedId } } : {}),
  });

  if (duplicate) {
    const error = new Error('A customer with this phone number already exists');
    error.statusCode = 409;
    throw error;
  }
}

async function listCustomers(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const status = String(req.query.status || 'active');
    const query = {};

    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'inactive') {
      query.isActive = false;
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const customers = await Customer.find(query).sort({ createdAt: -1 });
    const customerIds = customers.map((customer) => customer._id);
    const [billSummaries, paymentSummaries] =
      customerIds.length === 0
        ? [[], []]
        : await Promise.all([
            Bill.aggregate([
              { $match: { customer: { $in: customerIds } } },
              {
                $group: {
                  _id: '$customer',
                  totalBills: { $sum: 1 },
                  lastBillAt: { $max: '$createdAt' },
                },
              },
            ]),
            Payment.aggregate([
              { $match: { customer: { $in: customerIds } } },
              {
                $group: {
                  _id: '$customer',
                  lastPaymentAt: { $max: '$createdAt' },
                },
              },
            ]),
          ]);
    const summaryByCustomer = new Map();

    billSummaries.forEach((summary) => {
      summaryByCustomer.set(summary._id.toString(), {
        ...(summaryByCustomer.get(summary._id.toString()) || {}),
        totalBills: summary.totalBills,
        lastBillAt: summary.lastBillAt,
      });
    });

    paymentSummaries.forEach((summary) => {
      summaryByCustomer.set(summary._id.toString(), {
        ...(summaryByCustomer.get(summary._id.toString()) || {}),
        lastPaymentAt: summary.lastPaymentAt,
      });
    });

    res.json({
      customers: customers.map((customer) => serializeCustomer(customer, summaryByCustomer.get(customer._id.toString()))),
    });
  } catch (error) {
    next(error);
  }
}

async function getCustomer(req, res, next) {
  try {
    const customer = await Customer.findById(requireObjectId(req.params.id, 'Customer id'));

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    res.json({ customer: serializeCustomer(customer) });
  } catch (error) {
    next(error);
  }
}

async function createCustomer(req, res, next) {
  try {
    const payload = await buildCustomerPayload(req.body, req.user._id);
    await ensureUniquePhone(payload.phone);

    const customer = await Customer.create(payload);
    res.status(201).json({ customer: serializeCustomer(customer) });
  } catch (error) {
    next(error);
  }
}

async function updateCustomer(req, res, next) {
  try {
    const customer = await Customer.findById(requireObjectId(req.params.id, 'Customer id'));

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const payload = await buildCustomerPayload(req.body, req.user._id, customer);
    await ensureUniquePhone(payload.phone, customer._id);

    customer.name = payload.name;
    customer.phone = payload.phone;
    customer.address = payload.address;
    customer.openingDue = payload.openingDue;
    customer.notes = payload.notes;
    customer.rateOverrides = payload.rateOverrides;

    await customer.save();
    res.json({ customer: serializeCustomer(customer) });
  } catch (error) {
    next(error);
  }
}

async function deactivateCustomer(req, res, next) {
  try {
    const customer = await Customer.findById(requireObjectId(req.params.id, 'Customer id'));

    if (!customer) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    customer.isActive = false;
    await customer.save();

    res.json({ customer: serializeCustomer(customer) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createCustomer,
  deactivateCustomer,
  getCustomer,
  listCustomers,
  updateCustomer,
};
