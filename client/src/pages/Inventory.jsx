import React, { useEffect, useMemo, useState } from 'react';
import { productApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { isPositiveMoney } from '../utils/validation.js';

const stockReasons = [
  { value: 'purchase', label: 'Purchase' },
  { value: 'return', label: 'Return' },
  { value: 'adjustment', label: 'Adjustment' },
  { value: 'wastage', label: 'Wastage' },
];

const emptyProductForm = {
  name: 'Paper Tea Cup',
  category: 'non-spectra',
  variety: '55',
  packagingSize: '24',
  unitLabel: 'pack',
  packetCountPerCarton: '224',
  rateMode: 'piece',
  rate: '0',
  currentStock: '0',
  lowStockThreshold: '0',
  notes: '',
};

const productCategoryOptions = ['non-spectra', 'spectra'];
const cupSizeMlOptions = ['55', '85', '110'];

const emptyStockForm = {
  type: 'in',
  quantity: '',
  reason: 'purchase',
  note: '',
};

function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function formatRate(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 4,
    minimumFractionDigits: 4,
  });
}

function basePacketRate(product) {
  const rate = Number(product?.rate || 0);
  const cupsPerPacket = Number(product?.packagingSize || 0);

  if (product?.rateMode === 'piece') {
    return cupsPerPacket * rate;
  }

  return rate;
}

function baseCartonPrice(product) {
  return basePacketRate(product) * Number(product?.packetCountPerCarton || 0);
}

function cartonFormula(product) {
  if (!product) {
    return '';
  }

  if (product.rateMode === 'piece') {
    return `${product.packagingSize || 0} * ${formatRate(product.rate)} * ${product.packetCountPerCarton || 0}`;
  }

  return `${formatRate(product.rate)} * ${product.packetCountPerCarton || 0}`;
}

function stockRatio(product) {
  const threshold = Number(product?.lowStockThreshold || 0);
  const stock = Number(product?.currentStock || 0);

  if (threshold <= 0) {
    return stock > 0 ? 100 : 0;
  }

  return Math.min(100, Math.round((stock / threshold) * 100));
}

