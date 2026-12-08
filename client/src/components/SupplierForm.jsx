import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { supplierApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import {
  isNonNegativeMoney,
  isPositiveMoney,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';
import { formatProductDisplayName } from '../utils/productHelpers.js';

const emptySupplierForm = {
  name: '',
  phone: '',
  address: '',
  openingDue: '0',
  notes: '',
  buyingRates: [],
};

const buyingRateModeOptions = [
  { value: 'carton', label: 'Per Carton' },
  { value: 'packet', label: 'Per Packet' },
  { value: 'piece', label: 'Per Piece' },
];

function validateSupplierFields(form, productsById, quick = false) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = 'Supplier name is required';
  } else if (form.name.trim().length > 100) {
    errors.name = 'Supplier name must be 100 characters or less';
  }

  if (form.phone.trim() && !isValidIndianPhone(form.phone)) {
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

  if (quick) {
    return errors;
  }

  const seenProducts = new Set();
  (form.buyingRates || []).forEach((entry, index) => {
    if (!entry.product && !entry.rate) {
      return;
    }

    if (!entry.product) {
      errors[`buyingRates.${index}.product`] = 'Select a product';
    } else if (!productsById.has(entry.product)) {
      errors[`buyingRates.${index}.product`] = 'Choose an active product from inventory';
    } else if (seenProducts.has(entry.product)) {
      errors[`buyingRates.${index}.product`] = 'Each product can only have one buying rate';
    } else {
      seenProducts.add(entry.product);
    }

    const decimals = entry.rateMode === 'piece' ? 4 : 2;
    if (!isPositiveMoney(entry.rate, decimals)) {
      errors[`buyingRates.${index}.rate`] = `Buying rate must be greater than zero (max ${decimals} decimals)`;
    }
  });

  return errors;
}

function SupplierForm({ supplier, onCancel, onSaved, products = [], quick = false }) {
  useEscapeKey(onCancel);
  const toast = useToast();
  const idPrefix = quick ? 'quick-supplier' : 'supplier';
  const [form, setForm] = useState(() =>
    supplier
      ? {
          name: supplier.name,
          phone: supplier.phone || '',
          address: supplier.address || '',
          openingDue: String(supplier.openingDue || 0),
          notes: supplier.notes || '',
          buyingRates: (supplier.buyingRates || []).map((entry) => ({
            product: entry.product || '',
            rate: String(entry.rate || ''),
            rateMode: entry.rateMode || 'carton',
          })),
        }
      : emptySupplierForm
  );
  const [showOptional, setShowOptional] = useState(() =>
    Boolean(supplier?.address || supplier?.notes)
  );
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const productsById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );
  const fieldErrors = useMemo(
    () => validateSupplierFields(form, productsById, quick),
    [form, productsById, quick]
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

  function addBuyingRateRow() {
    setForm((current) => ({
      ...current,
      buyingRates: [...current.buyingRates, { product: '', rate: '', rateMode: 'carton' }],
    }));
  }

  function updateBuyingRateRow(index, field, value) {
    setTouched((current) => ({ ...current, [`buyingRates.${index}.${field}`]: true }));
    setError('');
    setForm((current) => ({
      ...current,
      buyingRates: current.buyingRates.map((entry, idx) =>
        idx === index ? { ...entry, [field]: value } : entry
      ),
    }));
  }

  function removeBuyingRateRow(index) {
    setForm((current) => ({
      ...current,
      buyingRates: current.buyingRates.filter((_, idx) => idx !== index),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const touchedAll = { name: true, phone: true, openingDue: true, address: true, notes: true };
    if (!quick) {
      (form.buyingRates || []).forEach((_, index) => {
        touchedAll[`buyingRates.${index}.product`] = true;
        touchedAll[`buyingRates.${index}.rate`] = true;
      });
    }
    setTouched(touchedAll);

    const validationError = Object.values(fieldErrors)[0];
    setError(validationError || '');
    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim() ? normalizePhone(form.phone) : '',
        address: form.address.trim(),
        openingDue: Number(form.openingDue || 0),
        notes: form.notes.trim(),
        ...(quick
          ? {}
          : {
              buyingRates: (form.buyingRates || [])
                .filter((entry) => entry.product && entry.rate)
                .map((entry) => ({
                  product: entry.product,
                  rate: Number(entry.rate),
                  rateMode: entry.rateMode || 'carton',
                })),
            }),
      };

      const response = supplier
        ? await supplierApi.update(supplier.id, payload)
        : await supplierApi.create(payload);

      toast.success(supplier ? 'Supplier updated.' : quick ? 'Supplier added.' : 'Supplier saved.');
      onSaved(response.supplier);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save supplier';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  const panel = (
    <section
      className="form-panel"
      role={quick ? 'dialog' : undefined}
      aria-modal={quick ? 'true' : undefined}
      aria-labelledby={`${idPrefix}-form-title`}
    >
      <div className="form-panel-header">
        <div>
          <span>{supplier ? 'Edit supplier' : 'New supplier'}</span>
          <h2 id={`${idPrefix}-form-title`}>{supplier ? supplier.name : 'Add supplier'}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <label>
          Party / Supplier Name
          <input
            maxLength="100"
            name="name"
            onBlur={touchField}
            onChange={updateField}
            placeholder={quick ? 'Enter supplier name' : 'Enter supplier or party name'}
            required
            value={form.name}
            {...fieldProps(touchedError(fieldErrors, touched, 'name'), `${idPrefix}-name-error`)}
          />
          <FieldError id={`${idPrefix}-name-error`} message={touchedError(fieldErrors, touched, 'name')} />
        </label>

        <label>
          Phone (Optional)
          <input
            name="phone"
            onBlur={touchField}
            onChange={updateField}
            placeholder="10-digit mobile number"
            value={form.phone}
            {...fieldProps(touchedError(fieldErrors, touched, 'phone'), `${idPrefix}-phone-error`)}
          />
          <FieldError id={`${idPrefix}-phone-error`} message={touchedError(fieldErrors, touched, 'phone')} />
        </label>

        <label>
          {quick ? 'Opening Due' : 'Opening Due (Payable)'}
          <input
            disabled={Boolean(supplier)}
            min="0"
            name="openingDue"
            onBlur={touchField}
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.openingDue}
            {...fieldProps(touchedError(fieldErrors, touched, 'openingDue'), `${idPrefix}-opening-due-error`)}
          />
          <FieldError id={`${idPrefix}-opening-due-error`} message={touchedError(fieldErrors, touched, 'openingDue')} />
        </label>

        {!quick ? (
          <>
            <div className="field-wide">
              <button
                className="secondary-button"
                type="button"
                onClick={() => setShowOptional((current) => !current)}
              >
                {showOptional ? 'Hide address & notes' : 'Add address & notes (optional)'}
              </button>
            </div>

            {showOptional ? (
              <>
                <label className="field-wide">
                  Address
                  <textarea
                    maxLength="500"
                    name="address"
                    onBlur={touchField}
                    onChange={updateField}
                    rows="2"
                    value={form.address}
                    {...fieldProps(touchedError(fieldErrors, touched, 'address'), 'supplier-address-error')}
                  />
                  <FieldError id="supplier-address-error" message={touchedError(fieldErrors, touched, 'address')} />
                </label>

                <label className="field-wide">
                  Notes
                  <textarea
                    maxLength="500"
                    name="notes"
                    onBlur={touchField}
                    onChange={updateField}
                    rows="2"
                    value={form.notes}
                    {...fieldProps(touchedError(fieldErrors, touched, 'notes'), 'supplier-notes-error')}
                  />
                  <FieldError id="supplier-notes-error" message={touchedError(fieldErrors, touched, 'notes')} />
                </label>
              </>
            ) : null}

            <div className="field-wide form-section-title">
              <div>
                <span>Buying rates (Optional)</span>
                <p>Save agreed buying rates per product. These auto-fill when recording a new purchase.</p>
              </div>
              <button className="secondary-button btn-with-icon" type="button" onClick={addBuyingRateRow}>
                <Plus size={15} aria-hidden="true" />
                Add buying rate
              </button>
            </div>

            {form.buyingRates.map((entry, index) => (
              <div className="field-wide rate-override-row" key={`buying-rate-${index}`}>
                <label>
                  Product
                  <select
                    value={entry.product}
                    onChange={(event) => updateBuyingRateRow(index, 'product', event.target.value)}
                    {...fieldProps(
                      touchedError(fieldErrors, touched, `buyingRates.${index}.product`),
                      `buying-rate-product-error-${index}`
                    )}
                  >
                    <option value="">Select product</option>
                    {products.map((product) => (
                      <option key={product.id} value={product.id}>
                        {formatProductDisplayName(product)}
                      </option>
                    ))}
                  </select>
                  <FieldError
                    id={`buying-rate-product-error-${index}`}
                    message={touchedError(fieldErrors, touched, `buyingRates.${index}.product`)}
                  />
                </label>

                <label>
                  Rate Unit
                  <select
                    value={entry.rateMode}
                    onChange={(event) => updateBuyingRateRow(index, 'rateMode', event.target.value)}
                  >
                    {buyingRateModeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Buying Rate
                  <input
                    min={entry.rateMode === 'piece' ? '0.0001' : '0.01'}
                    step={entry.rateMode === 'piece' ? '0.0001' : '0.01'}
                    type="number"
                    value={entry.rate}
                    onChange={(event) => updateBuyingRateRow(index, 'rate', event.target.value)}
                    placeholder="Rate"
                    {...fieldProps(
                      touchedError(fieldErrors, touched, `buyingRates.${index}.rate`),
                      `buying-rate-value-error-${index}`
                    )}
                  />
                  <FieldError
                    id={`buying-rate-value-error-${index}`}
                    message={touchedError(fieldErrors, touched, `buyingRates.${index}.rate`)}
                  />
                </label>

                <button
                  className="action-icon-btn danger-button"
                  type="button"
                  onClick={() => removeBuyingRateRow(index)}
                  aria-label="Remove buying rate"
                  title="Remove buying rate"
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </>
        ) : null}

        {error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Save supplier'}
          </button>
        </div>
      </form>
    </section>
  );

  return quick ? <div className="modal-backdrop">{panel}</div> : panel;
}

export default SupplierForm;
