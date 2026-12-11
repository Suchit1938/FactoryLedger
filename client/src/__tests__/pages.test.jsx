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
import DailyRegister from '../pages/DailyRegister.jsx';
import Dashboard from '../pages/Dashboard.jsx';
import Dues from '../pages/Dues.jsx';
import Expenses from '../pages/Expenses.jsx';
import Inventory from '../pages/Inventory.jsx';
import NewBill from '../pages/NewBill.jsx';
import NewPurchase from '../pages/NewPurchase.jsx';
import Payments from '../pages/Payments.jsx';
import PurchaseHistory from '../pages/PurchaseHistory.jsx';
import Reports from '../pages/Reports.jsx';
import Settings from '../pages/Settings.jsx';
import SupplierPayments from '../pages/SupplierPayments.jsx';
import Suppliers from '../pages/Suppliers.jsx';

const mockSettingsGet = vi.fn();
const mockSettingsUpdate = vi.fn();
const mockCustomersList = vi.fn();
const mockCustomersCreate = vi.fn();
const mockCustomersUpdate = vi.fn();
const mockCustomersDeactivate = vi.fn();
const mockCustomersStatement = vi.fn();
const mockCustomersFollowUp = vi.fn();
const mockProductsList = vi.fn();
const mockProductsPhysicalCount = vi.fn();
const mockProductsTransfer = vi.fn();
const mockBillsList = vi.fn();
const mockBillGet = vi.fn();
const mockBillCreate = vi.fn();
const mockBillCustomerLastRates = vi.fn();
const mockBillCancel = vi.fn();
const mockBillWhatsAppStatus = vi.fn();
const mockBillSendWhatsApp = vi.fn();
const mockPaymentsList = vi.fn();
const mockPaymentsCreate = vi.fn();
const mockPaymentsReverse = vi.fn();
const mockPaymentsDues = vi.fn();
const mockReportDashboard = vi.fn();
const mockReportDailyRegister = vi.fn();
const mockReportSales = vi.fn();
const mockReportPurchases = vi.fn();
const mockReportSupplierDues = vi.fn();
const mockReportProfit = vi.fn();
const mockReportExpenses = vi.fn();
const mockExpenseList = vi.fn();
const mockExpenseCreate = vi.fn();
const mockExpenseLogMonthlyRent = vi.fn();
const mockExpenseRemove = vi.fn();
const mockStaffList = vi.fn();
const mockStaffCreate = vi.fn();
const mockStaffUpdate = vi.fn();
const mockAdminAuditLogs = vi.fn();
const mockAdminBackup = vi.fn();
const mockSuppliersList = vi.fn();
const mockSuppliersStatement = vi.fn();
const mockPurchasesList = vi.fn();
const mockPurchasesGet = vi.fn();
const mockPurchasesCreate = vi.fn();
const mockPurchasesCancel = vi.fn();
const mockSupplierPaymentsList = vi.fn();
const mockSupplierPaymentsCreate = vi.fn();
const mockSupplierPaymentsReverse = vi.fn();

