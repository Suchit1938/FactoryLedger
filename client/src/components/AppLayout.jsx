import React from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ClipboardList,
  Download,
  FileClock,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  PackagePlus,
  Plus,
  Settings,
  Sun,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import useEscapeKey from '../hooks/useEscapeKey';
import { useInstallPrompt } from '../utils/pwa';

const salesItems = [
  { to: '/new-bill', label: 'New Bill', icon: FilePlus2 },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/bill-history', label: 'Bill History', icon: FileClock },
  { to: '/payments', label: 'Payments In', icon: Wallet },
  { to: '/dues', label: 'Customer Dues', icon: AlertCircle },
];

const purchaseItems = [
  { to: '/new-purchase', label: 'New Purchase', icon: PackagePlus },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/purchase-history', label: 'Purchase History', icon: ClipboardList },
  { to: '/supplier-payments', label: 'Payments Out', icon: Wallet },
  { to: '/supplier-dues', label: 'Supplier Dues', icon: AlertCircle },
];

const accountItems = [
  { to: '/expenses', label: 'Expenses & Rent', icon: Building2, ownerOnly: true },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings, ownerOnly: true },
];

const salesRoutes = new Set(salesItems.map((item) => item.to));
const purchaseRoutes = new Set(purchaseItems.map((item) => item.to));
const accountRoutes = new Set(accountItems.map((item) => item.to));

