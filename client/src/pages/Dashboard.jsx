import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Boxes,
  FilePlus2,
  PackagePlus,
  ReceiptIndianRupee,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Wallet,
  WalletCards,
} from 'lucide-react';
import { billApi, purchaseApi, reportApi, settingsApi } from '../services/api';
import { useOptionalAuth } from '../auth/AuthContext';
import BillDetailModal from '../components/BillDetailModal.jsx';
import {
  ChartFallback as ChartEmpty,
  compactValue as compactMoney,
  tooltipContentStyle,
  tooltipItemStyle,
} from '../components/InsightCharts.jsx';
import PurchaseDetailModal from '../components/PurchaseDetailModal.jsx';
import { useToast } from '../components/ToastProvider.jsx';
import { formatDate, formatMoney as money, roundMoney } from '../utils/formatters.js';

function shortenLabel(label, maxLength = 14) {
  const text = String(label || '');
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

const chartPalette = ['var(--primary)', 'var(--success)', 'var(--warning)', 'var(--danger)', '#6f5cc3'];

const CashflowTrendChart = React.lazy(async () => {
  const {
    Area,
    Bar,
    CartesianGrid,
    ComposedChart,
    Legend,
    Line,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
  } = await import('recharts');

  return {
    default: function Chart({ data, mode }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 10, right: 14, left: -6, bottom: 0 }}>
            <defs>
              <linearGradient id="dashSalesGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.32} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="dashPurchaseGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--warning)" stopOpacity={0.28} />
                <stop offset="95%" stopColor="var(--warning)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
            <YAxis
              tickFormatter={compactMoney}
              tickLine={false}
              axisLine={false}
              width={48}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
            />
            <Tooltip
              contentStyle={tooltipContentStyle}
              itemStyle={tooltipItemStyle}
              formatter={(value) => money(value)}
            />
            <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
            <Area
              type="monotone"
              dataKey="total"
              name="Sales"
              stroke="var(--primary)"
              strokeWidth={2.5}
              fill="url(#dashSalesGrad)"
            />
            {mode === 'sales-purchases' ? (
              <Area
                type="monotone"
                dataKey="purchases"
                name="Purchases"
                stroke="var(--warning)"
                strokeWidth={2.5}
                fill="url(#dashPurchaseGrad)"
              />
            ) : (
              <>
                <Bar dataKey="due" name="New due" fill="rgba(199, 53, 53, 0.28)" radius={[4, 4, 0, 0]} barSize={18} />
                <Line
                  type="monotone"
                  dataKey="paid"
                  name="Collected"
                  stroke="var(--success)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: 'var(--success)' }}
                  activeDot={{ r: 5 }}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      );
    },
  };
});

