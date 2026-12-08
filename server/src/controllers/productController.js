const mongoose = require('mongoose');
const { Product } = require('../models/Product');
const { StockMovement, movementReasons } = require('../models/StockMovement');
const { recordAudit } = require('../services/auditService');
const { computeProductInsights } = require('../services/inventoryValuationService');
const { roundMoney } = require('../utils/controllerHelpers');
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

function normalizedLocationStocks(product) {
  const entries = (product.locationStocks || [])
    .filter((entry) => Number(entry.quantity || 0) > 0)
    .map((entry) => ({
      location: entry.location || 'Main Godown',
      quantity: roundMoney(entry.quantity),
    }));

  if (entries.length === 0 && Number(product.currentStock || 0) > 0) {
    return [{ location: 'Main Godown', quantity: roundMoney(product.currentStock) }];
  }

  return entries;
}

function applyLocationDelta(product, rawLocation, delta, { strictLocation = false } = {}) {
  const location = validateText(rawLocation || 'Main Godown', 50, 'Location') || 'Main Godown';
  const currentTotal = roundMoney(product.currentStock || 0);
  let entries = normalizedLocationStocks(product);

  if (delta > 0) {
    const existing = entries.find((entry) => entry.location.toLowerCase() === location.toLowerCase());
    if (existing) {
      existing.quantity = roundMoney(existing.quantity + delta);
    } else {
      entries.push({ location, quantity: roundMoney(delta) });
    }
    product.locationStocks = entries;
    return location;
  }

  if (delta < 0) {
    let remainingToDeduct = roundMoney(Math.abs(delta));
    if (entries.length === 0 && currentTotal > 0) {
      entries = [{ location: 'Main Godown', quantity: currentTotal }];
    }

    const target = entries.find((entry) => entry.location.toLowerCase() === location.toLowerCase());
    if (strictLocation && (!target || target.quantity < remainingToDeduct)) {
      const error = new Error(
        `${formatProductDisplayName(product)} has only ${target?.quantity || 0} cartons in ${location}`
      );
      error.statusCode = 400;
      throw error;
    }

    if (target) {
      const deduct = Math.min(target.quantity, remainingToDeduct);
      target.quantity = roundMoney(target.quantity - deduct);
      remainingToDeduct = roundMoney(remainingToDeduct - deduct);
    }

    for (const entry of entries) {
      if (remainingToDeduct <= 0) {
        break;
      }
      const deduct = Math.min(entry.quantity, remainingToDeduct);
      entry.quantity = roundMoney(entry.quantity - deduct);
      remainingToDeduct = roundMoney(remainingToDeduct - deduct);
    }

    product.locationStocks = entries.filter((entry) => entry.quantity > 0);
  }

  return location;
}

