import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Download,
  FilePlus2,
  Landmark,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShoppingBag,
  Wallet,
  WalletCards,
  X,
} from 'lucide-react';
import { useOptionalAuth } from '../auth/AuthContext';
import BillDetailModal from '../components/BillDetailModal.jsx';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import PurchaseDetailModal from '../components/PurchaseDetailModal.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { billApi, expenseApi, purchaseApi, reportApi, settingsApi } from '../services/api';
import { downloadCsvRows } from '../utils/billExport.js';
import { formatDate, formatMoney as money, roundMoney } from '../utils/formatters.js';
import { isNonNegativeMoney, isPositiveMoney, isValidDateRange } from '../utils/validation.js';

const entryFilterOptions = [
  { id: 'all', label: 'All Entries' },
  { id: 'bill', label: 'Sales Bills' },
  { id: 'payment', label: 'Payments In' },
  { id: 'purchase', label: 'Purchases', ownerOnly: true },
  { id: 'supplier_payment', label: 'Payments Out', ownerOnly: true },
  { id: 'expense', label: 'Expenses', ownerOnly: true },
];

const expenseCategoryOptions = [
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

function localDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatTime(value) {
  if (!value) {
    return '-';
  }

  return new Date(value).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function entryPillClass(entryType) {
  if (entryType === 'payment') return 'status-pill success';
  if (entryType === 'bill') return 'status-pill';
  if (entryType === 'purchase') return 'status-pill warning';
  if (entryType === 'supplier_payment' || entryType === 'expense') return 'status-pill danger';
  return 'status-pill muted';
}

function validateQuickExpense(form) {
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

function validateOpeningBalanceForm(form) {
  const errors = {};
  if (!isNonNegativeMoney(form.openingCashBalance === '' ? 0 : form.openingCashBalance)) {
    errors.openingCashBalance = 'Opening cash must be 0 or greater with at most 2 decimals';
  }
  if (!isNonNegativeMoney(form.openingBankBalance === '' ? 0 : form.openingBankBalance)) {
    errors.openingBankBalance = 'Opening bank balance must be 0 or greater with at most 2 decimals';
  }
  return errors;
}

function DailyRegister() {
  const { user } = useOptionalAuth() || {};
  const isOwner = (user?.role || 'owner') === 'owner';
  const toast = useToast();
  const todayStr = useMemo(() => localDateInput(new Date()), []);

  const [from, setFrom] = useState(todayStr);
  const [to, setTo] = useState(todayStr);
  const [activePreset, setActivePreset] = useState('today');
  const [typeFilter, setTypeFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('');
  const [search, setSearch] = useState('');
  const [registerData, setRegisterData] = useState(null);
  const [companyName, setCompanyName] = useState('FactoryLedger');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedBill, setSelectedBill] = useState(null);
  const [selectedPurchase, setSelectedPurchase] = useState(null);

  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState(() => ({
    title: '',
    category: 'transport',
    amount: '',
    method: 'cash',
    expenseDate: localDateInput(new Date()),
    note: '',
  }));
  const [expenseTouched, setExpenseTouched] = useState({});
  const [isSavingExpense, setIsSavingExpense] = useState(false);

  const [isOpeningModalOpen, setIsOpeningModalOpen] = useState(false);
  const [openingForm, setOpeningForm] = useState({
    openingCashBalance: '0',
    openingBankBalance: '0',
  });
  const [openingTouched, setOpeningTouched] = useState({});
  const [isSavingOpening, setIsSavingOpening] = useState(false);

  useEscapeKey(() => setIsExpenseOpen(false), isExpenseOpen);
  useEscapeKey(() => setIsOpeningModalOpen(false), isOpeningModalOpen);

  const expenseErrors = useMemo(() => validateQuickExpense(expenseForm), [expenseForm]);
  const openingErrors = useMemo(() => validateOpeningBalanceForm(openingForm), [openingForm]);

  const loadRegister = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      if (!isValidDateRange(from, to)) {
        throw Object.assign(new Error('Date range must be valid and no longer than 366 days'), {
          response: { data: { message: 'Date range must be valid and no longer than 366 days' } },
        });
      }

      const [registerRes, settingsRes] = await Promise.all([
        reportApi.dailyRegister({ from, to }),
        settingsApi.get().catch(() => ({ settings: {} })),
      ]);

      setRegisterData(registerRes);
      if (settingsRes?.settings?.companyName) {
        setCompanyName(settingsRes.settings.companyName);
      }
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load daily register';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [from, to, toast]);

  useEffect(() => {
    loadRegister();
  }, [loadRegister]);

  function applyPreset(presetId) {
    const now = new Date();
    let nextFrom = localDateInput(now);
    let nextTo = localDateInput(now);

    if (presetId === 'yesterday') {
      const yesterday = new Date(now);
      yesterday.setDate(now.getDate() - 1);
      nextFrom = localDateInput(yesterday);
      nextTo = localDateInput(yesterday);
    } else if (presetId === 'week') {
      const weekStart = new Date(now);
      weekStart.setDate(now.getDate() - 6);
      nextFrom = localDateInput(weekStart);
    } else if (presetId === 'month') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      nextFrom = localDateInput(monthStart);
    }

    setActivePreset(presetId);
    setFrom(nextFrom);
    setTo(nextTo);
  }

  const visibleTypeOptions = useMemo(
    () => entryFilterOptions.filter((option) => isOwner || !option.ownerOnly),
    [isOwner]
  );

  const filteredEntries = useMemo(() => {
    const allEntries = registerData?.entries || [];
    const term = search.trim().toLowerCase();

    return allEntries.filter((entry) => {
      if (typeFilter !== 'all' && entry.entryType !== typeFilter) {
        return false;
      }
      if (methodFilter && entry.method !== methodFilter) {
        return false;
      }
      if (!term) {
        return true;
      }
      const haystack = `${entry.partyName || ''} ${entry.reference || ''} ${entry.summary || ''} ${entry.typeLabel || ''}`.toLowerCase();
      return haystack.includes(term);
    });
  }, [methodFilter, registerData?.entries, search, typeFilter]);

  const filteredTotals = useMemo(
    () =>
      filteredEntries.reduce(
        (acc, entry) => ({
          docTotal: roundMoney(acc.docTotal + Number(entry.docTotal || 0)),
          moneyIn: roundMoney(acc.moneyIn + Number(entry.moneyIn || 0)),
          moneyOut: roundMoney(acc.moneyOut + Number(entry.moneyOut || 0)),
          dueAmount: roundMoney(acc.dueAmount + Number(entry.dueAmount || 0)),
        }),
        { docTotal: 0, moneyIn: 0, moneyOut: 0, dueAmount: 0 }
      ),
    [filteredEntries]
  );

  const cashbook = registerData?.cashbook || {
    cashIn: 0,
    cashOut: 0,
    netCash: 0,
    bankIn: 0,
    bankOut: 0,
    netBank: 0,
    moneyInTotal: 0,
    moneyOutTotal: 0,
    netCashflow: 0,
    openingCash: 0,
    openingBank: 0,
    closingCash: 0,
    closingBank: 0,
    baseOpeningCash: 0,
    baseOpeningBank: 0,
    byMethod: [],
  };
  const summary = registerData?.summary || {
    entryCount: 0,
    billsCount: 0,
    salesTotal: 0,
    salesDueAdded: 0,
    paymentsInCount: 0,
    purchasesCount: 0,
    purchasesTotal: 0,
    expensesCount: 0,
    expensesTotal: 0,
  };

  async function openEntryDetail(entry) {
    if (entry.entryType === 'bill') {
      try {
        const res = await billApi.get(entry.entityId);
        setSelectedBill(res.bill);
      } catch (apiError) {
        toast.error(apiError.response?.data?.message || 'Unable to open bill slip');
      }
    } else if (entry.entryType === 'purchase') {
      try {
        const res = await purchaseApi.get(entry.entityId);
        setSelectedPurchase(res.purchase);
      } catch (apiError) {
        toast.error(apiError.response?.data?.message || 'Unable to open purchase slip');
      }
    }
  }

  function openQuickExpenseModal() {
    setExpenseForm({
      title: '',
      category: 'transport',
      amount: '',
      method: 'cash',
      expenseDate: to || todayStr,
      note: '',
    });
    setExpenseTouched({});
    setIsExpenseOpen(true);
  }

  async function handleSaveQuickExpense(event) {
    event.preventDefault();
    setExpenseTouched({ title: true, amount: true, expenseDate: true, note: true });
    const firstError = Object.values(expenseErrors)[0];
    if (firstError) {
      toast.warning(firstError);
      return;
    }

    setIsSavingExpense(true);
    try {
      await expenseApi.create({
        title: expenseForm.title.trim(),
        category: expenseForm.category,
        amount: Number(expenseForm.amount),
        method: expenseForm.method,
        expenseDate: expenseForm.expenseDate,
        note: expenseForm.note.trim(),
      });
      toast.success('Expense recorded.');
      setIsExpenseOpen(false);
      await loadRegister();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to record expense');
    } finally {
      setIsSavingExpense(false);
    }
  }

  function openOpeningBalancesModal() {
    setOpeningForm({
      openingCashBalance: String(cashbook.baseOpeningCash ?? 0),
      openingBankBalance: String(cashbook.baseOpeningBank ?? 0),
    });
    setOpeningTouched({});
    setIsOpeningModalOpen(true);
  }

  async function handleSaveOpeningBalances(event) {
    event.preventDefault();
    setOpeningTouched({ openingCashBalance: true, openingBankBalance: true });
    const firstError = Object.values(openingErrors)[0];
    if (firstError) {
      toast.warning(firstError);
      return;
    }

    setIsSavingOpening(true);
    try {
      const currentRes = await settingsApi.get();
      const s = currentRes?.settings || {};
      await settingsApi.update({
        companyName: s.companyName || 'FactoryLedger',
        address: s.address || '',
        phone: s.phone || '',
        logoUrl: s.logoUrl || '',
        footerNote: s.footerNote || '',
        billTitle: s.billTitle || 'Paper Tea Cup Bill',
        upiId: s.upiId || '',
        bankDetails: s.bankDetails || '',
        defaultTax: Number(s.defaultTax || 0),
        defaultDiscount: Number(s.defaultDiscount || 0),
        monthlyWarehouseRent: Number(s.monthlyWarehouseRent || 0),
        warehouseLocations: s.warehouseLocations?.length ? s.warehouseLocations : ['Main Godown'],
        openingCashBalance: Number(openingForm.openingCashBalance || 0),
        openingBankBalance: Number(openingForm.openingBankBalance || 0),
      });
      toast.success('Opening cash & bank balances updated.');
      setIsOpeningModalOpen(false);
      await loadRegister();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to save opening balances');
    } finally {
      setIsSavingOpening(false);
    }
  }

  function handleExportCsv() {
    if (!filteredEntries.length) {
      toast.warning('No register rows available to export.');
      return;
    }

    const rows = filteredEntries.map((entry) => ({
      Date: formatDate(entry.date),
      Time: formatTime(entry.date),
      Type: entry.typeLabel,
      Reference: entry.reference,
      PartyOrTitle: entry.partyName,
      Summary: entry.summary,
      EntryAmount: entry.docTotal,
      Method: entry.method ? entry.method.toUpperCase() : '-',
      MoneyIn: entry.moneyIn,
      ...(isOwner ? { MoneyOut: entry.moneyOut } : {}),
      DueAdded: entry.dueAmount,
    }));

    downloadCsvRows(`factoryledger-daily-register-${from}-to-${to}.csv`, rows);
    toast.success('Daily register CSV exported.');
  }

  const hasModal = Boolean(selectedBill || selectedPurchase || isExpenseOpen || isOpeningModalOpen);

  return (
    <section className="page daily-register-page">
      <header className={`page-header${hasModal ? ' print-hidden' : ''}`}>
        <div>
          <span>Daily Register &amp; Cashbook</span>
          <h1>Today&apos;s Khata &amp; Cashbook</h1>
        </div>

        <div className="report-actions">
          {isOwner ? (
            <button className="btn-with-icon" type="button" onClick={openQuickExpenseModal}>
              <Plus size={16} aria-hidden="true" />
              Quick Expense
            </button>
          ) : null}
          <button
            className="secondary-button btn-with-icon"
            type="button"
            onClick={() => {
              toast.info('Opening print dialog for Daily Register.');
              window.print();
            }}
          >
            <Printer size={16} aria-hidden="true" />
            Print / PDF
          </button>
          <button className="secondary-button btn-with-icon" type="button" onClick={handleExportCsv}>
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </header>

      <section className={`command-strip${hasModal ? ' print-hidden' : ''}`}>
        <div>
          <span className="detail-eyebrow">Quick Daily Actions</span>
          <h2>Record entries from one place</h2>
          <p>
            Jump straight to billing or collections, or log cash/bank expenses while checking today&apos;s closing
            drawer balance.
          </p>
        </div>
        <div className="command-actions">
          <Link className="secondary-button btn-with-icon" to="/new-bill">
            <FilePlus2 size={16} aria-hidden="true" />
            New Bill
          </Link>
          <Link className="secondary-button btn-with-icon" to="/payments">
            <WalletCards size={16} aria-hidden="true" />
            Payment In
          </Link>
          {isOwner ? (
            <>
              <Link className="secondary-button btn-with-icon" to="/new-purchase">
                <ShoppingBag size={16} aria-hidden="true" />
                New Purchase
              </Link>
              <Link className="secondary-button btn-with-icon" to="/supplier-payments">
                <Wallet size={16} aria-hidden="true" />
                Payment Out
              </Link>
              <button className="secondary-button btn-with-icon" type="button" onClick={openOpeningBalancesModal}>
                <Landmark size={16} aria-hidden="true" />
                Opening Balances
              </button>
            </>
          ) : null}
        </div>
      </section>

      <section className={`workspace-panel${hasModal ? ' print-hidden' : ''}`}>
        <div className="table-header-row">
          <div>
            <h2>Date Window</h2>
            <p className="table-subtext">
              {from === to ? `Showing entries for ${formatDate(from)}` : `Showing ${formatDate(from)} to ${formatDate(to)}`}
            </p>
          </div>
          <div className="register-preset-row" role="group" aria-label="Date presets">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'week', label: 'Last 7 days' },
              { id: 'month', label: 'This month' },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={activePreset === preset.id ? 'slip-mode-btn active' : 'slip-mode-btn'}
                onClick={() => applyPreset(preset.id)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="inline-filter-grid">
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(event) => {
                setActivePreset('custom');
                setFrom(event.target.value);
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              onChange={(event) => {
                setActivePreset('custom');
                setTo(event.target.value);
              }}
            />
          </label>
          <label>
            Search Register
            <input
              placeholder="Party, bill #, ref, or note"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label>
            Payment Method
            <select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)}>
              <option value="">All methods</option>
              {methodOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      <section className="metric-grid register-cashbook-grid">
        {isOwner ? (
          <>
            <article className="metric-card">
              <span>Cash in Hand (Galla)</span>
              <strong className={Number(cashbook.closingCash || 0) < 0 ? 'amount-due' : ''}>
                {money(cashbook.closingCash)}
              </strong>
              <p className="table-subtext">
                Open {money(cashbook.openingCash)} + In {money(cashbook.cashIn)} − Out {money(cashbook.cashOut)}
              </p>
            </article>
            <article className="metric-card">
              <span>UPI / Bank Balance</span>
              <strong className={Number(cashbook.closingBank || 0) < 0 ? 'amount-due' : ''}>
                {money(cashbook.closingBank)}
              </strong>
              <p className="table-subtext">
                Open {money(cashbook.openingBank)} + In {money(cashbook.bankIn)} − Out {money(cashbook.bankOut)}
              </p>
            </article>
            <article className="metric-card">
              <span>Period Sales &amp; Credit</span>
              <strong>{money(summary.salesTotal)}</strong>
              <p className="table-subtext">
                {summary.billsCount} bill{summary.billsCount === 1 ? '' : 's'} · New due {money(summary.salesDueAdded)}
              </p>
            </article>
            <article className="metric-card">
              <span>Net Cashflow (Period)</span>
              <strong className={Number(cashbook.netCashflow || 0) < 0 ? 'amount-due' : 'amount-in'}>
                {money(cashbook.netCashflow)}
              </strong>
              <p className="table-subtext">
                In {money(cashbook.moneyInTotal)} − Out {money(cashbook.moneyOutTotal)}
              </p>
            </article>
          </>
        ) : (
          <>
            <article className="metric-card">
              <span>Cash Collected</span>
              <strong className="amount-in">{money(cashbook.cashIn)}</strong>
              <p className="table-subtext">Cash receipts &amp; bill counter cash</p>
            </article>
            <article className="metric-card">
              <span>UPI / Bank Collected</span>
              <strong className="amount-in">{money(cashbook.bankIn)}</strong>
              <p className="table-subtext">Digital, bank &amp; cheque receipts</p>
            </article>
            <article className="metric-card">
              <span>Period Sales</span>
              <strong>{money(summary.salesTotal)}</strong>
              <p className="table-subtext">
                {summary.billsCount} bill{summary.billsCount === 1 ? '' : 's'} · New due {money(summary.salesDueAdded)}
              </p>
            </article>
          </>
        )}
      </section>

      <section className="workspace-panel">
        <div className="table-header-row">
          <div>
            <h2>Cashbook by Payment Mode</h2>
            <p className="table-subtext">
              {isOwner
                ? 'Breakdown of cash, UPI, bank, and cheque inflow vs outflow for this period'
                : 'Collection breakdown across cash, UPI, bank, and cheque'}
            </p>
          </div>
          <span>Total In: {money(cashbook.moneyInTotal)}</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading cashbook...</p>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Mode</th>
                  <th>Money In (+)</th>
                  {isOwner ? <th>Money Out (-)</th> : null}
                  {isOwner ? <th>Net Period</th> : null}
                </tr>
              </thead>
              <tbody>
                {(cashbook.byMethod || []).map((row) => (
                  <tr key={row.method}>
                    <td data-label="Mode">
                      <strong>{row.label}</strong>
                    </td>
                    <td data-label="Money In (+)">
                      <strong className={row.moneyIn > 0 ? 'amount-in' : ''}>{money(row.moneyIn)}</strong>
                    </td>
                    {isOwner ? (
                      <td data-label="Money Out (-)">
                        <span className={row.moneyOut > 0 ? 'amount-out' : ''}>{money(row.moneyOut)}</span>
                      </td>
                    ) : null}
                    {isOwner ? (
                      <td data-label="Net Period">
                        <strong className={row.net < 0 ? 'amount-due' : row.net > 0 ? 'amount-in' : ''}>
                          {money(row.net)}
                        </strong>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="workspace-panel">
        <div className="table-header-row">
          <div>
            <h2>Daily Register Feed</h2>
            <p className="table-subtext">
              Showing {filteredEntries.length} of {summary.entryCount} record{summary.entryCount === 1 ? '' : 's'}
            </p>
          </div>

          {(typeFilter !== 'all' || methodFilter || search) ? (
            <button
              className="secondary-button compact-button btn-with-icon"
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setMethodFilter('');
                setSearch('');
              }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              Reset filters
            </button>
          ) : null}
        </div>

        <div className="report-tabs register-filter-pills" role="tablist" aria-label="Register entry filter">
          {visibleTypeOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={typeFilter === option.id}
              className={typeFilter === option.id ? 'active' : ''}
              onClick={() => setTypeFilter(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading daily register...</p>
        ) : filteredEntries.length === 0 ? (
          <div className="empty-state">
            <strong>No register entries for this selection</strong>
            <p>Try another date range, clear filters, or create a new bill, payment, or expense.</p>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Date / Time</th>
                  <th>Type</th>
                  <th>Reference</th>
                  <th>Party / Particulars</th>
                  <th>Entry Amt</th>
                  <th>Mode</th>
                  <th>Money In (+)</th>
                  {isOwner ? <th>Money Out (-)</th> : null}
                  <th>Due Added</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => {
                  const isClickableDoc = entry.entryType === 'bill' || entry.entryType === 'purchase';
                  return (
                    <tr key={entry.id}>
                      <td data-label="Date / Time">
                        <strong>{formatDate(entry.date)}</strong>
                        <p className="table-subtext">{formatTime(entry.date)}</p>
                      </td>
                      <td data-label="Type">
                        <span className={entryPillClass(entry.entryType)}>{entry.typeLabel}</span>
                      </td>
                      <td data-label="Reference">
                        {isClickableDoc ? (
                          <button
                            className="text-link"
                            type="button"
                            onClick={() => openEntryDetail(entry)}
                          >
                            {entry.reference}
                          </button>
                        ) : (
                          <strong>{entry.reference}</strong>
                        )}
                      </td>
                      <td data-label="Party / Particulars">
                        <strong>{entry.partyName}</strong>
                        {entry.summary ? <p className="table-subtext">{entry.summary}</p> : null}
                      </td>
                      <td data-label="Entry Amt">{money(entry.docTotal)}</td>
                      <td data-label="Mode">
                        <span className="text-capitalize">{entry.method || '-'}</span>
                      </td>
                      <td data-label="Money In (+)">
                        {entry.moneyIn > 0 ? (
                          <strong className="amount-in">+{money(entry.moneyIn)}</strong>
                        ) : (
                          <span className="table-subtext">-</span>
                        )}
                      </td>
                      {isOwner ? (
                        <td data-label="Money Out (-)">
                          {entry.moneyOut > 0 ? (
                            <strong className="amount-out">-{money(entry.moneyOut)}</strong>
                          ) : (
                            <span className="table-subtext">-</span>
                          )}
                        </td>
                      ) : null}
                      <td data-label="Due Added">
                        {entry.dueAmount > 0 ? (
                          <strong className="amount-due">{money(entry.dueAmount)}</strong>
                        ) : (
                          <span className="table-subtext">-</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4} className="align-right">
                    <strong>Filtered Totals</strong>
                  </td>
                  <td data-label="Entry Amt">
                    <strong>{money(filteredTotals.docTotal)}</strong>
                  </td>
                  <td />
                  <td data-label="Money In (+)">
                    <strong className="amount-in">+{money(filteredTotals.moneyIn)}</strong>
                  </td>
                  {isOwner ? (
                    <td data-label="Money Out (-)">
                      <strong className="amount-out">-{money(filteredTotals.moneyOut)}</strong>
                    </td>
                  ) : null}
                  <td data-label="Due Added">
                    <strong className={filteredTotals.dueAmount > 0 ? 'amount-due' : ''}>
                      {money(filteredTotals.dueAmount)}
                    </strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      <BillDetailModal bill={selectedBill} onClose={() => setSelectedBill(null)} />
      <PurchaseDetailModal
        purchase={selectedPurchase}
        companyName={companyName}
        onClose={() => setSelectedPurchase(null)}
      />

      {isExpenseOpen ? (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Quick expense"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsExpenseOpen(false);
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <span>Quick Expense</span>
                <h2>Log Cash / Bank Expense</h2>
              </div>
              <button
                type="button"
                className="secondary-button compact-button btn-with-icon"
                onClick={() => setIsExpenseOpen(false)}
              >
                <X size={16} aria-hidden="true" />
                Close
              </button>
            </div>

            <form className="customer-form" onSubmit={handleSaveQuickExpense}>
              <label>
                Expense Title
                <input
                  value={expenseForm.title}
                  onBlur={() => setExpenseTouched((curr) => ({ ...curr, title: true }))}
                  onChange={(event) => {
                    setExpenseTouched((curr) => ({ ...curr, title: true }));
                    setExpenseForm((curr) => ({ ...curr, title: event.target.value }));
                  }}
                  placeholder="e.g. Auto freight, Loader tea, EB bill"
                  required
                  {...fieldProps(touchedError(expenseErrors, expenseTouched, 'title'), 'quick-expense-title-error')}
                />
                <FieldError id="quick-expense-title-error" message={touchedError(expenseErrors, expenseTouched, 'title')} />
              </label>

              <label>
                Category
                <select
                  value={expenseForm.category}
                  onChange={(event) => setExpenseForm((curr) => ({ ...curr, category: event.target.value }))}
                >
                  {expenseCategoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Amount
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={expenseForm.amount}
                  onBlur={() => setExpenseTouched((curr) => ({ ...curr, amount: true }))}
                  onChange={(event) => {
                    setExpenseTouched((curr) => ({ ...curr, amount: true }));
                    setExpenseForm((curr) => ({ ...curr, amount: event.target.value }));
                  }}
                  placeholder="0.00"
                  required
                  {...fieldProps(touchedError(expenseErrors, expenseTouched, 'amount'), 'quick-expense-amount-error')}
                />
                <FieldError id="quick-expense-amount-error" message={touchedError(expenseErrors, expenseTouched, 'amount')} />
              </label>

              <label>
                Paid From
                <select
                  value={expenseForm.method}
                  onChange={(event) => setExpenseForm((curr) => ({ ...curr, method: event.target.value }))}
                >
                  {methodOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Expense Date
                <input
                  type="date"
                  value={expenseForm.expenseDate}
                  onBlur={() => setExpenseTouched((curr) => ({ ...curr, expenseDate: true }))}
                  onChange={(event) => {
                    setExpenseTouched((curr) => ({ ...curr, expenseDate: true }));
                    setExpenseForm((curr) => ({ ...curr, expenseDate: event.target.value }));
                  }}
                  required
                  {...fieldProps(touchedError(expenseErrors, expenseTouched, 'expenseDate'), 'quick-expense-date-error')}
                />
                <FieldError id="quick-expense-date-error" message={touchedError(expenseErrors, expenseTouched, 'expenseDate')} />
              </label>

              <label className="field-wide">
                Note
                <input
                  value={expenseForm.note}
                  onBlur={() => setExpenseTouched((curr) => ({ ...curr, note: true }))}
                  onChange={(event) => {
                    setExpenseTouched((curr) => ({ ...curr, note: true }));
                    setExpenseForm((curr) => ({ ...curr, note: event.target.value }));
                  }}
                  placeholder="Optional note or party"
                  {...fieldProps(touchedError(expenseErrors, expenseTouched, 'note'), 'quick-expense-note-error')}
                />
                <FieldError id="quick-expense-note-error" message={touchedError(expenseErrors, expenseTouched, 'note')} />
              </label>

              <div className="form-actions field-wide">
                <button className="btn-with-icon" disabled={isSavingExpense} type="submit">
                  <Save size={16} aria-hidden="true" />
                  {isSavingExpense ? 'Saving...' : 'Save expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {isOpeningModalOpen ? (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Opening cashbook balances"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsOpeningModalOpen(false);
            }
          }}
        >
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <span>Cashbook Setup</span>
                <h2>Starting Cash &amp; Bank Balances</h2>
              </div>
              <button
                type="button"
                className="secondary-button compact-button btn-with-icon"
                onClick={() => setIsOpeningModalOpen(false)}
              >
                <X size={16} aria-hidden="true" />
                Close
              </button>
            </div>

            <p className="table-subtext" style={{ marginBottom: '12px' }}>
              Set your starting Galla (cash) and Bank/UPI balance before your first FactoryLedger transaction.
            </p>

            <form className="customer-form" onSubmit={handleSaveOpeningBalances}>
              <label>
                Opening Cash Balance
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingForm.openingCashBalance}
                  onBlur={() => setOpeningTouched((curr) => ({ ...curr, openingCashBalance: true }))}
                  onChange={(event) => {
                    setOpeningTouched((curr) => ({ ...curr, openingCashBalance: true }));
                    setOpeningForm((curr) => ({ ...curr, openingCashBalance: event.target.value }));
                  }}
                  {...fieldProps(
                    touchedError(openingErrors, openingTouched, 'openingCashBalance'),
                    'opening-cash-error'
                  )}
                />
                <FieldError
                  id="opening-cash-error"
                  message={touchedError(openingErrors, openingTouched, 'openingCashBalance')}
                />
              </label>

              <label>
                Opening Bank / UPI Balance
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingForm.openingBankBalance}
                  onBlur={() => setOpeningTouched((curr) => ({ ...curr, openingBankBalance: true }))}
                  onChange={(event) => {
                    setOpeningTouched((curr) => ({ ...curr, openingBankBalance: true }));
                    setOpeningForm((curr) => ({ ...curr, openingBankBalance: event.target.value }));
                  }}
                  {...fieldProps(
                    touchedError(openingErrors, openingTouched, 'openingBankBalance'),
                    'opening-bank-error'
                  )}
                />
                <FieldError
                  id="opening-bank-error"
                  message={touchedError(openingErrors, openingTouched, 'openingBankBalance')}
                />
              </label>

              <div className="form-actions field-wide">
                <button className="btn-with-icon" disabled={isSavingOpening} type="submit">
                  <Save size={16} aria-hidden="true" />
                  {isSavingOpening ? 'Saving...' : 'Save opening balances'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default DailyRegister;
