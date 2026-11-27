import { Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/store/auth';
import { AppShell } from '@/components/layout/AppShell';
import { Spinner } from '@/components/ui/primitives';
import { PlatinumDashboardPage } from '@/features/dashboard/PlatinumDashboardPage';
import { ProjectDashboardPage } from '@/features/dashboard/ProjectDashboardPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { StructurePage } from '@/features/structure/StructurePage';
import { RisksPage } from '@/features/risks/RisksPage';
import { CompliancePage } from '@/features/compliance/CompliancePage';
import { EquipmentPage } from '@/features/equipment/EquipmentPage';
import { SustainabilityPage } from '@/features/sustainability/SustainabilityPage';
import { ProjectDetailPage } from '@/features/projects/ProjectDetailPage';
import { SchedulePage } from '@/features/schedule/SchedulePage';
import { GanttPage } from '@/features/schedule/GanttPage';
import {
  BimPage,
  DesignStudioPage,
  DrawingStudioIndex,
  DrawingsPage,
  EngineeringLayout,
  LibraryPage,
  ModelRevisionsPage,
  ModelStudioPage,
  ModelerWorkspace,
  QuantitiesPage,
} from '@/engineering/workspace-entry';
import { BoqPage } from '@/features/boq/BoqPage';
import { BoqEditorPage } from '@/features/boq/BoqEditorPage';
import { TakeoffPage } from '@/features/takeoff/TakeoffPage';
import { SitePage } from '@/features/site/SitePage';
import { ProcurementPage } from '@/features/procurement/ProcurementPage';
import { InventoryPage } from '@/features/inventory/InventoryPage';
import { FinancePage } from '@/features/finance/FinancePage';
import { QualityPage } from '@/features/quality/QualityPage';
import { ApprovalsPage } from '@/features/approvals/ApprovalsPage';
import { MessagesPage } from '@/features/collaboration/MessagesPage';
import { DocumentsPage } from '@/features/documents/DocumentsPage';
import { WorkspacePage } from '@/features/workspace/WorkspacePage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { AutomationPage } from '@/features/automation/AutomationPage';
import { AssistantPage } from '@/features/ai/AssistantPage';
import { ClientPortalPage } from '@/features/portal/ClientPortalPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { ResourceWorkspace } from '@/features/resources/ResourceWorkspace';

function Studio({ children }: { children: React.ReactNode }) {
  return <EngineeringLayout>{children}</EngineeringLayout>;
}

// ViewerPage stays reachable for legacy deep links that built a 3D scene from
// stored drawing geometry; the route itself redirects to Model Studio.

function ResourceRoute() {
  const { key = '' } = useParams();
  return <ResourceWorkspace resourceKey={key} />;
}

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-24 text-center">
      <p className="text-[11px] uppercase tracking-widest text-amber">404</p>
      <h1 className="text-lg text-ink">This page does not exist</h1>
      <p className="max-w-sm text-xs text-ink-muted">The route may have moved, or the previewed role does not expose it.</p>
      <a href="/" className="mt-2 text-xs text-amber hover:underline">Return to the command center</a>
    </div>
  );
}

