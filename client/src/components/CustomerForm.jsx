import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { customerApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import {
  isNonNegativeMoney,
  isPositiveMoney,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';
import { formatVarietyLabel, toTitleCase } from '../utils/productHelpers.js';

const emptyCustomerForm = {
  name: '',
  phone: '',
  address: '',
  openingDue: '0',
  creditLimit: '0',
  notes: '',
  rateOverrides: [],
};

function validateCustomerFields(form, cupSizesByCategory, productsById, quick = false) {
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

  if (!isNonNegativeMoney(form.creditLimit === '' ? 0 : form.creditLimit)) {
    errors.creditLimit = 'Credit limit must be 0 or greater with at most 2 decimal places';
  }

  if (form.address.length > 500) {
    errors.address = 'Address must be 500 characters or less';
  }

  if (form.notes.length > 500) {
    errors.notes = 'Notes must be 500 characters or less';
  }

  if (quick) {
    return errors;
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
    } else if (!rateOverride.variety) {
      errors[`rateOverrides.${index}.variety`] = 'Select cup size';
    } else if (!cupSizesByCategory.get(rateOverride.category)?.has(rateOverride.variety)) {
      errors[`rateOverrides.${index}.variety`] = 'Choose a cup size already added in products';
    }

    if (!isPositiveMoney(rateOverride.rate, 4)) {
      errors[`rateOverrides.${index}.rate`] = 'Rate (per piece) must be greater than zero and use at most 4 decimals';
    }

    if (rateOverride.category) {
      const key = isPlastics
        ? rateOverride.product
        : `${rateOverride.category.toLowerCase()}|${String(rateOverride.variety).toLowerCase()}`;
      if ((isPlastics && rateOverride.product) || (!isPlastics && rateOverride.variety)) {
        if (rateKeys.includes(key)) {
          errors[`rateOverrides.${index}.${isPlastics ? 'product' : 'variety'}`] =
            'Each product or cup size can have only one rate';
        }
        rateKeys.push(key);
      }
    }
  });

  return errors;
}

function baseRateHint(rateOverride, productsById, productsByCategory) {
  if (rateOverride.category === 'plastics') {
    const product = productsById.get(rateOverride.product);
    return product ? `Base: ${product.rate} / ${product.rateMode || 'piece'}` : '';
  }

  const matching = (productsByCategory.get(rateOverride.category) || []).filter(
    (product) => String(product.variety || '') === String(rateOverride.variety || '')
  );
  if (matching.length === 0) {
    return '';
  }

  const rates = Array.from(new Set(matching.map((p) => `${p.rate} / ${p.rateMode || 'piece'}`)));
  return `Base: ${rates.join(', ')}`;
}

