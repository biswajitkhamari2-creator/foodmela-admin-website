import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import ComingSoon from './pages/ComingSoon';

import AdminSplashLoader from './components/AdminSplashLoader';

function Protected({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading } = useAuth();
  if (loading) return <AdminSplashLoader message="Verifying secure administrator session..." />;
  if (!isAdmin) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

function AdminLayout() {
  const { adminName, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const now = useNow();

  // Press "/" anywhere to jump to global search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName ?? '';
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        document.getElementById('global-search-input')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const titles: Record<string, { title: string; subtitle: string }> = {
    '/': { title: 'Dashboard', subtitle: 'Real-time operations overview' },
    '/orders': { title: 'Orders', subtitle: 'Live customer orders' },
    '/archived-orders': { title: 'Archived Orders', subtitle: 'Historical order repository — safely preserved' },
    '/invoices': { title: 'Invoices', subtitle: 'Billing tracking — collected, pending, COD vs prepaid' },
    '/payments': { title: 'Payments', subtitle: 'Every gateway transaction — PhonePe / PayU / COD, no gateway login needed' },
    '/products': { title: 'Product Prices', subtitle: 'Dynamic pricing — updates the customer app on refresh' },
    '/categories': { title: 'Categories', subtitle: 'App sections — add pharma, travel, insurance with static or animated logos' },
    '/banners': { title: 'Festival Banners', subtitle: 'Home-screen campaigns — no app update needed' },
    '/homepage': { title: 'Homepage Builder', subtitle: 'Drag-free reorder, edit, preview & publish — live on customer app refresh' },
    '/promos': { title: 'Promo Codes', subtitle: 'Discount coupons — live on customer site instantly' },
    '/customers': { title: 'Customers', subtitle: 'Customer management' },
    '/partners': { title: 'Delivery Partners', subtitle: 'Partner management' },
    '/approvals': { title: 'Pending Approvals', subtitle: 'New delivery partners awaiting review' },
    '/earnings': { title: 'Earnings', subtitle: 'Delivery earnings — credited only after successful delivery' },
    '/withdrawals': { title: 'Withdrawals', subtitle: 'Rider payout requests — approve after paying' },
    '/analytics': { title: 'Analytics', subtitle: 'Performance insights' },
    '/calls': { title: 'Call Recordings', subtitle: 'Customer ↔ rider VoIP captures — numbers stay hidden' },
    '/reviews': { title: 'Reviews', subtitle: 'Live customer ratings for riders & food' },
    '/wallet': { title: 'Wallet', subtitle: 'Customer balances, ledger & adjustments' },
    '/logs': { title: 'Admin Audit Logs', subtitle: 'All administrative actions — immutable record' },
    '/settings': { title: 'Settings', subtitle: 'Maintenance mode — site ON/OFF without deploy' },
  };

  const current = titles[location.pathname] ?? (location.pathname.startsWith('/orders/') ? { title: 'Order Details', subtitle: 'Complete order information' } : { title: 'Admin', subtitle: '' });

  return (
    <div className="admin-layout">
      <div className={`sidebar-wrap ${mobileOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}>
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} onLogout={logout} adminName={adminName} />
      </div>
      {mobileOpen && <div className="sidebar-overlay" onClick={() => setMobileOpen(false)} />}
      <div className="main-wrap">
        <div className="topbar">
          <div className="topbar-left">
            <button className="menu-btn" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Toggle menu">☰</button>
            <div className="topbar-heading">
              <div className="topbar-title-row">
                <h1 className="topbar-title">{current.title}</h1>
                <span className="topbar-env-pill">Console</span>
              </div>
              <p className="topbar-subtitle">{current.subtitle}</p>
            </div>
          </div>
          <div className="topbar-right">
            <div className="global-search">
              <span className="search-icon">🔍</span>
              <input
                id="global-search-input"
                placeholder="Search orders, name or phone"
                value={globalSearch}
                onChange={(e) => { setGlobalSearch(e.target.value); if (location.pathname !== '/orders') navigate('/orders'); }}
              />
              {globalSearch ? (
                <button className="search-clear" onClick={() => setGlobalSearch('')} title="Clear search">✕</button>
              ) : (
                <kbd className="search-hint">⌘K</kbd>
              )}
            </div>
            <div className="topbar-clock" title={now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}>
              <span className="clock-icon">🕒</span>
              <span>{now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}</span>
            </div>
            <div className="live-badge">
              <span className="live-dot-sm" />
              <span>LIVE</span>
            </div>
          </div>
        </div>
        <div className="content">
          <div key={location.pathname} className="page-enter">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/orders" element={<Orders globalSearch={globalSearch} />} />
            <Route path="*" element={<ComingSoon />} />
          </Routes>
          </div>
        </div>
      </div>
    </div>
  );
}

// Detect whether the app is hosted under /admin or root /
const getBasename = () => {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')) {
    return '/admin';
  }
  return undefined;
};

export default function App() {
  return (
    <BrowserRouter basename={getBasename()}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginWrapper />} />
          <Route path="/*" element={<Protected><AdminLayout /></Protected>} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

function LoginWrapper() {
  const { isAdmin, loading } = useAuth();
  if (loading) return <AdminSplashLoader message="Connecting to Food Mela Cloud..." />;
  if (isAdmin) return <Navigate to="/" replace />;
  return <Login />;
}
