const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const { Expense } = require('../models/Expense');
const Payment = require('../models/Payment');
const Purchase = require('../models/Purchase');
const { Product } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { Supplier } = require('../models/Supplier');
const { categoryLabels, summarizeExpenses } = require('./expenseController');
const { buildDailyRegister } = require('../services/dailyRegisterService');
const { computeProductCostMap, computeProductInsights } = require('../services/inventoryValuationService');
const { formatProductDisplayName, toTitleCase } = require('../utils/productDisplay');
const { roundMoney } = require('../utils/controllerHelpers');
const { badRequest } = require('../utils/validation');

function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function endOfDay(date) {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy;
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

function shortDateLabel(date) {
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function parseDateRange(query) {
  const now = new Date();
  const from = query.from ? startOfDay(query.from) : startOfDay(now);
  const to = query.to ? endOfDay(query.to) : endOfDay(now);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
    const error = new Error('Date range is invalid');
    error.statusCode = 400;
    throw error;
  }

  if (to.getTime() - from.getTime() > 366 * 86400000) {
    throw badRequest('Date range cannot be longer than 366 days');
  }

  return { from, to };
}

function serializeBill(bill) {
  return {
    id: bill._id.toString(),
    billNumber: bill.billNumber,
    customerNameSnapshot: bill.customerNameSnapshot,
    customerPhoneSnapshot: bill.customerPhoneSnapshot,
    total: bill.total,
    paidAmount: bill.paidAmount,
    dueAmount: bill.dueAmount,
    status: bill.status,
    createdAt: bill.createdAt,
  };
}

function serializePayment(payment) {
  return {
    id: payment._id.toString(),
    customerNameSnapshot: payment.customerNameSnapshot,
    customerPhoneSnapshot: payment.customerPhoneSnapshot,
    amount: payment.amount,
    discountAmount: payment.discountAmount || 0,
    method: payment.method,
    status: payment.status || 'active',
    allocations: payment.allocations,
    unallocatedAmount: payment.unallocatedAmount || 0,
    createdAt: payment.createdAt,
  };
}

async function getDashboard(req, res, next) {
  try {
    const isOwner = (req.user?.role || 'owner') === 'owner';
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    const trendStart = startOfDay(addDays(todayStart, -6));
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);

    const [
      todaySales,
      totalOutstanding,
      lowStockCount,
      lowStockProducts,
      recentBills,
      recentPayments,
      salesTrendRows,
      paymentTrendRows,
      todayPayments,
      paymentMethodRows,
      topDueCustomers,
      totalSupplierPayable,
      todayPurchases,
      purchaseTrendRows,
      recentPurchases,
      activeCustomersCount,
      activeProducts,
      monthExpenseRows,
      monthSalesRows,
    ] = await Promise.all([
      Bill.aggregate([
        { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: todayStart, $lte: todayEnd } } },
        { $group: { _id: null, total: { $sum: '$total' }, due: { $sum: '$dueAmount' } } },
      ]),
      Customer.aggregate([{ $group: { _id: null, total: { $sum: '$currentDue' } } }]),
      Product.countDocuments({ isActive: true, $expr: { $lte: ['$currentStock', '$lowStockThreshold'] } }),
      Product.find({ isActive: true, $expr: { $lte: ['$currentStock', '$lowStockThreshold'] } })
        .sort({ currentStock: 1, category: 1, variety: 1 })
        .limit(8),
      Bill.find({}).sort({ createdAt: -1 }).limit(6),
      Payment.find({ status: { $ne: 'reversed' } }).sort({ createdAt: -1 }).limit(6),
      Bill.aggregate([
        { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: trendStart, $lte: todayEnd } } },
        {
          $group: {
            _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d' } },
            total: { $sum: '$total' },
            due: { $sum: '$dueAmount' },
            bills: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Payment.aggregate([
        { $match: { status: { $ne: 'reversed' }, createdAt: { $gte: trendStart, $lte: todayEnd } } },
        {
          $group: {
            _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d' } },
            paid: { $sum: '$amount' },
            payments: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Payment.aggregate([
        { $match: { status: { $ne: 'reversed' }, createdAt: { $gte: todayStart, $lte: todayEnd } } },
        { $group: { _id: null, paid: { $sum: '$amount' }, payments: { $sum: 1 } } },
      ]),
      Payment.aggregate([
        { $match: { status: { $ne: 'reversed' }, createdAt: { $gte: todayStart, $lte: todayEnd } } },
        {
          $group: {
            _id: '$method',
            amount: { $sum: '$amount' },
            payments: { $sum: 1 },
          },
        },
        { $sort: { amount: -1 } },
      ]),
      Customer.find({ currentDue: { $gt: 0 } }).sort({ currentDue: -1 }).limit(6),
      isOwner ? Supplier.aggregate([{ $group: { _id: null, total: { $sum: '$currentDue' } } }]) : Promise.resolve([]),
      isOwner
        ? Purchase.aggregate([
            { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: todayStart, $lte: todayEnd } } },
            { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
          ])
        : Promise.resolve([]),
      isOwner
        ? Purchase.aggregate([
            { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: trendStart, $lte: todayEnd } } },
            {
              $group: {
                _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d' } },
                purchases: { $sum: '$total' },
              },
            },
            { $sort: { _id: 1 } },
          ])
        : Promise.resolve([]),
      isOwner ? Purchase.find({}).sort({ createdAt: -1 }).limit(6) : Promise.resolve([]),
      Customer.countDocuments({ isActive: true }),
      Product.find({ isActive: true }),
      isOwner
        ? Expense.find({ expenseDate: { $gte: monthStart, $lte: todayEnd } }).select('category amount method')
        : Promise.resolve([]),
      isOwner
        ? Bill.aggregate([
            { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: monthStart, $lte: todayEnd } } },
            { $unwind: '$items' },
            {
              $group: {
                _id: '$items.product',
                quantity: { $sum: '$items.quantity' },
                salesAmount: { $sum: '$items.lineTotal' },
              },
            },
          ])
        : Promise.resolve([]),
    ]);

    const totalStockCartons = roundMoney(
      activeProducts.reduce((sum, product) => sum + Number(product.currentStock || 0), 0)
    );

    let warehouseStockValue = 0;
    let slowMovingCount = 0;
    let monthExpenses = 0;
    let monthWarehouseRent = 0;
    let monthGrossProfit = 0;
    let monthNetProfit = 0;

    if (isOwner) {
      const [insightsMap, costMap] = await Promise.all([
        computeProductInsights(activeProducts),
        computeProductCostMap(activeProducts, { upToDate: todayEnd }),
      ]);

      for (const product of activeProducts) {
        const insight = insightsMap.get(product._id.toString());
        if (insight?.stockValue != null) {
          warehouseStockValue = roundMoney(warehouseStockValue + insight.stockValue);
        }
        if (insight?.isSlowMoving) {
          slowMovingCount += 1;
        }
      }

      const expenseSummary = summarizeExpenses(monthExpenseRows);
      monthExpenses = expenseSummary.totalAmount;
      monthWarehouseRent = expenseSummary.warehouseRentTotal;

      for (const row of monthSalesRows) {
        const costInfo = costMap.get(row._id?.toString?.());
        if (costInfo?.avgCostPerCarton != null) {
          const estCost = roundMoney(Number(row.quantity || 0) * costInfo.avgCostPerCarton);
          monthGrossProfit = roundMoney(monthGrossProfit + roundMoney(row.salesAmount - estCost));
        }
      }

      monthNetProfit = roundMoney(monthGrossProfit - monthExpenses);
    }
    const trendByDate = new Map(salesTrendRows.map((row) => [row._id, row]));
    const paymentsByDate = new Map(paymentTrendRows.map((row) => [row._id, row]));
    const purchasesByDate = new Map(purchaseTrendRows.map((row) => [row._id, row]));
    const salesTrend = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(trendStart, index);
      const key = dateKey(date);
      const row = trendByDate.get(key);
      const paymentRow = paymentsByDate.get(key);
      const purchaseRow = purchasesByDate.get(key);

      return {
        date: key,
        label: shortDateLabel(date),
        total: roundMoney(row?.total || 0),
        paid: roundMoney(paymentRow?.paid || 0),
        due: roundMoney(row?.due || 0),
        purchases: roundMoney(purchaseRow?.purchases || 0),
        bills: row?.bills || 0,
        payments: paymentRow?.payments || 0,
      };
    });
    const todayTotals = {
      paid: roundMoney(todayPayments[0]?.paid || 0),
      due: roundMoney(todaySales[0]?.due || 0),
      payments: todayPayments[0]?.payments || 0,
    };

    res.json({
      metrics: {
        todaySales: roundMoney(todaySales[0]?.total || 0),
        todayPaid: todayTotals.paid,
        todayDue: todayTotals.due,
        todayPaymentCount: todayTotals.payments,
        todayPurchases: roundMoney(todayPurchases[0]?.total || 0),
        todayPurchaseCount: todayPurchases[0]?.count || 0,
        totalOutstanding: roundMoney(totalOutstanding[0]?.total || 0),
        totalSupplierPayable: isOwner ? roundMoney(totalSupplierPayable[0]?.total || 0) : 0,
        lowStockCount,
        activeCustomersCount,
        activeProductsCount: activeProducts.length,
        totalStockCartons,
        warehouseStockValue,
        slowMovingCount,
        monthExpenses,
        monthWarehouseRent,
        monthGrossProfit,
        monthNetProfit,
        recentBillCount: recentBills.length,
      },
      charts: {
        salesTrend,
        collectionBreakdown: [
          { name: 'Collected today', value: todayTotals.paid },
          { name: 'New due today', value: todayTotals.due },
        ],
        paymentMethods: paymentMethodRows.map((row) => ({
          method: toTitleCase(row._id),
          amount: roundMoney(row.amount),
          payments: row.payments,
        })),
        topDueCustomers: topDueCustomers.map((customer) => ({
          id: customer._id.toString(),
          name: customer.name,
          due: roundMoney(customer.currentDue),
        })),
        stockRisk: lowStockProducts.map((product) => ({
          id: product._id.toString(),
          name: formatProductDisplayName(product),
          currentStock: product.currentStock,
          threshold: product.lowStockThreshold,
        })),
      },
      recentBills: recentBills.map(serializeBill),
      recentPayments: recentPayments.map(serializePayment),
      recentPurchases: recentPurchases.map((purchase) => ({
        id: purchase._id.toString(),
        purchaseNumber: purchase.purchaseNumber,
        supplierNameSnapshot: purchase.supplierNameSnapshot,
        total: purchase.total,
        dueAmount: purchase.dueAmount,
        status: purchase.status,
        createdAt: purchase.createdAt,
      })),
      lowStockProducts: lowStockProducts.map((product) => ({
        id: product._id.toString(),
        displayName: formatProductDisplayName(product),
        currentStock: product.currentStock,
        lowStockThreshold: product.lowStockThreshold,
        rate: product.rate,
      })),
    });
  } catch (error) {
    next(error);
  }
}

