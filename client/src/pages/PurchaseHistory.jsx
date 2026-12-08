import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, PackagePlus, Printer, RotateCcw, X, XCircle } from 'lucide-react';
import { purchaseApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import PurchaseSlip from '../components/PurchaseSlip.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatMoney as money } from '../utils/formatters.js';

function PurchaseHistory() {
  const toast = useToast();
  const [purchases, setPurchases] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEscapeKey(() => setSelectedPurchase(null), Boolean(selectedPurchase));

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

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Purchase History</span>
          <h1>Saved purchases</h1>
        </div>
        <Link className="btn-link btn-with-icon" to="/new-purchase">
          <PackagePlus size={16} aria-hidden="true" />
          New purchase
        </Link>
      </header>

      <section className="toolbar-panel bill-filter-toolbar">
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

      {error ? <p className="form-error">{error}</p> : null}

      <section className="workspace-panel">
        <div className="table-header-row">
          <h2>Recent purchases</h2>
          <span>{purchases.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading purchases...</p>
        ) : purchases.length === 0 ? (
          <div className="empty-state">
            <strong>{search ? 'No matching purchases' : 'No purchases yet'}</strong>
            <p>{search ? 'Try a different purchase number or supplier.' : 'Recorded stock purchases will appear here.'}</p>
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
                      <strong>{purchase.purchaseNumber}</strong>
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
                    <td data-label="Date">{new Date(purchase.createdAt).toLocaleDateString()}</td>
                    <td data-label="Action">
                      <button
                        className="action-icon-btn secondary-button"
                        type="button"
                        onClick={() => openPurchase(purchase)}
                        aria-label="View"
                        title="View purchase"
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

      {selectedPurchase ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">Purchase detail</span>
                  <h2>{selectedPurchase.purchaseNumber}</h2>
                  <p>{selectedPurchase.supplierNameSnapshot}</p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setSelectedPurchase(null)}
                  aria-label="Close"
                  title="Close"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="quick-actions">
                <button
                  className="btn-with-icon"
                  type="button"
                  onClick={() => {
                    toast.info('Opening print dialog for this purchase.');
                    window.print();
                  }}
                >
                  <Printer size={16} aria-hidden="true" />
                  Print / PDF
                </button>
                {selectedPurchase.status !== 'cancelled' && selectedPurchase.paidAmount === 0 ? (
                  <button
                    className="btn-danger-soft btn-with-icon"
                    disabled={isCancelling}
                    type="button"
                    onClick={handleCancelPurchase}
                  >
                    <XCircle size={16} aria-hidden="true" />
                    {isCancelling ? 'Cancelling...' : 'Cancel purchase'}
                  </button>
                ) : null}
              </div>

              {selectedPurchase.status !== 'cancelled' && selectedPurchase.paidAmount === 0 ? (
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
              ) : null}

              <PurchaseSlip purchase={selectedPurchase} />
            </section>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default PurchaseHistory;
