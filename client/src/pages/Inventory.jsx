import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArchiveX,
  ArrowLeftRight,
  ClipboardCheck,
  PackagePlus,
  Pencil,
  ShoppingCart,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useOptionalAuth } from '../auth/AuthContext';
import { productApi, settingsApi } from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import ProductDetailWindow from '../components/ProductDetailWindow.jsx';
import ProductForm from '../components/ProductForm.jsx';
import StockInForm from '../components/StockInForm.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import useEscapeKey from '../hooks/useEscapeKey.js';
import {
  formatVarietyLabel,
  toTitleCase,
} from '../utils/productHelpers.js';
import { formatMoney as formatNumber, formatRate as formatBaseRate, roundMoney } from '../utils/formatters.js';

const formatRate = (value) => formatBaseRate(value, 4);

function stockRatio(product) {
  const threshold = Number(product?.lowStockThreshold || 0);
  const stock = Number(product?.currentStock || 0);

  if (threshold <= 0) {
    return stock > 0 ? 100 : 0;
  }

  return Math.min(100, Math.round((stock / threshold) * 100));
}

function Inventory() {
  const { user } = useOptionalAuth() || {};
  const isOwner = (user?.role || 'owner') === 'owner';
  const navigate = useNavigate();
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [summary, setSummary] = useState({
    totalStockValue: 0,
    costedProductsCount: 0,
    slowMovingCount: 0,
  });
  const [warehouseLocations, setWarehouseLocations] = useState(['Main Godown']);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [category, setCategory] = useState('all');
  const [alertFilter, setAlertFilter] = useState('all');
  const [chartMetric, setChartMetric] = useState('cartons');
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [isStockFormOpen, setIsStockFormOpen] = useState(false);
  const [isPhysicalCountOpen, setIsPhysicalCountOpen] = useState(false);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [countValues, setCountValues] = useState({});
  const [countReason, setCountReason] = useState('adjustment');
  const [countNote, setCountNote] = useState('');
  const [isSavingCount, setIsSavingCount] = useState(false);
  const [transferForm, setTransferForm] = useState({
    product: '',
    fromLocation: 'Main Godown',
    toLocation: '',
    quantity: '',
    note: '',
  });
  const [isSavingTransfer, setIsSavingTransfer] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [stockProduct, setStockProduct] = useState(null);
  const [deactivateProduct, setDeactivateProduct] = useState(null);
  const [viewProductDetail, setViewProductDetail] = useState(null);
  const [isProductDetailLoading, setIsProductDetailLoading] = useState(false);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEscapeKey(() => setIsPhysicalCountOpen(false), isPhysicalCountOpen);
  useEscapeKey(() => setIsTransferOpen(false), isTransferOpen);

  const lowStockProducts = useMemo(
    () => products.filter((product) => product.isLowStock && product.isActive),
    [products]
  );
  const lowStockCount = lowStockProducts.length;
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
  const visibleProducts = useMemo(() => {
    if (alertFilter === 'low') {
      return products.filter((product) => product.isLowStock);
    }
    if (alertFilter === 'slow') {
      return products.filter((product) => product.isSlowMoving);
    }
    return products;
  }, [alertFilter, products]);

  const categoryChartData = useMemo(() => {
    const map = new Map();
    for (const product of visibleProducts) {
      const label = toTitleCase(product.category || 'Other');
      const existing = map.get(label) || { label, cartons: 0, stockValue: 0, count: 0 };
      existing.cartons = roundMoney(existing.cartons + Number(product.currentStock || 0));
      existing.stockValue = roundMoney(existing.stockValue + Number(product.stockValue || 0));
      existing.count += 1;
      map.set(label, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.cartons - a.cartons);
  }, [visibleProducts]);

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
      setSummary(
        response.summary || {
          totalStockValue: 0,
          costedProductsCount: 0,
          slowMovingCount: 0,
        }
      );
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

  useEffect(() => {
    let active = true;
    Promise.resolve(settingsApi.get())
      .then((response) => {
        const locations = response?.settings?.warehouseLocations;
        if (active && Array.isArray(locations) && locations.length > 0) {
          setWarehouseLocations(locations);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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

  function openPhysicalCount() {
    const activeItems = products.filter((product) => product.isActive);
    const initialCounts = {};
    for (const product of activeItems) {
      initialCounts[product.id] = String(product.currentStock ?? 0);
    }
    setCountValues(initialCounts);
    setCountReason('adjustment');
    setCountNote('');
    setIsPhysicalCountOpen(true);
  }

  async function handleSubmitPhysicalCount(event) {
    event.preventDefault();
    if (isSavingCount) {
      return;
    }

    const activeItems = products.filter((product) => product.isActive);
    const changedItems = activeItems
      .map((product) => {
        const raw = countValues[product.id];
        if (raw === undefined || raw === '') {
          return null;
        }
        const counted = Number(raw);
        if (!Number.isFinite(counted) || counted < 0) {
          return { invalid: true, name: product.displayName };
        }
        if (Math.abs(counted - Number(product.currentStock || 0)) < 1e-8) {
          return null;
        }
        return { product: product.id, countedStock: counted };
      })
      .filter(Boolean);

    const invalid = changedItems.find((item) => item.invalid);
    if (invalid) {
      toast.warning(`Enter a valid non-negative count for ${invalid.name}.`);
      return;
    }

    if (changedItems.length === 0) {
      toast.info('No stock counts changed.');
      setIsPhysicalCountOpen(false);
      return;
    }

    setIsSavingCount(true);
    try {
      const response = await productApi.physicalCount({
        items: changedItems,
        reason: countReason,
        note: countNote || 'Physical warehouse count',
      });
      toast.success(`Updated ${response.updatedCount || changedItems.length} product count(s).`);
      setIsPhysicalCountOpen(false);
      await loadProducts();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to save physical stock count');
    } finally {
      setIsSavingCount(false);
    }
  }

  function openTransferModal() {
    const activeItems = products.filter((product) => product.isActive && Number(product.currentStock || 0) > 0);
    const first = activeItems[0];
    setTransferForm({
      product: first?.id || '',
      fromLocation: warehouseLocations[0] || 'Main Godown',
      toLocation: warehouseLocations[1] || '',
      quantity: '',
      note: '',
    });
    setIsTransferOpen(true);
  }

  async function handleSubmitTransfer(event) {
    event.preventDefault();
    if (!transferForm.product || !transferForm.fromLocation || !transferForm.toLocation || !transferForm.quantity) {
      toast.warning('Select product, locations, and quantity to transfer.');
      return;
    }
    if (isSavingTransfer) {
      return;
    }

    setIsSavingTransfer(true);
    try {
      await productApi.transfer(transferForm.product, {
        fromLocation: transferForm.fromLocation,
        toLocation: transferForm.toLocation,
        quantity: Number(transferForm.quantity),
        note: transferForm.note,
      });
      toast.success('Stock transferred between locations.');
      setIsTransferOpen(false);
      await loadProducts();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to transfer stock');
    } finally {
      setIsSavingTransfer(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Stock / Inventory</span>
          <h1>Warehouse Stock</h1>
        </div>
        <div className="quick-actions">
          <button className="secondary-button btn-with-icon" type="button" onClick={openPhysicalCount}>
            <ClipboardCheck size={16} aria-hidden="true" />
            Physical Count
          </button>
          {warehouseLocations.length > 1 ? (
            <button className="secondary-button btn-with-icon" type="button" onClick={openTransferModal}>
              <ArrowLeftRight size={16} aria-hidden="true" />
              Transfer
            </button>
          ) : null}
          {isOwner && lowStockCount > 0 ? (
            <button
              className="secondary-button btn-with-icon"
              type="button"
              onClick={() =>
                navigate(`/new-purchase?reorder=${lowStockProducts.map((item) => item.id).join(',')}`)
              }
            >
              <ShoppingCart size={16} aria-hidden="true" />
              Reorder Low Stock ({lowStockCount})
            </button>
          ) : null}
          {isOwner ? (
            <>
              <Link className="btn-link secondary-button btn-with-icon" to="/new-purchase">
                <PackagePlus size={16} aria-hidden="true" />
                New purchase
              </Link>
              <button className="btn-with-icon" type="button" onClick={openAddForm}>
                <PackagePlus size={16} aria-hidden="true" />
                Add product
              </button>
            </>
          ) : null}
        </div>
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
        {isOwner ? (
          <article className="metric-card">
            <span>Warehouse stock value</span>
            <strong>{formatNumber(summary.totalStockValue)}</strong>
          </article>
        ) : null}
        <article className="metric-card">
          <span>Slow-moving (30d+)</span>
          <strong className={summary.slowMovingCount > 0 ? 'amount-due' : ''}>
            {summary.slowMovingCount || 0}
          </strong>
        </article>
      </div>

      <section className="toolbar-panel inventory-toolbar">
        <label>
          Search products
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products by name, category, or size"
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

        <label>
          Alert View
          <select onChange={(event) => setAlertFilter(event.target.value)} value={alertFilter}>
            <option value="all">All products</option>
            <option value="low">Low stock only</option>
            <option value="slow">Slow-moving (30d+)</option>
          </select>
        </label>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      {!isLoading && categoryChartData.length > 0 ? (
        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Stock by Category</h2>
              <p className="table-subtext">
                {chartMetric === 'value'
                  ? 'Estimated warehouse stock value per category'
                  : 'Available cartons per product category'}
              </p>
            </div>
            {isOwner ? (
              <div className="slip-mode-toggle" role="group" aria-label="Inventory chart metric">
                <button
                  className={chartMetric === 'cartons' ? 'slip-mode-btn active' : 'slip-mode-btn'}
                  type="button"
                  onClick={() => setChartMetric('cartons')}
                >
                  Cartons
                </button>
                <button
                  className={chartMetric === 'value' ? 'slip-mode-btn active' : 'slip-mode-btn'}
                  type="button"
                  onClick={() => setChartMetric('value')}
                >
                  Stock Value
                </button>
              </div>
            ) : null}
          </div>
          <InsightBarChart
            data={categoryChartData}
            series={[
              chartMetric === 'value' && isOwner
                ? { dataKey: 'stockValue', name: 'Stock Value', color: 'var(--success)' }
                : { dataKey: 'cartons', name: 'Cartons', color: 'var(--primary)' },
            ]}
            isCurrency={chartMetric === 'value' && isOwner}
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

      <div className="inventory-workspace">
        <section className="workspace-panel customer-list-panel">
          <div className="table-header-row">
            <div>
              <h2>Products</h2>
              <p className="table-subtext">Scan category, size, base rate, stock value, and warehouse condition from one row.</p>
            </div>
            <span>{visibleProducts.length} shown</span>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading products...</p>
          ) : visibleProducts.length === 0 ? (
            <div className="empty-state">
              <strong>{search || alertFilter !== 'all' ? 'No matching products' : 'No products yet'}</strong>
              <p>
                {search || alertFilter !== 'all'
                  ? 'Try another search term or switch the alert filter back to All products.'
                  : 'Add paper cup or plastic products with their category, optional size, and base rate.'}
              </p>
              {isOwner ? (
                <button type="button" onClick={openAddForm}>
                  Add Product
                </button>
              ) : null}
            </div>
          ) : (
            <div className="table-shell inventory-table-shell">
              <table className="inventory-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category &amp; Size</th>
                    <th>Base Rate (per piece)</th>
                    <th>Stock</th>
                    {isOwner ? <th>Stock Value</th> : null}
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProducts.map((product) => (
                    <tr key={product.id}>
                      <td data-label="Product">
                        <div className="product-title-cell">
                          <button className="table-link" type="button" onClick={() => openProductDetail(product)}>
                            {product.name}
                          </button>
                          <span>{product.categoryLabel}{product.variety ? ` / ${formatVarietyLabel(product.variety)}` : ''}</span>
                        </div>
                      </td>
                      <td data-label="Category & Size">
                        <div className="spec-tags">
                          <span>{product.categoryLabel}</span>
                          <span>{product.variety ? formatVarietyLabel(product.variety) : 'Fixed / No size'}</span>
                        </div>
                      </td>
                      <td data-label="Base rate (per piece)">
                        <div className="carton-price-cell">
                          <strong>{formatRate(product.rate)}</strong>
                          <span>per piece</span>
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
                          {product.locationStocks?.length > 1 ||
                          (product.locationStocks?.[0]?.location &&
                            product.locationStocks[0].location !== 'Main Godown') ? (
                            <p className="table-subtext">
                              {product.locationStocks
                                .map((entry) => `${entry.location}: ${entry.quantity}`)
                                .join(' · ')}
                            </p>
                          ) : null}
                        </div>
                      </td>
                      {isOwner ? (
                        <td data-label="Stock Value">
                          {product.stockValue != null ? (
                            <div>
                              <strong>{formatNumber(product.stockValue)}</strong>
                              <p className="table-subtext">Avg {formatNumber(product.avgCostPerCarton)}/ctn</p>
                            </div>
                          ) : (
                            <span className="table-subtext">No purchase cost</span>
                          )}
                        </td>
                      ) : null}
                      <td data-label="Status">
                        <div className="row-actions">
                          <span className={product.isLowStock ? 'status-pill warning' : 'status-pill success'}>
                            {product.isLowStock ? 'Low Stock' : 'In Stock'}
                          </span>
                          {product.isSlowMoving ? (
                            <span className="status-pill muted" title="No sale for 30+ days">
                              Slow ({product.idleDays}d)
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td data-label="Actions">
                        <div className="row-actions">
                          {isOwner && product.isLowStock && product.isActive ? (
                            <Link
                              className="action-icon-btn secondary-button"
                              to={`/new-purchase?reorder=${product.id}`}
                              aria-label={`Reorder ${product.displayName}`}
                              title="Reorder from supplier"
                            >
                              <ShoppingCart size={15} aria-hidden="true" />
                            </Link>
                          ) : null}
                          <button
                            className="action-icon-btn"
                            type="button"
                            onClick={() => openStockForm(product)}
                            aria-label="Adjust"
                            title="Adjust / stock in"
                          >
                            <SlidersHorizontal size={15} aria-hidden="true" />
                          </button>
                          {isOwner ? (
                            <button
                              className="action-icon-btn secondary-button"
                              type="button"
                              onClick={() => openEditForm(product)}
                              aria-label="Edit"
                              title="Edit product"
                            >
                              <Pencil size={15} aria-hidden="true" />
                            </button>
                          ) : null}
                          {isOwner && product.isActive ? (
                            <button
                              className="action-icon-btn danger-button"
                              type="button"
                              onClick={() => setDeactivateProduct(product)}
                              aria-label="Deactivate"
                              title="Deactivate product"
                            >
                              <ArchiveX size={15} aria-hidden="true" />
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

      {isPhysicalCountOpen ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">Godown Audit</span>
                  <h2>Physical Stock Count</h2>
                  <p>Enter actual counted cartons in the warehouse. Changed counts will update stock automatically.</p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setIsPhysicalCountOpen(false)}
                  aria-label="Close physical count"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleSubmitPhysicalCount}>
                <div className="inline-filter-grid" style={{ marginBottom: '14px' }}>
                  <label>
                    Variance Reason
                    <select value={countReason} onChange={(event) => setCountReason(event.target.value)}>
                      <option value="adjustment">Stock Adjustment / Count Difference</option>
                      <option value="wastage">Damaged / Wastage</option>
                    </select>
                  </label>
                  <label>
                    Audit Note
                    <input
                      maxLength="300"
                      placeholder="e.g. Monthly godown check"
                      value={countNote}
                      onChange={(event) => setCountNote(event.target.value)}
                    />
                  </label>
                </div>

                <div className="table-shell" style={{ maxHeight: '380px', overflowY: 'auto' }}>
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>System Stock</th>
                        <th>Counted Cartons</th>
                        <th>Variance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {products
                        .filter((product) => product.isActive)
                        .map((product) => {
                          const counted = Number(countValues[product.id] ?? product.currentStock ?? 0);
                          const diff = roundMoney(counted - Number(product.currentStock || 0));
                          return (
                            <tr key={product.id}>
                              <td data-label="Product"><strong>{product.displayName}</strong></td>
                              <td data-label="System Stock">{formatNumber(product.currentStock)}</td>
                              <td data-label="Counted Cartons">
                                <input
                                  min="0"
                                  step="0.01"
                                  style={{ width: '110px' }}
                                  type="number"
                                  value={countValues[product.id] ?? ''}
                                  onChange={(event) =>
                                    setCountValues((current) => ({
                                      ...current,
                                      [product.id]: event.target.value,
                                    }))
                                  }
                                />
                              </td>
                              <td data-label="Variance">
                                <span
                                  className={
                                    diff === 0
                                      ? 'table-subtext'
                                      : diff < 0
                                        ? 'amount-due'
                                        : 'status-pill success'
                                  }
                                >
                                  {diff > 0 ? `+${diff}` : diff}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                <div className="form-actions" style={{ marginTop: '16px' }}>
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setIsPhysicalCountOpen(false)}
                  >
                    Cancel
                  </button>
                  <button className="btn-with-icon" disabled={isSavingCount} type="submit">
                    <ClipboardCheck size={16} aria-hidden="true" />
                    {isSavingCount ? 'Saving counts...' : 'Apply Stock Counts'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      ) : null}

      {isTransferOpen ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">Multi-Godown</span>
                  <h2>Transfer Stock Between Locations</h2>
                  <p>Move cartons internally without changing total warehouse stock.</p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setIsTransferOpen(false)}
                  aria-label="Close transfer"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <form className="customer-form" onSubmit={handleSubmitTransfer}>
                <label className="field-wide">
                  Product
                  <select
                    required
                    value={transferForm.product}
                    onChange={(event) => setTransferForm((c) => ({ ...c, product: event.target.value }))}
                  >
                    <option value="">Select product</option>
                    {products
                      .filter((p) => p.isActive && Number(p.currentStock || 0) > 0)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.displayName} (Total: {p.currentStock})
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  From Godown
                  <select
                    required
                    value={transferForm.fromLocation}
                    onChange={(event) => setTransferForm((c) => ({ ...c, fromLocation: event.target.value }))}
                  >
                    {warehouseLocations.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  To Godown
                  <select
                    required
                    value={transferForm.toLocation}
                    onChange={(event) => setTransferForm((c) => ({ ...c, toLocation: event.target.value }))}
                  >
                    <option value="">Select destination</option>
                    {warehouseLocations
                      .filter((loc) => loc !== transferForm.fromLocation)
                      .map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                  </select>
                </label>

                <label>
                  Cartons to Move
                  <input
                    min="0.01"
                    required
                    step="0.01"
                    type="number"
                    value={transferForm.quantity}
                    onChange={(event) => setTransferForm((c) => ({ ...c, quantity: event.target.value }))}
                  />
                </label>

                <label>
                  Note
                  <input
                    maxLength="200"
                    placeholder="Optional transfer note"
                    value={transferForm.note}
                    onChange={(event) => setTransferForm((c) => ({ ...c, note: event.target.value }))}
                  />
                </label>

                <div className="form-actions field-wide">
                  <button className="secondary-button" type="button" onClick={() => setIsTransferOpen(false)}>
                    Cancel
                  </button>
                  <button className="btn-with-icon" disabled={isSavingTransfer} type="submit">
                    <ArrowLeftRight size={16} aria-hidden="true" />
                    {isSavingTransfer ? 'Transferring...' : 'Transfer Stock'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      ) : null}

      {isProductFormOpen ? (
        <div className="modal-backdrop">
          <ProductForm
            idPrefix="inventory-product"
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
