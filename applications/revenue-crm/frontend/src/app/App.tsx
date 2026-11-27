import { Suspense, lazy } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'

import { Shell } from './components/Shell'
import { Skeleton, ToastProvider } from './components/ui'

// Core Initial View
import { Overview } from './pages/Overview'
import { QuotationsPage, ProposalsPage, SalesOrdersPage, ProductsPage } from './pages/SalesOperations'

// Code-Split Chunks with React.lazy
const Leads = lazy(() => import('./pages/Leads').then((m) => ({ default: m.Leads })))
const Deals = lazy(() => import('./pages/Deals').then((m) => ({ default: m.Deals })))
const Contacts = lazy(() => import('./pages/Contacts').then((m) => ({ default: m.Contacts })))
const ContactDetail = lazy(() => import('./pages/ContactDetail').then((m) => ({ default: m.ContactDetail })))
const Companies = lazy(() => import('./pages/Companies').then((m) => ({ default: m.Companies })))
const CompanyDetail = lazy(() => import('./pages/CompanyDetail').then((m) => ({ default: m.CompanyDetail })))
const Tasks = lazy(() => import('./pages/Tasks').then((m) => ({ default: m.Tasks })))
const InvoicesPage = lazy(() => import('./pages/InvoicesPage').then((m) => ({ default: m.InvoicesPage })))
const PaymentsPage = lazy(() => import('./pages/PaymentsPage').then((m) => ({ default: m.PaymentsPage })))
const ForecastPage = lazy(() => import('./pages/ForecastPage').then((m) => ({ default: m.ForecastPage })))
const ReportsPage = lazy(() => import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const TeamPage = lazy(() => import('./pages/EnterprisePages').then((m) => ({ default: m.TeamPage })))
const AutomationPage = lazy(() => import('./pages/EnterprisePages').then((m) => ({ default: m.AutomationPage })))
const AuditLogsPage = lazy(() => import('./pages/EnterprisePages').then((m) => ({ default: m.AuditLogsPage })))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })))
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })))

function PageLoadingFallback() {
  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto animate-pulse">
      <div className="flex items-center justify-between">
        <Skeleton className="h-9 w-64 rounded-lg bg-[var(--surface-raised)]" />
        <Skeleton className="h-9 w-32 rounded-lg bg-[var(--surface-raised)]" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Skeleton className="h-28 rounded-xl bg-[var(--surface-raised)]" />
        <Skeleton className="h-28 rounded-xl bg-[var(--surface-raised)]" />
        <Skeleton className="h-28 rounded-xl bg-[var(--surface-raised)]" />
        <Skeleton className="h-28 rounded-xl bg-[var(--surface-raised)]" />
      </div>
      <Skeleton className="h-80 rounded-xl bg-[var(--surface-raised)]" />
    </div>
  )
}

const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
})

export function App() {
  return (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Shell />}>
              {/* REVENUE */}
              <Route index element={<Overview />} />
              <Route
                path="leads"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <Leads />
                  </Suspense>
                }
              />
              <Route
                path="deals"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <Deals />
                  </Suspense>
                }
              />
              <Route
                path="forecast"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <ForecastPage />
                  </Suspense>
                }
              />

              {/* CUSTOMERS */}
              <Route
                path="contacts"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <Contacts />
                  </Suspense>
                }
              />
              <Route
                path="contacts/:id"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <ContactDetail />
                  </Suspense>
                }
              />
              <Route
                path="companies"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <Companies />
                  </Suspense>
                }
              />
              <Route
                path="companies/:id"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <CompanyDetail />
                  </Suspense>
                }
              />

              {/* SALES & COMMERCE (LEAD-TO-CASH LIFECYCLE) */}
              <Route path="products" element={<ProductsPage />} />
              <Route path="quotations" element={<QuotationsPage />} />
              <Route path="proposals" element={<ProposalsPage />} />
              <Route path="sales-orders" element={<SalesOrdersPage />} />
              <Route
                path="invoices"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <InvoicesPage />
                  </Suspense>
                }
              />
              <Route
                path="payments"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <PaymentsPage />
                  </Suspense>
                }
              />

              {/* PRODUCTIVITY */}
              <Route
                path="tasks"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <Tasks />
                  </Suspense>
                }
              />

              {/* MANAGEMENT & OPS */}
              <Route
                path="team"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <TeamPage />
                  </Suspense>
                }
              />
              <Route
                path="reports"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <ReportsPage />
                  </Suspense>
                }
              />
              <Route
                path="automation"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <AutomationPage />
                  </Suspense>
                }
              />
              <Route
                path="audit-logs"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <AuditLogsPage />
                  </Suspense>
                }
              />
              <Route
                path="notifications"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <NotificationsPage />
                  </Suspense>
                }
              />
              <Route
                path="settings"
                element={
                  <Suspense fallback={<PageLoadingFallback />}>
                    <Settings />
                  </Suspense>
                }
              />

              {/* Catch-all redirect to Revenue Overview */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </QueryClientProvider>
  )
}
