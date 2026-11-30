import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, RotateCcw, Save } from 'lucide-react';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import { isPositiveMoney } from '../utils/validation.js';
import { formatMoney as money } from '../utils/formatters.js';

function PartyPaymentReceipt({ config, payment, remainingDue }) {
  if (!payment) {
    return null;
  }

  return (
    <section className="bill-slip payment-receipt" aria-label={config.receiptAriaLabel}>
      <div className="bill-slip-header">
        <div>
          <strong>FactoryLedger</strong>
          <span>{config.receiptSubtitle}</span>
        </div>
        <div>
          <strong>{money(payment.amount)}</strong>
          <span>{new Date(payment.createdAt).toLocaleString()}</span>
        </div>
      </div>

      <div className="bill-party">
        <span>{config.partyLabel}</span>
        <strong>{payment[config.receiptPartyNameField]}</strong>
        {payment[config.receiptPartyPhoneField] ? <p>{payment[config.receiptPartyPhoneField]}</p> : null}
      </div>

      <div className="bill-totals">
        <span>{config.receiptAmountLabel}</span>
        <strong>{money(payment.amount)}</strong>
        <span>Method</span>
        <strong className="text-capitalize">{payment.method}</strong>
        <span>{config.receiptRemainingLabel}</span>
        <strong>{money(remainingDue)}</strong>
      </div>

      <div className="bill-party">
        <span>Applied to</span>
        <p>
          {payment.allocations?.length
            ? payment.allocations
                .map((allocation) => `${allocation[config.allocationDocField]}: ${money(allocation.amount)}`)
                .join(', ')
            : 'Opening due'}
        </p>
      </div>

      {payment.note ? <p className="bill-footer-note">{payment.note}</p> : null}
    </section>
  );
}

