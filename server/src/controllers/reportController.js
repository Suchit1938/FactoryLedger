const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const Payment = require('../models/Payment');
const { Product } = require('../models/Product');
const { StockMovement } = require('../models/StockMovement');
const { Supplier } = require('../models/Supplier');
const { formatProductDisplayName, toTitleCase } = require('../utils/productDisplay');
const { badRequest } = require('../utils/validation');

function roundMoney(value) {
  return Math.round((Number(value || 0) + Number.EPSILON) * 100) / 100;
}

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

function productDisplayName(product) {
  return formatProductDisplayName(product);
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
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    const trendStart = startOfDay(addDays(todayStart, -6));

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
    ] = await Promise.all([
      Bill.aggregate([
        { $match: { createdAt: { $gte: todayStart, $lte: todayEnd } } },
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
        { $match: { createdAt: { $gte: trendStart, $lte: todayEnd } } },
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
      Supplier.aggregate([{ $group: { _id: null, total: { $sum: '$currentDue' } } }]),
    ]);
    const trendByDate = new Map(salesTrendRows.map((row) => [row._id, row]));
    const paymentsByDate = new Map(paymentTrendRows.map((row) => [row._id, row]));
    const salesTrend = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(trendStart, index);
      const key = dateKey(date);
      const row = trendByDate.get(key);
      const paymentRow = paymentsByDate.get(key);

      return {
        date: key,
        label: shortDateLabel(date),
        total: roundMoney(row?.total || 0),
        paid: roundMoney(paymentRow?.paid || 0),
        due: roundMoney(row?.due || 0),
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
        totalOutstanding: roundMoney(totalOutstanding[0]?.total || 0),
        totalSupplierPayable: roundMoney(totalSupplierPayable[0]?.total || 0),
        lowStockCount,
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
          name: productDisplayName(product),
          currentStock: product.currentStock,
          threshold: product.lowStockThreshold,
        })),
      },
      recentBills: recentBills.map(serializeBill),
      recentPayments: recentPayments.map(serializePayment),
      lowStockProducts: lowStockProducts.map((product) => ({
        id: product._id.toString(),
        displayName: productDisplayName(product),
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
      productName: productDisplayName(movement.product),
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
      displayName: productDisplayName(product),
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

module.exports = {
  getCustomerDuesReport,
  getDashboard,
  getLowStockReport,
  getProductSalesReport,
  getSalesReport,
  getStockMovementsReport,
};
