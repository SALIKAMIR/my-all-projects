import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudOff, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { date, number, titleCase } from '@/lib/format';
import { deleteDraft, listDrafts, saveDraft, type OfflineDpr } from '@/lib/offline';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
  Textarea,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { Modal } from '@/components/ui/overlay';
import { useToast } from '@/components/ui/toast';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

type Tab = 'reports' | 'labour' | 'equipment' | 'safety' | 'inspections';

interface DprRow {
  id: string;
  report_date: string;
  status: string;
  weather: string | null;
  site_name: string | null;
  engineer_name: string | null;
  workforce_count: number;
  labour_total: string | null;
  work_completed: string | null;
}

interface Overview {
  reports: DprRow[];
  sites: { id: string; name: string }[];
  labour: { work_date: string; status: string; workers: number; hours: string; overtime: string }[];
  equipment: { usage_date: string; hours: string; fuel: string; cost: string }[];
  safety: { type: string; count: number }[];
  inspections: { status: string; count: number }[];
}

export function SitePage() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [tab, setTab] = useState<Tab>('reports');
  const [creating, setCreating] = useState(false);
  const [drafts, setDrafts] = useState<OfflineDpr[]>([]);
  const [syncing, setSyncing] = useState(false);
  const toast = useToast();
  const queryClient = useQueryClient();
  const { has } = useAuth();

  const overview = useQuery({
    queryKey: ['site-overview', projectId],
    queryFn: () => api.get<Overview>(`/api/site/overview?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const refreshDrafts = () => {
    void listDrafts().then(setDrafts);
  };

  useEffect(refreshDrafts, []);

  const verify = useMutation({
    mutationFn: (input: { id: string; decision: 'verified' | 'rejected' }) =>
      api.post(`/api/site/dpr/${input.id}/verify`, { decision: input.decision }),
    onSuccess: () => {
      toast.success('Report decision recorded');
      void queryClient.invalidateQueries({ queryKey: ['site-overview', projectId] });
    },
    onError: (error) => toast.error('Could not record decision', errorMessage(error)),
  });

  const sync = async () => {
    if (!drafts.length) return;
    setSyncing(true);
    try {
      const result = await api.post<{ results: { clientUuid: string | null; id: string; duplicate: boolean; error?: string }[]; synced: number }>(
        '/api/site/dpr/sync',
        { reports: drafts.map((draft) => draft.payload) },
      );
      for (const draft of drafts) {
        const match = result.results.find((item) => item.clientUuid === draft.payload.clientUuid);
        if (match && !match.error) await deleteDraft(draft.id);
      }
      toast.success(`${result.synced} offline report(s) synced`);
      refreshDrafts();
      void queryClient.invalidateQueries({ queryKey: ['site-overview', projectId] });
    } catch (error) {
      toast.error('Sync failed', errorMessage(error));
    } finally {
      setSyncing(false);
    }
  };

  const reports = overview.data?.reports ?? [];
  const verified = reports.filter((report) => report.status === 'verified').length;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Site operations"
        title="Site Control"
        description="Daily progress reports with labour and plant returns, offline capture and supervisor verification."
        actions={
          <>
            <ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />
            {has('site.create') ? (
              <Button variant="primary" onClick={() => setCreating(true)} disabled={!projectId}>
                <Plus className="h-4 w-4" /> New daily report
              </Button>
            ) : null}
          </>
        }
      />

      {drafts.length ? (
        <div className="flex items-center gap-2 rounded border border-info/30 bg-info/10 px-3 py-2 text-xs text-info">
          <CloudOff className="h-3.5 w-3.5" />
          {drafts.length} report(s) saved offline on this browser.
          <Button size="sm" variant="ghost" onClick={() => void sync()} loading={syncing} className="ml-auto">
            <RefreshCw className="h-3 w-3" /> Sync now
          </Button>
        </div>
      ) : null}

      {!projectId ? (
        <EmptyState title="Select a project" description="Site records are captured per project and site." />
      ) : overview.isLoading ? (
        <Spinner label="Loading site records" />
      ) : overview.error ? (
        <EmptyState title="Site data unavailable" description={errorMessage(overview.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Daily reports" value={number(reports.length)} hint={`${verified} verified`} />
            <StatCard
              label="Latest workforce"
              value={number(reports[0]?.labour_total ?? reports[0]?.workforce_count ?? 0)}
              hint="From the most recent daily report"
            />
            <StatCard label="Open inspections" value={number(overview.data?.inspections.find((row) => row.status !== 'completed')?.count ?? 0)} />
            <StatCard label="Open safety findings" value={number((overview.data?.safety ?? []).reduce((sum, row) => sum + Number(row.count), 0))} tone="warning" />
          </div>

          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'reports', label: 'Daily reports', count: reports.length },
              { value: 'labour', label: 'Labour & attendance', count: overview.data?.labour.length },
              { value: 'equipment', label: 'Plant & equipment', count: overview.data?.equipment.length },
              { value: 'safety', label: 'Safety', count: overview.data?.safety.length },
              { value: 'inspections', label: 'Inspections', count: overview.data?.inspections.length },
            ]}
          />

          {tab === 'reports' ? (
            <div className="panel overflow-hidden">
              <DataTable<DprRow>
                columns={[
                  { key: 'report_date', label: 'Date', render: (row) => date(row.report_date) },
                  { key: 'site_name', label: 'Site', render: (row) => row.site_name ?? '—' },
                  { key: 'engineer_name', label: 'Engineer', render: (row) => row.engineer_name ?? '—' },
                  { key: 'labour_total', label: 'Workers', align: 'right', render: (row) => number(row.labour_total ?? row.workforce_count) },
                  { key: 'weather', label: 'Weather', render: (row) => row.weather ?? '—' },
                  { key: 'status', label: 'Status', render: (row) => <StatusBadge status={row.status} /> },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (row) =>
                      has('site.approve') && row.status !== 'verified' ? (
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => verify.mutate({ id: row.id, decision: 'verified' })}>
                            <ShieldCheck className="h-3 w-3" /> Verify
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => verify.mutate({ id: row.id, decision: 'rejected' })}>
                            Reject
                          </Button>
                        </div>
                      ) : null,
                  },
                ]}
                rows={reports}
                empty="No daily reports yet. Capture the first report online or offline."
              />
            </div>
          ) : null}

          {tab === 'labour' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'work_date', label: 'Date', render: (row) => date(row.work_date) },
                  { key: 'status', label: 'Attendance', render: (row) => <StatusBadge status={row.status} /> },
                  { key: 'workers', label: 'Workers', align: 'right' },
                  { key: 'hours', label: 'Hours', align: 'right', render: (row) => number(row.hours, 1) },
                  { key: 'overtime', label: 'Overtime', align: 'right', render: (row) => number(row.overtime, 1) },
                ]}
                rows={(overview.data?.labour ?? []).map((row, index) => ({ ...row, id: `${row.work_date}-${row.status}-${index}` }))}
                empty="No attendance recorded. Attendance records are stored per worker and day."
              />
            </Card>
          ) : null}

          {tab === 'equipment' ? (
            <Card className="overflow-hidden">
              <DataTable
                columns={[
                  { key: 'usage_date', label: 'Date', render: (row) => date(row.usage_date) },
                  { key: 'hours', label: 'Hours', align: 'right', render: (row) => number(row.hours, 1) },
                  { key: 'fuel', label: 'Fuel (L)', align: 'right', render: (row) => number(row.fuel, 1) },
                  { key: 'cost', label: 'Cost', align: 'right', render: (row) => number(row.cost, 2) },
                ]}
                rows={(overview.data?.equipment ?? []).map((row, index) => ({ ...row, id: `${row.usage_date}-${index}` }))}
                empty="No plant usage logged yet."
              />
            </Card>
          ) : null}

          {tab === 'safety' ? (
            <Card className="p-4">
              <div className="flex flex-wrap gap-2">
                {(overview.data?.safety ?? []).map((row) => (
                  <div key={row.type} className="rounded border border-hairline-strong px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-ink-faint">{titleCase(row.type)}</p>
                    <p className="numeric text-lg text-ink-soft">{row.count}</p>
                  </div>
                ))}
                {!overview.data?.safety.length ? <p className="text-xs text-ink-muted">No open safety findings. Manage safety records in the safety register.</p> : null}
              </div>
            </Card>
          ) : null}

          {tab === 'inspections' ? (
            <Card className="p-4">
              <div className="flex flex-wrap gap-2">
                {(overview.data?.inspections ?? []).map((row) => (
                  <div key={row.status} className="rounded border border-hairline-strong px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-ink-faint">{titleCase(row.status)}</p>
                    <p className="numeric text-lg text-ink-soft">{row.count}</p>
                  </div>
                ))}
                {!overview.data?.inspections.length ? <p className="text-xs text-ink-muted">No inspections for this project yet.</p> : null}
              </div>
            </Card>
          ) : null}
        </>
      )}

      {creating ? (
        <DprModal
          projectId={projectId}
          sites={overview.data?.sites ?? []}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void queryClient.invalidateQueries({ queryKey: ['site-overview', projectId] });
          }}
          onSavedOffline={() => {
            setCreating(false);
            refreshDrafts();
          }}
        />
      ) : null}
    </div>
  );
}

function DprModal({
  projectId,
  sites,
  onClose,
  onCreated,
  onSavedOffline,
}: {
  projectId: string;
  sites: { id: string; name: string }[];
  onClose: () => void;
  onCreated: () => void;
  onSavedOffline: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    reportDate: new Date().toISOString().slice(0, 10),
    siteId: sites[0]?.id ?? '',
    weather: 'Clear',
    temperatureC: '34',
    workCompleted: '',
    workInProgress: '',
    delays: '',
    issues: '',
    taskId: '',
    progressPercent: '',
  });
  const [labour, setLabour] = useState([{ workerCategory: 'General labour', count: '20', hours: '8' }]);
  const [equipment, setEquipment] = useState([{ description: 'Excavator', hours: '8', fuelLitres: '40' }]);
  const [error, setError] = useState<string | null>(null);
  const tasksQuery = useQuery({
    queryKey: ['dpr-tasks', projectId],
    queryFn: () => api.get<{ tasks: { id: string; name: string }[] }>(`/api/projects/${projectId}/schedule`),
    enabled: Boolean(projectId),
  });

  const payload = (): Record<string, unknown> => ({
    projectId,
    siteId: form.siteId || null,
    reportDate: form.reportDate,
    weather: form.weather || null,
    temperatureC: form.temperatureC === '' ? null : Number(form.temperatureC),
    workforceCount: labour.reduce((sum, entry) => sum + Number(entry.count || 0), 0),
    workCompleted: form.workCompleted || null,
    workInProgress: form.workInProgress || null,
    delays: form.delays || null,
    issues: form.issues || null,
    clientUuid: crypto.randomUUID(),
    taskId: form.taskId || null,
    progressPercent: form.progressPercent === '' ? null : Number(form.progressPercent),
    labourEntries: labour.map((entry) => ({ workerCategory: entry.workerCategory, count: Number(entry.count || 0), hours: Number(entry.hours || 0) })),
    materialEntries: [],
    equipmentEntries: equipment.map((entry) => ({ description: entry.description, hours: Number(entry.hours || 0), fuelLitres: Number(entry.fuelLitres || 0) })),
  });

  const create = useMutation({
    mutationFn: () => api.post('/api/site/dpr', payload()),
    onSuccess: () => {
      toast.success('Daily report submitted');
      onCreated();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const saveOffline = async () => {
    try {
      await saveDraft(payload());
      toast.success('Saved offline', 'The report stays in this browser until you sync it.');
      onSavedOffline();
    } catch (err) {
      toast.error('Could not save offline', errorMessage(err));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Daily progress report"
      description="Progress, labour and plant returns for one site day. Duplicate dates for the same site are rejected."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="secondary" onClick={() => void saveOffline()}>Save offline</Button>
          <Button variant="primary" loading={create.isPending} onClick={() => create.mutate()}>Submit report</Button>
        </>
      }
    >
      <div className="space-y-3.5">
        {error ? <p className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p> : null}
        <div className="grid gap-3.5 sm:grid-cols-4">
          <Field label="Report date" required>
            <Input type="date" value={form.reportDate} onChange={(event) => setForm({ ...form, reportDate: event.target.value })} />
          </Field>
          <Field label="Site">
            <Select value={form.siteId} onChange={(event) => setForm({ ...form, siteId: event.target.value })}>
              <option value="">Project-wide</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>{site.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Weather">
            <Input value={form.weather} onChange={(event) => setForm({ ...form, weather: event.target.value })} />
          </Field>
          <Field label="Temperature °C">
            <Input type="number" value={form.temperatureC} onChange={(event) => setForm({ ...form, temperatureC: event.target.value })} />
          </Field>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Linked task" hint="Verification writes this progress into the schedule.">
            <Select value={form.taskId} onChange={(event) => setForm({ ...form, taskId: event.target.value })}>
              <option value="">No linked task</option>
              {(tasksQuery.data?.tasks ?? []).map((task) => (
                <option key={task.id} value={task.id}>{task.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Task progress %" hint="Recorded against the task when the supervisor verifies.">
            <Input
              type="number"
              min="0"
              max="100"
              step="1"
              value={form.progressPercent}
              disabled={!form.taskId}
              onChange={(event) => setForm({ ...form, progressPercent: event.target.value })}
            />
          </Field>
        </div>
        <Field label="Work completed">
          <Textarea rows={2} value={form.workCompleted} onChange={(event) => setForm({ ...form, workCompleted: event.target.value })} />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field label="Work in progress">
            <Textarea rows={2} value={form.workInProgress} onChange={(event) => setForm({ ...form, workInProgress: event.target.value })} />
          </Field>
          <Field label="Delays / issues">
            <Textarea rows={2} value={form.delays} onChange={(event) => setForm({ ...form, delays: event.target.value })} />
          </Field>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Labour</p>
            <Button size="sm" variant="ghost" onClick={() => setLabour([...labour, { workerCategory: '', count: '0', hours: '8' }])}>
              <Plus className="h-3 w-3" /> Add trade
            </Button>
          </div>
          <div className="space-y-2">
            {labour.map((entry, index) => (
              <div key={index} className="grid grid-cols-[1fr_80px_80px_28px] gap-2">
                <Input
                  value={entry.workerCategory}
                  placeholder="Trade or category"
                  onChange={(event) => setLabour(labour.map((item, i) => (i === index ? { ...item, workerCategory: event.target.value } : item)))}
                />
                <Input
                  type="number"
                  min="0"
                  value={entry.count}
                  aria-label="Workers"
                  onChange={(event) => setLabour(labour.map((item, i) => (i === index ? { ...item, count: event.target.value } : item)))}
                />
                <Input
                  type="number"
                  min="0"
                  max="24"
                  step="0.5"
                  value={entry.hours}
                  aria-label="Hours"
                  onChange={(event) => setLabour(labour.map((item, i) => (i === index ? { ...item, hours: event.target.value } : item)))}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Remove trade"
                  onClick={() => setLabour(labour.filter((_, i) => i !== index))}
                >
                  ×
                </Button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-wider text-ink-muted">Plant & equipment</p>
            <Button size="sm" variant="ghost" onClick={() => setEquipment([...equipment, { description: '', hours: '8', fuelLitres: '0' }])}>
              <Plus className="h-3 w-3" /> Add plant
            </Button>
          </div>
          <div className="space-y-2">
            {equipment.map((entry, index) => (
              <div key={index} className="grid grid-cols-[1fr_80px_90px_28px] gap-2">
                <Input
                  value={entry.description}
                  placeholder="Equipment description"
                  onChange={(event) => setEquipment(equipment.map((item, i) => (i === index ? { ...item, description: event.target.value } : item)))}
                />
                <Input
                  type="number"
                  min="0"
                  max="24"
                  value={entry.hours}
                  aria-label="Hours"
                  onChange={(event) => setEquipment(equipment.map((item, i) => (i === index ? { ...item, hours: event.target.value } : item)))}
                />
                <Input
                  type="number"
                  min="0"
                  value={entry.fuelLitres}
                  aria-label="Fuel litres"
                  onChange={(event) => setEquipment(equipment.map((item, i) => (i === index ? { ...item, fuelLitres: event.target.value } : item)))}
                />
                <Button size="sm" variant="ghost" aria-label="Remove plant" onClick={() => setEquipment(equipment.filter((_, i) => i !== index))}>
                  ×
                </Button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-ink-faint">
          <Badge tone="info">{labour.reduce((sum, entry) => sum + Number(entry.count || 0), 0)} workers</Badge>
          <Badge tone="neutral">{equipment.reduce((sum, entry) => sum + Number(entry.hours || 0), 0)} plant hours</Badge>
          <span>Offline drafts are stored in IndexedDB and synced with the same duplicate protection.</span>
        </div>
      </div>
    </Modal>
  );
}
