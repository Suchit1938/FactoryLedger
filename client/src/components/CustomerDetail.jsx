import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, X } from 'lucide-react';
import { paymentApi, settingsApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import BillDetailModal from './BillDetailModal.jsx';
import PartyStatementModal from './PartyStatementModal.jsx';
import PaymentReceiptViewer from './PaymentReceiptViewer.jsx';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import { isPositiveMoney } from '../utils/validation.js';
import { formatVarietyLabel, toTitleCase } from '../utils/productHelpers.js';
import {
  billLedgerStatus,
  formatDate,
  formatMoney,
  formatPaymentAllocations,
  formatRate,
} from '../utils/formatters.js';

function validateBillPaymentFields(form, dueAmount) {
  const errors = {};
  const amount = Number(form.amount || 0);

  if (!form.amount) {
    errors.amount = 'Payment amount is required';
  } else if (!isPositiveMoney(form.amount) || amount > dueAmount) {
    errors.amount = `Amount must be between 1 and ${formatMoney(dueAmount)} with at most 2 decimal places`;
  }

  if (form.note.length > 500) {
    errors.note = 'Payment note must be 500 characters or less';
  }

  return errors;
}

function CustomerDetail({ bills, customer, isLoadingLedger, onEdit, onClose, onPaymentSaved, onViewBill, payments }) {
  const toast = useToast();
  const [paymentBill, setPaymentBill] = useState(null);
  const [localSelectedBill, setLocalSelectedBill] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [companyName, setCompanyName] = useState('FactoryLedger');
  const [paymentForm, setPaymentForm] = useState({ amount: '', method: 'cash', note: '' });
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState('');
  const [paymentTouched, setPaymentTouched] = useState({});
  const [isSavingPayment, setIsSavingPayment] = useState(false);

  useEffect(() => {
    setLocalSelectedBill(null);
    setSelectedPayment(null);
    setIsStatementOpen(false);
  }, [customer?.id]);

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
    Boolean(customer && !paymentBill && !localSelectedBill && !selectedPayment && !isStatementOpen)
  );
  useEscapeKey(closePaymentForm, Boolean(customer && paymentBill));
  useEscapeKey(() => setSelectedPayment(null), Boolean(selectedPayment));

  function openBillDetail(bill) {
    if (onViewBill) {
      onViewBill(bill);
      return;
    }
    setLocalSelectedBill(bill);
  }

  const ledgerSummary = useMemo(() => {
    const totalBilled = bills.reduce((total, bill) => total + Number(bill.total || 0), 0);
    const totalPaid = bills.reduce((total, bill) => total + Number(bill.paidAmount || 0), 0);
    const billDueTotal = bills.reduce((total, bill) => total + Number(bill.dueAmount || 0), 0);
    const overdueBills = bills.filter((bill) => billLedgerStatus(bill) === 'overdue');
    const overdueAmount = overdueBills.reduce((total, bill) => total + Number(bill.dueAmount || 0), 0);

    const activePayments = payments.filter((payment) => payment.status !== 'reversed');

    return {
      billDueTotal,
      lastBillDate: bills[0]?.createdAt,
      lastPaymentDate: activePayments[0]?.createdAt,
      overdueAmount,
      overdueBills: overdueBills.length,
      totalBilled,
      totalBills: bills.length,
      totalPaid,
    };
  }, [bills, payments]);

  const paymentFieldErrors = useMemo(
    () => validateBillPaymentFields(paymentForm, paymentBill?.dueAmount || 0),
    [paymentBill?.dueAmount, paymentForm]
  );

  function openBillPayment(bill) {
    setPaymentBill(bill);
    setPaymentForm({ amount: String(bill.dueAmount || ''), method: 'cash', note: '' });
    setPaymentError('');
    setPaymentSuccess('');
    setPaymentTouched({});
  }

  function updatePaymentField(event) {
    const { name, value } = event.target;
    setPaymentTouched((current) => ({ ...current, [name]: true }));
    setPaymentForm((current) => ({ ...current, [name]: value }));
    setPaymentError('');
    setPaymentSuccess('');
  }

  function closePaymentForm() {
    setPaymentBill(null);
    setPaymentForm({ amount: '', method: 'cash', note: '' });
    setPaymentTouched({});
    setPaymentError('');
  }

  async function handleBillPayment(event) {
    event.preventDefault();
    if (!paymentBill) {
      return;
    }

    setPaymentTouched({ amount: true, note: true });
    const validationError = paymentFieldErrors.amount || paymentFieldErrors.note;
    if (validationError) {
      setPaymentError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSavingPayment(true);
    setPaymentError('');
    setPaymentSuccess('');

    try {
      await paymentApi.create({
        customer: customer.id,
        bill: paymentBill.id,
        amount: Number(paymentForm.amount || 0),
        method: paymentForm.method,
        note: paymentForm.note,
      });
      setPaymentSuccess(`Payment saved for ${paymentBill.billNumber}.`);
      toast.success(`Payment saved for ${paymentBill.billNumber}.`);
      closePaymentForm();
      await onPaymentSaved();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save bill payment';
      setPaymentError(message);
      toast.error(message);
    } finally {
      setIsSavingPayment(false);
    }
  }

  if (!customer) {
    return (
      <section className="workspace-panel detail-panel">
        <h2>Customer details</h2>
        <p>Select a customer to view bills, paid amount, overdue dues, and payment history.</p>
      </section>
    );
  }

  return (
    <section className="workspace-panel detail-panel">
      <div className="detail-header">
        <div>
          <span className="detail-eyebrow">Selected customer ledger</span>
          <span className={customer.isActive ? 'status-pill success' : 'status-pill muted'}>
            {customer.isActive ? 'Active' : 'Inactive'}
          </span>
          <h2>{customer.name}</h2>
          <p>{customer.phone}</p>
        </div>
        <button className="icon-button" type="button" onClick={onClose} aria-label="Close" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="customer-ledger-summary">
        <div>
          <span>Current due</span>
          <strong>{formatMoney(customer.currentDue)}</strong>
        </div>
        <div>
          <span>Total billed</span>
          <strong>{formatMoney(ledgerSummary.totalBilled)}</strong>
        </div>
        <div>
          <span>Total paid</span>
          <strong>{formatMoney(ledgerSummary.totalPaid)}</strong>
        </div>
        <div>
          <span>Overdue</span>
          <strong className={ledgerSummary.overdueAmount > 0 ? 'amount-due' : ''}>
            {formatMoney(ledgerSummary.overdueAmount)}
          </strong>
        </div>
      </div>

      <div className="ledger-facts">
        <div>
          <span>Total bills</span>
          <strong>{ledgerSummary.totalBills}</strong>
        </div>
        <div>
          <span>Unpaid bill due</span>
          <strong>{formatMoney(ledgerSummary.billDueTotal)}</strong>
        </div>
        <div>
          <span>Last bill</span>
          <strong>{formatDate(ledgerSummary.lastBillDate)}</strong>
        </div>
        <div>
          <span>Last payment</span>
          <strong>{formatDate(ledgerSummary.lastPaymentDate)}</strong>
        </div>
      </div>

      <div className="quick-actions">
        <Link to="/new-bill">New bill</Link>
        <Link to={`/payments?customer=${customer.id}`}>Add payment</Link>
        <Link to="/dues">View dues</Link>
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
            toast.info('Opening print dialog for this customer ledger.');
            window.print();
          }}
        >
          Print ledger
        </button>
        <button type="button" onClick={() => onEdit(customer)}>
          Edit customer
        </button>
      </div>

      <div className="detail-block">
        <span>Address</span>
        <p>{customer.address || 'No address saved'}</p>
      </div>

      <div className="detail-block">
        <span>Notes</span>
        <p>{customer.notes || 'No notes saved'}</p>
      </div>

      <div className="ledger-placeholder">
        <strong>Decided customer rates</strong>
        {customer.rateOverrides?.length ? (
          <div className="movement-list">
            {customer.rateOverrides.map((rateOverride, index) => (
              <div
                className="movement-item"
                key={rateOverride.product || `${rateOverride.category}-${rateOverride.variety}-${index}`}
              >
                <strong>
                  {rateOverride.productNameSnapshot ||
                    `${rateOverride.categoryLabelSnapshot || toTitleCase(rateOverride.category)}${
                      rateOverride.variety ? ` / ${formatVarietyLabel(rateOverride.variety)}` : ''
                    }`}
                </strong>
                <span>{formatRate(rateOverride.rate)} / {rateOverride.rateMode === 'packet' ? 'packet' : 'piece'}</span>
              </div>
            ))}
          </div>
        ) : (
          <p>No special rates set. Bills use product base rates.</p>
        )}
      </div>

      <div className="ledger-section">
        <div className="table-header-row">
          <h2>Previous bills</h2>
          <span>{isLoadingLedger ? 'Loading' : `${bills.length} bills`}</span>
        </div>

        {isLoadingLedger ? (
          <p className="empty-copy">Loading customer ledger...</p>
        ) : bills.length === 0 ? (
          <p className="empty-copy">No bills saved for this customer yet.</p>
        ) : (
          <div className="table-shell customer-ledger-table-shell">
            <table className="customer-ledger-table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Date</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((bill) => {
                  const status = billLedgerStatus(bill);

                  return (
                    <tr key={bill.id}>
                      <td data-label="Bill">
                        <button
                          className="table-link"
                          type="button"
                          onClick={() => openBillDetail(bill)}
                        >
                          {bill.billNumber}
                        </button>
                        <p className="table-subtext">{bill.items?.length || 0} items</p>
                      </td>
                      <td data-label="Date">{formatDate(bill.createdAt)}</td>
                      <td data-label="Total">{formatMoney(bill.total)}</td>
                      <td data-label="Paid">{formatMoney(bill.paidAmount)}</td>
                      <td data-label="Due" className={bill.dueAmount > 0 ? 'amount-due' : ''}>{formatMoney(bill.dueAmount)}</td>
                      <td data-label="Status">
                        <span
                          className={`status-pill ${
                            status === 'paid' ? 'success' : status === 'overdue' || status === 'cancelled' ? 'danger' : 'warning'
                          }`}
                        >
                          {status}
                        </span>
                      </td>
                      <td data-label="Action">
                        <div className="row-actions">
                          <button
                            className="action-icon-btn secondary-button"
                            type="button"
                            onClick={() => openBillDetail(bill)}
                            aria-label={`View ${bill.billNumber}`}
                            title="View bill"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                          {bill.dueAmount > 0 ? (
                            <button className="secondary-button compact-button" type="button" onClick={() => openBillPayment(bill)}>
                              Pay
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {paymentSuccess ? <p className="form-success">{paymentSuccess}</p> : null}
      {paymentError ? <p className="form-error">{paymentError}</p> : null}

      {paymentBill ? (
        <form className="bill-payment-panel" onSubmit={handleBillPayment}>
          <div className="table-header-row">
            <div>
              <h2>Pay bill {paymentBill.billNumber}</h2>
              <p className="table-subtext">Due amount: {formatMoney(paymentBill.dueAmount)}</p>
            </div>
            <button className="icon-button" type="button" onClick={closePaymentForm} aria-label="Close payment form">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <label>
            Amount
            <input
              max={paymentBill.dueAmount}
              min="0.01"
              name="amount"
              onBlur={() => setPaymentTouched((current) => ({ ...current, amount: true }))}
              onChange={updatePaymentField}
              required
              step="0.01"
              type="number"
              value={paymentForm.amount}
              {...fieldProps(touchedError(paymentFieldErrors, paymentTouched, 'amount'), 'customer-payment-amount-error')}
            />
            <FieldError id="customer-payment-amount-error" message={touchedError(paymentFieldErrors, paymentTouched, 'amount')} />
          </label>

          <label>
            Method
            <select name="method" onChange={updatePaymentField} value={paymentForm.method}>
              <option value="cash">Cash</option>
              <option value="upi">UPI</option>
              <option value="bank">Bank</option>
              <option value="cheque">Cheque</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="field-wide">
            Note
            <textarea
              maxLength="500"
              name="note"
              onBlur={() => setPaymentTouched((current) => ({ ...current, note: true }))}
              onChange={updatePaymentField}
              rows="2"
              value={paymentForm.note}
              {...fieldProps(touchedError(paymentFieldErrors, paymentTouched, 'note'), 'customer-payment-note-error')}
            />
            <FieldError id="customer-payment-note-error" message={touchedError(paymentFieldErrors, paymentTouched, 'note')} />
          </label>

          <div className="form-actions field-wide">
            <button className="secondary-button" type="button" onClick={closePaymentForm}>
              Cancel
            </button>
            <button disabled={isSavingPayment} type="submit">
              {isSavingPayment ? 'Saving...' : 'Save payment'}
            </button>
          </div>
        </form>
      ) : null}

      <div className="ledger-section">
        <div className="table-header-row">
          <h2>Payment history</h2>
          <span>{isLoadingLedger ? 'Loading' : `${payments.length} payments`}</span>
        </div>

        {isLoadingLedger ? (
          <p className="empty-copy">Loading payments...</p>
        ) : payments.length === 0 ? (
          <p className="empty-copy">No payments recorded for this customer yet.</p>
        ) : (
          <div className="movement-list">
            {payments.slice(0, 8).map((payment) => (
              <div className="movement-item" key={payment.id}>
                <div>
                  <strong>
                    {formatMoney(payment.amount)}
                    {Number(payment.discountAmount || 0) > 0 ? ` (+ ${formatMoney(payment.discountAmount)} discount)` : ''}
                    {payment.status === 'reversed' ? ' · Reversed' : ''}
                  </strong>
                  <span>{formatPaymentAllocations(payment, 'billNumberSnapshot')}</span>
                </div>
                <div className="row-actions">
                  <span>{payment.method} / {formatDate(payment.createdAt)}</span>
                  <button
                    className="action-icon-btn secondary-button"
                    type="button"
                    onClick={() => setSelectedPayment(payment)}
                    aria-label={`View receipt for ${formatMoney(payment.amount)}`}
                    title="View receipt"
                  >
                    <Eye size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {!onViewBill && localSelectedBill ? (
        <BillDetailModal bill={localSelectedBill} onClose={() => setLocalSelectedBill(null)} />
      ) : null}
      {selectedPayment ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">Payment Receipt</span>
                  <h2>{selectedPayment.customerNameSnapshot || customer.name}</h2>
                  <p>
                    {formatMoney(selectedPayment.amount)} · {formatDate(selectedPayment.createdAt)}
                  </p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setSelectedPayment(null)}
                  aria-label="Close receipt"
                  title="Close"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
              <PaymentReceiptViewer
                companyName={companyName}
                partyType="customer"
                payment={selectedPayment}
                remainingDue={customer.currentDue}
              />
            </section>
          </div>
        </div>
      ) : null}
      <PartyStatementModal
        isOpen={isStatementOpen}
        onClose={() => setIsStatementOpen(false)}
        party={customer}
        partyType="customer"
      />
    </section>
  );
}

export default CustomerDetail;
