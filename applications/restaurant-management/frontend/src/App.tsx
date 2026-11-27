import { useState, useEffect } from 'react';
import { Router, Route, Routes } from './router';
import { Layout } from './layouts/Layout';
import { Dashboard } from './pages/Dashboard';
import { Organizations } from './pages/Organizations';
import { Branches } from './pages/Branches';
import { Menu } from './pages/Menu';
import { Orders } from './pages/Orders';
import { Kitchen } from './pages/Kitchen';
import { Inventory } from './pages/Inventory';
import { Customers } from './pages/Customers';
import { Loyalty } from './pages/Loyalty';
import { Reservations } from './pages/Reservations';
import { Staff } from './pages/Staff';
import { Shifts } from './pages/Shifts';
import { Expenses } from './pages/Expenses';
import { Reports } from './pages/Reports';
import { Subscription } from './pages/Subscription';
import { Settings } from './pages/Settings';
import { PublicOrdering } from './pages/PublicOrdering';
import { POS } from './pages/POS';
import { Tables } from './pages/Tables';
import { Purchasing } from './pages/Purchasing';
import { Taxes } from './pages/Taxes';
import { NotFound } from './pages/NotFound';

export function App() {
  const [mounted, setMounted] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    setMounted(true);
    const root = document.documentElement;
    root.classList.remove('dark');
    root.classList.add('light');
    window.localStorage.setItem('esenziat-theme', 'light');
  }, []);

  if (!mounted) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="text-2xl font-medium tracking-tight text-[var(--color-essenziat-accent)]">ESSENZIAT</div>
          <div className="mt-2 text-sm text-[var(--color-esenziat-text-muted)]">RESTAURANT OS</div>
          <div className="mt-4 h-1 w-16 bg-[var(--color-essenziat-accent)] rounded-full animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <Router>
      <div className="app-shell" data-theme="light">
        <Layout
          sidebarOpen={sidebarOpen}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
        >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/pos" element={<POS />} />
            <Route path="/tables" element={<Tables />} />
            <Route path="/purchasing" element={<Purchasing />} />
            <Route path="/taxes" element={<Taxes />} />
            <Route path="/organizations" element={<Organizations />} />
            <Route path="/branches" element={<Branches />} />
            <Route path="/menu" element={<Menu />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/kitchen" element={<Kitchen />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/customers" element={<Customers />} />
            <Route path="/loyalty" element={<Loyalty />} />
            <Route path="/reservations" element={<Reservations />} />
            <Route path="/staff" element={<Staff />} />
            <Route path="/shifts" element={<Shifts />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/subscription" element={<Subscription />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/public-ordering" element={<PublicOrdering />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Layout>
      </div>
    </Router>
  );
}
