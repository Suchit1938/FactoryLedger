import React, { useEffect, useState } from 'react';
import { paymentApi } from '../services/api';
import { useToast } from '../components/ToastProvider.jsx';

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function Dues() {
  const toast = useToast();
  const [dues, setDues] = useState([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError('');

      try {
        const response = await paymentApi.dues({ search });
        setDues(response.dues);
      } catch (apiError) {
        const message = apiError.response?.data?.message || 'Unable to load dues';
        setError(message);
        toast.error(message);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [search]);

  const totalDue = dues.reduce((sum, due) => sum + Number(due.currentDue || 0), 0);
  const oldestDue = dues.reduce((oldest, due) => Math.max(oldest, due.ageInDays || 0), 0);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Dues / Outstanding</span>
          <h1>Customer outstanding</h1>
        </div>
      </header>

      <section className="metric-grid">
        <div className="metric-card">
          <span>Total outstanding</span>
          <strong>{money(totalDue)}</strong>
        </div>
        <div className="metric-card">
          <span>Customers with due</span>
          <strong>{dues.length}</strong>
        </div>
        <div className="metric-card">
          <span>Oldest due age</span>
          <strong>{oldestDue}d</strong>
        </div>
      </section>

      <section className="toolbar-panel">
        <label>
          Search dues
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search outstanding customers"
            value={search}
          />
        </label>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      <section className="workspace-panel">
        <div className="table-header-row">
          <h2>Outstanding customers</h2>
          <span>{dues.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">Loading dues...</p>
        ) : dues.length === 0 ? (
          <div className="empty-state">
            <strong>{search ? 'No matching dues' : 'No outstanding dues'}</strong>
            <p>{search ? 'Try a different customer or phone.' : 'All customer dues are clear.'}</p>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Total due</th>
                  <th>Unpaid bills</th>
                  <th>Opening due</th>
                  <th>Oldest bill</th>
                  <th>Age</th>
                  <th>Oldest due date</th>
                </tr>
              </thead>
              <tbody>
                {dues.map((due) => (
                  <tr key={due.customer}>
                    <td>
                      <strong>{due.name}</strong>
                      <p className="table-subtext">{due.phone}</p>
                    </td>
                    <td className="amount-due">{money(due.currentDue)}</td>
                    <td>{due.unpaidBills}</td>
                    <td>{money(due.openingDueRemaining)}</td>
                    <td>{due.oldestBillNumber || 'Opening due'}</td>
                    <td>
                      <span className={due.ageInDays >= 30 ? 'status-pill warning' : 'status-pill muted'}>
                        {due.ageInDays} days
                      </span>
                    </td>
                    <td>{new Date(due.oldestDueDate).toLocaleDateString()}</td>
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

export default Dues;
