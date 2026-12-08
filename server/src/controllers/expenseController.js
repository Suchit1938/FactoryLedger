const { Expense, expenseCategories, expenseMethods } = require('../models/Expense');
const { getOrCreateSettings } = require('./settingsController');
const { recordAudit } = require('../services/auditService');
const { dateRangeQuery, httpError, roundMoney } = require('../utils/controllerHelpers');
const {
  badRequest,
  normalizeSearch,
  normalizeText,
  parseMoney,
  requireObjectId,
} = require('../utils/validation');

const categoryLabels = {
  warehouse_rent: 'Warehouse Rent',
  electricity: 'Electricity',
  wages: 'Loader / Staff Wages',
  transport: 'Transport / Freight',
  packaging: 'Packaging / Supplies',
  maintenance: 'Maintenance',
  other: 'Other',
};

function serializeExpense(expense) {
  return {
    id: expense._id.toString(),
    title: expense.title,
    category: expense.category,
    categoryLabel: categoryLabels[expense.category] || 'Other',
    amount: expense.amount,
    method: expense.method,
    expenseDate: expense.expenseDate,
    rentMonth: expense.rentMonth || '',
    note: expense.note || '',
    createdAt: expense.createdAt,
  };
}

function summarizeExpenses(expenses) {
  const byCategoryMap = new Map();
  const byMethodMap = new Map();
  let totalAmount = 0;
  let warehouseRentTotal = 0;

  for (const expense of expenses) {
    const amount = roundMoney(expense.amount);
    totalAmount = roundMoney(totalAmount + amount);
    if (expense.category === 'warehouse_rent') {
      warehouseRentTotal = roundMoney(warehouseRentTotal + amount);
    }
    byCategoryMap.set(expense.category, roundMoney((byCategoryMap.get(expense.category) || 0) + amount));
    byMethodMap.set(expense.method, roundMoney((byMethodMap.get(expense.method) || 0) + amount));
  }

  return {
    count: expenses.length,
    totalAmount,
    warehouseRentTotal,
    otherExpensesTotal: roundMoney(totalAmount - warehouseRentTotal),
    byCategory: Array.from(byCategoryMap.entries()).map(([category, amount]) => ({
      category,
      label: categoryLabels[category] || category,
      amount,
    })),
    byMethod: Array.from(byMethodMap.entries()).map(([method, amount]) => ({
      method,
      amount,
    })),
  };
}

function parseExpenseDate(value) {
  if (!value) {
    return new Date();
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw badRequest('Expense date is invalid');
  }

  return parsed;
}

function formatMonthLabel(monthKey) {
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month) {
    return monthKey;
  }
  const date = new Date(year, month - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

async function listExpenses(req, res, next) {
  try {
    const search = normalizeSearch(req.query.search);
    const category = String(req.query.category || '').trim().toLowerCase();
    const method = String(req.query.method || '').trim().toLowerCase();
    const expenseDate = dateRangeQuery(req.query.from, req.query.to);
    const query = {};

    if (expenseCategories.includes(category)) {
      query.category = category;
    }

    if (expenseMethods.includes(method)) {
      query.method = method;
    }

    if (expenseDate) {
      query.expenseDate = expenseDate;
    }

    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { note: { $regex: search, $options: 'i' } },
      ];
    }

    const currentMonth = new Date().toISOString().slice(0, 7);
    const [expenses, settings, currentMonthRent] = await Promise.all([
      Expense.find(query).sort({ expenseDate: -1, createdAt: -1 }).limit(300),
      getOrCreateSettings(),
      Expense.findOne({ category: 'warehouse_rent', rentMonth: currentMonth }),
    ]);

    res.json({
      expenses: expenses.map(serializeExpense),
      summary: summarizeExpenses(expenses),
      monthlyRentSetting: settings.monthlyWarehouseRent || 0,
      currentMonth,
      isCurrentMonthRentLogged: Boolean(currentMonthRent),
    });
  } catch (error) {
    next(error);
  }
}

