import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Play, RefreshCw } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { dateTime, titleCase } from '@/lib/format';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
  StatCard,
  StatusBadge,
} from '@/components/ui/primitives';
import { DataTable } from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/store/auth';

interface AutomationResponse {
  rules: {
    id: string;
    name: string;
    description: string | null;
    trigger_type: string;
    action_type: string;
    is_active: boolean;
    last_run_at: string | null;
    run_count: number;
    schedule: string | null;
  }[];
  executions: { id: string; rule_name: string; status: string; started_at: string }[];
  supported: {
    triggers: string[];
    actions: string[];
    scheduler?: { enabled: boolean; intervalSeconds: number; deduplication: string; engine: string };
    note?: string;
  };
}

export function AutomationPage() {
  const [running, setRunning] = useState<string | null>(null);
  const { has } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['automation'],
    queryFn: () => api.get<AutomationResponse>('/api/automation'),
    enabled: has('automation.view'),
  });

  const runDue = useMutation({
    mutationFn: () => api.post<{ evaluated: number; executed: number; skipped: number; failed: number }>('/api/automation/run-due', {}),
    onSuccess: (result) => {
      toast.success(
        `${result.executed} rule(s) executed`,
        `${result.evaluated} evaluated · ${result.skipped} not due or already run · ${result.failed} failed`,
      );
      void queryClient.invalidateQueries({ queryKey: ['automation'] });
    },
    onError: (err) => toast.error('Scheduler run failed', errorMessage(err)),
  });

  const run = useMutation({
    mutationFn: (id: string) => api.post<{ status: string; result: Record<string, unknown> }>(`/api/automation/rules/${id}/run`, {}),
    onSuccess: (result) => {
      toast.success(`Rule executed: ${result.status}`, JSON.stringify(result.result).slice(0, 160));
      void queryClient.invalidateQueries({ queryKey: ['automation'] });
    },
    onError: (err) => toast.error('Rule execution failed', errorMessage(err)),
    onSettled: () => setRunning(null),
  });

  if (!has('automation.view')) {
    return <EmptyState title="Automation is restricted" description="Your role does not include automation.view." />;
  }
  if (isLoading) return <Spinner label="Loading automation rules" />;
  if (error) return <EmptyState title="Automation unavailable" description={errorMessage(error)} />;

  const rules = data?.rules ?? [];
  const active = rules.filter((rule) => rule.is_active);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Administration"
        title="Automation"
        description="Rule-driven reminders and escalations evaluated against live records by a database-backed scheduler."
        actions={
          has('automation.create') ? (
            <Button variant="secondary" size="sm" loading={runDue.isPending} onClick={() => runDue.mutate()}>
              <RefreshCw className="h-3.5 w-3.5" /> Run due rules
            </Button>
          ) : null
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Rules" value={rules.length} hint={`${active.length} active`} />
        <StatCard label="Executions" value={rules.reduce((sum, rule) => sum + Number(rule.run_count ?? 0), 0)} />
        <StatCard label="Last run" value={rules.map((rule) => rule.last_run_at).filter(Boolean).sort().pop() ? dateTime(rules.map((rule) => rule.last_run_at).filter(Boolean).sort().pop()) : 'never'} />
      </div>

      <Card className="overflow-hidden">
        <DataTable
          columns={[
            { key: 'name', label: 'Rule', render: (row) => (
              <div>
                <p className="text-ink-soft">{row.name}</p>
                <p className="text-[10px] text-ink-faint">{row.description ?? 'No description'}</p>
              </div>
            ) },
            { key: 'trigger_type', label: 'Trigger', render: (row) => <Badge>{titleCase(String(row.trigger_type))}</Badge> },
            { key: 'action_type', label: 'Action', render: (row) => <Badge tone="info">{titleCase(String(row.action_type))}</Badge> },
            { key: 'schedule', label: 'Schedule', render: (row) => String(row.schedule ?? 'event') },
            { key: 'is_active', label: 'State', render: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} /> },
            { key: 'last_run_at', label: 'Last run', render: (row) => (row.last_run_at ? dateTime(row.last_run_at) : 'Never') },
            {
              key: 'actions',
              label: '',
              align: 'right',
              render: (row) =>
                has('automation.create') ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={running === row.id && run.isPending}
                    onClick={() => {
                      setRunning(row.id);
                      run.mutate(row.id);
                    }}
                  >
                    <Play className="h-3 w-3" /> Run now
                  </Button>
                ) : null,
            },
          ]}
          rows={rules.map((rule) => ({ ...rule }))}
          empty="No automation rules defined. Create one in the automation rule register."
        />
      </Card>

      <Card className="p-4 text-[11px] leading-relaxed text-ink-muted">
        <p className="text-ink-soft">
          Scheduler: {data?.supported.scheduler?.enabled ? 'running' : 'disabled'} · every{' '}
          {data?.supported.scheduler?.intervalSeconds ?? 60}s · {data?.supported.scheduler?.engine ?? 'database-backed'}
        </p>
        <p className="mt-1">{data?.supported.scheduler?.deduplication ?? 'One execution per rule per day.'}</p>
        <h2 className="text-sm font-medium text-ink">Available triggers & actions</h2>
        <p className="mt-1">Triggers: {(data?.supported.triggers ?? []).map(titleCase).join(', ') || '—'}</p>
        <p>Actions: {(data?.supported.actions ?? []).map(titleCase).join(', ') || '—'}</p>
        <p className="mt-1 text-ink-faint">{data?.supported.note}</p>
        <p className="mt-2">
          Rule output is computed from current workspace data and recorded in the audit log. Email delivery requires SMTP
          configuration; when SMTP is absent notifications are stored in-app only.
        </p>
      </Card>
    </div>
  );
}
