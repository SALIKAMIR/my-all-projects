import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Leaf, ExternalLink, Info } from 'lucide-react';
import { api } from '@/lib/api';
import { currency, number, date } from '@/lib/format';
import { PageHeader, StatCard, Spinner, EmptyState } from '@/components/ui/primitives';
import { estimateBom, type BomLine } from '@studio/modeler/materials';
import type { SceneObject } from '@studio/modeler/scene-model';

interface ModelSummary {
  id: string;
  name: string;
  projectId: string | null;
  projectName?: string | null;
  updatedAt: string;
}

interface ModelDetail extends ModelSummary {
  document: { objects?: SceneObject[] } | null;
}

interface ModelFootprint {
  model: ModelSummary;
  objects: number;
  cost: number;
  carbon: number;
  lines: BomLine[];
}

export function SustainabilityPage() {
  const models = useQuery({
    queryKey: ['studio-models', 'sustainability'],
    queryFn: () => api.get<{ models: ModelSummary[] }>('/api/studio/models'),
  });

  const footprints = useQuery({
    queryKey: ['studio-models', 'sustainability-detail', models.data?.models.map((m) => m.id).join(',') ?? ''],
    queryFn: async (): Promise<ModelFootprint[]> => {
      const list = models.data?.models ?? [];
      const details = await Promise.all(
        list.map((model) => api.get<{ model: ModelDetail }>(`/api/studio/models/${model.id}`)),
      );
      return details.map(({ model }) => {
        const objects = model.document?.objects ?? [];
        const bom = estimateBom(objects);
        return { model, objects: objects.length, cost: bom.totalCostInr, carbon: bom.totalCarbonKg, lines: bom.lines };
      });
    },
    enabled: Boolean(models.data?.models.length),
  });

  const rows = footprints.data ?? [];
  const totalCarbon = rows.reduce((sum, row) => sum + row.carbon, 0);
  const totalCost = rows.reduce((sum, row) => sum + row.cost, 0);
  const totalObjects = rows.reduce((sum, row) => sum + row.objects, 0);
  const worst = [...rows].sort((a, b) => b.carbon - a.carbon)[0];

  const byCategory = new Map<string, number>();
  rows.forEach((row) =>
    row.lines.forEach((line) => {
      byCategory.set(line.category, (byCategory.get(line.category) ?? 0) + line.carbonKg);
    }),
  );
  const categories = [...byCategory.entries()].sort((a, b) => b[1] - a[1]);
  const maxCarbon = Math.max(1, ...rows.map((row) => row.carbon));

  if (models.isLoading) return <Spinner label="Reading saved models" />;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Sustainability"
        title="Embodied carbon dashboard"
        description="Early-stage kgCO₂e screening for every saved 3D model, derived from the same quantities and materials as the cost estimate."
        actions={
          <span className="flex items-center gap-1.5 rounded-lg border border-hairline/70 px-2 py-1 text-[10.5px] text-ink-faint">
            <Leaf className="h-3.5 w-3.5" /> Screening only
          </span>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Embodied carbon" value={`${number(Math.round(totalCarbon))} kgCO₂e`} hint="Across saved models" />
        <StatCard label="Estimated cost" value={currency(totalCost, 'INR', true)} hint="Same BOM basis as the studio" />
        <StatCard label="Models assessed" value={number(rows.length)} hint={`${number(totalObjects)} parts in total`} />
        <StatCard
          label="Largest contributor"
          value={worst ? `${number(Math.round(worst.carbon))} kg` : '—'}
          hint={worst ? worst.model.name : 'Save a model in the 3D studio first'}
          tone={worst ? 'warning' : 'default'}
        />
      </div>

      {models.data?.models.length === 0 ? (
        <EmptyState
          title="No saved models yet"
          description="Build or load an assembly in the 3D Modeler, save it, and its material quantities will be screened here."
        />
      ) : null}

      {rows.length > 0 ? (
      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <section className="rounded-2xl border border-hairline/70 bg-surface-raised/50 p-4">
          <h2 className="text-[12px] font-medium uppercase tracking-[0.14em] text-ink-muted">By model</h2>
          <div className="mt-3 space-y-3">
            {rows.map((row) => (
              <div key={row.model.id} className="rounded-xl border border-hairline/60 bg-surface/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] font-medium text-ink">{row.model.name}</p>
                    <p className="text-[10.5px] text-ink-faint">
                      {row.model.projectName ?? 'No project'} · {row.objects} parts · updated {date(row.model.updatedAt)}
                    </p>
                  </div>
                  <Link
                    to={`/studio?model=${row.model.id}`}
                    className="flex items-center gap-1 text-[11px] accent-text hover:underline"
                  >
                    Open <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline/50">
                  <div
                    className="h-full rounded-full accent-gradient"
                    style={{ width: `${Math.max(2, (row.carbon / maxCarbon) * 100)}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between text-[10.5px] text-ink-muted">
                  <span>{number(Math.round(row.carbon))} kgCO₂e</span>
                  <span>{currency(row.cost, 'INR', true)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-hairline/70 bg-surface-raised/50 p-4">
          <h2 className="text-[12px] font-medium uppercase tracking-[0.14em] text-ink-muted">By material category</h2>
          <div className="mt-3 space-y-2.5">
            {categories.map(([category, carbon]) => (
              <div key={category}>
                <div className="flex justify-between text-[11px]">
                  <span className="text-ink-soft">{category}</span>
                  <span className="text-ink-muted">{number(Math.round(carbon))} kg</span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-hairline/50">
                  <div
                    className="h-full rounded-full bg-amber/80"
                    style={{ width: `${Math.max(2, (carbon / Math.max(1, totalCarbon)) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
            {!categories.length ? <p className="text-[11px] text-ink-faint">No material quantities yet.</p> : null}
          </div>
          <div className="mt-4 rounded-lg border border-hairline/60 bg-surface/40 p-2.5 text-[10.5px] leading-relaxed text-ink-faint">
            <Info className="mr-1 inline h-3 w-3" />
            Factors are indicative Indian averages for early design comparison. Verify with an EPD or LCA before using
            them in a tender or green certification submission.
          </div>
        </section>
      </div>
      ) : null}
    </div>
  );
}