function CustomerForm({ customer, onCancel, onSaved, products = [], quick = false }) {
  useEscapeKey(onCancel);
  const toast = useToast();
  const idPrefix = quick ? 'quick-customer' : 'customer';
  const [form, setForm] = useState(() =>
    customer
      ? {
          name: customer.name,
          phone: customer.phone,
          address: customer.address || '',
          openingDue: String(customer.openingDue || 0),
          creditLimit: String(customer.creditLimit || 0),
          notes: customer.notes || '',
          rateOverrides: (customer.rateOverrides || []).map((rateOverride) => ({
            product: rateOverride.product || '',
            category: rateOverride.category || '',
            variety: rateOverride.variety || '',
            rate: String(rateOverride.rate || 0),
            rateMode: 'piece',
          })),
        }
      : emptyCustomerForm
  );
  const [showOptional, setShowOptional] = useState(() =>
    Boolean(customer?.address || customer?.notes)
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
    () => validateCustomerFields(form, cupSizesByCategory, productsById, quick),
    [cupSizesByCategory, form, productsById, quick]
  );

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setError('');
    setForm((current) => ({ ...current, [name]: value }));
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
      creditLimit: true,
      address: true,
      notes: true,
      ...Object.fromEntries(
        (quick ? [] : form.rateOverrides || []).flatMap((_rateOverride, index) => [
          [`rateOverrides.${index}.category`, true],
          [`rateOverrides.${index}.variety`, true],
          [`rateOverrides.${index}.product`, true],
          [`rateOverrides.${index}.rate`, true],
        ])
      ),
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
      const activeOverrides = quick
        ? []
        : (form.rateOverrides || []).filter((rateOverride) =>
            rateOverride.category === 'plastics'
              ? Boolean(rateOverride.product)
              : Boolean(rateOverride.category && rateOverride.variety)
          );

      const payload = {
        ...form,
        phone: normalizePhone(form.phone),
        ...(customer ? {} : { openingDue: Number(form.openingDue || 0) }),
        ...(quick
          ? {}
          : {
              creditLimit: Number(form.creditLimit || 0),
              rateOverrides: activeOverrides.map((rateOverride) => ({
                product: rateOverride.category === 'plastics' ? rateOverride.product : undefined,
                category: rateOverride.category,
                variety: rateOverride.category === 'plastics' ? '' : rateOverride.variety,
                rate: Number(rateOverride.rate || 0),
                rateMode: 'piece',
              })),
            }),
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
    <section className="form-panel" aria-labelledby={`${idPrefix}-form-title`}>
      <div className="form-panel-header">
        <div>
          <span>{quick ? 'New customer' : customer ? 'Edit Customer' : 'New Customer'}</span>
          <h2 id={`${idPrefix}-form-title`}>
            {quick ? 'Add customer' : customer ? customer.name : 'Add Customer Ledger'}
          </h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <div className="field-wide form-section-title">
          <span>{quick ? 'Quick customer details' : 'Customer details'}</span>
          <p>
            {quick
              ? 'Enter name, 10-digit phone, and any opening due. Decided rates can be set later from Customers.'
              : 'Enter the customer name, 10-digit Indian mobile number, and initial opening due.'}
          </p>
        </div>

        <div className="form-row-3">
          <label>
            Customer Name
            <input
              maxLength="100"
              name="name"
              onBlur={touchField}
              onChange={updateField}
              placeholder="Enter customer name"
              required
              value={form.name}
              {...fieldProps(touchedError(fieldErrors, touched, 'name'), `${idPrefix}-name-error`)}
            />
            <FieldError id={`${idPrefix}-name-error`} message={touchedError(fieldErrors, touched, 'name')} />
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
              placeholder="10-digit mobile (optional 91)"
              required
              value={form.phone}
              {...fieldProps(touchedError(fieldErrors, touched, 'phone'), `${idPrefix}-phone-error`)}
            />
            <FieldError id={`${idPrefix}-phone-error`} message={touchedError(fieldErrors, touched, 'phone')} />
          </label>

          <label>
            Opening Due Balance
            <input
              disabled={Boolean(customer)}
              min="0"
              name="openingDue"
              onBlur={touchField}
              onChange={updateField}
              readOnly={Boolean(customer)}
              step="0.01"
              type="number"
              value={form.openingDue}
              {...fieldProps(touchedError(fieldErrors, touched, 'openingDue'), `${idPrefix}-opening-due-error`)}
            />
            <small className="field-hint">
              {customer
                ? 'Locked after creation; record payments to update due.'
                : 'Previous unpaid balance; sets initial due.'}
            </small>
            <FieldError id={`${idPrefix}-opening-due-error`} message={touchedError(fieldErrors, touched, 'openingDue')} />
          </label>

          {!quick ? (
            <label>
              Credit Limit (0 = No limit)
              <input
                min="0"
                name="creditLimit"
                onBlur={touchField}
                onChange={updateField}
                placeholder="0.00"
                step="0.01"
                type="number"
                value={form.creditLimit ?? '0'}
                {...fieldProps(touchedError(fieldErrors, touched, 'creditLimit'), `${idPrefix}-credit-limit-error`)}
              />
              <small className="field-hint">Shows a warning during billing if total due exceeds this limit.</small>
              <FieldError id={`${idPrefix}-credit-limit-error`} message={touchedError(fieldErrors, touched, 'creditLimit')} />
            </label>
          ) : null}
        </div>

        {!quick ? (
          <div className="field-wide rate-list-editor">
            <div className="table-header-row">
              <div>
                <h2>Decided Rates</h2>
                <p className="table-subtext">Set custom per-piece rates for paper cup categories/sizes or plastic products in inventory.</p>
              </div>
              <button
                className="secondary-button btn-with-icon"
                type="button"
                onClick={addRateOverride}
                disabled={categoryOptions.length === 0}
              >
                <Plus size={15} aria-hidden="true" />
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
                        {...fieldProps(
                          touchedError(fieldErrors, touched, `rateOverrides.${index}.category`),
                          `customer-rate-${index}-category-error`
                        )}
                      >
                        <option value="">Select the product category</option>
                        {categoryOptions.map((category) => (
                          <option key={category} value={category}>
                            {toTitleCase(category)}
                          </option>
                        ))}
                      </select>
                      <FieldError
                        id={`customer-rate-${index}-category-error`}
                        message={touchedError(fieldErrors, touched, `rateOverrides.${index}.category`)}
                      />
                    </label>

                    {rateOverride.category === 'plastics' ? (
                      <label>
                        Plastic Product
                        <select
                          onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.product`]: true }))}
                          onChange={(event) => updateRateOverride(index, 'product', event.target.value)}
                          required
                          value={rateOverride.product || ''}
                          {...fieldProps(
                            touchedError(fieldErrors, touched, `rateOverrides.${index}.product`),
                            `customer-rate-${index}-product-error`
                          )}
                        >
                          <option value="">Select plastic product</option>
                          {(productsByCategory.get('plastics') || []).map((plasticProduct) => (
                            <option key={plasticProduct.id} value={plasticProduct.id}>
                              {plasticProduct.name}{plasticProduct.variety ? ` (${formatVarietyLabel(plasticProduct.variety)})` : ''}
                            </option>
                          ))}
                        </select>
                        <FieldError
                          id={`customer-rate-${index}-product-error`}
                          message={touchedError(fieldErrors, touched, `rateOverrides.${index}.product`)}
                        />
                      </label>
                    ) : (
                      <label>
                        Cup Size (ml)
                        <select
                          onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.variety`]: true }))}
                          onChange={(event) => updateRateOverride(index, 'variety', event.target.value)}
                          required
                          value={rateOverride.variety}
                          {...fieldProps(
                            touchedError(fieldErrors, touched, `rateOverrides.${index}.variety`),
                            `customer-rate-${index}-variety-error`
                          )}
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
                        <FieldError
                          id={`customer-rate-${index}-variety-error`}
                          message={touchedError(fieldErrors, touched, `rateOverrides.${index}.variety`)}
                        />
                      </label>
                    )}

                    <label>
                      Customer Rate (per piece)
                      <input
                        min="0.0001"
                        onBlur={() => setTouched((current) => ({ ...current, [`rateOverrides.${index}.rate`]: true }))}
                        onChange={(event) => updateRateOverride(index, 'rate', event.target.value)}
                        placeholder="Enter per-piece rate"
                        required
                        step="0.0001"
                        type="number"
                        value={rateOverride.rate}
                        {...fieldProps(
                          touchedError(fieldErrors, touched, `rateOverrides.${index}.rate`),
                          `customer-rate-${index}-amount-error`
                        )}
                      />
                      {baseRateHint(rateOverride, productsById, productsByCategory) ? (
                        <small className="field-hint">
                          {baseRateHint(rateOverride, productsById, productsByCategory)}
                        </small>
                      ) : null}
                      <FieldError
                        id={`customer-rate-${index}-amount-error`}
                        message={touchedError(fieldErrors, touched, `rateOverrides.${index}.rate`)}
                      />
                    </label>

                    <button
                      className="btn-danger-soft btn-with-icon rate-remove-btn"
                      type="button"
                      onClick={() => removeRateOverride(index)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        <div className="field-wide form-section-title">
          <div className="section-header-row">
            <div>
              <span>Optional details</span>
              <p>
                {quick
                  ? 'Add shop address or notes only if needed right now.'
                  : 'Address and notes help with delivery, reminders, and ledger follow-up.'}
              </p>
            </div>
            <button
              className="secondary-button compact-button"
              type="button"
              onClick={() => setShowOptional((current) => !current)}
            >
              {showOptional ? 'Hide details' : 'Add address / notes'}
            </button>
          </div>
        </div>

        {showOptional ? (
          <>
            <label>
              Address / Delivery Area
              <textarea
                maxLength="500"
                name="address"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Optional shop or delivery area"
                rows="2"
                value={form.address}
                {...fieldProps(touchedError(fieldErrors, touched, 'address'), `${idPrefix}-address-error`)}
              />
              <FieldError id={`${idPrefix}-address-error`} message={touchedError(fieldErrors, touched, 'address')} />
            </label>

            <label>
              Customer Notes
              <textarea
                maxLength="500"
                name="notes"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Optional payment terms or reminders"
                rows="2"
                value={form.notes}
                {...fieldProps(touchedError(fieldErrors, touched, 'notes'), `${idPrefix}-notes-error`)}
              />
              <FieldError id={`${idPrefix}-notes-error`} message={touchedError(fieldErrors, touched, 'notes')} />
            </label>
          </>
        ) : null}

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

export default CustomerForm;
