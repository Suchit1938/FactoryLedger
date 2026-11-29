import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Pencil, UserPlus, UserX, X } from 'lucide-react';
import { billApi, customerApi, paymentApi, productApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import {
  isNonNegativeMoney,
  isPositiveMoney,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';
import { formatVarietyLabel, toTitleCase } from '../utils/productHelpers.js';

const emptyForm = {
  name: '',
  phone: '',
  address: '',
  openingDue: '0',
  notes: '',
  rateOverrides: [],
};

function formatMoney(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function formatDate(value) {
  if (!value) {
    return '-';
  }

  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function billAgeInDays(bill) {
  if (!bill?.createdAt) {
    return 0;
  }

  return Math.max(0, Math.floor((Date.now() - new Date(bill.createdAt).getTime()) / 86400000));
}

function billLedgerStatus(bill) {
  if (bill.dueAmount > 0 && billAgeInDays(bill) >= 30) {
    return 'overdue';
  }

  return bill.status;
}

function validateCustomerFields(form, cupSizesByCategory, productsById) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = 'Customer name is required';
  } else if (form.name.trim().length > 100) {
    errors.name = 'Customer name must be 100 characters or less';
  }

  if (!form.phone.trim()) {
    errors.phone = 'Phone number is required';
  } else if (!isValidIndianPhone(form.phone)) {
    errors.phone = 'Phone number must be a valid Indian mobile number';
  }

  if (!isNonNegativeMoney(form.openingDue)) {
    errors.openingDue = 'Opening due must be a non-negative amount with at most 2 decimal places';
  }

  if (form.address.length > 500) {
    errors.address = 'Address must be 500 characters or less';
  }

  if (form.notes.length > 500) {
    errors.notes = 'Notes must be 500 characters or less';
  }

  const rateKeys = [];
  (form.rateOverrides || []).forEach((rateOverride, index) => {
    if (!rateOverride.category && !rateOverride.variety && !rateOverride.product && !rateOverride.rate) {
      return;
    }

    if (!rateOverride.category) {
      errors[`rateOverrides.${index}.category`] = 'Select product category';
    }

    const isPlastics = rateOverride.category === 'plastics';
    if (isPlastics) {
      if (!rateOverride.product) {
        errors[`rateOverrides.${index}.product`] = 'Select plastic product';
      } else if (!productsById.has(rateOverride.product)) {
        errors[`rateOverrides.${index}.product`] = 'Choose an active product from inventory';
      }
    } else {
      if (!rateOverride.variety) {
        errors[`rateOverrides.${index}.variety`] = 'Select cup size';
      } else if (!cupSizesByCategory.get(rateOverride.category)?.has(rateOverride.variety)) {
        errors[`rateOverrides.${index}.variety`] = 'Choose a cup size already added in products';
      }
    }

    if (!isPositiveMoney(rateOverride.rate)) {
      errors[`rateOverrides.${index}.rate`] = 'Rate must be greater than zero and use at most 2 decimals';
    }

    const key = isPlastics
      ? rateOverride.product
      : rateOverride.category && rateOverride.variety
        ? `${rateOverride.category.toLowerCase()}|${String(rateOverride.variety).toLowerCase()}`
        : '';

    if (key) {
      if (rateKeys.includes(key)) {
        errors[`rateOverrides.${index}.${isPlastics ? 'product' : 'variety'}`] =
          'Duplicate decided rate for this item';
      }
      rateKeys.push(key);
    }
  });

  return errors;
}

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

function CustomerForm({ customer, onCancel, onSaved, products }) {
  const toast = useToast();
  const [form, setForm] = useState(() =>
    customer
      ? {
        name: customer.name,
        phone: customer.phone,
        address: customer.address || '',
        openingDue: String(customer.openingDue || 0),
        notes: customer.notes || '',
        rateOverrides: (customer.rateOverrides || []).map((rateOverride) => ({
          product: rateOverride.product || '',
          category: rateOverride.category || '',
          variety: rateOverride.variety || '',
          rate: String(rateOverride.rate || 0),
          rateMode: rateOverride.rateMode || 'piece',
        })),
      }
      : emptyForm
  );
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const categoryOptions = useMemo(
    () => Array.from(new Set(products.map((product) => product.category).filter(Boolean))).sort(),
    [products]
  );
  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );
  const productsByCategory = useMemo(() => {
    const grouped = new Map();

    products.forEach((product) => {
      if (!product.category) {
        return;
      }

      const list = grouped.get(product.category) || [];
      list.push(product);
      grouped.set(product.category, list);
    });

    return grouped;
  }, [products]);
  const cupSizesByCategory = useMemo(() => {
    const grouped = new Map();

    products.forEach((product) => {
      if (!product.category || !product.variety) {
        return;
      }

      const categoryCupSizes = grouped.get(product.category) || new Set();
      categoryCupSizes.add(product.variety);
      grouped.set(product.category, categoryCupSizes);
    });

    return grouped;
  }, [products]);
  const fieldErrors = useMemo(
    () => validateCustomerFields(form, cupSizesByCategory, productsById),
    [cupSizesByCategory, form, productsById]
  );

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setError('');
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function touchField(event) {
    setTouched((current) => ({ ...current, [event.target.name]: true }));
  }

  function addRateOverride() {
    const defaultCategory = categoryOptions[0] || '';
    const isPlastics = defaultCategory === 'plastics';
    setForm((current) => ({
      ...current,
      rateOverrides: [
        ...(current.rateOverrides || []),
        {
          product: isPlastics ? productsByCategory.get(defaultCategory)?.[0]?.id || '' : '',
          category: defaultCategory,
          variety: isPlastics ? '' : Array.from(cupSizesByCategory.get(defaultCategory) || [])[0] || '',
          rate: '',
          rateMode: 'piece',
        },
      ],
    }));
  }

  function updateRateOverride(index, field, value) {
    setTouched((current) => ({ ...current, [`rateOverrides.${index}.${field}`]: true }));
    setError('');
    setForm((current) => ({
      ...current,
      rateOverrides: current.rateOverrides.map((rateOverride, rateIndex) =>
        rateIndex === index
          ? {
            ...rateOverride,
            [field]: value,
            ...(field === 'category' ? { variety: '', product: '' } : {}),
          }
          : rateOverride
      ),
    }));
  }

  function removeRateOverride(index) {
    setForm((current) => ({
      ...current,
      rateOverrides: current.rateOverrides.filter((_, rateIndex) => rateIndex !== index),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({
      name: true,
      phone: true,
      openingDue: true,
      address: true,
      notes: true,
      ...Object.fromEntries((form.rateOverrides || []).flatMap((_rateOverride, index) => [
        [`rateOverrides.${index}.category`, true],
        [`rateOverrides.${index}.variety`, true],
        [`rateOverrides.${index}.product`, true],
        [`rateOverrides.${index}.rate`, true],
      ])),
    });
    setError('');
    const validationError = Object.values(fieldErrors)[0];

    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      if (!form.name.trim() || form.name.trim().length > 100) {
        const message = 'Customer name is required and must be 100 characters or less';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (!isValidIndianPhone(form.phone)) {
        const message = 'Phone number must be a valid Indian mobile number';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (!isNonNegativeMoney(form.openingDue)) {
        const message = 'Opening due must be a non-negative amount with at most 2 decimal places';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (form.address.length > 500 || form.notes.length > 500) {
        const message = 'Address and notes must be 500 characters or less';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      const activeOverrides = (form.rateOverrides || []).filter((rateOverride) =>
        rateOverride.category === 'plastics'
          ? Boolean(rateOverride.product)
          : Boolean(rateOverride.category && rateOverride.variety)
      );
      const rateKeys = activeOverrides.map((rateOverride) =>
        rateOverride.category === 'plastics'
          ? rateOverride.product
          : `${rateOverride.category.toLowerCase()}|${String(rateOverride.variety).toLowerCase()}`
      );
      const invalidRate = activeOverrides.find((rateOverride) =>
        rateOverride.category === 'plastics'
          ? !productsById.has(rateOverride.product)
          : !cupSizesByCategory.get(rateOverride.category)?.has(rateOverride.variety)
      );

      if (invalidRate) {
        const message = 'Customer pricing can only use products or category sizes already added in inventory';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (new Set(rateKeys).size !== rateKeys.length) {
        const message = 'Each product or category size can have only one decided rate for this customer';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      const invalidAmount = activeOverrides.find((rateOverride) => !isPositiveMoney(rateOverride.rate));

      if (invalidAmount) {
        const message = 'Customer rate must be greater than zero and use at most 2 decimal places';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      const payload = {
        ...form,
        phone: normalizePhone(form.phone),
        openingDue: Number(form.openingDue || 0),
        rateOverrides: activeOverrides.map((rateOverride) => ({
          product: rateOverride.category === 'plastics' ? rateOverride.product : undefined,
          category: rateOverride.category,
          variety: rateOverride.category === 'plastics' ? '' : rateOverride.variety,
          rate: Number(rateOverride.rate || 0),
          rateMode: rateOverride.rateMode || 'piece',
        })),
      };

      if (customer) {
        await customerApi.update(customer.id, payload);
      } else {
        await customerApi.create(payload);
      }

      toast.success(customer ? 'Customer updated.' : 'Customer saved.');
      onSaved();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save customer';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="customer-form-title">
      <div className="form-panel-header">
        <div>
          <span>{customer ? 'Edit Customer' : 'New Customer'}</span>
          <h2 id="customer-form-title">{customer ? customer.name : 'Add Customer Ledger'}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <div className="field-wide form-section-title">
          <span>Customer details</span>
          <p>Save the customer name, phone, and opening due before setting decided rates.</p>
        </div>

        <label>
          Customer Name
          <input
            maxLength="100"
            name="name"
            onBlur={touchField}
            onChange={updateField}
            placeholder="Enter the customer name"
            required
            value={form.name}
            {...fieldProps(touchedError(fieldErrors, touched, 'name'), 'customer-name-error')}
          />
          <FieldError id="customer-name-error" message={touchedError(fieldErrors, touched, 'name')} />
        </label>

        <label>
          Phone Number
          <input
            inputMode="numeric"
            maxLength="12"
            name="phone"
            onBlur={touchField}
            onChange={updateField}
            pattern="(?:91)?[6-9][0-9]{9}"
            placeholder="Enter the phone number"
            required
            value={form.phone}
            {...fieldProps(touchedError(fieldErrors, touched, 'phone'), 'customer-phone-error')}
          />
          <FieldError id="customer-phone-error" message={touchedError(fieldErrors, touched, 'phone')} />
        </label>

        <label>
          Opening Due Balance
          <input
            min="0"
            name="openingDue"
            onBlur={touchField}
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.openingDue}
            {...fieldProps(touchedError(fieldErrors, touched, 'openingDue'), 'customer-opening-due-error')}
          />
          <FieldError id="customer-opening-due-error" message={touchedError(fieldErrors, touched, 'openingDue')} />
        </label>

        <div className="field-wide rate-list-editor">
          <div className="table-header-row">
            <div>
              <h2>Decided Rates</h2>
              <p className="table-subtext">Set customer rates only for cup categories and sizes already available in inventory.</p>
            </div>
            <button className="secondary-button" type="button" onClick={addRateOverride} disabled={categoryOptions.length === 0}>
              Add Rate
            </button>
          </div>

          {categoryOptions.length === 0 ? (
            <p className="empty-copy">Add products in Stock / Inventory before setting customer decided rates.</p>
          ) : (form.rateOverrides || []).length === 0 ? (
            <p className="empty-copy">No decided rates yet. Billing will use product base rates for this customer.</p>
          ) : (
            <div className="rate-override-list">
              {form.rateOverrides.map((rateOverride, index) => (
                <div className="rate-override-row" key={index}>
                  <label>
                    Product Category
                    <select
                      onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.category`]: true }))}
                      onChange={(event) => updateRateOverride(index, 'category', event.target.value)}
                      required
                      value={rateOverride.category}
                      {...fieldProps(touchedError(fieldErrors, touched, `rateOverrides.${index}.category`), `customer-rate-${index}-category-error`)}
                    >
                      <option value="">Select the product category</option>
                      {categoryOptions.map((category) => (
                        <option key={category} value={category}>
                          {toTitleCase(category)}
                        </option>
                      ))}
                    </select>
                    <FieldError id={`customer-rate-${index}-category-error`} message={touchedError(fieldErrors, touched, `rateOverrides.${index}.category`)} />
                  </label>

                  {rateOverride.category === 'plastics' ? (
                    <label>
                      Plastic Product
                      <select
                        onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.product`]: true }))}
                        onChange={(event) => updateRateOverride(index, 'product', event.target.value)}
                        required
                        value={rateOverride.product || ''}
                        {...fieldProps(touchedError(fieldErrors, touched, `rateOverrides.${index}.product`), `customer-rate-${index}-product-error`)}
                      >
                        <option value="">Select plastic product</option>
                        {(productsByCategory.get('plastics') || []).map((plasticProduct) => (
                          <option key={plasticProduct.id} value={plasticProduct.id}>
                            {plasticProduct.name}{plasticProduct.variety ? ` (${formatVarietyLabel(plasticProduct.variety)})` : ''}
                          </option>
                        ))}
                      </select>
                      <FieldError id={`customer-rate-${index}-product-error`} message={touchedError(fieldErrors, touched, `rateOverrides.${index}.product`)} />
                    </label>
                  ) : (
                    <label>
                      Cup Size (ml)
                      <select
                        onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.variety`]: true }))}
                        onChange={(event) => updateRateOverride(index, 'variety', event.target.value)}
                        required
                        value={rateOverride.variety}
                        {...fieldProps(touchedError(fieldErrors, touched, `rateOverrides.${index}.variety`), `customer-rate-${index}-variety-error`)}
                      >
                        <option value="">Select the cup size</option>
                        {Array.from(cupSizesByCategory.get(rateOverride.category) || [])
                          .sort((a, b) => Number(a) - Number(b))
                          .map((cupSize) => (
                            <option key={cupSize} value={cupSize}>
                              {cupSize}ml
                            </option>
                          ))}
                      </select>
                      <FieldError id={`customer-rate-${index}-variety-error`} message={touchedError(fieldErrors, touched, `rateOverrides.${index}.variety`)} />
                    </label>
                  )}

                  <label>
                    Rate Unit
                    <select
                      onChange={(event) => updateRateOverride(index, 'rateMode', event.target.value)}
                      value={rateOverride.rateMode || 'piece'}
                    >
                      <option value="piece">Per piece / cup</option>
                      <option value="packet">Per packet</option>
                    </select>
                  </label>

                  <label>
                    Customer Rate
                    <input
                      min="0.01"
                      onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.rate`]: true }))}
                      onChange={(event) => updateRateOverride(index, 'rate', event.target.value)}
                      required
                      step="0.01"
                      type="number"
                      value={rateOverride.rate}
                      {...fieldProps(touchedError(fieldErrors, touched, `rateOverrides.${index}.rate`), `customer-rate-${index}-amount-error`)}
                    />
                    <FieldError id={`customer-rate-${index}-amount-error`} message={touchedError(fieldErrors, touched, `rateOverrides.${index}.rate`)} />
                  </label>

                  <button className="secondary-button" type="button" onClick={() => removeRateOverride(index)}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="field-wide form-section-title">
          <span>Optional notes</span>
          <p>Address and notes help with delivery, reminders, and ledger follow-up.</p>
        </div>

        <label className="field-wide">
          Address / Delivery Area
          <textarea
            maxLength="500"
            name="address"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.address}
            {...fieldProps(touchedError(fieldErrors, touched, 'address'), 'customer-address-error')}
          />
          <FieldError id="customer-address-error" message={touchedError(fieldErrors, touched, 'address')} />
        </label>

        <label className="field-wide">
          Customer Notes
          <textarea
            maxLength="500"
            name="notes"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.notes}
            {...fieldProps(touchedError(fieldErrors, touched, 'notes'), 'customer-notes-error')}
          />
          <FieldError id="customer-notes-error" message={touchedError(fieldErrors, touched, 'notes')} />
        </label>

        {error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Save customer'}
          </button>
        </div>
      </form>
    </section>
  );
}

function CustomerDetail({ bills, customer, isLoadingLedger, onEdit, onClose, onPaymentSaved, payments }) {
  const toast = useToast();
  const [paymentBill, setPaymentBill] = useState(null);
  const [paymentForm, setPaymentForm] = useState({ amount: '', method: 'cash', note: '' });
  const [paymentError, setPaymentError] = useState('');
  const [paymentSuccess, setPaymentSuccess] = useState('');
  const [paymentTouched, setPaymentTouched] = useState({});
  const [isSavingPayment, setIsSavingPayment] = useState(false);
  const ledgerSummary = useMemo(() => {
    const totalBilled = bills.reduce((total, bill) => total + Number(bill.total || 0), 0);
    const totalPaid = bills.reduce((total, bill) => total + Number(bill.paidAmount || 0), 0);
    const billDueTotal = bills.reduce((total, bill) => total + Number(bill.dueAmount || 0), 0);
    const overdueBills = bills.filter((bill) => billLedgerStatus(bill) === 'overdue');
    const overdueAmount = overdueBills.reduce((total, bill) => total + Number(bill.dueAmount || 0), 0);
    const lastBill = bills[0] || null;
    const lastPayment = payments[0] || null;

    return {
      billDueTotal,
      lastBillDate: lastBill?.createdAt,
      lastPaymentDate: lastPayment?.createdAt,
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
    setPaymentForm({
      amount: String(bill.dueAmount || ''),
      method: 'cash',
      note: '',
    });
    setPaymentError('');
    setPaymentSuccess('');
    setPaymentTouched({});
  }

  function updatePaymentField(event) {
    const { name, value } = event.target;
    setPaymentTouched((current) => ({ ...current, [name]: true }));
    setPaymentForm((current) => ({
      ...current,
      [name]: value,
    }));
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

    const amount = Number(paymentForm.amount || 0);
    if (!isPositiveMoney(paymentForm.amount) || amount > paymentBill.dueAmount) {
      const message = `Amount must be between 1 and ${formatMoney(paymentBill.dueAmount)} with at most 2 decimal places.`;
      setPaymentError(message);
      toast.warning(message);
      return;
    }

    setIsSavingPayment(true);
    setPaymentError('');
    setPaymentSuccess('');

    try {
      await paymentApi.create({
        customer: customer.id,
        bill: paymentBill.id,
        amount,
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
        <Link to="/payments">Add payment</Link>
        <Link to="/dues">View dues</Link>
        <button type="button" onClick={() => {
          toast.info('Opening print dialog for this customer ledger.');
          window.print();
        }}>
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
              <div className="movement-item" key={rateOverride.product || `${rateOverride.category}-${rateOverride.variety}-${index}`}>
                <strong>
                  {rateOverride.productNameSnapshot
                    || `${rateOverride.categoryLabelSnapshot || toTitleCase(rateOverride.category)}${rateOverride.variety ? ` / ${formatVarietyLabel(rateOverride.variety)}` : ''}`}
                </strong>
                <span>{formatMoney(rateOverride.rate)} / {rateOverride.rateMode === 'piece' ? 'piece' : 'packet'}</span>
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
                      <td>
                        <strong>{bill.billNumber}</strong>
                        <p className="table-subtext">{bill.items?.length || 0} items</p>
                      </td>
                      <td>{formatDate(bill.createdAt)}</td>
                      <td>{formatMoney(bill.total)}</td>
                      <td>{formatMoney(bill.paidAmount)}</td>
                      <td className={bill.dueAmount > 0 ? 'amount-due' : ''}>{formatMoney(bill.dueAmount)}</td>
                      <td>
                        <span className={`status-pill ${status === 'paid' ? 'success' : status === 'overdue' ? 'danger' : 'warning'}`}>
                          {status}
                        </span>
                      </td>
                      <td>
                        {bill.dueAmount > 0 ? (
                          <button className="secondary-button compact-button" type="button" onClick={() => openBillPayment(bill)}>
                            Pay
                          </button>
                        ) : (
                          <span className="table-subtext">Paid</span>
                        )}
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
              X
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
                  <strong>{formatMoney(payment.amount)}</strong>
                  <span>{payment.allocations?.length ? payment.allocations.map((item) => item.billNumberSnapshot).join(', ') : 'Opening due'}</span>
                </div>
                <span>{payment.method} / {formatDate(payment.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ConfirmDialog({ actionLabel, isBusy, message, onCancel, onConfirm, title }) {
  return (
    <div className="modal-backdrop">
      <section className="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <div>
          <span className="detail-eyebrow">Confirm action</span>
          <h2 id="confirm-title">{title}</h2>
          <p>{message}</p>
        </div>
        <div className="form-actions">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Keep active
          </button>
          <button className="btn-danger-soft" disabled={isBusy} type="button" onClick={onConfirm}>
            {isBusy ? 'Working...' : actionLabel}
          </button>
        </div>
      </section>
    </div>
  );
}

function Customers() {
  const toast = useToast();
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerBills, setCustomerBills] = useState([]);
  const [customerPayments, setCustomerPayments] = useState([]);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [deactivateCustomer, setDeactivateCustomer] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);
  const [error, setError] = useState('');

  const selectedStillExists = useMemo(
    () => customers.find((customer) => customer.id === selectedCustomer?.id),
    [customers, selectedCustomer]
  );
  const shouldShowStatusColumn = status !== 'active';

  const loadCustomerLedger = useCallback(async () => {
    if (!selectedCustomer?.id) {
      setCustomerBills([]);
      setCustomerPayments([]);
      return;
    }

    setIsLoadingLedger(true);

    try {
      const [billResponse, paymentResponse] = await Promise.all([
        billApi.list({ customer: selectedCustomer.id }),
        paymentApi.list({ customer: selectedCustomer.id }),
      ]);

      setCustomerBills(billResponse.bills);
      setCustomerPayments(paymentResponse.payments);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load customer ledger';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoadingLedger(false);
    }
  }, [selectedCustomer?.id]);

  async function loadCustomers() {
    setIsLoading(true);
    setError('');

    try {
      const response = await customerApi.list({ search, status });
      setCustomers(response.customers);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load customers';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  async function loadProducts() {
    try {
      const response = await productApi.list({ status: 'active' });
      setProducts(response.products);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load products for customer rates';
      setError(message);
      toast.error(message);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(loadCustomers, 250);
    return () => window.clearTimeout(timer);
  }, [search, status]);

  useEffect(() => {
    loadProducts();
  }, []);

  useEffect(() => {
    if (selectedCustomer && selectedStillExists) {
      setSelectedCustomer(selectedStillExists);
    }
  }, [selectedCustomer, selectedStillExists]);

  useEffect(() => {
    loadCustomerLedger();
  }, [loadCustomerLedger]);

  function openAddForm() {
    setEditingCustomer(null);
    setIsFormOpen(true);
  }

  function openEditForm(customer) {
    setEditingCustomer(customer);
    setIsFormOpen(true);
  }

  async function handleDeactivate(customer) {
    setIsDeactivating(true);
    try {
      await customerApi.deactivate(customer.id);
      toast.success('Customer deactivated.');
      if (selectedCustomer?.id === customer.id) {
        setSelectedCustomer(null);
      }
      setDeactivateCustomer(null);
      await loadCustomers();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to deactivate customer';
      setError(message);
      toast.error(message);
    } finally {
      setIsDeactivating(false);
    }
  }

  async function handleSaved() {
    setIsFormOpen(false);
    setEditingCustomer(null);
    await loadCustomers();
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Customers</span>
          <h1>Customer ledger base</h1>
        </div>
        <button className="btn-with-icon" type="button" onClick={openAddForm}>
          <UserPlus size={16} aria-hidden="true" />
          Add customer
        </button>
      </header>

      <section className="toolbar-panel">
        <label>
          Search customers
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search customers by name or phone"
            value={search}
          />
        </label>

        <label>
          Status
          <select onChange={(event) => setStatus(event.target.value)} value={status}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="all">All</option>
          </select>
        </label>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="customer-workspace">
        <section className="workspace-panel customer-list-panel">
          <div className="table-header-row">
            <h2>Customers</h2>
            <span>{customers.length} shown</span>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading customers...</p>
          ) : customers.length === 0 ? (
            <div className="empty-state">
              <strong>{search ? 'No matching customers' : 'No customers yet'}</strong>
              <p>
                {search
                  ? 'Add this customer if they are new, or try a different name or phone number.'
                  : 'Add the first customer to start replacing manual khata records.'}
              </p>
              <button type="button" onClick={openAddForm}>
                Add Customer
              </button>
            </div>
          ) : (
            <div className="table-shell">
              <table className="customer-list-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Current Due</th>
                    <th>Last Bill</th>
                    <th>Last Payment</th>
                    <th>Bills</th>
                    {shouldShowStatusColumn ? <th>Status</th> : null}
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr className={selectedCustomer?.id === customer.id ? 'selected-row' : ''} key={customer.id}>
                      <td data-label="Customer">
                        <button
                          className="table-link"
                          type="button"
                          onClick={() => setSelectedCustomer(customer)}
                        >
                          {customer.name}
                        </button>
                        <p className="table-subtext">{customer.phone}</p>
                      </td>
                      <td data-label="Current due" className={customer.currentDue > 0 ? 'amount-due' : ''}>
                        {formatMoney(customer.currentDue)}
                      </td>
                      <td data-label="Last bill">{formatDate(customer.lastBillAt)}</td>
                      <td data-label="Last payment">{formatDate(customer.lastPaymentAt)}</td>
                      <td data-label="Bills">{customer.totalBills || 0}</td>
                      {shouldShowStatusColumn ? (
                        <td data-label="Status">
                          <span className={customer.isActive ? 'status-pill success' : 'status-pill muted'}>
                            {customer.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      ) : null}
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button
                            className="action-icon-btn"
                            type="button"
                            onClick={() => setSelectedCustomer(customer)}
                            aria-label="View"
                            title="View customer ledger"
                          >
                            <Eye size={16} aria-hidden="true" />
                          </button>
                          <button
                            className="action-icon-btn secondary-button"
                            type="button"
                            onClick={() => openEditForm(customer)}
                            aria-label="Edit"
                            title="Edit customer"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          {customer.isActive ? (
                            <button
                              className="action-icon-btn danger-button"
                              type="button"
                              onClick={() => setDeactivateCustomer(customer)}
                              aria-label="Deactivate"
                              title="Deactivate customer"
                            >
                              <UserX size={15} aria-hidden="true" />
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>

      {selectedCustomer ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <CustomerDetail
              bills={customerBills}
              customer={selectedCustomer}
              isLoadingLedger={isLoadingLedger}
              onClose={() => setSelectedCustomer(null)}
              onEdit={openEditForm}
              onPaymentSaved={async () => {
                await Promise.all([loadCustomers(), loadCustomerLedger()]);
              }}
              payments={customerPayments}
            />
          </div>
        </div>
      ) : null}

      {isFormOpen ? (
        <div className="modal-backdrop">
          <CustomerForm
            customer={editingCustomer}
            onCancel={() => setIsFormOpen(false)}
            onSaved={handleSaved}
            products={products}
          />
        </div>
      ) : null}

      {deactivateCustomer ? (
        <ConfirmDialog
          actionLabel="Deactivate customer"
          isBusy={isDeactivating}
          message={`${deactivateCustomer.name} will be hidden from new billing and payment flows, but their old ledger stays saved.`}
          onCancel={() => setDeactivateCustomer(null)}
          onConfirm={() => handleDeactivate(deactivateCustomer)}
          title="Deactivate customer?"
        />
      ) : null}
    </section>
  );
}

export default Customers;
