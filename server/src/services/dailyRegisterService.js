const Bill = require('../models/Bill');
const { Expense } = require('../models/Expense');
const Payment = require('../models/Payment');
const Purchase = require('../models/Purchase');
const Settings = require('../models/Settings');
const SupplierPayment = require('../models/SupplierPayment');
const { categoryLabels } = require('../controllers/expenseController');
const { roundMoney } = require('../utils/controllerHelpers');

const PAYMENT_METHODS = ['cash', 'upi', 'bank', 'cheque', 'other'];

const METHOD_LABELS = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  cheque: 'Cheque',
  other: 'Other',
};

function normalizeMethod(method) {
  const key = String(method || 'cash').trim().toLowerCase();
  return PAYMENT_METHODS.includes(key) ? key : 'other';
}

function formatAllocationsSummary(payment, docNumberField) {
  const parts = [];
  if (Number(payment.unallocatedAmount || 0) > 0) {
    parts.push('Opening due');
  }
  for (const allocation of payment.allocations || []) {
    if (allocation[docNumberField]) {
      parts.push(allocation[docNumberField]);
    }
  }
  return parts.join(', ') || 'On account';
}

/**
 * Sums active payment allocations grouped by referenced document ID so
 * cash paid at bill/purchase creation is never double-counted with later receipts.
 */
async function computeAllocatedByDocMap(PaymentModel, allocationField, docIds) {
  if (!docIds.length) {
    return new Map();
  }

  const rows = await PaymentModel.aggregate([
    {
      $match: {
        status: { $ne: 'reversed' },
        [`allocations.${allocationField}`]: { $in: docIds },
      },
    },
    { $unwind: '$allocations' },
    { $match: { [`allocations.${allocationField}`]: { $in: docIds } } },
    {
      $group: {
        _id: `$allocations.${allocationField}`,
        allocated: { $sum: '$allocations.amount' },
      },
    },
  ]);

  return new Map(rows.map((row) => [row._id.toString(), roundMoney(row.allocated)]));
}

/**
 * Computes net cash received or paid directly at bill/purchase creation before `cutoffDate`.
 */
async function computeHistoricalDocCashBefore(DocModel, PaymentModel, allocationField, cutoffDate) {
  const [docAgg] = await DocModel.aggregate([
    {
      $match: {
        status: { $ne: 'cancelled' },
        createdAt: { $lt: cutoffDate },
        paidAmount: { $gt: 0 },
      },
    },
    {
      $group: {
        _id: null,
        totalPaid: { $sum: '$paidAmount' },
        docIds: { $push: '$_id' },
      },
    },
  ]);

  if (!docAgg || !docAgg.docIds?.length) {
    return 0;
  }

  const allocatedMap = await computeAllocatedByDocMap(PaymentModel, allocationField, docAgg.docIds);
  let totalAllocated = 0;
  for (const amount of allocatedMap.values()) {
    totalAllocated = roundMoney(totalAllocated + amount);
  }

  return Math.max(0, roundMoney(Number(docAgg.totalPaid || 0) - totalAllocated));
}

function splitMethodRows(rows) {
  let cash = 0;
  let bank = 0;

  for (const row of rows) {
    const amount = roundMoney(row.total || 0);
    if (normalizeMethod(row._id) === 'cash') {
      cash = roundMoney(cash + amount);
    } else {
      bank = roundMoney(bank + amount);
    }
  }

  return { cash, bank };
}

async function computeHistoricalPaymentsByMethodBefore(PaymentModel, cutoffDate) {
  const rows = await PaymentModel.aggregate([
    { $match: { status: { $ne: 'reversed' }, createdAt: { $lt: cutoffDate } } },
    { $group: { _id: '$method', total: { $sum: '$amount' } } },
  ]);

  return splitMethodRows(rows);
}