function validatePaymentFields(form, selectedParty, maxPayable, config) {
  const errors = {};
  const amount = Number(form.amount || 0);

  if (!selectedParty) {
    errors[config.partyField] = config.selectPartyError;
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

function PartyPaymentsView({ config }) {
  const toast = useToast();
  const emptyForm = useMemo(
    () => ({
      [config.partyField]: '',
      [config.docField]: '',
      amount: '',
      method: 'cash',
      note: '',
    }),
    [config.docField, config.partyField]
  );

  const [parties, setParties] = useState([]);
  const [dueDocs, setDueDocs] = useState([]);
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

  const selectedPartyId = form[config.partyField];
  const selectedDocId = form[config.docField];

  const selectedParty = useMemo(
    () => parties.find((party) => party.id === selectedPartyId),
    [parties, selectedPartyId]
  );

  const selectedDoc = useMemo(
    () => dueDocs.find((doc) => doc.id === selectedDocId),
    [dueDocs, selectedDocId]
  );

  const maxPayable = selectedDoc ? selectedDoc.dueAmount : selectedParty?.currentDue || 0;
  const fieldErrors = useMemo(
    () => validatePaymentFields(form, selectedParty, maxPayable, config),
    [config, form, maxPayable, selectedParty]
  );

  const loadPageData = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const [partiesList, paymentsList] = await Promise.all([
        config.listParties(),
        config.listPayments({ search, method: methodFilter, from, to }),
      ]);
      setParties(partiesList);
      setPayments(paymentsList);
    } catch (apiError) {
      const message = apiError.response?.data?.message || config.loadError;
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [config, from, methodFilter, search, to, toast]);

  useEffect(() => {
    const timer = window.setTimeout(loadPageData, 250);
    return () => window.clearTimeout(timer);
  }, [loadPageData]);

  useEffect(() => {
    async function loadDueDocs() {
      setDueDocs([]);
      setForm((current) => ({ ...current, [config.docField]: '' }));

      if (!selectedPartyId) {
        return;
      }

      try {
        const docs = await config.listDueDocs(selectedPartyId);
        setDueDocs(docs);
      } catch (apiError) {
        const message = apiError.response?.data?.message || config.loadDocsError;
        setError(message);
        toast.error(message);
      }
    }

    loadDueDocs();
  }, [config, selectedPartyId, toast]);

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
    setTouched({ [config.partyField]: true, amount: true, method: true, note: true });
    setError('');
    setSuccess('');
    const validationError =
      fieldErrors[config.partyField] || fieldErrors.amount || fieldErrors.method || fieldErrors.note;

    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const amount = Number(form.amount || 0);
      const response = await config.createPayment({
        ...form,
        [config.docField]: form[config.docField] || undefined,
        amount,
      });

      setSuccess(config.saveSuccess);
      toast.success(config.saveSuccess);
      setReceipt({
        payment: response.payment,
        remainingDue: Math.max(0, Number(selectedParty?.currentDue || 0) - amount),
      });
      setForm(emptyForm);
      setTouched({});
      setDueDocs([]);
      await loadPageData();
    } catch (apiError) {
      const message = apiError.response?.data?.message || config.saveError;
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
          <span>{config.eyebrow}</span>
          <h1>{config.title}</h1>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {success ? <p className="form-success">{success}</p> : null}

      <div className="payments-layout">
        <section className="workspace-panel payment-form-panel">
          <div className="table-header-row">
            <h2>{config.formHeading}</h2>
            <span>
              {selectedParty ? `${config.dueBadgePrefix} ${money(selectedParty.currentDue)}` : config.selectPrompt}
            </span>
          </div>

          <form className="customer-form" onSubmit={handleSubmit}>
            <label className="field-wide">
              {config.partyLabel}
              <select
                name={config.partyField}
                onBlur={() => setTouched((current) => ({ ...current, [config.partyField]: true }))}
                onChange={updateField}
                required
                value={selectedPartyId}
                {...fieldProps(
                  touchedError(fieldErrors, touched, config.partyField),
                  `${config.idPrefix}-${config.partyField}-error`
                )}
              >
                <option value="">{config.partyPlaceholder}</option>
                {parties.map((party) => (
                  <option key={party.id} value={party.id}>
                    {config.formatPartyOption(party, money)}
                  </option>
                ))}
              </select>
              <FieldError
                id={`${config.idPrefix}-${config.partyField}-error`}
                message={touchedError(fieldErrors, touched, config.partyField)}
              />
            </label>

            <label className="field-wide">
              {config.docLabel}
              <select name={config.docField} onChange={updateField} value={selectedDocId}>
                <option value="">{config.docPlaceholder}</option>
                {dueDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {config.formatDocOption(doc, money)}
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
                {...fieldProps(touchedError(fieldErrors, touched, 'amount'), `${config.idPrefix}-amount-error`)}
              />
              <FieldError id={`${config.idPrefix}-amount-error`} message={touchedError(fieldErrors, touched, 'amount')} />
            </label>

            <label>
              Method
              <select
                name="method"
                onBlur={() => setTouched((current) => ({ ...current, method: true }))}
                onChange={updateField}
                required
                value={form.method}
                {...fieldProps(touchedError(fieldErrors, touched, 'method'), `${config.idPrefix}-method-error`)}
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
              <FieldError id={`${config.idPrefix}-method-error`} message={touchedError(fieldErrors, touched, 'method')} />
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
                {...fieldProps(touchedError(fieldErrors, touched, 'note'), `${config.idPrefix}-note-error`)}
              />
              <FieldError id={`${config.idPrefix}-note-error`} message={touchedError(fieldErrors, touched, 'note')} />
            </label>

            <div className="payment-due-box field-wide">
              <div>
                <span>{config.summaryDueLabel}</span>
                <strong>{money(selectedParty?.currentDue || 0)}</strong>
              </div>
              <div>
                <span>{config.summaryDocDueLabel}</span>
                <strong>{selectedDoc ? money(selectedDoc.dueAmount) : 'Auto'}</strong>
              </div>
            </div>

            <div className="form-actions field-wide">
              <button
                className="secondary-button btn-with-icon"
                type="button"
                onClick={() => {
                  setForm(emptyForm);
                  setTouched({});
                  setSuccess('');
                  setReceipt(null);
                  toast.info('Payment form cleared.');
                }}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Clear
              </button>
              <button
                className="btn-with-icon"
                disabled={isSaving || !selectedParty || selectedParty.currentDue <= 0}
                type="submit"
              >
                <Save size={16} aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save payment'}
              </button>
            </div>
          </form>
        </section>

        {receipt ? (
          <section className="workspace-panel payment-receipt-panel">
            <div className="table-header-row">
              <h2>{config.savedReceiptHeading}</h2>
              <button
                className="btn-with-icon"
                type="button"
                onClick={() => {
                  toast.info(config.printToast);
                  window.print();
                }}
              >
                <Printer size={16} aria-hidden="true" />
                Print / Save PDF
              </button>
            </div>
            <PartyPaymentReceipt config={config} payment={receipt.payment} remainingDue={receipt.remainingDue} />
          </section>
        ) : null}

        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>{config.recentHeading}</h2>
            <span>{payments.length} shown</span>
          </div>

          <section className="inline-filter-grid">
            <label>
              Search payments
              <input
                onChange={(event) => setSearch(event.target.value)}
                placeholder={config.searchPlaceholder}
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
            <button
              className="secondary-button btn-with-icon"
              type="button"
              onClick={() => {
                setSearch('');
                setMethodFilter('');
                setFrom('');
                setTo('');
              }}
            >
              <RotateCcw size={15} aria-hidden="true" />
              Clear
            </button>
          </section>

          {isLoading ? (
            <p className="empty-copy">{config.loadingText}</p>
          ) : payments.length === 0 ? (
            <div className="empty-state">
              <strong>{search ? 'No matching payments' : config.emptyTitle}</strong>
              <p>{search ? config.emptySearchText : config.emptyDefaultText}</p>
            </div>
          ) : (
            <div className="table-shell">
              <table>
                <thead>
                  <tr>
                    <th>{config.tablePartyColumn}</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Applied</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td data-label={config.tablePartyColumn}>
                        <strong>{payment[config.receiptPartyNameField]}</strong>
                        <p className="table-subtext">{payment[config.receiptPartyPhoneField] || 'No phone'}</p>
                      </td>
                      <td data-label="Amount">{money(payment.amount)}</td>
                      <td data-label="Method" className="text-capitalize">
                        {payment.method}
                      </td>
                      <td data-label="Applied">
                        {payment.allocations.length > 0
                          ? payment.allocations
                              .map((allocation) => `${allocation[config.allocationDocField]}: ${money(allocation.amount)}`)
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

export default PartyPaymentsView;
