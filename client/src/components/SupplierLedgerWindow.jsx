import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, X } from 'lucide-react';
import { settingsApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import PartyStatementModal from './PartyStatementModal.jsx';
import PaymentReceiptViewer from './PaymentReceiptViewer.jsx';
import PurchaseDetailModal from './PurchaseDetailModal.jsx';
import { useToast } from './ToastProvider.jsx';
import { formatDate, formatMoney, formatPaymentAllocations, formatRate, roundMoney } from '../utils/formatters.js';

function SupplierLedgerWindow({
  supplier,
  purchases,
  payments,
  isLoading,
  onClose,
  onEdit,
  onViewPurchase,
}) {
  const toast = useToast();
  const [localSelectedPurchase, setLocalSelectedPurchase] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [companyName, setCompanyName] = useState('FactoryLedger');

  useEffect(() => {
    setLocalSelectedPurchase(null);
    setSelectedPayment(null);
    setIsStatementOpen(false);
  }, [supplier?.id]);

  useEffect(() => {
    if (!selectedPayment) {
      return undefined;
    }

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
  }, [selectedPayment]);

  useEscapeKey(
    onClose,
    Boolean(supplier && !localSelectedPurchase && !selectedPayment && !isStatementOpen)
  );
  useEscapeKey(() => setSelectedPayment(null), Boolean(selectedPayment));

  const summary = useMemo(() => {
    const activePurchases = purchases.filter((purchase) => purchase.status !== 'cancelled');
    const totalPurchased = roundMoney(
      activePurchases.reduce((sum, purchase) => sum + Number(purchase.total || 0), 0)
    );
    const totalPaid = roundMoney(
      activePurchases.reduce((sum, purchase) => sum + Number(purchase.paidAmount || 0), 0)
    );

    return {
      totalPurchased,
      totalPaid,
      purchaseCount: purchases.length,
    };
  }, [purchases]);

  function openPurchaseDetail(purchase) {
    if (onViewPurchase) {
      onViewPurchase(purchase);
      return;
    }
    setLocalSelectedPurchase(purchase);
  }

  return (
    <section className="workspace-panel detail-panel">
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
          <span>Total purchased</span>
          <strong>{formatMoney(summary.totalPurchased)}</strong>
        </div>
        <div>
          <span>Total paid</span>
          <strong>{formatMoney(summary.totalPaid)}</strong>
        </div>
        <div>
          <span>Opening due</span>
          <strong>{formatMoney(supplier.openingDue)}</strong>
        </div>
      </div>

      <div className="quick-actions">
        <Link className="btn-link" to={`/new-purchase?supplier=${supplier.id}`}>
          New purchase
        </Link>
        <Link className="btn-link secondary-button" to={`/supplier-payments?supplier=${supplier.id}`}>
          Record payment
        </Link>
        <button
          className="secondary-button btn-with-icon"
          type="button"
          onClick={() => setIsStatementOpen(true)}
        >
          <FileText size={16} aria-hidden="true" />
          Statement
        </button>
        <button
          type="button"
          onClick={() => {
            toast.info('Opening print dialog for this supplier ledger.');
            window.print();
          }}
        >
          Print ledger
        </button>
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
                {supplier.buyingRates.map((entry, index) => (
                  <tr key={`${entry.product}-${entry.rateMode}-${index}`}>
                    <td data-label="Product">{entry.productNameSnapshot || 'Product'}</td>
                    <td data-label="Rate">{formatRate(entry.rate)}</td>
                    <td data-label="Unit" className="text-capitalize">per {entry.rateMode}</td>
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
          <span>{isLoading ? 'Loading' : `${purchases.length} purchases`}</span>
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
                        onClick={() => openPurchaseDetail(purchase)}
                      >
                        {purchase.purchaseNumber}
                      </button>
                      {purchase.supplierBillNumber ? (
                        <p className="table-subtext">Ref: {purchase.supplierBillNumber}</p>
                      ) : null}
                    </td>
                    <td data-label="Date">{formatDate(purchase.createdAt)}</td>
                    <td data-label="Total">{formatMoney(purchase.total)}</td>
                    <td data-label="Paid">{formatMoney(purchase.paidAmount)}</td>
                    <td data-label="Due" className={purchase.dueAmount > 0 ? 'amount-due' : ''}>{formatMoney(purchase.dueAmount)}</td>
                    <td data-label="Status">
                      <span
                        className={`status-pill ${
                          purchase.status === 'paid'
                            ? 'success'
                            : purchase.status === 'cancelled'
                              ? 'danger'
                              : 'warning'
                        }`}
                      >
                        {purchase.status}
                      </span>
                    </td>
                    <td data-label="Action">
                      <div className="row-actions">
                        <button
                          className="action-icon-btn secondary-button"
                          type="button"
                          onClick={() => openPurchaseDetail(purchase)}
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
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td data-label="Date">{formatDate(payment.createdAt)}</td>
                    <td data-label="Amount">
                      {formatMoney(payment.amount)}
                      {Number(payment.discountAmount || 0) > 0 ? (
                        <p className="table-subtext">Discount: {formatMoney(payment.discountAmount)}</p>
                      ) : null}
                      {payment.status === 'reversed' ? <span className="status-pill danger">reversed</span> : null}
                    </td>
                    <td data-label="Method" className="text-capitalize">{payment.method}</td>
                    <td data-label="Applied to">{formatPaymentAllocations(payment, 'purchaseNumberSnapshot')}</td>
                    <td data-label="Note">{payment.note || '-'}</td>
                    <td data-label="Action">
                      <button
                        className="action-icon-btn secondary-button"
                        type="button"
                        onClick={() => setSelectedPayment(payment)}
                        aria-label={`View voucher for ${formatMoney(payment.amount)}`}
                        title="View voucher"
                      >
                        <Eye size={15} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!onViewPurchase && localSelectedPurchase ? (
        <PurchaseDetailModal
          purchase={localSelectedPurchase}
          onClose={() => setLocalSelectedPurchase(null)}
        />
      ) : null}
      {selectedPayment ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">Supplier Payment Voucher</span>
                  <h2>{selectedPayment.supplierNameSnapshot || supplier.name}</h2>
                  <p>
                    {formatMoney(selectedPayment.amount)} · {formatDate(selectedPayment.createdAt)}
                  </p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setSelectedPayment(null)}
                  aria-label="Close voucher"
                  title="Close"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <PaymentReceiptViewer
                companyName={companyName}
                partyType="supplier"
                payment={selectedPayment}
                remainingDue={supplier.currentDue}
              />
            </section>
          </div>
        </div>
      ) : null}
      <PartyStatementModal
        isOpen={isStatementOpen}
        onClose={() => setIsStatementOpen(false)}
        party={supplier}
        partyType="supplier"
      />
    </section>
  );
}

export default SupplierLedgerWindow;