async function getSalesReport(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const bills = await Bill.find({ createdAt: { $gte: from, $lte: to } }).sort({ createdAt: -1 });
    const totals = bills.reduce(
      (summary, bill) => ({
        bills: summary.bills + 1,
        total: roundMoney(summary.total + bill.total),
        paid: roundMoney(summary.paid + bill.paidAmount),
        due: roundMoney(summary.due + bill.dueAmount),
      }),
      { bills: 0, total: 0, paid: 0, due: 0 }
    );

    res.json({ from, to, totals, rows: bills.map(serializeBill) });
  } catch (error) {
    next(error);
  }
}

async function getCustomerDuesReport(_req, res, next) {
  try {
    const customers = await Customer.find({ currentDue: { $gt: 0 } }).sort({ currentDue: -1, name: 1 });
    const rows = customers.map((customer) => ({
      id: customer._id.toString(),
      name: customer.name,
      phone: customer.phone,
      openingDue: customer.openingDue,
      currentDue: customer.currentDue,
      isActive: customer.isActive,
    }));
    const totalDue = rows.reduce((sum, customer) => roundMoney(sum + customer.currentDue), 0);

    res.json({ totals: { customers: rows.length, totalDue }, rows });
  } catch (error) {
    next(error);
  }
}

async function getStockMovementsReport(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const movements = await StockMovement.find({ createdAt: { $gte: from, $lte: to } })
      .sort({ createdAt: -1 })
      .limit(300)
      .populate('product');

    const rows = movements.map((movement) => ({
      id: movement._id.toString(),
      productName: formatProductDisplayName(movement.product),
      type: movement.type,
      quantity: movement.quantity,
      previousStock: movement.previousStock,
      newStock: movement.newStock,
      reason: movement.reason,
      partyName: movement.partyName || '',
      buyingRate: movement.buyingRate ?? null,
      buyingRateMode: movement.buyingRateMode || '',
      note: movement.note,
      createdAt: movement.createdAt,
    }));

    res.json({ from, to, totals: { movements: rows.length }, rows });
  } catch (error) {
    next(error);
  }
}

