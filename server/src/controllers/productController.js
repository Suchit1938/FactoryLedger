const { Product, rateModes } = require('../models/Product');
const { StockMovement, movementReasons } = require('../models/StockMovement');
const { formatProductDisplayName, toTitleCase } = require('../utils/productDisplay');
const {
  normalizeSearch,
  normalizeText: validateText,
  requireObjectId,
} = require('../utils/validation');

function parseNonNegativeNumber(value, fieldName) {
  const number = Number(value || 0);

  if (!Number.isFinite(number) || number < 0) {
    const error = new Error(`${fieldName} must be a non-negative number`);
    error.statusCode = 400;
    throw error;
  }

  return number;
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

function parseRate(value, fieldName) {
  const number = Number(value || 0);

  if (!Number.isFinite(number) || number <= 0) {
    const error = new Error(`${fieldName} must be greater than zero`);
    error.statusCode = 400;
    throw error;
  }

  if (Math.abs(number * 10000 - Math.round(number * 10000)) > 1e-8) {
    const error = new Error(`${fieldName} can have at most 4 decimal places`);
    error.statusCode = 400;
    throw error;
  }

  return number;
}

function normalizeChoice(value) {
  return String(value || '').trim().toLowerCase();
}

function escapeRegex(value) {
  return String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function serializeProduct(product) {
  const categoryLabel = toTitleCase(product.category);
  const displayName = formatProductDisplayName(product);

  return {
    id: product._id.toString(),
    name: product.name,
    category: product.category,
    categoryLabel,
    variety: product.variety || '',
    packagingSize: product.packagingSize || '',
    unitLabel: product.unitLabel,
    packetCountPerCarton: product.packetCountPerCarton || 1,
    rateMode: product.rateMode || 'piece',
    rate: product.rate,
    currentStock: product.currentStock,
    lowStockThreshold: product.lowStockThreshold,
    isLowStock: product.currentStock <= product.lowStockThreshold,
    notes: product.notes,
    isActive: product.isActive,
    displayName,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function serializeMovement(movement) {
  const product = movement.product;
  return {
    id: movement._id.toString(),
    product: product?._id?.toString?.() || product?.toString?.(),
    productName: product?.displayName || undefined,
    type: movement.type,
    quantity: movement.quantity,
    previousStock: movement.previousStock,
    newStock: movement.newStock,
    reason: movement.reason,
    note: movement.note,
    partyName: movement.partyName || '',
    buyingRate: movement.buyingRate ?? null,
    buyingRateMode: movement.buyingRateMode || '',
    purchase: movement.purchase?.toString?.() || null,
    supplier: movement.supplier?.toString?.() || null,
    createdAt: movement.createdAt,
  };
}

function buildProductPayload(body, userId, existingProduct) {
  const category = normalizeChoice(validateText(body.category, 40, 'Category'));
  const isPlastics = category === 'plastics';
  const rawName = validateText(body.name, 80, 'Product name');
  const name = isPlastics ? rawName : rawName || 'Paper Cup';
  const variety = validateText(body.variety, 30, isPlastics ? 'Size' : 'Cup size ml');
  const unitLabel = validateText(body.unitLabel || 'pack', 20, 'Unit label') || 'pack';

  if (!category) {
    const error = new Error('Category is required');
    error.statusCode = 400;
    throw error;
  }

  if (!name) {
    const error = new Error('Product name is required');
    error.statusCode = 400;
    throw error;
  }

  if (!isPlastics) {
    if (!variety) {
      const error = new Error('Cup size ml is required');
      error.statusCode = 400;
      throw error;
    }

    if (!/^\d{1,4}$/.test(variety)) {
      const error = new Error('Cup size ml must be a whole number');
      error.statusCode = 400;
      throw error;
    }
  }

  return {
    name,
    category,
    variety: variety || '',
    packagingSize: '',
    unitLabel,
    packetCountPerCarton: 1,
    rateMode: 'piece',
    rate: parseRate(body.rate, 'Base rate'),
    currentStock: existingProduct
      ? existingProduct.currentStock
      : parseNonNegativeNumber(body.currentStock, 'Current stock'),
    lowStockThreshold: parseNonNegativeNumber(body.lowStockThreshold, 'Low stock threshold'),
    notes: validateText(body.notes, 500, 'Notes'),
    createdBy: userId,
  };
}

async function ensureUniqueProduct(payload, excludedId) {
  const duplicate = await Product.findOne({
    name: { $regex: `^${escapeRegex(payload.name)}$`, $options: 'i' },
    category: payload.category,
    variety: payload.variety ? { $regex: `^${escapeRegex(payload.variety)}$`, $options: 'i' } : '',
    isActive: true,
    ...(excludedId ? { _id: { $ne: excludedId } } : {}),
  });

  if (duplicate) {
    const error = new Error('This product is already added with the same name, category, and size');
    error.statusCode = 409;
    throw error;
  }
}

function parseOptionalBuyingRate(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null;
  }

  return parseRate(value, 'Buying rate');
}

async function createMovement({
  product,
  type,
  quantity,
  previousStock,
  newStock,
  reason,
  note,
  partyName = '',
  buyingRate = null,
  buyingRateMode = '',
  userId,
}) {
  return StockMovement.create({
    product: product._id,
    type,
    quantity,
    previousStock,
    newStock,
    reason,
    note,
    partyName,
    buyingRate,
    buyingRateMode,
    createdBy: userId,
  });
}

async function listProducts(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const status = String(req.query.status || 'active');
    const category = normalizeChoice(req.query.category);
    const query = {};

    if (status === 'active') {
      query.isActive = true;
    } else if (status === 'inactive') {
      query.isActive = false;
    }

    if (category && category !== 'all') {
      query.category = category;
    }

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { category: { $regex: search, $options: 'i' } },
        { variety: { $regex: search, $options: 'i' } },
      ];
    }

    const products = await Product.find(query).sort({ category: 1, name: 1, variety: 1 });
    res.json({ products: products.map(serializeProduct) });
  } catch (error) {
    next(error);
  }
}

