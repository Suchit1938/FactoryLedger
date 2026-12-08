import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { productApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { FieldError, fieldProps, touchedError } from './FieldError.jsx';
import { useToast } from './ToastProvider.jsx';
import {
  emptyProductForm,
  nextProductFormForCategory,
  productCategoryOptions,
  toTitleCase,
  validateProductFields,
} from '../utils/productHelpers.js';

function ProductForm({ product, onCancel, onSaved, products, idPrefix = 'product' }) {
  useEscapeKey(onCancel);
  const toast = useToast();
  const [form, setForm] = useState(() =>
    product
      ? {
          name: product.name,
          category: product.category,
          variety: product.variety || '',
          unitLabel: product.unitLabel || 'pack',
          rateMode: product.rateMode || 'piece',
          rate: String(product.rate || ''),
          currentStock: String(product.currentStock || 0),
          lowStockThreshold: String(product.lowStockThreshold || 0),
          notes: product.notes || '',
        }
      : emptyProductForm
  );
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isPlastics = form.category === 'plastics';
  const fieldErrors = useMemo(
    () => validateProductFields(form, products, product?.id),
    [form, product?.id, products]
  );

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setError('');
    setForm((current) =>
      name === 'category'
        ? nextProductFormForCategory(current, value)
        : { ...current, [name]: value }
    );
  }

  function touchField(event) {
    setTouched((current) => ({ ...current, [event.target.name]: true }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({
      name: true,
      category: true,
      variety: true,
      rate: true,
      currentStock: true,
      lowStockThreshold: true,
      notes: true,
      productIdentity: true,
    });
    const validationError = Object.values(fieldErrors)[0];
    setError(validationError || '');

    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      const payload = {
        ...form,
        variety: form.variety.trim(),
        rateMode: 'piece',
        rate: Number(form.rate || 0),
        currentStock: Number(form.currentStock || 0),
        lowStockThreshold: Number(form.lowStockThreshold || 0),
      };

      if (product) {
        await productApi.update(product.id, payload);
      } else {
        await productApi.create(payload);
      }

      toast.success(product ? 'Product updated.' : 'Product saved.');
      onSaved();
    } catch (apiError) {
      const message = !apiError.response
        ? 'Cannot reach the backend server (port 5000). Please start the server and try again.'
        : apiError.response?.data?.message || 'Unable to save product';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby={`${idPrefix}-title`}>
      <div className="form-panel-header">
        <div>
          <span>{product ? 'Edit product' : 'New product'}</span>
          <h2 id={`${idPrefix}-title`}>{product ? product.displayName : 'Add product'}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form" title="Close">
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <div className="field-wide form-section-title">
          <span>Product identity</span>
          <p>Choose the category, product name, and size (optional for plastics). Packet and carton counts are entered during billing.</p>
        </div>

        <div className="form-row-3">
          <label>
            Category
            <select
              name="category"
              onBlur={touchField}
              onChange={updateField}
              required
              value={form.category}
              {...fieldProps(touchedError(fieldErrors, touched, 'category'), `${idPrefix}-category-error`)}
            >
              {productCategoryOptions.map((option) => (
                <option key={option} value={option}>
                  {toTitleCase(option)}
                </option>
              ))}
            </select>
            <FieldError id={`${idPrefix}-category-error`} message={touchedError(fieldErrors, touched, 'category')} />
          </label>

          <label>
            Product Name
            <input
              maxLength="80"
              name="name"
              onBlur={touchField}
              onChange={updateField}
              placeholder={isPlastics ? 'Enter the plastic product name' : 'Enter the product name'}
              required
              value={form.name}
              {...fieldProps(touchedError(fieldErrors, touched, 'name'), `${idPrefix}-name-error`)}
            />
            <FieldError id={`${idPrefix}-name-error`} message={touchedError(fieldErrors, touched, 'name')} />
          </label>

          <label>
            {isPlastics ? 'Size (Optional)' : 'Cup Size (ml)'}
            <input
              autoComplete="off"
              maxLength={isPlastics ? '30' : '4'}
              name="variety"
              onBlur={touchField}
              onChange={updateField}
              placeholder={isPlastics ? 'Enter the size (optional)' : 'Enter the cup size'}
              required={!isPlastics}
              value={form.variety}
              {...fieldProps(touchedError(fieldErrors, touched, 'variety'), `${idPrefix}-variety-error`)}
            />
            <FieldError id={`${idPrefix}-variety-error`} message={touchedError(fieldErrors, touched, 'variety')} />
          </label>
        </div>

        <div className="field-wide form-section-title">
          <span>Base rate (per piece) &amp; stock</span>
          <p>Set the default per-piece rate and stock levels. Customer rates override this during billing.</p>
        </div>

        <div className="form-row-3">
          <label>
            Base Rate (per piece)
            <input
              min="0.0001"
              name="rate"
              onBlur={touchField}
              onChange={updateField}
              placeholder="Enter the base rate per piece"
              required
              step="0.0001"
              type="number"
              value={form.rate}
              {...fieldProps(touchedError(fieldErrors, touched, 'rate'), `${idPrefix}-rate-error`)}
            />
            <FieldError id={`${idPrefix}-rate-error`} message={touchedError(fieldErrors, touched, 'rate')} />
          </label>

          <label>
            Opening Stock Cartons
            <input
              disabled={Boolean(product)}
              min="0"
              name="currentStock"
              onBlur={touchField}
              onChange={updateField}
              step="0.01"
              type="number"
              value={form.currentStock}
              {...fieldProps(touchedError(fieldErrors, touched, 'currentStock'), `${idPrefix}-stock-error`)}
            />
            <FieldError id={`${idPrefix}-stock-error`} message={touchedError(fieldErrors, touched, 'currentStock')} />
          </label>

          <label>
            Low-Stock Threshold
            <input
              min="0"
              name="lowStockThreshold"
              onBlur={touchField}
              onChange={updateField}
              step="0.01"
              type="number"
              value={form.lowStockThreshold}
              {...fieldProps(touchedError(fieldErrors, touched, 'lowStockThreshold'), `${idPrefix}-threshold-error`)}
            />
            <FieldError id={`${idPrefix}-threshold-error`} message={touchedError(fieldErrors, touched, 'lowStockThreshold')} />
          </label>
        </div>

        <label className="field-wide">
          Notes
          <textarea
            maxLength="500"
            name="notes"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.notes}
            {...fieldProps(touchedError(fieldErrors, touched, 'notes'), `${idPrefix}-notes-error`)}
          />
          <FieldError id={`${idPrefix}-notes-error`} message={touchedError(fieldErrors, touched, 'notes')} />
        </label>

        {touched.productIdentity && fieldErrors.productIdentity ? (
          <p className="form-error field-wide">{fieldErrors.productIdentity}</p>
        ) : error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Save product'}
          </button>
        </div>
      </form>
    </section>
  );
}

export default ProductForm;
