import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, FilePlus2, PackagePlus, ReceiptIndianRupee, UserPlus, WalletCards } from 'lucide-react';
import { reportApi } from '../services/api';
import { useToast } from '../components/ToastProvider.jsx';

function money(value) {
  return Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function compactMoney(value) {
  const number = Number(value || 0);

  if (number >= 10000000) {
    return `${(number / 10000000).toFixed(1)}Cr`;
  }

  if (number >= 100000) {
    return `${(number / 100000).toFixed(1)}L`;
  }

  if (number >= 1000) {
    return `${(number / 1000).toFixed(1)}k`;
  }

  return String(Math.round(number));
}

const chartColors = ['var(--primary)', '#4b6b88', 'var(--warning)', 'var(--danger)'];

function ChartEmpty({ children }) {
  return <div className="chart-fallback">{children}</div>;
}

const DailyBarChart = React.lazy(async () => {
  const { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } = await import('recharts');

  return {
    default: function Chart({ color, data, dataKey, name }) {
      const getThemeColor = (c) => {
        if (c === '#23705a') return 'var(--primary)';
        if (c === '#c2413a') return 'var(--danger)';
        return c;
      };
      const themeFillColor = getThemeColor(color);

      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} />
            <YAxis tickFormatter={compactMoney} tickLine={false} axisLine={false} width={44} />
            <Tooltip formatter={(value) => money(value)} />
            <Bar dataKey={dataKey} name={name} fill={themeFillColor} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      );
    },
  };
});

const DonutChart = React.lazy(async () => {
  const { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } = await import('recharts');

  return {
    default: function Chart({ data }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={48} nameKey="name" outerRadius={82} paddingAngle={3}>
              {data.map((entry, index) => (
                <Cell fill={chartColors[index % chartColors.length]} key={entry.name || entry.method} />
              ))}
            </Pie>
            <Tooltip formatter={(value) => money(value)} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      );
    },
  };
});

const TopDueChart = React.lazy(async () => {
  const { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } = await import('recharts');

  return {
    default: function Chart({ data }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: 8, bottom: 4 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" tickFormatter={compactMoney} tickLine={false} axisLine={false} />
            <YAxis dataKey="name" type="category" tickLine={false} axisLine={false} width={92} />
            <Tooltip formatter={(value) => money(value)} />
            <Bar dataKey="due" name="Due" fill="var(--danger)" radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      );
    },
  };
});

