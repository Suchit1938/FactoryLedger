import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, MessageCircle, Phone, RotateCcw, Wallet } from 'lucide-react';
import { useToast } from './ToastProvider.jsx';
import { formatMoney as money } from '../utils/formatters.js';

function whatsappDueLink(due) {
  const phone = String(due.phone || '').replace(/\D/g, '');
  const message = `Hello ${due.name}, your pending FactoryLedger due is Rs ${money(due.currentDue)}. Please clear it when possible.`;
  const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

function PartyDuesView({ config }) {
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
        const response = await config.fetchDues({ search, minAge });
        setDues(response.dues);
      } catch (apiError) {
        const message = apiError.response?.data?.message || config.loadError;
        setError(message);
        toast.error(message);
      } finally {
        setIsLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [config, minAge, search, toast]);

  const totalDue = dues.reduce((sum, due) => sum + Number(due.currentDue || 0), 0);
  const oldestDue = dues.reduce((oldest, due) => Math.max(oldest, due.ageInDays || 0), 0);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>{config.eyebrow}</span>
          <h1>{config.title}</h1>
        </div>
      </header>

      <section className="metric-grid">
        <div className="metric-card">
          <span>{config.totalLabel}</span>
          <strong className={config.highlightTotalDue && totalDue > 0 ? 'amount-due' : ''}>{money(totalDue)}</strong>
        </div>
        <div className="metric-card">
          <span>{config.countLabel}</span>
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
            placeholder={config.searchPlaceholder}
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
        <button
          className="secondary-button btn-with-icon"
          type="button"
          onClick={() => {
            setSearch('');
            setMinAge('');
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      <section className="workspace-panel">
        <div className="table-header-row">
          <h2>{config.tableHeading}</h2>
          <span>{dues.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">{config.loadingText}</p>
        ) : dues.length === 0 ? (
          <div className="empty-state">
            <strong>{search ? 'No matching dues' : config.emptyTitle}</strong>
            <p>{search ? config.emptySearchText : config.emptyDefaultText}</p>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>{config.partyColumn}</th>
                  <th>Total due</th>
                  <th>{config.unpaidCountColumn}</th>
                  <th>Opening due</th>
                  <th>{config.oldestDocColumn}</th>
                  <th>Age</th>
                  <th>Oldest due date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {dues.map((due) => (
                  <tr key={due[config.rowKey]}>
                    <td data-label={config.partyColumn}>
                      <strong>{due.name}</strong>
                      <p className="table-subtext">{due.phone || 'No phone'}</p>
                    </td>
                    <td data-label="Total due" className="amount-due">{money(due.currentDue)}</td>
                    <td data-label={config.unpaidCountColumn}>{due[config.unpaidCountField]}</td>
                    <td data-label="Opening due">{money(due.openingDueRemaining)}</td>
                    <td data-label={config.oldestDocColumn}>{due[config.oldestDocField] || 'Opening due'}</td>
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
                          to={`${config.paymentRoute}?${config.rowKey}=${due[config.rowKey]}`}
                          aria-label={config.payAriaLabel}
                          title="Record payment"
                        >
                          <Wallet size={15} aria-hidden="true" />
                        </Link>
                        <Link
                          className="action-icon-btn secondary-button"
                          to={config.ledgerRoute}
                          aria-label={config.ledgerAriaLabel}
                          title={config.ledgerTitle}
                        >
                          <BookOpen size={15} aria-hidden="true" />
                        </Link>
                        {due.phone ? (
                          <a
                            className="action-icon-btn secondary-button"
                            href={`tel:${due.phone}`}
                            aria-label={`Call ${due.name}`}
                            title={config.callTitle}
                          >
                            <Phone size={15} aria-hidden="true" />
                          </a>
                        ) : null}
                        {config.enableWhatsapp && due.phone ? (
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
    </section>
  );
}

export default PartyDuesView;
