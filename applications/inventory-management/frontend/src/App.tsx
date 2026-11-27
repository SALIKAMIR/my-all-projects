import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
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

const Workspace = lazy(() => import('./pages/Workspace'));
const Projects = lazy(() => import('./pages/Projects'));
const Knowledge = lazy(() => import('./pages/Knowledge'));
const ServiceDesk = lazy(() => import('./pages/ServiceDesk'));
const InnovationLab = lazy(() => import('./pages/InnovationLab'));
const Contracts = lazy(() => import('./pages/Contracts'));
const BusinessCalendar = lazy(() => import('./pages/BusinessCalendar'));
const MarketObservatory = lazy(() => import('./pages/MarketObservatory'));
const SimulationStudio = lazy(() => import('./pages/SimulationStudio'));
const IntegrationHub = lazy(() => import('./pages/IntegrationHub'));

const AutomationApp = lazy(() => import('./pages/AutomationApp'));
const EcosystemHub = lazy(() => import('./pages/EcosystemHub'));
const CompanyOrganization = lazy(() => import('./pages/CompanyOrganization'));
const Settings = lazy(() => import('./pages/Settings'));

function RouteFallback() {
  return (
    <div className="page" aria-busy="true" aria-label="Loading module">
      <GlassSkeleton rows={1} height={64} />
      <GlassSkeleton rows={2} height={168} />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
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

            {/* Workspace & Growth */}
            <Route path="/workspace" element={<Workspace />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/knowledge" element={<Knowledge />} />
            <Route path="/servicedesk" element={<ServiceDesk />} />
            <Route path="/innovation" element={<InnovationLab />} />
            <Route path="/contracts" element={<Contracts />} />
            <Route path="/calendar" element={<BusinessCalendar />} />
            <Route path="/market" element={<MarketObservatory />} />
            <Route path="/simulation" element={<SimulationStudio />} />
            <Route path="/integrations" element={<IntegrationHub />} />

            {/* Platform & Governance */}
            <Route path="/automation" element={<AutomationApp />} />
            <Route path="/ecosystem" element={<EcosystemHub />} />
            <Route path="/organization" element={<CompanyOrganization />} />
            <Route path="/settings" element={<Settings />} />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
    </ToastProvider>
  );
}
