import React, { useEffect, useMemo, useState } from 'react';
import { Eye, RotateCcw, XCircle } from 'lucide-react';
import { useOptionalAuth } from '../auth/AuthContext';
import { billApi } from '../services/api';
import BillDetailModal from '../components/BillDetailModal.jsx';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatMoney as money, roundMoney } from '../utils/formatters.js';

function BillHistory() {
  const { user } = useOptionalAuth() || {};
  const isOwner = (user?.role || 'owner') === 'owner';
  const toast = useToast();
  const [bills, setBills] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedBill, setSelectedBill] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadBills() {
    setIsLoading(true);
    setError('');
    try {
      const response = await billApi.list({ search, status, from, to });
      setBills(response.bills);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load bills';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      await loadBills();
    }, 250);

    return () => window.clearTimeout(timer);
  }, [search, status, from, to]);

  async function openBill(bill) {
    setError('');
    setCancelReason('');
    try {
      const response = await billApi.get(bill.id);
      setSelectedBill(response.bill);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to open bill';
      setError(message);
      toast.error(message);
    }
  }

  async function handleCancelBill() {
    if (!selectedBill || isCancelling) {
      return;
    }

    if (!cancelReason.trim()) {
      toast.warning('Cancel reason is required.');
      return;
    }

    setIsCancelling(true);
    setError('');

    try {
      const response = await billApi.cancel(selectedBill.id, { reason: cancelReason });
      setSelectedBill(response.bill);
      toast.success(`${selectedBill.billNumber} cancelled and stock returned.`);
      await loadBills();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to cancel bill';
      setError(message);
      toast.error(message);
    } finally {
      setIsCancelling(false);
    }
  }

  const summary = useMemo(() => {
    const activeBills = bills.filter((bill) => bill.status !== 'cancelled');
    const statusBuckets = [
      { label: 'Paid', amount: 0, count: 0, color: 'var(--success)' },
      { label: 'Partly Paid', amount: 0, count: 0, color: 'var(--warning)' },
      { label: 'Unpaid', amount: 0, count: 0, color: 'var(--danger)' },
    ];
    for (const bill of activeBills) {
      const target =
        bill.status === 'paid' ? statusBuckets[0] : bill.status === 'partial' ? statusBuckets[1] : statusBuckets[2];
      target.amount = roundMoney(target.amount + Number(bill.total || 0));
      target.count += 1;
    }
    return {
      count: bills.length,
      totalBilled: roundMoney(activeBills.reduce((sum, bill) => sum + Number(bill.total || 0), 0)),
      totalCollected: roundMoney(activeBills.reduce((sum, bill) => sum + Number(bill.paidAmount || 0), 0)),
      totalDue: roundMoney(activeBills.reduce((sum, bill) => sum + Number(bill.dueAmount || 0), 0)),
      statusBuckets: statusBuckets.filter((b) => b.count > 0),
    };
  }, [bills]);

  const hasModal = Boolean(selectedBill);

  return (
    <section className="page">
      <header className={`page-header${hasModal ? ' print-hidden' : ''}`}>
        <div>
          <span>Bill History</span>
          <h1>Saved bills</h1>
        </div>
      </header>

      <section className={`metric-grid${hasModal ? ' print-hidden' : ''}`}>
        <article className="metric-card">
          <span>Bills shown</span>
          <strong>{summary.count}</strong>
        </article>
        <article className="metric-card">
          <span>Total billed</span>
          <strong>{money(summary.totalBilled)}</strong>
        </article>
        <article className="metric-card">
          <span>Total collected</span>
          <strong>{money(summary.totalCollected)}</strong>
        </article>
        <article className="metric-card">
          <span>Pending due</span>
          <strong className={summary.totalDue > 0 ? 'amount-due' : ''}>{money(summary.totalDue)}</strong>
        </article>
      </section>

      <section className={`toolbar-panel bill-filter-toolbar${hasModal ? ' print-hidden' : ''}`}>
        <label>
          Search bills
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search bills by number or customer"
            value={search}
          />
        </label>
        <label>
          Status
          <select onChange={(event) => setStatus(event.target.value)} value={status}>
            <option value="">All bills</option>
            <option value="due">Due bills</option>
            <option value="paid">Paid</option>
            <option value="partial">Partly paid</option>
            <option value="unpaid">Unpaid</option>
            <option value="cancelled">Cancelled</option>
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
        <button className="secondary-button btn-with-icon" type="button" onClick={() => {
          setSearch('');
          setStatus('');
          setFrom('');
          setTo('');
        }}>
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
      </section>

      {error ? <p className={`form-error${hasModal ? ' print-hidden' : ''}`}>{error}</p> : null}

      {!isLoading && summary.statusBuckets.length > 0 ? (
        <section className={`workspace-panel chart-panel${hasModal ? ' print-hidden' : ''}`}>
          <div className="table-header-row">
            <div>
              <h2>Bill Payment Status</h2>
              <p className="table-subtext">Active bill value grouped by settlement status</p>
            </div>
            <div className="pill-summary-row">
              {summary.statusBuckets.map((bucket) => (
                <span className="status-pill muted" key={bucket.label}>
                  {bucket.label}: {bucket.count} ({money(bucket.amount)})
                </span>
              ))}
            </div>
          </div>
          <InsightBarChart
            data={summary.statusBuckets}
            series={[{ dataKey: 'amount', name: 'Billed Amount' }]}
            colorByPoint
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

      <section className={`workspace-panel${hasModal ? ' print-hidden' : ''}`}>
        <div className="table-header-row">
          <h2>Recent bills</h2>
          <span>{bills.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading bills...</p>
        ) : bills.length === 0 ? (
          <div className="empty-state">
            <strong>{search ? 'No matching bills' : 'No bills yet'}</strong>
            <p>{search ? 'Try a different bill number or customer.' : 'Saved bills will appear here.'}</p>
          </div>
        ) : (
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
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((bill) => (
                    <tr key={bill.id}>
                    <td data-label="Bill">{bill.billNumber}</td>
                    <td data-label="Customer">
                      <strong>{bill.customerNameSnapshot}</strong>
                      <p className="table-subtext">{bill.customerPhoneSnapshot}</p>
                    </td>
                    <td data-label="Total">{money(bill.total)}</td>
                    <td data-label="Paid">{money(bill.paidAmount)}</td>
                    <td data-label="Due" className={bill.dueAmount > 0 ? 'amount-due' : ''}>{money(bill.dueAmount)}</td>
                    <td data-label="Status">
                      <span className={bill.status === 'paid' ? 'status-pill success' : bill.status === 'cancelled' ? 'status-pill danger' : 'status-pill warning'}>
                        {bill.status}
                      </span>
                    </td>
                    <td data-label="Date">{new Date(bill.createdAt).toLocaleDateString()}</td>
                    <td data-label="Action">
                      <button
                        className="action-icon-btn secondary-button"
                        type="button"
                        onClick={() => openBill(bill)}
                        aria-label="View"
                        title="View bill"
                      >
                        <Eye size={16} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <BillDetailModal
        bill={selectedBill}
        onClose={() => setSelectedBill(null)}
        extraActions={
          isOwner && selectedBill?.status !== 'cancelled' && selectedBill?.paidAmount === 0 ? (
            <button
              className="btn-danger-soft btn-with-icon"
              disabled={isCancelling}
              type="button"
              onClick={handleCancelBill}
            >
              <XCircle size={16} aria-hidden="true" />
              {isCancelling ? 'Cancelling...' : 'Cancel bill'}
            </button>
          ) : null
        }
        beforeSlip={
          isOwner && selectedBill?.status !== 'cancelled' && selectedBill?.paidAmount === 0 ? (
            <label className="cancel-reason-field">
              Cancel reason
              <textarea
                maxLength="500"
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="Required before cancelling this bill"
                rows="2"
                value={cancelReason}
              />
            </label>
          ) : null
        }
      />
    </section>
  );
}

export default BillHistory;
