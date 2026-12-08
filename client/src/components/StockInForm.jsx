import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { productApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import { formatMoney as formatNumber } from '../utils/formatters.js';

const stockReasons = [
  { value: 'purchase', label: 'Purchase' },
  { value: 'return', label: 'Return' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'wastage', label: 'Wastage' },
];

const emptyStockForm = {
  type: 'in',
  quantity: '',
  reason: 'purchase',
  partyName: '',
  buyingRate: '',
  buyingRateMode: 'carton',
  note: '',
};

function validateStockFields(form, currentStock = 0) {
  const errors = {};
  const quantity = Number(form.quantity || 0);

  if (!form.quantity) {
    errors.quantity = 'Cartons to add is required';
  } else if (!Number.isFinite(quantity) || quantity <= 0) {
    errors.quantity = 'Cartons must be greater than zero';
  } else if (form.type === 'out' && quantity > Number(currentStock || 0)) {
    errors.quantity = `Cannot remove more than ${formatNumber(currentStock)} cartons`;
  }

  if (!['in', 'out'].includes(form.type)) {
    errors.type = 'Choose whether stock is coming in or going out';
  }

  if (form.note.length > 500) {
    errors.note = 'Stock note must be 500 characters or less';
  }

  if (form.partyName.length > 100) {
    errors.partyName = 'Party name must be 100 characters or less';
  }

  if (form.buyingRate !== '' && (!Number.isFinite(Number(form.buyingRate)) || Number(form.buyingRate) <= 0)) {
    errors.buyingRate = 'Buying rate must be greater than zero';
  }

  return errors;
}

function StockInForm({ product, onCancel, onSaved }) {
  useEscapeKey(onCancel);
  const toast = useToast();
  const [form, setForm] = useState(emptyStockForm);
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const fieldErrors = useMemo(() => validateStockFields(form, product.currentStock), [form, product.currentStock]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setError('');
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({ quantity: true, note: true });
    const validationError = fieldErrors.quantity || fieldErrors.partyName || fieldErrors.buyingRate || fieldErrors.note;
    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setError('');
    setIsSaving(true);

    try {
      await productApi.stockAdjust(product.id, {
        ...form,
        quantity: Number(form.quantity || 0),
        partyName: form.type === 'in' ? form.partyName.trim() : '',
        buyingRate: form.type === 'in' && form.buyingRate !== '' ? Number(form.buyingRate) : undefined,
        buyingRateMode: form.type === 'in' && form.buyingRate !== '' ? form.buyingRateMode : undefined,
      });
      toast.success('Stock updated.');
      onSaved();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to update stock';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="stock-form-title">
      <div className="form-panel-header">
        <div>
          <span>Stock adjustment</span>
          <h2 id="stock-form-title">{product.displayName}</h2>
          <p className="table-subtext">Current stock: {formatNumber(product.currentStock)} cartons</p>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <label>
          Movement Type
          <select
            name="type"
            onChange={(event) => {
              updateField(event);
              const nextType = event.target.value;
              setForm((current) => ({
                ...current,
                reason: nextType === 'out' ? 'wastage' : 'purchase',
              }));
            }}
            value={form.type}
          >
            <option value="in">Stock in</option>
            <option value="out">Stock out</option>
          </select>
          <FieldError id="stock-type-error" message={touchedError(fieldErrors, touched, 'type')} />
        </label>

        <label>
          Cartons
          <input
            min="0.01"
            name="quantity"
            onBlur={() => setTouched((current) => ({ ...current, quantity: true }))}
            onChange={updateField}
            required
            step="0.01"
            type="number"
            value={form.quantity}
            {...fieldProps(touchedError(fieldErrors, touched, 'quantity'), 'stock-in-quantity-error')}
          />
          <FieldError id="stock-in-quantity-error" message={touchedError(fieldErrors, touched, 'quantity')} />
        </label>

        <label>
          Stock Reason
          <select name="reason" onChange={updateField} value={form.reason}>
            {stockReasons
              .filter((reason) => (form.type === 'in' ? reason.value !== 'wastage' : reason.value !== 'purchase'))
              .map((reason) => (
                <option key={reason.value} value={reason.value}>
                  {reason.label}
                </option>
              ))}
          </select>
        </label>

        {form.type === 'in' && form.reason === 'purchase' ? (
          <>
            <label>
              Party Name (Optional)
              <input
                maxLength="100"
                name="partyName"
                onBlur={() => setTouched((current) => ({ ...current, partyName: true }))}
                onChange={updateField}
                placeholder="Supplier or party name"
                value={form.partyName}
                {...fieldProps(touchedError(fieldErrors, touched, 'partyName'), 'stock-in-party-error')}
              />
              <FieldError id="stock-in-party-error" message={touchedError(fieldErrors, touched, 'partyName')} />
            </label>

            <label>
              Buying Rate per Carton (Optional)
              <input
                min="0.0001"
                name="buyingRate"
                onBlur={() => setTouched((current) => ({ ...current, buyingRate: true }))}
                onChange={updateField}
                placeholder="Buying rate"
                step="0.0001"
                type="number"
                value={form.buyingRate}
                {...fieldProps(touchedError(fieldErrors, touched, 'buyingRate'), 'stock-in-buying-rate-error')}
              />
              <FieldError id="stock-in-buying-rate-error" message={touchedError(fieldErrors, touched, 'buyingRate')} />
            </label>
          </>
        ) : null}

        <label className="field-wide">
          Note
          <textarea
            maxLength="500"
            name="note"
            onBlur={() => setTouched((current) => ({ ...current, note: true }))}
            onChange={updateField}
            rows="3"
            value={form.note}
            {...fieldProps(touchedError(fieldErrors, touched, 'note'), 'stock-in-note-error')}
          />
          <FieldError id="stock-in-note-error" message={touchedError(fieldErrors, touched, 'note')} />
        </label>

        {error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Save adjustment'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default StockInForm;
