import React, { useEffect, useMemo, useState } from 'react';
import { Printer, RotateCcw, Save } from 'lucide-react';
import { billApi, customerApi, paymentApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { isPositiveMoney } from '../utils/validation.js';

const emptyForm = {
  customer: '',
  bill: '',
  amount: '',
  method: 'cash',
  note: '',
};

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function PaymentReceipt({ payment, remainingDue }) {
  if (!payment) {
    return null;
  }

  return (
    <section className="bill-slip payment-receipt" aria-label="Printable payment receipt">
      <div className="bill-slip-header">
        <div>
          <strong>FactoryLedger</strong>
          <span>Payment Receipt</span>
        </div>
        <div>
          <strong>{money(payment.amount)}</strong>
          <span>{new Date(payment.createdAt).toLocaleString()}</span>
        </div>
      </div>

      <div className="bill-party">
        <span>Customer</span>
        <strong>{payment.customerNameSnapshot}</strong>
        <p>{payment.customerPhoneSnapshot}</p>
      </div>

      <div className="bill-totals">
        <span>Amount received</span>
        <strong>{money(payment.amount)}</strong>
        <span>Method</span>
        <strong className="text-capitalize">{payment.method}</strong>
        <span>Remaining due</span>
        <strong>{money(remainingDue)}</strong>
      </div>

      <div className="bill-party">
        <span>Applied to</span>
        <p>
          {payment.allocations?.length
            ? payment.allocations.map((allocation) => `${allocation.billNumberSnapshot}: ${money(allocation.amount)}`).join(', ')
            : 'Opening due'}
        </p>
      </div>

      {payment.note ? <p className="bill-footer-note">{payment.note}</p> : null}
    </section>
  );
}

function validatePaymentFields(form, selectedCustomer, maxPayable) {
  const errors = {};
  const amount = Number(form.amount || 0);

  if (!selectedCustomer) {
    errors.customer = 'Select a customer before saving payment';
  }

  if (!form.amount) {
    errors.amount = 'Payment amount is required';
  } else if (!isPositiveMoney(form.amount) || amount > maxPayable) {
    errors.amount = `Amount must be between 1 and ${money(maxPayable)} with at most 2 decimal places`;
  }

  if (!form.method) {
    errors.method = 'Select payment method';
  }

  if (form.note.length > 500) {
    errors.note = 'Payment note must be 500 characters or less';
  }

  return errors;
}

function Payments() {
  const toast = useToast();
  const [customers, setCustomers] = useState([]);
  const [dueBills, setDueBills] = useState([]);
  const [payments, setPayments] = useState([]);
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [receipt, setReceipt] = useState(null);

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === form.customer),
    [customers, form.customer]
  );

  const selectedBill = useMemo(
    () => dueBills.find((bill) => bill.id === form.bill),
    [dueBills, form.bill]
  );
  const maxPayable = selectedBill ? selectedBill.dueAmount : selectedCustomer?.currentDue || 0;
  const fieldErrors = useMemo(
    () => validatePaymentFields(form, selectedCustomer, maxPayable),
    [form, maxPayable, selectedCustomer]
  );

  async function loadPageData() {
    setIsLoading(true);
    setError('');

    try {
      const [customerResponse, paymentResponse] = await Promise.all([
        customerApi.list({ status: 'active' }),
        paymentApi.list({ search, method: methodFilter, from, to }),
      ]);
      setCustomers(customerResponse.customers);
      setPayments(paymentResponse.payments);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load payments';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(loadPageData, 250);
    return () => window.clearTimeout(timer);
  }, [from, methodFilter, search, to]);

  useEffect(() => {
    async function loadCustomerBills() {
      setDueBills([]);
      setForm((current) => ({ ...current, bill: '' }));

      if (!form.customer) {
        return;
      }

      try {
        const response = await billApi.list({ customer: form.customer, status: 'due' });
        setDueBills(response.bills);
      } catch (apiError) {
        const message = apiError.response?.data?.message || 'Unable to load customer bills';
        setError(message);
        toast.error(message);
      }
    }

    loadCustomerBills();
  }, [form.customer]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
    setSuccess('');
    setReceipt(null);
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({ customer: true, amount: true, method: true, note: true });
    setError('');
    setSuccess('');
    const validationError = fieldErrors.customer || fieldErrors.amount || fieldErrors.method || fieldErrors.note;

    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      if (!selectedCustomer) {
        const message = 'Select a customer before saving payment';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      const amount = Number(form.amount || 0);
      if (!isPositiveMoney(form.amount) || amount > maxPayable) {
        const message = `Amount must be between 1 and ${money(maxPayable)} with at most 2 decimal places`;
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (form.note.length > 500) {
        const message = 'Payment note must be 500 characters or less';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      const response = await paymentApi.create({
        ...form,
        bill: form.bill || undefined,
        amount,
      });

      setSuccess('Payment saved and dues updated.');
      toast.success('Payment saved and dues updated.');
      setReceipt({
        payment: response.payment,
        remainingDue: Math.max(0, Number(selectedCustomer.currentDue || 0) - amount),
      });
      setForm(emptyForm);
      setTouched({});
      setDueBills([]);
      await loadPageData();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save payment';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Payments</span>
          <h1>Record money received</h1>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {success ? <p className="form-success">{success}</p> : null}

      <div className="payments-layout">
        <section className="workspace-panel payment-form-panel">
          <div className="table-header-row">
            <h2>New payment</h2>
            <span>{selectedCustomer ? `Due ${money(selectedCustomer.currentDue)}` : 'Select customer'}</span>
          </div>

          <form className="customer-form" onSubmit={handleSubmit}>
            <label className="field-wide">
              Customer
              <select
                name="customer"
                onBlur={() => setTouched((current) => ({ ...current, customer: true }))}
                onChange={updateField}
                required
                value={form.customer}
                {...fieldProps(touchedError(fieldErrors, touched, 'customer'), 'payment-customer-error')}
              >
                <option value="">Select the customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
              <FieldError id="payment-customer-error" message={touchedError(fieldErrors, touched, 'customer')} />
            </label>

            <label className="field-wide">
              Apply to bill
              <select name="bill" onChange={updateField} value={form.bill}>
                <option value="">Select how to apply payment</option>
                {dueBills.map((bill) => (
                  <option key={bill.id} value={bill.id}>
                    {bill.billNumber}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Amount
              <input
                max={maxPayable || undefined}
                min="0.01"
                name="amount"
                onBlur={() => setTouched((current) => ({ ...current, amount: true }))}
                onChange={updateField}
                required
                step="0.01"
                type="number"
                value={form.amount}
                {...fieldProps(touchedError(fieldErrors, touched, 'amount'), 'payment-amount-error')}
              />
              <FieldError id="payment-amount-error" message={touchedError(fieldErrors, touched, 'amount')} />
            </label>

            <label>
              Method
              <select
                name="method"
                onBlur={() => setTouched((current) => ({ ...current, method: true }))}
                onChange={updateField}
                required
                value={form.method}
                {...fieldProps(touchedError(fieldErrors, touched, 'method'), 'payment-method-error')}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
              <FieldError id="payment-method-error" message={touchedError(fieldErrors, touched, 'method')} />
            </label>

            <label className="field-wide">
              Note
              <textarea
                maxLength="500"
                name="note"
                onBlur={() => setTouched((current) => ({ ...current, note: true }))}
                onChange={updateField}
                rows="3"
                value={form.note}
                {...fieldProps(touchedError(fieldErrors, touched, 'note'), 'payment-note-error')}
              />
              <FieldError id="payment-note-error" message={touchedError(fieldErrors, touched, 'note')} />
            </label>

            <div className="payment-due-box field-wide">
              <div>
                <span>Customer due</span>
                <strong>{money(selectedCustomer?.currentDue || 0)}</strong>
              </div>
              <div>
                <span>Selected bill due</span>
                <strong>{selectedBill ? money(selectedBill.dueAmount) : 'Auto'}</strong>
              </div>
            </div>

            <div className="form-actions field-wide">
              <button className="secondary-button btn-with-icon" type="button" onClick={() => {
                setForm(emptyForm);
                setTouched({});
                setSuccess('');
                setReceipt(null);
                toast.info('Payment form cleared.');
              }}>
                <RotateCcw size={15} aria-hidden="true" />
                Clear
              </button>
              <button className="btn-with-icon" disabled={isSaving || !selectedCustomer || selectedCustomer.currentDue <= 0} type="submit">
                <Save size={16} aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save payment'}
              </button>
            </div>
          </form>
        </section>

        {receipt ? (
          <section className="workspace-panel payment-receipt-panel">
            <div className="table-header-row">
              <h2>Saved receipt</h2>
              <button className="btn-with-icon" type="button" onClick={() => {
                toast.info('Opening print dialog for this receipt.');
                window.print();
              }}>
                <Printer size={16} aria-hidden="true" />
                Print / Save PDF
              </button>
            </div>
            <PaymentReceipt payment={receipt.payment} remainingDue={receipt.remainingDue} />
          </section>
        ) : null}

        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Recent payments</h2>
            <span>{payments.length} shown</span>
          </div>

          <section className="inline-filter-grid">
            <label>
              Search payments
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search recent payments"
                value={search}
              />
            </label>
            <label>
              Method
              <select onChange={(event) => setMethodFilter(event.target.value)} value={methodFilter}>
                <option value="">All methods</option>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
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
              setMethodFilter('');
              setFrom('');
              setTo('');
            }}>
              <RotateCcw size={15} aria-hidden="true" />
              Clear
            </button>
          </section>

          {isLoading ? (
            <p className="empty-copy">Loading payments...</p>
          ) : payments.length === 0 ? (
            <div className="empty-state">
              <strong>{search ? 'No matching payments' : 'No payments yet'}</strong>
              <p>{search ? 'Try a different customer or bill number.' : 'Payments will appear here after saving.'}</p>
            </div>
          ) : (
            <div className="table-shell">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Applied</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                    <td data-label="Customer">
                      <strong>{payment.customerNameSnapshot}</strong>
                      <p className="table-subtext">{payment.customerPhoneSnapshot}</p>
                    </td>
                    <td data-label="Amount">{money(payment.amount)}</td>
                    <td data-label="Method" className="text-capitalize">{payment.method}</td>
                    <td data-label="Applied">
                      {payment.allocations.length > 0
                        ? payment.allocations
                            .map((allocation) => `${allocation.billNumberSnapshot}: ${money(allocation.amount)}`)
                            .join(', ')
                        : 'Opening due'}
                    </td>
                    <td data-label="Date">{new Date(payment.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}

export default Payments;
