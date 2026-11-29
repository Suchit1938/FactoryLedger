import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import useBillForm from '../hooks/useBillForm.js';
import useLookups from '../hooks/useLookups.js';

const mockCustomerList = vi.fn();
const mockProductList = vi.fn();
const mockSettingsGet = vi.fn();
const mockBillCreate = vi.fn();

vi.mock('../services/api', () => ({
  customerApi: {
    list: (...args) => mockCustomerList(...args),
  },
  productApi: {
    list: (...args) => mockProductList(...args),
  },
  settingsApi: {
    get: (...args) => mockSettingsGet(...args),
  },
  billApi: {
    create: (...args) => mockBillCreate(...args),
  },
}));

describe('useLookups', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads active customers, active products, and default amounts', async () => {
    mockCustomerList.mockResolvedValue({ customers: [{ id: 'c1', name: 'Buyer 1' }] });
    mockProductList.mockResolvedValue({ products: [{ id: 'p1', displayName: 'Cup 55ml' }] });
    mockSettingsGet.mockResolvedValue({ settings: { defaultDiscount: 15, defaultTax: 5 } });

    const { result } = renderHook(() => useLookups());

    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockCustomerList).toHaveBeenCalledWith({ status: 'active' });
    expect(mockProductList).toHaveBeenCalledWith({ status: 'active' });
    expect(result.current.customers).toHaveLength(1);
    expect(result.current.products).toHaveLength(1);
    expect(result.current.defaultAmounts).toEqual({ discount: '15', tax: '5' });
    expect(result.current.error).toBe('');
  });

  it('surfaces API error when lookups fail', async () => {
    mockCustomerList.mockRejectedValue({ response: { data: { message: 'Network down' } } });
    mockProductList.mockResolvedValue({ products: [] });
    mockSettingsGet.mockResolvedValue({ settings: {} });

    const { result } = renderHook(() => useLookups());

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe('Network down');
  });
});

describe('useBillForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds items, submits bill, and resets form on success', async () => {
    const savedBill = { id: 'b1', billNumber: 'FL-00001' };
    mockBillCreate.mockResolvedValue({ bill: savedBill });

    const { result } = renderHook(() =>
      useBillForm({ defaultAmounts: { discount: '10', tax: '0' } })
    );

    act(() => {
      result.current.setCustomerId('c1');
      result.current.updateLineDraft('product', 'p1');
      result.current.updateLineDraft('quantity', '2');
      result.current.updateLineDraft('packagingSize', '24');
      result.current.updateLineDraft('packetCountPerCarton', '10');
      result.current.updateLineDraft('rate', '25');
    });

    act(() => {
      result.current.addDraftToBill();
    });

    expect(result.current.items).toHaveLength(1);

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(mockBillCreate).toHaveBeenCalledWith({
      customer: 'c1',
      items: [{ product: 'p1', quantity: 2, packagingSize: 24, packetCountPerCarton: 10, rate: 25, rateMode: 'piece' }],
      discount: 10,
      tax: 0,
      paidAmount: 0,
      note: '',
    });
    expect(result.current.savedBill).toEqual(savedBill);
    expect(result.current.items).toHaveLength(0);
    expect(result.current.customerId).toBe('');
    expect(result.current.successMessage).toBe('Bill saved successfully!');
  });

  it('preserves form state and sets error when bill creation fails', async () => {
    mockBillCreate.mockRejectedValue({ response: { data: { message: 'Insufficient stock' } } });

    const { result } = renderHook(() =>
      useBillForm({ defaultAmounts: { discount: '0', tax: '0' } })
    );

    act(() => {
      result.current.setCustomerId('c1');
      result.current.setItems([{ product: 'p1', quantity: '99', rate: '25', rateMode: 'packet' }]);
    });

    await act(async () => {
      await result.current.handleSubmit();
    });

    expect(result.current.error).toBe('Insufficient stock');
    expect(result.current.items).toHaveLength(1);
    expect(result.current.isSaving).toBe(false);
  });
});
