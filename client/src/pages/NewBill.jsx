import React, { useEffect, useMemo, useState } from 'react';
import { PackagePlus, Plus, Save, Trash2, UserPlus } from 'lucide-react';
import { billApi } from '../services/api';
import BillSlipViewer from '../components/BillSlipViewer.jsx';
import CustomerForm from '../components/CustomerForm.jsx';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import ProductForm from '../components/ProductForm.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import useLookups from '../hooks/useLookups';
import useBillForm from '../hooks/useBillForm';
import {
  formatProductDisplayName,
  formatVarietyLabel,
  toTitleCase,
} from '../utils/productHelpers.js';
import { formatMoney as money } from '../utils/formatters.js';
import {
  formatBillFormula,
  formatSlipRate,
  getBillLineTotal,
  getCustomerPricing,
  getPacketRate,
  hasCustomerRateOverride,
  resolveAutomatedCustomerPricing,
  validateBillLine,
  validateBillSummary,
} from '../utils/billHelpers.js';

const emptyBillLineDraft = {
  product: '',
  quantity: '',
  packagingSize: '',
  packetCountPerCarton: '1',
  rate: '',
  rateMode: 'piece',
};

function productDropdownLabel(product) {
  return formatProductDisplayName(product);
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
  const [lastRatesByProduct, setLastRatesByProduct] = useState({});
  const [draftRateEdited, setDraftRateEdited] = useState(false);
  const [whatsappConfigured, setWhatsappConfigured] = useState(false);
  const [autoSendWhatsApp, setAutoSendWhatsApp] = useState(false);
  const [autoSendKey, setAutoSendKey] = useState('');

  useEffect(() => {
    let active = true;

    async function loadWhatsAppStatus() {
      if (typeof billApi?.whatsappStatus !== 'function') {
        return;
      }

      try {
        const status = await billApi.whatsappStatus();
        if (active) {
          const configured = Boolean(status?.configured);
          setWhatsappConfigured(configured);
          setAutoSendWhatsApp(configured && status?.autoSendOnCreate !== false);
        }
      } catch (_error) {
        if (active) {
          setWhatsappConfigured(false);
          setAutoSendWhatsApp(false);
        }
      }
    }

    loadWhatsAppStatus();

    return () => {
      active = false;
    };
  }, []);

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

  useEffect(() => {
    let active = true;

    if (!customerId) {
      setLastRatesByProduct({});
      return undefined;
    }

    billApi
      .customerLastRates(customerId)
      .then((response) => {
        if (active) {
          setLastRatesByProduct(response?.lastRates || {});
        }
      })
      .catch(() => {
        if (active) {
          setLastRatesByProduct({});
        }
      });

    return () => {
      active = false;
    };
  }, [customerId]);

  useEffect(() => {
    if (!lineDraft.product || draftRateEdited) {
      return;
    }

    const product = productById.get(lineDraft.product);
    if (!product) {
      return;
    }

    const resolved = resolveAutomatedCustomerPricing(product, selectedCustomer, lastRatesByProduct);
    setLineDraft((current) => ({
      ...current,
      rate: resolved.rate ? String(resolved.rate) : '',
      rateMode: resolved.rateMode || 'piece',
    }));
  }, [draftRateEdited, lastRatesByProduct, lineDraft.product, productById, selectedCustomer, setLineDraft]);

  const pricingForProduct = (product) => getCustomerPricing(product, selectedCustomer);
  const basePricingForProduct = (product) =>
    product ? { rate: product.rate, rateMode: product.rateMode || 'piece' } : { rate: 0, rateMode: 'piece' };
  const packetRateForItem = getPacketRate;
  const lineTotalForItem = getBillLineTotal;

  const draftProduct = productById.get(lineDraft.product);
  const draftBasePricing = basePricingForProduct(draftProduct);
  const draftDecidedPricing = pricingForProduct(draftProduct);
  const draftHasCustomerRate = hasCustomerRateOverride(draftProduct, selectedCustomer);
  const draftResolvedPricing = resolveAutomatedCustomerPricing(draftProduct, selectedCustomer, lastRatesByProduct);
  const draftLastBilled = draftResolvedPricing.lastBilled;
  const draftEditablePricing = {
    rate: Number(lineDraft.rate || 0),
    rateMode: lineDraft.rateMode || 'piece',
  };
  const draftLineTotal = draftProduct
    ? lineTotalForItem(lineDraft, draftEditablePricing)
    : 0;

  const formulaText = formatBillFormula;

  const summary = useMemo(() => {
    const subtotal = items.reduce((total, item) => {
      if (!productById.get(item.product)) {
        return total;
      }
      return total + getBillLineTotal(item, { rate: Number(item.rate || 0), rateMode: item.rateMode || 'piece' });
    }, 0);
    const total = subtotal;
    const paid = Number(paidAmount || 0);
    return { subtotal, total, paid, due: Math.max(total - paid, 0) };
  }, [items, paidAmount, productById]);

  const draftFieldErrors = useMemo(
    () => validateBillLine(lineDraft, productById.get(lineDraft.product), { isDraft: true, items }),
    [items, lineDraft, productById]
  );

  const billFieldErrors = useMemo(
    () => validateBillSummary({ customerId, items, paidAmount, total: summary.total, note }),
    [customerId, items, note, paidAmount, summary.total]
  );

  const itemFieldErrors = useMemo(
    () => items.map((item, index) => validateBillLine(item, productById.get(item.product), { items, excludeIndex: index })),
    [items, productById]
  );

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
    if (field === 'rate') {
      setDraftRateEdited(true);
    } else if (field === 'product') {
      setDraftRateEdited(false);
    }

    setLineDraft((current) => {
      if (field !== 'product') {
        return { ...current, [field]: value };
      }

      const product = productById.get(value);
      const pricing = resolveAutomatedCustomerPricing(product, selectedCustomer, lastRatesByProduct);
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

    setItems((current) => [
      ...current,
      {
        product: lineDraft.product,
        quantity: String(Number(lineDraft.quantity || 0)),
        packagingSize: String(lineDraft.packagingSize || '').trim(),
        packetCountPerCarton: String(lineDraft.packetCountPerCarton || '1').trim(),
        rate: String(Number(lineDraft.rate || 0)),
        rateMode: lineDraft.rateMode || 'piece',
      },
    ]);
    setLineDraft(emptyBillLineDraft);
    setDraftTouched({});
    setDraftRateEdited(false);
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
    const validationError = firstCurrentBillError();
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
      setAutoSendKey(whatsappConfigured && autoSendWhatsApp ? `${response.bill.id}-${Date.now()}` : '');
      setCustomerId('');
      setLastRatesByProduct({});
      setLineDraft(emptyBillLineDraft);
      setItems([]);
      setPaidAmount('0');
      setNote('');
      setBillTouched({});
      setDraftTouched({});
      setDraftRateEdited(false);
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

                <button className="btn-with-icon" type="button" onClick={addDraftToBill}><Plus size={16} aria-hidden="true" /> Add</button>
              </div>

              <div className="bill-rate-strip">
                <div>
                  <span>Base rate</span>
                  <strong>{draftProduct ? formatSlipRate(draftBasePricing.rate) : 'Select product'}</strong>
                </div>
                <div className={draftResolvedPricing.source === 'decided' ? 'customer-rate-meta' : ''}>
                  <span>Decided customer rate</span>
                  <strong>
                    {draftProduct
                      ? draftHasCustomerRate
                        ? formatSlipRate(draftDecidedPricing.rate)
                        : 'Not set'
                      : 'Select product'}
                  </strong>
                </div>
                <div className={draftResolvedPricing.source === 'last-bill' ? 'customer-rate-meta' : ''}>
                  <span>Last billed rate</span>
                  <strong>
                    {draftProduct
                      ? draftLastBilled
                        ? `${formatSlipRate(draftLastBilled.rate)} (${draftLastBilled.billNumber})`
                        : 'No previous bill'
                      : 'Select product'}
                  </strong>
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
                              <td data-label="Product">
                                <div className="product-title-cell">
                                  <strong>{product ? product.name : 'Product removed'}</strong>
                                  <span>{product ? `${product.categoryLabel || toTitleCase(product.category)}${product.variety ? ` / ${formatVarietyLabel(product.variety)}` : ''}` : ''}</span>
                                </div>
                              </td>
                              <td data-label="Cartons">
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
                              <td data-label="Pcs / Pkt">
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
                              <td data-label="Pkts / Ctn">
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
                              <td data-label="Rate">
                                <input
                                  min="0.01"
                                  onBlur={() => setItemTouched((current) => ({ ...current, [`${index}.rate`]: true }))}
                                  step="0.0001"
                                  type="number"
                                  value={item.rate}
                                  onChange={(event) => updateItem(index, 'rate', event.target.value)}
                                  {...fieldProps(itemError(index, 'rate'), `bill-item-${index}-rate-error`)}
                                />
                                <FieldError id={`bill-item-${index}-rate-error`} message={itemError(index, 'rate')} />
                              </td>
                              <td data-label="Formula">{product ? formulaText(item, pricing, packetRate) : ''}</td>
                              <td data-label="Total">
                                <strong>{money(lineTotal)}</strong>
                              </td>
                              <td data-label="Action">
                                <button className="action-icon-btn danger-button" type="button" onClick={() => removeItem(index)} aria-label="Remove" title="Remove item"><Trash2 size={15} aria-hidden="true" /></button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan="6" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Total Amount:</td>
                          <td data-label="Total Amount" style={{ padding: '12px' }}>
                            <strong>{money(summary.total)}</strong>
                          </td>
                          <td></td>
                        </tr>
                        <tr>
                          <td colSpan="6" className="align-right" style={{ fontWeight: 'bold', padding: '12px' }}>Paid Amount:</td>
                          <td data-label="Paid Amount" style={{ padding: '12px' }}>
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
                          <td data-label="Due Amount" style={{ padding: '12px' }}>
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

          {selectedCustomer &&
          Number(selectedCustomer.creditLimit || 0) > 0 &&
          Number(selectedCustomer.currentDue || 0) + Number(summary.due || 0) >
            Number(selectedCustomer.creditLimit) ? (
            <p className="form-warning field-wide" role="status">
              Credit limit warning: {selectedCustomer.name}&apos;s balance after this bill (
              {money(Number(selectedCustomer.currentDue || 0) + Number(summary.due || 0))}) exceeds their credit
              limit of {money(selectedCustomer.creditLimit)}.
            </p>
          ) : null}

          {whatsappConfigured ? (
            <label className="whatsapp-autosend-toggle field-wide">
              <input
                type="checkbox"
                checked={autoSendWhatsApp}
                onChange={(event) => setAutoSendWhatsApp(event.target.checked)}
              />
              <span>
                Auto-send bill on WhatsApp after saving
                {selectedCustomer?.phone ? ` (to ${selectedCustomer.phone})` : ''}
              </span>
            </label>
          ) : null}

          <div className="form-actions field-wide" style={{ marginTop: '20px' }}>
            <button className="btn-with-icon" disabled={isSaving} type="submit"><Save size={16} aria-hidden="true" /> {isSaving ? 'Saving bill...' : 'Save bill'}</button>
          </div>
        </section>
      </form>

      {savedBill ? (
        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Saved bill</h2>
          </div>
          <BillSlipViewer bill={savedBill} autoSendKey={autoSendKey} />
        </section>
      ) : null}

      {isProductFormOpen ? (
        <div className="modal-backdrop">
          <ProductForm idPrefix="quick-product" onCancel={() => setIsProductFormOpen(false)} onSaved={handleProductSaved} products={products} />
        </div>
      ) : null}

      {isCustomerFormOpen ? (
        <div className="modal-backdrop">
          <CustomerForm quick onCancel={() => setIsCustomerFormOpen(false)} onSaved={handleCustomerSaved} />
        </div>
      ) : null}
    </section>
  );
}

export default NewBill;
