import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Printer, RotateCcw, Save, Trash2, Truck, X } from 'lucide-react';
import { productApi, purchaseApi, settingsApi, supplierApi } from '../services/api';
import { FieldError, fieldProps, touchedError } from '../components/FieldError.jsx';
import PurchaseSlip from '../components/PurchaseSlip.jsx';
import SupplierForm from '../components/SupplierForm.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatProductDisplayName } from '../utils/productHelpers.js';
import { formatMoney as money, formatRate, roundMoney } from '../utils/formatters.js';
import {
  isNonNegativeMoney,
  isPositiveMoney,
  isPositiveWholeNumber,
} from '../utils/validation.js';

const emptyItemRow = {
  product: '',
  quantity: '',
  rateMode: 'carton',
  rate: '',
  packagingSize: '',
  packetCountPerCarton: '1',
};

function computeLineTotal(item) {
  const quantity = Number(item.quantity || 0);
  const rate = Number(item.rate || 0);
  const packetCount = Number(item.packetCountPerCarton || 1);
  const packagingSize = Number(item.packagingSize || 0);

  if (quantity <= 0 || rate <= 0) {
    return 0;
  }

  if (item.rateMode === 'piece') {
    return roundMoney(rate * packagingSize * packetCount * quantity);
  }

  if (item.rateMode === 'packet') {
    return roundMoney(rate * packetCount * quantity);
  }

  return roundMoney(rate * quantity);
}

function formatLineFormula(item) {
  const quantity = Number(item.quantity || 0);
  const rate = Number(item.rate || 0);
  if (quantity <= 0 || rate <= 0) {
    return 'Enter cartons and buying rate';
  }

  if (item.rateMode === 'piece') {
    return `${quantity} ctns × ${item.packetCountPerCarton || 1} pkts × ${item.packagingSize || 'pcs'} pcs × ${formatRate(rate)}`;
  }

  if (item.rateMode === 'packet') {
    return `${quantity} ctns × ${item.packetCountPerCarton || 1} pkts × ${formatRate(rate)}`;
  }

  return `${quantity} ctns × ${formatRate(rate)}`;
}

