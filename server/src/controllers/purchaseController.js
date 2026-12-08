const mongoose = require('mongoose');
const { Product } = require('../models/Product');
const Purchase = require('../models/Purchase');
const { StockMovement } = require('../models/StockMovement');
const { Supplier, buyingRateModes } = require('../models/Supplier');
const { applyLocationDelta } = require('./productController');
const { recordAudit } = require('../services/auditService');
const { formatProductDisplayName } = require('../utils/productDisplay');
const {
  dateRangeQuery,
  nextCounterNumber,
  roundMoney,
} = require('../utils/controllerHelpers');
const {
  badRequest,
  normalizeSearch,
  normalizeText,
  optionalObjectId,
  parseMoney,
  parsePositiveInteger,
  requireObjectId,
} = require('../utils/validation');

function parsePositiveNumber(value, fieldName) {
  const number = Number(value || 0);

  if (!Number.isFinite(number) || number <= 0) {
    throw badRequest(`${fieldName} must be greater than zero`);
  }

  return number;
}

function serializePurchase(purchase) {
  return {
    id: purchase._id.toString(),
    purchaseNumber: purchase.purchaseNumber,
    supplierBillNumber: purchase.supplierBillNumber || '',
    supplier: purchase.supplier?._id?.toString?.() || purchase.supplier?.toString?.(),
    supplierNameSnapshot: purchase.supplierNameSnapshot,
    supplierPhoneSnapshot: purchase.supplierPhoneSnapshot || '',
    items: purchase.items,
    subtotal: purchase.subtotal,
    discount: purchase.discount,
    tax: purchase.tax,
    total: purchase.total,
    paidAmount: purchase.paidAmount,
    dueAmount: purchase.dueAmount,
    status: purchase.status,
    cancelledAt: purchase.cancelledAt,
    cancelReason: purchase.cancelReason || '',
    note: purchase.note || '',
    createdAt: purchase.createdAt,
    updatedAt: purchase.updatedAt,
  };
}

async function nextPurchaseNumber(session) {
  return nextCounterNumber('purchase', 'PUR', session);
}

function computeLineTotal({ quantity, rate, rateMode, packagingSize, packetCountPerCarton }) {
  if (rateMode === 'piece') {
    return roundMoney(rate * packagingSize * packetCountPerCarton * quantity);
  }

  if (rateMode === 'packet') {
    return roundMoney(rate * packetCountPerCarton * quantity);
  }

  return roundMoney(rate * quantity);
}

function upsertSupplierBuyingRate(supplier, product, productName, rate, rateMode) {
  const existingIndex = (supplier.buyingRates || []).findIndex(
    (entry) => entry.product?.toString?.() === product._id.toString()
  );

  const nextEntry = {
    product: product._id,
    productNameSnapshot: productName,
    rate,
    rateMode,
  };

  if (existingIndex >= 0) {
    supplier.buyingRates[existingIndex] = nextEntry;
    return;
  }

  supplier.buyingRates.push(nextEntry);
}

async function listPurchases(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const supplierId = optionalObjectId(req.query.supplier, 'Supplier id');
    const status = String(req.query.status || '').trim();
    const createdAt = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (supplierId) {
      query.supplier = supplierId;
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
        { purchaseNumber: { $regex: search, $options: 'i' } },
        { supplierBillNumber: { $regex: search, $options: 'i' } },
        { supplierNameSnapshot: { $regex: search, $options: 'i' } },
        { supplierPhoneSnapshot: { $regex: search, $options: 'i' } },
      ];
    }

    const purchases = await Purchase.find(query).sort({ createdAt: -1 }).limit(100);
    res.json({ purchases: purchases.map(serializePurchase) });
  } catch (error) {
    next(error);
  }
}

async function getPurchase(req, res, next) {
  try {
    const purchase = await Purchase.findById(requireObjectId(req.params.id, 'Purchase id'));

    if (!purchase) {
      return res.status(404).json({ message: 'Purchase not found' });
    }

    res.json({ purchase: serializePurchase(purchase) });
  } catch (error) {
    next(error);
  }
}

