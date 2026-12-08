import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext.jsx';
import AppLayout from '../components/AppLayout.jsx';
import ToastProvider from '../components/ToastProvider.jsx';
import BillHistory from '../pages/BillHistory.jsx';
import Customers from '../pages/Customers.jsx';
import NewBill from '../pages/NewBill.jsx';
import NewPurchase from '../pages/NewPurchase.jsx';
import Payments from '../pages/Payments.jsx';
import Reports from '../pages/Reports.jsx';
import Settings from '../pages/Settings.jsx';
import SupplierPayments from '../pages/SupplierPayments.jsx';

const mockSettingsGet = vi.fn();
const mockSettingsUpdate = vi.fn();
const mockCustomersList = vi.fn();
const mockCustomersCreate = vi.fn();
const mockCustomersUpdate = vi.fn();
const mockCustomersDeactivate = vi.fn();
const mockProductsList = vi.fn();
const mockBillsList = vi.fn();
const mockBillGet = vi.fn();
const mockBillCustomerLastRates = vi.fn();
const mockBillCancel = vi.fn();
const mockPaymentsList = vi.fn();
const mockPaymentsCreate = vi.fn();
const mockPaymentsReverse = vi.fn();
const mockReportSales = vi.fn();
const mockSuppliersList = vi.fn();
const mockPurchasesList = vi.fn();
const mockPurchasesCreate = vi.fn();
const mockSupplierPaymentsList = vi.fn();
const mockSupplierPaymentsCreate = vi.fn();
const mockSupplierPaymentsReverse = vi.fn();

vi.mock('../services/api', () => ({
  settingsApi: {
    get: (...args) => mockSettingsGet(...args),
    update: (...args) => mockSettingsUpdate(...args),
  },
  customerApi: {
    list: (...args) => mockCustomersList(...args),
    create: (...args) => mockCustomersCreate(...args),
    update: (...args) => mockCustomersUpdate(...args),
    deactivate: (...args) => mockCustomersDeactivate(...args),
  },
  productApi: {
    list: (...args) => mockProductsList(...args),
  },
  billApi: {
    list: (...args) => mockBillsList(...args),
    customerLastRates: (...args) => mockBillCustomerLastRates(...args),
    get: (...args) => mockBillGet(...args),
    create: vi.fn(),
    cancel: (...args) => mockBillCancel(...args),
  },
  paymentApi: {
    list: (...args) => mockPaymentsList(...args),
    create: (...args) => mockPaymentsCreate(...args),
    reverse: (...args) => mockPaymentsReverse(...args),
    dues: vi.fn(),
  },
  reportApi: {
    sales: (...args) => mockReportSales(...args),
    customerDues: vi.fn(),
    stockMovements: vi.fn(),
    lowStock: vi.fn(),
    productSales: vi.fn(),
  },
  supplierApi: {
    list: (...args) => mockSuppliersList(...args),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
  },
  purchaseApi: {
    list: (...args) => mockPurchasesList(...args),
    get: vi.fn(),
    create: (...args) => mockPurchasesCreate(...args),
    cancel: vi.fn(),
  },
  supplierPaymentApi: {
    list: (...args) => mockSupplierPaymentsList(...args),
    create: (...args) => mockSupplierPaymentsCreate(...args),
    reverse: (...args) => mockSupplierPaymentsReverse(...args),
    dues: vi.fn(),
  },
  setAuthToken: vi.fn(),
  authApi: {
    login: vi.fn(),
    me: vi.fn().mockResolvedValue({ user: { id: 'u1', name: 'Owner' } }),
  },
}));