const StockRiskChart = React.lazy(async () => {
  const { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } = await import('recharts');

  return {
    default: function Chart({ data }) {
      return (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 18, left: 0, bottom: 4 }}>
            <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" hide />
            <YAxis tickLine={false} axisLine={false} width={36} />
            <Tooltip formatter={(value) => value} />
            <Bar dataKey="currentStock" name="Current stock" radius={[6, 6, 0, 0]}>
              {data.map((entry) => (
                <Cell
                  fill={entry.currentStock <= entry.threshold ? 'var(--danger)' : 'var(--primary)'}
                  key={entry.id}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      );
    },
  };
});

function Dashboard() {
  const toast = useToast();
  const [data, setData] = useState(null);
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
  }, []);

  const metrics = [
    { label: "Today's sales", value: money(data?.metrics.todaySales) },
    { label: 'Outstanding dues', value: money(data?.metrics.totalOutstanding) },
    { label: 'Low-stock alerts', value: data?.metrics.lowStockCount || 0 },
    { label: 'Recent bills', value: data?.metrics.recentBillCount || 0 },
  ];
  const salesTrend = data?.charts?.salesTrend || [];
  const paymentMethods = (data?.charts?.paymentMethods || [])
    .map((item) => ({ name: item.method, value: item.amount, payments: item.payments }))
    .filter((item) => item.value > 0);
  const topDueCustomers = data?.charts?.topDueCustomers || [];
  const stockRisk = data?.charts?.stockRisk || [];
  const urgentDueTotal = topDueCustomers.reduce((total, customer) => total + Number(customer.due || 0), 0);

  return (
    <section className="page">
      <header className="page-header dashboard-hero">
        <div>
          <span>Dashboard</span>
          <h1>Factory overview</h1>
          <p>Sales, collections, dues, and stock risks in one owner console.</p>
        </div>
        <div className="hero-actions" aria-label="Quick actions">
          <Link to="/new-bill">
            <FilePlus2 size={18} />
            New bill
          </Link>
          <Link to="/payments">
            <WalletCards size={18} />
            Payment
          </Link>
          <Link to="/inventory">
            <PackagePlus size={18} />
            Stock
          </Link>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      <div className="metric-grid">
        {metrics.map((metric) => (
          <article className="metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{isLoading ? '...' : metric.value}</strong>
          </article>
        ))}
      </div>

      <section className="command-strip" aria-label="Today focus">
        <div>
          <span className="detail-eyebrow">Today focus</span>
          <h2>{topDueCustomers.length ? 'Follow up high-value dues' : 'Keep the books moving'}</h2>
          <p>
            {topDueCustomers.length
              ? `${topDueCustomers.length} customer${topDueCustomers.length === 1 ? '' : 's'} need attention, with ${money(urgentDueTotal)} outstanding in the top list.`
              : 'No priority dues are waiting. Create bills, collect payments, or update stock from here.'}
          </p>
        </div>
        <div className="command-actions">
          <Link to="/customers">
            <UserPlus size={18} />
            Customer
          </Link>
          <Link to="/bill-history">
            <ReceiptIndianRupee size={18} />
            Bills
          </Link>
          <Link className={topDueCustomers.length ? 'danger-link' : ''} to="/dues">
            <AlertTriangle size={18} />
            Dues
          </Link>
        </div>
      </section>

      <div className="dashboard-chart-grid">
        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <h2>Daily sales</h2>
            <span>Billing amount</span>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : salesTrend.every((item) => item.total === 0) ? (
            <ChartEmpty>No sales in the last 7 days.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-small">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <DailyBarChart color="#23705a" data={salesTrend} dataKey="total" name="Sales" />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <h2>Daily collection</h2>
            <span>Payment received</span>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : salesTrend.every((item) => item.paid === 0) ? (
            <ChartEmpty>No collection in the last 7 days.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-small">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <DailyBarChart color="#4b6b88" data={salesTrend} dataKey="paid" name="Collection" />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <h2>Daily new due</h2>
            <span>Unpaid bill amount</span>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : salesTrend.every((item) => item.due === 0) ? (
            <ChartEmpty>No new due in the last 7 days.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-small">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <DailyBarChart color="#c2413a" data={salesTrend} dataKey="due" name="New due" />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <h2>Top dues</h2>
            <Link className="text-link" to="/dues">
              Follow up
            </Link>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : topDueCustomers.length === 0 ? (
            <ChartEmpty>No customer dues pending.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-small">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <TopDueChart data={topDueCustomers} />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <h2>Payment methods</h2>
            <span>Today collection</span>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : paymentMethods.length === 0 ? (
            <ChartEmpty>No payments received today.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-small">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <DonutChart data={paymentMethods} />
              </React.Suspense>
            </div>
          )}
        </section>

        <section className="workspace-panel chart-panel">
          <div className="table-header-row">
            <h2>Low-stock products</h2>
            <Link className="text-link" to="/inventory">
              Restock
            </Link>
          </div>

          {isLoading ? (
            <ChartEmpty>Loading chart...</ChartEmpty>
          ) : stockRisk.length === 0 ? (
            <ChartEmpty>No low-stock products.</ChartEmpty>
          ) : (
            <div className="chart-box chart-box-small">
              <React.Suspense fallback={<ChartEmpty>Loading chart...</ChartEmpty>}>
                <StockRiskChart data={stockRisk} />
              </React.Suspense>
            </div>
          )}
        </section>
      </div>

      <div className="dashboard-grid dashboard-grid-wide">
        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Recent bills</h2>
            <Link className="text-link" to="/bill-history">
              View all
            </Link>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading bills...</p>
          ) : data?.recentBills.length === 0 ? (
            <div className="empty-state">
              <strong>No bills yet</strong>
              <p>Saved bills will appear here.</p>
            </div>
          ) : (
            <div className="compact-list">
              {data?.recentBills.map((bill) => (
                <div className="compact-list-item" key={bill.id}>
                  <div>
                    <strong>{bill.billNumber}</strong>
                    <span>{bill.customerNameSnapshot}</span>
                  </div>
                  <div className="align-right">
                    <strong>{money(bill.total)}</strong>
                    <span className={bill.dueAmount > 0 ? 'amount-due' : ''}>Due {money(bill.dueAmount)}</span>
                  </div>
                </div>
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
          ) : data?.recentPayments.length === 0 ? (
            <div className="empty-state">
              <strong>No payments yet</strong>
              <p>Recorded payments will appear here.</p>
            </div>
          ) : (
            <div className="compact-list">
              {data?.recentPayments.map((payment) => (
                <div className="compact-list-item" key={payment.id}>
                  <div>
                    <strong>{payment.customerNameSnapshot}</strong>
                    <span className="text-capitalize">{payment.method}</span>
                  </div>
                  <div className="align-right">
                    <strong>{money(payment.amount)}</strong>
                    <span>{new Date(payment.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="workspace-panel">
          <div className="table-header-row">
            <h2>Low-stock alerts</h2>
            <Link className="text-link" to="/inventory">
              Restock
            </Link>
          </div>

          {isLoading ? (
            <p className="empty-copy">Loading stock...</p>
          ) : data?.lowStockProducts.length === 0 ? (
            <div className="empty-state">
              <strong>Stock looks fine</strong>
              <p>No active products are under their threshold.</p>
            </div>
          ) : (
            <div className="compact-list">
              {data?.lowStockProducts.map((product) => (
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
    </section>
  );
}

export default Dashboard;
