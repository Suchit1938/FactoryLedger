import React, { useEffect, useMemo, useState } from 'react';
import { PackagePlus, Plus, Printer, Save, Trash2, UserPlus } from 'lucide-react';
import { billApi, customerApi, productApi } from '../services/api';
import Alert from '../components/Alert';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import useLookups from '../hooks/useLookups';
import useBillForm from '../hooks/useBillForm';
import {
  isNonNegativeMoney,
  isPositiveMoney,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';
import {
  emptyProductForm,
  formatProductDisplayName,
  formatVarietyLabel,
  nextProductFormForCategory,
  productCategoryOptions,
  toTitleCase,
  validateProductFields,
} from '../utils/productHelpers.js';

const emptyCustomerForm = {
  name: '',
  phone: '',
  openingDue: '0',
  address: '',
  notes: '',
};

const emptyBillLineDraft = {
  product: '',
  quantity: '',
  packagingSize: '',
  packetCountPerCarton: '1',
  rate: '',
  rateMode: 'piece',
};

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function productDropdownLabel(product) {
  return formatProductDisplayName(product);
}

function rateLabel(rateMode) {
  return rateMode === 'piece' ? 'piece' : 'packet';
}

function validateQuickCustomerFields(form) {
  const errors = {};

  if (!form.name.trim()) {
    errors.name = 'Customer name is required';
  } else if (form.name.trim().length > 100) {
    errors.name = 'Customer name must be 100 characters or less';
  }

  if (!form.phone.trim()) {
    errors.phone = 'Phone number is required';
  } else if (!isValidIndianPhone(form.phone)) {
    errors.phone = 'Phone number must be a valid Indian mobile number';
  }

  if (!isNonNegativeMoney(form.openingDue)) {
    errors.openingDue = 'Opening due must be a non-negative amount with at most 2 decimal places';
  }

  if (form.address.length > 500) {
    errors.address = 'Address must be 500 characters or less';
  }

  if (form.notes.length > 500) {
    errors.notes = 'Notes must be 500 characters or less';
  }

  return errors;
}

function QuickProductForm({ onCancel, onSaved, products }) {
  const toast = useToast();
  const [form, setForm] = useState(emptyProductForm);
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isPlastics = form.category === 'plastics';
  const fieldErrors = useMemo(() => validateProductFields(form, products), [form, products]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setForm((current) =>
      name === 'category'
        ? nextProductFormForCategory(current, value)
        : {
            ...current,
            [name]: value,
          }
    );
  }

  function touchField(event) {
    setTouched((current) => ({ ...current, [event.target.name]: true }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = Object.values(fieldErrors)[0];
    setTouched({
      name: true,
      category: true,
      variety: true,
      rate: true,
      currentStock: true,
      lowStockThreshold: true,
      notes: true,
      productIdentity: true,
    });
    setError(validationError || '');

    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      await productApi.create({
        ...form,
        variety: form.variety.trim(),
        rateMode: 'piece',
        rate: Number(form.rate || 0),
        currentStock: Number(form.currentStock || 0),
        lowStockThreshold: Number(form.lowStockThreshold || 0),
      });
      toast.success('Product saved.');
      onSaved();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save product';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="quick-product-title">
      <div className="form-panel-header">
        <div>
          <span>New product</span>
          <h2 id="quick-product-title">Add product</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          X
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <div className="field-wide form-section-title">
          <span>Product identity</span>
          <p>Choose the category, product name, and size (optional for plastics). Packet and carton counts are entered during billing.</p>
        </div>

        <div className="form-row-3">
          <label>
            Category
            <select
              name="category"
              onBlur={touchField}
              onChange={updateField}
              required
              value={form.category}
              {...fieldProps(touchedError(fieldErrors, touched, 'category'), 'quick-product-category-error')}
            >
              {productCategoryOptions.map((option) => (
                <option key={option} value={option}>
                  {toTitleCase(option)}
                </option>
              ))}
            </select>
            <FieldError id="quick-product-category-error" message={touchedError(fieldErrors, touched, 'category')} />
          </label>

          <label>
            Product Name
            <input
              maxLength="80"
              name="name"
              onBlur={touchField}
              onChange={updateField}
              placeholder={isPlastics ? 'Enter the plastic product name' : 'Enter the product name'}
              required
              value={form.name}
              {...fieldProps(touchedError(fieldErrors, touched, 'name'), 'quick-product-name-error')}
            />
            <FieldError id="quick-product-name-error" message={touchedError(fieldErrors, touched, 'name')} />
          </label>

          <label>
            {isPlastics ? 'Size (Optional)' : 'Cup Size (ml)'}
            <input
              autoComplete="off"
              maxLength={isPlastics ? '30' : '4'}
              name="variety"
              onBlur={touchField}
              onChange={updateField}
              placeholder={isPlastics ? 'Enter the size (optional)' : 'Enter the cup size'}
              required={!isPlastics}
              value={form.variety}
              {...fieldProps(touchedError(fieldErrors, touched, 'variety'), 'quick-product-variety-error')}
            />
            <FieldError id="quick-product-variety-error" message={touchedError(fieldErrors, touched, 'variety')} />
          </label>
        </div>

        <div className="field-wide form-section-title">
          <span>Base rate (per piece) &amp; stock</span>
          <p>Set the default per-piece rate and stock levels. Customer rates override this during billing.</p>
        </div>

        <div className="form-row-3">
          <label>
            Base Rate (per piece)
            <input
              min="0.0001"
              name="rate"
              onBlur={touchField}
              onChange={updateField}
              placeholder="Enter the base rate per piece"
              required
              step="0.0001"
              type="number"
              value={form.rate}
              {...fieldProps(touchedError(fieldErrors, touched, 'rate'), 'quick-product-rate-error')}
            />
            <FieldError id="quick-product-rate-error" message={touchedError(fieldErrors, touched, 'rate')} />
          </label>

          <label>
            Opening Stock Cartons
            <input
              min="0"
              name="currentStock"
              onBlur={touchField}
              onChange={updateField}
              step="0.01"
              type="number"
              value={form.currentStock}
              {...fieldProps(touchedError(fieldErrors, touched, 'currentStock'), 'quick-product-stock-error')}
            />
            <FieldError id="quick-product-stock-error" message={touchedError(fieldErrors, touched, 'currentStock')} />
          </label>

          <label>
            Low-Stock Threshold
            <input
              min="0"
              name="lowStockThreshold"
              onBlur={touchField}
              onChange={updateField}
              step="0.01"
              type="number"
              value={form.lowStockThreshold}
              {...fieldProps(touchedError(fieldErrors, touched, 'lowStockThreshold'), 'quick-product-threshold-error')}
            />
            <FieldError id="quick-product-threshold-error" message={touchedError(fieldErrors, touched, 'lowStockThreshold')} />
          </label>
        </div>

        <label className="field-wide">
          Notes
          <textarea
            maxLength="500"
            name="notes"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.notes}
            {...fieldProps(touchedError(fieldErrors, touched, 'notes'), 'quick-product-notes-error')}
          />
          <FieldError id="quick-product-notes-error" message={touchedError(fieldErrors, touched, 'notes')} />
        </label>

        {touched.productIdentity && fieldErrors.productIdentity ? (
          <p className="form-error field-wide">{fieldErrors.productIdentity}</p>
        ) : error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Save product'}
          </button>
        </div>
      </form>
    </section>
  );
}

function QuickCustomerForm({ onCancel, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(emptyCustomerForm);
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const fieldErrors = useMemo(() => validateQuickCustomerFields(form), [form]);

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function touchField(event) {
    setTouched((current) => ({ ...current, [event.target.name]: true }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setTouched({
      name: true,
      phone: true,
      openingDue: true,
      address: true,
      notes: true,
    });

    const validationError = Object.values(fieldErrors)[0];
    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      if (!form.name.trim() || form.name.trim().length > 100) {
        const message = 'Customer name is required and must be 100 characters or less';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (!isValidIndianPhone(form.phone)) {
        const message = 'Phone number must be a valid Indian mobile number';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (!isNonNegativeMoney(form.openingDue)) {
        const message = 'Opening due must be a non-negative amount with at most 2 decimal places';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      if (form.address.length > 500 || form.notes.length > 500) {
        const message = 'Address and notes must be 500 characters or less';
        setError(message);
        toast.warning(message);
        setIsSaving(false);
        return;
      }

      await customerApi.create({
        ...form,
        phone: normalizePhone(form.phone),
        openingDue: Number(form.openingDue || 0),
      });
      toast.success('Customer saved.');
      onSaved();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save customer';
      setError(message);
      toast.error(message);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="form-panel" aria-labelledby="quick-customer-title">
      <div className="form-panel-header">
        <div>
          <span>New customer</span>
          <h2 id="quick-customer-title">Add customer</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          X
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <label>
          Name
          <input
            maxLength="100"
            name="name"
            onBlur={touchField}
            onChange={updateField}
            required
            value={form.name}
            {...fieldProps(touchedError(fieldErrors, touched, 'name'), 'quick-customer-name-error')}
          />
          <FieldError id="quick-customer-name-error" message={touchedError(fieldErrors, touched, 'name')} />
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
            required
            value={form.phone}
            {...fieldProps(touchedError(fieldErrors, touched, 'phone'), 'quick-customer-phone-error')}
          />
          <FieldError id="quick-customer-phone-error" message={touchedError(fieldErrors, touched, 'phone')} />
        </label>

        <label>
          Opening Due
          <input
            min="0"
            name="openingDue"
            onBlur={touchField}
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.openingDue}
            {...fieldProps(touchedError(fieldErrors, touched, 'openingDue'), 'quick-customer-opening-due-error')}
          />
          <FieldError id="quick-customer-opening-due-error" message={touchedError(fieldErrors, touched, 'openingDue')} />
        </label>

        <label className="field-wide">
          Address
          <textarea
            maxLength="500"
            name="address"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.address}
            {...fieldProps(touchedError(fieldErrors, touched, 'address'), 'quick-customer-address-error')}
          />
          <FieldError id="quick-customer-address-error" message={touchedError(fieldErrors, touched, 'address')} />
        </label>

        <label className="field-wide">
          Notes
          <textarea
            maxLength="500"
            name="notes"
            onBlur={touchField}
            onChange={updateField}
            rows="3"
            value={form.notes}
            {...fieldProps(touchedError(fieldErrors, touched, 'notes'), 'quick-customer-notes-error')}
          />
          <FieldError id="quick-customer-notes-error" message={touchedError(fieldErrors, touched, 'notes')} />
        </label>

        {error ? <p className="form-error field-wide">{error}</p> : null}

        <div className="form-actions field-wide">
          <button className="secondary-button" type="button" onClick={onCancel}>
            Cancel
          </button>
          <button disabled={isSaving} type="submit">
            {isSaving ? 'Saving...' : 'Save customer'}
          </button>
        </div>
      </form>
    </section>
  );
}

function BillSlip({ bill }) {
  if (!bill) {
    return null;
  }

  const company = bill.companySnapshot || {};

  return (
    <section className="bill-slip" aria-label="Printable bill slip">
      <div className="bill-slip-header">
        <div className="bill-brand-line">
          {company.logoUrl ? <img alt="" src={company.logoUrl} /> : null}
          <div>
            <strong>{company.companyName || 'FactoryLedger'}</strong>
            <span>{company.billTitle || 'Paper Tea Cup Bill'}</span>
            {company.phone ? <span>{company.phone}</span> : null}

          </div>
        </div>
        <div>
          <strong>{bill.billNumber}</strong>
          <span>{new Date(bill.createdAt).toLocaleString()}</span>
        </div>
      </div>

      {company.address ? (
        <div className="bill-party">
          <span>Company Address</span>
          <p>{company.address}</p>
        </div>
      ) : null}

      <div className="bill-party">
        <span>Customer</span>
        <strong>{bill.customerNameSnapshot}</strong>
        <p>{bill.customerPhoneSnapshot}</p>
      </div>

      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Pcs/Packet</th>
            <th>Rate</th>
            <th>Cartons</th>
            <th>Packets/Carton</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((item) => (
            <tr key={`${item.product}-${item.unitSnapshot}`}>
              <td>{item.productNameSnapshot}</td>
              <td>{item.unitSnapshot || '-'}</td>
              <td>{money(item.rateSnapshot)} / {item.rateModeSnapshot === 'piece' ? 'piece' : 'packet'}</td>
              <td>{money(item.quantity)}</td>
              <td>{money(item.packetCountPerCartonSnapshot || 1)}</td>
              <td>{money(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="bill-totals">
        <span>Subtotal</span>
        <strong>{money(bill.subtotal)}</strong>
        <span>Discount</span>
        <strong>{money(bill.discount)}</strong>
        <span>Tax</span>
        <strong>{money(bill.tax)}</strong>
        <span>Total</span>
        <strong>{money(bill.total)}</strong>
        <span>Paid</span>
        <strong>{money(bill.paidAmount)}</strong>
        <span>Due</span>
        <strong>{money(bill.dueAmount)}</strong>
      </div>

      {company.footerNote ? <p className="bill-footer-note">{company.footerNote}</p> : null}
    </section>
  );
}

function NewBill() {
  const toast = useToast();
  const {
    customers,
    products,
    defaultAmounts,
    isLoading,
    error: lookupError,
    reload: reloadLookups,
  } = useLookups();

  const {
    customerId,
    setCustomerId,
    lineDraft,
    setLineDraft,
    items,
    setItems,
    discount,
    setDiscount,
    tax,
    setTax,
    paidAmount,
    setPaidAmount,
    note,
    setNote,
    error,
    setError,
    isSaving,
    setIsSaving,
    savedBill,
    setSavedBill,
    isProductFormOpen,
    setIsProductFormOpen,
    isCustomerFormOpen,
    setIsCustomerFormOpen,
  } = useBillForm({ defaultAmounts });
  const [billTouched, setBillTouched] = useState({});
  const [draftTouched, setDraftTouched] = useState({});
  const [itemTouched, setItemTouched] = useState({});

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId),
    [customerId, customers]
  );

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  // Sync default amounts when lookups finish loading
  useEffect(() => {
    if (!isLoading && defaultAmounts) {
      setDiscount(defaultAmounts.discount);
      setTax(defaultAmounts.tax);
    }
  }, [isLoading, defaultAmounts, setDiscount, setTax]);


  function pricingForProduct(product) {
    if (!product) {
      return { rate: 0, rateMode: 'packet' };
    }

    const exactRateOverride = selectedCustomer?.rateOverrides?.find(
      (item) => item.product === product.id
    );
    const categorySizeRateOverride = product.variety
      ? selectedCustomer?.rateOverrides?.find(
          (item) =>
            !item.product &&
            String(item.category || '').toLowerCase() === String(product.category || '').toLowerCase() &&
            String(item.variety || '').toLowerCase() === String(product.variety || '').toLowerCase()
        )
      : null;
    const rateOverride = exactRateOverride || categorySizeRateOverride;

    return rateOverride
      ? { rate: rateOverride.rate, rateMode: rateOverride.rateMode || 'packet' }
      : { rate: product.rate, rateMode: product.rateMode || 'packet' };
  }

  function basePricingForProduct(product) {
    if (!product) {
      return { rate: 0, rateMode: 'packet' };
    }

    return { rate: product.rate, rateMode: product.rateMode || 'packet' };
  }

  function packetRateForItem(item, pricing) {
    const packagingSize = Number(item?.packagingSize || 0);

    if (pricing.rateMode === 'piece') {
      return packagingSize * pricing.rate;
    }

    return pricing.rate;
  }

  function lineTotalForItem(item, pricing) {
    return (
      packetRateForItem(item, pricing) *
      Number(item?.packetCountPerCarton || 1) *
      Number(item?.quantity || 0)
    );
  }

  const draftProduct = productById.get(lineDraft.product);
  const draftBasePricing = basePricingForProduct(draftProduct);
  const draftDecidedPricing = pricingForProduct(draftProduct);
  const draftHasCustomerRate = Boolean(
    draftProduct && selectedCustomer?.rateOverrides?.some((rateOverride) =>
      rateOverride.product === draftProduct.id ||
      (
        Boolean(draftProduct.variety) &&
        !rateOverride.product &&
        String(rateOverride.category || '').toLowerCase() === String(draftProduct.category || '').toLowerCase() &&
        String(rateOverride.variety || '').toLowerCase() === String(draftProduct.variety || '').toLowerCase()
      )
    )
  );
  const draftEditablePricing = {
    rate: Number(lineDraft.rate || 0),
    rateMode: lineDraft.rateMode || 'piece',
  };
  const draftLineTotal = draftProduct
    ? lineTotalForItem(lineDraft, draftEditablePricing)
    : 0;

  function formulaText(item, pricing, packetRate) {
    if (!item?.product) {
      return 'Select product';
    }

    const packetsPerCarton = item.packetCountPerCarton || 1;
    if (pricing.rateMode === 'piece') {
      return `${item.packagingSize || 'pcs/pkt'} x ${money(pricing.rate)} x ${packetsPerCarton}`;
    }

    return `${packetsPerCarton} x ${money(packetRate)}`;
  }

  const summary = useMemo(() => {
    const subtotal = items.reduce((total, item) => {
      const product = productById.get(item.product);
      if (!product) {
        return total;
      }
      const pricing = { rate: Number(item.rate || 0), rateMode: item.rateMode || 'piece' };
      return total + lineTotalForItem(item, pricing);
    }, 0);
    const total = subtotal;
    const paid = Number(paidAmount || 0);
    const due = Math.max(total - paid, 0);
    return { subtotal, total, paid, due };
  }, [items, paidAmount, productById]);

  const draftFieldErrors = useMemo(() => {
    const errors = {};
    const product = productById.get(lineDraft.product);
    const quantity = Number(lineDraft.quantity || 0);
    const rate = Number(lineDraft.rate || 0);
    const rateMode = lineDraft.rateMode || 'piece';
    const packagingSize = Number(lineDraft.packagingSize || 0);
    const packetsPerCarton = Number(lineDraft.packetCountPerCarton || 0);

    if (!lineDraft.product) {
      errors.product = 'Select a product before adding it to the bill';
    } else if (!product) {
      errors.product = 'Selected product is no longer available';
    } else if (items.some((item) => item.product === lineDraft.product)) {
      errors.product = 'This product is already added to the bill';
    }

    if (!lineDraft.quantity) {
      errors.quantity = 'Cartons are required';
    } else if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.quantity = 'Cartons must be greater than zero';
    } else if (product && quantity > product.currentStock) {
      errors.quantity = `${product.displayName} has only ${product.currentStock} cartons in stock`;
    }

    if (rateMode === 'piece') {
      if (!String(lineDraft.packagingSize || '').trim()) {
        errors.packagingSize = 'Pieces per packet is required';
      } else if (!Number.isInteger(packagingSize) || packagingSize < 1) {
        errors.packagingSize = 'Pieces per packet must be a whole number';
      }
    } else if (
      String(lineDraft.packagingSize || '').trim() &&
      (!Number.isInteger(packagingSize) || packagingSize < 1)
    ) {
      errors.packagingSize = 'Pieces per packet must be a whole number';
    }

    if (!String(lineDraft.packetCountPerCarton || '').trim()) {
      errors.packetCountPerCarton = 'Packets per carton is required';
    } else if (!Number.isInteger(packetsPerCarton) || packetsPerCarton < 1) {
      errors.packetCountPerCarton = 'Packets per carton must be a whole number';
    }

    if (!lineDraft.rate) {
      errors.rate = 'Rate is required';
    } else if (!Number.isFinite(rate) || rate <= 0) {
      errors.rate = 'Rate must be greater than zero';
    } else if (!isPositiveMoney(lineDraft.rate, 4)) {
      errors.rate = 'Rate can have at most 4 decimal places';
    }

    return errors;
  }, [items, lineDraft, productById]);

  const billFieldErrors = useMemo(() => {
    const errors = {};

    if (!customerId) {
      errors.customer = 'Select a customer';
    }

    if (items.length === 0) {
      errors.items = 'Add at least one product';
    } else if (items.length > 50) {
      errors.items = 'A bill can contain at most 50 product lines';
    } else if (new Set(items.map((item) => item.product)).size !== items.length) {
      errors.items = 'A product can be added only once per bill';
    }

    if (Number(paidAmount || 0) < 0) {
      errors.paidAmount = 'Paid amount cannot be negative';
    } else if (!isNonNegativeMoney(paidAmount)) {
      errors.paidAmount = 'Paid amount can have at most 2 decimal places';
    } else if (Number(paidAmount || 0) > summary.total) {
      errors.paidAmount = 'Paid amount cannot be greater than total';
    }

    if (note.length > 500) {
      errors.note = 'Bill note must be 500 characters or less';
    }

    return errors;
  }, [customerId, items, note, paidAmount, summary.total]);

  const itemFieldErrors = useMemo(() => items.map((item) => {
    const errors = {};
    const product = productById.get(item.product);
    const quantity = Number(item.quantity || 0);
    const rate = Number(item.rate || 0);
    const rateMode = item.rateMode || 'piece';
    const packagingSize = Number(item.packagingSize || 0);
    const packetsPerCarton = Number(item.packetCountPerCarton || 0);

    if (!product) {
      errors.product = 'Product removed';
    }

    if (!item.quantity) {
      errors.quantity = 'Cartons are required';
    } else if (!Number.isFinite(quantity) || quantity <= 0) {
      errors.quantity = 'Cartons must be greater than zero';
    } else if (product && quantity > product.currentStock) {
      errors.quantity = `Only ${product.currentStock} cartons in stock`;
    }

    if (rateMode === 'piece') {
      if (!String(item.packagingSize || '').trim()) {
        errors.packagingSize = 'Pcs/pkt required';
      } else if (!Number.isInteger(packagingSize) || packagingSize < 1) {
        errors.packagingSize = 'Whole number >= 1';
      }
    } else if (
      String(item.packagingSize || '').trim() &&
      (!Number.isInteger(packagingSize) || packagingSize < 1)
    ) {
      errors.packagingSize = 'Whole number >= 1';
    }

    if (!String(item.packetCountPerCarton || '').trim()) {
      errors.packetCountPerCarton = 'Pkts/ctn required';
    } else if (!Number.isInteger(packetsPerCarton) || packetsPerCarton < 1) {
      errors.packetCountPerCarton = 'Whole number >= 1';
    }

    if (!item.rate) {
      errors.rate = 'Rate is required';
    } else if (!Number.isFinite(rate) || rate <= 0) {
      errors.rate = 'Rate must be greater than zero';
    } else if (!isPositiveMoney(item.rate, 4)) {
      errors.rate = 'Use at most 4 decimal places';
    }

    return errors;
  }), [items, productById]);

  function itemError(index, field) {
    return itemTouched[`${index}.${field}`] ? itemFieldErrors[index]?.[field] || '' : '';
  }

  function firstCurrentBillError() {
    return (
      billFieldErrors.customer ||
      billFieldErrors.items ||
      itemFieldErrors.flatMap((itemErrorSet) => Object.values(itemErrorSet))[0] ||
      billFieldErrors.paidAmount ||
      billFieldErrors.note ||
      ''
    );
  }

  function updateLineDraft(field, value) {
    setDraftTouched((current) => ({ ...current, [field]: true }));
    setLineDraft((current) => {
      if (field !== 'product') {
        return { ...current, [field]: value };
      }

      const product = productById.get(value);
      const pricing = pricingForProduct(product);
      return {
        ...current,
        product: value,
        packetCountPerCarton: current.packetCountPerCarton || '1',
        rate: pricing.rate ? String(pricing.rate) : '',
        rateMode: pricing.rateMode || 'piece',
      };
    });
  }

  function updateItem(index, field, value) {
    setItemTouched((current) => ({ ...current, [`${index}.${field}`]: true }));
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  }

  function addDraftToBill() {
    setDraftTouched({
      product: true,
      quantity: true,
      packagingSize: true,
      packetCountPerCarton: true,
      rate: true,
    });
    const draftError =
      draftFieldErrors.product ||
      draftFieldErrors.quantity ||
      draftFieldErrors.packagingSize ||
      draftFieldErrors.packetCountPerCarton ||
      draftFieldErrors.rate;

    if (draftError) {
      setError(draftError);
      toast.warning(draftError);
      return;
    }

    const product = productById.get(lineDraft.product);
    const quantity = Number(lineDraft.quantity || 0);
    const rate = Number(lineDraft.rate || 0);
    const rateMode = lineDraft.rateMode || 'piece';
    const packagingSize = String(lineDraft.packagingSize || '').trim();
    const packetCountPerCarton = String(lineDraft.packetCountPerCarton || '1').trim();

    if (!product) {
      const message = 'Select a product before adding it to the bill';
      setError(message);
      toast.warning(message);
      return;
    }

    if (quantity > product.currentStock) {
      const message = `${product.displayName} has only ${product.currentStock} cartons in stock`;
      setError(message);
      toast.warning(message);
      return;
    }

    if (items.some((item) => item.product === lineDraft.product)) {
      const message = 'This product is already added to the bill. Edit the existing line instead.';
      setError(message);
      toast.warning(message);
      return;
    }

    setItems((current) => [
      ...current,
      {
        product: lineDraft.product,
        quantity: String(quantity),
        packagingSize,
        packetCountPerCarton,
        rate: String(rate),
        rateMode,
      },
    ]);
    setLineDraft(emptyBillLineDraft);
    setDraftTouched({});
    setError('');
    toast.info('Product added to bill.');
  }

  function removeItem(index) {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
    setItemTouched({});
  }

  async function handleProductSaved() {
    setIsProductFormOpen(false);
    await reloadLookups();
  }

  async function handleCustomerSaved() {
    setIsCustomerFormOpen(false);
    await reloadLookups();
  }

  function validateForm() {
    if (!customerId) {
      return 'Select a customer';
    }

    if (items.length === 0) {
      return 'Add at least one product';
    }

    if (items.length > 50) {
      return 'A bill can contain at most 50 product lines';
    }

    if (new Set(items.map((item) => item.product)).size !== items.length) {
      return 'A product can be added only once per bill';
    }

    for (const item of items) {
      const product = productById.get(item.product);
      const quantity = Number(item.quantity || 0);
      const rate = Number(item.rate || 0);
      const rateMode = item.rateMode || 'piece';
      const packagingSize = Number(item.packagingSize || 0);
      const packetsPerCarton = Number(item.packetCountPerCarton || 0);

      if (!product) {
        return 'Select a product for every bill line';
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return 'Cartons must be greater than zero';
      }

      if (rateMode === 'piece' && (!Number.isInteger(packagingSize) || packagingSize < 1)) {
        return 'Pieces per packet must be a whole number greater than zero';
      }

      if (!Number.isInteger(packetsPerCarton) || packetsPerCarton < 1) {
        return 'Packets per carton must be a whole number greater than zero';
      }

      if (!Number.isFinite(rate) || rate <= 0) {
        return 'Rate must be greater than zero for every bill line';
      }

      if (!isPositiveMoney(item.rate, 4)) {
        return 'Rate can have at most 4 decimal places';
      }

      if (quantity > product.currentStock) {
        return `${product.displayName} has only ${product.currentStock} cartons in stock`;
      }
    }

    if (Number(paidAmount || 0) < 0) {
      return 'Paid amount cannot be negative';
    }

    if (!isNonNegativeMoney(paidAmount)) {
      return 'Paid amount can have at most 2 decimal places';
    }

    if (Number(paidAmount || 0) > summary.total) {
      return 'Paid amount cannot be greater than total';
    }

    if (note.length > 500) {
      return 'Bill note must be 500 characters or less';
    }

    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBillTouched({
      customer: true,
      items: true,
      paidAmount: true,
      note: true,
    });
    setItemTouched(Object.fromEntries(
      items.flatMap((_item, index) => [
        [`${index}.quantity`, true],
        [`${index}.packagingSize`, true],
        [`${index}.packetCountPerCarton`, true],
        [`${index}.rate`, true],
      ])
    ));
    const validationError = firstCurrentBillError() || validateForm();
    setError(validationError);

    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      const response = await billApi.create({
        customer: customerId,
        items: items.map((item) => ({
          product: item.product,
          quantity: Number(item.quantity),
          packagingSize: item.packagingSize ? Number(item.packagingSize) : undefined,
          packetCountPerCarton: Number(item.packetCountPerCarton || 1),
          rate: Number(item.rate),
          rateMode: item.rateMode || 'piece',
        })),
        discount: 0,
        tax: 0,
        paidAmount: Number(paidAmount || 0),
        note,
      });

      setSavedBill(response.bill);
      setCustomerId('');
      setLineDraft(emptyBillLineDraft);
      setItems([]);
      setPaidAmount('0');
      setNote('');
      setBillTouched({});
      setDraftTouched({});
      setItemTouched({});
      await reloadLookups();
      toast.success('Bill saved. Printable slip is ready.');
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save bill';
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
          <span>New Bill</span>
          <h1>Create bill</h1>
        </div>
      </header>

      <form className="billing-layout" onSubmit={handleSubmit}>
        <section className="workspace-panel bill-builder">
          <div className="bill-customer-panel field-wide">
            <label>
              Customer
              <div className="selector-with-action">
                <select
                  value={customerId}
                  onBlur={() => setBillTouched((current) => ({ ...current, customer: true }))}
                  onChange={(event) => {
                    setBillTouched((current) => ({ ...current, customer: true }));
                    setCustomerId(event.target.value);
                  }}
                  required
                  {...fieldProps(touchedError(billFieldErrors, billTouched, 'customer'), 'bill-customer-error')}
                >
                <option value="">Select the customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
              <button className="action-icon-btn secondary-button" type="button" onClick={() => setIsCustomerFormOpen(true)} aria-label="Add Customer" title="Add Customer"><UserPlus size={16} aria-hidden="true" /></button>
              </div>
              <FieldError id="bill-customer-error" message={touchedError(billFieldErrors, billTouched, 'customer')} />
            </label>

            <div className="bill-customer-facts">
              <div>
                <span>Current due</span>
                <strong>{money(selectedCustomer?.currentDue || 0)}</strong>
              </div>
              <div>
                <span>Decided rates</span>
                <strong>{selectedCustomer?.rateOverrides?.length || 0}</strong>
              </div>
            </div>
          </div>

          <div className="table-header-row">
            <div>
              <h2>Add product to bill</h2>
              <p className="table-subtext">Pick a product, enter packing for this order, cartons, and rate, then add it to the bill list.</p>
            </div>
            <div className="row-actions">
              <button className="secondary-button btn-with-icon" type="button" onClick={() => setIsProductFormOpen(true)}><PackagePlus size={16} aria-hidden="true" /> Add Product</button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="empty-state">
              <strong>No products available</strong>
              <p>Add a product before creating bill rows.</p>
              <button type="button" onClick={() => setIsProductFormOpen(true)}>
                Add Product
              </button>
            </div>
          ) : (
            <>
              <div className="bill-entry-panel">
                <label className="bill-entry-product">
                  Product
                  <select
                    value={lineDraft.product}
                    onBlur={() => setDraftTouched((current) => ({ ...current, product: true }))}
                    onChange={(event) => updateLineDraft('product', event.target.value)}
                    {...fieldProps(touchedError(draftFieldErrors, draftTouched, 'product'), 'bill-draft-product-error')}
                  >
                    <option value="">Select the product</option>
                    {products.map((productOption) => (
                      <option key={productOption.id} value={productOption.id}>
                        {productDropdownLabel(productOption)}
                      </option>
                    ))}
                  </select>
                  <FieldError id="bill-draft-product-error" message={touchedError(draftFieldErrors, draftTouched, 'product')} />
                </label>

                <label>
                  Cartons
                  <input
                    min="0.01"
                    onBlur={() => setDraftTouched((current) => ({ ...current, quantity: true }))}
                    placeholder="Enter cartons"
                    step="0.01"
                    type="number"
                    value={lineDraft.quantity}
                    onChange={(event) => updateLineDraft('quantity', event.target.value)}
                    {...fieldProps(touchedError(draftFieldErrors, draftTouched, 'quantity'), 'bill-draft-quantity-error')}
                  />
                  <FieldError id="bill-draft-quantity-error" message={touchedError(draftFieldErrors, draftTouched, 'quantity')} />
                </label>

                <label>
                  Pcs / Packet
                  <input
                    min="1"
                    onBlur={() => setDraftTouched((current) => ({ ...current, packagingSize: true }))}
                    placeholder={lineDraft.rateMode === 'piece' ? 'Enter pcs/packet' : 'Optional pcs/packet'}
                    step="1"
                    type="number"
                    value={lineDraft.packagingSize}
                    onChange={(event) => updateLineDraft('packagingSize', event.target.value)}
                    {...fieldProps(touchedError(draftFieldErrors, draftTouched, 'packagingSize'), 'bill-draft-packaging-error')}
                  />
                  <FieldError id="bill-draft-packaging-error" message={touchedError(draftFieldErrors, draftTouched, 'packagingSize')} />
                </label>

                <label>
                  Pkts / Carton
                  <input
                    min="1"
                    onBlur={() => setDraftTouched((current) => ({ ...current, packetCountPerCarton: true }))}
                    placeholder="Enter pkts/carton"
                    step="1"
                    type="number"
                    value={lineDraft.packetCountPerCarton}
                    onChange={(event) => updateLineDraft('packetCountPerCarton', event.target.value)}
                    {...fieldProps(touchedError(draftFieldErrors, draftTouched, 'packetCountPerCarton'), 'bill-draft-packets-error')}
                  />
                  <FieldError id="bill-draft-packets-error" message={touchedError(draftFieldErrors, draftTouched, 'packetCountPerCarton')} />
                </label>

                <label>
                  Billing Rate
                  <input
                    min="0.01"
                    onBlur={() => setDraftTouched((current) => ({ ...current, rate: true }))}
                    placeholder="Enter billing rate"
                    step="0.0001"
                    type="number"
                    value={lineDraft.rate}
                    onChange={(event) => updateLineDraft('rate', event.target.value)}
                    {...fieldProps(touchedError(draftFieldErrors, draftTouched, 'rate'), 'bill-draft-rate-error')}
                  />
                  <FieldError id="bill-draft-rate-error" message={touchedError(draftFieldErrors, draftTouched, 'rate')} />
                </label>

                <label>
                  Rate Unit
                  <select value={lineDraft.rateMode} onChange={(event) => updateLineDraft('rateMode', event.target.value)}>
                    <option value="piece">Per piece / cup</option>
                    <option value="packet">Per packet</option>
                  </select>
                </label>

                <button className="btn-with-icon" type="button" onClick={addDraftToBill}><Plus size={16} aria-hidden="true" /> Add</button>
              </div>

              <div className="bill-rate-strip">
                <div>
                  <span>Base rate</span>
                  <strong>{draftProduct ? `${money(draftBasePricing.rate)} / ${rateLabel(draftBasePricing.rateMode)}` : 'Select product'}</strong>
                </div>
                <div className={draftHasCustomerRate ? 'customer-rate-meta' : ''}>
                  <span>Decided customer rate</span>
                  <strong>{draftProduct ? `${money(draftDecidedPricing.rate)} / ${rateLabel(draftDecidedPricing.rateMode)}` : 'Select product'}</strong>
                </div>
                <div>
                  <span>Preview total</span>
                  <strong>{money(draftLineTotal)}</strong>
                </div>
              </div>

              <div className="bill-line-list">
                <div className="table-header-row">
                  <div>
                    <h2>Bill list</h2>
                    <p className="table-subtext">{items.length} product line{items.length === 1 ? '' : 's'} added</p>
                  </div>
                </div>

                {items.length === 0 ? (
                  <p className="empty-copy">No products added to this bill yet.</p>
                ) : (
                  <div className="table-shell">
                    <table className="bill-line-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Cartons</th>
                          <th>Pcs / Pkt</th>
                          <th>Pkts / Ctn</th>
                          <th>Rate</th>
                          <th>Formula</th>
                          <th>Total</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item, index) => {
                          const product = productById.get(item.product);
                          const pricing = { rate: Number(item.rate || 0), rateMode: item.rateMode || 'piece' };
                          const packetRate = packetRateForItem(item, pricing);
                          const lineTotal = product ? lineTotalForItem(item, pricing) : 0;

                          return (
                            <tr key={`${item.product}-${index}`}>
                              <td>
                                <div className="product-title-cell">
                                  <strong>{product ? product.name : 'Product removed'}</strong>
                                  <span>{product ? `${product.categoryLabel || toTitleCase(product.category)}${product.variety ? ` / ${formatVarietyLabel(product.variety)}` : ''}` : ''}</span>
                                </div>
                              </td>
                              <td>
                                <input
                                  min="0.01"
                                  onBlur={() => setItemTouched((current) => ({ ...current, [`${index}.quantity`]: true }))}
                                  step="0.01"
                                  type="number"
                                  value={item.quantity}
                                  onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                                  {...fieldProps(itemError(index, 'quantity'), `bill-item-${index}-quantity-error`)}
                                />
                                <FieldError id={`bill-item-${index}-quantity-error`} message={itemError(index, 'quantity')} />
                              </td>
                              <td>
                                <input
                                  min="1"
                                  onBlur={() => setItemTouched((current) => ({ ...current, [`${index}.packagingSize`]: true }))}
                                  placeholder={pricing.rateMode === 'piece' ? 'Enter pcs/packet' : 'Optional'}
                                  step="1"
                                  type="number"
                                  value={item.packagingSize}
                                  onChange={(event) => updateItem(index, 'packagingSize', event.target.value)}
                                  {...fieldProps(itemError(index, 'packagingSize'), `bill-item-${index}-packaging-error`)}
                                />
                                <FieldError id={`bill-item-${index}-packaging-error`} message={itemError(index, 'packagingSize')} />
                              </td>
                              <td>
                                <input
                                  min="1"
                                  onBlur={() => setItemTouched((current) => ({ ...current, [`${index}.packetCountPerCarton`]: true }))}
                                  step="1"
                                  type="number"
                                  value={item.packetCountPerCarton}
                                  onChange={(event) => updateItem(index, 'packetCountPerCarton', event.target.value)}
                                  {...fieldProps(itemError(index, 'packetCountPerCarton'), `bill-item-${index}-packets-error`)}
                                />
                                <FieldError id={`bill-item-${index}-packets-error`} message={itemError(index, 'packetCountPerCarton')} />
                              </td>
                              <td>
                                <div className="line-rate-editor">
                                  <input
                                    min="0.01"
                                    onBlur={() => setItemTouched((current) => ({ ...current, [`${index}.rate`]: true }))}
                                    step="0.0001"
                                    type="number"
                                    value={item.rate}
                                    onChange={(event) => updateItem(index, 'rate', event.target.value)}
                                    {...fieldProps(itemError(index, 'rate'), `bill-item-${index}-rate-error`)}
                                  />
                                  <select value={item.rateMode} onChange={(event) => updateItem(index, 'rateMode', event.target.value)}>
                                    <option value="piece">Per piece</option>
                                    <option value="packet">Per packet</option>
                                  </select>
                                </div>
                                <FieldError id={`bill-item-${index}-rate-error`} message={itemError(index, 'rate')} />
                              </td>
                              <td>{product ? formulaText(item, pricing, packetRate) : ''}</td>
                              <td>
                                <strong>{money(lineTotal)}</strong>
                              </td>
                              <td>
                                <button className="action-icon-btn danger-button" type="button" onClick={() => removeItem(index)} aria-label="Remove" title="Remove item"><Trash2 size={15} aria-hidden="true" /></button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan="6" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Total Amount:</td>
                          <td style={{ padding: '12px' }}>
                            <strong>{money(summary.total)}</strong>
                          </td>
                          <td></td>
                        </tr>
                        <tr>
                          <td colSpan="6" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Paid Amount:</td>
                          <td style={{ padding: '12px' }}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={paidAmount}
                              onBlur={() => setBillTouched((current) => ({ ...current, paidAmount: true }))}
                              onChange={(event) => {
                                setBillTouched((current) => ({ ...current, paidAmount: true }));
                                setPaidAmount(event.target.value);
                              }}
                              {...fieldProps(touchedError(billFieldErrors, billTouched, 'paidAmount'), 'bill-paid-amount-error', 'table-total-input')}
                            />
                            <FieldError id="bill-paid-amount-error" message={touchedError(billFieldErrors, billTouched, 'paidAmount')} />
                          </td>
                          <td></td>
                        </tr>
                        <tr>
                          <td colSpan="6" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Due Amount:</td>
                          <td style={{ padding: '12px' }}>
                            <strong className={summary.due > 0 ? 'amount-due' : ''}>{money(summary.due)}</strong>
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
                <FieldError id="bill-items-error" message={touchedError(billFieldErrors, billTouched, 'items')} />
              </div>
            </>
          )}

          <label className="field-wide">
            Note
          <textarea
            maxLength="500"
            onBlur={() => setBillTouched((current) => ({ ...current, note: true }))}
            rows="3"
            value={note}
            onChange={(event) => {
              setBillTouched((current) => ({ ...current, note: true }));
              setNote(event.target.value);
            }}
            {...fieldProps(touchedError(billFieldErrors, billTouched, 'note'), 'bill-note-error')}
          />
          <FieldError id="bill-note-error" message={touchedError(billFieldErrors, billTouched, 'note')} />
          </label>

          {error ? <p className="form-error field-wide">{error}</p> : null}

          <div className="form-actions field-wide" style={{ marginTop: '20px' }}>
            <button className="btn-with-icon" disabled={isSaving} type="submit"><Save size={16} aria-hidden="true" /> {isSaving ? 'Saving bill...' : 'Save bill'}</button>
          </div>
        </section>
      </form>

      {savedBill ? (
        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Saved bill</h2>
            <button className="btn-with-icon" type="button" onClick={() => {
              toast.info('Opening print dialog for the saved bill.');
              window.print();
            }}><Printer size={16} aria-hidden="true" /> Print / Save PDF</button>
          </div>
          <BillSlip bill={savedBill} />
        </section>
      ) : null}

      {isProductFormOpen ? (
        <div className="modal-backdrop">
          <QuickProductForm onCancel={() => setIsProductFormOpen(false)} onSaved={handleProductSaved} products={products} />
        </div>
      ) : null}

      {isCustomerFormOpen ? (
        <div className="modal-backdrop">
          <QuickCustomerForm onCancel={() => setIsCustomerFormOpen(false)} onSaved={handleCustomerSaved} />
        </div>
      ) : null}
    </section>
  );
}

export default NewBill;