async function getLowStockReport(_req, res, next) {
  try {
    const products = await Product.find({ isActive: true, $expr: { $lte: ['$currentStock', '$lowStockThreshold'] } })
      .sort({ currentStock: 1, category: 1, variety: 1 });

    const rows = products.map((product) => ({
      id: product._id.toString(),
      displayName: formatProductDisplayName(product),
      category: product.category,
      variety: product.variety,
      packagingSize: product.packagingSize,
      currentStock: product.currentStock,
      lowStockThreshold: product.lowStockThreshold,
      rate: product.rate,
    }));

    res.json({ totals: { products: rows.length }, rows });
  } catch (error) {
    next(error);
  }
}

async function getProductSalesReport(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const rows = await Bill.aggregate([
      { $match: { createdAt: { $gte: from, $lte: to } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: {
            product: '$items.product',
            name: '$items.productNameSnapshot',
            unit: '$items.unitSnapshot',
          },
          quantity: { $sum: '$items.quantity' },
          amount: { $sum: '$items.lineTotal' },
          bills: { $addToSet: '$_id' },
        },
      },
      {
        $project: {
          _id: 0,
          product: '$_id.product',
          productName: '$_id.name',
          unit: '$_id.unit',
          quantity: 1,
          amount: 1,
          billCount: { $size: '$bills' },
        },
      },
      { $sort: { amount: -1, quantity: -1 } },
    ]);

    const totals = rows.reduce(
      (summary, row) => ({
        products: summary.products + 1,
        quantity: roundMoney(summary.quantity + row.quantity),
        amount: roundMoney(summary.amount + row.amount),
      }),
      { products: 0, quantity: 0, amount: 0 }
    );

    res.json({ from, to, totals, rows });
  } catch (error) {
    next(error);
  }
}