function AppLayout() {
  const { logout, user } = useAuth();
  const { canInstall, promptInstall } = useInstallPrompt();
  const isOwner = (user?.role || 'owner') === 'owner';
  const location = useLocation();
  const headerRef = React.useRef(null);
  const closeTimerRef = React.useRef(null);
  const hoverOpenedRef = React.useRef('');

  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [openDropdown, setOpenDropdown] = React.useState('');
  const [isScrolled, setIsScrolled] = React.useState(() =>
    typeof window !== 'undefined' ? window.scrollY > 8 : false
  );
  const [theme, setTheme] = React.useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  });

  useEscapeKey(() => {
    setOpenDropdown('');
    setMobileMenuOpen(false);
  }, Boolean(openDropdown || mobileMenuOpen));

  React.useEffect(() => {
    setMobileMenuOpen(false);
    setOpenDropdown('');
    hoverOpenedRef.current = '';
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, [location.pathname]);

  React.useEffect(() => () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
    }
  }, []);

  React.useEffect(() => {
    document.body.classList.toggle('dark-theme', theme === 'dark');
    localStorage.setItem('theme', theme);
  }, [theme]);

  React.useEffect(() => {
    function handleOutsideClick(event) {
      if (headerRef.current && !headerRef.current.contains(event.target)) {
        setOpenDropdown('');
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  React.useEffect(() => {
    function handleScroll() {
      setIsScrolled(window.scrollY > 8);
    }

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleTheme = () => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  };

  function clearCloseTimer() {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  function handleDropdownMouseEnter(menuId) {
    clearCloseTimer();
    if (openDropdown !== menuId) {
      hoverOpenedRef.current = menuId;
      setOpenDropdown(menuId);
    }
  }

  function handleDropdownMouseLeave(menuId) {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      hoverOpenedRef.current = '';
      setOpenDropdown((current) => (current === menuId ? '' : current));
    }, 130);
  }

  function toggleDropdown(menuId) {
    clearCloseTimer();
    if (openDropdown === menuId && hoverOpenedRef.current === menuId) {
      hoverOpenedRef.current = '';
      return;
    }
    hoverOpenedRef.current = '';
    setOpenDropdown((current) => (current === menuId ? '' : menuId));
  }

  const visibleAccountItems = React.useMemo(
    () => accountItems.filter((item) => isOwner || !item.ownerOnly),
    [isOwner]
  );

  const dropdownMenus = React.useMemo(
    () => [
      {
        id: 'sales',
        label: 'Sales',
        isActive: salesRoutes.has(location.pathname),
        items: salesItems,
      },
      ...(isOwner
        ? [
            {
              id: 'purchases',
              label: 'Purchases',
              isActive: purchaseRoutes.has(location.pathname),
              items: purchaseItems,
            },
          ]
        : []),
      ...(isOwner
        ? [
            {
              id: 'accounts',
              label: 'Accounts',
              isActive: accountRoutes.has(location.pathname),
              items: visibleAccountItems,
            },
          ]
        : []),
    ],
    [isOwner, location.pathname, visibleAccountItems]
  );

  const mobileSections = React.useMemo(
    () => [
      {
        id: 'overview',
        label: 'Overview',
        items: [
          { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
          { to: '/daily-register', label: 'Daily Register', icon: BookOpen },
          { to: '/inventory', label: 'Stock / Inventory', icon: Package },
        ],
      },
      { id: 'sales', label: 'Sales & Billing', items: salesItems },
      ...(isOwner ? [{ id: 'purchases', label: 'Purchases & Suppliers', items: purchaseItems }] : []),
      { id: 'accounts', label: 'Factory & Accounts', items: visibleAccountItems },
    ],
    [isOwner, visibleAccountItems]
  );

  const userName = user?.name || (isOwner ? 'Owner' : 'Staff');
  const userInitial = userName.trim().charAt(0).toUpperCase() || 'F';

  return (
    <div className="app-shell">
      <header
        className={`topbar${isScrolled ? ' is-scrolled' : ''}`}
        ref={headerRef}
        aria-label="Primary navigation"
      >
        <div className="topbar-inner">
          <div className="topbar-left">
            <Link className="brand" to="/dashboard" title="FactoryLedger Dashboard">
              <span className="brand-mark">
                <img alt="FactoryLedger logo" src="/factoryledger-logo.png" />
              </span>
              <div className="brand-copy">
                <strong>FactoryLedger</strong>
                <small>{isOwner ? 'Owner Console' : 'Staff Console'}</small>
              </div>
            </Link>
          </div>

          <nav className="topbar-nav" aria-label="Desktop navigation">
            <NavLink className="topbar-link" to="/dashboard">
              <LayoutDashboard size={16} aria-hidden="true" />
              <span>Dashboard</span>
            </NavLink>

            <NavLink className="topbar-link" to="/daily-register">
              <BookOpen size={16} aria-hidden="true" />
              <span>Daily Register</span>
            </NavLink>

            {dropdownMenus.map((menu) => {
              const isOpen = openDropdown === menu.id;
              return (
                <div
                  className="topbar-dropdown"
                  key={menu.id}
                  onMouseEnter={() => handleDropdownMouseEnter(menu.id)}
                  onMouseLeave={() => handleDropdownMouseLeave(menu.id)}
                >
                  <button
                    type="button"
                    className={`topbar-link topbar-dropdown-trigger${menu.isActive ? ' active' : ''}`}
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => toggleDropdown(menu.id)}
                  >
                    <span>{menu.label}</span>
                    <ChevronDown className="topbar-chevron" size={15} aria-hidden="true" />
                  </button>

                  {isOpen ? (
                    <div className="topbar-dropdown-menu" role="menu" aria-label={`${menu.label} menu`}>
                      {menu.items.map((item, itemIndex) => {
                        const Icon = item.icon;
                        return (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            role="menuitem"
                            className="topbar-dropdown-item"
                            style={{ '--item-index': itemIndex }}
                            onClick={() => {
                              clearCloseTimer();
                              hoverOpenedRef.current = '';
                              setOpenDropdown('');
                            }}
                          >
                            <Icon size={16} aria-hidden="true" />
                            <span>{item.label}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}

            <NavLink className="topbar-link" to="/inventory">
              <Package size={16} aria-hidden="true" />
              <span>Stock</span>
            </NavLink>

            {!isOwner ? (
              <NavLink className="topbar-link" to="/reports">
                <BarChart3 size={16} aria-hidden="true" />
                <span>Reports</span>
              </NavLink>
            ) : null}
          </nav>

          <div className="topbar-right">
            <Link className="topbar-quick-cta" to="/new-bill">
              <Plus size={16} strokeWidth={2.5} aria-hidden="true" />
              <span>New Bill</span>
            </Link>

            {canInstall ? (
              <button
                type="button"
                className="pwa-install-btn"
                onClick={promptInstall}
                aria-label="Install FactoryLedger app"
                title="Install FactoryLedger app"
              >
                <Download size={15} aria-hidden="true" />
                <span>Install</span>
              </button>
            ) : null}

            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            <div className="topbar-user-group">
              <div className="sidebar-user-chip" title={`${userName} (${isOwner ? 'Owner' : 'Staff'})`}>
                <span className="sidebar-user-avatar" aria-hidden="true">
                  {userInitial}
                </span>
                <div className="sidebar-user-meta">
                  <strong>{userName}</strong>
                  <span>{isOwner ? 'Owner' : 'Staff'}</span>
                </div>
              </div>
              <button
                className="topbar-logout-btn btn-with-icon"
                type="button"
                onClick={logout}
                title="Logout"
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>

            <button
              type="button"
              className="mobile-menu-btn"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
              <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
            </button>
          </div>
        </div>

        {mobileMenuOpen ? (
          <div className="topbar-mobile-drawer">
            <nav className="topbar-mobile-sections" aria-label="Mobile navigation">
              {mobileSections.map((section) => (
                <div className="topbar-mobile-group" key={section.id}>
                  <div className="sidebar-group-heading">{section.label}</div>
                  <div className="topbar-mobile-grid">
                    {section.items.map((item, itemIndex) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          className="topbar-mobile-link"
                          style={{ '--item-index': itemIndex }}
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          <Icon size={16} aria-hidden="true" />
                          <span>{item.label}</span>
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>

            <div className="topbar-mobile-footer">
              <div className="sidebar-user-chip">
                <span className="sidebar-user-avatar" aria-hidden="true">
                  {userInitial}
                </span>
                <div className="sidebar-user-meta">
                  <strong>{userName}</strong>
                  <span>{isOwner ? 'Owner' : 'Staff'}</span>
                </div>
              </div>
              <button className="topbar-logout-btn btn-with-icon" type="button" onClick={logout}>
                <LogOut size={15} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        ) : null}
      </header>

      <main className="main-panel">
        <Outlet />
      </main>
    </div>
  );
}

export default AppLayout;
