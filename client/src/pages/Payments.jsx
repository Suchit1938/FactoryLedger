import React, { useEffect, useMemo, useState } from 'react';
import { billApi, customerApi, paymentApi } from '../services/api';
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

function Payments() {
  const toast = useToast();
  const [customers, setCustomers] = useState([]);
  const [dueBills, setDueBills] = useState([]);
  const [payments, setPayments] = useState([]);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === form.customer),
    [customers, form.customer]
  );

  const selectedBill = useMemo(
    () => dueBills.find((bill) => bill.id === form.bill),
    [dueBills, form.bill]
  );

  async function loadPageData() {
    setIsLoading(true);
    setError('');

    try {
      const [customerResponse, paymentResponse] = await Promise.all([
        customerApi.list({ status: 'all' }),
        paymentApi.list({ search }),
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
  }, [search]);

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
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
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

      await paymentApi.create({
        ...form,
        bill: form.bill || undefined,
        amount,
      });

      setSuccess('Payment saved and dues updated.');
      toast.success('Payment saved and dues updated.');
      setForm(emptyForm);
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

  const maxPayable = selectedBill ? selectedBill.dueAmount : selectedCustomer?.currentDue || 0;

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
              <select name="customer" onChange={updateField} required value={form.customer}>
                <option value="">Select the customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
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
                onChange={updateField}
                required
                step="0.01"
                type="number"
                value={form.amount}
              />
            </label>

            <label>
              Method
              <select name="method" onChange={updateField} required value={form.method}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label className="field-wide">
              Note
              <textarea maxLength="500" name="note" onChange={updateField} rows="3" value={form.note} />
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
              <button className="secondary-button" type="button" onClick={() => {
                setForm(emptyForm);
                setSuccess('');
                toast.info('Payment form cleared.');
              }}>
                Clear
              </button>
              <button disabled={isSaving || !selectedCustomer || selectedCustomer.currentDue <= 0} type="submit">
                {isSaving ? 'Saving...' : 'Save payment'}
              </button>
            </div>
          </form>
        </section>

        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Recent payments</h2>
            <span>{payments.length} shown</span>
          </div>

          <label className="compact-search">
            Search payments
            <input
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search recent payments"
              value={search}
            />
          </label>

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
                      <td>
                        <strong>{payment.customerNameSnapshot}</strong>
                        <p className="table-subtext">{payment.customerPhoneSnapshot}</p>
                      </td>
                      <td>{money(payment.amount)}</td>
                      <td className="text-capitalize">{payment.method}</td>
                      <td>
                        {payment.allocations.length > 0
                          ? payment.allocations
                              .map((allocation) => `${allocation.billNumberSnapshot}: ${money(allocation.amount)}`)
                              .join(', ')
                          : 'Opening due'}
                      </td>
                      <td>{new Date(payment.createdAt).toLocaleDateString()}</td>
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