function serializePurchase(purchase) {
  return {
    id: purchase._id.toString(),
    purchaseNumber: purchase.purchaseNumber,
    supplierBillNumber: purchase.supplierBillNumber || '',
    supplierNameSnapshot: purchase.supplierNameSnapshot,
    supplierPhoneSnapshot: purchase.supplierPhoneSnapshot || '',
    total: purchase.total,
    paidAmount: purchase.paidAmount,
    dueAmount: purchase.dueAmount,
    status: purchase.status,
    createdAt: purchase.createdAt,
  };
}

async function getPurchasesReport(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const purchases = await Purchase.find({ createdAt: { $gte: from, $lte: to } }).sort({ createdAt: -1 });
    const totals = purchases.reduce(
      (summary, purchase) => {
        const isCancelled = purchase.status === 'cancelled';
        return {
          purchases: summary.purchases + 1,
          activePurchases: summary.activePurchases + (isCancelled ? 0 : 1),
          total: roundMoney(summary.total + (isCancelled ? 0 : purchase.total)),
          paid: roundMoney(summary.paid + (isCancelled ? 0 : purchase.paidAmount)),
          due: roundMoney(summary.due + (isCancelled ? 0 : purchase.dueAmount)),
        };
      },
      { purchases: 0, activePurchases: 0, total: 0, paid: 0, due: 0 }
    );

    res.json({ from, to, totals, rows: purchases.map(serializePurchase) });
  } catch (error) {
    next(error);
  }
}

async function getSupplierDuesReport(_req, res, next) {
  try {
    const suppliers = await Supplier.find({ currentDue: { $gt: 0 } }).sort({ currentDue: -1, name: 1 });
    const rows = suppliers.map((supplier) => ({
      id: supplier._id.toString(),
      name: supplier.name,
      phone: supplier.phone || '',
      openingDue: supplier.openingDue,
      currentDue: supplier.currentDue,
      isActive: supplier.isActive,
    }));
    const totalDue = rows.reduce((sum, supplier) => roundMoney(sum + supplier.currentDue), 0);

    res.json({ totals: { suppliers: rows.length, totalDue }, rows });
  } catch (error) {
    next(error);
  }
}

