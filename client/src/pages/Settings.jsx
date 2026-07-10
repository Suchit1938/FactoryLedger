import React, { useEffect, useState } from 'react';
import { settingsApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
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

  if (!isValidGstin(form.gstNumber)) {
    errors.gstNumber = 'GST number must be a valid GSTIN';
  }

  if (form.billTitle.length > 80) {
    errors.billTitle = 'Bill title must be 80 characters or less';
  }

  if (!isValidHttpUrl(form.logoUrl)) {
    errors.logoUrl = 'Logo URL must be a valid http or https URL';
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
  const [form, setForm] = useState(emptySettings);
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const fieldErrors = validateSettingsFields(form);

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
      gstNumber: true,
      billTitle: true,
      logoUrl: true,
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
                placeholder="Enter factory phone number"
                value={form.phone}
                {...fieldProps(touchedError(fieldErrors, touched, 'phone'), 'settings-phone-error')}
              />
              <FieldError id="settings-phone-error" message={touchedError(fieldErrors, touched, 'phone')} />
            </label>

            <label>
              GST Number
              <input
                maxLength="15"
                name="gstNumber"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Enter GST number"
                value={form.gstNumber}
                {...fieldProps(touchedError(fieldErrors, touched, 'gstNumber'), 'settings-gst-error')}
              />
              <FieldError id="settings-gst-error" message={touchedError(fieldErrors, touched, 'gstNumber')} />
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



            <label className="field-wide">
              Logo URL
              <input
                maxLength="500"
                name="logoUrl"
                onBlur={touchField}
                onChange={updateField}
                placeholder="Enter logo URL"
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
