import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, MessageCircle, Printer, RotateCcw, Save, X, XCircle } from 'lucide-react';
import { settingsApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import BillDetailModal from './BillDetailModal.jsx';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import { formatWhatsAppPhone } from '../utils/billExport.js';
import { isNonNegativeMoney, isPositiveMoney } from '../utils/validation.js';
import {
  billLedgerStatus,
  formatDate,
  formatMoney as money,
  formatPaymentAllocations,
  roundMoney,
} from '../utils/formatters.js';

function getDocNumber(doc) {
  return doc?.billNumber || doc?.purchaseNumber || 'Document';
}

function buildPaymentWhatsAppUrl({ companyName, config, payment, remainingDue }) {
  const phone = formatWhatsAppPhone(payment?.[config.receiptPartyPhoneField]);
  const allocations = formatPaymentAllocations(payment, config.allocationDocField);
  const discountAmount = Number(payment?.discountAmount || 0);

  const lines = [
    `*${companyName || 'FactoryLedger'}*`,
    `${config.receiptSubtitle}${payment?.status === 'reversed' ? ' [REVERSED]' : ''}`,
    `${config.partyLabel}: ${payment?.[config.receiptPartyNameField] || '-'}`,
    `${config.receiptAmountLabel}: Rs ${money(payment?.amount)}`,
  ];

  if (discountAmount > 0) {
    lines.push(`Settlement discount: Rs ${money(discountAmount)}`);
  }

  lines.push(`Method: ${String(payment?.method || 'cash').toUpperCase()}`);
  lines.push(`Applied to: ${allocations}`);

  if (remainingDue != null) {
    lines.push(`${config.receiptRemainingLabel}: Rs ${money(remainingDue)}`);
  }

  if (payment?.status === 'reversed' && payment?.reverseReason) {
    lines.push(`Reverse reason: ${payment.reverseReason}`);
  }

  lines.push(`Date: ${formatDate(payment?.createdAt)}`);
  const text = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

function PartyPaymentReceipt({ companyName, config, payment, remainingDue }) {
  if (!payment) {
    return null;
  }

  const discountAmount = Number(payment.discountAmount || 0);
  const totalSettled = roundMoney(Number(payment.amount || 0) + discountAmount);
  const isReversed = payment.status === 'reversed';

  return (
    <section className="bill-slip payment-receipt" aria-label={config.receiptAriaLabel}>
      <div className="bill-slip-header">
        <div>
          <strong>{companyName || 'FactoryLedger'}</strong>
          <span>{config.receiptSubtitle}</span>
        </div>
        <div>
          <strong>{money(payment.amount)}</strong>
          <span>{new Date(payment.createdAt).toLocaleString()}</span>
          {isReversed ? <span className="amount-due">Reversed</span> : null}
        </div>
      </div>

      <div className="bill-party">
        <span>{config.partyLabel}</span>
        <strong>{payment[config.receiptPartyNameField]}</strong>
        {payment[config.receiptPartyPhoneField] ? <p>{payment[config.receiptPartyPhoneField]}</p> : null}
      </div>

      {isReversed && payment.reverseReason ? (
        <div className="bill-party">
          <span>Reverse Reason</span>
          <p>{payment.reverseReason}</p>
        </div>
      ) : null}

      <div className="bill-totals">
        <span>{config.receiptAmountLabel}</span>
        <strong>{money(payment.amount)}</strong>
        {discountAmount > 0 ? (
          <>
            <span>Settlement discount</span>
            <strong>{money(discountAmount)}</strong>
            <span>Total settled</span>
            <strong>{money(totalSettled)}</strong>
          </>
        ) : null}
        <span>Method</span>
        <strong className="text-capitalize">{payment.method}</strong>
        {remainingDue != null ? (
          <>
            <span>{config.receiptRemainingLabel}</span>
            <strong>{money(remainingDue)}</strong>
          </>
        ) : null}
      </div>

      <div className="bill-party">
        <span>Applied to</span>
        <p>{formatPaymentAllocations(payment, config.allocationDocField)}</p>
      </div>

      {payment.note ? <p className="bill-footer-note">{payment.note}</p> : null}
    </section>
  );
}

function validatePaymentFields(form, selectedParty, maxPayable, config) {
  const errors = {};
  const amount = Number(form.amount || 0);
  const discountAmount = Number(form.discountAmount || 0);
  const hasDiscount = String(form.discountAmount ?? '').trim() !== '';

  if (!selectedParty) {
    errors[config.partyField] = config.selectPartyError;
  }

  if (!form.amount) {
    errors.amount = 'Payment amount is required';
  } else if (!isPositiveMoney(form.amount) || amount > maxPayable) {
    errors.amount = `Amount must be between 1 and ${money(maxPayable)} with at most 2 decimal places`;
  }

  if (hasDiscount && !isNonNegativeMoney(form.discountAmount)) {
    errors.discountAmount = 'Discount must be 0 or greater with at most 2 decimal places';
  } else if (
    !errors.amount &&
    isNonNegativeMoney(form.discountAmount || '0') &&
    roundMoney(amount + discountAmount) > maxPayable
  ) {
    errors.discountAmount = `Amount plus discount cannot exceed ${money(maxPayable)}`;
  }

  if (!form.method) {
    errors.method = 'Select payment method';
  }

  if (form.note.length > 500) {
    errors.note = 'Payment note must be 500 characters or less';
  }

  return errors;
}

function computeAllocationPreview({ settledAmount, dueDocs, selectedDoc, selectedDocId, openingDueRemaining, maxPayable }) {
  if (!Number.isFinite(settledAmount) || settledAmount <= 0 || settledAmount > maxPayable) {
    return [];
  }

  if (selectedDocId === 'opening_due') {
    return [{ label: 'Opening due', amount: roundMoney(settledAmount) }];
  }

  if (selectedDoc) {
    return [{ label: getDocNumber(selectedDoc), amount: roundMoney(settledAmount) }];
  }

  const allocations = [];
  let remaining = roundMoney(settledAmount);

  if (openingDueRemaining > 0) {
    const openingApplied = roundMoney(Math.min(remaining, openingDueRemaining));
    if (openingApplied > 0) {
      allocations.push({ label: 'Opening due', amount: openingApplied });
      remaining = roundMoney(remaining - openingApplied);
    }
  }

  const orderedDocs = [...dueDocs].sort(
    (left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime()
  );

  for (const doc of orderedDocs) {
    if (remaining <= 0) {
      break;
    }
    const applied = roundMoney(Math.min(remaining, Number(doc.dueAmount || 0)));
    if (applied > 0) {
      allocations.push({ label: getDocNumber(doc), amount: applied });
      remaining = roundMoney(remaining - applied);
    }
  }

  if (remaining > 0) {
    const existingOpening = allocations.find((entry) => entry.label === 'Opening due');
    if (existingOpening) {
      existingOpening.amount = roundMoney(existingOpening.amount + remaining);
    } else {
      allocations.push({ label: 'Opening due', amount: remaining });
    }
  }

  return allocations;
}

function PartyPaymentsView({ config }) {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialPartyParam = searchParams.get(config.partyField) || '';
  const initialDocParamRef = useRef(searchParams.get(config.docField) || '');

  const emptyForm = useMemo(
    () => ({
      [config.partyField]: '',
      [config.docField]: '',
      amount: '',
      discountAmount: '',
      method: 'cash',
      note: '',
    }),
    [config.docField, config.partyField]
  );

  const [parties, setParties] = useState([]);
  const [dueDocs, setDueDocs] = useState([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [payments, setPayments] = useState([]);
  const [companyName, setCompanyName] = useState('FactoryLedger');
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [form, setForm] = useState(() => ({
    ...emptyForm,
    [config.partyField]: initialPartyParam,
  }));
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [receipt, setReceipt] = useState(null);
  const [viewingPayment, setViewingPayment] = useState(null);
  const [reverseReason, setReverseReason] = useState('');
  const [isReversing, setIsReversing] = useState(false);
  const [viewingDoc, setViewingDoc] = useState(null);

  useEscapeKey(() => setViewingPayment(null), Boolean(viewingPayment));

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

  const docDueTotal = useMemo(
    () => roundMoney(dueDocs.reduce((sum, doc) => sum + Number(doc.dueAmount || 0), 0)),
    [dueDocs]
  );

  const openingDueRemaining = selectedParty
    ? roundMoney(Math.max(Number(selectedParty.currentDue || 0) - docDueTotal, 0))
    : 0;

  const topDueParties = useMemo(
    () =>
      parties
        .filter((party) => Number(party.currentDue || 0) > 0)
        .sort((left, right) => Number(right.currentDue || 0) - Number(left.currentDue || 0))
        .slice(0, 6),
    [parties]
  );

  const metrics = useMemo(() => {
    const totalPending = parties.reduce((sum, party) => sum + Number(party.currentDue || 0), 0);
    const partiesWithDue = parties.filter((party) => Number(party.currentDue || 0) > 0).length;
    const activePayments = payments.filter((payment) => payment.status !== 'reversed');
    const totalPaymentsAmount = activePayments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0);

    return {
      totalPending,
      partiesWithDue,
      paymentsCount: payments.length,
      totalPaymentsAmount,
    };
  }, [parties, payments]);

  const maxPayable =
    selectedDocId === 'opening_due'
      ? openingDueRemaining
      : selectedDoc
        ? selectedDoc.dueAmount
        : selectedParty?.currentDue || 0;
  const enteredAmount = Number(form.amount || 0);
  const enteredDiscount = Number(form.discountAmount || 0);
  const settledAmount = roundMoney(
    (Number.isFinite(enteredAmount) ? enteredAmount : 0) +
      (Number.isFinite(enteredDiscount) ? enteredDiscount : 0)
  );
  const remainingAfterPayment = Math.max(
    0,
    roundMoney((selectedParty?.currentDue || 0) - settledAmount)
  );
  const roundOffRemainder =
    enteredAmount > 0 && enteredAmount < maxPayable
      ? roundMoney(maxPayable - enteredAmount)
      : 0;

  const allocationPreview = useMemo(
    () =>
      computeAllocationPreview({
        settledAmount,
        dueDocs,
        selectedDoc,
        selectedDocId,
        openingDueRemaining,
        maxPayable,
      }),
    [dueDocs, maxPayable, openingDueRemaining, selectedDoc, selectedDocId, settledAmount]
  );

  const fieldErrors = useMemo(
    () => validatePaymentFields(form, selectedParty, maxPayable, config),
    [config, form, maxPayable, selectedParty]
  );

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

  const loadPageData = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const [partiesList, paymentsList] = await Promise.all([
        config.listParties(),
        config.listPayments({ search, method: methodFilter, status: statusFilter, from, to }),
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
  }, [config, from, methodFilter, search, statusFilter, to, toast]);

  useEffect(() => {
    const timer = window.setTimeout(loadPageData, 250);
    return () => window.clearTimeout(timer);
  }, [loadPageData]);

  const loadDueDocsForParty = useCallback(
    async (partyId, applyInitialDoc = false) => {
      setDueDocs([]);
      if (!partyId) {
        return;
      }

      setIsLoadingDocs(true);
      try {
        const docs = await config.listDueDocs(partyId);
        setDueDocs(docs);

        if (applyInitialDoc) {
          const preselectedDocId = initialDocParamRef.current;
          if (preselectedDocId && docs.some((doc) => doc.id === preselectedDocId)) {
            const matchedDoc = docs.find((doc) => doc.id === preselectedDocId);
            setForm((current) => ({
              ...current,
              [config.docField]: preselectedDocId,
              amount: current.amount || String(matchedDoc?.dueAmount || ''),
            }));
            initialDocParamRef.current = '';
          }
        }
      } catch (apiError) {
        const message = apiError.response?.data?.message || config.loadDocsError;
        setError(message);
        toast.error(message);
      } finally {
        setIsLoadingDocs(false);
      }
    },
    [config, toast]
  );

  useEffect(() => {
    setForm((current) => ({ ...current, [config.docField]: '' }));
    loadDueDocsForParty(selectedPartyId, true);
  }, [config.docField, loadDueDocsForParty, selectedPartyId]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
    setSuccess('');
    setError('');
  }

  function selectQuickParty(partyId) {
    setTouched((current) => ({ ...current, [config.partyField]: true }));
    setForm((current) => ({
      ...current,
      [config.partyField]: partyId,
      [config.docField]: '',
      amount: '',
      discountAmount: '',
    }));
    setSuccess('');
    setError('');
  }

  function toggleDocSelection(doc) {
    const isSameDoc = selectedDocId === doc.id;
    setForm((current) => ({
      ...current,
      [config.docField]: isSameDoc ? '' : doc.id,
      amount: isSameDoc ? '' : String(doc.dueAmount || ''),
      discountAmount: '',
    }));
    setTouched((current) => ({ ...current, amount: true }));
    setSuccess('');
    setError('');
  }

  function applyQuickAmount(nextAmount) {
    if (!nextAmount || nextAmount <= 0) {
      return;
    }
    setTouched((current) => ({ ...current, amount: true }));
    setForm((current) => ({ ...current, amount: String(roundMoney(nextAmount)) }));
    setSuccess('');
    setError('');
  }

  function applyRoundOffDiscount(discount) {
    if (!discount || discount <= 0) {
      return;
    }
    setTouched((current) => ({ ...current, discountAmount: true }));
    setForm((current) => ({ ...current, discountAmount: String(roundMoney(discount)) }));
    setSuccess('');
    setError('');
  }

  async function handleOpenDoc(docId) {
    if (!config.getDoc || !docId) {
      return;
    }
    try {
      const doc = await config.getDoc(docId);
      setViewingDoc(doc);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load document details';
      toast.error(message);
    }
  }

  function openWhatsAppReceipt(payment, remainingDue) {
    const url = buildPaymentWhatsAppUrl({ companyName, config, payment, remainingDue });
    window.open(url, '_blank', 'noopener,noreferrer');
    toast.info('Opening WhatsApp with payment receipt.');
  }

  function openPaymentModal(payment) {
    setViewingPayment(payment);
    setReverseReason('');
  }

  async function handleReversePayment() {
    if (!viewingPayment || !config.reversePayment || isReversing) {
      return;
    }

    if (!reverseReason.trim()) {
      toast.warning('Reverse reason is required.');
      return;
    }

    setIsReversing(true);
    setError('');
    try {
      const response = await config.reversePayment(viewingPayment.id, { reason: reverseReason });
      const reversed = response.payment;
      setViewingPayment(reversed);
      if (receipt?.payment?.id === reversed.id) {
        setReceipt((current) => (current ? { ...current, payment: reversed } : null));
      }
      setReverseReason('');
      toast.success('Payment reversed and dues restored.');
      await loadPageData();
      if (selectedPartyId) {
        await loadDueDocsForParty(selectedPartyId, false);
      }
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to reverse payment';
      setError(message);
      toast.error(message);
    } finally {
      setIsReversing(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({
      [config.partyField]: true,
      amount: true,
      discountAmount: true,
      method: true,
      note: true,
    });
    setError('');
    setSuccess('');
    const validationError =
      fieldErrors[config.partyField] ||
      fieldErrors.amount ||
      fieldErrors.discountAmount ||
      fieldErrors.method ||
      fieldErrors.note;

    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const amount = roundMoney(Number(form.amount || 0));
      const discount = roundMoney(Number(form.discountAmount || 0));
      const totalSettled = roundMoney(amount + discount);
      const response = await config.createPayment({
        [config.partyField]: form[config.partyField],
        [config.docField]: form[config.docField] || undefined,
        amount,
        ...(discount > 0 ? { discountAmount: discount } : {}),
        method: form.method,
        note: form.note,
      });

      setSuccess(config.saveSuccess);
      toast.success(config.saveSuccess);
      setReceipt({
        payment: response.payment,
        remainingDue: Math.max(0, roundMoney(Number(selectedParty?.currentDue || 0) - totalSettled)),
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

  const hasModalOpen = Boolean(viewingPayment || viewingDoc);
  const halfAmount = roundMoney(maxPayable / 2);

  return (
    <section className="page">
      <header className={`page-header${hasModalOpen ? ' print-hidden' : ''}`}>
        <div>
          <span>{config.eyebrow}</span>
          <h1>{config.title}</h1>
        </div>
      </header>

      <section className={`metric-grid${hasModalOpen || receipt ? ' print-hidden' : ''}`}>
        <article className="metric-card">
          <span>{config.partyField === 'customer' ? 'Total receivable' : 'Total payable'}</span>
          <strong className={metrics.totalPending > 0 ? 'amount-due' : ''}>{money(metrics.totalPending)}</strong>
        </article>
        <article className="metric-card">
          <span>{config.partyField === 'customer' ? 'Customers with due' : 'Suppliers with due'}</span>
          <strong>{metrics.partiesWithDue}</strong>
        </article>
        <article className="metric-card">
          <span>Payments shown</span>
          <strong>{metrics.paymentsCount}</strong>
        </article>
        <article className="metric-card">
          <span>{config.partyField === 'customer' ? 'Total received' : 'Total paid'}</span>
          <strong>{money(metrics.totalPaymentsAmount)}</strong>
        </article>
      </section>

      {error ? <p className={`form-error${hasModalOpen ? ' print-hidden' : ''}`}>{error}</p> : null}
      {success ? <p className={`form-success${hasModalOpen ? ' print-hidden' : ''}`}>{success}</p> : null}

      <div className={`payments-layout${hasModalOpen ? ' print-hidden' : ''}`}>
        <section className="workspace-panel payment-form-panel">
          <div className="table-header-row">
            <h2>{config.formHeading}</h2>
            <span className={selectedParty && selectedParty.currentDue > 0 ? 'status-pill warning' : 'status-pill muted'}>
              {selectedParty ? `${config.dueBadgePrefix} ${money(selectedParty.currentDue)}` : config.selectPrompt}
            </span>
          </div>

          {topDueParties.length > 0 ? (
            <div className="payment-quick-picks">
              <span className="payment-section-label">Quick select with pending due</span>
              <div className="payment-chip-row">
                {topDueParties.map((party) => (
                  <button
                    key={party.id}
                    className={`payment-chip${selectedPartyId === party.id ? ' active' : ''}`}
                    type="button"
                    onClick={() => selectQuickParty(party.id)}
                  >
                    <strong>{party.name}</strong>
                    <span>{money(party.currentDue)}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <form className="customer-form" onSubmit={handleSubmit}>
            <label>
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

            <label>
              {config.docLabel}
              <select name={config.docField} onChange={updateField} value={selectedDocId}>
                <option value="">{config.docPlaceholder}</option>
                {openingDueRemaining > 0 ? (
                  <option value="opening_due">
                    Opening due only (Due: {money(openingDueRemaining)})
                  </option>
                ) : null}
                {dueDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {config.formatDocOption(doc, money)}
                  </option>
                ))}
              </select>
            </label>

            {selectedParty && selectedParty.currentDue <= 0 ? (
              <p className="empty-copy field-wide">
                This {config.partyField} has no pending due right now.
              </p>
            ) : null}

            {selectedParty && selectedParty.currentDue > 0 ? (
              <div className="payment-due-docs field-wide">
                <div className="payment-due-docs-header">
                  <span className="payment-section-label">
                    {isLoadingDocs
                      ? 'Loading unpaid records...'
                      : `Unpaid records (${dueDocs.length})${openingDueRemaining > 0 ? ` · Opening due: ${money(openingDueRemaining)}` : ''}`}
                  </span>
                  {selectedDocId ? (
                    <button
                      className="table-link"
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, [config.docField]: '' }))}
                    >
                      Switch to auto-apply
                    </button>
                  ) : null}
                </div>
                {dueDocs.length > 0 ? (
                  <div className="payment-doc-list">
                    {dueDocs.map((doc) => {
                      const docStatus = billLedgerStatus(doc);
                      const isSelected = selectedDocId === doc.id;
                      return (
                        <div
                          key={doc.id}
                          className={`payment-doc-card${isSelected ? ' active' : ''}`}
                        >
                          <button
                            className="payment-doc-select"
                            type="button"
                            onClick={() => toggleDocSelection(doc)}
                          >
                            <div>
                              <strong>{getDocNumber(doc)}</strong>
                              <span>{formatDate(doc.createdAt)}</span>
                            </div>
                            <div className="payment-doc-meta">
                              {docStatus === 'overdue' ? (
                                <span className="status-pill danger">overdue</span>
                              ) : null}
                              <strong className="amount-due">{money(doc.dueAmount)}</strong>
                            </div>
                          </button>
                          {config.getDoc ? (
                            <button
                              className="action-icon-btn secondary-button"
                              type="button"
                              onClick={() => handleOpenDoc(doc.id)}
                              aria-label={`View ${getDocNumber(doc)}`}
                              title="View bill"
                            >
                              <Eye size={15} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                ) : !isLoadingDocs ? (
                  <p className="table-subtext">Remaining balance is from opening due.</p>
                ) : null}
              </div>
            ) : null}

            <label>
              Amount
              <input
                max={maxPayable || undefined}
                min="0.01"
                name="amount"
                onBlur={() => setTouched((current) => ({ ...current, amount: true }))}
                onChange={updateField}
                placeholder="0.00"
                required
                step="0.01"
                type="number"
                value={form.amount}
                {...fieldProps(touchedError(fieldErrors, touched, 'amount'), `${config.idPrefix}-amount-error`)}
              />
              <FieldError id={`${config.idPrefix}-amount-error`} message={touchedError(fieldErrors, touched, 'amount')} />
              {maxPayable > 0 ? (
                <div className="payment-amount-presets">
                  <button
                    className="secondary-button compact-button"
                    type="button"
                    onClick={() => applyQuickAmount(maxPayable)}
                  >
                    Full ({money(maxPayable)})
                  </button>
                  {halfAmount >= 1 && halfAmount < maxPayable ? (
                    <button
                      className="secondary-button compact-button"
                      type="button"
                      onClick={() => applyQuickAmount(halfAmount)}
                    >
                      50% ({money(halfAmount)})
                    </button>
                  ) : null}
                </div>
              ) : null}
            </label>

            <label>
              Settlement discount / Round-off
              <input
                max={maxPayable || undefined}
                min="0"
                name="discountAmount"
                onBlur={() => setTouched((current) => ({ ...current, discountAmount: true }))}
                onChange={updateField}
                placeholder="0.00 (optional)"
                step="0.01"
                type="number"
                value={form.discountAmount}
                {...fieldProps(
                  touchedError(fieldErrors, touched, 'discountAmount'),
                  `${config.idPrefix}-discount-error`
                )}
              />
              <FieldError
                id={`${config.idPrefix}-discount-error`}
                message={touchedError(fieldErrors, touched, 'discountAmount')}
              />
              {roundOffRemainder > 0 ? (
                <div className="payment-amount-presets">
                  <button
                    className="secondary-button compact-button"
                    type="button"
                    onClick={() => applyRoundOffDiscount(roundOffRemainder)}
                  >
                    Round off remaining ({money(roundOffRemainder)})
                  </button>
                </div>
              ) : null}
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

            <label>
              Note
              <input
                maxLength="500"
                name="note"
                onBlur={() => setTouched((current) => ({ ...current, note: true }))}
                onChange={updateField}
                placeholder="Optional reference, UPI ID, or cheque number"
                type="text"
                value={form.note}
                {...fieldProps(touchedError(fieldErrors, touched, 'note'), `${config.idPrefix}-note-error`)}
              />
              <FieldError id={`${config.idPrefix}-note-error`} message={touchedError(fieldErrors, touched, 'note')} />
            </label>

            <div className="payment-due-box payment-due-box-3 field-wide">
              <div>
                <span>{config.summaryDueLabel}</span>
                <strong>{money(selectedParty?.currentDue || 0)}</strong>
              </div>
              <div>
                <span>
                  {selectedDocId === 'opening_due'
                    ? 'Selected opening due'
                    : selectedDoc
                      ? config.summaryDocDueLabel
                      : 'Total settled'}
                </span>
                <strong>
                  {selectedDocId === 'opening_due'
                    ? money(openingDueRemaining)
                    : selectedDoc
                      ? money(selectedDoc.dueAmount)
                      : money(settledAmount)}
                </strong>
              </div>
              <div>
                <span>After payment</span>
                <strong className={remainingAfterPayment > 0 ? 'amount-due' : ''}>
                  {money(remainingAfterPayment)}
                </strong>
              </div>
              {allocationPreview.length > 0 ? (
                <div className="payment-allocation-preview">
                  <span>
                    Will apply to (oldest first{enteredDiscount > 0 ? `, includes ${money(enteredDiscount)} discount` : ''})
                  </span>
                  <p>
                    {allocationPreview
                      .map((entry) => `${entry.label}: ${money(entry.amount)}`)
                      .join(' · ')}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="form-actions field-wide">
              <button
                className="secondary-button btn-with-icon"
                type="button"
                onClick={() => {
                  setForm(emptyForm);
                  setTouched({});
                  setSuccess('');
                  setError('');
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
              <div className="row-actions payment-receipt-actions">
                <button
                  className="secondary-button btn-with-icon"
                  type="button"
                  onClick={() => openWhatsAppReceipt(receipt.payment, receipt.remainingDue)}
                >
                  <MessageCircle size={15} aria-hidden="true" />
                  WhatsApp
                </button>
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
                <button
                  className="action-icon-btn secondary-button"
                  type="button"
                  onClick={() => setReceipt(null)}
                  aria-label="Close receipt"
                  title="Close receipt"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <PartyPaymentReceipt
              companyName={companyName}
              config={config}
              payment={receipt.payment}
              remainingDue={receipt.remainingDue}
            />
          </section>
        ) : null}

        <section className="workspace-panel payment-history-panel">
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
              Status
              <select onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>
                <option value="">All payments</option>
                <option value="active">Active</option>
                <option value="reversed">Reversed</option>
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
                setStatusFilter('');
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
              <strong>{search || methodFilter || statusFilter || from || to ? 'No matching payments' : config.emptyTitle}</strong>
              <p>{search || methodFilter || statusFilter || from || to ? config.emptySearchText : config.emptyDefaultText}</p>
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
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => {
                    const isReversed = payment.status === 'reversed';
                    const hasUnallocated = Number(payment.unallocatedAmount || 0) > 0;
                    const hasAllocations = Boolean(payment.allocations?.length);

                    return (
                      <tr key={payment.id}>
                        <td data-label={config.tablePartyColumn}>
                          <strong>{payment[config.receiptPartyNameField]}</strong>
                          <p className="table-subtext">{payment[config.receiptPartyPhoneField] || 'No phone'}</p>
                        </td>
                        <td data-label="Amount">
                          <strong className={isReversed ? 'amount-reversed' : ''}>{money(payment.amount)}</strong>
                          {Number(payment.discountAmount || 0) > 0 ? (
                            <p className="table-subtext">Discount: {money(payment.discountAmount)}</p>
                          ) : null}
                          {isReversed ? <span className="status-pill danger">reversed</span> : null}
                        </td>
                        <td data-label="Method">
                          <span className="status-pill muted text-capitalize">{payment.method}</span>
                        </td>
                        <td data-label="Applied">
                          {hasUnallocated || hasAllocations ? (
                            <div className="payment-allocations-cell">
                              {hasUnallocated ? (
                                <span>Opening due: {money(payment.unallocatedAmount)}</span>
                              ) : null}
                              {(payment.allocations || []).map((allocation, index) => {
                                const docId = allocation[config.docField];
                                const label = `${allocation[config.allocationDocField]}: ${money(allocation.amount)}`;
                                return config.getDoc && docId ? (
                                  <button
                                    key={`${docId}-${index}`}
                                    className="table-link payment-allocation-link"
                                    type="button"
                                    onClick={() => handleOpenDoc(docId)}
                                  >
                                    {label}
                                  </button>
                                ) : (
                                  <span key={`${allocation[config.allocationDocField]}-${index}`}>{label}</span>
                                );
                              })}
                            </div>
                          ) : (
                            'Opening due'
                          )}
                          {payment.note ? <p className="table-subtext">{payment.note}</p> : null}
                          {isReversed && payment.reverseReason ? (
                            <p className="table-subtext">Reversed: {payment.reverseReason}</p>
                          ) : null}
                        </td>
                        <td data-label="Date">{formatDate(payment.createdAt)}</td>
                        <td data-label="Action">
                          <div className="row-actions">
                            <button
                              className="action-icon-btn secondary-button"
                              type="button"
                              onClick={() => openPaymentModal(payment)}
                              aria-label={`View receipt for ${payment[config.receiptPartyNameField]}`}
                              title="View receipt"
                            >
                              <Eye size={16} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {viewingPayment ? (
        <div className={`modal-backdrop${viewingDoc ? ' print-hidden' : ''}`}>
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">{config.receiptSubtitle}</span>
                  {viewingPayment.status === 'reversed' ? (
                    <span className="status-pill danger">reversed</span>
                  ) : null}
                  <h2>{viewingPayment[config.receiptPartyNameField]}</h2>
                  <p>
                    {money(viewingPayment.amount)} · {formatDate(viewingPayment.createdAt)}
                  </p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setViewingPayment(null)}
                  aria-label="Close"
                  title="Close"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="quick-actions payment-receipt-actions">
                <button
                  className="secondary-button btn-with-icon"
                  type="button"
                  onClick={() => openWhatsAppReceipt(viewingPayment, null)}
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  WhatsApp
                </button>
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
                {viewingPayment.status !== 'reversed' && config.reversePayment ? (
                  <button
                    className="btn-danger-soft btn-with-icon"
                    disabled={isReversing}
                    type="button"
                    onClick={handleReversePayment}
                  >
                    <XCircle size={16} aria-hidden="true" />
                    {isReversing ? 'Reversing...' : 'Reverse payment'}
                  </button>
                ) : null}
              </div>

              {viewingPayment.status !== 'reversed' && config.reversePayment ? (
                <label className="cancel-reason-field">
                  Reverse reason
                  <textarea
                    maxLength="500"
                    onChange={(event) => setReverseReason(event.target.value)}
                    placeholder="Required before reversing this payment (e.g., cheque bounced or wrong entry)"
                    rows="2"
                    value={reverseReason}
                  />
                </label>
              ) : null}

              <PartyPaymentReceipt
                companyName={companyName}
                config={config}
                payment={viewingPayment}
                remainingDue={null}
              />
            </section>
          </div>
        </div>
      ) : null}

      <BillDetailModal bill={viewingDoc} onClose={() => setViewingDoc(null)} />
    </section>
  );
}

export default PartyPaymentsView;