function toTitleCase(value) {
  return String(value || '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function normalizeProductPart(value) {
  return String(value || '').trim().toLowerCase();
}

function productIdentityKey(product) {
  return [
    normalizeProductPart(product.category),
    normalizeProductPart(product.variety),
    normalizeProductPart(product.packagingSize),
    String(Number(product.packetCountPerCarton || 0)),
  ].join('|');
}

function validateProductForm(form, existingProducts = [], editingProductId) {
  if (!form.name.trim()) {
    return 'Product name is required';
  }

  if (!form.category.trim()) {
    return 'Category is required';
  }

  if (!form.variety.trim()) {
    return 'Cup size ml is required';
  }

  if (!/^\d{1,4}$/.test(form.variety.trim())) {
    return 'Cup size ml must be a whole number';
  }

  if (!form.packagingSize.trim()) {
    return 'Cups per packet is required';
  }

  if (!Number.isInteger(Number(form.packagingSize)) || Number(form.packagingSize) < 1) {
    return 'Cups per packet must be a whole number greater than zero';
  }

  if (!Number.isInteger(Number(form.packetCountPerCarton)) || Number(form.packetCountPerCarton) < 1) {
    return 'Packets per carton must be a whole number greater than zero';
  }

  if (!isPositiveMoney(form.rate, 4)) {
    return 'Base rate must be greater than zero and use at most 4 decimal places';
  }

  if (!Number.isFinite(Number(form.currentStock)) || Number(form.currentStock) < 0) {
    return 'Opening stock cannot be negative';
  }

  if (!Number.isFinite(Number(form.lowStockThreshold)) || Number(form.lowStockThreshold) < 0) {
    return 'Low-stock threshold cannot be negative';
  }

  if (form.name.length > 80 || form.notes.length > 500) {
    return 'Product name must be 80 characters or less and notes must be 500 characters or less';
  }

  const duplicate = existingProducts.find((product) => (
    product.id !== editingProductId && productIdentityKey(product) === productIdentityKey(form)
  ));

  if (duplicate) {
    return 'This product is already added with the same category, cup size, cups per packet, and packets per carton';
  }

  return '';
}

function validateProductFields(form, existingProducts = [], editingProductId) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = 'Product name is required';
  } else if (form.name.length > 80) {
    errors.name = 'Product name must be 80 characters or less';
  }

  if (!form.category.trim()) {
    errors.category = 'Category is required';
  }

  if (!form.variety.trim()) {
    errors.variety = 'Cup size ml is required';
  } else if (!/^\d{1,4}$/.test(form.variety.trim())) {
    errors.variety = 'Cup size ml must be a whole number';
  }

  if (!form.packagingSize.trim()) {
    errors.packagingSize = 'Cups per packet is required';
  } else if (!Number.isInteger(Number(form.packagingSize)) || Number(form.packagingSize) < 1) {
    errors.packagingSize = 'Cups per packet must be a whole number greater than zero';
  }

  if (!Number.isInteger(Number(form.packetCountPerCarton)) || Number(form.packetCountPerCarton) < 1) {
    errors.packetCountPerCarton = 'Packets per carton must be a whole number greater than zero';
  }

  if (!isPositiveMoney(form.rate, 4)) {
    errors.rate = 'Base rate must be greater than zero and use at most 4 decimal places';
  }

  if (!Number.isFinite(Number(form.currentStock)) || Number(form.currentStock) < 0) {
    errors.currentStock = 'Opening stock cannot be negative';
  }

  if (!Number.isFinite(Number(form.lowStockThreshold)) || Number(form.lowStockThreshold) < 0) {
    errors.lowStockThreshold = 'Low-stock threshold cannot be negative';
  }

  if (form.notes.length > 500) {
    errors.notes = 'Notes must be 500 characters or less';
  }

  const duplicate = existingProducts.find((item) => (
    item.id !== editingProductId && productIdentityKey(item) === productIdentityKey(form)
  ));

  if (duplicate) {
    errors.productIdentity = 'This product is already added with the same category, cup size, cups per packet, and packets per carton';
  }

  return errors;
}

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

  return errors;
}

function ProductCartonPricePreview({ form }) {
  const packagingSize = Number(form.packagingSize || 0);
  const rate = Number(form.rate || 0);
  const packetsPerCarton = Number(form.packetCountPerCarton || 0);
  const packetRate = form.rateMode === 'piece' ? packagingSize * rate : rate;
  const cartonValue = packetRate * packetsPerCarton;
  const formula = form.rateMode === 'piece'
    ? `${packagingSize || 'cups/packet'} * ${formatRate(rate)} * ${packetsPerCarton || 'packets/carton'}`
    : `${formatRate(rate)} * ${packetsPerCarton || 'packets/carton'}`;

  return (
    <div className="field-wide product-form-preview">
      <span>Base Carton Price</span>
      <strong>{formatNumber(cartonValue)}</strong>
      <small>{formula}</small>
      <small>Customer pricing can override this base rate during billing.</small>
    </div>
  );
}

