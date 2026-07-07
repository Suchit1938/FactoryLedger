import React, { useEffect, useState } from 'react';
import { billApi } from '../services/api';
import { useToast } from '../components/ToastProvider.jsx';

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function BillHistory() {
  const toast = useToast();
  const [bills, setBills] = useState([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError('');
      try {
        const response = await billApi.list({ search });
        setBills(response.bills);
      } catch (apiError) {
        const message = apiError.response?.data?.message || 'Unable to load bills';
        setError(message);
        toast.error(message);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [search]);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Bill History</span>
          <h1>Saved bills</h1>
        </div>
      </header>

      <section className="toolbar-panel">
        <label>
          Search bills
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search saved bills"
            value={search}
          />
        </label>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      <section className="workspace-panel">
        <div className="table-header-row">
          <h2>Recent bills</h2>
          <span>{bills.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading bills...</p>
        ) : bills.length === 0 ? (
          <div className="empty-state">
            <strong>{search ? 'No matching bills' : 'No bills yet'}</strong>
            <p>{search ? 'Try a different bill number or customer.' : 'Saved bills will appear here.'}</p>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Customer</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>{bill.billNumber}</td>
                    <td>
                      <strong>{bill.customerNameSnapshot}</strong>
                      <p className="table-subtext">{bill.customerPhoneSnapshot}</p>
                    </td>
                    <td>{money(bill.total)}</td>
                    <td>{money(bill.paidAmount)}</td>
                    <td className={bill.dueAmount > 0 ? 'amount-due' : ''}>{money(bill.dueAmount)}</td>
                    <td>
                      <span className={bill.status === 'paid' ? 'status-pill success' : 'status-pill warning'}>
                        {bill.status}
                      </span>
                    </td>
                    <td>{new Date(bill.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}

export default BillHistory;