function NewPurchase() {
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const initialSupplierId = searchParams.get('supplier') || '';
  const reorderProductIds = useMemo(
    () =>
      String(searchParams.get('reorder') || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    [searchParams]
  );
  const reorderAppliedRef = React.useRef(false);

  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [companyName, setCompanyName] = useState('FactoryLedger');
  const [supplierId, setSupplierId] = useState(initialSupplierId);
  const [supplierBillNumber, setSupplierBillNumber] = useState('');
  const [items, setItems] = useState([{ ...emptyItemRow }]);
  const [discount, setDiscount] = useState('0');
  const [tax, setTax] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [note, setNote] = useState('');
  const [touched, setTouched] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isQuickSupplierOpen, setIsQuickSupplierOpen] = useState(false);
  const [savedPurchase, setSavedPurchase] = useState(null);
  const [error, setError] = useState('');

  async function loadLookups() {
    setIsLoading(true);
    try {
      const [supplierRes, productRes] = await Promise.all([
        supplierApi.list({ status: 'active' }),
        productApi.list({ status: 'active' }),
      ]);
      setSuppliers(supplierRes.suppliers);
      setProducts(productRes.products);
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to load suppliers and products';
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadLookups();
    let active = true;
    Promise.resolve(settingsApi.get())
      .then((response) => {
        if (active && response?.settings?.companyName) {
          setCompanyName(response.settings.companyName);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (reorderAppliedRef.current || reorderProductIds.length === 0 || products.length === 0) {
      return;
    }

    const productById = new Map(products.map((product) => [product.id, product]));
    const reorderProducts = reorderProductIds.map((id) => productById.get(id)).filter(Boolean);
    if (reorderProducts.length === 0) {
      return;
    }

    reorderAppliedRef.current = true;
    let chosenSupplier = suppliers.find((supplier) => supplier.id === supplierId) || null;
    if (!chosenSupplier && suppliers.length > 0) {
      let bestMatchCount = 0;
      for (const supplier of suppliers) {
        const rateSet = new Set((supplier.buyingRates || []).map((entry) => entry.product));
        const matchCount = reorderProducts.filter((product) => rateSet.has(product.id)).length;
        if (matchCount > bestMatchCount) {
          bestMatchCount = matchCount;
          chosenSupplier = supplier;
        }
      }
      if (chosenSupplier) {
        setSupplierId(chosenSupplier.id);
      }
    }

    const rateMap = new Map(
      (chosenSupplier?.buyingRates || []).map((entry) => [entry.product, entry])
    );

    setItems(
      reorderProducts.map((product) => {
        const savedRate = rateMap.get(product.id);
        const suggestedQty = Math.max(
          1,
          Math.ceil(Number(product.lowStockThreshold || 0) - Number(product.currentStock || 0) + 1)
        );
        return {
          ...emptyItemRow,
          product: product.id,
          quantity: String(suggestedQty),
          rateMode: savedRate?.rateMode || 'carton',
          rate: savedRate?.rate != null ? String(savedRate.rate) : '',
          packagingSize: product.packagingSize || '',
          packetCountPerCarton: String(product.packetCountPerCarton || 1),
        };
      })
    );
  }, [products, reorderProductIds, supplierId, suppliers]);

  const selectedSupplier = useMemo(
    () => suppliers.find((supplier) => supplier.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const supplierRatesByProduct = useMemo(() => {
    const map = new Map();
    (selectedSupplier?.buyingRates || []).forEach((entry) => {
      if (entry.product) {
        map.set(entry.product, entry);
      }
    });
    return map;
  }, [selectedSupplier]);

  const subtotal = useMemo(
    () => roundMoney(items.reduce((sum, item) => sum + computeLineTotal(item), 0)),
    [items]
  );
  const total = useMemo(
    () => roundMoney(Math.max(0, subtotal - Number(discount || 0) + Number(tax || 0))),
    [subtotal, discount, tax]
  );
  const dueAmount = useMemo(
    () => roundMoney(Math.max(0, total - Number(paidAmount || 0))),
    [total, paidAmount]
  );

  const fieldErrors = useMemo(() => {
    const errors = {};
    if (!supplierId) {
      errors.supplier = 'Select a supplier / party';
    }

    const activeRows = items.filter((item) => item.product || item.quantity || item.rate);
    if (activeRows.length === 0) {
      errors.items = 'Add at least one product line';
    }

    const usedProducts = new Set();
    items.forEach((item, index) => {
      if (!item.product && !item.quantity && !item.rate) {
        return;
      }

      if (!item.product) {
        errors[`items.${index}.product`] = 'Select a product';
      } else if (usedProducts.has(item.product)) {
        errors[`items.${index}.product`] = 'Product added more than once';
      } else {
        usedProducts.add(item.product);
      }

      if (!isPositiveMoney(item.quantity, 2)) {
        errors[`items.${index}.quantity`] = 'Cartons must be greater than zero';
      }

      const rateDecimals = item.rateMode === 'piece' ? 4 : 2;
      if (!isPositiveMoney(item.rate, rateDecimals)) {
        errors[`items.${index}.rate`] = `Buying rate must be > 0 (max ${rateDecimals} decimals)`;
      }

      if (item.rateMode === 'piece' && !isPositiveWholeNumber(item.packagingSize)) {
        errors[`items.${index}.packagingSize`] = 'Enter pieces per packet';
      }

      if (
        (item.rateMode === 'piece' || item.rateMode === 'packet') &&
        !isPositiveWholeNumber(item.packetCountPerCarton)
      ) {
        errors[`items.${index}.packetCountPerCarton`] = 'Enter packets per carton';
      }
    });

    if (!isNonNegativeMoney(discount) || Number(discount || 0) > subtotal) {
      errors.discount = 'Discount cannot exceed subtotal';
    }

    if (!isNonNegativeMoney(tax)) {
      errors.tax = 'Tax must be non-negative';
    }

    if (!isNonNegativeMoney(paidAmount) || Number(paidAmount || 0) > total) {
      errors.paidAmount = 'Paid amount cannot exceed purchase total';
    }

    return errors;
  }, [discount, items, paidAmount, subtotal, supplierId, tax, total]);

  function handleSelectSupplier(nextSupplierId) {
    setSupplierId(nextSupplierId);
    setTouched((c) => ({ ...c, supplier: true }));
    const nextSupplier = suppliers.find((s) => s.id === nextSupplierId);
    if (!nextSupplier) {
      return;
    }

    const rateMap = new Map(
      (nextSupplier.buyingRates || []).map((entry) => [entry.product, entry])
    );

    setItems((current) =>
      current.map((item) => {
        if (!item.product || item.rate) {
          return item;
        }
        const saved = rateMap.get(item.product);
        if (!saved) {
          return item;
        }
        return {
          ...item,
          rate: String(saved.rate),
          rateMode: saved.rateMode || 'carton',
        };
      })
    );
  }

  function updateItem(index, field, value) {
    setTouched((c) => ({ ...c, [`items.${index}.${field}`]: true }));
    setError('');
    setItems((current) =>
      current.map((row, idx) => {
        if (idx !== index) {
          return row;
        }

        if (field === 'product') {
          const saved = supplierRatesByProduct.get(value);
          return {
            ...row,
            product: value,
            rate: saved ? String(saved.rate) : row.rate,
            rateMode: saved ? saved.rateMode || 'carton' : row.rateMode,
          };
        }

        return { ...row, [field]: value };
      })
    );
  }

  function resetForm() {
    setSupplierId('');
    setSupplierBillNumber('');
    setItems([{ ...emptyItemRow }]);
    setDiscount('0');
    setTax('0');
    setPaidAmount('0');
    setNote('');
    setTouched({});
    setError('');
  }

  async function handleSavePurchase(event) {
    event.preventDefault();
    const touchedAll = { supplier: true, discount: true, tax: true, paidAmount: true };
    items.forEach((_, index) => {
      touchedAll[`items.${index}.product`] = true;
      touchedAll[`items.${index}.quantity`] = true;
      touchedAll[`items.${index}.rate`] = true;
      touchedAll[`items.${index}.packagingSize`] = true;
      touchedAll[`items.${index}.packetCountPerCarton`] = true;
    });
    setTouched(touchedAll);

    const validationError = Object.values(fieldErrors)[0];
    setError(validationError || '');
    if (validationError) {
      toast.warning(validationError);
      return;
    }

    setIsSaving(true);
    try {
      const payloadItems = items
        .filter((item) => item.product && item.quantity && item.rate)
        .map((item) => ({
          product: item.product,
          quantity: Number(item.quantity),
          rate: Number(item.rate),
          rateMode: item.rateMode,
          ...(item.rateMode === 'piece' ? { packagingSize: Number(item.packagingSize) } : {}),
          ...(item.rateMode === 'piece' || item.rateMode === 'packet'
            ? { packetCountPerCarton: Number(item.packetCountPerCarton || 1) }
            : {}),
        }));

      const response = await purchaseApi.create({
        supplier: supplierId,
        supplierBillNumber: supplierBillNumber.trim(),
        items: payloadItems,
        discount: Number(discount || 0),
        tax: Number(tax || 0),
        paidAmount: Number(paidAmount || 0),
        note: note.trim(),
      });

      setSavedPurchase(response.purchase);
      toast.success(`Purchase ${response.purchase.purchaseNumber} saved and stock updated.`);
      setItems([{ ...emptyItemRow }]);
      setSupplierBillNumber('');
      setDiscount('0');
      setTax('0');
      setPaidAmount('0');
      setNote('');
      setTouched({});
      await loadLookups();
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to save purchase';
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
          <span>Purchases / Stock In</span>
          <h1>New Purchase</h1>
        </div>
        <button
          className="secondary-button btn-with-icon"
          type="button"
          onClick={() => setIsQuickSupplierOpen(true)}
        >
          <Truck size={16} aria-hidden="true" />
          Add supplier
        </button>
      </header>

      {isLoading ? (
        <p className="empty-copy">Loading suppliers and products...</p>
      ) : (
        <div className="billing-layout">
          <form
            className={`workspace-panel customer-form billing-form${savedPurchase ? ' print-hidden' : ''}`}
            onSubmit={handleSavePurchase}
          >
            <div className="bill-customer-panel field-wide">
              <label>
                Supplier / Party
                <div className="selector-with-action">
                  <select
                    required
                    value={supplierId}
                    onChange={(event) => handleSelectSupplier(event.target.value)}
                    {...fieldProps(touchedError(fieldErrors, touched, 'supplier'), 'purchase-supplier-error')}
                  >
                    <option value="">Select supplier</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name} {supplier.currentDue > 0 ? `(Due: ${money(supplier.currentDue)})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    className="action-icon-btn secondary-button"
                    type="button"
                    onClick={() => setIsQuickSupplierOpen(true)}
                    aria-label="Quick add supplier"
                    title="Add supplier"
                  >
                    <Truck size={16} aria-hidden="true" />
                  </button>
                </div>
                <FieldError id="purchase-supplier-error" message={touchedError(fieldErrors, touched, 'supplier')} />
              </label>

              <label>
                Party Bill / Invoice No. (Optional)
                <input
                  maxLength="60"
                  placeholder="Supplier invoice number"
                  value={supplierBillNumber}
                  onChange={(event) => setSupplierBillNumber(event.target.value)}
                />
              </label>

              <div className="bill-customer-facts field-wide">
                <div>
                  <span>Payable due</span>
                  <strong className={selectedSupplier?.currentDue > 0 ? 'amount-due' : ''}>
                    {money(selectedSupplier?.currentDue || 0)}
                  </strong>
                </div>
                <div>
                  <span>Saved buying rates</span>
                  <strong>{selectedSupplier?.buyingRates?.length || 0}</strong>
                </div>
              </div>
            </div>

            <div className="table-header-row field-wide">
              <div>
                <h2>Purchased stock items</h2>
                <p className="table-subtext">Entering stock here automatically increases inventory and supplier due.</p>
              </div>
              <button
                className="secondary-button btn-with-icon"
                type="button"
                onClick={() => setItems((c) => [...c, { ...emptyItemRow }])}
              >
                <Plus size={15} aria-hidden="true" />
                Add item
              </button>
            </div>

            <div className="purchase-items-stack field-wide">
              {items.map((item, index) => {
                const lineTotal = computeLineTotal(item);
                return (
                  <div className="purchase-line-card" key={`purchase-line-${index}`}>
                    <div className="form-row-3">
                      <label>
                        Product
                        <select
                          required
                          value={item.product}
                          onChange={(event) => updateItem(index, 'product', event.target.value)}
                          {...fieldProps(
                            touchedError(fieldErrors, touched, `items.${index}.product`),
                            `purchase-item-product-error-${index}`
                          )}
                        >
                          <option value="">Select product</option>
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {formatProductDisplayName(product)} ({product.currentStock} ctns)
                            </option>
                          ))}
                        </select>
                        <FieldError
                          id={`purchase-item-product-error-${index}`}
                          message={touchedError(fieldErrors, touched, `items.${index}.product`)}
                        />
                      </label>

                      <label>
                        Cartons
                        <input
                          required
                          min="0.01"
                          step="0.01"
                          type="number"
                          placeholder="Cartons bought"
                          value={item.quantity}
                          onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                          {...fieldProps(
                            touchedError(fieldErrors, touched, `items.${index}.quantity`),
                            `purchase-item-qty-error-${index}`
                          )}
                        />
                        <FieldError
                          id={`purchase-item-qty-error-${index}`}
                          message={touchedError(fieldErrors, touched, `items.${index}.quantity`)}
                        />
                      </label>

                      <label>
                        Rate Unit
                        <select
                          value={item.rateMode}
                          onChange={(event) => updateItem(index, 'rateMode', event.target.value)}
                        >
                          <option value="carton">Per Carton</option>
                          <option value="packet">Per Packet</option>
                          <option value="piece">Per Piece</option>
                        </select>
                      </label>
                    </div>

                    <div className="purchase-rate-row">
                      <label>
                        Buying Rate ({item.rateMode})
                        <input
                          required
                          min={item.rateMode === 'piece' ? '0.0001' : '0.01'}
                          step={item.rateMode === 'piece' ? '0.0001' : '0.01'}
                          type="number"
                          placeholder="Buying rate"
                          value={item.rate}
                          onChange={(event) => updateItem(index, 'rate', event.target.value)}
                          {...fieldProps(
                            touchedError(fieldErrors, touched, `items.${index}.rate`),
                            `purchase-item-rate-error-${index}`
                          )}
                        />
                        <FieldError
                          id={`purchase-item-rate-error-${index}`}
                          message={touchedError(fieldErrors, touched, `items.${index}.rate`)}
                        />
                      </label>

                      {item.rateMode === 'piece' ? (
                        <label>
                          Pieces / Packet
                          <input
                            required
                            min="1"
                            step="1"
                            type="number"
                            placeholder="e.g. 250"
                            value={item.packagingSize}
                            onChange={(event) => updateItem(index, 'packagingSize', event.target.value)}
                            {...fieldProps(
                              touchedError(fieldErrors, touched, `items.${index}.packagingSize`),
                              `purchase-item-pcs-error-${index}`
                            )}
                          />
                          <FieldError
                            id={`purchase-item-pcs-error-${index}`}
                            message={touchedError(fieldErrors, touched, `items.${index}.packagingSize`)}
                          />
                        </label>
                      ) : null}

                      {item.rateMode === 'piece' || item.rateMode === 'packet' ? (
                        <label>
                          Packets / Carton
                          <input
                            required
                            min="1"
                            step="1"
                            type="number"
                            value={item.packetCountPerCarton}
                            onChange={(event) => updateItem(index, 'packetCountPerCarton', event.target.value)}
                            {...fieldProps(
                              touchedError(fieldErrors, touched, `items.${index}.packetCountPerCarton`),
                              `purchase-item-pkts-error-${index}`
                            )}
                          />
                          <FieldError
                            id={`purchase-item-pkts-error-${index}`}
                            message={touchedError(fieldErrors, touched, `items.${index}.packetCountPerCarton`)}
                          />
                        </label>
                      ) : null}
                    </div>

                    <div className="purchase-line-footer">
                      <span className="table-subtext">{formatLineFormula(item)}</span>
                      <div className="purchase-line-footer-right">
                        <div>
                          <span>Line total</span>
                          <strong>{money(lineTotal)}</strong>
                        </div>
                        {items.length > 1 ? (
                          <button
                            className="action-icon-btn danger-button"
                            type="button"
                            onClick={() => setItems((c) => c.filter((_, idx) => idx !== index))}
                            aria-label="Remove item"
                            title="Remove item"
                          >
                            <Trash2 size={15} aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="form-row-3">
              <label>
                Discount
                <input
                  min="0"
                  step="0.01"
                  type="number"
                  value={discount}
                  onChange={(event) => setDiscount(event.target.value)}
                  {...fieldProps(touchedError(fieldErrors, touched, 'discount'), 'purchase-discount-error')}
                />
                <FieldError id="purchase-discount-error" message={touchedError(fieldErrors, touched, 'discount')} />
              </label>

              <label>
                Tax / Freight
                <input
                  min="0"
                  step="0.01"
                  type="number"
                  value={tax}
                  onChange={(event) => setTax(event.target.value)}
                  {...fieldProps(touchedError(fieldErrors, touched, 'tax'), 'purchase-tax-error')}
                />
                <FieldError id="purchase-tax-error" message={touchedError(fieldErrors, touched, 'tax')} />
              </label>

              <label>
                Paid Now
                <div className="inline-input-action">
                  <input
                    min="0"
                    step="0.01"
                    type="number"
                    value={paidAmount}
                    onChange={(event) => setPaidAmount(event.target.value)}
                    {...fieldProps(touchedError(fieldErrors, touched, 'paidAmount'), 'purchase-paid-error')}
                  />
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => setPaidAmount(String(total))}
                  >
                    Full
                  </button>
                </div>
                <FieldError id="purchase-paid-error" message={touchedError(fieldErrors, touched, 'paidAmount')} />
              </label>
            </div>

            <label className="field-wide">
              Note (Optional)
              <textarea
                maxLength="500"
                rows="2"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Transport details, batch, or remarks"
              />
            </label>

            <div className="bill-summary-bar field-wide">
              <div>
                <span>Subtotal</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <div>
                <span>Total</span>
                <strong>{money(total)}</strong>
              </div>
              <div>
                <span>Balance due</span>
                <strong className={dueAmount > 0 ? 'amount-due' : ''}>{money(dueAmount)}</strong>
              </div>
            </div>

            {error ? <p className="form-error field-wide">{error}</p> : null}

            <div className="form-actions field-wide">
              <button
                className="secondary-button btn-with-icon"
                type="button"
                onClick={() => {
                  resetForm();
                  toast.info('Purchase form cleared.');
                }}
              >
                <RotateCcw size={15} aria-hidden="true" />
                Clear
              </button>
              <button className="btn-with-icon" disabled={isSaving} type="submit">
                <Save size={16} aria-hidden="true" />
                {isSaving ? 'Saving purchase...' : 'Save purchase & add stock'}
              </button>
            </div>
          </form>

          {savedPurchase ? (
            <section className="workspace-panel">
              <div className="table-header-row">
                <h2>Saved purchase slip</h2>
                <div className="row-actions payment-receipt-actions">
                  <button className="btn-with-icon" type="button" onClick={() => window.print()}>
                    <Printer size={15} aria-hidden="true" />
                    Print / Save PDF
                  </button>
                  <button
                    className="action-icon-btn secondary-button"
                    type="button"
                    onClick={() => setSavedPurchase(null)}
                    aria-label="Close slip"
                    title="Close slip"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
              <PurchaseSlip
                purchase={savedPurchase}
                companyName={companyName}
                paidLabel="Paid now"
                dueLabel="Balance due"
              />
            </section>
          ) : null}
        </div>
      )}

      {isQuickSupplierOpen ? (
        <SupplierForm
          quick
          onCancel={() => setIsQuickSupplierOpen(false)}
          onSaved={async (supplier) => {
            setIsQuickSupplierOpen(false);
            await loadLookups();
            setSupplierId(supplier.id);
          }}
        />
      ) : null}
    </section>
  );
}

export default NewPurchase;
