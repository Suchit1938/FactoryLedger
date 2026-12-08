import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CalendarClock, MessageCircle, Phone, RotateCcw, Save, Wallet, X } from 'lucide-react';
import { customerApi } from '../services/api';
import { InsightBarChart } from './InsightCharts.jsx';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { useToast } from './ToastProvider.jsx';
import { formatDate, formatMoney as money } from '../utils/formatters.js';

function whatsappDueLink(due) {
  const phone = String(due.phone || '').replace(/\D/g, '');
  const message = `Hello ${due.name}, your pending FactoryLedger due is Rs ${money(due.currentDue)}. Please clear it when possible.`;
  const normalizedPhone = phone.length === 10 ? `91${phone}` : phone;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

function PartyDuesView({ config }) {
  const toast = useToast();
  const isCustomerDues = config.rowKey === 'customer';
  const [dues, setDues] = useState([]);
  const [search, setSearch] = useState('');
  const [minAge, setMinAge] = useState('');
  const [followUpOnly, setFollowUpOnly] = useState(false);
  const [followUpTarget, setFollowUpTarget] = useState(null);
  const [followUpForm, setFollowUpForm] = useState({ followUpDate: '', followUpNote: '' });
  const [isSavingFollowUp, setIsSavingFollowUp] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEscapeKey(() => setFollowUpTarget(null), Boolean(followUpTarget));

  const loadDues = useCallback(async () => {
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
  }, [config, minAge, search, toast]);

  useEffect(() => {
    const timer = window.setTimeout(loadDues, 250);
    return () => window.clearTimeout(timer);
  }, [loadDues]);

  const todayKey = new Date().toISOString().slice(0, 10);
  const visibleDues = useMemo(() => {
    if (!isCustomerDues || !followUpOnly) {
      return dues;
    }
    return dues.filter((due) => due.followUpDate && String(due.followUpDate).slice(0, 10) <= todayKey);
  }, [dues, followUpOnly, isCustomerDues, todayKey]);

  const totalDue = visibleDues.reduce((sum, due) => sum + Number(due.currentDue || 0), 0);
  const oldestDue = visibleDues.reduce((oldest, due) => Math.max(oldest, due.ageInDays || 0), 0);
  const agingBuckets = useMemo(() => {
    const buckets = [
      { label: '0-7 days', amount: 0, count: 0, color: 'var(--success)' },
      { label: '8-30 days', amount: 0, count: 0, color: 'var(--warning)' },
      { label: '30+ days', amount: 0, count: 0, color: 'var(--danger)' },
    ];
    for (const due of visibleDues) {
      const age = Number(due.ageInDays || 0);
      const amount = Number(due.currentDue || 0);
      const target = age >= 30 ? buckets[2] : age >= 8 ? buckets[1] : buckets[0];
      target.amount += amount;
      target.count += 1;
    }
    return buckets;
  }, [visibleDues]);

  function openFollowUpModal(due) {
    setFollowUpTarget(due);
    setFollowUpForm({
      followUpDate: due.followUpDate ? String(due.followUpDate).slice(0, 10) : todayKey,
      followUpNote: due.followUpNote || '',
    });
  }

  async function handleSaveFollowUp(event) {
    event.preventDefault();
    if (!followUpTarget || isSavingFollowUp) {
      return;
    }

    setIsSavingFollowUp(true);
    try {
      await customerApi.updateFollowUp(followUpTarget.customer, {
        followUpDate: followUpForm.followUpDate || null,
        followUpNote: followUpForm.followUpNote,
      });
      toast.success(`Follow-up saved for ${followUpTarget.name}.`);
      setFollowUpTarget(null);
      await loadDues();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to save follow-up');
    } finally {
      setIsSavingFollowUp(false);
    }
  }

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
          <strong>{visibleDues.length}</strong>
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
        {isCustomerDues ? (
          <label>
            Follow-up
            <select
              value={followUpOnly ? 'due' : 'all'}
              onChange={(event) => setFollowUpOnly(event.target.value === 'due')}
            >
              <option value="all">All customers</option>
              <option value="due">Follow-up due today / overdue</option>
            </select>
          </label>
        ) : null}
        <button
          className="secondary-button btn-with-icon"
          type="button"
          onClick={() => {
            setSearch('');
            setMinAge('');
            setFollowUpOnly(false);
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
          Clear
        </button>
      </section>

      {error ? <p className="form-error">{error}</p> : null}

      {!isLoading && visibleDues.length > 0 ? (
        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Due Aging Breakdown</h2>
              <p className="table-subtext">Pending balance grouped by age in days</p>
            </div>
            <div className="pill-summary-row">
              {agingBuckets.map((bucket) => (
                <span className="status-pill muted" key={bucket.label}>
                  {bucket.label}: {bucket.count} ({money(bucket.amount)})
                </span>
              ))}
            </div>
          </div>
          <InsightBarChart
            data={agingBuckets}
            series={[{ dataKey: 'amount', name: 'Due Amount' }]}
            colorByPoint
            heightClass="chart-box-small"
          />
        </section>
      ) : null}

      <section className="workspace-panel">
        <div className="table-header-row">
          <h2>{config.tableHeading}</h2>
          <span>{visibleDues.length} shown</span>
        </div>

        {isLoading ? (
          <p className="empty-copy">{config.loadingText}</p>
        ) : visibleDues.length === 0 ? (
          <div className="empty-state">
            <strong>{search || followUpOnly ? 'No matching dues' : config.emptyTitle}</strong>
            <p>{search || followUpOnly ? config.emptySearchText : config.emptyDefaultText}</p>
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
                  {isCustomerDues ? <th>Follow-up</th> : null}
                  <th>Oldest due date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleDues.map((due) => {
                  const followUpKey = due.followUpDate ? String(due.followUpDate).slice(0, 10) : '';
                  const isFollowUpDue = Boolean(followUpKey && followUpKey <= todayKey);
                  const overCredit =
                    isCustomerDues &&
                    Number(due.creditLimit || 0) > 0 &&
                    Number(due.currentDue || 0) > Number(due.creditLimit);

                  return (
                    <tr key={due[config.rowKey]}>
                      <td data-label={config.partyColumn}>
                        <strong>{due.name}</strong>
                        <p className="table-subtext">{due.phone || 'No phone'}</p>
                        {overCredit ? (
                          <span className="status-pill danger">Over limit ({money(due.creditLimit)})</span>
                        ) : null}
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
                      {isCustomerDues ? (
                        <td data-label="Follow-up">
                          {due.followUpDate ? (
                            <div>
                              <span className={isFollowUpDue ? 'status-pill warning' : 'status-pill muted'}>
                                {formatDate(due.followUpDate)}
                              </span>
                              {due.followUpNote ? <p className="table-subtext">{due.followUpNote}</p> : null}
                            </div>
                          ) : (
                            <span className="table-subtext">Not scheduled</span>
                          )}
                        </td>
                      ) : null}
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
                            to={`${config.ledgerRoute}?${config.rowKey}=${due[config.rowKey]}`}
                            aria-label={config.ledgerAriaLabel}
                            title={config.ledgerTitle}
                          >
                            <BookOpen size={15} aria-hidden="true" />
                          </Link>
                          {isCustomerDues ? (
                            <button
                              className="action-icon-btn secondary-button"
                              type="button"
                              onClick={() => openFollowUpModal(due)}
                              aria-label={`Schedule follow-up for ${due.name}`}
                              title="Schedule follow-up"
                            >
                              <CalendarClock size={15} aria-hidden="true" />
                            </button>
                          ) : null}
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
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {followUpTarget ? (
        <div className="modal-backdrop">
          <div className="customer-detail-modal">
            <section className="workspace-panel detail-panel">
              <div className="detail-header">
                <div>
                  <span className="detail-eyebrow">Due Follow-up Promise</span>
                  <h2>{followUpTarget.name}</h2>
                  <p>Pending due: {money(followUpTarget.currentDue)}</p>
                </div>
                <button
                  className="icon-button"
                  type="button"
                  onClick={() => setFollowUpTarget(null)}
                  aria-label="Close follow-up"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <form className="customer-form" onSubmit={handleSaveFollowUp}>
                <label>
                  Promised Payment Date
                  <input
                    type="date"
                    value={followUpForm.followUpDate}
                    onChange={(event) =>
                      setFollowUpForm((current) => ({ ...current, followUpDate: event.target.value }))
                    }
                  />
                </label>
                <label className="field-wide">
                  Call / Promise Note
                  <input
                    maxLength="300"
                    placeholder="e.g. Promised UPI transfer by Friday evening"
                    value={followUpForm.followUpNote}
                    onChange={(event) =>
                      setFollowUpForm((current) => ({ ...current, followUpNote: event.target.value }))
                    }
                  />
                </label>
                <div className="form-actions field-wide">
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setFollowUpForm({ followUpDate: '', followUpNote: '' })}
                  >
                    Clear date
                  </button>
                  <button className="btn-with-icon" disabled={isSavingFollowUp} type="submit">
                    <Save size={16} aria-hidden="true" />
                    {isSavingFollowUp ? 'Saving...' : 'Save follow-up'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        </div>
      ) : null}
    </section>
  );
}

export default PartyDuesView;