async function createExpense(req, res, next) {
  try {
    const title = normalizeText(req.body.title, 120, 'Expense title', { required: true });
    const category = String(req.body.category || 'other').trim().toLowerCase();
    const amount = parseMoney(req.body.amount, 'Expense amount', { positive: true });
    const method = String(req.body.method || 'cash').trim().toLowerCase();
    const expenseDate = parseExpenseDate(req.body.expenseDate);
    const rentMonth = normalizeText(req.body.rentMonth, 7, 'Rent month');
    const note = normalizeText(req.body.note, 500, 'Note');

    if (!expenseCategories.includes(category)) {
      throw badRequest('Expense category is invalid');
    }

    if (!expenseMethods.includes(method)) {
      throw badRequest('Payment method is invalid');
    }

    if (rentMonth && !/^\d{4}-\d{2}$/.test(rentMonth)) {
      throw badRequest('Rent month must be in YYYY-MM format');
    }

    const expense = await Expense.create({
      title,
      category,
      amount,
      method,
      expenseDate,
      rentMonth: category === 'warehouse_rent' ? rentMonth || expenseDate.toISOString().slice(0, 7) : '',
      note,
      createdBy: req.user._id,
    });

    await recordAudit({
      req,
      action: 'expense_created',
      entityType: 'expense',
      entityId: expense._id,
      summary: `Logged ${categoryLabels[category] || category}: ${title} (${amount})`,
    });

    res.status(201).json({ expense: serializeExpense(expense) });
  } catch (error) {
    next(error);
  }
}

async function logMonthlyWarehouseRent(req, res, next) {
  try {
    const settings = await getOrCreateSettings();
    const month = String(req.body.month || new Date().toISOString().slice(0, 7)).trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      throw badRequest('Month must be in YYYY-MM format');
    }

    const rawAmount = req.body.amount ?? settings.monthlyWarehouseRent;
    const amount = parseMoney(rawAmount, 'Monthly warehouse rent', { positive: true });
    const method = String(req.body.method || 'bank').trim().toLowerCase();
    if (!expenseMethods.includes(method)) {
      throw badRequest('Payment method is invalid');
    }

    const existing = await Expense.findOne({ category: 'warehouse_rent', rentMonth: month });
    if (existing && !req.body.allowDuplicate) {
      throw httpError(409, `Warehouse rent for ${formatMonthLabel(month)} is already logged`);
    }

    const expenseDate = parseExpenseDate(req.body.expenseDate);
    const expense = await Expense.create({
      title: `Warehouse Rent (${formatMonthLabel(month)})`,
      category: 'warehouse_rent',
      amount,
      method,
      expenseDate,
      rentMonth: month,
      note: normalizeText(req.body.note, 500, 'Note'),
      createdBy: req.user._id,
    });

    await recordAudit({
      req,
      action: 'warehouse_rent_logged',
      entityType: 'expense',
      entityId: expense._id,
      summary: `Logged warehouse rent for ${formatMonthLabel(month)} (${amount})`,
    });

    res.status(201).json({ expense: serializeExpense(expense) });
  } catch (error) {
    next(error);
  }
}

async function deleteExpense(req, res, next) {
  try {
    const expense = await Expense.findByIdAndDelete(requireObjectId(req.params.id, 'Expense id'));
    if (!expense) {
      throw httpError(404, 'Expense not found');
    }

    await recordAudit({
      req,
      action: 'expense_deleted',
      entityType: 'expense',
      entityId: expense._id,
      summary: `Deleted expense ${expense.title} (${expense.amount})`,
    });

    res.json({ deletedId: expense._id.toString() });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  categoryLabels,
  createExpense,
  deleteExpense,
  listExpenses,
  logMonthlyWarehouseRent,
  summarizeExpenses,
};
