import React, { useEffect, useMemo, useState } from 'react';
import { productApi } from '../services/api';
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
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateProductForm(form, products, product?.id);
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
          <input maxLength="80" name="name" onChange={updateField} required value={form.name} />
        </label>

        <label>
          Category
          <select
            name="category"
            onChange={updateField}
            required
            value={form.category}
          >
            {productCategoryOptions.map((option) => (
              <option key={option} value={option}>
                {toTitleCase(option)}
              </option>
            ))}
          </select>
        </label>

        <label>
          Cup Size (ml)
          <input
            list="inventory-product-varieties"
            name="variety"
            onChange={updateField}
            placeholder="Enter cup size"
            required
            value={form.variety}
          />
        </label>

        <label>
          Cups per Packet
          <input
            min="1"
            name="packagingSize"
            onChange={updateField}
            placeholder="Enter cups per packet"
            required
            step="1"
            type="number"
            value={form.packagingSize}
          />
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
            onChange={updateField}
            required
            step="1"
            type="number"
            value={form.packetCountPerCarton}
          />
        </label>

        <label>
          Base Rate Type
          <select name="rateMode" onChange={updateField} value={form.rateMode}>
            <option value="packet">Per packet</option>
            <option value="piece">Per piece / cup</option>
          </select>
        </label>

        <label>
          Base Rate
          <input min="0.0001" name="rate" onChange={updateField} required step="0.0001" type="number" value={form.rate} />
        </label>

        <label>
          Opening Stock Cartons
          <input
            disabled={Boolean(product)}
            min="0"
            name="currentStock"
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.currentStock}
          />
        </label>

        <label>
          Low-Stock Threshold
          <input
            min="0"
            name="lowStockThreshold"
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.lowStockThreshold}
          />
        </label>

        <ProductCartonPricePreview form={form} />

        <datalist id="inventory-product-varieties">
          {cupSizeMlOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
        <label className="field-wide">
          Notes
          <textarea maxLength="500" name="notes" onChange={updateField} rows="3" value={form.notes} />
        </label>

        {error ? <p className="form-error field-wide">{error}</p> : null}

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
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const quantity = Number(form.quantity || 0);

    if (!Number.isFinite(quantity) || quantity <= 0) {
      const message = 'Cartons to add must be greater than zero';
      setError(message);
      toast.warning(message);
      return;
    }

    setError('');
    setIsSaving(true);

    try {
      await productApi.stockIn(product.id, {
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
          <span>Stock in</span>
          <h2 id="stock-form-title">{product.displayName}</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          X
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <label>
          Cartons to Add
          <input
            min="0.01"
            name="quantity"
            onChange={updateField}
            required
            step="0.01"
            type="number"
            value={form.quantity}
          />
        </label>

        <label>
          Stock Reason
          <select name="reason" onChange={updateField} value={form.reason}>
            {stockReasons.map((reason) => (
              <option key={reason.value} value={reason.value}>
                {reason.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field-wide">
          Note
          <textarea maxLength="500" name="note" onChange={updateField} rows="3" value={form.note} />
        </label>

        {error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Add stock'}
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
          Stock in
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
  const [viewProductDetail, setViewProductDetail] = useState(null);
  const [isProductDetailLoading, setIsProductDetailLoading] = useState(false);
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
    const confirmed = window.confirm(`Deactivate ${product.displayName}?`);
    if (!confirmed) {
      toast.info('Product deactivation cancelled.');
      return;
    }

    try {
      await productApi.deactivate(product.id);
      toast.success('Product deactivated.');
      await loadProducts();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to deactivate product';
      setError(message);
      toast.error(message);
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
                      <td>
                        <div className="product-title-cell">
                          <button className="table-link" type="button" onClick={() => openProductDetail(product)}>
                            {product.name}
                          </button>
                          <span>{product.categoryLabel} / {product.variety}ml</span>
                        </div>
                      </td>
                      <td>
                        <div className="spec-tags">
                          <span>{product.packagingSize} cups / packet</span>
                          <span>{product.packetCountPerCarton || 1} packets / carton</span>
                        </div>
                      </td>
                      <td>
                        <div className="carton-price-cell">
                          <strong>{formatNumber(baseCartonPrice(product))}</strong>
                          <span>{cartonFormula(product)}</span>
                        </div>
                      </td>
                      <td>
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
                      <td>
                        <span className={product.isLowStock ? 'status-pill warning' : 'status-pill success'}>
                          {product.isLowStock ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button type="button" onClick={() => openStockForm(product)}>
                            Stock in
                          </button>
                          <button type="button" onClick={() => openEditForm(product)}>
                            Edit
                          </button>
                          {product.isActive ? (
                            <button className="danger-button" type="button" onClick={() => handleDeactivate(product)}>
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
    </section>
  );
}

export default Inventory;
