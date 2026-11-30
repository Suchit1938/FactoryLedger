import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArchiveX, PackagePlus, Pencil, SlidersHorizontal } from 'lucide-react';
import { productApi } from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ProductDetailWindow from '../components/ProductDetailWindow.jsx';
import ProductForm from '../components/ProductForm.jsx';
import StockInForm from '../components/StockInForm.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import {
  formatVarietyLabel,
  productCategoryOptions,
  toTitleCase,
} from '../utils/productHelpers.js';
import { formatMoney as formatNumber, formatRate as formatBaseRate } from '../utils/formatters.js';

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
          <h1>Products</h1>
        </div>
        <div className="quick-actions">
          <Link className="btn-link secondary-button btn-with-icon" to="/new-purchase">
            <PackagePlus size={16} aria-hidden="true" />
            New purchase
          </Link>
          <button className="btn-with-icon" type="button" onClick={openAddForm}>
            <PackagePlus size={16} aria-hidden="true" />
            Add product
          </button>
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
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="inventory-workspace">
        <section className="workspace-panel customer-list-panel">
          <div className="table-header-row">
            <div>
              <h2>Products</h2>
              <p className="table-subtext">Scan category, size, base rate, and stock condition from one row.</p>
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
                  ? 'Add this product if it is new, or try a different name, size, or category.'
                  : 'Add paper cup or plastic products with their category, optional size, and base rate.'}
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
                    <th>Category &amp; Size</th>
                    <th>Base Rate (per piece)</th>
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
                        </div>
                      </td>
                      <td data-label="Status">
                        <span className={product.isLowStock ? 'status-pill warning' : 'status-pill success'}>
                          {product.isLowStock ? 'Low Stock' : 'In Stock'}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button
                            className="action-icon-btn"
                            type="button"
                            onClick={() => openStockForm(product)}
                            aria-label="Adjust"
                            title="Adjust stock"
                          >
                            <SlidersHorizontal size={15} aria-hidden="true" />
                          </button>
                          <button
                            className="action-icon-btn secondary-button"
                            type="button"
                            onClick={() => openEditForm(product)}
                            aria-label="Edit"
                            title="Edit product"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          {product.isActive ? (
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
