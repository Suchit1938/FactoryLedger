const Bill = require('../models/Bill');
const Purchase = require('../models/Purchase');
const { StockMovement } = require('../models/StockMovement');
const { roundMoney } = require('../utils/controllerHelpers');

function resolveMovementCartonCost(movement, product) {
  if (!movement || movement.buyingRate == null) {
    return null;
  }

  const rate = Number(movement.buyingRate);
  if (!Number.isFinite(rate) || rate < 0) {
    return null;
  }

  const mode = String(movement.buyingRateMode || 'carton').toLowerCase();
  const packetCount = Number(product?.packetCountPerCarton || 1);
  const packagingSize = Number(product?.packagingSize || 0);

  if (mode === 'piece') {
    if (packagingSize <= 0) {
      return null;
    }
    return roundMoney(rate * packagingSize * packetCount);
  }

  if (mode === 'packet') {
    return roundMoney(rate * packetCount);
  }

  return roundMoney(rate);
}

async function computeProductCostMap(products, { upToDate = null } = {}) {
  if (!products?.length) {
    return new Map();
  }

  const productIds = products.map((product) => product._id);
  const productById = new Map(products.map((product) => [product._id.toString(), product]));
  const dateFilter = upToDate ? { createdAt: { $lte: upToDate } } : {};

  const [purchaseCosts, stockInMovements] = await Promise.all([
    Purchase.aggregate([
      { $match: { status: { $ne: 'cancelled' }, ...dateFilter } },
      { $unwind: '$items' },
      { $match: { 'items.product': { $in: productIds } } },
      {
        $group: {
          _id: '$items.product',
          totalQty: { $sum: '$items.quantity' },
          totalCost: { $sum: '$items.lineTotal' },
        },
      },
    ]),
    StockMovement.find({
      product: { $in: productIds },
      type: 'in',
      buyingRate: { $ne: null },
      ...dateFilter,
    })
      .sort({ createdAt: -1 })
      .select('product buyingRate buyingRateMode'),
  ]);

  const purchaseCostByProduct = new Map(
    purchaseCosts.map((entry) => [
      entry._id.toString(),
      entry.totalQty > 0 ? roundMoney(entry.totalCost / entry.totalQty) : null,
    ])
  );
  const latestMovementByProduct = new Map();
  for (const movement of stockInMovements) {
    const key = movement.product.toString();
    if (!latestMovementByProduct.has(key)) {
      latestMovementByProduct.set(key, movement);
    }
  }

  const result = new Map();
  for (const product of products) {
    const productId = product._id.toString();
    let avgCostPerCarton = purchaseCostByProduct.get(productId) ?? null;
    let costSource = avgCostPerCarton != null ? 'purchases' : 'none';

    if (avgCostPerCarton == null) {
      const movementCost = resolveMovementCartonCost(
        latestMovementByProduct.get(productId),
        productById.get(productId)
      );
      if (movementCost != null) {
        avgCostPerCarton = movementCost;
        costSource = 'stock-in';
      }
    }

    result.set(productId, { avgCostPerCarton, costSource });
  }

  return result;
}

async function computeProductInsights(products) {
  if (!products?.length) {
    return new Map();
  }

  const productIds = products.map((product) => product._id);
  const [costMap, salesStats] = await Promise.all([
    computeProductCostMap(products),
    Bill.aggregate([
      { $match: { status: { $ne: 'cancelled' } } },
      { $unwind: '$items' },
      { $match: { 'items.product': { $in: productIds } } },
      {
        $group: {
          _id: '$items.product',
          lastSoldAt: { $max: '$createdAt' },
          totalSoldQty: { $sum: '$items.quantity' },
        },
      },
    ]),
  ]);

  const salesByProduct = new Map(salesStats.map((entry) => [entry._id.toString(), entry]));
  const now = Date.now();
  const insights = new Map();

  for (const product of products) {
    const productId = product._id.toString();
    const costInfo = costMap.get(productId) || { avgCostPerCarton: null, costSource: 'none' };
    const salesInfo = salesByProduct.get(productId);
    const lastSoldAt = salesInfo?.lastSoldAt || null;
    const daysSinceLastSale = lastSoldAt
      ? Math.max(0, Math.floor((now - new Date(lastSoldAt).getTime()) / 86400000))
      : null;
    const daysSinceCreated = product.createdAt
      ? Math.max(0, Math.floor((now - new Date(product.createdAt).getTime()) / 86400000))
      : 0;
    const idleDays = daysSinceLastSale != null ? daysSinceLastSale : daysSinceCreated;
    const stockValue =
      costInfo.avgCostPerCarton != null
        ? roundMoney(Number(product.currentStock || 0) * costInfo.avgCostPerCarton)
        : null;

    insights.set(productId, {
      avgCostPerCarton: costInfo.avgCostPerCarton,
      costSource: costInfo.costSource,
      stockValue,
      lastSoldAt,
      daysSinceLastSale,
      idleDays,
      totalSoldQty: roundMoney(salesInfo?.totalSoldQty || 0),
      isSlowMoving: Boolean(product.isActive && Number(product.currentStock || 0) > 0 && idleDays >= 30),
    });
  }

  return insights;
}

module.exports = {
  computeProductCostMap,
  computeProductInsights,
};
