import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, MessageCircle, Phone, RotateCcw, Wallet } from 'lucide-react';
import { paymentApi } from '../services/api';
import { useToast } from '../components/ToastProvider.jsx';

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function whatsappDueLink(due) {
  const phone = String(due.phone || '').replace(/\D/g, '');
  const message = `Hello ${due.name}, your pending FactoryLedger due is Rs ${money(due.currentDue)}. Please clear it when possible.`;
  const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

function Dues() {
  const toast = useToast();
  const [dues, setDues] = useState([]);
  const [search, setSearch] = useState('');
  const [minAge, setMinAge] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError('');

      try {
        const response = await paymentApi.dues({ search, minAge });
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
  }, [minAge, search]);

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

      <section className="toolbar-panel dues-filter-toolbar">
        <label>
          Search dues
          <input
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search outstanding customers"
            value={search}
          />
        </label>
        <label>
          Age
          <select onChange={(event) => setMinAge(event.target.value)} value={minAge}>
            <option value="">All dues</option>
            <option value="7">7+ days</option>
            <option value="15">15+ days</option>
            <option value="30">30+ days</option>
            <option value="60">60+ days</option>
            <option value="90">90+ days</option>
          </select>
        </label>
        <button className="secondary-button btn-with-icon" type="button" onClick={() => {
          setSearch('');
          setMinAge('');
        }}>
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {dues.map((due) => (
                  <tr key={due.customer}>
                    <td data-label="Customer">
                      <strong>{due.name}</strong>
                      <p className="table-subtext">{due.phone}</p>
                    </td>
                    <td data-label="Total due" className="amount-due">{money(due.currentDue)}</td>
                    <td data-label="Unpaid bills">{due.unpaidBills}</td>
                    <td data-label="Opening due">{money(due.openingDueRemaining)}</td>
                    <td data-label="Oldest bill">{due.oldestBillNumber || 'Opening due'}</td>
                    <td data-label="Age">
                      <span className={due.ageInDays >= 30 ? 'status-pill warning' : 'status-pill muted'}>
                        {due.ageInDays} days
                      </span>
                    </td>
                    <td data-label="Oldest due date">{new Date(due.oldestDueDate).toLocaleDateString()}</td>
                    <td data-label="Actions">
                      <div className="row-actions">
                        <Link
                          className="action-icon-btn secondary-button"
                          to="/payments"
                          aria-label="Record payment"
                          title="Record payment"
                        >
                          <Wallet size={15} aria-hidden="true" />
                        </Link>
                        <Link
                          className="action-icon-btn secondary-button"
                          to="/customers"
                          aria-label="Customer ledger"
                          title="View customer ledger"
                        >
                          <BookOpen size={15} aria-hidden="true" />
                        </Link>
                        <a
                          className="action-icon-btn secondary-button"
                          href={`tel:${due.phone}`}
                          aria-label={`Call ${due.name}`}
                          title="Call customer"
                        >
                          <Phone size={15} aria-hidden="true" />
                        </a>
                        <a
                          className="action-icon-btn secondary-button"
                          href={whatsappDueLink(due)}
                          rel="noreferrer"
                          target="_blank"
                          aria-label={`WhatsApp ${due.name}`}
                          title="Send WhatsApp reminder"
                        >
                          <MessageCircle size={15} aria-hidden="true" />
                        </a>
                      </div>
                    </td>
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