async function getProduct(req, res, next) {
  try {
    const product = await Product.findById(requireObjectId(req.params.id, 'Product id'));

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const movements = await StockMovement.find({ product: product._id })
      .sort({ createdAt: -1 })
      .limit(25)
      .populate('product');

    res.json({
      product: serializeProduct(product),
      movements: movements.map(serializeMovement),
    });
  } catch (error) {
    next(error);
  }
}

async function createProduct(req, res, next) {
  try {
    const payload = buildProductPayload(req.body, req.user._id);
    await ensureUniqueProduct(payload);

    const product = await Product.create(payload);

    if (product.currentStock > 0) {
      await createMovement({
        product,
        type: 'in',
        quantity: product.currentStock,
        previousStock: 0,
        newStock: product.currentStock,
        reason: 'adjustment',
        note: 'Opening stock',
        userId: req.user._id,
      });
    }

    res.status(201).json({ product: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
}

async function updateProduct(req, res, next) {
  try {
    const product = await Product.findById(requireObjectId(req.params.id, 'Product id'));

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const payload = buildProductPayload(req.body, req.user._id, product);
    await ensureUniqueProduct(payload, product._id);

    product.name = payload.name;
    product.category = payload.category;
    product.variety = payload.variety;
    product.packagingSize = payload.packagingSize;
    product.unitLabel = payload.unitLabel;
    product.packetCountPerCarton = payload.packetCountPerCarton;
    product.rateMode = payload.rateMode;
    product.rate = payload.rate;
    product.lowStockThreshold = payload.lowStockThreshold;
    product.notes = payload.notes;

    await product.save();
    res.json({ product: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
}

async function stockInProduct(req, res, next) {
  try {
    const product = await Product.findById(requireObjectId(req.params.id, 'Product id'));

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (!product.isActive) {
      return res.status(400).json({ message: 'Inactive products cannot be restocked' });
    }

    const quantity = parsePositiveNumber(req.body.quantity, 'Quantity');
    const reason = normalizeChoice(req.body.reason || 'purchase');

    if (!movementReasons.includes(reason) || reason === 'sale') {
      return res.status(400).json({ message: 'Stock-in reason must be purchase, return, adjustment, or wastage' });
    }

    const partyName = validateText(req.body.partyName, 100, 'Party name');
    const buyingRate = parseOptionalBuyingRate(req.body.buyingRate);
    const buyingRateMode = buyingRate !== null ? validateText(req.body.buyingRateMode || 'carton', 20, 'Buying rate unit') || 'carton' : '';

    const previousStock = product.currentStock;
    const newStock = previousStock + quantity;
    product.currentStock = newStock;
    await product.save();

    const movement = await createMovement({
      product,
      type: 'in',
      quantity,
      previousStock,
      newStock,
      reason,
      note: validateText(req.body.note, 500, 'Note'),
      partyName,
      buyingRate,
      buyingRateMode,
      userId: req.user._id,
    });

    res.json({
      product: serializeProduct(product),
      movement: serializeMovement(movement),
    });
  } catch (error) {
    next(error);
  }
}

async function adjustProductStock(req, res, next) {
  try {
    const product = await Product.findById(requireObjectId(req.params.id, 'Product id'));

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    if (!product.isActive) {
      return res.status(400).json({ message: 'Inactive products cannot be adjusted' });
    }

    const quantity = parsePositiveNumber(req.body.quantity, 'Quantity');
    const movementType = normalizeChoice(req.body.type || 'out');
    const reason = normalizeChoice(req.body.reason || 'adjustment');

    if (!['in', 'out'].includes(movementType)) {
      return res.status(400).json({ message: 'Stock movement type must be in or out' });
    }

    if (!movementReasons.includes(reason) || reason === 'sale') {
      return res.status(400).json({ message: 'Stock adjustment reason must be purchase, return, wastage, or adjustment' });
    }

    const partyName = movementType === 'in' ? validateText(req.body.partyName, 100, 'Party name') : '';
    const buyingRate = movementType === 'in' ? parseOptionalBuyingRate(req.body.buyingRate) : null;
    const buyingRateMode =
      buyingRate !== null ? validateText(req.body.buyingRateMode || 'carton', 20, 'Buying rate unit') || 'carton' : '';

    const previousStock = product.currentStock;
    const newStock = movementType === 'in' ? previousStock + quantity : previousStock - quantity;

    if (newStock < 0) {
      return res.status(400).json({ message: 'Stock adjustment cannot make stock negative' });
    }

    product.currentStock = newStock;
    await product.save();

    const movement = await createMovement({
      product,
      type: movementType,
      quantity,
      previousStock,
      newStock,
      reason,
      note: validateText(req.body.note, 500, 'Note'),
      partyName,
      buyingRate,
      buyingRateMode,
      userId: req.user._id,
    });

    res.json({
      product: serializeProduct(product),
      movement: serializeMovement(movement),
    });
  } catch (error) {
    next(error);
  }
}

async function bulkStockInProducts(req, res, next) {
  try {
    const { items, reason: globalReason, note: globalNote } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Items array is required' });
    }

    const reason = normalizeChoice(globalReason || 'purchase');
    if (!movementReasons.includes(reason) || reason === 'sale') {
      return res.status(400).json({ message: 'Stock-in reason must be purchase, return, adjustment, or wastage' });
    }

    const partyName = validateText(req.body.partyName, 100, 'Party name');
    const results = [];

    for (const item of items) {
      const { productId, quantity: rawQuantity, buyingRate: rawBuyingRate, buyingRateMode: rawBuyingRateMode } = item;
      const validProductId = requireObjectId(productId, 'Product id');
      const quantity = parsePositiveNumber(rawQuantity, `Quantity for ${productId}`);
      const buyingRate = parseOptionalBuyingRate(rawBuyingRate);
      const buyingRateMode =
        buyingRate !== null ? validateText(rawBuyingRateMode || 'carton', 20, 'Buying rate unit') || 'carton' : '';

      const product = await Product.findById(validProductId);
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${productId}` });
      }
      if (!product.isActive) {
        return res.status(400).json({ message: `Product is inactive: ${product.displayName}` });
      }

      const previousStock = product.currentStock;
      const newStock = previousStock + quantity;
      product.currentStock = newStock;
      await product.save();

      const movement = await createMovement({
        product,
        type: 'in',
        quantity,
        previousStock,
        newStock,
        reason,
        note: validateText(globalNote, 500, 'Note'),
        partyName: validateText(item.partyName || partyName, 100, 'Party name'),
        buyingRate,
        buyingRateMode,
        userId: req.user._id,
      });

      results.push({
        product: serializeProduct(product),
        movement: serializeMovement(movement),
      });
    }

    res.json({ success: true, results });
  } catch (error) {
    next(error);
  }
}

async function deactivateProduct(req, res, next) {
  try {
    const product = await Product.findById(requireObjectId(req.params.id, 'Product id'));

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    product.isActive = false;
    await product.save();

    res.json({ product: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  adjustProductStock,
  bulkStockInProducts,
  createProduct,
  deactivateProduct,
  getProduct,
  listProducts,
  stockInProduct,
  updateProduct,
};
