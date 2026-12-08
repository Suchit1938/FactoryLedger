import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';
import { customerApi, settingsApi, supplierApi } from '../services/api';
import useEscapeKey from '../hooks/useEscapeKey.js';
import { useToast } from './ToastProvider.jsx';
import { downloadCsvRows, downloadElementPdf, sanitizeExportFileName } from '../utils/billExport.js';
import { formatDate, formatMoney as money } from '../utils/formatters.js';

function dateInputValue(date) {
  return date.toISOString().slice(0, 10);
}

function PartyStatementModal({ isOpen, onClose, party, partyType = 'customer' }) {
  const toast = useToast();
  const statementRef = useRef(null);
  const today = useMemo(() => new Date(), []);
  const thirtyDaysAgo = useMemo(() => {
    const copy = new Date();
    copy.setDate(copy.getDate() - 30);
    return copy;
  }, []);

  const [from, setFrom] = useState(() => dateInputValue(thirtyDaysAgo));
  const [to, setTo] = useState(() => dateInputValue(today));
  const [allTime, setAllTime] = useState(true);
  const [statement, setStatement] = useState(null);
  const [company, setCompany] = useState({ companyName: 'FactoryLedger', phone: '', address: '' });
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');

  useEscapeKey(onClose, Boolean(isOpen && party));

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    let active = true;
    Promise.resolve(settingsApi.get())
      .then((response) => {
        if (active && response?.settings) {
          setCompany(response.settings);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !party?.id) {
      return undefined;
    }

    let active = true;
    async function loadStatement() {
      setIsLoading(true);
      setError('');

      try {
        const params = allTime ? {} : { from, to };
        const apiClient = partyType === 'supplier' ? supplierApi : customerApi;
        const response = await apiClient.statement(party.id, params);
        if (active) {
          setStatement(response.statement);
        }
      } catch (apiError) {
        if (active) {
          const message = apiError.response?.data?.message || 'Unable to load statement';
          setError(message);
          toast.error(message);
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadStatement();
    return () => {
      active = false;
    };
  }, [allTime, from, isOpen, party?.id, partyType, to, toast]);

  if (!isOpen || !party) {
    return null;
  }

  const partyLabel = partyType === 'supplier' ? 'Supplier' : 'Customer';
  const debitLabel = partyType === 'supplier' ? 'Purchased' : 'Billed';
  const creditLabel = partyType === 'supplier' ? 'Paid Out' : 'Collected';
  const fileBaseName = sanitizeExportFileName(
    `${party.name}-statement-${allTime ? 'all-time' : `${from}-to-${to}`}`,
    'party-statement'
  );

  async function handleDownloadPdf() {
    if (!statementRef.current || isExporting) {
      return;
    }

    setIsExporting(true);
    try {
      await downloadElementPdf(statementRef.current, fileBaseName, { maxWidthMm: 186 });
      toast.success('Statement PDF downloaded.');
    } catch (exportError) {
      toast.error(exportError?.message || 'Unable to export statement PDF');
    } finally {
      setIsExporting(false);
    }
  }

  function handleExportCsv() {
    if (!statement?.rows?.length) {
      toast.warning('No statement transactions in this period to export.');
      return;
    }

    const csvRows = statement.rows.map((row) => ({
      Date: formatDate(row.date),
      Type: row.typeLabel,
      Reference: row.reference,
      Details: row.details,
      Debit: row.debit,
      Credit: row.credit,
      Balance: row.balance,
    }));
    downloadCsvRows(`${fileBaseName}.csv`, csvRows);
    toast.success('Statement CSV export started.');
  }

  return (
    <div className="modal-backdrop">
      <div className="customer-detail-modal statement-modal">
        <section className="workspace-panel detail-panel">
          <div className="detail-header">
            <div>
              <span className="detail-eyebrow">{partyLabel} Account Statement</span>
              <h2>{party.name}</h2>
              <p>{party.phone || 'No phone'}</p>
            </div>
            <button
              className="icon-button"
              type="button"
              onClick={onClose}
              aria-label="Close statement"
              title="Close"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <section className="inline-filter-grid print-hidden">
            <label>
              From
              <input
                disabled={allTime}
                type="date"
                value={from}
                onChange={(event) => {
                  setAllTime(false);
                  setFrom(event.target.value);
                }}
              />
            </label>
            <label>
              To
              <input
                disabled={allTime}
                type="date"
                value={to}
                onChange={(event) => {
                  setAllTime(false);
                  setTo(event.target.value);
                }}
              />
            </label>
            <button
              className={allTime ? 'compact-button' : 'secondary-button compact-button'}
              type="button"
              onClick={() => setAllTime(true)}
            >
              All time
            </button>
            <button
              className={!allTime ? 'compact-button' : 'secondary-button compact-button'}
              type="button"
              onClick={() => {
                setFrom(dateInputValue(thirtyDaysAgo));
                setTo(dateInputValue(today));
                setAllTime(false);
              }}
            >
              Last 30 days
            </button>
          </section>

          <div className="quick-actions print-hidden">
            <button
              className="btn-with-icon"
              disabled={isLoading || isExporting || !statement}
              type="button"
              onClick={handleDownloadPdf}
            >
              <FileText size={16} aria-hidden="true" />
              {isExporting ? 'Creating PDF...' : 'Download PDF'}
            </button>
            <button
              className="secondary-button btn-with-icon"
              disabled={isLoading || !statement?.rows?.length}
              type="button"
              onClick={handleExportCsv}
            >
              <Download size={16} aria-hidden="true" />
              Export CSV
            </button>
            <button
              className="secondary-button btn-with-icon"
              disabled={isLoading || !statement}
              type="button"
              onClick={() => {
                toast.info('Opening print dialog for this statement.');
                window.print();
              }}
            >
              <Printer size={16} aria-hidden="true" />
              Print
            </button>
          </div>

          {error ? <p className="form-error">{error}</p> : null}

          {isLoading ? (
            <p className="empty-copy">Loading account statement...</p>
          ) : statement ? (
            <section ref={statementRef} className="bill-slip statement-sheet" aria-label="Account statement">
              <div className="bill-slip-header">
                <div className="bill-brand-line">
                  {company.logoUrl ? <img alt="" src={company.logoUrl} /> : null}
                  <div>
                    <strong>{company.companyName || 'FactoryLedger'}</strong>
                    <span>{partyLabel} Ledger Statement</span>
                    {company.phone ? <span>{company.phone}</span> : null}
                  </div>
                </div>
                <div>
                  <strong>{allTime ? 'All Time' : `${formatDate(from)} – ${formatDate(to)}`}</strong>
                  <span>Generated {formatDate(new Date())}</span>
                </div>
              </div>

              <div className="bill-party">
                <span>{partyLabel}</span>
                <strong>{statement.party.name}</strong>
                {statement.party.phone ? <p>{statement.party.phone}</p> : null}
                {statement.party.address ? <p>{statement.party.address}</p> : null}
              </div>

              <div className="customer-ledger-summary">
                <div>
                  <span>Opening balance</span>
                  <strong>{money(statement.openingBalance)}</strong>
                </div>
                <div>
                  <span>{debitLabel}</span>
                  <strong>{money(statement.totalDebit)}</strong>
                </div>
                <div>
                  <span>{creditLabel}</span>
                  <strong>{money(statement.totalCredit)}</strong>
                </div>
                <div>
                  <span>Closing balance</span>
                  <strong className={statement.closingBalance > 0 ? 'amount-due' : ''}>
                    {money(statement.closingBalance)}
                  </strong>
                </div>
              </div>

              {statement.rows.length === 0 ? (
                <p className="empty-copy">No bills or payments recorded in this date range.</p>
              ) : (
                <div className="table-shell">
                  <table>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Type</th>
                        <th>Reference</th>
                        <th>Details</th>
                        <th>Debit</th>
                        <th>Credit</th>
                        <th>Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statement.rows.map((row) => (
                        <tr key={row.id}>
                          <td data-label="Date">{formatDate(row.date)}</td>
                          <td data-label="Type">{row.typeLabel}</td>
                          <td data-label="Reference">{row.reference}</td>
                          <td data-label="Details">{row.details}</td>
                          <td data-label="Debit">{row.debit > 0 ? money(row.debit) : '-'}</td>
                          <td data-label="Credit">{row.credit > 0 ? money(row.credit) : '-'}</td>
                          <td data-label="Balance" className={row.balance > 0 ? 'amount-due' : ''}>
                            <strong>{money(row.balance)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {company.upiId ? (
                <p className="bill-footer-note">Payment UPI: {company.upiId}</p>
              ) : null}
            </section>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default PartyStatementModal;
