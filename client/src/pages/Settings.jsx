import React, { useEffect, useState } from 'react';
import { settingsApi } from '../services/api';
import { useToast } from '../components/ToastProvider.jsx';
import {
  isValidGstin,
  isValidHttpUrl,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';

const emptySettings = {
  companyName: '',
  address: '',
  phone: '',
  gstNumber: '',
  logoUrl: '',
  footerNote: '',
  defaultTax: '0',
  defaultDiscount: '0',
  billTitle: '',
};

function Settings() {
  const toast = useToast();
  const [form, setForm] = useState(emptySettings);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    async function loadSettings() {
      setIsLoading(true);
      setError('');

      try {
        const response = await settingsApi.get();
        setForm({
          companyName: response.settings.companyName || '',
          address: response.settings.address || '',
          phone: response.settings.phone || '',
          gstNumber: response.settings.gstNumber || '',
          logoUrl: response.settings.logoUrl || '',
          footerNote: response.settings.footerNote || '',
          defaultTax: String(response.settings.defaultTax || 0),
          defaultDiscount: String(response.settings.defaultDiscount || 0),
          billTitle: response.settings.billTitle || '',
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
  }, []);

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
    setSuccess('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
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

      if (!isValidGstin(form.gstNumber)) {
        const message = 'GST number must be a valid GSTIN';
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

      const response = await settingsApi.update({
        ...form,
        phone: normalizePhone(form.phone),
        defaultTax: 0,
        defaultDiscount: 0,
      });

      setForm({
        companyName: response.settings.companyName || '',
        address: response.settings.address || '',
        phone: response.settings.phone || '',
        gstNumber: response.settings.gstNumber || '',
        logoUrl: response.settings.logoUrl || '',
        footerNote: response.settings.footerNote || '',
        defaultTax: '0',
        defaultDiscount: '0',
        billTitle: response.settings.billTitle || '',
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

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>Settings</span>
          <h1>Company and bill settings</h1>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {success ? <p className="form-success">{success}</p> : null}

      {isLoading ? (
        <section className="workspace-panel">
          <p className="empty-copy">Loading settings...</p>
        </section>
      ) : (
        <div className="settings-layout">
          <form className="workspace-panel customer-form settings-form" onSubmit={handleSubmit}>
            <label>
              Company Name
              <input maxLength="100" name="companyName" onChange={updateField} required value={form.companyName} />
            </label>

            <label>
              Phone
              <input
                inputMode="numeric"
                maxLength="12"
                name="phone"
                onChange={updateField}
                pattern="(?:91)?[6-9][0-9]{9}"
                placeholder="Enter factory phone number"
                value={form.phone}
              />
            </label>

            <label>
              GST Number
              <input maxLength="15" name="gstNumber" onChange={updateField} placeholder="Enter GST number" value={form.gstNumber} />
            </label>

            <label>
              Bill Title
              <input maxLength="80" name="billTitle" onChange={updateField} value={form.billTitle} />
            </label>



            <label className="field-wide">
              Logo URL
              <input maxLength="500" name="logoUrl" onChange={updateField} placeholder="Enter logo URL" value={form.logoUrl} />
            </label>

            <label className="field-wide">
              Address
              <textarea maxLength="700" name="address" onChange={updateField} rows="3" value={form.address} />
            </label>

            <label className="field-wide">
              Footer Note
              <textarea maxLength="300" name="footerNote" onChange={updateField} rows="3" value={form.footerNote} />
            </label>

            <div className="form-actions field-wide">
              <button disabled={isSaving} type="submit">
                {isSaving ? 'Saving...' : 'Save settings'}
              </button>
            </div>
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
                {form.gstNumber ? <p>GST: {form.gstNumber}</p> : null}
              </div>



              <p className="bill-footer-note">{form.footerNote || 'Footer note will appear here.'}</p>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export default Settings;
