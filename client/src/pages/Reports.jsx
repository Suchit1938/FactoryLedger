import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useOptionalAuth } from '../auth/AuthContext';
import { reportApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { downloadCsvRows } from '../utils/billExport.js';
import { formatMoney as money } from '../utils/formatters.js';
import { isValidDateRange } from '../utils/validation.js';

const reportOptions = [
  { id: 'sales', label: 'Sales' },
  { id: 'purchases', label: 'Purchases', ownerOnly: true },
  { id: 'customerDues', label: 'Customer Dues' },
  { id: 'supplierDues', label: 'Supplier Dues', ownerOnly: true },
  { id: 'profit', label: 'Profit Balance', ownerOnly: true },
  { id: 'expenses', label: 'Expenses & Rent', ownerOnly: true },
  { id: 'stockMovements', label: 'Stock Movement' },
  { id: 'lowStock', label: 'Low Stock' },
  { id: 'productSales', label: 'Product Sales' },
];

function dateValue(date) {
  return date.toISOString().slice(0, 10);
}

function validateReportDateFields(from, to) {
  const errors = {};
  const fromDate = new Date(from);
  const toDate = new Date(to);

  if (!from || Number.isNaN(fromDate.getTime())) {
    errors.from = 'Select a valid from date';
  }

  if (!to || Number.isNaN(toDate.getTime())) {
    errors.to = 'Select a valid to date';
  }

  if (!errors.from && !errors.to && fromDate > toDate) {
    errors.to = 'To date must be after from date';
  }

  if (!errors.from && !errors.to && toDate.getTime() - fromDate.getTime() > 366 * 86400000) {
    errors.to = 'Date range cannot be longer than 366 days';
  }

  return errors;
}

function summaryItems(reportType, totals = {}) {
  if (reportType === 'sales') {
    return [
      ['Bills', totals.bills || 0],
      ['Total', money(totals.total)],
      ['Paid', money(totals.paid)],
      ['Due', money(totals.due)],
    ];
  }

  if (reportType === 'purchases') {
    return [
      ['Purchases', totals.activePurchases ?? totals.purchases ?? 0],
      ['Total', money(totals.total)],
      ['Paid', money(totals.paid)],
      ['Payable Due', money(totals.due)],
    ];
  }

  if (reportType === 'customerDues') {
    return [
      ['Customers', totals.customers || 0],
      ['Total due', money(totals.totalDue)],
    ];
  }

  if (reportType === 'supplierDues') {
    return [
      ['Suppliers', totals.suppliers || 0],
      ['Total payable', money(totals.totalDue)],
    ];
  }

  if (reportType === 'profit') {
    return [
      ['Sales Revenue', money(totals.salesAmount)],
      ['Est. Product Cost', money(totals.estimatedCost)],
      ['Gross Profit', money(totals.grossProfit)],
      ['Warehouse Rent', money(totals.warehouseRent)],
      ['Other Expenses', money(totals.otherExpenses)],
      ['Net Profit Balance', money(totals.netProfit)],
      ['Net Margin', `${Number(totals.netMarginPercent ?? totals.marginPercent ?? 0).toFixed(1)}%`],
    ];
  }

  if (reportType === 'expenses') {
    return [
      ['Entries', totals.count || 0],
      ['Total Expenses', money(totals.totalAmount)],
      ['Warehouse Rent', money(totals.warehouseRentTotal)],
      ['Other Overhead', money(totals.otherExpensesTotal)],
    ];
  }

  if (reportType === 'stockMovements') {
    return [['Movements', totals.movements || 0]];
  }

  if (reportType === 'lowStock') {
    return [['Products', totals.products || 0]];
  }

  return [
    ['Products', totals.products || 0],
    ['Quantity', totals.quantity || 0],
    ['Amount', money(totals.amount)],
  ];
}

function Reports() {
  const { user } = useOptionalAuth() || {};
  const isOwner = (user?.role || 'owner') === 'owner';
  const toast = useToast();
  const today = useMemo(() => new Date(), []);
  const [reportType, setReportType] = useState('sales');
  const [from, setFrom] = useState(dateValue(today));
  const [to, setTo] = useState(dateValue(today));
  const [touched, setTouched] = useState({});
  const [report, setReport] = useState({ totals: {}, rows: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const visibleReportOptions = useMemo(
    () => reportOptions.filter((option) => isOwner || !option.ownerOnly),
    [isOwner]
  );

  const usesDateRange = ['sales', 'purchases', 'profit', 'expenses', 'stockMovements', 'productSales'].includes(
    reportType
  );
  const dateFieldErrors = validateReportDateFields(from, to);

  useEffect(() => {
    async function loadReport() {
      setIsLoading(true);
      setError('');

      try {
        if (usesDateRange && !isValidDateRange(from, to)) {
          throw Object.assign(new Error('Date range must be valid and no longer than 366 days'), {
            response: { data: { message: 'Date range must be valid and no longer than 366 days' } },
          });
        }

        const params = usesDateRange ? { from, to } : {};
        const response = await reportApi[reportType](params);
        setReport(response);
      } catch (apiError) {
        const message = apiError.response?.data?.message || 'Unable to load report';
        setError(message);
        toast.error(message);
      } finally {
        setIsLoading(false);
      }
    }

    loadReport();
  }, [from, reportType, to, usesDateRange]);

  const activeLabel = reportOptions.find((option) => option.id === reportType)?.label || 'Report';
  const csvName = `factoryledger-${reportType}-${dateValue(new Date())}.csv`;

  return (
    <section className="page reports-page">
      <header className="page-header">
        <div>
          <span>Reports</span>
          <h1>Factory reports</h1>
        </div>
        <div className="report-actions">
          <button className="secondary-button btn-with-icon" type="button" onClick={() => {
            toast.info('Opening print dialog for this report.');
            window.print();
          }}>
            <Printer size={16} aria-hidden="true" />
            Print / PDF
          </button>
          <button className="btn-with-icon" type="button" onClick={() => {
            if (!report.rows.length) {
              toast.warning('No report rows available to export.');
              return;
            }

            downloadCsvRows(csvName, report.rows);
            toast.success('CSV export started.');
          }}>
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </header>

      <section className="report-tabs" aria-label="Report type">
        {visibleReportOptions.map((option) => (
          <button
            className={reportType === option.id ? 'active' : ''}
            key={option.id}
            type="button"
            onClick={() => {
              if (option.id !== reportType) {
                setIsLoading(true);
                setReport({ totals: {}, rows: [] });
                setReportType(option.id);
              }
            }}
          >
            {option.label}
          </button>
        ))}
      </section>

      {usesDateRange ? (
        <section className="toolbar-panel report-toolbar">
          <label>
            From
            <input
              onBlur={() => setTouched((current) => ({ ...current, from: true }))}
              onChange={(event) => {
                setTouched((current) => ({ ...current, from: true }));
                setFrom(event.target.value);
              }}
              required
              type="date"
              value={from}
              {...fieldProps(touchedError(dateFieldErrors, touched, 'from'), 'report-from-date-error')}
            />
            <FieldError id="report-from-date-error" message={touchedError(dateFieldErrors, touched, 'from')} />
          </label>
          <label>
            To
            <input
              onBlur={() => setTouched((current) => ({ ...current, to: true }))}
              onChange={(event) => {
                setTouched((current) => ({ ...current, to: true }));
                setTo(event.target.value);
              }}
              required
              type="date"
              value={to}
              {...fieldProps(touchedError(dateFieldErrors, touched, 'to'), 'report-to-date-error')}
            />
            <FieldError id="report-to-date-error" message={touchedError(dateFieldErrors, touched, 'to')} />
          </label>
        </section>
      ) : null}

      {error ? <p className="form-error">{error}</p> : null}

      <section className="metric-grid report-summary">
        {summaryItems(reportType, report.totals).map(([label, value]) => (
          <article className="metric-card" key={label}>
            <span>{label}</span>
            <strong>{isLoading ? '...' : value}</strong>
          </article>
        ))}
      </section>

      {!isLoading && report.rows.length > 0 ? <ReportVisualPanel reportType={reportType} rows={report.rows} /> : null}

      <section className="workspace-panel report-print-area">
        <div className="table-header-row">
          <h2>{activeLabel}</h2>
          <span>{report.rows.length} rows</span>
        </div>

        {reportType === 'profit' && !isLoading && report.totals?.productsWithoutCost > 0 ? (
          <p className="table-subtext" style={{ marginBottom: '12px' }}>
            {report.totals.productsWithoutCost} sold product{report.totals.productsWithoutCost === 1 ? '' : 's'} have no
            purchase or stock-in buying rate recorded yet and are excluded from Estimated Cost &amp; Profit totals.
          </p>
        ) : null}

        {reportType === 'profit' && !isLoading && report.expenseBreakdown?.length > 0 ? (
          <div className="quick-actions" style={{ marginBottom: '12px' }}>
            {report.expenseBreakdown.map((item) => (
              <span className="status-pill muted" key={item.category}>
                {item.label}: {money(item.amount)}
              </span>
            ))}
          </div>
        ) : null}

        {isLoading ? (
          <p className="empty-copy">Loading report...</p>
        ) : report.rows.length === 0 ? (
          <div className="empty-state">
            <strong>No data found</strong>
            <p>Try another report or date range.</p>
          </div>
        ) : (
          <ReportTable reportType={reportType} rows={report.rows} />
        )}
      </section>
    </section>
  );
}

function shortenChartLabel(value, maxLen = 18) {
  const text = String(value || '').trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;
}

function ReportVisualPanel({ reportType, rows = [] }) {
  if (reportType === 'stockMovements' || rows.length === 0) {
    return null;
  }

  let title = '';
  let subtitle = '';
  let data = [];
  let series = [];
  let isCurrency = true;
  let colorByPoint = false;

  if (reportType === 'sales' || reportType === 'purchases') {
    const isPurchase = reportType === 'purchases';
    const grouped = new Map();
    for (const row of rows) {
      if (row.status === 'cancelled') continue;
      const party = (isPurchase ? row.supplierNameSnapshot : row.customerNameSnapshot) || 'Party';
      const entry = grouped.get(party) || { label: shortenChartLabel(party), paid: 0, due: 0, total: 0 };
      entry.paid += Number(row.paidAmount || 0);
      entry.due += Number(row.dueAmount || 0);
      entry.total += Number(row.total || 0);
      grouped.set(party, entry);
    }
    data = Array.from(grouped.values()).sort((a, b) => b.total - a.total).slice(0, 6);
    if (data.length === 0) return null;
    title = isPurchase ? 'Top Suppliers (Paid vs Due)' : 'Top Customers (Collected vs Due)';
    subtitle = 'Active entries in selected date range';
    series = [
      { dataKey: 'paid', name: 'Paid', color: 'var(--success)' },
      { dataKey: 'due', name: 'Due', color: 'var(--warning)' },
    ];
  } else if (reportType === 'customerDues' || reportType === 'supplierDues') {
    title = reportType === 'supplierDues' ? 'Highest Supplier Payables' : 'Highest Customer Receivables';
    subtitle = 'Top pending balances';
    data = [...rows]
      .sort((a, b) => Number(b.currentDue || 0) - Number(a.currentDue || 0))
      .slice(0, 6)
      .map((row) => ({ label: shortenChartLabel(row.name), currentDue: Number(row.currentDue || 0) }));
    series = [{ dataKey: 'currentDue', name: 'Current Due', color: 'var(--danger)' }];
  } else if (reportType === 'profit') {
    title = 'Product Profit Comparison';
    subtitle = 'Sales revenue vs estimated cost & gross profit';
    data = rows.slice(0, 6).map((row) => ({
      label: shortenChartLabel(row.productName),
      salesAmount: Number(row.salesAmount || 0),
      estimatedCost: Number(row.estimatedCost || 0),
      grossProfit: Number(row.grossProfit || 0),
    }));
    series = [
      { dataKey: 'salesAmount', name: 'Sales', color: 'var(--primary)' },
      { dataKey: 'estimatedCost', name: 'Est. Cost', color: 'var(--warning)' },
      { dataKey: 'grossProfit', name: 'Gross Profit', color: 'var(--success)' },
    ];
  } else if (reportType === 'expenses') {
    const grouped = new Map();
    for (const row of rows) {
      const cat = row.categoryLabel || 'Other';
      const entry = grouped.get(cat) || { label: shortenChartLabel(cat), amount: 0 };
      entry.amount += Number(row.amount || 0);
      grouped.set(cat, entry);
    }
    data = Array.from(grouped.values()).sort((a, b) => b.amount - a.amount);
    title = 'Expenses by Category';
    subtitle = 'Total spend per overhead category';
    series = [{ dataKey: 'amount', name: 'Amount' }];
    colorByPoint = true;
  } else if (reportType === 'lowStock') {
    title = 'Low Stock vs Threshold';
    subtitle = 'Cartons on hand compared to reorder level';
    isCurrency = false;
    data = rows.slice(0, 8).map((row) => ({
      label: shortenChartLabel(row.displayName),
      currentStock: Number(row.currentStock || 0),
      threshold: Number(row.lowStockThreshold || 0),
    }));
    series = [
      { dataKey: 'currentStock', name: 'Current Stock', color: 'var(--danger)' },
      { dataKey: 'threshold', name: 'Threshold', color: 'var(--primary)' },
    ];
  } else if (reportType === 'productSales') {
    title = 'Top Selling Products';
    subtitle = 'Revenue by product in selected date range';
    data = [...rows]
      .sort((a, b) => Number(b.amount || 0) - Number(a.amount || 0))
      .slice(0, 7)
      .map((row) => ({ label: shortenChartLabel(row.productName), amount: Number(row.amount || 0) }));
    series = [{ dataKey: 'amount', name: 'Sales Amount', color: 'var(--primary)' }];
  }

  if (data.length === 0) {
    return null;
  }

  return (
    <section className="workspace-panel chart-panel print-hidden">
      <div className="table-header-row">
        <div>
          <h2>{title}</h2>
          <p className="table-subtext">{subtitle}</p>
        </div>
      </div>
      <InsightBarChart
        data={data}
        series={series}
        isCurrency={isCurrency}
        colorByPoint={colorByPoint}
        heightClass="chart-box-medium"
      />
    </section>
  );
}

function ReportTable({ reportType, rows }) {
  if (reportType === 'sales') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Bill</th>
              <th>Customer</th>
              <th>Total</th>
              <th>Paid</th>
              <th>Due</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label="Bill">{row.billNumber}</td>
                <td data-label="Customer">
                  <strong>{row.customerNameSnapshot}</strong>
                  <p className="table-subtext">{row.customerPhoneSnapshot}</p>
                </td>
                <td data-label="Total">{money(row.total)}</td>
                <td data-label="Paid">{money(row.paidAmount)}</td>
                <td data-label="Due" className={row.dueAmount > 0 ? 'amount-due' : ''}>{money(row.dueAmount)}</td>
                <td data-label="Status">{row.status}</td>
                <td data-label="Date">{new Date(row.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'purchases') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Purchase</th>
              <th>Supplier</th>
              <th>Total</th>
              <th>Paid</th>
              <th>Due</th>
              <th>Status</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label="Purchase">
                  <strong>{row.purchaseNumber}</strong>
                  {row.supplierBillNumber ? <p className="table-subtext">Ref: {row.supplierBillNumber}</p> : null}
                </td>
                <td data-label="Supplier">
                  <strong>{row.supplierNameSnapshot}</strong>
                  <p className="table-subtext">{row.supplierPhoneSnapshot || '-'}</p>
                </td>
                <td data-label="Total">{money(row.total)}</td>
                <td data-label="Paid">{money(row.paidAmount)}</td>
                <td data-label="Due" className={row.dueAmount > 0 ? 'amount-due' : ''}>{money(row.dueAmount)}</td>
                <td data-label="Status">{row.status}</td>
                <td data-label="Date">{new Date(row.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'customerDues' || reportType === 'supplierDues') {
    const partyLabel = reportType === 'supplierDues' ? 'Supplier' : 'Customer';
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>{partyLabel}</th>
              <th>Phone</th>
              <th>Opening Due</th>
              <th>Current Due</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label={partyLabel}>{row.name}</td>
                <td data-label="Phone">{row.phone || '-'}</td>
                <td data-label="Opening Due">{money(row.openingDue)}</td>
                <td data-label="Current Due" className="amount-due">{money(row.currentDue)}</td>
                <td data-label="Status">{row.isActive ? 'Active' : 'Inactive'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'profit') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Qty Sold (Ctns)</th>
              <th>Sales</th>
              <th>Avg Cost / Ctn</th>
              <th>Est. Cost</th>
              <th>Gross Profit</th>
              <th>Margin</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.product || row.id || index}>
                <td data-label="Product">
                  <strong>{row.productName}</strong>
                  <p className="table-subtext">
                    {row.billCount} bill{row.billCount === 1 ? '' : 's'}
                    {row.costSource === 'stock-in' ? ' · Cost from stock-in' : ''}
                  </p>
                </td>
                <td data-label="Qty Sold (Ctns)">{row.quantity}</td>
                <td data-label="Sales">{money(row.salesAmount)}</td>
                <td data-label="Avg Cost / Ctn">{row.avgCostPerCarton != null ? money(row.avgCostPerCarton) : 'No cost data'}</td>
                <td data-label="Est. Cost">{row.estimatedCost != null ? money(row.estimatedCost) : '-'}</td>
                <td data-label="Gross Profit" className={row.grossProfit != null && row.grossProfit < 0 ? 'amount-due' : ''}>
                  {row.grossProfit != null ? money(row.grossProfit) : '-'}
                </td>
                <td data-label="Margin">{row.marginPercent != null ? `${Number(row.marginPercent).toFixed(1)}%` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'expenses') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Expense</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Method</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label="Expense">
                  <strong>{row.title}</strong>
                  {row.note ? <p className="table-subtext">{row.note}</p> : null}
                </td>
                <td data-label="Category">{row.categoryLabel}</td>
                <td data-label="Amount"><strong>{money(row.amount)}</strong></td>
                <td data-label="Method" className="text-capitalize">{row.method}</td>
                <td data-label="Date">{new Date(row.expenseDate).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'stockMovements') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Type</th>
              <th>Qty</th>
              <th>Previous</th>
              <th>New</th>
              <th>Reason</th>
              <th>Party</th>
              <th>Buying Rate</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label="Product">{row.productName}</td>
                <td data-label="Type">{row.type}</td>
                <td data-label="Qty">{row.quantity}</td>
                <td data-label="Previous">{row.previousStock}</td>
                <td data-label="New">{row.newStock}</td>
                <td data-label="Reason">{row.reason}</td>
                <td data-label="Party">{row.partyName || '-'}</td>
                <td data-label="Buying Rate">
                  {row.buyingRate != null
                    ? `${money(row.buyingRate)}${row.buyingRateMode ? ` / ${row.buyingRateMode}` : ''}`
                    : '-'}
                </td>
                <td data-label="Date">{new Date(row.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'lowStock') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Current Stock</th>
              <th>Threshold</th>
              <th>Rate</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label="Product">{row.displayName}</td>
                <td data-label="Current Stock" className="amount-due">{row.currentStock}</td>
                <td data-label="Threshold">{row.lowStockThreshold}</td>
                <td data-label="Rate">{money(row.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="table-shell">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Unit</th>
            <th>Qty Sold</th>
            <th>Amount</th>
            <th>Bills</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.product}-${row.unit}`}>
              <td data-label="Product">{row.productName}</td>
              <td data-label="Unit">{row.unit}</td>
              <td data-label="Qty Sold">{row.quantity}</td>
              <td data-label="Amount">{money(row.amount)}</td>
              <td data-label="Bills">{row.billCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Reports;
