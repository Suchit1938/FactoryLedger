const mongoose = require('mongoose');
const Bill = require('../models/Bill');
const Customer = require('../models/Customer');
const Payment = require('../models/Payment');
const {
  normalizeSearch,
  normalizeText,
  optionalObjectId,
  parseMoney,
  requireObjectId,
} = require('../utils/validation');

const PAYMENT_METHODS = ['cash', 'upi', 'bank', 'cheque', 'other'];

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function dateRangeQuery(from, to) {
  const range = {};

  if (from) {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    if (!Number.isNaN(fromDate.getTime())) {
      range.$gte = fromDate;
    }
  }

  if (to) {
    const toDate = new Date(`${to}T23:59:59.999Z`);
    if (!Number.isNaN(toDate.getTime())) {
      range.$lte = toDate;
    }
  }

  return Object.keys(range).length ? range : null;
}

function parsePositiveAmount(value, fieldName) {
  return parseMoney(value, fieldName, { positive: true });
}

function serializePayment(payment) {
  return {
    id: payment._id.toString(),
    customer: payment.customer?._id?.toString?.() || payment.customer?.toString?.(),
    customerNameSnapshot: payment.customerNameSnapshot,
    customerPhoneSnapshot: payment.customerPhoneSnapshot,
    bill: payment.bill?._id?.toString?.() || payment.bill?.toString?.() || null,
    amount: payment.amount,
    method: payment.method,
    note: payment.note,
    allocations: payment.allocations,
    unallocatedAmount: payment.unallocatedAmount,
    createdAt: payment.createdAt,
    updatedAt: payment.updatedAt,
  };
}

function updateBillPaymentState(bill, amount) {
  const appliedAmount = roundMoney(amount);
  bill.paidAmount = roundMoney(bill.paidAmount + appliedAmount);
  bill.dueAmount = roundMoney(bill.dueAmount - appliedAmount);
  bill.status = bill.dueAmount === 0 ? 'paid' : 'partial';
}

async function listPayments(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const customerId = optionalObjectId(req.query.customer, 'Customer id');
    const method = String(req.query.method || '').trim().toLowerCase();
    const createdAt = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (customerId) {
      query.customer = customerId;
    }

    if (PAYMENT_METHODS.includes(method)) {
      query.method = method;
    }

    if (createdAt) {
      query.createdAt = createdAt;
    }

    if (search) {
      query.$or = [
        { customerNameSnapshot: { $regex: search, $options: 'i' } },
        { customerPhoneSnapshot: { $regex: search, $options: 'i' } },
        { 'allocations.billNumberSnapshot': { $regex: search, $options: 'i' } },
      ];
    }

    const payments = await Payment.find(query).sort({ createdAt: -1 }).limit(100);
    res.json({ payments: payments.map(serializePayment) });
  } catch (error) {
    next(error);
  }
}

