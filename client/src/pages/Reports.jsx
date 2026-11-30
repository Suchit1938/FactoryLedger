import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { reportApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatMoney as money } from '../utils/formatters.js';
import { isValidDateRange } from '../utils/validation.js';

const reportOptions = [
  { id: 'sales', label: 'Sales' },
  { id: 'customerDues', label: 'Customer Dues' },
  { id: 'stockMovements', label: 'Stock Movement' },
  { id: 'lowStock', label: 'Low Stock' },
  { id: 'productSales', label: 'Product Sales' },
];

function dateValue(date) {
  return date.toISOString().slice(0, 10);
}

function downloadCsv(filename, rows) {
  if (!rows.length) {
    return;
  }

  const headers = Object.keys(rows[0]);
  const escapeCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const csv = [headers.join(','), ...rows.map((row) => headers.map((header) => escapeCell(row[header])).join(','))].join(
    '\n'
  );
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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

  if (reportType === 'customerDues') {
    return [
      ['Customers', totals.customers || 0],
      ['Total due', money(totals.totalDue)],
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
  const toast = useToast();
  const today = useMemo(() => new Date(), []);
  const [reportType, setReportType] = useState('sales');
  const [from, setFrom] = useState(dateValue(today));
  const [to, setTo] = useState(dateValue(today));
  const [touched, setTouched] = useState({});
  const [report, setReport] = useState({ totals: {}, rows: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const usesDateRange = ['sales', 'stockMovements', 'productSales'].includes(reportType);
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

            downloadCsv(csvName, report.rows);
            toast.success('CSV export started.');
          }}>
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </header>

      <section className="report-tabs" aria-label="Report type">
        {reportOptions.map((option) => (
          <button
            className={reportType === option.id ? 'active' : ''}
            key={option.id}
            type="button"
            onClick={() => setReportType(option.id)}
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

      <section className="workspace-panel report-print-area">
        <div className="table-header-row">
          <h2>{activeLabel}</h2>
          <span>{report.rows.length} rows</span>
        </div>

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
                <td>{row.billNumber}</td>
                <td>
                  <strong>{row.customerNameSnapshot}</strong>
                  <p className="table-subtext">{row.customerPhoneSnapshot}</p>
                </td>
                <td>{money(row.total)}</td>
                <td>{money(row.paidAmount)}</td>
                <td className={row.dueAmount > 0 ? 'amount-due' : ''}>{money(row.dueAmount)}</td>
                <td>{row.status}</td>
                <td>{new Date(row.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (reportType === 'customerDues') {
    return (
      <div className="table-shell">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th>Opening Due</th>
              <th>Current Due</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.name}</td>
                <td>{row.phone}</td>
                <td>{money(row.openingDue)}</td>
                <td className="amount-due">{money(row.currentDue)}</td>
                <td>{row.isActive ? 'Active' : 'Inactive'}</td>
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
                <td>{row.productName}</td>
                <td>{row.type}</td>
                <td>{row.quantity}</td>
                <td>{row.previousStock}</td>
                <td>{row.newStock}</td>
                <td>{row.reason}</td>
                <td>{row.partyName || '-'}</td>
                <td>
                  {row.buyingRate != null
                    ? `${money(row.buyingRate)}${row.buyingRateMode ? ` / ${row.buyingRateMode}` : ''}`
                    : '-'}
                </td>
                <td>{new Date(row.createdAt).toLocaleDateString()}</td>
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
                <td>{row.displayName}</td>
                <td className="amount-due">{row.currentStock}</td>
                <td>{row.lowStockThreshold}</td>
                <td>{money(row.rate)}</td>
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
              <td>{row.productName}</td>
              <td>{row.unit}</td>
              <td>{row.quantity}</td>
              <td>{money(row.amount)}</td>
              <td>{row.billCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default Reports;
