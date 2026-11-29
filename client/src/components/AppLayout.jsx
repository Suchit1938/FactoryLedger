import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  FileClock,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  Settings,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const navigation = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/new-bill', label: 'New Bill', icon: FilePlus2 },
  { to: '/bill-history', label: 'Bill History', icon: FileClock },
  { to: '/inventory', label: 'Stock / Inventory', icon: Package },
  { to: '/payments', label: 'Payments', icon: Wallet },
  { to: '/dues', label: 'Dues / Outstanding', icon: AlertCircle },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function AppLayout() {
  const { logout, user } = useAuth();
  const [theme, setTheme] = React.useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  React.useEffect(() => {
    document.body.classList.toggle('dark-theme', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  };

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div className="brand">
          <span className="brand-mark">
            <img alt="FactoryLedger logo" src="/factoryledger-logo.png" />
          </span>
          <div>
            <strong>FactoryLedger</strong>
            <small>Owner Console</small>
          </div>
        </div>

        <nav className="sidebar-nav">
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
            <NavLink key={item.to} to={item.to}>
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
              className="theme-toggle-btn"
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
      </aside>

      <main className="main-panel">
        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