async function computeHistoricalExpensesByMethodBefore(cutoffDate) {
  const rows = await Expense.aggregate([
    { $match: { expenseDate: { $lt: cutoffDate } } },
    { $group: { _id: '$method', total: { $sum: '$amount' } } },
  ]);

  return splitMethodRows(rows);
}

function createMethodAccumulator() {
  return Object.fromEntries(
    PAYMENT_METHODS.map((method) => [
      method,
      { method, label: METHOD_LABELS[method], moneyIn: 0, moneyOut: 0, net: 0 },
    ])
  );
}

/**
 * Builds the combined Daily Register entries and Cashbook summary for [from, to].
 */
async function buildDailyRegister({ from, to, isOwner }) {
  const [bills, customerPayments, purchases, supplierPayments, expenses, settings] = await Promise.all([
    Bill.find({ status: { $ne: 'cancelled' }, createdAt: { $gte: from, $lte: to } })
      .sort({ createdAt: -1 })
      .lean(),
    Payment.find({ status: { $ne: 'reversed' }, createdAt: { $gte: from, $lte: to } })
      .sort({ createdAt: -1 })
      .lean(),
    isOwner
      ? Purchase.find({ status: { $ne: 'cancelled' }, createdAt: { $gte: from, $lte: to } })
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),
    isOwner
      ? SupplierPayment.find({ status: { $ne: 'reversed' }, createdAt: { $gte: from, $lte: to } })
          .sort({ createdAt: -1 })
          .lean()
      : Promise.resolve([]),
    isOwner
      ? Expense.find({ expenseDate: { $gte: from, $lte: to } })
          .sort({ expenseDate: -1, createdAt: -1 })
          .lean()
      : Promise.resolve([]),
    Settings.findOne().sort({ createdAt: 1 }).lean(),
  ]);

  const [billAllocatedMap, purchaseAllocatedMap] = await Promise.all([
    computeAllocatedByDocMap(
      Payment,
      'bill',
      bills.map((bill) => bill._id)
    ),
    isOwner
      ? computeAllocatedByDocMap(
          SupplierPayment,
          'purchase',
          purchases.map((purchase) => purchase._id)
        )
      : Promise.resolve(new Map()),
  ]);

  const methods = createMethodAccumulator();
  const entries = [];

  let salesTotal = 0;
  let salesDueAdded = 0;
  let purchasesTotal = 0;
  let purchasesDueAdded = 0;
  let expensesTotal = 0;

  for (const bill of bills) {
    const billId = bill._id.toString();
    const allocated = billAllocatedMap.get(billId) || 0;
    const paidAtCreation = Math.max(0, roundMoney(Number(bill.paidAmount || 0) - allocated));
    const itemCount = bill.items?.length || 0;
    const noteText = bill.note ? ` · ${bill.note}` : '';

    salesTotal = roundMoney(salesTotal + Number(bill.total || 0));
    salesDueAdded = roundMoney(salesDueAdded + Number(bill.dueAmount || 0));

    if (paidAtCreation > 0) {
      methods.cash.moneyIn = roundMoney(methods.cash.moneyIn + paidAtCreation);
    }

    entries.push({
      id: `bill-${billId}`,
      entityId: billId,
      entryType: 'bill',
      typeLabel: 'Sale Bill',
      date: bill.createdAt,
      reference: bill.billNumber,
      partyName: bill.customerNameSnapshot,
      summary: `${itemCount} item${itemCount === 1 ? '' : 's'}${noteText}`,
      docTotal: roundMoney(bill.total),
      dueAmount: roundMoney(bill.dueAmount),
      moneyIn: paidAtCreation,
      moneyOut: 0,
      method: paidAtCreation > 0 ? 'cash' : '',
      status: bill.status,
    });
  }

  for (const payment of customerPayments) {
    const paymentId = payment._id.toString();
    const amount = roundMoney(payment.amount);
    const method = normalizeMethod(payment.method);
    const allocSummary = formatAllocationsSummary(payment, 'billNumberSnapshot');
    const noteParts = [];
    if (Number(payment.discountAmount || 0) > 0) {
      noteParts.push(`Discount ₹${roundMoney(payment.discountAmount)}`);
    }
    if (payment.note) {
      noteParts.push(payment.note);
    }

    methods[method].moneyIn = roundMoney(methods[method].moneyIn + amount);

    entries.push({
      id: `payment-${paymentId}`,
      entityId: paymentId,
      entryType: 'payment',
      typeLabel: 'Payment In',
      date: payment.createdAt,
      reference: allocSummary,
      partyName: payment.customerNameSnapshot,
      summary: noteParts.join(' · ') || 'Customer collection',
      docTotal: amount,
      dueAmount: 0,
      moneyIn: amount,
      moneyOut: 0,
      method,
      status: payment.status || 'active',
    });
  }

  if (isOwner) {
    for (const purchase of purchases) {
      const purchaseId = purchase._id.toString();
      const allocated = purchaseAllocatedMap.get(purchaseId) || 0;
      const paidAtCreation = Math.max(0, roundMoney(Number(purchase.paidAmount || 0) - allocated));
      const itemCount = purchase.items?.length || 0;
      const refParts = [purchase.purchaseNumber];
      if (purchase.supplierBillNumber) {
        refParts.push(purchase.supplierBillNumber);
      }

      purchasesTotal = roundMoney(purchasesTotal + Number(purchase.total || 0));
      purchasesDueAdded = roundMoney(purchasesDueAdded + Number(purchase.dueAmount || 0));

      if (paidAtCreation > 0) {
        methods.cash.moneyOut = roundMoney(methods.cash.moneyOut + paidAtCreation);
      }

      entries.push({
        id: `purchase-${purchaseId}`,
        entityId: purchaseId,
        entryType: 'purchase',
        typeLabel: 'Purchase',
        date: purchase.createdAt,
        reference: refParts.join(' · '),
        partyName: purchase.supplierNameSnapshot,
        summary: `${itemCount} item${itemCount === 1 ? '' : 's'}${purchase.note ? ` · ${purchase.note}` : ''}`,
        docTotal: roundMoney(purchase.total),
        dueAmount: roundMoney(purchase.dueAmount),
        moneyIn: 0,
        moneyOut: paidAtCreation,
        method: paidAtCreation > 0 ? 'cash' : '',
        status: purchase.status,
      });
    }

    for (const sp of supplierPayments) {
      const spId = sp._id.toString();
      const amount = roundMoney(sp.amount);
      const method = normalizeMethod(sp.method);
      const allocSummary = formatAllocationsSummary(sp, 'purchaseNumberSnapshot');
      const noteParts = [];
      if (Number(sp.discountAmount || 0) > 0) {
        noteParts.push(`Discount ₹${roundMoney(sp.discountAmount)}`);
      }
      if (sp.note) {
        noteParts.push(sp.note);
      }

      methods[method].moneyOut = roundMoney(methods[method].moneyOut + amount);

      entries.push({
        id: `supplier-payment-${spId}`,
        entityId: spId,
        entryType: 'supplier_payment',
        typeLabel: 'Payment Out',
        date: sp.createdAt,
        reference: allocSummary,
        partyName: sp.supplierNameSnapshot,
        summary: noteParts.join(' · ') || 'Supplier payment',
        docTotal: amount,
        dueAmount: 0,
        moneyIn: 0,
        moneyOut: amount,
        method,
        status: sp.status || 'active',
      });
    }

    for (const expense of expenses) {
      const expenseId = expense._id.toString();
      const amount = roundMoney(expense.amount);
      const method = normalizeMethod(expense.method);

      expensesTotal = roundMoney(expensesTotal + amount);
      methods[method].moneyOut = roundMoney(methods[method].moneyOut + amount);

      entries.push({
        id: `expense-${expenseId}`,
        entityId: expenseId,
        entryType: 'expense',
        typeLabel: 'Expense',
        date: expense.expenseDate || expense.createdAt,
        reference: categoryLabels[expense.category] || 'Other',
        partyName: expense.title,
        summary: expense.note || 'Factory expense',
        docTotal: amount,
        dueAmount: 0,
        moneyIn: 0,
        moneyOut: amount,
        method,
        status: 'active',
      });
    }
  }

  entries.sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());

  const byMethod = PAYMENT_METHODS.map((method) => {
    const row = methods[method];
    return {
      ...row,
      net: roundMoney(row.moneyIn - row.moneyOut),
    };
  });

  const cashIn = methods.cash.moneyIn;
  const cashOut = methods.cash.moneyOut;
  const netCash = roundMoney(cashIn - cashOut);

  let bankIn = 0;
  let bankOut = 0;
  for (const method of PAYMENT_METHODS) {
    if (method === 'cash') {
      continue;
    }
    bankIn = roundMoney(bankIn + methods[method].moneyIn);
    bankOut = roundMoney(bankOut + methods[method].moneyOut);
  }
  const netBank = roundMoney(bankIn - bankOut);
  const moneyInTotal = roundMoney(cashIn + bankIn);
  const moneyOutTotal = roundMoney(cashOut + bankOut);
  const netCashflow = roundMoney(moneyInTotal - moneyOutTotal);

  let openingCash = null;
  let openingBank = null;
  let closingCash = null;
  let closingBank = null;
  let openingTotal = null;
  let closingTotal = null;

  if (isOwner) {
    const [
      priorBillCashIn,
      priorPayments,
      priorPurchaseCashOut,
      priorSupplierPayments,
      priorExpenses,
    ] = await Promise.all([
      computeHistoricalDocCashBefore(Bill, Payment, 'bill', from),
      computeHistoricalPaymentsByMethodBefore(Payment, from),
      computeHistoricalDocCashBefore(Purchase, SupplierPayment, 'purchase', from),
      computeHistoricalPaymentsByMethodBefore(SupplierPayment, from),
      computeHistoricalExpensesByMethodBefore(from),
    ]);

    const baseCash = roundMoney(settings?.openingCashBalance || 0);
    const baseBank = roundMoney(settings?.openingBankBalance || 0);

    openingCash = roundMoney(
      baseCash + priorBillCashIn + priorPayments.cash - priorPurchaseCashOut - priorSupplierPayments.cash - priorExpenses.cash
    );
    openingBank = roundMoney(
      baseBank + priorPayments.bank - priorSupplierPayments.bank - priorExpenses.bank
    );
    closingCash = roundMoney(openingCash + netCash);
    closingBank = roundMoney(openingBank + netBank);
    openingTotal = roundMoney(openingCash + openingBank);
    closingTotal = roundMoney(closingCash + closingBank);
  }

  return {
    from,
    to,
    isOwner,
    summary: {
      entryCount: entries.length,
      billsCount: bills.length,
      salesTotal,
      salesDueAdded,
      paymentsInCount: customerPayments.length,
      purchasesCount: isOwner ? purchases.length : 0,
      purchasesTotal: isOwner ? purchasesTotal : 0,
      purchasesDueAdded: isOwner ? purchasesDueAdded : 0,
      supplierPaymentsCount: isOwner ? supplierPayments.length : 0,
      expensesCount: isOwner ? expenses.length : 0,
      expensesTotal: isOwner ? expensesTotal : 0,
    },
    cashbook: {
      cashIn,
      cashOut,
      netCash,
      bankIn,
      bankOut,
      netBank,
      moneyInTotal,
      moneyOutTotal,
      netCashflow,
      openingCash,
      openingBank,
      closingCash,
      closingBank,
      openingTotal,
      closingTotal,
      baseOpeningCash: isOwner ? roundMoney(settings?.openingCashBalance || 0) : null,
      baseOpeningBank: isOwner ? roundMoney(settings?.openingBankBalance || 0) : null,
      byMethod,
    },
    entries,
  };
}

module.exports = {
  buildDailyRegister,
};