const SplitDonutChart = React.lazy(async () => {
  const { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } = await import('recharts');

  return {
    default: function Chart({ data }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              innerRadius={52}
              outerRadius={80}
              nameKey="name"
              paddingAngle={3}
              stroke="none"
            >
              {data.map((entry, index) => (
                <Cell
                  fill={entry.color || chartPalette[index % chartPalette.length]}
                  key={entry.name}
                />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipContentStyle}
              itemStyle={tooltipItemStyle}
              formatter={(value) => money(value)}
            />
          </PieChart>
        </ResponsiveContainer>
      );
    },
  };
});

const TopDueChart = React.lazy(async () => {
  const { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } = await import('recharts');

  return {
    default: function Chart({ data }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 4, bottom: 4 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis
              type="number"
              tickFormatter={compactMoney}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
            />
            <YAxis
              dataKey="name"
              type="category"
              tickLine={false}
              axisLine={false}
              width={96}
              tickFormatter={(value) => shortenLabel(value, 13)}
              tick={{ fill: 'var(--text)', fontSize: 12, fontWeight: 700 }}
            />
            <Tooltip
              contentStyle={tooltipContentStyle}
              itemStyle={tooltipItemStyle}
              formatter={(value) => money(value)}
            />
            <Bar dataKey="due" name="Due" radius={[0, 6, 6, 0]} barSize={18}>
              {data.map((entry, index) => (
                <Cell
                  key={entry.id}
                  fill={index === 0 ? 'var(--danger)' : index < 3 ? 'var(--warning)' : 'var(--primary)'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      );
    },
  };
});

const StockThresholdChart = React.lazy(async () => {
  const {
    Bar,
    CartesianGrid,
    Cell,
    ComposedChart,
    Legend,
    Line,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
  } = await import('recharts');

  return {
    default: function Chart({ data }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="shortName"
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--muted)', fontSize: 11 }}
            />
            <YAxis tickLine={false} axisLine={false} width={38} tick={{ fill: 'var(--muted)', fontSize: 12 }} />
            <Tooltip
              contentStyle={tooltipContentStyle}
              itemStyle={tooltipItemStyle}
              labelFormatter={(_label, payload) => payload?.[0]?.payload?.name || ''}
            />
            <Legend wrapperStyle={{ fontSize: '12px', fontWeight: 700 }} />
            <Bar dataKey="currentStock" name="In stock" radius={[6, 6, 0, 0]} barSize={24}>
              {data.map((entry) => (
                <Cell
                  fill={entry.currentStock <= 0 ? 'var(--danger)' : 'var(--warning)'}
                  key={entry.id}
                />
              ))}
            </Bar>
            <Line
              type="monotone"
              dataKey="threshold"
              name="Threshold"
              stroke="var(--primary)"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={{ r: 3, fill: 'var(--primary)' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      );
    },
  };
});

function Dashboard() {
  const { user } = useOptionalAuth() || {};
  const isOwner = (user?.role || 'owner') === 'owner';
  const toast = useToast();
  const [data, setData] = useState(null);
  const [companyName, setCompanyName] = useState('FactoryLedger');
  const [trendMode, setTrendMode] = useState('sales-collection');
  const [splitMode, setSplitMode] = useState('auto');
  const [selectedBill, setSelectedBill] = useState(null);
  const [selectedPurchase, setSelectedPurchase] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadDashboard() {
      setIsLoading(true);
      setError('');

      try {
        const response = await reportApi.dashboard();
        setData(response);
      } catch (apiError) {
        const message = apiError.response?.data?.message || 'Unable to load dashboard';
        setError(message);
        toast.error(message);
      } finally {
        setIsLoading(false);
      }
    }

    loadDashboard();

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
  }, [toast]);

  const salesTrend = data?.charts?.salesTrend || [];
  const paymentMethods = (data?.charts?.paymentMethods || [])
    .map((item, index) => ({
      name: item.method,
      value: Number(item.amount || 0),
      payments: item.payments,
      color: chartPalette[index % chartPalette.length],
    }))
    .filter((item) => item.value > 0);
  const topDueCustomers = data?.charts?.topDueCustomers || [];
  const stockRisk = (data?.charts?.stockRisk || []).map((item) => ({
    ...item,
    shortName: shortenLabel(item.name, 10),
  }));

  const urgentDueTotal = topDueCustomers.reduce((total, customer) => total + Number(customer.due || 0), 0);

  const trendTotals = useMemo(
    () => ({
      sales: roundMoney(salesTrend.reduce((sum, day) => sum + Number(day.total || 0), 0)),
      paid: roundMoney(salesTrend.reduce((sum, day) => sum + Number(day.paid || 0), 0)),
      purchases: roundMoney(salesTrend.reduce((sum, day) => sum + Number(day.purchases || 0), 0)),
    }),
    [salesTrend]
  );

  const effectiveSplitMode =
    splitMode === 'auto' ? (paymentMethods.length > 0 ? 'methods' : 'balances') : splitMode;

  const balanceSplitData = [
    { name: 'Customer Receivable', value: Number(data?.metrics?.totalOutstanding || 0), color: 'var(--primary)' },
    { name: 'Supplier Payable', value: Number(data?.metrics?.totalSupplierPayable || 0), color: 'var(--warning)' },
  ].filter((item) => item.value > 0);

  const activeDonutData = effectiveSplitMode === 'methods' ? paymentMethods : balanceSplitData;
  const activeDonutTotal = activeDonutData.reduce((sum, item) => sum + item.value, 0);

  const metrics = [
    {
      label: "Today's sales",
      value: money(data?.metrics?.todaySales),
      hint: `New due: ${money(data?.metrics?.todayDue)}`,
      icon: TrendingUp,
      to: '/bill-history',
    },
    {
      label: "Today's collection",
      value: money(data?.metrics?.todayPaid),
      hint: `${data?.metrics?.todayPaymentCount || 0} payment${data?.metrics?.todayPaymentCount === 1 ? '' : 's'} received`,
      icon: Wallet,
      to: '/payments',
    },
    {
      label: 'Customer receivable',
      value: money(data?.metrics?.totalOutstanding),
      hint: `${topDueCustomers.length} priority account${topDueCustomers.length === 1 ? '' : 's'}`,
      icon: ReceiptIndianRupee,
      to: '/dues',
      isAlert: Number(data?.metrics?.totalOutstanding || 0) > 0,
    },
    ...(isOwner
      ? [
          {
            label: 'Supplier payable',
            value: money(data?.metrics?.totalSupplierPayable),
            hint: `Today's purchases: ${money(data?.metrics?.todayPurchases)}`,
            icon: ShoppingBag,
            to: '/supplier-dues',
          },
        ]
      : []),
    {
      label: 'Low-stock alerts',
      value: data?.metrics?.lowStockCount || 0,
      hint: `${data?.metrics?.totalStockCartons || 0} total cartons in stock`,
      icon: Boxes,
      to: '/inventory',
      isAlert: Number(data?.metrics?.lowStockCount || 0) > 0,
    },
  ];

  async function openBillModal(billId) {
    try {
      const response = await billApi.get(billId);
      setSelectedBill(response.bill);
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to open bill slip');
    }
  }

  async function openPurchaseModal(purchaseId) {
    try {
      const response = await purchaseApi.get(purchaseId);
      setSelectedPurchase(response.purchase);
    } catch (apiError) {
      toast.error(apiError.response?.data?.message || 'Unable to open purchase slip');
    }
  }

  const hasModal = Boolean(selectedBill || selectedPurchase);

  return (
    <section className="page">
      <header className={`page-header dashboard-hero${hasModal ? ' print-hidden' : ''}`}>
        <div className="dashboard-hero-copy">
          <div className="dashboard-hero-badges">
            <span>{companyName}</span>
            <span className="status-pill muted">{formatDate(new Date())}</span>
            {!isLoading ? (
              <span className={data?.metrics?.lowStockCount > 0 ? 'status-pill warning' : 'status-pill success'}>
                {data?.metrics?.lowStockCount > 0
                  ? `${data.metrics.lowStockCount} low-stock alert${data.metrics.lowStockCount === 1 ? '' : 's'}`
                  : 'All stock healthy'}
              </span>
            ) : null}
          </div>
          <h1>Factory Command Center</h1>
          <p>
            {isLoading
              ? 'Loading live factory metrics, cashflow, dues, and stock...'
              : `${data?.metrics?.activeCustomersCount || 0} active customers · ${data?.metrics?.activeProductsCount || 0} active products · ${data?.metrics?.totalStockCartons || 0} cartons ready`}
          </p>
        </div>

        <div className="hero-actions" aria-label="Quick actions">
          <Link to="/new-bill">
            <FilePlus2 size={18} />
            New bill
          </Link>
          <Link to="/payments">
            <WalletCards size={18} />
            Payment in
          </Link>
          <Link className="hero-action-secondary" to="/daily-register">
            <BookOpen size={18} />
            Daily register
          </Link>
          {isOwner ? (
            <Link className="hero-action-secondary" to="/new-purchase">
              <ShoppingBag size={18} />
              New purchase
            </Link>
          ) : null}
          <Link className="hero-action-secondary" to="/inventory">
            <PackagePlus size={18} />
            Stock
          </Link>
        </div>
      </header>

      {error ? <p className={`form-error${hasModal ? ' print-hidden' : ''}`}>{error}</p> : null}

      <div className={`metric-grid dashboard-kpi-grid${hasModal ? ' print-hidden' : ''}`}>
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Link className="metric-card dashboard-kpi-card" key={metric.label} to={metric.to}>
              <div className="dashboard-kpi-top">
                <span>{metric.label}</span>
                <span className="dashboard-kpi-icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
              </div>
              <strong className={metric.isAlert ? 'amount-due' : ''}>
                {isLoading ? '...' : metric.value}
              </strong>
              <small className="dashboard-kpi-hint">
                {isLoading ? 'Syncing...' : metric.hint}
                <ArrowUpRight size={13} aria-hidden="true" />
              </small>
            </Link>
          );
        })}
      </div>

      {isOwner && !isLoading ? (
        <section className={`command-strip${hasModal ? ' print-hidden' : ''}`} aria-label="Warehouse and profit summary">
          <div>
            <span className="detail-eyebrow">Warehouse &amp; Month Profit Balance</span>
            <h2>
              Net Profit: {money(data?.metrics?.monthNetProfit)} · Stock Value: {money(data?.metrics?.warehouseStockValue)}
            </h2>
            <p>
              Gross profit {money(data?.metrics?.monthGrossProfit)} minus rent ({money(data?.metrics?.monthWarehouseRent)})
              &amp; expenses ({money(data?.metrics?.monthExpenses)}) · {data?.metrics?.slowMovingCount || 0} slow-moving (30d+)
            </p>
          </div>
          <div className="command-actions">
            <Link to="/expenses">Expenses &amp; Rent</Link>
            <Link to="/inventory">Warehouse Stock</Link>
            <Link to="/reports">Profit Balance</Link>
          </div>
        </section>
      ) : null}

      <section className={`command-strip${hasModal ? ' print-hidden' : ''}`} aria-label="Today focus">
        <div>
          <span className="detail-eyebrow">Today focus</span>
          <h2>{topDueCustomers.length ? 'Follow up high-value customer dues' : 'Keep the books moving'}</h2>
          <p>
            {topDueCustomers.length
              ? `${topDueCustomers.length} customer${topDueCustomers.length === 1 ? '' : 's'} in the priority queue with ${money(urgentDueTotal)} outstanding.`
              : 'No priority customer dues are waiting. Create bills, collect payments, or record stock purchases.'}
          </p>
        </div>
        <div className="command-actions">
          <Link to="/customers">
            <UserPlus size={18} />
            Customers
          </Link>
          <Link to="/bill-history">
            <ReceiptIndianRupee size={18} />
            Bills
          </Link>
          <Link to="/reports">
            <TrendingUp size={18} />
            Reports
          </Link>
          <Link className={topDueCustomers.length ? 'danger-link' : ''} to="/dues">
            <AlertTriangle size={18} />
            Dues
          </Link>
        </div>
      </section>

      <div className={`dashboard-cover-charts${hasModal ? ' print-hidden' : ''}`}>
        <section className="workspace-panel chart-panel chart-panel-featured">
          <div className="table-header-row">
            <div>
              <h2>7-Day Business Pulse</h2>
              <p className="table-subtext">
                {trendMode === 'sales-purchases'
                  ? `7d Sales: ${money(trendTotals.sales)} · 7d Purchases: ${money(trendTotals.purchases)}`
                  : `7d Sales: ${money(trendTotals.sales)} · 7d Collected: ${money(trendTotals.paid)}`}
              </p>
            </div>
            {isOwner ? (
              <div className="slip-mode-toggle" role="group" aria-label="7-day chart mode">
                <button
                  className={trendMode === 'sales-collection' ? 'slip-mode-btn active' : 'slip-mode-btn'}
                  type="button"
                  onClick={() => setTrendMode('sales-collection')}
                >
                  Sales &amp; Collection
                </button>
                <button
                  className={trendMode === 'sales-purchases' ? 'slip-mode-btn active' : 'slip-mode-btn'}
                  type="button"
                  onClick={() => setTrendMode('sales-purchases')}
                >
                  Sales vs Purchases
                </button>
              </div>
            ) : null}
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : salesTrend.every((item) => item.total === 0 && item.paid === 0 && item.purchases === 0) ? (
            <ChartEmpty>No sales, collections, or purchases in the last 7 days.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-featured">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <CashflowTrendChart data={salesTrend} mode={trendMode} />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>{effectiveSplitMode === 'methods' ? "Today's Collections" : 'Receivable vs Payable'}</h2>
              <p className="table-subtext">
                {effectiveSplitMode === 'methods' ? 'By payment method' : 'Current ledger split'}
              </p>
            </div>
            <div className="slip-mode-toggle" role="group" aria-label="Split chart mode">
              <button
                className={effectiveSplitMode === 'methods' ? 'slip-mode-btn active' : 'slip-mode-btn'}
                type="button"
                onClick={() => setSplitMode('methods')}
              >
                Methods
              </button>
              <button
                className={effectiveSplitMode === 'balances' ? 'slip-mode-btn active' : 'slip-mode-btn'}
                type="button"
                onClick={() => setSplitMode('balances')}
              >
                Dues
              </button>
            </div>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : activeDonutData.length === 0 ? (
            <ChartEmpty>
              {effectiveSplitMode === 'methods' ? 'No payments received today.' : 'All receivable and payable balances are clear.'}
            </ChartEmpty>
          ) : (
            <div className="dashboard-donut-wrap">
              <div className="chart-box chart-box-donut">
                <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                  <SplitDonutChart data={activeDonutData} />
                </React.Suspense>
                <div className="dashboard-donut-center">
                  <span>{effectiveSplitMode === 'methods' ? 'Today' : 'Total'}</span>
                  <strong>{compactMoney(activeDonutTotal)}</strong>
                </div>
              </div>
              <div className="dashboard-donut-legend">
                {activeDonutData.map((entry) => (
                  <div className="dashboard-legend-row" key={entry.name}>
                    <span>
                      <i style={{ background: entry.color }} aria-hidden="true" />
                      {entry.name}
                    </span>
                    <strong>{money(entry.value)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Top Customer Dues</h2>
              <p className="table-subtext">Highest pending balances</p>
            </div>
            <Link className="text-link" to="/dues">
              Follow up
            </Link>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : topDueCustomers.length === 0 ? (
            <ChartEmpty>No customer dues pending.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-medium">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <TopDueChart data={topDueCustomers} />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <div>
              <h2>Stock vs Low Threshold</h2>
              <p className="table-subtext">Cartons ready vs reorder level</p>
            </div>
            <Link className="text-link" to="/inventory">
              Restock
            </Link>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : stockRisk.length === 0 ? (
            <ChartEmpty>All active products are above threshold.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-medium">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <StockThresholdChart data={stockRisk} />
              </React.Suspense>
            </div>
          )}
        </section>
      </div>

      <div className={`dashboard-feeds-grid${hasModal ? ' print-hidden' : ''}`}>
        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Recent bills</h2>
            <Link className="text-link" to="/bill-history">
              View all
            </Link>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading bills...</p>
          ) : !data?.recentBills?.length ? (
            <div className="empty-state">
              <strong>No bills yet</strong>
              <p>Saved bills will appear here.</p>
            </div>
          ) : (
            <div className="compact-list">
              {data.recentBills.map((bill) => (
                <button
                  className="compact-list-item compact-list-button"
                  key={bill.id}
                  type="button"
                  onClick={() => openBillModal(bill.id)}
                >
                  <div>
                    <strong>{bill.billNumber}</strong>
                    <span>{bill.customerNameSnapshot}</span>
                  </div>
                  <div className="align-right">
                    <strong>{money(bill.total)}</strong>
                    <span className={bill.dueAmount > 0 ? 'amount-due' : ''}>
                      {bill.status === 'cancelled'
                        ? 'Cancelled'
                        : bill.dueAmount > 0
                          ? `Due ${money(bill.dueAmount)}`
                          : 'Paid'}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Recent payments</h2>
            <Link className="text-link" to="/payments">
              View all
            </Link>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading payments...</p>
          ) : !data?.recentPayments?.length ? (
            <div className="empty-state">
              <strong>No payments yet</strong>
              <p>Recorded payments will appear here.</p>
            </div>
          ) : (
            <div className="compact-list">
              {data.recentPayments.map((payment) => (
                <div className="compact-list-item" key={payment.id}>
                  <div>
                    <strong>{payment.customerNameSnapshot}</strong>
                    <span className="text-capitalize">{payment.method}</span>
                  </div>
                  <div className="align-right">
                    <strong>{money(payment.amount)}</strong>
                    <span>{formatDate(payment.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {isOwner ? (
          <section className="workspace-panel">
            <div className="table-header-row">
              <h2>Recent purchases</h2>
              <Link className="text-link" to="/purchase-history">
                View all
              </Link>
            </div>

            {isLoading ? (
              <p className="empty-copy">Loading purchases...</p>
            ) : !data?.recentPurchases?.length ? (
              <div className="empty-state">
                <strong>No purchases yet</strong>
                <p>Recorded stock purchases will appear here.</p>
              </div>
            ) : (
              <div className="compact-list">
                {data.recentPurchases.map((purchase) => (
                  <button
                    className="compact-list-item compact-list-button"
                    key={purchase.id}
                    type="button"
                    onClick={() => openPurchaseModal(purchase.id)}
                  >
                    <div>
                      <strong>{purchase.purchaseNumber}</strong>
                      <span>{purchase.supplierNameSnapshot}</span>
                    </div>
                    <div className="align-right">
                      <strong>{money(purchase.total)}</strong>
                      <span className={purchase.dueAmount > 0 ? 'amount-due' : ''}>
                        {purchase.status === 'cancelled'
                          ? 'Cancelled'
                          : purchase.dueAmount > 0
                            ? `Due ${money(purchase.dueAmount)}`
                            : 'Paid'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : null}

        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Low-stock alerts</h2>
            <Link className="text-link" to="/inventory">
              Restock
            </Link>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading stock...</p>
          ) : !data?.lowStockProducts?.length ? (
            <div className="empty-state">
              <strong>Stock looks fine</strong>
              <p>No active products are under their threshold.</p>
            </div>
          ) : (
            <div className="compact-list">
              {data.lowStockProducts.map((product) => (
                <div className="compact-list-item" key={product.id}>
                  <div>
                    <strong>{product.displayName}</strong>
                    <span>Threshold {product.lowStockThreshold}</span>
                  </div>
                  <div className="align-right">
                    <strong className="amount-due">{product.currentStock}</strong>
                    <span>in stock</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <BillDetailModal bill={selectedBill} onClose={() => setSelectedBill(null)} />
      <PurchaseDetailModal
        purchase={selectedPurchase}
        companyName={companyName}
        onClose={() => setSelectedPurchase(null)}
      />
    </section>
  );
}

export default Dashboard;