async function getProfitReport(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const [salesRows, expensesInRange] = await Promise.all([
      Bill.aggregate([
        { $match: { status: { $ne: 'cancelled' }, createdAt: { $gte: from, $lte: to } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.product',
            productName: { $last: '$items.productNameSnapshot' },
            quantity: { $sum: '$items.quantity' },
            salesAmount: { $sum: '$items.lineTotal' },
            bills: { $addToSet: '$_id' },
          },
        },
        { $sort: { salesAmount: -1, quantity: -1 } },
      ]),
      Expense.find({ expenseDate: { $gte: from, $lte: to } }).sort({ expenseDate: -1 }),
    ]);

    const productIds = salesRows.map((row) => row._id).filter(Boolean);
    const products = productIds.length
      ? await Product.find({ _id: { $in: productIds } }).select('packagingSize packetCountPerCarton')
      : [];
    const costMap = await computeProductCostMap(products, { upToDate: to });

    const rows = salesRows.map((row) => {
      const productId = row._id.toString();
      const quantity = roundMoney(row.quantity);
      const salesAmount = roundMoney(row.salesAmount);
      const costInfo = costMap.get(productId) || { avgCostPerCarton: null, costSource: 'none' };
      const { avgCostPerCarton, costSource } = costInfo;

      const estimatedCost = avgCostPerCarton != null ? roundMoney(quantity * avgCostPerCarton) : null;
      const grossProfit = estimatedCost != null ? roundMoney(salesAmount - estimatedCost) : null;
      const marginPercent =
        grossProfit != null && salesAmount > 0 ? roundMoney((grossProfit / salesAmount) * 100) : null;

      return {
        product: productId,
        productName: row.productName,
        quantity,
        salesAmount,
        avgCostPerCarton,
        estimatedCost,
        grossProfit,
        marginPercent,
        costSource,
        billCount: row.bills.length,
      };
    });

    const totals = rows.reduce(
      (summary, row) => {
        const hasCost = row.estimatedCost != null;
        return {
          products: summary.products + 1,
          quantity: roundMoney(summary.quantity + row.quantity),
          salesAmount: roundMoney(summary.salesAmount + row.salesAmount),
          costedSalesAmount: roundMoney(summary.costedSalesAmount + (hasCost ? row.salesAmount : 0)),
          estimatedCost: roundMoney(summary.estimatedCost + (hasCost ? row.estimatedCost : 0)),
          productsWithoutCost: summary.productsWithoutCost + (hasCost ? 0 : 1),
        };
      },
      {
        products: 0,
        quantity: 0,
        salesAmount: 0,
        costedSalesAmount: 0,
        estimatedCost: 0,
        productsWithoutCost: 0,
      }
    );

    const grossProfit = roundMoney(totals.costedSalesAmount - totals.estimatedCost);
    const marginPercent =
      totals.costedSalesAmount > 0 ? roundMoney((grossProfit / totals.costedSalesAmount) * 100) : 0;
    const expenseSummary = summarizeExpenses(expensesInRange);
    const warehouseRent = expenseSummary.warehouseRentTotal;
    const otherExpenses = expenseSummary.otherExpensesTotal;
    const totalExpenses = expenseSummary.totalAmount;
    const netProfit = roundMoney(grossProfit - totalExpenses);
    const netMarginPercent =
      totals.costedSalesAmount > 0 ? roundMoney((netProfit / totals.costedSalesAmount) * 100) : 0;

    res.json({
      from,
      to,
      totals: {
        ...totals,
        grossProfit,
        marginPercent,
        warehouseRent,
        otherExpenses,
        totalExpenses,
        netProfit,
        netMarginPercent,
      },
      expenseBreakdown: expenseSummary.byCategory,
      rows,
    });
  } catch (error) {
    next(error);
  }
}

async function getExpensesReport(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const expenses = await Expense.find({ expenseDate: { $gte: from, $lte: to } }).sort({
      expenseDate: -1,
      createdAt: -1,
    });
    const summary = summarizeExpenses(expenses);
    const rows = expenses.map((expense) => ({
      id: expense._id.toString(),
      title: expense.title,
      category: expense.category,
      categoryLabel: categoryLabels[expense.category] || 'Other',
      amount: expense.amount,
      method: expense.method,
      expenseDate: expense.expenseDate,
      rentMonth: expense.rentMonth || '',
      note: expense.note || '',
    }));

    res.json({ from, to, totals: summary, rows });
  } catch (error) {
    next(error);
  }
}

async function getDailyRegister(req, res, next) {
  try {
    const { from, to } = parseDateRange(req.query);
    const isOwner = (req.user?.role || 'owner') === 'owner';
    const data = await buildDailyRegister({ from, to, isOwner });
    res.json(data);
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCustomerDuesReport,
  getDailyRegister,
  getDashboard,
  getExpensesReport,
  getLowStockReport,
  getProductSalesReport,
  getProfitReport,
  getPurchasesReport,
  getSalesReport,
  getStockMovementsReport,
  getSupplierDuesReport,
};