async function createPayment(req, res, next) {
  const session = await mongoose.startSession();

  try {
    let savedPayment;

    await session.withTransaction(async () => {
      const customerId = requireObjectId(req.body.customer, 'Customer id');
      const billId = req.body.bill ? requireObjectId(req.body.bill, 'Bill id') : null;
      const amount = parsePositiveAmount(req.body.amount, 'Payment amount');
      const method = String(req.body.method || 'cash').trim().toLowerCase();

      if (!PAYMENT_METHODS.includes(method)) {
        const error = new Error('Payment method is invalid');
        error.statusCode = 400;
        throw error;
      }

      const customer = await Customer.findById(customerId).session(session);
      if (!customer) {
        const error = new Error('Customer not found');
        error.statusCode = 404;
        throw error;
      }

      if (!customer.isActive) {
        const error = new Error('Payments cannot be recorded for inactive customers');
        error.statusCode = 400;
        throw error;
      }

      if (amount > customer.currentDue) {
        const error = new Error('Payment cannot be greater than customer due');
        error.statusCode = 400;
        throw error;
      }

      const allocations = [];
      let remaining = amount;

      if (billId) {
        const bill = await Bill.findOne({ _id: billId, customer: customer._id }).session(session);

        if (!bill) {
          const error = new Error('Bill not found for this customer');
          error.statusCode = 404;
          throw error;
        }

        if (bill.dueAmount <= 0) {
          const error = new Error('Selected bill is already paid');
          error.statusCode = 400;
          throw error;
        }

        if (amount > bill.dueAmount) {
          const error = new Error('Payment cannot be greater than selected bill due');
          error.statusCode = 400;
          throw error;
        }

        updateBillPaymentState(bill, amount);
        await bill.save({ session });
        allocations.push({
          bill: bill._id,
          billNumberSnapshot: bill.billNumber,
          amount,
        });
        remaining = 0;
      } else {
        const unpaidBills = await Bill.find({
          customer: customer._id,
          dueAmount: { $gt: 0 },
        })
          .sort({ createdAt: 1 })
          .session(session);

        for (const bill of unpaidBills) {
          if (remaining <= 0) {
            break;
          }

          const appliedAmount = roundMoney(Math.min(remaining, bill.dueAmount));
          updateBillPaymentState(bill, appliedAmount);
          await bill.save({ session });
          allocations.push({
            bill: bill._id,
            billNumberSnapshot: bill.billNumber,
            amount: appliedAmount,
          });
          remaining = roundMoney(remaining - appliedAmount);
        }
      }

      const [payment] = await Payment.create(
        [
          {
            customer: customer._id,
            customerNameSnapshot: customer.name,
            customerPhoneSnapshot: customer.phone,
            bill: billId,
            amount,
            method,
            note: normalizeText(req.body.note, 500, 'Note'),
            allocations,
            unallocatedAmount: remaining,
            createdBy: req.user._id,
          },
        ],
        { session }
      );

      customer.currentDue = roundMoney(customer.currentDue - amount);
      await customer.save({ session });
      savedPayment = payment;
    });

    res.status(201).json({ payment: serializePayment(savedPayment) });
  } catch (error) {
    next(error);
  } finally {
    await session.endSession();
  }
}

async function listDues(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const customerQuery = { currentDue: { $gt: 0 } };

    if (search) {
      customerQuery.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
      ];
    }

    const customers = await Customer.find(customerQuery).sort({ currentDue: -1, createdAt: -1 });
    const customerIds = customers.map((customer) => customer._id);
    const unpaidBills = await Bill.find({
      customer: { $in: customerIds },
      dueAmount: { $gt: 0 },
    }).sort({ createdAt: 1 });

    const billsByCustomer = new Map();
    for (const bill of unpaidBills) {
      const key = bill.customer.toString();
      const existing = billsByCustomer.get(key) || [];
      existing.push(bill);
      billsByCustomer.set(key, existing);
    }

    const now = Date.now();
    const minAge = Math.max(0, Number(req.query.minAge || 0));
    const dues = customers.map((customer) => {
      const bills = billsByCustomer.get(customer._id.toString()) || [];
      const oldestBill = bills[0] || null;
      const billDueTotal = roundMoney(bills.reduce((total, bill) => total + bill.dueAmount, 0));
      const oldestDueDate = oldestBill?.createdAt || customer.createdAt;
      const ageInDays = Math.max(0, Math.floor((now - new Date(oldestDueDate).getTime()) / 86400000));

      return {
        customer: customer._id.toString(),
        name: customer.name,
        phone: customer.phone,
        currentDue: customer.currentDue,
        openingDueRemaining: roundMoney(Math.max(customer.currentDue - billDueTotal, 0)),
        unpaidBills: bills.length,
        oldestBillNumber: oldestBill?.billNumber || null,
        oldestDueDate,
        ageInDays,
      };
    }).filter((due) => due.ageInDays >= minAge);

    res.json({ dues });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createPayment,
  listDues,
  listPayments,
};