vi.mock('html-to-image', () => ({
  toPng: vi.fn().mockResolvedValue('data:image/png;base64,AA=='),
}));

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
    updateFollowUp: (...args) => mockCustomersFollowUp(...args),
    statement: (...args) => mockCustomersStatement(...args),
  },
  productApi: {
    list: (...args) => mockProductsList(...args),
    physicalCount: (...args) => mockProductsPhysicalCount(...args),
    transfer: (...args) => mockProductsTransfer(...args),
  },
  billApi: {
    list: (...args) => mockBillsList(...args),
    customerLastRates: (...args) => mockBillCustomerLastRates(...args),
    get: (...args) => mockBillGet(...args),
    create: (...args) => mockBillCreate(...args),
    cancel: (...args) => mockBillCancel(...args),
    whatsappStatus: (...args) => mockBillWhatsAppStatus(...args),
    sendWhatsApp: (...args) => mockBillSendWhatsApp(...args),
  },
  paymentApi: {
    list: (...args) => mockPaymentsList(...args),
    create: (...args) => mockPaymentsCreate(...args),
    reverse: (...args) => mockPaymentsReverse(...args),
    dues: (...args) => mockPaymentsDues(...args),
  },
  reportApi: {
    dashboard: (...args) => mockReportDashboard(...args),
    dailyRegister: (...args) => mockReportDailyRegister(...args),
    sales: (...args) => mockReportSales(...args),
    purchases: (...args) => mockReportPurchases(...args),
    customerDues: vi.fn(),
    supplierDues: (...args) => mockReportSupplierDues(...args),
    profit: (...args) => mockReportProfit(...args),
    expenses: (...args) => mockReportExpenses(...args),
    stockMovements: vi.fn(),
    lowStock: vi.fn(),
    productSales: vi.fn(),
  },
  expenseApi: {
    list: (...args) => mockExpenseList(...args),
    create: (...args) => mockExpenseCreate(...args),
    logMonthlyRent: (...args) => mockExpenseLogMonthlyRent(...args),
    remove: (...args) => mockExpenseRemove(...args),
  },
  staffApi: {
    list: (...args) => mockStaffList(...args),
    create: (...args) => mockStaffCreate(...args),
    update: (...args) => mockStaffUpdate(...args),
  },
  adminApi: {
    auditLogs: (...args) => mockAdminAuditLogs(...args),
    backup: (...args) => mockAdminBackup(...args),
  },
  supplierApi: {
    list: (...args) => mockSuppliersList(...args),
    create: vi.fn(),
    update: vi.fn(),
    deactivate: vi.fn(),
    statement: (...args) => mockSuppliersStatement(...args),
  },
  purchaseApi: {
    list: (...args) => mockPurchasesList(...args),
    get: (...args) => mockPurchasesGet(...args),
    create: (...args) => mockPurchasesCreate(...args),
    cancel: (...args) => mockPurchasesCancel(...args),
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
    mockBillWhatsAppStatus.mockResolvedValue({ configured: false });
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

  it('Upper navigation bar renders top links, opens dropdowns on hover and click, and supports mobile drawer', async () => {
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

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Daily Register' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New Bill' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Stock' })).toBeInTheDocument();

    // Hover opens Sales dropdown automatically without clicking
    await user.hover(screen.getByRole('button', { name: 'Sales' }));
    expect(screen.getByRole('menuitem', { name: 'Customers' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Customer Dues' })).toBeInTheDocument();

    // Hovering onto Purchases switches dropdown automatically
    await user.hover(screen.getByRole('button', { name: 'Purchases' }));
    expect(screen.getByRole('menuitem', { name: 'Suppliers' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'New Purchase' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Customers' })).not.toBeInTheDocument();

    // Unhovering closes dropdown after brief grace period
    await user.unhover(screen.getByRole('button', { name: 'Purchases' }));
    await waitFor(() => {
      expect(screen.queryByRole('menuitem', { name: 'Suppliers' })).not.toBeInTheDocument();
    });

    // Click still opens Accounts dropdown and Escape closes it
    await user.click(screen.getByRole('button', { name: 'Accounts' }));
    expect(screen.getByRole('menuitem', { name: 'Expenses & Rent' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menuitem', { name: 'Expenses & Rent' })).not.toBeInTheDocument();

    // Mobile drawer toggle
    const menuButton = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await user.click(menuButton);
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute('aria-expanded', 'true');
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

  it('BillHistory sends bill via WhatsApp API to custom or customer number when configured', async () => {
    const user = userEvent.setup();
    const sampleBill = {
      id: 'b-wa-1',
      billNumber: 'FL-00088',
      customerNameSnapshot: 'Mahadev Traders',
      customerPhoneSnapshot: '9876543210',
      companySnapshot: {
        companyName: 'Shreeji Paper Cups',
        billTitle: 'Paper Tea Cup Bill',
      },
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Cup',
          categorySnapshot: 'non-spectra',
          varietySnapshot: '55',
          unitSnapshot: '280 pcs/pkt',
          quantity: 1,
          rateSnapshot: 0.19,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 30,
          effectivePacketRateSnapshot: 53.2,
          lineTotal: 1596,
        },
      ],
      subtotal: 1596,
      discount: 0,
      tax: 0,
      total: 1596,
      paidAmount: 0,
      dueAmount: 1596,
      status: 'unpaid',
      createdAt: '2026-12-08T10:00:00.000Z',
    };

    mockBillWhatsAppStatus.mockResolvedValue({ configured: true });
    mockBillsList.mockResolvedValue({ bills: [sampleBill] });
    mockBillGet.mockResolvedValue({ bill: sampleBill });
    mockBillSendWhatsApp.mockResolvedValue({
      message: 'Bill FL-00088 sent via WhatsApp to +919988776655',
      messageId: 'wamid.test',
      to: '919988776655',
      mode: 'text',
    });

    renderWithProviders(<BillHistory />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'View' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'View' }));

    const recipientInput = await screen.findByLabelText('Recipient phone number');
    expect(recipientInput).toHaveValue('9876543210');

    await user.clear(recipientInput);
    await user.type(recipientInput, '9988776655');
    await user.click(screen.getByRole('button', { name: /WhatsApp/i }));

    await waitFor(() => {
      expect(mockBillSendWhatsApp).toHaveBeenCalledWith(
        'b-wa-1',
        expect.objectContaining({ to: '9988776655' })
      );
    });
    expect(screen.getByText('Bill FL-00088 sent via WhatsApp to +919988776655')).toBeInTheDocument();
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

  it('NewBill auto-sends saved bill via WhatsApp API when configured', async () => {
    const user = userEvent.setup();
    const savedBill = {
      id: 'b-auto-1',
      billNumber: 'FL-00105',
      customerNameSnapshot: 'Mahadev Traders',
      customerPhoneSnapshot: '9876543210',
      companySnapshot: {
        companyName: 'Shreeji Paper Cups',
        billTitle: 'Paper Tea Cup Bill',
      },
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Cup',
          categorySnapshot: 'non-spectra',
          varietySnapshot: '110',
          unitSnapshot: '300 pcs',
          quantity: 2,
          rateSnapshot: 0.23,
          rateModeSnapshot: 'piece',
          packetCountPerCartonSnapshot: 1,
          effectivePacketRateSnapshot: 69,
          lineTotal: 138,
        },
      ],
      subtotal: 138,
      discount: 0,
      tax: 0,
      total: 138,
      paidAmount: 0,
      dueAmount: 138,
      status: 'unpaid',
      createdAt: '2026-12-08T10:00:00.000Z',
    };

    mockBillWhatsAppStatus.mockResolvedValue({ configured: true, autoSendOnCreate: true });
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
          packagingSize: 300,
          packetCountPerCarton: 1,
          currentStock: 20,
        },
      ],
    });
    mockSettingsGet.mockResolvedValue({ settings: { defaultDiscount: 0, defaultTax: 0 } });
    mockBillCustomerLastRates.mockResolvedValue({ lastRates: {} });
    mockBillCreate.mockResolvedValue({ bill: savedBill });
    mockBillSendWhatsApp.mockResolvedValue({
      message: 'Bill FL-00105 sent via WhatsApp to +919876543210',
      messageId: 'wamid.auto1',
      to: '919876543210',
      mode: 'image',
    });

    renderWithProviders(<NewBill />);

    const autoSendCheckbox = await screen.findByLabelText(/Auto-send bill on WhatsApp after saving/i);
    expect(autoSendCheckbox).toBeChecked();

    await user.selectOptions(screen.getByLabelText(/^Customer$/i), 'c1');
    await user.selectOptions(screen.getByLabelText(/^Product$/i), 'p1');
    await user.type(screen.getByLabelText(/^Cartons$/i), '2');
    await user.type(screen.getByLabelText(/Pcs \/ Packet/i), '300');
    await user.click(screen.getByRole('button', { name: /^Add$/i }));
    await user.click(screen.getByRole('button', { name: /Save bill/i }));

    await waitFor(() => {
      expect(mockBillSendWhatsApp).toHaveBeenCalledWith(
        'b-auto-1',
        expect.objectContaining({
          to: '9876543210',
          imageDataUrl: 'data:image/png;base64,AA==',
        })
      );
    });
    expect(screen.getByText('Bill FL-00105 sent via WhatsApp to +919876543210')).toBeInTheDocument();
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

  it('Suppliers ledger preselects from query params and opens purchase slips with Esc, and PurchaseHistory shows metrics', async () => {
    const user = userEvent.setup();
    const supplier = {
      id: 's1',
      name: 'Kaveri Paper Mills',
      phone: '9876501234',
      openingDue: 100,
      currentDue: 1600,
      isActive: true,
      totalPurchases: 1,
      buyingRates: [],
    };
    const purchase = {
      id: 'pur1',
      purchaseNumber: 'PUR-00001',
      supplier: 's1',
      supplierNameSnapshot: 'Kaveri Paper Mills',
      supplierPhoneSnapshot: '9876501234',
      supplierBillNumber: 'INV-101',
      items: [
        {
          product: 'p1',
          productNameSnapshot: 'Paper Tea Cup Spectra 85ml',
          quantity: 4,
          rateSnapshot: 500,
          rateModeSnapshot: 'carton',
          lineTotal: 2000,
        },
      ],
      subtotal: 2000,
      discount: 0,
      tax: 0,
      total: 2000,
      paidAmount: 500,
      dueAmount: 1500,
      status: 'partial',
      createdAt: '2026-12-01T10:00:00.000Z',
    };

    mockSettingsGet.mockResolvedValue({ settings: { companyName: 'Shreeji Paper Cups' } });
    mockSuppliersList.mockResolvedValue({ suppliers: [supplier] });
    mockProductsList.mockResolvedValue({ products: [] });
    mockPurchasesList.mockResolvedValue({ purchases: [purchase] });
    mockPurchasesGet.mockResolvedValue({ purchase });
    mockSupplierPaymentsList.mockResolvedValue({ payments: [] });

    renderWithProviders(<Suppliers />, ['/suppliers?supplier=s1']);

    await waitFor(() => {
      expect(screen.getByText('Recent purchases')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'View PUR-00001' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'View PUR-00001' }));
    expect(screen.getByLabelText('Printable purchase slip')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Printable purchase slip')).not.toBeInTheDocument();
    expect(screen.getByText('Recent purchases')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByText('Recent purchases')).not.toBeInTheDocument();

    renderWithProviders(<PurchaseHistory />);
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'View PUR-00001' })).toBeInTheDocument();
    });
    expect(screen.getByText('Purchases shown')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'View PUR-00001' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Printable purchase slip')).toHaveTextContent('Shreeji Paper Cups');
    });
  });

  it('Dashboard renders cover KPIs, charts, mode toggles, and opens bill slip from Recent bills', async () => {
    const user = userEvent.setup();
    const recentBill = {
      id: 'b1',
      billNumber: 'FL-00050',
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
          lineTotal: 1000,
        },
      ],
      subtotal: 1000,
      discount: 0,
      tax: 0,
      total: 1000,
      paidAmount: 400,
      dueAmount: 600,
      status: 'partial',
      createdAt: '2026-12-08T10:00:00.000Z',
    };

    mockSettingsGet.mockResolvedValue({ settings: { companyName: 'Shreeji Paper Cups' } });
    mockReportDashboard.mockResolvedValue({
      metrics: {
        todaySales: 1000,
        todayPaid: 400,
        todayDue: 600,
        todayPaymentCount: 1,
        todayPurchases: 2000,
        todayPurchaseCount: 1,
        totalOutstanding: 600,
        totalSupplierPayable: 1500,
        lowStockCount: 1,
        activeCustomersCount: 8,
        activeProductsCount: 12,
        totalStockCartons: 120,
      },
      charts: {
        salesTrend: [
          { date: '2026-12-08', label: '08 Dec', total: 1000, paid: 400, due: 600, purchases: 2000 },
        ],
        paymentMethods: [{ method: 'Upi', amount: 400, payments: 1 }],
        topDueCustomers: [{ id: 'c1', name: 'Sharma Traders', due: 600 }],
        stockRisk: [{ id: 'p1', name: 'Paper Cup 55ml', currentStock: 2, threshold: 5 }],
      },
      recentBills: [recentBill],
      recentPayments: [],
      recentPurchases: [],
      lowStockProducts: [{ id: 'p1', displayName: 'Paper Cup 55ml', currentStock: 2, lowStockThreshold: 5 }],
    });
    mockBillGet.mockResolvedValue({ bill: recentBill });

    renderWithProviders(<Dashboard />);

    await waitFor(() => {
      expect(screen.getByText('Shreeji Paper Cups')).toBeInTheDocument();
      expect(screen.getByText('7-Day Business Pulse')).toBeInTheDocument();
    });

    expect(screen.getByText("Today's collection")).toBeInTheDocument();
    expect(screen.getByText('Customer receivable')).toBeInTheDocument();
    expect(screen.getByText('Supplier payable')).toBeInTheDocument();
    expect(screen.getByText('Stock vs Low Threshold')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sales vs Purchases' }));
    expect(screen.getByText(/7d Purchases: 2,000\.00/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /FL-00050/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Printable bill slip')).toBeInTheDocument();
    });

    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Printable bill slip')).not.toBeInTheDocument();
  });

  it('Settings saves default tax, default discount, UPI ID, and bank details without GST', async () => {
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
        upiId: '',
        bankDetails: '',
      },
    });
    mockSettingsUpdate.mockResolvedValue({
      settings: {
        companyName: 'CupWorks',
        phone: '9876543210',
        address: 'Plot 5',
        logoUrl: '',
        footerNote: 'Thank you.',
        billTitle: 'Paper Tea Cup Bill',
        defaultTax: 15,
        defaultDiscount: 25,
        upiId: 'cupworks@upi',
        bankDetails: 'SBI Acc 999',
      },
    });

    renderWithProviders(<Settings />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('CupWorks')).toBeInTheDocument();
    });

    const discountInput = screen.getByLabelText(/Default Discount/i);
    const taxInput = screen.getByLabelText(/Default Tax/i);
    await user.clear(discountInput);
    await user.type(discountInput, '25');
    await user.clear(taxInput);
    await user.type(taxInput, '15');
    await user.type(screen.getByLabelText(/UPI ID/i), 'cupworks@upi');
    await user.type(screen.getByLabelText(/Bank Details/i), 'SBI Acc 999');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));

    await waitFor(() => {
      expect(mockSettingsUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultDiscount: 25,
          defaultTax: 15,
          upiId: 'cupworks@upi',
          bankDetails: 'SBI Acc 999',
        })
      );
    });
    expect(screen.queryByLabelText(/GST/i)).not.toBeInTheDocument();
    expect(screen.getByText('UPI: cupworks@upi')).toBeInTheDocument();
  });

  it('Reports renders Purchases, Supplier Dues, and Gross Profit tabs', async () => {
    const user = userEvent.setup();
    mockReportSales.mockResolvedValue({ totals: { bills: 0, total: 0, paid: 0, due: 0 }, rows: [] });
    mockReportPurchases.mockResolvedValue({
      totals: { purchases: 1, activePurchases: 1, total: 800, paid: 300, due: 500 },
      rows: [
        {
          id: 'pur1',
          purchaseNumber: 'PUR-00001',
          supplierBillNumber: 'RM-1',
          supplierNameSnapshot: 'Reel Mills',
          supplierPhoneSnapshot: '9876543222',
          total: 800,
          paidAmount: 300,
          dueAmount: 500,
          status: 'partial',
          createdAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    });
    mockReportSupplierDues.mockResolvedValue({
      totals: { suppliers: 1, totalDue: 500 },
      rows: [{ id: 's1', name: 'Reel Mills', phone: '9876543222', openingDue: 0, currentDue: 500, isActive: true }],
    });
    mockReportProfit.mockResolvedValue({
      totals: {
        products: 1,
        quantity: 4,
        salesAmount: 480,
        estimatedCost: 320,
        grossProfit: 160,
        marginPercent: 33.33,
        productsWithoutCost: 0,
      },
      rows: [
        {
          product: 'p1',
          productName: 'Paper Cup 85ml',
          quantity: 4,
          salesAmount: 480,
          avgCostPerCarton: 80,
          estimatedCost: 320,
          grossProfit: 160,
          marginPercent: 33.33,
          costSource: 'purchases',
          billCount: 1,
        },
      ],
    });

    renderWithProviders(<Reports />);

    await waitFor(() => {
      expect(mockReportSales).toHaveBeenCalled();
    });

    await user.click(screen.getByRole('button', { name: 'Purchases' }));
    await waitFor(() => {
      expect(screen.getByText('PUR-00001')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Supplier Dues' }));
    await waitFor(() => {
      expect(screen.getByText('Reel Mills')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Profit Balance' }));
    await waitFor(() => {
      expect(screen.getByText('Paper Cup 85ml')).toBeInTheDocument();
      expect(screen.getAllByText('33.3%').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('Customers ledger opens Statement modal and Payment Receipt modal with PDF/PNG exports', async () => {
    const user = userEvent.setup();
    const customer = {
      id: 'c1',
      name: 'Sharma Traders',
      phone: '9876543210',
      currentDue: 250,
      openingDue: 100,
      isActive: true,
      rateOverrides: [],
    };
    const payment = {
      id: 'pay1',
      customerNameSnapshot: 'Sharma Traders',
      customerPhoneSnapshot: '9876543210',
      amount: 150,
      discountAmount: 0,
      method: 'upi',
      status: 'active',
      allocations: [{ bill: 'b1', billNumberSnapshot: 'FL-00001', amount: 150 }],
      unallocatedAmount: 0,
      createdAt: '2026-12-08T10:00:00.000Z',
    };

    mockSettingsGet.mockResolvedValue({ settings: { companyName: 'CupWorks', upiId: 'cup@upi' } });
    mockCustomersList.mockResolvedValue({ customers: [customer] });
    mockProductsList.mockResolvedValue({ products: [] });
    mockBillsList.mockResolvedValue({ bills: [] });
    mockPaymentsList.mockResolvedValue({ payments: [payment] });
    mockCustomersStatement.mockResolvedValue({
      statement: {
        party: customer,
        openingBalance: 100,
        totalDebit: 300,
        totalCredit: 150,
        closingBalance: 250,
        rows: [
          {
            id: 'r1',
            date: '2026-12-08T10:00:00.000Z',
            typeLabel: 'Bill',
            reference: 'FL-00001',
            details: '1 item',
            debit: 300,
            credit: 0,
            balance: 400,
          },
          {
            id: 'r2',
            date: '2026-12-08T11:00:00.000Z',
            typeLabel: 'Payment In',
            reference: 'UPI',
            details: 'Method: UPI',
            debit: 0,
            credit: 150,
            balance: 250,
          },
        ],
      },
    });

    renderWithProviders(<Customers />, ['/customers?customer=c1']);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Statement/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Statement/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Account statement')).toBeInTheDocument();
      expect(screen.getByText('FL-00001')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Close statement' }));
    expect(screen.queryByLabelText('Account statement')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /View receipt for/i }));
    await waitFor(() => {
      expect(screen.getByLabelText('Printable payment receipt')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Download Image' })).toBeInTheDocument();
    });
  });

  it('Expenses page logs monthly warehouse rent in one click and saves new expenses', async () => {
    const user = userEvent.setup();
    mockExpenseList.mockResolvedValue({
      expenses: [],
      summary: { count: 0, totalAmount: 0, warehouseRentTotal: 0, otherExpensesTotal: 0, byCategory: [] },
      monthlyRentSetting: 15000,
      currentMonth: '2026-12',
      isCurrentMonthRentLogged: false,
    });
    mockExpenseLogMonthlyRent.mockResolvedValue({
      expense: { id: 'e1', title: 'Warehouse Rent (Dec 2026)', category: 'warehouse_rent', amount: 15000 },
    });
    mockExpenseCreate.mockResolvedValue({
      expense: { id: 'e2', title: 'Electricity', category: 'electricity', amount: 1200 },
    });

    renderWithProviders(<Expenses />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Log This Month's Rent/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Log This Month's Rent/i }));
    await waitFor(() => {
      expect(mockExpenseLogMonthlyRent).toHaveBeenCalledTimes(1);
    });

    await user.type(screen.getByLabelText(/Title/i), 'Electricity');
    await user.type(screen.getByLabelText(/Amount/i), '1200');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));
    await waitFor(() => {
      expect(mockExpenseCreate).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Electricity', amount: 1200 })
      );
    });
  });

  it('Inventory shows warehouse stock value, slow-moving count, and submits physical stock count', async () => {
    const user = userEvent.setup();
    mockSettingsGet.mockResolvedValue({ settings: { warehouseLocations: ['Main Godown'] } });
    mockProductsList.mockResolvedValue({
      products: [
        {
          id: 'p1',
          name: 'Paper Cup',
          category: 'spectra',
          categoryLabel: 'Spectra',
          variety: '55',
          rate: 0.25,
          currentStock: 10,
          lowStockThreshold: 5,
          isLowStock: false,
          avgCostPerCarton: 120,
          stockValue: 1200,
          isSlowMoving: true,
          idleDays: 45,
          locationStocks: [{ location: 'Main Godown', quantity: 10 }],
          isActive: true,
          displayName: 'Paper Cup (Spectra / 55ml)',
        },
      ],
      summary: { totalStockValue: 1200, costedProductsCount: 1, slowMovingCount: 1 },
    });
    mockProductsPhysicalCount.mockResolvedValue({ updatedCount: 1, updated: [] });

    renderWithProviders(<Inventory />);

    await waitFor(() => {
      expect(screen.getByText('Warehouse stock value')).toBeInTheDocument();
      expect(screen.getByText(/Slow \(45d\)/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Physical Count/i }));
    await waitFor(() => {
      expect(screen.getByText('Physical Stock Count')).toBeInTheDocument();
    });

    const countInput = screen.getByDisplayValue('10');
    await user.clear(countInput);
    await user.type(countInput, '8');
    await user.click(screen.getByRole('button', { name: 'Apply Stock Counts' }));

    await waitFor(() => {
      expect(mockProductsPhysicalCount).toHaveBeenCalledWith(
        expect.objectContaining({
          items: [{ product: 'p1', countedStock: 8 }],
        })
      );
    });
  });

  it('Dues schedules customer follow-up and Settings renders Staff and Backup/Audit tabs', async () => {
    const user = userEvent.setup();
    mockPaymentsDues.mockResolvedValue({
      dues: [
        {
          customer: 'c1',
          name: 'Sharma Traders',
          phone: '9876543210',
          currentDue: 500,
          creditLimit: 400,
          followUpDate: null,
          followUpNote: '',
          openingDueRemaining: 0,
          unpaidBills: 1,
          oldestBillNumber: 'FL-00001',
          oldestDueDate: '2026-12-01T10:00:00.000Z',
          ageInDays: 7,
        },
      ],
    });
    mockCustomersFollowUp.mockResolvedValue({ customer: { id: 'c1' } });

    renderWithProviders(<Dues />);

    await waitFor(() => {
      expect(screen.getByText(/Over limit/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Schedule follow-up for Sharma Traders/i }));
    await user.type(screen.getByPlaceholderText(/Promised UPI transfer/i), 'Paying Saturday');
    await user.click(screen.getByRole('button', { name: 'Save follow-up' }));
    await waitFor(() => {
      expect(mockCustomersFollowUp).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({ followUpNote: 'Paying Saturday' })
      );
    });

    mockSettingsGet.mockResolvedValue({
      settings: { companyName: 'CupWorks', warehouseLocations: ['Main Godown'] },
    });
    mockStaffList.mockResolvedValue({ staff: [] });
    mockAdminAuditLogs.mockResolvedValue({
      logs: [
        {
          id: 'l1',
          action: 'warehouse_rent_logged',
          summary: 'Logged warehouse rent',
          actorName: 'Owner',
          actorRole: 'owner',
          createdAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    });

    renderWithProviders(<Settings />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Staff Accounts' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Staff Accounts' }));
    await waitFor(() => {
      expect(screen.getByText('Add staff login')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Backup & Activity Log' }));
    await waitFor(() => {
      expect(screen.getByText('One-Click Full JSON Backup')).toBeInTheDocument();
      expect(screen.getByText('Logged warehouse rent')).toBeInTheDocument();
    });
  });

  it('DailyRegister renders Cashbook balances, filters register entries, logs quick expense, and updates opening balances', async () => {
    const user = userEvent.setup();
    mockSettingsGet.mockResolvedValue({
      settings: {
        companyName: 'CupWorks',
        openingCashBalance: 1000,
        openingBankBalance: 2500,
      },
    });
    mockReportDailyRegister.mockResolvedValue({
      isOwner: true,
      summary: {
        entryCount: 3,
        billsCount: 1,
        salesTotal: 1200,
        salesDueAdded: 700,
        paymentsInCount: 1,
        purchasesCount: 0,
        purchasesTotal: 0,
        expensesCount: 1,
        expensesTotal: 150,
      },
      cashbook: {
        cashIn: 500,
        cashOut: 150,
        netCash: 350,
        bankIn: 400,
        bankOut: 0,
        netBank: 400,
        moneyInTotal: 900,
        moneyOutTotal: 150,
        netCashflow: 750,
        openingCash: 1000,
        openingBank: 2500,
        closingCash: 1350,
        closingBank: 2900,
        baseOpeningCash: 1000,
        baseOpeningBank: 2500,
        byMethod: [
          { method: 'cash', label: 'Cash', moneyIn: 500, moneyOut: 150, net: 350 },
          { method: 'upi', label: 'UPI', moneyIn: 400, moneyOut: 0, net: 400 },
        ],
      },
      entries: [
        {
          id: 'bill-b1',
          entityId: 'b1',
          entryType: 'bill',
          typeLabel: 'Sale Bill',
          date: '2026-12-09T09:30:00.000Z',
          reference: 'FL-00090',
          partyName: 'Sharma Traders',
          summary: '2 items',
          docTotal: 1200,
          dueAmount: 700,
          moneyIn: 500,
          moneyOut: 0,
          method: 'cash',
          status: 'partial',
        },
        {
          id: 'payment-p1',
          entityId: 'p1',
          entryType: 'payment',
          typeLabel: 'Payment In',
          date: '2026-12-09T10:15:00.000Z',
          reference: 'FL-00080',
          partyName: 'Gupta Tea Stall',
          summary: 'UPI collection',
          docTotal: 400,
          dueAmount: 0,
          moneyIn: 400,
          moneyOut: 0,
          method: 'upi',
          status: 'active',
        },
        {
          id: 'expense-e1',
          entityId: 'e1',
          entryType: 'expense',
          typeLabel: 'Expense',
          date: '2026-12-09T11:00:00.000Z',
          reference: 'Transport / Freight',
          partyName: 'Auto Freight',
          summary: 'Factory dispatch',
          docTotal: 150,
          dueAmount: 0,
          moneyIn: 0,
          moneyOut: 150,
          method: 'cash',
          status: 'active',
        },
      ],
    });
    mockExpenseCreate.mockResolvedValue({ expense: { id: 'e2' } });
    mockSettingsUpdate.mockResolvedValue({ settings: { openingCashBalance: 2000, openingBankBalance: 3000 } });

    renderWithProviders(<DailyRegister />);

    await waitFor(() => {
      expect(screen.getByText('Cash in Hand (Galla)')).toBeInTheDocument();
      expect(screen.getByText('1,350.00')).toBeInTheDocument();
      expect(screen.getByText('2,900.00')).toBeInTheDocument();
    });

    expect(screen.getByText('Sharma Traders')).toBeInTheDocument();
    expect(screen.getByText('Gupta Tea Stall')).toBeInTheDocument();
    expect(screen.getByText('Auto Freight')).toBeInTheDocument();

    // Filter to Payments In tab
    await user.click(screen.getByRole('tab', { name: 'Payments In' }));
    expect(screen.getByText('Gupta Tea Stall')).toBeInTheDocument();
    expect(screen.queryByText('Sharma Traders')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByText('Sharma Traders')).toBeInTheDocument();

    // Quick Expense modal
    await user.click(screen.getByRole('button', { name: /Quick Expense/i }));
    await user.type(screen.getByLabelText(/Expense Title/i), 'Tea & Snacks');
    await user.type(screen.getByLabelText(/^Amount$/i), '85');
    await user.click(screen.getByRole('button', { name: 'Save expense' }));

    await waitFor(() => {
      expect(mockExpenseCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Tea & Snacks',
          amount: 85,
          method: 'cash',
        })
      );
    });

    // Opening Balances modal
    await user.click(screen.getByRole('button', { name: /Opening Balances/i }));
    const openCashInput = screen.getByLabelText(/Opening Cash Balance/i);
    await user.clear(openCashInput);
    await user.type(openCashInput, '2000');
    await user.click(screen.getByRole('button', { name: 'Save opening balances' }));

    await waitFor(() => {
      expect(mockSettingsUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          openingCashBalance: 2000,
          openingBankBalance: 2500,
        })
      );
    });
  });
});
