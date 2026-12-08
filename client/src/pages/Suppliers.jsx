import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Pencil, Truck, UserX } from 'lucide-react';
import { productApi, purchaseApi, supplierApi, supplierPaymentApi } from '../services/api';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import PurchaseDetailModal from '../components/PurchaseDetailModal.jsx';
import SupplierForm from '../components/SupplierForm.jsx';
import SupplierLedgerWindow from '../components/SupplierLedgerWindow.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatDate, formatMoney } from '../utils/formatters.js';

function Suppliers() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialSupplierIdRef = useRef(searchParams.get('supplier') || '');
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [selectedSupplier, setSelectedSupplier] = useState(null);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [ledgerData, setLedgerData] = useState({ purchases: [], payments: [] });
  const [isLedgerLoading, setIsLedgerLoading] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const shouldShowStatusColumn = status !== 'active';

  const loadSuppliers = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [supplierRes, productRes] = await Promise.all([
        supplierApi.list({ search, status }),
        productApi.list({ status: 'active' }),
      ]);
      setSuppliers(supplierRes.suppliers);
      setProducts(productRes.products);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load suppliers';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [search, status, toast]);

  useEffect(() => {
    const timer = window.setTimeout(loadSuppliers, 250);
    return () => window.clearTimeout(timer);
  }, [loadSuppliers]);

  const openLedger = useCallback(async (supplier) => {
    setSelectedSupplier(supplier);
    setSelectedPurchase(null);
    setIsLedgerLoading(true);
    try {
      const [purchaseRes, paymentRes] = await Promise.all([
        purchaseApi.list({ supplier: supplier.id }),
        supplierPaymentApi.list({ supplier: supplier.id }),
      ]);
      setLedgerData({
        purchases: purchaseRes.purchases,
        payments: paymentRes.payments,
      });
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load supplier ledger';
      toast.error(message);
    } finally {
      setIsLedgerLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const targetId = initialSupplierIdRef.current;
    if (!targetId || suppliers.length === 0) {
      return;
    }
    const matched = suppliers.find((supplier) => supplier.id === targetId);
    initialSupplierIdRef.current = '';
    if (matched) {
      openLedger(matched);
    }
  }, [openLedger, suppliers]);

  async function handleDeactivate(supplier) {
    setIsDeactivating(true);
    try {
      await supplierApi.deactivate(supplier.id);
      toast.success('Supplier deactivated.');
      setDeactivateTarget(null);
      await loadSuppliers();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to deactivate supplier';
      setError(message);
      toast.error(message);
    } finally {
      setIsDeactivating(false);
    }
  }

  const totalPayable = useMemo(
    () => suppliers.reduce((sum, supplier) => sum + Number(supplier.currentDue || 0), 0),
    [suppliers]
  );
  const suppliersWithDue = useMemo(
    () => suppliers.filter((supplier) => Number(supplier.currentDue || 0) > 0).length,
    [suppliers]
  );
  const topPayables = useMemo(
    () =>
      suppliers
        .filter((supplier) => Number(supplier.currentDue || 0) > 0)
        .sort((a, b) => Number(b.currentDue || 0) - Number(a.currentDue || 0))
        .slice(0, 6)
        .map((supplier) => ({
          label: supplier.name.length > 18 ? `${supplier.name.slice(0, 17)}…` : supplier.name,
          due: Number(supplier.currentDue || 0),
        })),
    [suppliers]
  );

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Purchases / Suppliers</span>
          <h1>Suppliers</h1>
        </div>
        <button
          className="btn-with-icon"
          type="button"
          onClick={() => {
            setEditingSupplier(null);
            setIsFormOpen(true);
          }}
        >
          <Truck size={16} aria-hidden="true" />
          Add supplier
        </button>
      </header>

      <div className="metric-grid">
        <article className="metric-card">
          <span>Suppliers listed</span>
          <strong>{suppliers.length}</strong>
        </article>
        <article className="metric-card">
          <span>With payable due</span>
          <strong>{suppliersWithDue}</strong>
        </article>
        <article className="metric-card">
          <span>Total payable due</span>
          <strong className={totalPayable > 0 ? 'amount-due' : ''}>{formatMoney(totalPayable)}</strong>
        </article>
      </div>

      <section className="toolbar-panel inventory-toolbar">
        <label>
          Search suppliers
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by party name or phone"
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

      {!isLoading && topPayables.length > 0 ? (
        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Top Supplier Payables</h2>
              <p className="table-subtext">Highest pending amounts owed to listed suppliers</p>
            </div>
          </div>
          <InsightBarChart
            data={topPayables}
            series={[{ dataKey: 'due', name: 'Payable Due', color: 'var(--warning)' }]}
            layout="vertical"
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

      <section className="workspace-panel customer-list-panel">
        <div className="table-header-row">
          <h2>Suppliers</h2>
          <span>{suppliers.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading suppliers...</p>
        ) : suppliers.length === 0 ? (
          <div className="empty-state">
            <strong>{search ? 'No matching suppliers' : 'No suppliers yet'}</strong>
            <p>Add suppliers you buy stock from to track buying rates, dues, and payments.</p>
            <button
              type="button"
              onClick={() => {
                setEditingSupplier(null);
                setIsFormOpen(true);
              }}
            >
              Add supplier
            </button>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Supplier / Party</th>
                  <th>Payable Due</th>
                  <th>Purchases</th>
                  <th>Last Activity</th>
                  {shouldShowStatusColumn ? <th>Status</th> : null}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((supplier) => {
                  const lastActivity = supplier.lastPaymentAt || supplier.lastPurchaseAt || supplier.createdAt;
                  return (
                    <tr key={supplier.id}>
                      <td data-label="Supplier">
                        <button className="table-link" type="button" onClick={() => openLedger(supplier)}>
                          {supplier.name}
                        </button>
                        <p className="table-subtext">{supplier.phone || 'No phone'}</p>
                      </td>
                      <td data-label="Payable due" className={supplier.currentDue > 0 ? 'amount-due' : ''}>
                        {formatMoney(supplier.currentDue)}
                      </td>
                      <td data-label="Purchases">{supplier.totalPurchases || 0}</td>
                      <td data-label="Last activity">{formatDate(lastActivity)}</td>
                      {shouldShowStatusColumn ? (
                        <td data-label="Status">
                          <span className={supplier.isActive ? 'status-pill success' : 'status-pill muted'}>
                            {supplier.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      ) : null}
                      <td data-label="Actions">
                        <div className="row-actions">
                          <button
                            className="action-icon-btn secondary-button"
                            type="button"
                            onClick={() => openLedger(supplier)}
                            aria-label={`View ${supplier.name}`}
                            title="View ledger"
                          >
                            <Eye size={15} aria-hidden="true" />
                          </button>
                          <button
                            className="action-icon-btn secondary-button"
                            type="button"
                            onClick={() => {
                              setEditingSupplier(supplier);
                              setIsFormOpen(true);
                            }}
                            aria-label={`Edit ${supplier.name}`}
                            title="Edit supplier"
                          >
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                          {supplier.isActive ? (
                            <button
                              className="action-icon-btn danger-button"
                              type="button"
                              onClick={() => setDeactivateTarget(supplier)}
                              aria-label={`Deactivate ${supplier.name}`}
                              title="Deactivate supplier"
                            >
                              <UserX size={15} aria-hidden="true" />
                            </button>
                          ) : null}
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

      {isFormOpen ? (
        <div className="modal-backdrop">
          <SupplierForm
            supplier={editingSupplier}
            products={products}
            onCancel={() => {
              setIsFormOpen(false);
              setEditingSupplier(null);
            }}
            onSaved={async () => {
              setIsFormOpen(false);
              setEditingSupplier(null);
              await loadSuppliers();
            }}
          />
        </div>
      ) : null}

      {selectedSupplier ? (
        <div className={`modal-backdrop${selectedPurchase ? ' print-hidden' : ''}`}>
          <div className="customer-detail-modal">
            <SupplierLedgerWindow
              supplier={selectedSupplier}
              purchases={ledgerData.purchases}
              payments={ledgerData.payments}
              isLoading={isLedgerLoading}
              onClose={() => {
                setSelectedPurchase(null);
                setSelectedSupplier(null);
              }}
              onEdit={(supplier) => {
                setSelectedPurchase(null);
                setSelectedSupplier(null);
                setEditingSupplier(supplier);
                setIsFormOpen(true);
              }}
              onViewPurchase={setSelectedPurchase}
            />
          </div>
        </div>
      ) : null}

      <PurchaseDetailModal purchase={selectedPurchase} onClose={() => setSelectedPurchase(null)} />

      {deactivateTarget ? (
        <ConfirmDialog
          actionLabel="Deactivate supplier"
          isBusy={isDeactivating}
          message={`${deactivateTarget.name} will be hidden from new purchases, while past purchases and payments stay saved.`}
          onCancel={() => setDeactivateTarget(null)}
          onConfirm={() => handleDeactivate(deactivateTarget)}
          title="Deactivate supplier?"
        />
      ) : null}
    </section>
  );
}

export default Suppliers;
