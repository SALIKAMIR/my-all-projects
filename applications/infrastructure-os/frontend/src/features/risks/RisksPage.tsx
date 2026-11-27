import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { CalendarClock, ShieldCheck, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { currency, number } from '@/lib/format';
import { PageHeader, StatCard } from '@/components/ui/primitives';
import { ResourceWorkspace } from '@/features/resources/ResourceWorkspace';

interface RiskRow {
  id: string;
  title: string;
  severity: string;
  status: string;
  probability: string;
  impact: string;
  schedule_impact_days: string | number;
  cost_impact: string | number;
  contingency: string | number;
}

/**
 * Risk register with quantified schedule and cost exposure. The register rows
 * are edited through the shared resource form; the strip above adds the totals
 * that a qualitative list cannot show.
 */
export function RisksPage() {
  const [params] = useSearchParams();
  const projectId = params.get('projectId') ?? '';

  const risks = useQuery({
    queryKey: ['resource', 'risks', projectId, 'exposure'],
    queryFn: () =>
      api.get<{ rows: RiskRow[] }>(
        `/api/resources/risks?limit=200${projectId ? `&projectId=${projectId}` : ''}`,
      ),
    enabled: Boolean(projectId),
    placeholderData: (previous) => previous,
  });

  const rows = risks.data?.rows ?? [];
  const open = rows.filter((row) => row.status === 'open' || row.status === 'mitigating');
  const critical = open.filter((row) => row.severity === 'critical');
  const exposure = rows.reduce((sum, row) => sum + Number(row.cost_impact ?? 0), 0);
  const contingency = rows.reduce((sum, row) => sum + Number(row.contingency ?? 0), 0);
  const days = rows.reduce((sum, row) => sum + Number(row.schedule_impact_days ?? 0), 0);
  const coverage = exposure ? Math.min(100, Math.round((contingency / exposure) * 100)) : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Projects"
        title="Risk register"
        description="Risks linked to schedule days and cost exposure, so mitigation can be prioritised against the programme and budget."
      />

      {!projectId ? (
        <p className="text-xs text-ink-muted">Select a project to see its risk exposure and register.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Cost exposure"
            value={currency(exposure, 'INR', true)}
            hint={`${open.length} open / mitigating risks`}
            tone={exposure ? 'warning' : 'positive'}
          />
          <StatCard
            label="Schedule exposure"
            value={`${number(days)} days`}
            hint="Sum of risk schedule impact"
            tone={days > 0 ? 'warning' : 'positive'}
          />
          <StatCard
            label="Critical open"
            value={number(critical.length)}
            hint="Severity critical and still open"
            tone={critical.length ? 'danger' : 'positive'}
          />
          <StatCard
            label="Contingency cover"
            value={`${coverage}%`}
            hint={`${currency(contingency, 'INR', true)} held against exposure`}
            tone={coverage >= 80 ? 'positive' : coverage > 0 ? 'warning' : 'danger'}
          />
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-3">
        {[
          { icon: Wallet, title: 'Cost impact', copy: 'Set the expected cost if the risk is realised.' },
          { icon: CalendarClock, title: 'Schedule impact', copy: 'Days of delay on the linked programme.' },
          { icon: ShieldCheck, title: 'Mitigation', copy: 'Owner, response strategy, review date and contingency held.' },
        ].map((item) => (
          <div
            key={item.title}
            className="flex gap-2.5 rounded-xl border border-hairline/70 bg-surface-raised/50 p-3"
          >
            <item.icon className="mt-0.5 h-4 w-4 shrink-0 accent-text" aria-hidden />
            <div>
              <p className="text-[11.5px] font-medium text-ink-soft">{item.title}</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-faint">{item.copy}</p>
            </div>
          </div>
        ))}
      </div>

      <ResourceWorkspace resourceKey="risks" hideHeader />
    </div>
  );
}
