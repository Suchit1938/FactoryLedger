import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Building2,
  ClipboardList,
  FileClock,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PackagePlus,
  Settings,
  Sun,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const salesNavigation = [
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/new-bill', label: 'New Bill', icon: FilePlus2 },
  { to: '/bill-history', label: 'Bill History', icon: FileClock },
  { to: '/payments', label: 'Payments In', icon: Wallet },
  { to: '/dues', label: 'Customer Dues', icon: AlertCircle },
];

const purchaseNavigation = [
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/new-purchase', label: 'New Purchase', icon: PackagePlus },
  { to: '/purchase-history', label: 'Purchase History', icon: ClipboardList },
  { to: '/supplier-payments', label: 'Payments Out', icon: Wallet },
  { to: '/supplier-dues', label: 'Supplier Dues', icon: AlertCircle },
];

const purchaseRoutes = new Set(purchaseNavigation.map((item) => item.to));
const salesRoutes = new Set(salesNavigation.map((item) => item.to));

function AppLayout() {
  const { logout, user } = useAuth();
  const isOwner = (user?.role || 'owner') === 'owner';
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [sidebarMode, setSidebarMode] = React.useState(() => {
    if (!isOwner) {
      return 'sales';
    }
    if (purchaseRoutes.has(location.pathname)) {
      return 'purchases';
    }
    return localStorage.getItem('sidebarMode') === 'purchases' ? 'purchases' : 'sales';
  });
  const [theme, setTheme] = React.useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  React.useEffect(() => {
    setMobileMenuOpen(false);
    if (purchaseRoutes.has(location.pathname)) {
      setSidebarMode('purchases');
      localStorage.setItem('sidebarMode', 'purchases');
    } else if (salesRoutes.has(location.pathname)) {
      setSidebarMode('sales');
      localStorage.setItem('sidebarMode', 'sales');
    }
  }, [location.pathname]);

  React.useEffect(() => {
    document.body.classList.toggle('dark-theme', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  };

  function switchSidebarMode(nextMode) {
    setSidebarMode(nextMode);
    localStorage.setItem('sidebarMode', nextMode);

    if (nextMode === 'purchases' && salesRoutes.has(location.pathname)) {
      navigate('/suppliers');
    } else if (nextMode === 'sales' && purchaseRoutes.has(location.pathname)) {
      navigate('/customers');
    }
  }

  const navigation = isOwner
    ? [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        ...(sidebarMode === 'purchases' ? purchaseNavigation : salesNavigation),
        { to: '/inventory', label: 'Stock / Inventory', icon: Package },
        { to: '/expenses', label: 'Expenses & Rent', icon: Building2 },
        { to: '/reports', label: 'Reports', icon: BarChart3 },
        { to: '/settings', label: 'Settings', icon: Settings },
      ]
    : [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
        ...salesNavigation,
        { to: '/inventory', label: 'Stock / Inventory', icon: Package },
        { to: '/reports', label: 'Reports', icon: BarChart3 },
      ];

  return (
    <div className="app-shell">
      <aside className={`sidebar${mobileMenuOpen ? ' is-open' : ''}`} aria-label="Primary navigation">
        <div className="sidebar-top-bar">
          <div className="brand">
            <span className="brand-mark">
              <img alt="FactoryLedger logo" src="/factoryledger-logo.png" />
            </span>
            <div>
              <strong>FactoryLedger</strong>
              <small>{isOwner ? 'Owner Console' : 'Staff Console'}</small>
            </div>
          </div>

          <div className="sidebar-mobile-controls">
            <button
              type="button"
              className="theme-toggle-btn mobile-theme-btn"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
            </button>
          </div>
        </div>

        <div className={`sidebar-drawer${mobileMenuOpen ? ' is-open' : ''}`}>
          {isOwner ? (
            <div className="sidebar-mode-switch" role="tablist" aria-label="Workspace mode">
              <button
                type="button"
                role="tab"
                aria-selected={sidebarMode === 'sales'}
                className={sidebarMode === 'sales' ? 'active' : ''}
                onClick={() => switchSidebarMode('sales')}
              >
                Sales
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sidebarMode === 'purchases'}
                className={sidebarMode === 'purchases' ? 'active' : ''}
                onClick={() => switchSidebarMode('purchases')}
              >
                Purchases
              </button>
            </div>
          ) : null}

          <nav className="sidebar-nav">
            {navigation.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink key={item.to} to={item.to} onClick={() => setMobileMenuOpen(false)}>
                  <span aria-hidden="true">
                    <Icon size={18} strokeWidth={2.3} />
                  </span>
                  {item.label}
                </NavLink>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <div className="footer-top-row">
              <div>
                <span>Signed in as</span>
                <strong>{user?.name || 'Owner'}</strong>
              </div>
              <button
                type="button"
                className="theme-toggle-btn desktop-theme-btn"
                onClick={toggleTheme}
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
              </button>
            </div>
            <button className="btn-with-icon" type="button" onClick={logout}>
              <LogOut size={16} aria-hidden="true" />
              Logout
            </button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
