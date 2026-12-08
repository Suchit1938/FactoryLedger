import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { expenseApi } from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatDate, formatMoney as money } from '../utils/formatters.js';
import { isPositiveMoney } from '../utils/validation.js';

const categoryOptions = [
  { value: 'warehouse_rent', label: 'Warehouse Rent' },
  { value: 'electricity', label: 'Electricity' },
  { value: 'wages', label: 'Loader / Staff Wages' },
  { value: 'transport', label: 'Transport / Freight' },
  { value: 'packaging', label: 'Packaging / Supplies' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'other', label: 'Other' },
];

const methodOptions = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank', label: 'Bank' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'other', label: 'Other' },
];

function todayDateInput() {
  return new Date().toISOString().slice(0, 10);
}

function monthStartDateInput() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
}

function validateExpenseFields(form) {
  const errors = {};
  if (!form.title.trim()) {
    errors.title = 'Expense title is required';
  } else if (form.title.trim().length > 120) {
    errors.title = 'Title must be 120 characters or less';
  }

  if (!form.amount) {
    errors.amount = 'Amount is required';
  } else if (!isPositiveMoney(form.amount)) {
    errors.amount = 'Amount must be greater than zero with at most 2 decimals';
  }

  if (!form.expenseDate) {
    errors.expenseDate = 'Select expense date';
  }

  if (form.note.length > 500) {
    errors.note = 'Note must be 500 characters or less';
  }

  return errors;
}

