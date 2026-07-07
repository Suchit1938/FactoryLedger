import React, { useEffect, useMemo, useState } from 'react';
import { billApi, customerApi, productApi } from '../services/api';
import Alert from '../components/Alert';
import { useToast } from '../components/ToastProvider.jsx';
import useLookups from '../hooks/useLookups';
import useBillForm from '../hooks/useBillForm';
import {
  isNonNegativeMoney,
  isPositiveMoney,
  isValidIndianPhone,
  normalizePhone,
} from '../utils/validation.js';


const emptyProductForm = {
  name: 'Paper Tea Cup',
  category: 'non-spectra',
  variety: '55',
  packagingSize: '24',
  unitLabel: 'pack',
  packetCountPerCarton: '224',
  rateMode: 'piece',
  rate: '0',
  currentStock: '0',
  lowStockThreshold: '0',
  notes: '',
};

const productCategoryOptions = ['non-spectra', 'spectra'];
const cupSizeMlOptions = ['55', '85', '110'];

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
  rate: '',
  rateMode: 'piece',
};

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function formatRate(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 4,
    minimumFractionDigits: 4,
  });
}

function toTitleCase(value) {
  return String(value || '')
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

function productDropdownLabel(product) {
  return `${toTitleCase(product.category)} ${product.variety}ml paper cup`;
}

function rateLabel(rateMode) {
  return rateMode === 'piece' ? 'piece / cup' : 'packet';
}

function normalizeProductPart(value) {
  return String(value || '').trim().toLowerCase();
}

function productIdentityKey(product) {
  return [
    normalizeProductPart(product.category),
    normalizeProductPart(product.variety),
    normalizeProductPart(product.packagingSize),
    String(Number(product.packetCountPerCarton || 0)),
  ].join('|');
}

function validateProductForm(form, existingProducts = []) {
  if (!form.name.trim()) {
    return 'Product name is required';
  }

  if (!form.category.trim()) {
    return 'Category is required';
  }

  if (!form.variety.trim()) {
    return 'Cup size ml is required';
  }

  if (!/^\d{1,4}$/.test(form.variety.trim())) {
    return 'Cup size ml must be a whole number';
  }

  if (!form.packagingSize.trim()) {
    return 'Cups per packet is required';
  }

  if (!Number.isInteger(Number(form.packagingSize)) || Number(form.packagingSize) < 1) {
    return 'Cups per packet must be a whole number greater than zero';
  }

  if (!Number.isInteger(Number(form.packetCountPerCarton)) || Number(form.packetCountPerCarton) < 1) {
    return 'Packets per carton must be a whole number greater than zero';
  }

  if (!isPositiveMoney(form.rate, 4)) {
    return 'Base rate must be greater than zero and use at most 4 decimal places';
  }

  if (!Number.isFinite(Number(form.currentStock)) || Number(form.currentStock) < 0) {
    return 'Opening stock cannot be negative';
  }

  if (!Number.isFinite(Number(form.lowStockThreshold)) || Number(form.lowStockThreshold) < 0) {
    return 'Low-stock threshold cannot be negative';
  }

  if (form.name.length > 80 || form.notes.length > 500) {
    return 'Product name must be 80 characters or less and notes must be 500 characters or less';
  }

  const duplicate = existingProducts.find((product) => productIdentityKey(product) === productIdentityKey(form));

  if (duplicate) {
    return 'This product is already added with the same category, cup size, cups per packet, and packets per carton';
  }

  return '';
}

function ProductCartonPricePreview({ form }) {
  const packagingSize = Number(form.packagingSize || 0);
  const rate = Number(form.rate || 0);
  const packetsPerCarton = Number(form.packetCountPerCarton || 0);
  const packetRate = form.rateMode === 'piece' ? packagingSize * rate : rate;
  const cartonValue = packetRate * packetsPerCarton;
  const formula = form.rateMode === 'piece'
    ? `${packetsPerCarton || 'packets/carton'} * ${formatRate(rate)} * ${packagingSize || 'cups/packet'}`
    : `${packetsPerCarton || 'packets/carton'} * ${formatRate(rate)}`;

  return (
    <div className="field-wide product-form-preview">
      <span>Base Carton Price</span>
      <strong>{money(cartonValue)}</strong>
      <small>{formula}</small>
      <small>Customer pricing can override this base rate during billing.</small>
    </div>
  );
}

function QuickProductForm({ onCancel, onSaved, products }) {
  const toast = useToast();
  const [form, setForm] = useState(emptyProductForm);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const validationError = validateProductForm(form, products);
    setError(validationError);

    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);

    try {
      await productApi.create({
        ...form,
        rate: Number(form.rate || 0),
        packetCountPerCarton: Number(form.packetCountPerCarton || 1),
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
          <h2 id="quick-product-title">Add paper tea cup</h2>
        </div>
        <button className="icon-button" type="button" onClick={onCancel} aria-label="Close form">
          X
        </button>
      </div>

      <form className="customer-form" onSubmit={handleSubmit}>
        <div className="field-wide form-section-title">
          <span>Product identity</span>
          <p>Choose the category and cup size, then enter the packet and carton counts used by the factory.</p>
        </div>

        <label>
          Product Name
          <input maxLength="80" name="name" onChange={updateField} required value={form.name} />
        </label>

        <label>
          Category
          <select
            name="category"
            onChange={updateField}
            required
            value={form.category}
          >
            {productCategoryOptions.map((option) => (
              <option key={option} value={option}>
                {option === 'non-spectra' ? 'Non Spectra' : 'Spectra'}
              </option>
            ))}
          </select>
        </label>

        <label>
          Cup Size (ml)
          <input
            list="quick-product-varieties"
            name="variety"
            onChange={updateField}
            placeholder="Enter cup size"
            required
            value={form.variety}
          />
        </label>

        <label>
          Cups per Packet
          <input
            min="1"
            name="packagingSize"
            onChange={updateField}
            placeholder="Enter cups per packet"
            required
            step="1"
            type="number"
            value={form.packagingSize}
          />
        </label>

        <div className="field-wide form-section-title">
          <span>Carton and base rate</span>
          <p>Set the default product rate. Customer-specific rates are set from the customer profile and override this during billing.</p>
        </div>

        <label>
          Packets per Carton
          <input
            min="1"
            name="packetCountPerCarton"
            onChange={updateField}
            required
            step="1"
            type="number"
            value={form.packetCountPerCarton}
          />
        </label>

        <label>
          Base Rate Type
          <select name="rateMode" onChange={updateField} value={form.rateMode}>
            <option value="packet">Per packet</option>
            <option value="piece">Per piece / cup</option>
          </select>
        </label>

        <label>
          Base Rate
          <input min="0.0001" name="rate" onChange={updateField} required step="0.0001" type="number" value={form.rate} />
        </label>

        <label>
          Opening Stock Cartons
          <input
            min="0"
            name="currentStock"
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.currentStock}
          />
        </label>

        <label>
          Low-Stock Threshold
          <input
            min="0"
            name="lowStockThreshold"
            onChange={updateField}
            step="0.01"
            type="number"
            value={form.lowStockThreshold}
          />
        </label>

        <ProductCartonPricePreview form={form} />

        <datalist id="quick-product-varieties">
          {cupSizeMlOptions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
        <label className="field-wide">
          Notes
          <textarea maxLength="500" name="notes" onChange={updateField} rows="3" value={form.notes} />
        </label>

        {error ? <p className="form-error field-wide">{error}</p> : null}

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
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  function updateField(event) {
    setForm((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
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
          <input maxLength="100" name="name" onChange={updateField} required value={form.name} />
        </label>

        <label>
          Phone
          <input
            inputMode="numeric"
            maxLength="12"
            name="phone"
            onChange={updateField}
            pattern="(?:91)?[6-9][0-9]{9}"
            required
            value={form.phone}
          />
        </label>

        <label>
          Opening Due
          <input min="0" name="openingDue" onChange={updateField} step="0.01" type="number" value={form.openingDue} />
        </label>

        <label className="field-wide">
          Address
          <textarea maxLength="500" name="address" onChange={updateField} rows="3" value={form.address} />
        </label>

        <label className="field-wide">
          Notes
          <textarea maxLength="500" name="notes" onChange={updateField} rows="3" value={form.notes} />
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
            {company.gstNumber ? <span>GST: {company.gstNumber}</span> : null}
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
            <th>Cups/Packet</th>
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
              <td>{item.unitSnapshot}</td>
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
    const categorySizeRateOverride = selectedCustomer?.rateOverrides?.find(
      (item) =>
        String(item.category || '').toLowerCase() === String(product.category || '').toLowerCase() &&
        String(item.variety || '').toLowerCase() === String(product.variety || '').toLowerCase()
    );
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

  function packetRateForProduct(product, pricing = pricingForProduct(product)) {
    const packagingSize = Number(product?.packagingSize || 0);

    if (pricing.rateMode === 'piece') {
      return packagingSize * pricing.rate;
    }

    return pricing.rate;
  }

  function lineTotalForProduct(product, quantity, pricing = pricingForProduct(product)) {
    return packetRateForProduct(product, pricing) * Number(product?.packetCountPerCarton || 1) * quantity;
  }

  const draftProduct = productById.get(lineDraft.product);
  const draftBasePricing = basePricingForProduct(draftProduct);
  const draftDecidedPricing = pricingForProduct(draftProduct);
  const draftHasCustomerRate = Boolean(
    draftProduct && selectedCustomer?.rateOverrides?.some((rateOverride) =>
      rateOverride.product === draftProduct.id ||
      (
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
    ? lineTotalForProduct(draftProduct, Number(lineDraft.quantity || 0), draftEditablePricing)
    : 0;

  function formulaText(product, pricing, packetRate) {
    if (!product) {
      return 'Select product';
    }

    if (pricing.rateMode === 'piece') {
      return `${product.packagingSize} x ${money(pricing.rate)} x ${product.packetCountPerCarton || 1}`;
    }

    return `${product.packetCountPerCarton || 1} x ${money(packetRate)}`;
  }

  const summary = useMemo(() => {
    const subtotal = items.reduce((total, item) => {
      const product = productById.get(item.product);
      const quantity = Number(item.quantity || 0);
      const pricing = { rate: Number(item.rate || 0), rateMode: item.rateMode || 'piece' };
      return total + lineTotalForProduct(product, quantity, pricing);
    }, 0);
    const total = subtotal;
    const paid = Number(paidAmount || 0);
    const due = Math.max(total - paid, 0);
    return { subtotal, total, paid, due };
  }, [items, paidAmount, productById]);

  function updateLineDraft(field, value) {
    setLineDraft((current) => {
      if (field !== 'product') {
        return { ...current, [field]: value };
      }

      const product = productById.get(value);
      const pricing = pricingForProduct(product);
      return {
        ...current,
        product: value,
        rate: pricing.rate ? String(pricing.rate) : '',
        rateMode: pricing.rateMode || 'piece',
      };
    });
  }

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: value } : item
      )
    );
  }

  function addDraftToBill() {
    const product = productById.get(lineDraft.product);
    const quantity = Number(lineDraft.quantity || 0);
    const rate = Number(lineDraft.rate || 0);

    if (!product) {
      const message = 'Select a product before adding it to the bill';
      setError(message);
      toast.warning(message);
      return;
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
      const message = 'Cartons must be greater than zero';
      setError(message);
      toast.warning(message);
      return;
    }

    if (!Number.isFinite(rate) || rate <= 0) {
      const message = 'Rate must be greater than zero';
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
        rate: String(rate),
        rateMode: lineDraft.rateMode || 'piece',
      },
    ]);
    setLineDraft(emptyBillLineDraft);
    setError('');
    toast.info('Product added to bill.');
  }

  function removeItem(index) {
    setItems((current) => current.filter((_, itemIndex) => itemIndex !== index));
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

      if (!product) {
        return 'Select a product for every bill line';
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        return 'Cartons must be greater than zero';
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
    const validationError = validateForm();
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
          <h1>Create paper cup bill</h1>
        </div>
      </header>

      <form className="billing-layout" onSubmit={handleSubmit}>
        <section className="workspace-panel bill-builder">
          <div className="bill-customer-panel field-wide">
            <label>
              Customer
              <div className="selector-with-action">
                  <select value={customerId} onChange={(event) => setCustomerId(event.target.value)} required>
                  <option value="">Select the customer</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
                <button className="secondary-button" type="button" onClick={() => setIsCustomerFormOpen(true)}>
                  Add Customer
                </button>
              </div>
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
              <p className="table-subtext">Pick one product, confirm cartons and rate, then add it to the bill list.</p>
            </div>
            <div className="row-actions">
              <button className="secondary-button" type="button" onClick={() => setIsProductFormOpen(true)}>
                Add Product
              </button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="empty-state">
              <strong>No products available</strong>
              <p>Add a paper tea cup product before creating bill rows.</p>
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
                    onChange={(event) => updateLineDraft('product', event.target.value)}
                  >
                    <option value="">Select the product</option>
                    {products.map((productOption) => (
                      <option key={productOption.id} value={productOption.id}>
                        {productDropdownLabel(productOption)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Cartons
                  <input
                    min="0.01"
                    step="0.01"
                    type="number"
                    value={lineDraft.quantity}
                    onChange={(event) => updateLineDraft('quantity', event.target.value)}
                  />
                </label>

                <label>
                  Billing Rate
                  <input
                    min="0.01"
                    step="0.0001"
                    type="number"
                    value={lineDraft.rate}
                    onChange={(event) => updateLineDraft('rate', event.target.value)}
                  />
                </label>

                <label>
                  Rate Type
                  <select value={lineDraft.rateMode} onChange={(event) => updateLineDraft('rateMode', event.target.value)}>
                    <option value="piece">Per piece / cup</option>
                    <option value="packet">Per packet</option>
                  </select>
                </label>

                <button type="button" onClick={addDraftToBill}>
                  Add to Bill
                </button>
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
                          const packetRate = packetRateForProduct(product, pricing);
                          const lineTotal = product ? lineTotalForProduct(product, Number(item.quantity || 0), pricing) : 0;

                          return (
                            <tr key={`${item.product}-${index}`}>
                              <td>
                                <div className="product-title-cell">
                                  <strong>{product ? `${toTitleCase(product.category)} / ${product.variety}ml` : 'Product removed'}</strong>
                                  <span>{product ? `${product.packagingSize}x${product.packetCountPerCarton || 1}` : ''}</span>
                                </div>
                              </td>
                              <td>
                                <input
                                  min="0.01"
                                  step="0.01"
                                  type="number"
                                  value={item.quantity}
                                  onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                                />
                              </td>
                              <td>
                                <div className="line-rate-editor">
                                  <input
                                    min="0.01"
                                    step="0.0001"
                                    type="number"
                                    value={item.rate}
                                    onChange={(event) => updateItem(index, 'rate', event.target.value)}
                                  />
                                  <select value={item.rateMode} onChange={(event) => updateItem(index, 'rateMode', event.target.value)}>
                                    <option value="piece">piece</option>
                                    <option value="packet">packet</option>
                                  </select>
                                </div>
                              </td>
                              <td>{product ? formulaText(product, pricing, packetRate) : ''}</td>
                              <td>
                                <strong>{money(lineTotal)}</strong>
                              </td>
                              <td>
                                <button className="secondary-button" type="button" onClick={() => removeItem(index)}>
                                  Remove
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan="4" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Total Amount:</td>
                          <td style={{ padding: '12px' }}>
                            <strong>{money(summary.total)}</strong>
                          </td>
                          <td></td>
                        </tr>
                        <tr>
                          <td colSpan="4" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Paid Amount:</td>
                          <td style={{ padding: '12px' }}>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={paidAmount}
                              onChange={(event) => setPaidAmount(event.target.value)}
                              className="table-total-input"
                            />
                          </td>
                          <td></td>
                        </tr>
                        <tr>
                          <td colSpan="4" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Due Amount:</td>
                          <td style={{ padding: '12px' }}>
                            <strong className={summary.due > 0 ? 'amount-due' : ''}>{money(summary.due)}</strong>
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          <label className="field-wide">
            Note
          <textarea maxLength="500" rows="3" value={note} onChange={(event) => setNote(event.target.value)} />
          </label>

          {error ? <p className="form-error field-wide">{error}</p> : null}

          <div className="form-actions field-wide" style={{ marginTop: '20px' }}>
            <button disabled={isSaving} type="submit">
              {isSaving ? 'Saving bill...' : 'Save bill'}
            </button>
          </div>
        </section>
      </form>

      {savedBill ? (
        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Saved bill</h2>
            <button type="button" onClick={() => {
              toast.info('Opening print dialog for the saved bill.');
              window.print();
            }}>
              Print / Save PDF
            </button>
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