function serializeProduct(product, insight = null) {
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
    locationStocks: normalizedLocationStocks(product),
    lowStockThreshold: product.lowStockThreshold,
    isLowStock: product.currentStock <= product.lowStockThreshold,
    avgCostPerCarton: insight?.avgCostPerCarton ?? null,
    stockValue: insight?.stockValue ?? null,
    costSource: insight?.costSource ?? 'none',
    lastSoldAt: insight?.lastSoldAt ?? null,
    daysSinceLastSale: insight?.daysSinceLastSale ?? null,
    idleDays: insight?.idleDays ?? null,
    isSlowMoving: insight?.isSlowMoving ?? false,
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
    location: movement.location || 'Main Godown',
    toLocation: movement.toLocation || '',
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
  location = 'Main Godown',
  toLocation = '',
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
    location,
    toLocation,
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
    const isOwner = (req.user?.role || 'owner') === 'owner';
    const insightsMap = await computeProductInsights(products);

    let totalStockValue = 0;
    let costedProductsCount = 0;
    let slowMovingCount = 0;

    const serialized = products.map((product) => {
      const insight = insightsMap.get(product._id.toString()) || {};
      const safeInsight = isOwner
        ? insight
        : {
            ...insight,
            avgCostPerCarton: null,
            stockValue: null,
            costSource: 'none',
          };

      if (isOwner && insight.stockValue != null) {
        totalStockValue = roundMoney(totalStockValue + insight.stockValue);
        costedProductsCount += 1;
      }
      if (insight.isSlowMoving) {
        slowMovingCount += 1;
      }

      return serializeProduct(product, safeInsight);
    });

    res.json({
      products: serialized,
      summary: {
        totalStockValue: isOwner ? totalStockValue : null,
        costedProductsCount: isOwner ? costedProductsCount : 0,
        slowMovingCount,
      },
    });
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

    if (payload.currentStock > 0) {
      const openingLocation = validateText(req.body.location || 'Main Godown', 50, 'Location') || 'Main Godown';
      payload.locationStocks = [{ location: openingLocation, quantity: payload.currentStock }];
    }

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
        location: payload.locationStocks?.[0]?.location || 'Main Godown',
        userId: req.user._id,
      });
    }

    await recordAudit({
      req,
      action: 'product_created',
      entityType: 'product',
      entityId: product._id,
      summary: `Created product ${formatProductDisplayName(product)} (rate ${product.rate})`,
    });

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
    await recordAudit({
      req,
      action: 'product_updated',
      entityType: 'product',
      entityId: product._id,
      summary: `Updated product ${formatProductDisplayName(product)} (rate ${product.rate})`,
    });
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
    const location = applyLocationDelta(product, req.body.location, quantity);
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
      location,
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

    const location = applyLocationDelta(
      product,
      req.body.location,
      movementType === 'in' ? quantity : -quantity
    );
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
      location,
      userId: req.user._id,
    });

    await recordAudit({
      req,
      action: 'stock_adjusted',
      entityType: 'product',
      entityId: product._id,
      summary: `Adjusted ${formatProductDisplayName(product)}: ${movementType === 'in' ? '+' : '-'}${quantity} (${previousStock} -> ${newStock})`,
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
      const location = applyLocationDelta(product, item.location || req.body.location, quantity);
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
        location,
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

async function transferProductStock(req, res, next) {
  try {
    const product = await Product.findById(requireObjectId(req.params.id, 'Product id'));
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (!product.isActive) {
      return res.status(400).json({ message: 'Inactive products cannot be transferred' });
    }

    const fromLocation = validateText(req.body.fromLocation, 50, 'From location', { required: true });
    const toLocation = validateText(req.body.toLocation, 50, 'To location', { required: true });
    if (fromLocation.toLowerCase() === toLocation.toLowerCase()) {
      return res.status(400).json({ message: 'From and To locations must be different' });
    }

    const quantity = parsePositiveNumber(req.body.quantity, 'Transfer quantity');

    applyLocationDelta(product, fromLocation, -quantity, { strictLocation: true });
    applyLocationDelta(product, toLocation, quantity);
    await product.save();

    const movement = await createMovement({
      product,
      type: 'transfer',
      quantity,
      previousStock: product.currentStock,
      newStock: product.currentStock,
      reason: 'transfer',
      note: validateText(req.body.note, 500, 'Note') || `Moved ${fromLocation} -> ${toLocation}`,
      location: fromLocation,
      toLocation,
      userId: req.user._id,
    });

    await recordAudit({
      req,
      action: 'stock_transferred',
      entityType: 'product',
      entityId: product._id,
      summary: `Transferred ${quantity} ctns of ${formatProductDisplayName(product)} from ${fromLocation} to ${toLocation}`,
    });

    res.json({
      product: serializeProduct(product),
      movement: serializeMovement(movement),
    });
  } catch (error) {
    next(error);
  }
}

async function physicalStockCount(req, res, next) {
  const session = await mongoose.startSession();
  try {
    const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ message: 'At least one counted product is required' });
    }

    const defaultReason = normalizeChoice(req.body.reason || 'adjustment');
    if (!['adjustment', 'wastage'].includes(defaultReason)) {
      return res.status(400).json({ message: 'Physical count reason must be adjustment or wastage' });
    }
    const defaultNote = validateText(req.body.note, 500, 'Note') || 'Physical warehouse count';
    const location = validateText(req.body.location || 'Main Godown', 50, 'Location') || 'Main Godown';
    const updated = [];

    await session.withTransaction(async () => {
      for (const row of rawItems) {
        const productId = requireObjectId(row.product, 'Product id');
        const countedStock = parseNonNegativeNumber(row.countedStock, 'Counted stock');
        const product = await Product.findById(productId).session(session);
        if (!product || !product.isActive) {
          const error = new Error('Active product not found for physical stock count');
          error.statusCode = 400;
          throw error;
        }

        const previousStock = roundMoney(product.currentStock || 0);
        const diff = roundMoney(countedStock - previousStock);
        if (Math.abs(diff) < 1e-8) {
          continue;
        }

        const rowReason = normalizeChoice(row.reason || defaultReason);
        const reason = ['adjustment', 'wastage'].includes(rowReason) ? rowReason : defaultReason;
        const rowNote = validateText(row.note, 500, 'Note') || defaultNote;

        applyLocationDelta(product, row.location || location, diff);
        product.currentStock = roundMoney(countedStock);
        await product.save({ session });

        await StockMovement.create(
          [
            {
              product: product._id,
              type: diff > 0 ? 'in' : 'out',
              quantity: Math.abs(diff),
              previousStock,
              newStock: product.currentStock,
              reason,
              note: rowNote,
              location: row.location || location,
              createdBy: req.user._id,
            },
          ],
          { session }
        );

        updated.push({
          id: product._id.toString(),
          displayName: formatProductDisplayName(product),
          previousStock,
          countedStock: product.currentStock,
          variance: diff,
        });
      }
    });

    if (updated.length > 0) {
      await recordAudit({
        req,
        action: 'physical_stock_count',
        entityType: 'product',
        summary: `Physical stock count updated ${updated.length} product(s)`,
        details: { updated },
      });
    }

    res.json({ updatedCount: updated.length, updated });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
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
    await recordAudit({
      req,
      action: 'product_deactivated',
      entityType: 'product',
      entityId: product._id,
      summary: `Deactivated product ${formatProductDisplayName(product)}`,
    });

    res.json({ product: serializeProduct(product) });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  adjustProductStock,
  applyLocationDelta,
  bulkStockInProducts,
  createProduct,
  deactivateProduct,
  getProduct,
  listProducts,
  physicalStockCount,
  stockInProduct,
  transferProductStock,
  updateProduct,
};