function ProductForm({ product, onCancel, onSaved, products }) {
  const toast = useToast();
  const [form, setForm] = useState(() =>
    product
      ? {
          name: product.name,
          category: product.category,
          variety: product.variety,
          packagingSize: product.packagingSize,
          unitLabel: product.unitLabel,
          packetCountPerCarton: String(product.packetCountPerCarton || 1),
          rateMode: product.rateMode || 'packet',
          rate: String(product.rate || 0),
          currentStock: String(product.currentStock || 0),
          lowStockThreshold: String(product.lowStockThreshold || 0),
          notes: product.notes || '',
        }
      : emptyProductForm
  );
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const fieldErrors = useMemo(
    () => validateProductFields(form, products, product?.id),
    [form, product?.id, products]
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

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({
      name: true,
      category: true,
      variety: true,
      packagingSize: true,
      packetCountPerCarton: true,
      rate: true,
      currentStock: true,
      lowStockThreshold: true,
      notes: true,
      productIdentity: true,
    });
    const validationError = Object.values(fieldErrors)[0] || validateProductForm(form, products, product?.id);
    setError(validationError);

    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      const payload = {
        ...form,
        rate: Number(form.rate || 0),
        packetCountPerCarton: Number(form.packetCountPerCarton || 1),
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
      const message = apiError.response?.data?.message || 'Unable to save product';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="product-form-title">
      <div className="form-panel-header">
        <div>
          <span>{product ? 'Edit product' : 'New cup product'}</span>
          <h2 id="product-form-title">{product ? product.displayName : 'Add paper tea cup'}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          X
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <div className="field-wide form-section-title">
          <span>Product identity</span>
          <p>Choose the category and cup size, then enter the packet and carton counts used by the factory.</p>
        </div>

        <label>
          Product Name
          <input
            maxLength="80"
            name="name"
            onBlur={touchField}
            onChange={updateField}
            required
            value={form.name}
            {...fieldProps(touchedError(fieldErrors, touched, 'name'), 'inventory-product-name-error')}
          />
          <FieldError id="inventory-product-name-error" message={touchedError(fieldErrors, touched, 'name')} />
        </label>

        <label>
          Category
          <select
            name="category"
            onBlur={touchField}
            onChange={updateField}
            required
            value={form.category}
            {...fieldProps(touchedError(fieldErrors, touched, 'category'), 'inventory-product-category-error')}
          >
            {productCategoryOptions.map((option) => (
              <option key={option} value={option}>
                {toTitleCase(option)}
              </option>
            ))}
          </select>
          <FieldError id="inventory-product-category-error" message={touchedError(fieldErrors, touched, 'category')} />
        </label>

        <label>
          Cup Size (ml)
          <input
            list="inventory-product-varieties"
            name="variety"
            onBlur={touchField}
            onChange={updateField}
            placeholder="Enter cup size"
            required
            value={form.variety}
            {...fieldProps(touchedError(fieldErrors, touched, 'variety'), 'inventory-product-variety-error')}
          />
          <FieldError id="inventory-product-variety-error" message={touchedError(fieldErrors, touched, 'variety')} />
        </label>

        <label>
          Cups per Packet
          <input
            min="1"
            name="packagingSize"
            onBlur={touchField}
            onChange={updateField}
            placeholder="Enter cups per packet"
            required
            step="1"
            type="number"
            value={form.packagingSize}
            {...fieldProps(touchedError(fieldErrors, touched, 'packagingSize'), 'inventory-product-packaging-error')}
          />
          <FieldError id="inventory-product-packaging-error" message={touchedError(fieldErrors, touched, 'packagingSize')} />
        </label>

        <div className="field-wide form-section-title">
          <span>Carton and base rate</span>
          <p>Set the default product rate. Customer-specific rates are set from the customer profile and override this during billing.</p>
        </div>

        <label>
          Packets per Carton
          <input
            min="1"
            name="packetCountPerCarton"
            onBlur={touchField}
            onChange={updateField}
            required
            step="1"
            type="number"
            value={form.packetCountPerCarton}
            {...fieldProps(touchedError(fieldErrors, touched, 'packetCountPerCarton'), 'inventory-product-packets-error')}
          />
          <FieldError id="inventory-product-packets-error" message={touchedError(fieldErrors, touched, 'packetCountPerCarton')} />
        </label>

        <label>
          Base Rate Unit
          <select name="rateMode" onBlur={touchField} onChange={updateField} value={form.rateMode}>
            <option value="packet">Per packet</option>
            <option value="piece">Per cup</option>
          </select>
        </label>

        <label>
          Base Rate
          <input
            min="0.0001"
            name="rate"
            onBlur={touchField}
            onChange={updateField}
            required
            step="0.0001"
            type="number"
            value={form.rate}
            {...fieldProps(touchedError(fieldErrors, touched, 'rate'), 'inventory-product-rate-error')}
          />
          <FieldError id="inventory-product-rate-error" message={touchedError(fieldErrors, touched, 'rate')} />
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
            {...fieldProps(touchedError(fieldErrors, touched, 'currentStock'), 'inventory-product-stock-error')}
          />
          <FieldError id="inventory-product-stock-error" message={touchedError(fieldErrors, touched, 'currentStock')} />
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
            {...fieldProps(touchedError(fieldErrors, touched, 'lowStockThreshold'), 'inventory-product-threshold-error')}
          />
          <FieldError id="inventory-product-threshold-error" message={touchedError(fieldErrors, touched, 'lowStockThreshold')} />
        </label>

        <ProductCartonPricePreview form={form} />

        <datalist id="inventory-product-varieties">
          {cupSizeMlOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
        <label className="field-wide">
          Notes
          <textarea
            maxLength="500"
            name="notes"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.notes}
            {...fieldProps(touchedError(fieldErrors, touched, 'notes'), 'inventory-product-notes-error')}
          />
          <FieldError id="inventory-product-notes-error" message={touchedError(fieldErrors, touched, 'notes')} />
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

function StockInForm({ product, onCancel, onSaved }) {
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
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({ quantity: true, note: true });
    const validationError = fieldErrors.quantity || fieldErrors.note;
    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    const quantity = Number(form.quantity || 0);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      const message = 'Cartons must be greater than zero';
      setError(message);
      toast.warning(message);
      return;
    }

    if (form.type === 'out' && quantity > Number(product.currentStock || 0)) {
      const message = `Cannot remove more than ${formatNumber(product.currentStock)} cartons`;
      setError(message);
      toast.warning(message);
      return;
    }

    setError('');
    setIsSaving(true);

    try {
      await productApi.stockAdjust(product.id, {
        ...form,
        quantity,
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
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          X
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <label>
          Movement Type
          <select name="type" onChange={(event) => {
            updateField(event);
            const nextType = event.target.value;
            setForm((current) => ({
              ...current,
              reason: nextType === 'out' ? 'wastage' : 'purchase',
            }));
          }} value={form.type}>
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

function ProductDetailWindow({ detail, isLoading, onClose, onEdit, onStockIn }) {
  const product = detail?.product;
  const movements = detail?.movements || [];

  if (isLoading || !product) {
    return (
      <section className="workspace-panel product-detail-window">
        <div className="detail-header">
          <div>
            <span className="detail-eyebrow">Product details</span>
            <h2>Loading product...</h2>
          </div>
          <button className="secondary-button" type="button" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="empty-copy">Loading product details and stock movement...</p>
      </section>
    );
  }

  return (
    <section className="workspace-panel product-detail-window">
      <div className="detail-header">
        <div>
          <span className="detail-eyebrow">Product details</span>
          <span className={product.isActive ? 'status-pill success' : 'status-pill muted'}>
            {product.isActive ? 'Active' : 'Inactive'}
          </span>
          <h2>{product.name}</h2>
          <p>{product.categoryLabel} / {product.variety}ml</p>
        </div>
        <button className="secondary-button" type="button" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="customer-ledger-summary">
        <div>
          <span>Current stock</span>
          <strong className={product.isLowStock ? 'amount-due' : ''}>{formatNumber(product.currentStock)}</strong>
        </div>
        <div>
          <span>Low threshold</span>
          <strong>{formatNumber(product.lowStockThreshold)}</strong>
        </div>
        <div>
          <span>Cups / packet</span>
          <strong>{product.packagingSize}</strong>
        </div>
        <div>
          <span>Packets / carton</span>
          <strong>{product.packetCountPerCarton}</strong>
        </div>
      </div>

      <div className="product-pricing-panel">
        <span>Pricing</span>
        <strong>{product.name}</strong>
        <p>{cartonFormula(product)} = {formatNumber(baseCartonPrice(product))}</p>
      </div>

      <div className="quick-actions">
        <button type="button" onClick={() => onStockIn(product)}>
          Adjust stock
        </button>
        <button type="button" onClick={() => onEdit(product)}>
          Edit product
        </button>
      </div>

      <div className="ledger-section">
        <div className="table-header-row">
          <h2>Stock movement</h2>
          <span>{movements.length} recent</span>
        </div>

        {movements.length === 0 ? (
          <p className="empty-copy">No stock movement found for this product yet.</p>
        ) : (
          <div className="table-shell customer-ledger-table-shell">
            <table className="customer-ledger-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Previous</th>
                  <th>New</th>
                  <th>Reason</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <td>{new Date(movement.createdAt).toLocaleDateString('en-IN')}</td>
                    <td>
                      <span className={movement.type === 'in' ? 'status-pill success' : 'status-pill warning'}>
                        {movement.type}
                      </span>
                    </td>
                    <td>{formatNumber(movement.quantity)}</td>
                    <td>{formatNumber(movement.previousStock)}</td>
                    <td>{formatNumber(movement.newStock)}</td>
                    <td className="text-capitalize">{movement.reason}</td>
                    <td>{movement.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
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

function Inventory() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [category, setCategory] = useState('all');
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [isStockFormOpen, setIsStockFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [stockProduct, setStockProduct] = useState(null);
  const [deactivateProduct, setDeactivateProduct] = useState(null);
  const [viewProductDetail, setViewProductDetail] = useState(null);
  const [isProductDetailLoading, setIsProductDetailLoading] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const lowStockCount = useMemo(
    () => products.filter((product) => product.isLowStock && product.isActive).length,
    [products]
  );
  const totalStockCartons = useMemo(
    () => products.reduce((total, product) => total + Number(product.currentStock || 0), 0),
    [products]
  );
  const activeProductCount = useMemo(
    () => products.filter((product) => product.isActive).length,
    [products]
  );
  const categoryOptions = useMemo(
    () => Array.from(new Set(products.map((product) => product.category).filter(Boolean))).sort(),
    [products]
  );
  const varietyOptions = useMemo(
    () => Array.from(new Set(products.map((product) => product.variety).filter(Boolean))).sort(),
    [products]
  );

  async function loadProducts() {
    setIsLoading(true);
    setError('');

    try {
      const params = { search, status };
      if (category !== 'all') {
        params.category = category;
      }
      const response = await productApi.list(params);
      setProducts(response.products);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load products';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(loadProducts, 250);
    return () => window.clearTimeout(timer);
  }, [search, status, category]);

  function openAddForm() {
    setEditingProduct(null);
    setIsProductFormOpen(true);
  }

  function openEditForm(product) {
    setEditingProduct(product);
    setIsProductFormOpen(true);
  }

  function openStockForm(product) {
    setStockProduct(product);
    setIsStockFormOpen(true);
  }

  async function openProductDetail(product) {
    setIsProductDetailLoading(true);
    setViewProductDetail({ product, movements: [] });

    try {
      const response = await productApi.get(product.id);
      setViewProductDetail(response);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load product details';
      setError(message);
      toast.error(message);
      setViewProductDetail(null);
    } finally {
      setIsProductDetailLoading(false);
    }
  }

  async function handleSaved() {
    setIsProductFormOpen(false);
    setIsStockFormOpen(false);
    setEditingProduct(null);
    setStockProduct(null);
    await loadProducts();
  }

  async function handleDeactivate(product) {
    setIsDeactivating(true);
    try {
      await productApi.deactivate(product.id);
      toast.success('Product deactivated.');
      setDeactivateProduct(null);
      await loadProducts();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to deactivate product';
      setError(message);
      toast.error(message);
    } finally {
      setIsDeactivating(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Stock / Inventory</span>
          <h1>Paper tea cup products</h1>
        </div>
        <button type="button" onClick={openAddForm}>
          Add product
        </button>
      </header>

      <div className="metric-grid">
        <article className="metric-card">
          <span>Active products</span>
          <strong>{activeProductCount}</strong>
        </article>
        <article className="metric-card">
          <span>Low-stock alerts</span>
          <strong className={lowStockCount > 0 ? 'amount-due' : ''}>{lowStockCount}</strong>
        </article>
        <article className="metric-card">
          <span>Stock cartons</span>
          <strong>{formatNumber(totalStockCartons)}</strong>
        </article>
        <article className="metric-card">
          <span>Cup sizes</span>
          <strong>{varietyOptions.length}</strong>
        </article>
      </div>

      <section className="toolbar-panel inventory-toolbar">
        <label>
          Search products
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products"
            value={search}
          />
        </label>

        <label>
          Category
          <select onChange={(event) => setCategory(event.target.value)} value={category}>
            <option value="all">All</option>
            {categoryOptions.map((item) => (
              <option key={item} value={item}>
                {toTitleCase(item)}
              </option>
            ))}
          </select>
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

      <div className="inventory-workspace">
        <section className="workspace-panel customer-list-panel">
          <div className="table-header-row">
            <div>
              <h2>Cup products</h2>
              <p className="table-subtext">Scan packing, carton price, and stock condition from one row.</p>
            </div>
            <span>{products.length} shown</span>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading products...</p>
          ) : products.length === 0 ? (
            <div className="empty-state">
              <strong>{search ? 'No matching products' : 'No products yet'}</strong>
              <p>
                {search
                  ? 'Add this product if it is new, or try a different cup size, category, or packet count.'
                  : 'Add paper tea cup products with the category, cup size, cups per packet, and carton packing used in your factory.'}
              </p>
              <button type="button" onClick={openAddForm}>
                Add Product
              </button>
            </div>
          ) : (
            <div className="table-shell inventory-table-shell">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Packing</th>
                    <th>Base Carton</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td data-label="Product">
                        <div className="product-title-cell">
                          <button className="table-link" type="button" onClick={() => openProductDetail(product)}>
                            {product.name}
                          </button>
                          <span>{product.categoryLabel} / {product.variety}ml</span>
                        </div>
                      </td>
                      <td data-label="Packing">
                        <div className="spec-tags">
                          <span>{product.packagingSize} cups / packet</span>
                          <span>{product.packetCountPerCarton || 1} packets / carton</span>
                        </div>
                      </td>
                      <td data-label="Base carton">
                        <div className="carton-price-cell">
                          <strong>{formatNumber(baseCartonPrice(product))}</strong>
                          <span>{cartonFormula(product)}</span>
                        </div>
                      </td>
                      <td data-label="Stock">
                        <div className={product.isLowStock ? 'stock-cell is-low' : 'stock-cell'}>
                          <div>
                            <strong>{formatNumber(product.currentStock)}</strong>
                            <span>cartons</span>
                          </div>
                          <div className="stock-bar" aria-hidden="true">
                            <span style={{ width: `${stockRatio(product)}%` }} />
                          </div>
                        </div>
                      </td>
                      <td data-label="Status">
                        <span className={product.isLowStock ? 'status-pill warning' : 'status-pill success'}>
                          {product.isLowStock ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button type="button" onClick={() => openStockForm(product)}>
                            Adjust
                          </button>
                          <button type="button" onClick={() => openEditForm(product)}>
                            Edit
                          </button>
                          {product.isActive ? (
                            <button className="danger-button" type="button" onClick={() => setDeactivateProduct(product)}>
                              Deactivate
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

      {isProductFormOpen ? (
        <div className="modal-backdrop">
          <ProductForm
            product={editingProduct}
            onCancel={() => setIsProductFormOpen(false)}
            onSaved={handleSaved}
            products={products}
          />
        </div>
      ) : null}

      {viewProductDetail ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <ProductDetailWindow
              detail={viewProductDetail}
              isLoading={isProductDetailLoading}
              onClose={() => setViewProductDetail(null)}
              onEdit={(product) => {
                setViewProductDetail(null);
                openEditForm(product);
              }}
              onStockIn={(product) => {
                setViewProductDetail(null);
                openStockForm(product);
              }}
            />
          </div>
        </div>
      ) : null}

      {isStockFormOpen && stockProduct ? (
        <div className="modal-backdrop">
          <StockInForm product={stockProduct} onCancel={() => setIsStockFormOpen(false)} onSaved={handleSaved} />
        </div>
      ) : null}

      {deactivateProduct ? (
        <ConfirmDialog
          actionLabel="Deactivate product"
          isBusy={isDeactivating}
          message={`${deactivateProduct.displayName} will be hidden from new bills, but old bills and stock movement history stay saved.`}
          onCancel={() => setDeactivateProduct(null)}
          onConfirm={() => handleDeactivate(deactivateProduct)}
          title="Deactivate product?"
        />
      ) : null}
    </section>
  );
}

export default Inventory;
