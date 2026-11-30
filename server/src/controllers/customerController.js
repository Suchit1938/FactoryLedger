const Customer = require('../models/Customer');
const Bill = require('../models/Bill');
const Payment = require('../models/Payment');
const { Product, rateModes } = require('../models/Product');
const { formatProductDisplayName, toTitleCase } = require('../utils/productDisplay');
const {
  buildPartyListQuery,
  ensureUniquePartyPhone,
  summarizePartyActivity,
} = require('../utils/controllerHelpers');
const {
  normalizePhone,
  normalizeText,
  optionalObjectId,
  parseMoney,
  requireObjectId,
} = require('../utils/validation');

function parseAmount(value, fieldName) {
  return parseMoney(value, fieldName);
}

function productDisplayName(product) {
  return formatProductDisplayName(product);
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
      rateMode: rateOverride.rateMode || 'piece',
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
    .map((row) => {
      const normalizedMode = String(row.rateMode || 'piece').trim().toLowerCase();
      const rateMode = rateModes.includes(normalizedMode) ? normalizedMode : 'piece';

      return {
        product: optionalObjectId(row.product, 'Product id'),
        category: normalizeText(row.category, 40, 'Product category').toLowerCase(),
        variety: normalizeText(row.variety, 30, 'Size'),
        rate: parseMoney(row.rate, 'Customer rate', {
          positive: true,
          decimals: rateMode === 'piece' ? 4 : 2,
        }),
        rateMode,
      };
    })
    .filter((row) => row.product || (row.category && row.variety));

  const rateKeys = cleanRows.map((row) => row.product || `${row.category}|${row.variety.toLowerCase()}`);
  if (new Set(rateKeys).size !== rateKeys.length) {
    const error = new Error('A product or category size can have only one decided rate for a customer');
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

  const openingDue = existingCustomer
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
  return ensureUniquePartyPhone(Customer, 'customer', phone, excludedId);
}

async function listCustomers(req, res, next) {
  try {
    const query = buildPartyListQuery(req.query);
    const customers = await Customer.find(query).sort({ createdAt: -1 });
    const summaryByCustomer = await summarizePartyActivity({
      partyIds: customers.map((customer) => customer._id),
      partyField: 'customer',
      DocModel: Bill,
      PaymentModel: Payment,
      countField: 'totalBills',
      lastDocField: 'lastBillAt',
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
