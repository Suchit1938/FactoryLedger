const { Supplier, buyingRateModes } = require('../models/Supplier');
const Purchase = require('../models/Purchase');
const SupplierPayment = require('../models/SupplierPayment');
const { Product } = require('../models/Product');
const { formatProductDisplayName } = require('../utils/productDisplay');
const { buildPartyStatement } = require('../services/partyStatementService');
const {
  buildPartyListQuery,
  ensureUniquePartyPhone,
  summarizePartyActivity,
} = require('../utils/controllerHelpers');
const {
  badRequest,
  normalizePhone,
  normalizeText,
  optionalObjectId,
  parseMoney,
  requireObjectId,
} = require('../utils/validation');

function serializeSupplier(supplier, summary = {}) {
  return {
    id: supplier._id.toString(),
    name: supplier.name,
    phone: supplier.phone || '',
    address: supplier.address || '',
    openingDue: supplier.openingDue,
    currentDue: supplier.currentDue,
    notes: supplier.notes || '',
    buyingRates: (supplier.buyingRates || []).map((entry) => ({
      product: entry.product?.toString?.() || '',
      productNameSnapshot: entry.productNameSnapshot || '',
      rate: entry.rate,
      rateMode: entry.rateMode || 'carton',
    })),
    isActive: supplier.isActive,
    totalPurchases: summary.totalPurchases || 0,
    lastPurchaseAt: summary.lastPurchaseAt || null,
    lastPaymentAt: summary.lastPaymentAt || null,
    createdAt: supplier.createdAt,
    updatedAt: supplier.updatedAt,
  };
}

async function buildBuyingRates(rawBuyingRates) {
  const rows = Array.isArray(rawBuyingRates) ? rawBuyingRates : [];
  const cleanRows = rows
    .map((row) => {
      const product = optionalObjectId(row.product, 'Product id');
      if (!product && !row.rate) {
        return null;
      }

      const normalizedMode = String(row.rateMode || 'carton').trim().toLowerCase();
      const rateMode = buyingRateModes.includes(normalizedMode) ? normalizedMode : 'carton';

      if (!product) {
        throw badRequest('Select a product for each supplier buying rate');
      }

      return {
        product,
        rate: parseMoney(row.rate, 'Buying rate', {
          positive: true,
          decimals: rateMode === 'piece' ? 4 : 2,
        }),
        rateMode,
      };
    })
    .filter(Boolean);

  const productIds = cleanRows.map((row) => row.product);
  if (new Set(productIds).size !== productIds.length) {
    throw badRequest('Each product can have only one buying rate per supplier');
  }

  if (cleanRows.length === 0) {
    return [];
  }

  const products = await Product.find({ _id: { $in: productIds }, isActive: true });
  const productById = new Map(products.map((product) => [product._id.toString(), product]));

  return cleanRows.map((row) => {
    const product = productById.get(row.product);
    if (!product) {
      throw badRequest('Active product not found for supplier buying rate');
    }

    return {
      product: product._id,
      productNameSnapshot: formatProductDisplayName(product),
      rate: row.rate,
      rateMode: row.rateMode,
    };
  });
}

async function buildSupplierPayload(body, userId, existingSupplier) {
  const name = normalizeText(body.name, 100, 'Supplier name', { required: true });
  const phone = normalizePhone(body.phone, { required: false });
  const openingDue = existingSupplier
    ? existingSupplier.openingDue
    : parseMoney(body.openingDue, 'Opening due');

  return {
    name,
    phone,
    address: normalizeText(body.address, 500, 'Address'),
    openingDue,
    currentDue: existingSupplier ? existingSupplier.currentDue : openingDue,
    notes: normalizeText(body.notes, 500, 'Notes'),
    buyingRates:
      body.buyingRates === undefined && existingSupplier
        ? existingSupplier.buyingRates
        : await buildBuyingRates(body.buyingRates),
    createdBy: userId,
  };
}

async function listSuppliers(req, res, next) {
  try {
    const query = buildPartyListQuery(req.query);
    const suppliers = await Supplier.find(query).sort({ createdAt: -1 });
    const summaryBySupplier = await summarizePartyActivity({
      partyIds: suppliers.map((supplier) => supplier._id),
      partyField: 'supplier',
      DocModel: Purchase,
      PaymentModel: SupplierPayment,
      countField: 'totalPurchases',
      lastDocField: 'lastPurchaseAt',
    });

    res.json({
      suppliers: suppliers.map((supplier) =>
        serializeSupplier(supplier, summaryBySupplier.get(supplier._id.toString()))
      ),
    });
  } catch (error) {
    next(error);
  }
}

async function getSupplier(req, res, next) {
  try {
    const supplier = await Supplier.findById(requireObjectId(req.params.id, 'Supplier id'));

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    res.json({ supplier: serializeSupplier(supplier) });
  } catch (error) {
    next(error);
  }
}

async function createSupplier(req, res, next) {
  try {
    const payload = await buildSupplierPayload(req.body, req.user._id);
    await ensureUniquePartyPhone(Supplier, 'supplier', payload.phone);

    const supplier = await Supplier.create(payload);
    res.status(201).json({ supplier: serializeSupplier(supplier) });
  } catch (error) {
    next(error);
  }
}

async function updateSupplier(req, res, next) {
  try {
    const supplier = await Supplier.findById(requireObjectId(req.params.id, 'Supplier id'));

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const payload = await buildSupplierPayload(req.body, req.user._id, supplier);
    await ensureUniquePartyPhone(Supplier, 'supplier', payload.phone, supplier._id);

    supplier.name = payload.name;
    supplier.phone = payload.phone;
    supplier.address = payload.address;
    supplier.openingDue = payload.openingDue;
    supplier.notes = payload.notes;
    supplier.buyingRates = payload.buyingRates;

    await supplier.save();
    res.json({ supplier: serializeSupplier(supplier) });
  } catch (error) {
    next(error);
  }
}

async function deactivateSupplier(req, res, next) {
  try {
    const supplier = await Supplier.findById(requireObjectId(req.params.id, 'Supplier id'));

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    supplier.isActive = false;
    await supplier.save();

    res.json({ supplier: serializeSupplier(supplier) });
  } catch (error) {
    next(error);
  }
}

async function getSupplierStatement(req, res, next) {
  try {
    const supplier = await Supplier.findById(requireObjectId(req.params.id, 'Supplier id'));

    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const statement = await buildPartyStatement({
      party: supplier,
      partyType: 'supplier',
      DocModel: Purchase,
      PaymentModel: SupplierPayment,
      partyField: 'supplier',
      docNumberField: 'purchaseNumber',
      allocationDocNumberField: 'purchaseNumberSnapshot',
      query: req.query,
    });

    res.json({ statement });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createSupplier,
  deactivateSupplier,
  getSupplier,
  getSupplierStatement,
  listSuppliers,
  updateSupplier,
};