function Expenses() {
  const toast = useToast();
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({
    count: 0,
    totalAmount: 0,
    warehouseRentTotal: 0,
    otherExpensesTotal: 0,
    byCategory: [],
  });
  const [monthlyRentSetting, setMonthlyRentSetting] = useState(0);
  const [currentMonth, setCurrentMonth] = useState('');
  const [isCurrentMonthRentLogged, setIsCurrentMonthRentLogged] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [from, setFrom] = useState(monthStartDateInput);
  const [to, setTo] = useState(todayDateInput);

  const [form, setForm] = useState({
    title: '',
    category: 'warehouse_rent',
    amount: '',
    method: 'cash',
    expenseDate: todayDateInput(),
    note: '',
  });
  const [touched, setTouched] = useState({});
  const [rentMethod, setRentMethod] = useState('bank');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoggingRent, setIsLoggingRent] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState('');

  const fieldErrors = useMemo(() => validateExpenseFields(form), [form]);

  const loadExpenses = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const response = await expenseApi.list({
        search,
        category: categoryFilter,
        method: methodFilter,
        from,
        to,
      });
      setExpenses(response.expenses || []);
      setSummary(
        response.summary || {
          count: 0,
          totalAmount: 0,
          warehouseRentTotal: 0,
          otherExpensesTotal: 0,
          byCategory: [],
        }
      );
      setMonthlyRentSetting(Number(response.monthlyRentSetting || 0));
      setCurrentMonth(response.currentMonth || '');
      setIsCurrentMonthRentLogged(Boolean(response.isCurrentMonthRentLogged));
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load expenses';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [categoryFilter, from, methodFilter, search, to, toast]);

  useEffect(() => {
    const timer = window.setTimeout(loadExpenses, 200);
    return () => window.clearTimeout(timer);
  }, [loadExpenses]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({ title: true, amount: true, expenseDate: true, note: true });
    const firstError = Object.values(fieldErrors)[0];
    if (firstError) {
      setError(firstError);
      toast.warning(firstError);
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      await expenseApi.create({
        title: form.title.trim(),
        category: form.category,
        amount: Number(form.amount),
        method: form.method,
        expenseDate: form.expenseDate,
        note: form.note,
      });
      toast.success('Expense saved.');
      setForm({
        title: '',
        category: form.category,
        amount: '',
        method: form.method,
        expenseDate: todayDateInput(),
        note: '',
      });
      setTouched({});
      await loadExpenses();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save expense';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleQuickLogRent() {
    if (isLoggingRent) {
      return;
    }

    setIsLoggingRent(true);
    setError('');
    try {
      await expenseApi.logMonthlyRent({
        month: currentMonth || todayDateInput().slice(0, 7),
        amount: monthlyRentSetting,
        method: rentMethod,
        expenseDate: todayDateInput(),
      });
      toast.success('Monthly warehouse rent logged.');
      await loadExpenses();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to log monthly rent';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoggingRent(false);
    }
  }

  async function handleDeleteExpense(expense) {
    setIsDeleting(true);
    try {
      await expenseApi.remove(expense.id);
      toast.success('Expense deleted.');
      setDeleteTarget(null);
      await loadExpenses();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to delete expense';
      toast.error(message);
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Cashbook &amp; Overhead</span>
          <h1>Warehouse rent &amp; expenses</h1>
        </div>
      </header>

      <section className="metric-grid">
        <article className="metric-card">
          <span>Total expenses</span>
          <strong className={summary.totalAmount > 0 ? 'amount-due' : ''}>{money(summary.totalAmount)}</strong>
        </article>
        <article className="metric-card">
          <span>Warehouse rent</span>
          <strong>{money(summary.warehouseRentTotal)}</strong>
        </article>
        <article className="metric-card">
          <span>Other overhead</span>
          <strong>{money(summary.otherExpensesTotal)}</strong>
        </article>
        <article className="metric-card">
          <span>Entries shown</span>
          <strong>{summary.count}</strong>
        </article>
      </section>

      {monthlyRentSetting > 0 && !isCurrentMonthRentLogged ? (
        <section className="command-strip" aria-label="Monthly warehouse rent reminder">
          <div>
            <span className="detail-eyebrow">Monthly warehouse rent</span>
            <h2>Log {currentMonth || 'this month'} warehouse rent ({money(monthlyRentSetting)})</h2>
            <p>Includes warehouse rent directly in your Gross vs. Net Profit balance.</p>
          </div>
          <div className="command-actions">
            <select
              aria-label="Rent payment method"
              value={rentMethod}
              onChange={(event) => setRentMethod(event.target.value)}
            >
              {methodOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <button
              className="btn-with-icon"
              disabled={isLoggingRent}
              type="button"
              onClick={handleQuickLogRent}
            >
              <Building2 size={16} aria-hidden="true" />
              {isLoggingRent ? 'Logging...' : "Log This Month's Rent"}
            </button>
          </div>
        </section>
      ) : monthlyRentSetting <= 0 ? (
        <section className="command-strip" aria-label="Configure monthly rent">
          <div>
            <span className="detail-eyebrow">Tip</span>
            <h2>Set default monthly warehouse rent</h2>
            <p>Save your monthly godown rent in Settings to log it in one click every month.</p>
          </div>
          <div className="command-actions">
            <Link to="/settings">Open Settings</Link>
          </div>
        </section>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      {!isLoading && summary.byCategory?.length > 0 ? (
        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Expense Breakdown</h2>
              <p className="table-subtext">Spending grouped by overhead category for selected dates</p>
            </div>
            <div className="pill-summary-row">
              {summary.byCategory.slice(0, 4).map((item) => (
                <span className="status-pill muted" key={item.category}>
                  {item.label}: {money(item.amount)}
                </span>
              ))}
            </div>
          </div>
          <InsightBarChart
            data={summary.byCategory}
            labelKey="label"
            series={[{ dataKey: 'amount', name: 'Amount' }]}
            layout="vertical"
            colorByPoint
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

      <div className="payments-layout">
        <section className="workspace-panel payment-form-panel">
          <div className="table-header-row">
            <h2>Add expense</h2>
            {monthlyRentSetting > 0 ? (
              <button
                className="secondary-button compact-button"
                type="button"
                onClick={() => {
                  setForm((current) => ({
                    ...current,
                    title: 'Warehouse Rent',
                    category: 'warehouse_rent',
                    amount: String(monthlyRentSetting),
                  }));
                }}
              >
                Use rent ({money(monthlyRentSetting)})
              </button>
            ) : null}
          </div>

          <form className="customer-form" onSubmit={handleSubmit}>
            <label className="field-wide">
              Title
              <input
                maxLength="120"
                name="title"
                onBlur={() => setTouched((current) => ({ ...current, title: true }))}
                onChange={updateField}
                placeholder="e.g. Warehouse Rent, Electricity Bill, Tempo Freight"
                required
                value={form.title}
                {...fieldProps(touchedError(fieldErrors, touched, 'title'), 'expense-title-error')}
              />
              <FieldError id="expense-title-error" message={touchedError(fieldErrors, touched, 'title')} />
            </label>

            <label>
              Category
              <select name="category" onChange={updateField} value={form.category}>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Amount
              <input
                min="0.01"
                name="amount"
                onBlur={() => setTouched((current) => ({ ...current, amount: true }))}
                onChange={updateField}
                placeholder="0.00"
                required
                step="0.01"
                type="number"
                value={form.amount}
                {...fieldProps(touchedError(fieldErrors, touched, 'amount'), 'expense-amount-error')}
              />
              <FieldError id="expense-amount-error" message={touchedError(fieldErrors, touched, 'amount')} />
            </label>

            <label>
              Payment Method
              <select name="method" onChange={updateField} value={form.method}>
                {methodOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Date
              <input
                name="expenseDate"
                onBlur={() => setTouched((current) => ({ ...current, expenseDate: true }))}
                onChange={updateField}
                required
                type="date"
                value={form.expenseDate}
                {...fieldProps(touchedError(fieldErrors, touched, 'expenseDate'), 'expense-date-error')}
              />
              <FieldError id="expense-date-error" message={touchedError(fieldErrors, touched, 'expenseDate')} />
            </label>

            <label className="field-wide">
              Note
              <input
                maxLength="500"
                name="note"
                onChange={updateField}
                placeholder="Optional bill ref, landlord name, or driver details"
                value={form.note}
              />
            </label>

            <div className="form-actions field-wide">
              <button className="btn-with-icon" disabled={isSaving} type="submit">
                <Plus size={16} aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save expense'}
              </button>
            </div>
          </form>
        </section>

        <section className="workspace-panel payment-history-panel">
          <div className="table-header-row">
            <h2>Expense log</h2>
            <span>{expenses.length} entries</span>
          </div>

          <section className="inline-filter-grid">
            <label>
              Search
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search title or note"
                value={search}
              />
            </label>
            <label>
              Category
              <select onChange={(event) => setCategoryFilter(event.target.value)} value={categoryFilter}>
                <option value="">All categories</option>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Method
              <select onChange={(event) => setMethodFilter(event.target.value)} value={methodFilter}>
                <option value="">All methods</option>
                {methodOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              From
              <input onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
            </label>
            <label>
              To
              <input onChange={(event) => setTo(event.target.value)} type="date" value={to} />
            </label>
            <button
              className="secondary-button btn-with-icon"
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('');
                setMethodFilter('');
                setFrom(monthStartDateInput());
                setTo(todayDateInput());
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Reset
            </button>
          </section>

          {summary.byCategory?.length > 0 ? (
            <div className="quick-actions" style={{ marginBottom: '12px' }}>
              {summary.byCategory.map((item) => (
                <span className="status-pill muted" key={item.category}>
                  {item.label}: {money(item.amount)}
                </span>
              ))}
            </div>
          ) : null}

          {isLoading ? (
            <p className="empty-copy">Loading expenses...</p>
          ) : expenses.length === 0 ? (
            <div className="empty-state">
              <strong>No expenses recorded</strong>
              <p>Add warehouse rent, freight, electricity, or wage expenses to track net profit.</p>
            </div>
          ) : (
            <div className="table-shell">
              <table>
                <thead>
                  <tr>
                    <th>Expense</th>
                    <th>Category</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Date</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {expenses.map((expense) => (
                    <tr key={expense.id}>
                      <td data-label="Expense">
                        <strong>{expense.title}</strong>
                        {expense.note ? <p className="table-subtext">{expense.note}</p> : null}
                      </td>
                      <td data-label="Category">
                        <span className="status-pill muted">{expense.categoryLabel}</span>
                      </td>
                      <td data-label="Amount">
                        <strong>{money(expense.amount)}</strong>
                      </td>
                      <td data-label="Method">
                        <span className="text-capitalize">{expense.method}</span>
                      </td>
                      <td data-label="Date">{formatDate(expense.expenseDate)}</td>
                      <td data-label="Action">
                        <button
                          className="action-icon-btn secondary-button"
                          type="button"
                          onClick={() => setDeleteTarget(expense)}
                          aria-label={`Delete ${expense.title}`}
                          title="Delete expense"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        confirmLabel="Delete expense"
        isBusy={isDeleting}
        isOpen={Boolean(deleteTarget)}
        message={
          deleteTarget
            ? `Delete expense "${deleteTarget.title}" (${money(deleteTarget.amount)})? This will update your profit balance.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => handleDeleteExpense(deleteTarget)}
        title="Delete expense"
      />
    </section>
  );
}

export default Expenses;