function renderWithProviders(ui, initialEntries) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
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

  it('Customers Add Customer form supports 4-decimal piece rates, base rate hints, optional toggle, and locks opening due on edit', async () => {
    const user = userEvent.setup();
    const existingCustomer = {
      id: 'c1',
      name: 'Sharma Traders',
      phone: '9876543210',
      address: '',
      openingDue: 250,
      currentDue: 250,
      notes: '',
      rateOverrides: [],
      isActive: true,
      totalBills: 0,
    };

    mockCustomersList.mockResolvedValue({ customers: [existingCustomer] });
    mockProductsList.mockResolvedValue({
      products: [
        {
          id: 'p1',
          name: 'Paper Cup',
          category: 'spectra',
          variety: '55',
          rate: 0.45,
          rateMode: 'piece',
          isActive: true,
        },
      ],
    });
    mockCustomersCreate.mockResolvedValue({ customer: existingCustomer });

    renderWithProviders(<Customers />);

    await waitFor(() => {
      expect(screen.getByText('Sharma Traders')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Add customer/i }));

    expect(
      screen.getByText(/custom per-piece rates for paper cup categories\/sizes or plastic products/i)
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Address \/ Delivery Area/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add Rate' }));
    expect(screen.queryByLabelText(/Rate Unit/i)).not.toBeInTheDocument();
    expect(screen.getByText('Base: 0.45 / piece')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Customer Name/i), 'New Buyer');
    await user.type(screen.getByLabelText(/Phone Number/i), '9876543211');
    await user.type(screen.getByLabelText(/Customer Rate \(per piece\)/i), '0.4255');
    await user.click(screen.getByRole('button', { name: 'Save customer' }));

    await waitFor(() => {
      expect(mockCustomersCreate).toHaveBeenCalledTimes(1);
    });
    expect(mockCustomersCreate.mock.calls[0][0].rateOverrides[0]).toMatchObject({
      category: 'spectra',
      variety: '55',
      rate: 0.4255,
      rateMode: 'piece',
    });

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText(/Opening Due Balance/i)).toBeDisabled();
    expect(screen.queryByLabelText(/Rate Unit/i)).not.toBeInTheDocument();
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

  it('Sidebar switcher toggles between Sales and Purchases navigation items', async () => {
    const user = userEvent.setup();
    localStorage.clear();
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthProvider>
          <ToastProvider>
            <AppLayout />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: 'Customers' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Suppliers' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Purchases' }));

    expect(screen.getByRole('link', { name: 'Suppliers' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New Purchase' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Customers' })).not.toBeInTheDocument();
  });

  it('NewPurchase prefills saved buying rate and submits purchase with supplier due', async () => {
    const user = userEvent.setup();
    mockSuppliersList.mockResolvedValue({
      suppliers: [
        {
          id: 's1',
          name: 'Kaveri Paper Mills',
          currentDue: 100,
          buyingRates: [{ product: 'p1', rate: 500, rateMode: 'carton' }],
        },
      ],
    });
    mockProductsList.mockResolvedValue({
      products: [{ id: 'p1', name: 'Paper Tea Cup', category: 'spectra', variety: '85', currentStock: 5 }],
    });
    mockPurchasesCreate.mockResolvedValue({
      purchase: {
        id: 'pur1',
        purchaseNumber: 'PUR-00001',
        supplierNameSnapshot: 'Kaveri Paper Mills',
        items: [{ product: 'p1', productNameSnapshot: 'Paper Tea Cup Spectra 85ml', quantity: 3, rateSnapshot: 500, rateModeSnapshot: 'carton', lineTotal: 1500 }],
        subtotal: 1500,
        discount: 0,
        tax: 0,
        total: 1500,
        paidAmount: 500,
        dueAmount: 1000,
        createdAt: '2026-11-30T10:00:00.000Z',
      },
    });

    renderWithProviders(<NewPurchase />);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /Kaveri Paper Mills/i })).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/Supplier \/ Party/i), 's1');
    await user.selectOptions(screen.getByLabelText(/^Product$/i), 'p1');

    expect(screen.getByLabelText(/Buying Rate/i)).toHaveValue(500);

    await user.type(screen.getByLabelText(/^Cartons$/i), '3');
    const paidInput = screen.getByLabelText(/Paid Now/i);
    await user.clear(paidInput);
    await user.type(paidInput, '500');

    await user.click(screen.getByRole('button', { name: /Save purchase & add stock/i }));

    await waitFor(() => {
      expect(mockPurchasesCreate).toHaveBeenCalledTimes(1);
    });
    expect(mockPurchasesCreate.mock.calls[0][0]).toMatchObject({
      supplier: 's1',
      paidAmount: 500,
      items: [{ product: 'p1', quantity: 3, rate: 500, rateMode: 'carton' }],
    });
  });

  it('SupplierPayments blocks amount greater than supplier payable due', async () => {
    const user = userEvent.setup();
    mockSuppliersList.mockResolvedValue({
      suppliers: [{ id: 's1', name: 'Kaveri Paper Mills', phone: '9876501234', currentDue: 400 }],
    });
    mockSupplierPaymentsList.mockResolvedValue({ payments: [] });
    mockPurchasesList.mockResolvedValue({ purchases: [] });

    renderWithProviders(<SupplierPayments />);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: /Kaveri Paper Mills/i })).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText(/Supplier \/ Party/i), 's1');
    await user.type(screen.getByLabelText(/^Amount$/i), '600');
    await user.click(screen.getByRole('button', { name: 'Save payment' }));

    expect(mockSupplierPaymentsCreate).not.toHaveBeenCalled();
    expect(screen.getAllByText(/Amount must be between 1 and 400\.00/i).length).toBeGreaterThan(0);
  });

  it('BillHistory Customer Slip shows श्री in Hindi, company name, grouped products, spec lines, and hides Paid/Due unless toggled to Detailed Slip', async () => {
    const user = userEvent.setup();
    const customBill = {
      id: 'b-custom',
      billNumber: 'FL-00099',
      customerNameSnapshot: 'Mahadev Traders',
      customerPhoneSnapshot: '9876543210',
      companySnapshot: {
        companyName: 'Shreeji Paper Cups',
        billTitle: 'Paper Tea Cup Bill',
      },
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Cup (Non Spectra / 55ml)',
          categorySnapshot: 'non-spectra',
          varietySnapshot: '55',
          unitSnapshot: '280 pcs',
          quantity: 5,
          rateSnapshot: 0.19,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 30,
          lineTotal: 7980,
        },
        {
          product: 'p1',
          productNameSnapshot: 'Paper Cup (Non Spectra / 55ml)',
          categorySnapshot: 'non-spectra',
          varietySnapshot: '55',
          unitSnapshot: '250 pcs',
          quantity: 2,
          rateSnapshot: 0.2,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 25,
          lineTotal: 2500,
        },
        {
          product: 'p2',
          productNameSnapshot: 'Paper Cup (Spectra / 55ml)',
          categorySnapshot: 'spectra',
          varietySnapshot: '55',
          unitSnapshot: '200 pcs',
          quantity: 1,
          rateSnapshot: 0.25,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 20,
          lineTotal: 1000,
        },
        {
          product: 'p3',
          productNameSnapshot: 'Flora (Plastics)',
          categorySnapshot: 'plastics',
          varietySnapshot: '',
          unitSnapshot: 'packet',
          quantity: 3,
          rateSnapshot: 40,
          rateModeSnapshot: 'packet',
          packetCountPerCartonSnapshot: 10,
          lineTotal: 1200,
        },
      ],
      subtotal: 12680,
      discount: 0,
      tax: 0,
      total: 12680,
      paidAmount: 2680,
      dueAmount: 10000,
      status: 'partial',
      createdAt: '2026-11-30T10:00:00.000Z',
    };

    mockBillsList.mockResolvedValue({ bills: [customBill] });
    mockBillGet.mockResolvedValue({ bill: customBill });

    renderWithProviders(<BillHistory />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'View' }));

    await waitFor(() => {
      expect(screen.getByText('श्री')).toBeInTheDocument();
    });

    const slip = screen.getByLabelText('Printable bill slip');
    expect(slip).toHaveTextContent('श्री');
    expect(slip).toHaveTextContent('Shreeji Paper Cups');
    expect(slip).toHaveTextContent('Mahadev Traders');
    expect(slip).toHaveTextContent('55ml');
    expect(slip).toHaveTextContent('5 X 30 X 280 X 0.19');
    expect(slip).toHaveTextContent('2 X 25 X 250 X 0.2');
    expect(slip).toHaveTextContent('55ml Spectra');
    expect(slip).toHaveTextContent('Flora');
    expect(slip).not.toHaveTextContent(/Non Spectra/i);
    expect(slip).not.toHaveTextContent(/Plastics/i);
    expect(slip).not.toHaveTextContent(/Paid/i);
    expect(slip).not.toHaveTextContent(/Due/i);
    expect(slip).toHaveTextContent('12,680.00');

    expect(screen.getByRole('button', { name: /Download PDF/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download Image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy Image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /WhatsApp/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Detailed Slip' }));
    const detailedSlip = screen.getByLabelText('Printable bill slip');
    expect(detailedSlip).toHaveTextContent('Paid');
    expect(detailedSlip).toHaveTextContent('Due');
  });

  it('NewBill hides Rate Unit dropdown, auto-fills customer previous billed rate, and validates against base rate', async () => {
    const user = userEvent.setup();
    mockCustomersList.mockResolvedValue({
      customers: [{ id: 'c1', name: 'Mahadev Traders', phone: '9876543210', currentDue: 0, rateOverrides: [] }],
    });
    mockProductsList.mockResolvedValue({
      products: [
        {
          id: 'p1',
          name: 'Paper Cup',
          category: 'non-spectra',
          variety: '110',
          displayName: 'Paper Cup (Non Spectra / 110ml)',
          rate: 0.19,
          rateMode: 'piece',
          currentStock: 20,
        },
      ],
    });
    mockSettingsGet.mockResolvedValue({ settings: { defaultDiscount: 0, defaultTax: 0 } });
    mockBillCustomerLastRates.mockResolvedValue({
      lastRates: {
        p1: { product: 'p1', rate: 0.23, rateMode: 'piece', billNumber: 'FL-00012' },
      },
    });

    renderWithProviders(<NewBill />);

    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Mahadev Traders' })).toBeInTheDocument();
    });

    expect(screen.queryByLabelText(/Rate Unit/i)).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/^Customer$/i), 'c1');
    await waitFor(() => {
      expect(mockBillCustomerLastRates).toHaveBeenCalledWith('c1');
    });

    await user.selectOptions(screen.getByLabelText(/^Product$/i), 'p1');
    expect(screen.getByLabelText(/Billing Rate/i)).toHaveValue(0.23);
    expect(screen.getByText(/0\.23 \(FL-00012\)/i)).toBeInTheDocument();

    const rateInput = screen.getByLabelText(/Billing Rate/i);
    await user.clear(rateInput);
    await user.type(rateInput, '0.15');
    await user.type(screen.getByLabelText(/^Cartons$/i), '2');
    await user.type(screen.getByLabelText(/Pcs \/ Packet/i), '300');
    await user.click(screen.getByRole('button', { name: /^Add$/i }));

    expect(screen.getAllByText(/Rate cannot be less than base rate \(0\.19\)/i).length).toBeGreaterThan(0);
  });

  it('Customers View Previous bills opens and displays the bill slip for paid and unpaid bills', async () => {
    const user = userEvent.setup();
    const customer = {
      id: 'c1',
      name: 'Mahadev Traders',
      phone: '9876543210',
      address: 'Plot 8',
      openingDue: 0,
      currentDue: 100,
      notes: '',
      rateOverrides: [],
      isActive: true,
      totalBills: 2,
    };
    const paidBill = {
      id: 'b1',
      billNumber: 'FL-00010',
      customer: 'c1',
      customerNameSnapshot: 'Mahadev Traders',
      customerPhoneSnapshot: '9876543210',
      companySnapshot: { companyName: 'Shreeji Paper Cups' },
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Cup (Spectra / 55ml)',
          categorySnapshot: 'spectra',
          varietySnapshot: '55',
          unitSnapshot: '200 pcs',
          quantity: 1,
          rateSnapshot: 0.25,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 20,
          lineTotal: 1000,
        },
      ],
      subtotal: 1000,
      discount: 0,
      tax: 0,
      total: 1000,
      paidAmount: 1000,
      dueAmount: 0,
      status: 'paid',
      createdAt: '2026-11-30T10:00:00.000Z',
    };
    const unpaidBill = {
      ...paidBill,
      id: 'b2',
      billNumber: 'FL-00011',
      total: 100,
      subtotal: 100,
      paidAmount: 0,
      dueAmount: 100,
      status: 'unpaid',
    };

    mockCustomersList.mockResolvedValue({ customers: [customer] });
    mockProductsList.mockResolvedValue({ products: [] });
    mockBillsList.mockResolvedValue({ bills: [unpaidBill, paidBill] });
    mockPaymentsList.mockResolvedValue({ payments: [] });

    renderWithProviders(<Customers />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'View' }));

    await waitFor(() => {
      expect(screen.getByText('Previous bills')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'View FL-00010' })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View FL-00010' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Printable bill slip')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Printable bill slip')).toHaveTextContent('55ml Spectra');
    expect(screen.getByLabelText('Printable bill slip')).toHaveTextContent('1,000.00');

    const closeButtons = screen.getAllByRole('button', { name: 'Close' });
    await user.click(closeButtons[closeButtons.length - 1]);

    expect(screen.queryByLabelText('Printable bill slip')).not.toBeInTheDocument();
    expect(screen.getByText('Previous bills')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'FL-00011' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Printable bill slip')).toHaveTextContent('100.00');
    });

    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Printable bill slip')).not.toBeInTheDocument();
    expect(screen.getByText('Previous bills')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pay' }));
    expect(screen.getByText(/Pay bill FL-00011/i)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByText(/Pay bill FL-00011/i)).not.toBeInTheDocument();
    expect(screen.getByText('Previous bills')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByText('Previous bills')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Add customer/i }));
    expect(screen.getByRole('button', { name: 'Save customer' })).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Save customer' })).not.toBeInTheDocument();
  });

  it('Payments page preselects customer from query params, previews allocation, saves receipt, and opens bill & receipt modals with Esc', async () => {
    const user = userEvent.setup();
    const customer = { id: 'c1', name: 'Sharma Traders', phone: '9876543210', currentDue: 700 };
    const unpaidBill = {
      id: 'b1',
      billNumber: 'FL-00021',
      customer: 'c1',
      customerNameSnapshot: 'Sharma Traders',
      customerPhoneSnapshot: '9876543210',
      companySnapshot: { companyName: 'Shreeji Paper Cups' },
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Cup (Spectra / 55ml)',
          categorySnapshot: 'spectra',
          varietySnapshot: '55',
          unitSnapshot: '200 pcs',
          quantity: 1,
          rateSnapshot: 0.25,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 20,
          lineTotal: 500,
        },
      ],
      subtotal: 500,
      discount: 0,
      tax: 0,
      total: 500,
      paidAmount: 0,
      dueAmount: 500,
      status: 'unpaid',
      createdAt: '2026-11-28T10:00:00.000Z',
    };
    const savedPayment = {
      id: 'pay-new',
      customer: 'c1',
      customerNameSnapshot: 'Sharma Traders',
      customerPhoneSnapshot: '9876543210',
      amount: 700,
      method: 'upi',
      note: 'UTR-991',
      allocations: [{ bill: 'b1', billNumberSnapshot: 'FL-00021', amount: 500 }],
      unallocatedAmount: 200,
      discountAmount: 0,
      status: 'active',
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    mockSettingsGet.mockResolvedValue({ settings: { companyName: 'Shreeji Paper Cups' } });
    mockCustomersList.mockResolvedValue({ customers: [customer] });
    mockBillsList.mockResolvedValue({ bills: [unpaidBill] });
    mockPaymentsList
      .mockResolvedValueOnce({ payments: [] })
      .mockResolvedValueOnce({ payments: [savedPayment] });
    mockPaymentsCreate.mockResolvedValue({ payment: savedPayment });
    mockBillGet.mockResolvedValue({ bill: unpaidBill });

    renderWithProviders(<Payments />, ['/payments?customer=c1']);

    await waitFor(() => {
      expect(screen.getByLabelText(/^Customer$/i)).toHaveValue('c1');
      expect(screen.getByText(/Unpaid records \(1\)/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Full (700.00)' }));
    expect(screen.getByText(/Opening due: 200\.00 · FL-00021: 500\.00/i)).toBeInTheDocument();

    await user.selectOptions(screen.getAllByLabelText(/^Method$/i)[0], 'upi');
    await user.click(screen.getByRole('button', { name: 'Save payment' }));

    await waitFor(() => {
      expect(mockPaymentsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: 'c1',
          amount: 700,
          method: 'upi',
        })
      );
      expect(screen.getByLabelText('Printable payment receipt')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Printable payment receipt')).toHaveTextContent('Shreeji Paper Cups');
    expect(screen.getByLabelText('Printable payment receipt')).toHaveTextContent('Opening due: 200.00, FL-00021: 500.00');

    await user.click(screen.getByRole('button', { name: /FL-00021: 500\.00/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Printable bill slip')).toBeInTheDocument();
    });

    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Printable bill slip')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View receipt for Sharma Traders' }));
    expect(screen.getAllByLabelText('Printable payment receipt').length).toBeGreaterThan(0);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });

  it('Payments page supports settlement discount round-off and reverses payment with reason', async () => {
    const user = userEvent.setup();
    const customer = { id: 'c1', name: 'Mahadev Traders', phone: '9876543210', currentDue: 782 };
    const unpaidBill = {
      id: 'b1',
      billNumber: 'FL-00030',
      customer: 'c1',
      total: 782,
      dueAmount: 782,
      status: 'unpaid',
      createdAt: '2026-12-01T10:00:00.000Z',
    };
    const settledPayment = {
      id: 'pay-disc',
      customer: 'c1',
      customerNameSnapshot: 'Mahadev Traders',
      customerPhoneSnapshot: '9876543210',
      amount: 700,
      discountAmount: 82,
      method: 'cash',
      allocations: [{ bill: 'b1', billNumberSnapshot: 'FL-00030', amount: 782 }],
      unallocatedAmount: 0,
      status: 'active',
      createdAt: '2026-12-02T10:00:00.000Z',
    };
    const reversedPayment = {
      ...settledPayment,
      status: 'reversed',
      reverseReason: 'Cheque bounced',
    };

    mockSettingsGet.mockResolvedValue({ settings: { companyName: 'CupWorks' } });
    mockCustomersList.mockResolvedValue({ customers: [customer] });
    mockBillsList.mockResolvedValue({ bills: [unpaidBill] });
    mockPaymentsList.mockResolvedValue({ payments: [] });
    mockPaymentsCreate.mockResolvedValue({ payment: settledPayment });
    mockPaymentsReverse.mockResolvedValue({ payment: reversedPayment });

    renderWithProviders(<Payments />, ['/payments?customer=c1']);

    await waitFor(() => {
      expect(screen.getByLabelText(/^Customer$/i)).toHaveValue('c1');
      expect(mockPaymentsList).toHaveBeenCalledTimes(1);
    });

    mockPaymentsList.mockResolvedValue({ payments: [settledPayment] });

    await user.type(screen.getByLabelText(/^Amount$/i), '700');
    await user.click(screen.getByRole('button', { name: /Round off remaining \(82\.00\)/i }));
    expect(screen.getByLabelText(/Settlement discount/i)).toHaveValue(82);

    await user.click(screen.getByRole('button', { name: 'Save payment' }));

    await waitFor(() => {
      expect(mockPaymentsCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          customer: 'c1',
          amount: 700,
          discountAmount: 82,
        })
      );
      expect(screen.getByRole('button', { name: 'View receipt for Mahadev Traders' })).toBeInTheDocument();
    });

    mockPaymentsList.mockResolvedValue({ payments: [reversedPayment] });

    await user.click(screen.getByRole('button', { name: 'View receipt for Mahadev Traders' }));
    await user.type(screen.getByPlaceholderText(/Required before reversing/i), 'Cheque bounced');
    await user.click(screen.getByRole('button', { name: 'Reverse payment' }));

    await waitFor(() => {
      expect(mockPaymentsReverse).toHaveBeenCalledWith('pay-disc', { reason: 'Cheque bounced' });
    });
    expect(screen.getAllByText('reversed').length).toBeGreaterThan(0);
  });
});