async function createPurchase(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let savedPurchase;

    await session.withTransaction(async () => {
      const supplierId = requireObjectId(req.body.supplier, 'Supplier id');
      const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
      const supplierBillNumber = normalizeText(req.body.supplierBillNumber, 60, 'Supplier bill number');
      const discount = parseMoney(req.body.discount, 'Discount');
      const tax = parseMoney(req.body.tax, 'Tax');
      const paidAmount = parseMoney(req.body.paidAmount, 'Paid amount');

      if (rawItems.length === 0) {
        throw badRequest('At least one product is required');
      }

      if (rawItems.length > 50) {
        throw badRequest('A purchase can contain at most 50 product lines');
      }

      const productIds = rawItems.map((item) => requireObjectId(item.product, 'Product id'));
      if (new Set(productIds).size !== productIds.length) {
        throw badRequest('A product can be added only once per purchase');
      }

      const supplier = await Supplier.findById(supplierId).session(session);
      if (!supplier || !supplier.isActive) {
        throw badRequest('Active supplier not found');
      }

      const items = [];
      const movementPayloads = [];
      let subtotal = 0;

      for (const rawItem of rawItems) {
        const productId = requireObjectId(rawItem.product, 'Product id');
        const quantity = parsePositiveNumber(rawItem.quantity, 'Cartons');

        const product = await Product.findById(productId).session(session);
        if (!product || !product.isActive) {
          throw badRequest('Active product not found');
        }

        const submittedMode = String(rawItem.rateMode || 'carton').trim().toLowerCase();
        const rateMode = buyingRateModes.includes(submittedMode) ? submittedMode : 'carton';
        const rate = parseMoney(rawItem.rate, 'Buying rate', {
          positive: true,
          decimals: rateMode === 'piece' ? 4 : 2,
        });

        const rawPackagingSize = rawItem.packagingSize ?? rawItem.cupsPerPacket;
        const hasPackagingSize =
          rawPackagingSize !== undefined && rawPackagingSize !== null && String(rawPackagingSize).trim() !== '';
        const packagingSize =
          rateMode === 'piece'
            ? parsePositiveInteger(rawPackagingSize, 'Pieces per packet')
            : hasPackagingSize
              ? parsePositiveInteger(rawPackagingSize, 'Pieces per packet')
              : 0;

        const rawPacketCount = rawItem.packetCountPerCarton ?? rawItem.packetsPerCarton;
        const hasPacketCount =
          rawPacketCount !== undefined && rawPacketCount !== null && String(rawPacketCount).trim() !== '';
        const packetCountPerCarton =
          rateMode === 'piece' || rateMode === 'packet'
            ? parsePositiveInteger(hasPacketCount ? rawPacketCount : 1, 'Packets per carton')
            : 1;

        const productName = formatProductDisplayName(product);
        const lineTotal = computeLineTotal({
          quantity,
          rate,
          rateMode,
          packagingSize,
          packetCountPerCarton,
        });
        subtotal = roundMoney(subtotal + lineTotal);

        const previousStock = product.currentStock;
        const newStock = roundMoney(previousStock + quantity);
        applyLocationDelta(product, rawItem.location || req.body.location, quantity);
        product.currentStock = newStock;
        await product.save({ session });

        upsertSupplierBuyingRate(supplier, product, productName, rate, rateMode);

        items.push({
          product: product._id,
          productNameSnapshot: productName,
          categorySnapshot: product.category,
          varietySnapshot: product.variety || '',
          quantity,
          rateSnapshot: rate,
          rateModeSnapshot: rateMode,
          packagingSizeSnapshot: packagingSize,
          packetCountPerCartonSnapshot: packetCountPerCarton,
          lineTotal,
        });

        movementPayloads.push({
          product: product._id,
          type: 'in',
          quantity,
          previousStock,
          newStock,
          reason: 'purchase',
          note: supplierBillNumber ? `Purchase (${supplierBillNumber})` : 'Supplier purchase',
          supplier: supplier._id,
          partyName: supplier.name,
          buyingRate: rate,
          buyingRateMode: rateMode,
          createdBy: req.user._id,
        });
      }

      if (discount > subtotal) {
        throw badRequest('Discount cannot be greater than subtotal');
      }

      const total = roundMoney(subtotal - discount + tax);
      if (paidAmount > total) {
        throw badRequest('Paid amount cannot be greater than purchase total');
      }

      const dueAmount = roundMoney(total - paidAmount);
      const status = dueAmount === 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
      const purchaseNumber = await nextPurchaseNumber(session);

      const [purchase] = await Purchase.create(
        [
          {
            purchaseNumber,
            supplierBillNumber,
            supplier: supplier._id,
            supplierNameSnapshot: supplier.name,
            supplierPhoneSnapshot: supplier.phone || '',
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
        movementPayloads.map((movement) => ({ ...movement, purchase: purchase._id })),
        { session, ordered: true }
      );

      supplier.currentDue = roundMoney(supplier.currentDue + dueAmount);
      await supplier.save({ session });
      savedPurchase = purchase;
    });

    res.status(201).json({ purchase: serializePurchase(savedPurchase) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function cancelPurchase(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let cancelledPurchase;

    await session.withTransaction(async () => {
      const purchase = await Purchase.findById(requireObjectId(req.params.id, 'Purchase id')).session(session);

      if (!purchase) {
        const error = new Error('Purchase not found');
        error.statusCode = 404;
        throw error;
      }

      if (purchase.status === 'cancelled') {
        throw badRequest('Purchase is already cancelled');
      }

      if (purchase.paidAmount > 0) {
        throw badRequest('Purchases with recorded payments cannot be cancelled. Reverse or adjust the payment first.');
      }

      const reason = normalizeText(req.body.reason, 500, 'Cancel reason', { required: true });

      for (const item of purchase.items) {
        const product = await Product.findById(item.product).session(session);
        if (!product) {
          continue;
        }

        if (product.currentStock < item.quantity) {
          throw badRequest(
            `${formatProductDisplayName(product)} has only ${product.currentStock} cartons in stock and cannot reverse ${item.quantity} cartons`
          );
        }

        const previousStock = product.currentStock;
        const newStock = roundMoney(previousStock - Number(item.quantity || 0));
        applyLocationDelta(product, 'Main Godown', -Number(item.quantity || 0));
        product.currentStock = newStock;
        await product.save({ session });

        await StockMovement.create(
          [
            {
              product: product._id,
              type: 'out',
              quantity: item.quantity,
              previousStock,
              newStock,
              reason: 'adjustment',
              note: `Cancelled ${purchase.purchaseNumber}: ${reason}`,
              purchase: purchase._id,
              supplier: purchase.supplier,
              partyName: purchase.supplierNameSnapshot,
              buyingRate: item.rateSnapshot,
              buyingRateMode: item.rateModeSnapshot,
              createdBy: req.user._id,
            },
          ],
          { session }
        );
      }

      const supplier = await Supplier.findById(purchase.supplier).session(session);
      if (supplier) {
        supplier.currentDue = roundMoney(Math.max(0, supplier.currentDue - purchase.dueAmount));
        await supplier.save({ session });
      }

      purchase.dueAmount = 0;
      purchase.status = 'cancelled';
      purchase.cancelledAt = new Date();
      purchase.cancelReason = reason;
      await purchase.save({ session });
      cancelledPurchase = purchase;
    });

    await recordAudit({
      req,
      action: 'purchase_cancelled',
      entityType: 'purchase',
      entityId: cancelledPurchase._id,
      summary: `Cancelled purchase ${cancelledPurchase.purchaseNumber} (${cancelledPurchase.cancelReason})`,
    });

    res.json({ purchase: serializePurchase(cancelledPurchase) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

module.exports = {
  cancelPurchase,
  createPurchase,
  getPurchase,
  listPurchases,
};
