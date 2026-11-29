import { useState, useEffect } from 'react';
import { billApi } from '../services/api';

// Duplicate of the emptyBillLineDraft definition from NewBill.jsx to avoid circular imports
const emptyBillLineDraft = {
  product: '',
  quantity: '',
  packagingSize: '',
  packetCountPerCarton: '1',
  rate: '',
  rateMode: 'piece',
};

/**
 * Custom hook to manage the state and actions for creating a new bill.
 * It abstracts all form state, validation and submit handling.
 */
export default function useBillForm({ defaultAmounts }) {
  const [customerId, setCustomerId] = useState('');
  const [lineDraft, setLineDraft] = useState(emptyBillLineDraft);
  const [items, setItems] = useState([]);
  const [discount, setDiscount] = useState('0');
  const [tax, setTax] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [note, setNote] = useState('');
  const [savedBill, setSavedBill] = useState(null);
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [isCustomerFormOpen, setIsCustomerFormOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  // Sync defaults when they become available
  useEffect(() => {
    if (defaultAmounts) {
      setDiscount(defaultAmounts.discount);
      setTax(defaultAmounts.tax);
    }
  }, [defaultAmounts]);

  // Handlers
  function updateLineDraft(field, value) {
    setLineDraft((current) => {
      if (field !== 'product') {
        return { ...current, [field]: value };
      }
      // When product changes, we can clear rate fields if needed
      return { ...current, product: value };
    });
  }

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  }

  function addDraftToBill() {
    setItems((current) => [...current, { ...lineDraft }]);
    setLineDraft(emptyBillLineDraft);
    setError('');
  }

  function removeItem(index) {
    setItems((current) => current.filter((_, i) => i !== index));
  }

  async function handleSubmit(event) {
    // Caller should prevent default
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
        discount: Number(discount || 0),
        tax: Number(tax || 0),
        paidAmount: Number(paidAmount || 0),
        note,
      });
      setSavedBill(response.bill);
      // Reset form to defaults
      setCustomerId('');
      setLineDraft(emptyBillLineDraft);
      setItems([]);
      setDiscount(defaultAmounts?.discount || '0');
      setTax(defaultAmounts?.tax || '0');
      setPaidAmount('0');
      setNote('');
      setSuccessMessage('Bill saved successfully!');
    } catch (apiError) {
      setError(apiError.response?.data?.message || 'Unable to save bill');
    } finally {
      setIsSaving(false);
    }
  }

  return {
    customerId,
    setCustomerId,
    lineDraft,
    setLineDraft,
    updateLineDraft,
    items,
    setItems,
    updateItem,
    removeItem,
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
    successMessage,
    setSuccessMessage,
    addDraftToBill,
    removeItem,
    handleSubmit,
  };
}
