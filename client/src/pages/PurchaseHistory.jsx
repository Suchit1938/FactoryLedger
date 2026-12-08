import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, PackagePlus, RotateCcw, XCircle } from 'lucide-react';
import { purchaseApi, settingsApi } from '../services/api';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import PurchaseDetailModal from '../components/PurchaseDetailModal.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatDate, formatMoney as money, roundMoney } from '../utils/formatters.js';

function PurchaseHistory() {
  const toast = useToast();
  const [purchases, setPurchases] = useState([]);
  const [companyName, setCompanyName] = useState('FactoryLedger');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadPurchases() {
    setIsLoading(true);
    setError('');
    try {
      const response = await purchaseApi.list({ search, status, from, to });
      setPurchases(response.purchases);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load purchases';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(loadPurchases, 250);
    return () => window.clearTimeout(timer);
  }, [search, status, from, to]);

  useEffect(() => {
    let active = true;
    Promise.resolve(settingsApi.get())
      .then((response) => {
        if (active && response?.settings?.companyName) {
          setCompanyName(response.settings.companyName);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    const activePurchases = purchases.filter((purchase) => purchase.status !== 'cancelled');
    const statusBuckets = [
      { label: 'Paid', amount: 0, count: 0, color: 'var(--success)' },
      { label: 'Partly Paid', amount: 0, count: 0, color: 'var(--warning)' },
      { label: 'Unpaid', amount: 0, count: 0, color: 'var(--danger)' },
    ];
    for (const purchase of activePurchases) {
      const target =
        purchase.status === 'paid'
          ? statusBuckets[0]
          : purchase.status === 'partial'
            ? statusBuckets[1]
            : statusBuckets[2];
      target.amount = roundMoney(target.amount + Number(purchase.total || 0));
      target.count += 1;
    }
    return {
      count: purchases.length,
      totalAmount: roundMoney(activePurchases.reduce((sum, item) => sum + Number(item.total || 0), 0)),
      totalPaid: roundMoney(activePurchases.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0)),
      totalDue: roundMoney(activePurchases.reduce((sum, item) => sum + Number(item.dueAmount || 0), 0)),
      statusBuckets: statusBuckets.filter((b) => b.count > 0),
    };
  }, [purchases]);

  async function openPurchase(purchase) {
    setError('');
    setCancelReason('');
    try {
      const response = await purchaseApi.get(purchase.id);
      setSelectedPurchase(response.purchase);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to open purchase';
      setError(message);
      toast.error(message);
    }
  }

  async function handleCancelPurchase() {
    if (!selectedPurchase || isCancelling) {
      return;
    }

    if (!cancelReason.trim()) {
      toast.warning('Cancel reason is required.');
      return;
    }

    setIsCancelling(true);
    setError('');
    try {
      const response = await purchaseApi.cancel(selectedPurchase.id, { reason: cancelReason });
      setSelectedPurchase(response.purchase);
      toast.success(`${selectedPurchase.purchaseNumber} cancelled and stock reversed.`);
      await loadPurchases();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to cancel purchase';
      setError(message);
      toast.error(message);
    } finally {
      setIsCancelling(false);
    }
  }

  const hasModal = Boolean(selectedPurchase);

  return (
    <section className="page">
      <header className={`page-header${hasModal ? ' print-hidden' : ''}`}>
        <div>
          <span>Purchase History</span>
          <h1>Saved purchases</h1>
        </div>
        <Link className="btn-link btn-with-icon" to="/new-purchase">
          <PackagePlus size={16} aria-hidden="true" />
          New purchase
        </Link>
      </header>

      <section className={`metric-grid${hasModal ? ' print-hidden' : ''}`}>
        <article className="metric-card">
          <span>Purchases shown</span>
          <strong>{summary.count}</strong>
        </article>
        <article className="metric-card">
          <span>Total billed</span>
          <strong>{money(summary.totalAmount)}</strong>
        </article>
        <article className="metric-card">
          <span>Total paid</span>
          <strong>{money(summary.totalPaid)}</strong>
        </article>
        <article className="metric-card">
          <span>Payable due</span>
          <strong className={summary.totalDue > 0 ? 'amount-due' : ''}>{money(summary.totalDue)}</strong>
        </article>
      </section>

      <section className={`toolbar-panel bill-filter-toolbar${hasModal ? ' print-hidden' : ''}`}>
        <label>
          Search purchases
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by number, party, or bill ref"
            value={search}
          />
        </label>
        <label>
          Status
          <select onChange={(event) => setStatus(event.target.value)} value={status}>
            <option value="">All purchases</option>
            <option value="due">Due purchases</option>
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
        <button
          className="secondary-button btn-with-icon"
          type="button"
          onClick={() => {
            setSearch('');
            setStatus('');
            setFrom('');
            setTo('');
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
      </section>

      {error ? <p className={`form-error${hasModal ? ' print-hidden' : ''}`}>{error}</p> : null}

      {!isLoading && summary.statusBuckets.length > 0 ? (
        <section className={`workspace-panel chart-panel${hasModal ? ' print-hidden' : ''}`}>
          <div className="table-header-row">
            <div>
              <h2>Purchase Payment Status</h2>
              <p className="table-subtext">Active purchase value grouped by settlement status</p>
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
            series={[{ dataKey: 'amount', name: 'Purchase Amount' }]}
            colorByPoint
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

      <section className={`workspace-panel${hasModal ? ' print-hidden' : ''}`}>
        <div className="table-header-row">
          <h2>Recent purchases</h2>
          <span>{purchases.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading purchases...</p>
        ) : purchases.length === 0 ? (
          <div className="empty-state">
            <strong>{search || status || from || to ? 'No matching purchases' : 'No purchases yet'}</strong>
            <p>
              {search || status || from || to
                ? 'Try a different purchase number, status, or supplier.'
                : 'Recorded stock purchases will appear here.'}
            </p>
          </div>
        ) : (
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
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td data-label="Purchase">
                      <button
                        className="table-link"
                        type="button"
                        onClick={() => openPurchase(purchase)}
                      >
                        {purchase.purchaseNumber}
                      </button>
                      {purchase.supplierBillNumber ? (
                        <p className="table-subtext">Ref: {purchase.supplierBillNumber}</p>
                      ) : null}
                    </td>
                    <td data-label="Supplier">
                      <strong>{purchase.supplierNameSnapshot}</strong>
                      <p className="table-subtext">{purchase.supplierPhoneSnapshot || 'No phone'}</p>
                    </td>
                    <td data-label="Total">{money(purchase.total)}</td>
                    <td data-label="Paid">{money(purchase.paidAmount)}</td>
                    <td data-label="Due" className={purchase.dueAmount > 0 ? 'amount-due' : ''}>
                      {money(purchase.dueAmount)}
                    </td>
                    <td data-label="Status">
                      <span
                        className={
                          purchase.status === 'paid'
                            ? 'status-pill success'
                            : purchase.status === 'cancelled'
                              ? 'status-pill danger'
                              : 'status-pill warning'
                        }
                      >
                        {purchase.status}
                      </span>
                    </td>
                    <td data-label="Date">{formatDate(purchase.createdAt)}</td>
                    <td data-label="Action">
                      <div className="row-actions">
                        <button
                          className="action-icon-btn secondary-button"
                          type="button"
                          onClick={() => openPurchase(purchase)}
                          aria-label={`View ${purchase.purchaseNumber}`}
                          title="View purchase"
                        >
                          <Eye size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <PurchaseDetailModal
        purchase={selectedPurchase}
        companyName={companyName}
        onClose={() => setSelectedPurchase(null)}
        extraActions={
          selectedPurchase?.status !== 'cancelled' && selectedPurchase?.paidAmount === 0 ? (
            <button
              className="btn-danger-soft btn-with-icon"
              disabled={isCancelling}
              type="button"
              onClick={handleCancelPurchase}
            >
              <XCircle size={16} aria-hidden="true" />
              {isCancelling ? 'Cancelling...' : 'Cancel purchase'}
            </button>
          ) : null
        }
        beforeSlip={
          selectedPurchase?.status !== 'cancelled' && selectedPurchase?.paidAmount === 0 ? (
            <label className="cancel-reason-field">
              Cancel reason
              <textarea
                maxLength="500"
                onChange={(event) => setCancelReason(event.target.value)}
                placeholder="Required before cancelling this purchase"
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

export default PurchaseHistory;
