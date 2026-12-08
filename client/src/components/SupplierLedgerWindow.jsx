import React from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { formatDate, formatMoney, formatPaymentAllocations, formatRate } from '../utils/formatters.js';

function SupplierLedgerWindow({ supplier, purchases, payments, isLoading, onClose, onEdit }) {
  useEscapeKey(onClose);

  return (
    <section className="workspace-panel customer-detail-window">
      <div className="detail-header">
        <div>
          <span className="detail-eyebrow">Supplier ledger</span>
          <span className={supplier.isActive ? 'status-pill success' : 'status-pill muted'}>
            {supplier.isActive ? 'Active' : 'Inactive'}
          </span>
          <h2>{supplier.name}</h2>
          <p>{supplier.phone || 'No phone'} {supplier.address ? `· ${supplier.address}` : ''}</p>
        </div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Close" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="customer-ledger-summary">
        <div>
          <span>Payable due</span>
          <strong className={supplier.currentDue > 0 ? 'amount-due' : ''}>{formatMoney(supplier.currentDue)}</strong>
        </div>
        <div>
          <span>Opening due</span>
          <strong>{formatMoney(supplier.openingDue)}</strong>
        </div>
        <div>
          <span>Purchases</span>
          <strong>{purchases.length}</strong>
        </div>
      </div>

      <div className="quick-actions">
        <Link className="btn-link" to="/new-purchase">
          New purchase
        </Link>
        <Link className="btn-link secondary-button" to={`/supplier-payments?supplier=${supplier.id}`}>
          Record payment
        </Link>
        <button className="secondary-button" type="button" onClick={() => onEdit(supplier)}>
          Edit supplier
        </button>
      </div>

      {supplier.buyingRates?.length ? (
        <div className="ledger-section">
          <div className="table-header-row">
            <h2>Saved buying rates</h2>
            <span>{supplier.buyingRates.length}</span>
          </div>
          <div className="table-shell customer-ledger-table-shell">
            <table className="customer-ledger-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Rate</th>
                  <th>Unit</th>
                </tr>
              </thead>
              <tbody>
                {supplier.buyingRates.map((entry) => (
                  <tr key={`${entry.product}-${entry.rateMode}`}>
                    <td>{entry.productNameSnapshot || 'Product'}</td>
                    <td>{formatRate(entry.rate)}</td>
                    <td className="text-capitalize">per {entry.rateMode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="ledger-section">
        <div className="table-header-row">
          <h2>Recent purchases</h2>
          <span>{purchases.length}</span>
        </div>
        {isLoading ? (
          <p className="empty-copy">Loading supplier history...</p>
        ) : purchases.length === 0 ? (
          <p className="empty-copy">No purchases recorded for this supplier yet.</p>
        ) : (
          <div className="table-shell customer-ledger-table-shell">
            <table className="customer-ledger-table">
              <thead>
                <tr>
                  <th>Purchase</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((purchase) => (
                  <tr key={purchase.id}>
                    <td>
                      <strong>{purchase.purchaseNumber}</strong>
                      {purchase.supplierBillNumber ? (
                        <p className="table-subtext">Ref: {purchase.supplierBillNumber}</p>
                      ) : null}
                    </td>
                    <td>{formatDate(purchase.createdAt)}</td>
                    <td>{formatMoney(purchase.total)}</td>
                    <td>{formatMoney(purchase.paidAmount)}</td>
                    <td className={purchase.dueAmount > 0 ? 'amount-due' : ''}>{formatMoney(purchase.dueAmount)}</td>
                    <td className="text-capitalize">{purchase.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="ledger-section">
        <div className="table-header-row">
          <h2>Payments paid</h2>
          <span>{payments.length}</span>
        </div>
        {payments.length === 0 ? (
          <p className="empty-copy">No payments recorded for this supplier yet.</p>
        ) : (
          <div className="table-shell customer-ledger-table-shell">
            <table className="customer-ledger-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Applied to</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{formatDate(payment.createdAt)}</td>
                    <td>
                      {formatMoney(payment.amount)}
                      {Number(payment.discountAmount || 0) > 0 ? (
                        <p className="table-subtext">Discount: {formatMoney(payment.discountAmount)}</p>
                      ) : null}
                      {payment.status === 'reversed' ? <span className="status-pill danger">reversed</span> : null}
                    </td>
                    <td className="text-capitalize">{payment.method}</td>
                    <td>{formatPaymentAllocations(payment, 'purchaseNumberSnapshot')}</td>
                    <td>{payment.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

export default SupplierLedgerWindow;
