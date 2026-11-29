import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ToastProvider from '../components/ToastProvider.jsx';
import BillHistory from '../pages/BillHistory.jsx';
import Customers from '../pages/Customers.jsx';
import Payments from '../pages/Payments.jsx';
import Reports from '../pages/Reports.jsx';
import Settings from '../pages/Settings.jsx';

const mockSettingsGet = vi.fn();
const mockSettingsUpdate = vi.fn();
const mockCustomersList = vi.fn();
const mockCustomersDeactivate = vi.fn();
const mockProductsList = vi.fn();
const mockBillsList = vi.fn();
const mockBillGet = vi.fn();
const mockBillCancel = vi.fn();
const mockPaymentsList = vi.fn();
const mockPaymentsCreate = vi.fn();
const mockReportSales = vi.fn();

vi.mock('../services/api', () => ({
  settingsApi: {
    get: (...args) => mockSettingsGet(...args),
    update: (...args) => mockSettingsUpdate(...args),
  },
  customerApi: {
    list: (...args) => mockCustomersList(...args),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: (...args) => mockCustomersDeactivate(...args),
  },
  productApi: {
    list: (...args) => mockProductsList(...args),
  },
  billApi: {
    list: (...args) => mockBillsList(...args),
    get: (...args) => mockBillGet(...args),
    create: vi.fn(),
    cancel: (...args) => mockBillCancel(...args),
  },
  paymentApi: {
    list: (...args) => mockPaymentsList(...args),
    create: (...args) => mockPaymentsCreate(...args),
    dues: vi.fn(),
  },
  reportApi: {
    sales: (...args) => mockReportSales(...args),
    customerDues: vi.fn(),
    stockMovements: vi.fn(),
    lowStock: vi.fn(),
    productSales: vi.fn(),
  },
}));

function renderWithProviders(ui) {
  return render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>
  );
}

describe('Core pages behavior and GST removal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Settings page has no GST input or GST preview and saves company details', async () => {
    const user = userEvent.setup();
    mockSettingsGet.mockResolvedValue({
      settings: {
        companyName: 'CupWorks',
        phone: '9876543210',
        address: 'Plot 5',
        logoUrl: '',
        footerNote: 'Thank you.',
        billTitle: 'Paper Tea Cup Bill',
        defaultTax: 0,
        defaultDiscount: 0,
      },
    });
    mockSettingsUpdate.mockResolvedValue({
      settings: {
        companyName: 'CupWorks Updated',
        phone: '9876543210',
        address: 'Plot 5',
        logoUrl: '',
        footerNote: 'Thank you.',
        billTitle: 'Paper Tea Cup Bill',
        defaultTax: 0,
        defaultDiscount: 0,
      },
    });

    renderWithProviders(<Settings />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('CupWorks')).toBeInTheDocument();
    });

    expect(screen.queryByLabelText(/GST/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/GST:/i)).not.toBeInTheDocument();

    const companyInput = screen.getByLabelText(/Company Name/i);
    await user.clear(companyInput);
    await user.type(companyInput, 'CupWorks Updated');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() => {
      expect(mockSettingsUpdate).toHaveBeenCalledTimes(1);
    });
    expect(mockSettingsUpdate.mock.calls[0][0]).not.toHaveProperty('gstNumber');
  });

  it('BillHistory renders bill slip without GST and cancels unpaid bills with a reason', async () => {
    const user = userEvent.setup();
    const sampleBill = {
      id: 'b1',
      billNumber: 'FL-00001',
      customerNameSnapshot: 'Sharma Traders',
      customerPhoneSnapshot: '9876543210',
      companySnapshot: {
        companyName: 'CupWorks',
        billTitle: 'Paper Tea Cup Bill',
        phone: '9876543210',
        address: 'Plot 5',
      },
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Tea Cup Spectra 55ml',
          unitSnapshot: '24 cups',
          quantity: 2,
          rateSnapshot: 50,
          rateModeSnapshot: 'packet',
          packetCountPerCartonSnapshot: 1,
          effectivePacketRateSnapshot: 50,
          lineTotal: 100,
        },
      ],
      subtotal: 100,
      discount: 0,
      tax: 0,
      total: 100,
      paidAmount: 0,
      dueAmount: 100,
      status: 'unpaid',
      createdAt: '2026-07-01T10:00:00.000Z',
    };

    mockBillsList.mockResolvedValue({ bills: [sampleBill] });
    mockBillGet.mockResolvedValue({ bill: sampleBill });
    mockBillCancel.mockResolvedValue({
      bill: {
        ...sampleBill,
        items: [],
        status: 'cancelled',
        cancelReason: 'Duplicate bill',
      },
    });

    renderWithProviders(<BillHistory />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'View' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Printable bill slip')).toBeInTheDocument();
    });
    expect(screen.queryByText(/GST:/i)).not.toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Required before cancelling this bill'), 'Duplicate bill');
    await user.click(screen.getByRole('button', { name: 'Cancel bill' }));

    await waitFor(() => {
      expect(mockBillCancel).toHaveBeenCalledWith('b1', { reason: 'Duplicate bill' });
    });
  });

  it('Customers page shows empty state when no customers exist', async () => {
    mockCustomersList.mockResolvedValue({ customers: [] });
    mockProductsList.mockResolvedValue({ products: [] });

    renderWithProviders(<Customers />);

    await waitFor(() => {
      expect(screen.getByText('No customers yet')).toBeInTheDocument();
    });
  });

  it('Payments page blocks amount greater than customer due', async () => {
    const user = userEvent.setup();
    mockCustomersList.mockResolvedValue({
      customers: [{ id: 'c1', name: 'Sharma Traders', phone: '9876543210', currentDue: 200 }],
    });
    mockPaymentsList.mockResolvedValue({ payments: [] });
    mockBillsList.mockResolvedValue({ bills: [] });

    renderWithProviders(<Payments />);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Sharma Traders' })).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/^Customer$/i), 'c1');
    await user.type(screen.getByLabelText(/^Amount$/i), '500');
    await user.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(mockPaymentsCreate).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Amount must be between 1 and 200\.00/i).length).toBeGreaterThan(0);
  });

  it('Reports page validates invalid date range before querying API', async () => {
    const user = userEvent.setup();
    mockReportSales.mockResolvedValue({ rows: [], totals: { bills: 0, total: 0, paid: 0, due: 0 } });

    renderWithProviders(<Reports />);

    await waitFor(() => {
      expect(mockReportSales).toHaveBeenCalledTimes(1);
    });

    mockReportSales.mockClear();

    const fromInput = screen.getByLabelText(/^From$/i);
    const toInput = screen.getByLabelText(/^To$/i);
    await user.clear(fromInput);
    await user.type(fromInput, '2027-12-10');
    await user.click(toInput);
    await user.tab();

    expect(screen.getAllByText('Date range must be valid and no longer than 366 days').length).toBeGreaterThan(0);
    expect(screen.getByText('To date must be after from date')).toBeInTheDocument();
    expect(mockReportSales).not.toHaveBeenCalled();
  });
});
