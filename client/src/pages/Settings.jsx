import React, { useCallback, useEffect, useState } from 'react';
import { Download, KeyRound, Plus, Save, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { adminApi, billApi, settingsApi, staffApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import {
  isNonNegativeMoney,
  isValidHttpUrl,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';
import { formatDate, formatMoney as money } from '../utils/formatters.js';

const emptySettings = {
  companyName: '',
  address: '',
  phone: '',
  logoUrl: '',
  footerNote: '',
  defaultTax: '0',
  defaultDiscount: '0',
  billTitle: '',
  upiId: '',
  bankDetails: '',
  monthlyWarehouseRent: '0',
  openingCashBalance: '0',
  openingBankBalance: '0',
  warehouseLocationsText: 'Main Godown',
};

function validateSettingsFields(form) {
  const errors = {};

  if (!form.companyName.trim()) {
    errors.companyName = 'Company name is required';
  } else if (form.companyName.trim().length > 100) {
    errors.companyName = 'Company name must be 100 characters or less';
  }

  if (form.phone && !isValidIndianPhone(form.phone)) {
    errors.phone = 'Phone number must be a valid Indian mobile number';
  }

  if (form.billTitle.length > 80) {
    errors.billTitle = 'Bill title must be 80 characters or less';
  }

  if (!isValidHttpUrl(form.logoUrl)) {
    errors.logoUrl = 'Logo URL must be a valid http or https URL';
  }

  if (!isNonNegativeMoney(form.defaultDiscount === '' ? 0 : form.defaultDiscount)) {
    errors.defaultDiscount = 'Default discount must be 0 or greater with at most 2 decimal places';
  }

  if (!isNonNegativeMoney(form.defaultTax === '' ? 0 : form.defaultTax)) {
    errors.defaultTax = 'Default tax must be 0 or greater with at most 2 decimal places';
  }

  if (!isNonNegativeMoney(form.monthlyWarehouseRent === '' ? 0 : form.monthlyWarehouseRent)) {
    errors.monthlyWarehouseRent = 'Monthly warehouse rent must be 0 or greater with at most 2 decimal places';
  }

  if (!isNonNegativeMoney(form.openingCashBalance === '' ? 0 : form.openingCashBalance)) {
    errors.openingCashBalance = 'Opening cash balance must be 0 or greater with at most 2 decimal places';
  }

  if (!isNonNegativeMoney(form.openingBankBalance === '' ? 0 : form.openingBankBalance)) {
    errors.openingBankBalance = 'Opening bank balance must be 0 or greater with at most 2 decimal places';
  }

  if (form.upiId.length > 100) {
    errors.upiId = 'UPI ID must be 100 characters or less';
  }

  if (form.bankDetails.length > 300) {
    errors.bankDetails = 'Bank details must be 300 characters or less';
  }

  if (form.address.length > 700) {
    errors.address = 'Address must be 700 characters or less';
  }

  if (form.footerNote.length > 300) {
    errors.footerNote = 'Footer note must be 300 characters or less';
  }

  return errors;
}

function Settings() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('company');
  const [form, setForm] = useState(emptySettings);
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [staffList, setStaffList] = useState([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(false);
  const [staffForm, setStaffForm] = useState({ name: '', email: '', password: '' });
  const [isSavingStaff, setIsSavingStaff] = useState(false);
  const [resetStaffId, setResetStaffId] = useState('');
  const [resetPassword, setResetPassword] = useState('');

  const [auditLogs, setAuditLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [whatsappStatus, setWhatsappStatus] = useState(null);

  const fieldErrors = validateSettingsFields(form);

  useEffect(() => {
    async function loadSettings() {
      setIsLoading(true);
      setError('');

      try {
        const response = await settingsApi.get();
        const s = response.settings || {};
        setForm({
          companyName: s.companyName || '',
          address: s.address || '',
          phone: s.phone || '',
          logoUrl: s.logoUrl || '',
          footerNote: s.footerNote || '',
          defaultTax: String(s.defaultTax || 0),
          defaultDiscount: String(s.defaultDiscount || 0),
          billTitle: s.billTitle || '',
          upiId: s.upiId || '',
          bankDetails: s.bankDetails || '',
          monthlyWarehouseRent: String(s.monthlyWarehouseRent || 0),
          openingCashBalance: String(s.openingCashBalance || 0),
          openingBankBalance: String(s.openingBankBalance || 0),
          warehouseLocationsText: (s.warehouseLocations?.length ? s.warehouseLocations : ['Main Godown']).join(', '),
        });
      } catch (apiError) {
        const message = apiError.response?.data?.message || 'Unable to load settings';
        setError(message);
        toast.error(message);
      } finally {
        setIsLoading(false);
      }
    }

    loadSettings();

    if (typeof billApi?.whatsappStatus === 'function') {
      Promise.resolve(billApi.whatsappStatus())
        .then((res) => setWhatsappStatus(res || { configured: false }))
        .catch(() => setWhatsappStatus({ configured: false }));
    }
  }, [toast]);

  const loadStaff = useCallback(async () => {
    setIsLoadingStaff(true);
    try {
      const response = await staffApi.list();
      setStaffList(response.staff || []);
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to load staff accounts');
    } finally {
      setIsLoadingStaff(false);
    }
  }, [toast]);

  const loadAuditLogs = useCallback(async () => {
    setIsLoadingLogs(true);
    try {
      const response = await adminApi.auditLogs({ limit: 80 });
      setAuditLogs(response.logs || []);
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to load activity log');
    } finally {
      setIsLoadingLogs(false);
    }
  }, [toast]);

  useEffect(() => {
    if (activeTab === 'staff') {
      loadStaff();
    } else if (activeTab === 'backup') {
      loadAuditLogs();
    }
  }, [activeTab, loadAuditLogs, loadStaff]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
    setSuccess('');
    setError('');
  }

  function touchField(event) {
    setTouched((current) => ({ ...current, [event.target.name]: true }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({
      companyName: true,
      phone: true,
      billTitle: true,
      logoUrl: true,
      defaultDiscount: true,
      defaultTax: true,
      upiId: true,
      bankDetails: true,
      address: true,
      footerNote: true,
    });
    setError('');
    setSuccess('');
    const validationError = Object.values(fieldErrors)[0];

    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      if (!form.companyName.trim() || form.companyName.trim().length > 100) {
        const message = 'Company name is required and must be 100 characters or less';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (form.phone && !isValidIndianPhone(form.phone)) {
        const message = 'Phone number must be a valid Indian mobile number';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (!isValidHttpUrl(form.logoUrl)) {
        const message = 'Logo URL must be a valid http or https URL';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (form.billTitle.length > 80 || form.footerNote.length > 300 || form.address.length > 700) {
        const message = 'Bill title, footer note, or address is too long';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      const warehouseLocations = form.warehouseLocationsText
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      const response = await settingsApi.update({
        companyName: form.companyName,
        address: form.address,
        phone: normalizePhone(form.phone),
        logoUrl: form.logoUrl,
        footerNote: form.footerNote,
        billTitle: form.billTitle,
        upiId: form.upiId,
        bankDetails: form.bankDetails,
        defaultTax: Number(form.defaultTax || 0),
        defaultDiscount: Number(form.defaultDiscount || 0),
        monthlyWarehouseRent: Number(form.monthlyWarehouseRent || 0),
        openingCashBalance: Number(form.openingCashBalance || 0),
        openingBankBalance: Number(form.openingBankBalance || 0),
        warehouseLocations: warehouseLocations.length ? warehouseLocations : ['Main Godown'],
      });

      const s = response.settings || {};
      setForm({
        companyName: s.companyName || '',
        address: s.address || '',
        phone: s.phone || '',
        logoUrl: s.logoUrl || '',
        footerNote: s.footerNote || '',
        defaultTax: String(s.defaultTax ?? 0),
        defaultDiscount: String(s.defaultDiscount ?? 0),
        billTitle: s.billTitle || '',
        upiId: s.upiId || '',
        bankDetails: s.bankDetails || '',
        monthlyWarehouseRent: String(s.monthlyWarehouseRent ?? 0),
        openingCashBalance: String(s.openingCashBalance ?? 0),
        openingBankBalance: String(s.openingBankBalance ?? 0),
        warehouseLocationsText: (s.warehouseLocations?.length ? s.warehouseLocations : ['Main Godown']).join(', '),
      });
      setSuccess('Settings saved.');
      toast.success('Settings saved.');
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save settings';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleCreateStaff(event) {
    event.preventDefault();
    if (!staffForm.name.trim() || !staffForm.email.trim() || staffForm.password.length < 8) {
      toast.warning('Enter staff name, email, and an 8+ character password.');
      return;
    }

    setIsSavingStaff(true);
    try {
      await staffApi.create({
        name: staffForm.name.trim(),
        email: staffForm.email.trim(),
        password: staffForm.password,
      });
      setStaffForm({ name: '', email: '', password: '' });
      toast.success('Staff account created.');
      await loadStaff();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to create staff account');
    } finally {
      setIsSavingStaff(false);
    }
  }

  async function handleToggleStaff(member) {
    try {
      await staffApi.update(member.id, { isActive: !member.isActive });
      toast.success(`Staff account ${member.isActive ? 'deactivated' : 'activated'}.`);
      await loadStaff();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to update staff account');
    }
  }

  async function handleResetStaffPassword(memberId) {
    if (resetPassword.length < 8) {
      toast.warning('New password must be at least 8 characters.');
      return;
    }

    try {
      await staffApi.update(memberId, { password: resetPassword });
      setResetStaffId('');
      setResetPassword('');
      toast.success('Staff password updated.');
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to reset password');
    }
  }

  async function handleDownloadBackup() {
    if (isExportingBackup) {
      return;
    }

    setIsExportingBackup(true);
    try {
      const backup = await adminApi.backup();
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `factoryledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Full JSON backup downloaded.');
      await loadAuditLogs();
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to export backup');
    } finally {
      setIsExportingBackup(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Settings</span>
          <h1>Company, warehouse &amp; access</h1>
        </div>
      </header>

      <section className="report-tabs" aria-label="Settings section">
        <button
          className={activeTab === 'company' ? 'active' : ''}
          type="button"
          onClick={() => setActiveTab('company')}
        >
          Company, Bill &amp; Warehouse
        </button>
        <button
          className={activeTab === 'staff' ? 'active' : ''}
          type="button"
          onClick={() => setActiveTab('staff')}
        >
          Staff Accounts
        </button>
        <button
          className={activeTab === 'backup' ? 'active' : ''}
          type="button"
          onClick={() => setActiveTab('backup')}
        >
          Backup &amp; Activity Log
        </button>
      </section>

      {error ? <p className="form-error">{error}</p> : null}
      {success ? <p className="form-success">{success}</p> : null}

      {activeTab === 'staff' ? (
        <div className="payments-layout">
          <section className="workspace-panel payment-form-panel">
            <div className="table-header-row">
              <h2>Add staff login</h2>
              <span className="status-pill muted">Billing &amp; Godown only</span>
            </div>
            <p className="table-subtext" style={{ marginBottom: '12px' }}>
              Staff can create bills, manage customers, take payments, and do stock-in/physical counts. Supplier rates,
              purchases, profit, expenses, and settings stay owner-only.
            </p>
            <form className="customer-form" onSubmit={handleCreateStaff}>
              <label className="field-wide">
                Staff Name
                <input
                  maxLength="80"
                  placeholder="e.g. Ramesh (Billing Desk)"
                  required
                  value={staffForm.name}
                  onChange={(event) => setStaffForm((c) => ({ ...c, name: event.target.value }))}
                />
              </label>
              <label>
                Login Email
                <input
                  placeholder="staff@example.com"
                  required
                  type="email"
                  value={staffForm.email}
                  onChange={(event) => setStaffForm((c) => ({ ...c, email: event.target.value }))}
                />
              </label>
              <label>
                Password (min 8 chars)
                <input
                  minLength="8"
                  placeholder="Min 8 characters"
                  required
                  type="password"
                  value={staffForm.password}
                  onChange={(event) => setStaffForm((c) => ({ ...c, password: event.target.value }))}
                />
              </label>
              <div className="form-actions field-wide">
                <button className="btn-with-icon" disabled={isSavingStaff} type="submit">
                  <Plus size={16} aria-hidden="true" />
                  {isSavingStaff ? 'Creating...' : 'Create staff account'}
                </button>
              </div>
            </form>
          </section>

          <section className="workspace-panel payment-history-panel">
            <div className="table-header-row">
              <h2>Staff accounts</h2>
              <span>{staffList.length} total</span>
            </div>
            {isLoadingStaff ? (
              <p className="empty-copy">Loading staff accounts...</p>
            ) : staffList.length === 0 ? (
              <div className="empty-state">
                <strong>No staff accounts yet</strong>
                <p>Add a billing clerk or godown staff login on the left when you need help at the counter.</p>
              </div>
            ) : (
              <div className="table-shell">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Last Login</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.map((member) => (
                      <tr key={member.id}>
                        <td data-label="Name"><strong>{member.name}</strong></td>
                        <td data-label="Email">{member.email}</td>
                        <td data-label="Status">
                          <span className={`status-pill ${member.isActive ? 'success' : 'muted'}`}>
                            {member.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td data-label="Last Login">{member.lastLoginAt ? formatDate(member.lastLoginAt) : 'Never'}</td>
                        <td data-label="Actions">
                          <div className="row-actions">
                            <button
                              className="secondary-button compact-button btn-with-icon"
                              type="button"
                              onClick={() => handleToggleStaff(member)}
                            >
                              {member.isActive ? <UserX size={14} /> : <UserCheck size={14} />}
                              {member.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              className="secondary-button compact-button btn-with-icon"
                              type="button"
                              onClick={() => {
                                setResetStaffId(resetStaffId === member.id ? '' : member.id);
                                setResetPassword('');
                              }}
                            >
                              <KeyRound size={14} />
                              Reset password
                            </button>
                          </div>
                          {resetStaffId === member.id ? (
                            <div className="row-actions" style={{ marginTop: '8px' }}>
                              <input
                                minLength="8"
                                placeholder="New password (8+ chars)"
                                type="password"
                                value={resetPassword}
                                onChange={(event) => setResetPassword(event.target.value)}
                              />
                              <button
                                className="compact-button"
                                type="button"
                                onClick={() => handleResetStaffPassword(member.id)}
                              >
                                Save
                              </button>
                            </div>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : activeTab === 'backup' ? (
        <div className="page" style={{ gap: '16px' }}>
          <section className="command-strip">
            <div>
              <span className="detail-eyebrow">Data safety</span>
              <h2>One-Click Full JSON Backup</h2>
              <p>Downloads all customers, suppliers, products, bills, purchases, payments, expenses, and settings.</p>
            </div>
            <div className="command-actions">
              <button
                className="btn-with-icon"
                disabled={isExportingBackup}
                type="button"
                onClick={handleDownloadBackup}
              >
                <Download size={16} aria-hidden="true" />
                {isExportingBackup ? 'Preparing backup...' : 'Download Full Backup'}
              </button>
            </div>
          </section>

          <section className="workspace-panel">
            <div className="table-header-row">
              <h2>
                <ShieldCheck size={18} style={{ verticalAlign: 'text-bottom', marginRight: '6px' }} />
                Recent Activity Audit Log
              </h2>
              <span>{auditLogs.length} entries</span>
            </div>
            {isLoadingLogs ? (
              <p className="empty-copy">Loading activity log...</p>
            ) : auditLogs.length === 0 ? (
              <div className="empty-state">
                <strong>No activity recorded yet</strong>
                <p>Sensitive changes (cancellations, reversals, stock counts, rent, settings, backups) appear here.</p>
              </div>
            ) : (
              <div className="table-shell">
                <table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((entry) => (
                      <tr key={entry.id}>
                        <td data-label="When">{new Date(entry.createdAt).toLocaleString()}</td>
                        <td data-label="Actor">
                          <strong>{entry.actorName}</strong>
                          <p className="table-subtext text-capitalize">{entry.actorRole}</p>
                        </td>
                        <td data-label="Action"><span className="status-pill muted">{entry.action}</span></td>
                        <td data-label="Summary">{entry.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : isLoading ? (
        <section className="workspace-panel">
          <p className="empty-copy">Loading settings...</p>
        </section>
      ) : (
        <div className="settings-layout">
          <form className="workspace-panel customer-form settings-form" onSubmit={handleSubmit}>
            <label>
              Company Name
              <input
                maxLength="100"
                name="companyName"
                onBlur={touchField}
                onChange={updateField}
                required
                value={form.companyName}
                {...fieldProps(touchedError(fieldErrors, touched, 'companyName'), 'settings-company-name-error')}
              />
              <FieldError id="settings-company-name-error" message={touchedError(fieldErrors, touched, 'companyName')} />
            </label>

            <label>
              Phone
              <input
                inputMode="numeric"
                maxLength="12"
                name="phone"
                onBlur={touchField}
                onChange={updateField}
                pattern="(?:91)?[6-9][0-9]{9}"
                placeholder="Enter the factory phone number"
                value={form.phone}
                {...fieldProps(touchedError(fieldErrors, touched, 'phone'), 'settings-phone-error')}
              />
              <FieldError id="settings-phone-error" message={touchedError(fieldErrors, touched, 'phone')} />
            </label>

            <label>
              Bill Title
              <input
                maxLength="80"
                name="billTitle"
                onBlur={touchField}
                onChange={updateField}
                value={form.billTitle}
                {...fieldProps(touchedError(fieldErrors, touched, 'billTitle'), 'settings-bill-title-error')}
              />
              <FieldError id="settings-bill-title-error" message={touchedError(fieldErrors, touched, 'billTitle')} />
            </label>

            <label>
              UPI ID
              <input
                maxLength="100"
                name="upiId"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Optional UPI ID (e.g. factory@upi)"
                value={form.upiId}
                {...fieldProps(touchedError(fieldErrors, touched, 'upiId'), 'settings-upi-id-error')}
              />
              <FieldError id="settings-upi-id-error" message={touchedError(fieldErrors, touched, 'upiId')} />
            </label>

            <label>
              Default Discount
              <input
                min="0"
                name="defaultDiscount"
                onBlur={touchField}
                onChange={updateField}
                placeholder="0.00"
                step="0.01"
                type="number"
                value={form.defaultDiscount}
                {...fieldProps(touchedError(fieldErrors, touched, 'defaultDiscount'), 'settings-default-discount-error')}
              />
              <FieldError id="settings-default-discount-error" message={touchedError(fieldErrors, touched, 'defaultDiscount')} />
            </label>

            <label>
              Default Tax
              <input
                min="0"
                name="defaultTax"
                onBlur={touchField}
                onChange={updateField}
                placeholder="0.00"
                step="0.01"
                type="number"
                value={form.defaultTax}
                {...fieldProps(touchedError(fieldErrors, touched, 'defaultTax'), 'settings-default-tax-error')}
              />
              <FieldError id="settings-default-tax-error" message={touchedError(fieldErrors, touched, 'defaultTax')} />
            </label>

            <label>
              Monthly Warehouse Rent
              <input
                min="0"
                name="monthlyWarehouseRent"
                onBlur={touchField}
                onChange={updateField}
                placeholder="0.00"
                step="0.01"
                type="number"
                value={form.monthlyWarehouseRent}
                {...fieldProps(
                  touchedError(fieldErrors, touched, 'monthlyWarehouseRent'),
                  'settings-warehouse-rent-error'
                )}
              />
              <FieldError
                id="settings-warehouse-rent-error"
                message={touchedError(fieldErrors, touched, 'monthlyWarehouseRent')}
              />
            </label>

            <label>
              Warehouse / Godown Locations
              <input
                maxLength="250"
                name="warehouseLocationsText"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Main Godown, Shop"
                value={form.warehouseLocationsText}
              />
            </label>

            <label>
              Opening Cash Balance (Galla)
              <input
                min="0"
                name="openingCashBalance"
                onBlur={touchField}
                onChange={updateField}
                placeholder="0.00"
                step="0.01"
                type="number"
                value={form.openingCashBalance}
                {...fieldProps(
                  touchedError(fieldErrors, touched, 'openingCashBalance'),
                  'settings-opening-cash-error'
                )}
              />
              <FieldError
                id="settings-opening-cash-error"
                message={touchedError(fieldErrors, touched, 'openingCashBalance')}
              />
            </label>

            <label>
              Opening Bank / UPI Balance
              <input
                min="0"
                name="openingBankBalance"
                onBlur={touchField}
                onChange={updateField}
                placeholder="0.00"
                step="0.01"
                type="number"
                value={form.openingBankBalance}
                {...fieldProps(
                  touchedError(fieldErrors, touched, 'openingBankBalance'),
                  'settings-opening-bank-error'
                )}
              />
              <FieldError
                id="settings-opening-bank-error"
                message={touchedError(fieldErrors, touched, 'openingBankBalance')}
              />
            </label>

            <label className="field-wide">
              Bank Details
              <textarea
                maxLength="300"
                name="bankDetails"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Optional account name, bank, account no., IFSC"
                rows="2"
                value={form.bankDetails}
                {...fieldProps(touchedError(fieldErrors, touched, 'bankDetails'), 'settings-bank-details-error')}
              />
              <FieldError id="settings-bank-details-error" message={touchedError(fieldErrors, touched, 'bankDetails')} />
            </label>

            <label className="field-wide">
              Logo URL
              <input
                maxLength="500"
                name="logoUrl"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Enter the logo URL"
                value={form.logoUrl}
                {...fieldProps(touchedError(fieldErrors, touched, 'logoUrl'), 'settings-logo-url-error')}
              />
              <FieldError id="settings-logo-url-error" message={touchedError(fieldErrors, touched, 'logoUrl')} />
            </label>

            <label className="field-wide">
              Address
              <textarea
                maxLength="700"
                name="address"
                onBlur={touchField}
                onChange={updateField}
                rows="3"
                value={form.address}
                {...fieldProps(touchedError(fieldErrors, touched, 'address'), 'settings-address-error')}
              />
              <FieldError id="settings-address-error" message={touchedError(fieldErrors, touched, 'address')} />
            </label>

            <label className="field-wide">
              Footer Note
              <textarea
                maxLength="300"
                name="footerNote"
                onBlur={touchField}
                onChange={updateField}
                rows="3"
                value={form.footerNote}
                {...fieldProps(touchedError(fieldErrors, touched, 'footerNote'), 'settings-footer-note-error')}
              />
              <FieldError id="settings-footer-note-error" message={touchedError(fieldErrors, touched, 'footerNote')} />
            </label>

              <div className="form-actions field-wide">
              <button className="btn-with-icon" disabled={isSaving} type="submit">
                <Save size={16} aria-hidden="true" />
                {isSaving ? 'Saving...' : 'Save settings'}
              </button>
            </div>

            {whatsappStatus ? (
              <div className="field-wide" style={{ paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
                <span className="detail-eyebrow">WhatsApp Cloud API</span>
                <p className="table-subtext" style={{ marginTop: '4px' }}>
                  Status:{' '}
                  <strong style={{ color: whatsappStatus.configured ? 'var(--success)' : 'var(--muted)' }}>
                    {whatsappStatus.configured
                      ? `Connected${whatsappStatus.autoSendOnCreate !== false ? ' · Auto-send enabled on New Bill' : ''}`
                      : 'Not configured (using manual wa.me link)'}
                  </strong>
                </p>
              </div>
            ) : null}
          </form>

          <section className="workspace-panel settings-preview">
            <h2>Bill preview</h2>
            <div className="bill-slip settings-bill-preview">
              <div className="bill-slip-header">
                <div className="bill-brand-line">
                  {form.logoUrl ? <img alt="" src={form.logoUrl} /> : null}
                  <div>
                    <strong>{form.companyName || 'FactoryLedger'}</strong>
                    <span>{form.billTitle || 'Paper Tea Cup Bill'}</span>
                  </div>
                </div>
                <div>
                  <strong>FL-00000</strong>
                  <span>{new Date().toLocaleDateString()}</span>
                </div>
              </div>

              <div className="bill-party">
                <span>Company</span>
                <strong>{form.phone || 'Phone not set'}</strong>
                <p>{form.address || 'Address not set'}</p>
              </div>

              {(form.upiId || form.bankDetails) ? (
                <div className="bill-party">
                  <span>Payment Info</span>
                  {form.upiId ? <strong>UPI: {form.upiId}</strong> : null}
                  {form.bankDetails ? <p>{form.bankDetails}</p> : null}
                </div>
              ) : null}

              {(Number(form.defaultDiscount || 0) > 0 || Number(form.defaultTax || 0) > 0) ? (
                <div className="bill-totals">
                  <span>Default Discount</span>
                  <strong>{money(form.defaultDiscount)}</strong>
                  <span>Default Tax</span>
                  <strong>{money(form.defaultTax)}</strong>
                </div>
              ) : null}

              <p className="bill-footer-note">{form.footerNote || 'Footer note will appear here.'}</p>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default Settings;
