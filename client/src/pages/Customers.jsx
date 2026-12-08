import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Pencil, UserPlus, UserX } from 'lucide-react';
import { billApi, customerApi, paymentApi, productApi } from '../services/api';
import BillDetailModal from '../components/BillDetailModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import CustomerDetail from '../components/CustomerDetail.jsx';
import CustomerForm from '../components/CustomerForm.jsx';
import { InsightBarChart } from '../components/InsightCharts.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatDate, formatMoney } from '../utils/formatters.js';

function Customers() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialCustomerIdRef = useRef(searchParams.get('customer') || '');
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('active');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [selectedBill, setSelectedBill] = useState(null);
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
  const customerSummary = useMemo(() => {
    const withDue = customers.filter((customer) => Number(customer.currentDue || 0) > 0);
    const totalDue = withDue.reduce((sum, customer) => sum + Number(customer.currentDue || 0), 0);
    const topReceivables = [...withDue]
      .sort((a, b) => Number(b.currentDue || 0) - Number(a.currentDue || 0))
      .slice(0, 6)
      .map((c) => ({
        label: c.name.length > 18 ? `${c.name.slice(0, 17)}…` : c.name,
        due: Number(c.currentDue || 0),
      }));
    return {
      count: customers.length,
      withDueCount: withDue.length,
      totalDue,
      topReceivables,
    };
  }, [customers]);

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
    const targetId = initialCustomerIdRef.current;
    if (!targetId || customers.length === 0) {
      return;
    }
    const matched = customers.find((customer) => customer.id === targetId);
    initialCustomerIdRef.current = '';
    if (matched) {
      setSelectedCustomer(matched);
    }
  }, [customers]);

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
        setSelectedBill(null);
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

      <div className="metric-grid">
        <article className="metric-card">
          <span>Customers listed</span>
          <strong>{customerSummary.count}</strong>
        </article>
        <article className="metric-card">
          <span>With pending due</span>
          <strong>{customerSummary.withDueCount}</strong>
        </article>
        <article className="metric-card">
          <span>Total receivable due</span>
          <strong className={customerSummary.totalDue > 0 ? 'amount-due' : ''}>
            {formatMoney(customerSummary.totalDue)}
          </strong>
        </article>
      </div>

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

      {!isLoading && customerSummary.topReceivables.length > 0 ? (
        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Top Customer Receivables</h2>
              <p className="table-subtext">Highest pending balances among listed customers</p>
            </div>
          </div>
          <InsightBarChart
            data={customerSummary.topReceivables}
            series={[{ dataKey: 'due', name: 'Current Due', color: 'var(--danger)' }]}
            layout="vertical"
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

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
        <div className={`modal-backdrop${selectedBill ? ' print-hidden' : ''}`}>
          <div className="customer-detail-modal">
            <CustomerDetail
              bills={customerBills}
              customer={selectedCustomer}
              isLoadingLedger={isLoadingLedger}
              onClose={() => {
                setSelectedBill(null);
                setSelectedCustomer(null);
              }}
              onEdit={openEditForm}
              onPaymentSaved={async () => {
                await Promise.all([loadCustomers(), loadCustomerLedger()]);
              }}
              onViewBill={setSelectedBill}
              payments={customerPayments}
            />
          </div>
        </div>
      ) : null}

      <BillDetailModal bill={selectedBill} onClose={() => setSelectedBill(null)} />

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