export default function App() {
  const { loading, error } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface">
        <Spinner label="Opening local workspace" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface px-6">
        <div className="max-w-md rounded-lg border border-hairline-strong bg-surface-raised p-6">
          <p className="text-[11px] uppercase tracking-widest text-danger">Workspace unavailable</p>
          <h1 className="mt-2 text-base text-ink">The local database could not be read</h1>
          <p className="mt-2 text-xs text-ink-muted">{error}</p>
          <p className="mt-3 text-xs text-ink-faint">
            Start the API with <code className="text-ink-soft">npm run dev</code>, then reload. If the database is missing,
            run <code className="text-ink-soft">npm run db:migrate</code> and <code className="text-ink-soft">npm run db:seed</code>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <Routes>
      {/* The modeler is a fullscreen workspace: no shell chrome, its own top bar. */}
      <Route path="/studio" element={<ModelerWorkspace />} />
      {/* Old three-destination bookmarks now resolve into the unified studio. */}
      <Route path="/building-studio" element={<Navigate to="/studio" replace />} />
      <Route path="/building-studio/:mode" element={<StudioModeRedirect />} />
      <Route element={<AppShell />}>
        <Route path="/" element={<PlatinumDashboardPage />} />
        <Route path="/workspace" element={<WorkspacePage />} />
        <Route path="/notifications" element={<NotificationsPage />} />

        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/structure" element={<StructurePage />} />
        <Route path="/risks" element={<RisksPage />} />
        <Route path="/compliance" element={<CompliancePage />} />
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/projects/:id/dashboard" element={<ProjectDashboardPage />} />
        <Route path="/projects/:id/gantt" element={<GanttPage />} />

        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/schedule/gantt" element={<GanttPage />} />
        <Route path="/schedule/milestones" element={<ResourceWorkspace resourceKey="milestones" />} />
        <Route path="/schedule/resources" element={<ResourceWorkspace resourceKey="resources" />} />

        <Route path="/design" element={<Studio><DrawingsPage /></Studio>} />
        <Route path="/design/:id" element={<Studio><DrawingStudioRoute /></Studio>} />
        <Route path="/drawings" element={<Studio><DrawingsPage /></Studio>} />
        {/* The legacy viewer is superseded by Model Studio; keep the URL working. */}
        <Route path="/viewer" element={<Navigate to="/engineering/model" replace />} />
        <Route path="/engineering" element={<Navigate to="/drawings" replace />} />
        <Route path="/engineering/register" element={<Studio><DrawingStudioIndex /></Studio>} />
        <Route path="/engineering/model" element={<Studio><ModelStudioIndexRoute /></Studio>} />
        <Route path="/engineering/model/:drawingId" element={<Studio><ModelStudioRoute /></Studio>} />
        <Route path="/engineering/bim" element={<Studio><BimIndexRoute /></Studio>} />
        <Route path="/engineering/bim/:drawingId" element={<Studio><BimRoute /></Studio>} />
        <Route path="/engineering/quantities" element={<Studio><QuantitiesIndexRoute /></Studio>} />
        <Route path="/engineering/quantities/:drawingId" element={<Studio><QuantitiesRoute /></Studio>} />
        <Route path="/engineering/library" element={<Studio><LibraryPage /></Studio>} />
        <Route path="/engineering/revisions" element={<Studio><RevisionsIndexRoute /></Studio>} />
        <Route path="/engineering/revisions/:drawingId" element={<Studio><RevisionsRoute /></Studio>} />

        <Route path="/takeoff" element={<TakeoffPage />} />
        <Route path="/boq" element={<BoqPage />} />
        <Route path="/boq/:id" element={<BoqEditorPage />} />

        <Route path="/site" element={<SitePage />} />
        <Route path="/site/dpr" element={<Navigate to="/site?tab=dpr" replace />} />
        {/* Consolidated into the site workspace tabs. */}
        <Route path="/site/dashboard" element={<Navigate to="/site" replace />} />
        <Route path="/labour" element={<ResourceWorkspace resourceKey="workers" overrideTitle="Labour & Workforce" overrideDescription="Workers, trades, attendance and contractor deployment." />} />
        <Route path="/equipment" element={<EquipmentPage />} />
        <Route path="/quality" element={<QualityPage />} />
        <Route path="/safety" element={<Navigate to="/quality?tab=safety" replace />} />

        <Route path="/procurement" element={<ProcurementPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/finance" element={<FinancePage />} />
        <Route path="/billing" element={<Navigate to="/finance?tab=billing" replace />} />

        <Route path="/client-portal" element={<ClientPortalPage />} />
        <Route path="/client-portal/drawings" element={<DrawingsPage />} />
        <Route path="/documents" element={<DocumentsPage />} />
        <Route path="/rfis" element={<ResourceWorkspace resourceKey="rfis" overrideTitle="Requests for Information" overrideDescription="Formal technical queries with responsible parties and response dates." />} />
        <Route path="/approvals" element={<ApprovalsPage />} />
        <Route path="/meetings" element={<ResourceWorkspace resourceKey="meetings" overrideTitle="Meetings" overrideDescription="Meeting register with agenda, minutes and action ownership." />} />
        <Route path="/messages" element={<MessagesPage />} />

        <Route path="/analytics" element={<Navigate to="/" replace />} />
        <Route path="/sustainability" element={<SustainabilityPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/automation" element={<AutomationPage />} />
        <Route path="/assistant" element={<AssistantPage />} />

        <Route path="/settings/:section" element={<SettingsPage />} />
        <Route path="/settings" element={<Navigate to="/settings/company" replace />} />

        <Route path="/resources/:key" element={<ResourceRoute />} />

        {/* Retired entry points from the previous sign-in flow. */}
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/register" element={<Navigate to="/" replace />} />
        <Route path="/forgot-password" element={<Navigate to="/" replace />} />
        <Route path="/reset-password" element={<Navigate to="/" replace />} />
        <Route path="/accept-invite" element={<Navigate to="/" replace />} />

        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

function DrawingStudioRoute() {
  const { id = '' } = useParams();
  return <DesignStudioPage drawingId={id} />;
}

function StudioModeRedirect() {
  const { mode = '' } = useParams();
  const location = useSearchParams()[0];
  const target =
    mode === 'drafting' || mode === '2d'
      ? '/drawings'
      : mode === 'bim'
        ? '/engineering/bim'
        : mode === 'quantities'
          ? '/engineering/quantities'
          : mode === 'components'
            ? '/engineering/library'
            : '/studio';
  const search = location.toString();
  return <Navigate to={`${target}${search ? `?${search}` : ''}`} replace />;
}

function ModelStudioIndexRoute() {
  const { drawingId } = useParams();
  return <ModelStudioPage drawingId={drawingId ?? ''} />;
}

function ModelStudioRoute() {
  const { drawingId = '' } = useParams();
  return <ModelStudioPage drawingId={drawingId} />;
}

function BimIndexRoute() {
  const { drawingId } = useParams();
  return <BimPage drawingId={drawingId ?? ''} />;
}

function BimRoute() {
  const { drawingId = '' } = useParams();
  return <BimPage drawingId={drawingId} />;
}

function QuantitiesIndexRoute() {
  const { drawingId } = useParams();
  return <QuantitiesPage drawingId={drawingId ?? ''} />;
}

function QuantitiesRoute() {
  const { drawingId = '' } = useParams();
  return <QuantitiesPage drawingId={drawingId} />;
}

function RevisionsIndexRoute() {
  const { drawingId } = useParams();
  return <ModelRevisionsPage drawingId={drawingId ?? ''} />;
}

function RevisionsRoute() {
  const { drawingId = '' } = useParams();
  return <ModelRevisionsPage drawingId={drawingId} />;
}
