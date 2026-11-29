import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import LoginPage from './pages/LoginPage';
import AuroraBackground from './components/background/AuroraBackground';
import { AuthProvider, useAuth } from './providers/AuthProvider';
import { GlassSkeleton } from './components/glass/Glass';

/* Modules are code-split so the executive dashboard paints first. */
const Inventory = lazy(() => import('./pages/Inventory'));
const Movements = lazy(() => import('./pages/Movements'));
const Warehouses = lazy(() => import('./pages/Warehouses'));
const Customers = lazy(() => import('./pages/Customers'));

const PointOfSale = lazy(() => import('./pages/PointOfSale'));
const Purchases = lazy(() => import('./pages/Purchases'));
const Suppliers = lazy(() => import('./pages/Suppliers'));
const Batches = lazy(() => import('./pages/Batches'));
const Returns = lazy(() => import('./pages/Returns'));
const ManufacturingApp = lazy(() => import('./pages/ManufacturingApp'));
const Expenses = lazy(() => import('./pages/Expenses'));
const GstCompliance = lazy(() => import('./pages/GstCompliance'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));

const Workspace = lazy(() => import('./pages/Workspace'));

function RouteFallback() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading module">
      <GlassSkeleton rows={1} height={64} />
      <GlassSkeleton rows={2} height={168} />
    </div>
  );
}

function SessionLoading() {
  return (
    <div className="auth-screen">
      <AuroraBackground />
      <div className="auth-loading" role="status" aria-live="polite">
        <div className="rail-mark" aria-hidden="true">
          E
        </div>
        <span>Verifying your session…</span>
      </div>
    </div>
  );
}

function NoInventoryAccess() {
  const { user, logout } = useAuth();
  return (
    <div className="auth-screen">
      <AuroraBackground />
      <div className="auth-shell">
        <section className="auth-card glass-panel" aria-labelledby="access-denied-title">
          <p className="auth-kicker">Access restricted</p>
          <h1 id="access-denied-title" className="auth-title">
            Inventory access is off
          </h1>
          <p className="auth-sub">
            {user?.full_name || 'This account'} is signed in, but an administrator has not enabled Inventory access for it.
          </p>
          <button type="button" className="btn primary" onClick={() => void logout()}>
            Sign out
          </button>
        </section>
      </div>
    </div>
  );
}

function AuthenticatedApp() {
  const { user, loading } = useAuth();

  if (loading) return <SessionLoading />;
  if (!user) return <LoginPage />;
  if (!user.app_inventory_access) return <NoInventoryAccess />;

  return (
    <Layout>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Core Business */}
          <Route path="/" element={<Dashboard />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/movements" element={<Movements />} />
          <Route path="/warehouses" element={<Warehouses />} />
          <Route path="/customers" element={<Customers />} />

          {/* Business Management */}
          <Route path="/pos" element={<PointOfSale />} />
          <Route path="/purchases" element={<Purchases />} />
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/batches" element={<Batches />} />
          <Route path="/returns" element={<Returns />} />
          <Route path="/manufacturing" element={<ManufacturingApp />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/gst" element={<GstCompliance />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />

          {/* Workspace */}
          <Route path="/workspace" element={<Workspace />} />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </ToastProvider>
  );
}