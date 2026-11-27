import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Boxes,
  FileStack,
  Grid3x3,
  Library,
  Palette,
  Ruler,
  GitBranch,
  ChevronRight,
} from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { PageHeader, Spinner, EmptyState, Button, Badge } from '@/components/ui/primitives';
import { ProjectPicker } from '@/components/ProjectPicker';
import { useAuth } from '@/store/auth';

interface Drawing {
  id: string;
  number: string;
  title: string;
  discipline: string;
  status: string;
  revision: string;
  building_name: string | null;
  floor_name: string | null;
}

export function DrawingStudioIndex() {
  const [params, setParams] = useSearchParams();
  const projectId = params.get('projectId') ?? '';
  const [drawingId, setDrawingId] = useState('');
  const { has } = useAuth();

  const drawings = useQuery({
    queryKey: ['drawings', projectId],
    queryFn: () => api.get<{ drawings: Drawing[] }>(`/api/drawings?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const drawingsList = drawings.data?.drawings ?? [];
  const reference = drawingsList.find((d) => d.id === drawingId) ?? drawingsList[0] ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Building Studio"
        title="Workspace overview"
        description="Choose a drawing to open 2D design, the 3D model, building properties, measurements, components or model versions."
        actions={<ProjectPicker value={projectId} onChange={(next) => setParams(next ? { projectId: next } : {})} />}
      />

      {!projectId ? (
        <EmptyState
          title="Select a project"
          description="Engineering tools work against a drawing in a project. Pick a project to continue."
        />
      ) : drawings.isLoading ? (
        <Spinner label="Loading drawings" />
      ) : drawings.error ? (
        <EmptyState title="Could not load drawings" description={errorMessage(drawings.error)} />
      ) : drawingsList.length === 0 ? (
        <EmptyState
          title="No drawings"
          description="Create a drawing in 2D Design to start the model workflow."
          action={
            <Link
              to="/design"
              className="inline-flex h-9 items-center justify-center rounded-[9px] border border-hairline-strong/70 px-3.5 text-[13px] text-ink-muted transition-colors hover:text-ink"
            >
              Open drawing register
            </Link>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="panel">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex flex-col gap-1.5 text-[10px] uppercase tracking-wider text-ink-muted">
                Drawing
              </label>
              <select
                value={drawingId}
                onChange={(event) => setDrawingId(event.target.value)}
                className="h-9 min-w-[220px] rounded-[9px] border border-hairline-strong/80 bg-surface/70 px-3 text-[13px] text-ink focus:border-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/15"
              >
                <option value="">— select a drawing —</option>
                {drawingsList.map((drawing) => (
                  <option key={drawing.id} value={drawing.id}>
                    {drawing.number} · {drawing.title}
                  </option>
                ))}
              </select>
              {reference ? (
                <Badge>{reference.number} · {reference.revision}</Badge>
              ) : null}
            </div>
          </div>

          {reference ? (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <Link to={`/engineering/model/${reference.id}?projectId=${projectId}`} className="panel group flex flex-col gap-3 p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-muted">
                  <Boxes className="h-4 w-4 accent-text" />
                  <span className="font-semibold">3D Models</span>
                </div>
                <p className="min-w-0 text-[12.5px] text-ink-soft group-hover:text-ink transition-colors">
                  Building and floor-based 3D view with sectioning, materials, camera modes, and element selection.
                </p>
                <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                  {reference.building_name ?? 'No building'} · {reference.floor_name ?? 'No floor'}{' '}
                  <ChevronRight className="h-3 w-3" />
                </span>
              </Link>

              <Link to={`/engineering/bim/${reference.id}?projectId=${projectId}`} className="panel group flex flex-col gap-3 p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-muted">
                  <Palette className="h-4 w-4 accent-text" />
                  <span className="font-semibold">Building Model</span>
                </div>
                <p className="min-w-0 text-[12.5px] text-ink-soft group-hover:text-ink transition-colors">
                  Element classification, material and construction metadata, and drawing-to-model linkage.
                </p>
                <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                  Classification · materials · properties <ChevronRight className="h-3 w-3" />
                </span>
              </Link>

              <Link to={`/engineering/quantities/${reference.id}?projectId=${projectId}`} className="panel group flex flex-col gap-3 p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-muted">
                  <Ruler className="h-4 w-4 accent-text" />
                  <span className="font-semibold">Measurements</span>
                </div>
                <p className="min-w-0 text-[12.5px] text-ink-soft group-hover:text-ink transition-colors">
                  Geometry-derived lengths, areas, volumes, and counts with traceable source.
                </p>
                <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                  Calculated from geometry <ChevronRight className="h-3 w-3" />
                </span>
              </Link>

              <Link to={`/engineering/library?projectId=${projectId}`} className="panel group flex flex-col gap-3 p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-muted">
                  <Library className="h-4 w-4 accent-text" />
                  <span className="font-semibold">Components</span>
                </div>
                <p className="min-w-0 text-[12.5px] text-ink-soft group-hover:text-ink transition-colors">
                  Reusable native components you can preview and insert into drawings and models.
                </p>
                <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                  Browse · preview · insert <ChevronRight className="h-3 w-3" />
                </span>
              </Link>

              <Link to={`/engineering/revisions/${reference.id}?projectId=${projectId}`} className="panel group flex flex-col gap-3 p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-muted">
                  <GitBranch className="h-4 w-4 accent-text" />
                  <span className="font-semibold">Model Versions</span>
                </div>
                <p className="min-w-0 text-[12.5px] text-ink-soft group-hover:text-ink transition-colors">
                  Immutable revision snapshots with compare view. Historical revisions are never overwritten.
                </p>
                <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                  History · compare <ChevronRight className="h-3 w-3" />
                </span>
              </Link>

              <Link to={`/design/${reference.id}`} className="panel group flex flex-col gap-3 p-4 transition-colors hover:border-[var(--accent)]/40">
                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-muted">
                  <FileStack className="h-4 w-4 accent-text" />
                  <span className="font-semibold">2D Design</span>
                </div>
                <p className="min-w-0 text-[12.5px] text-ink-soft group-hover:text-ink transition-colors">
                  Edit the 2D drawing that feeds this model.
                </p>
                <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                  Edit drawing <ChevronRight className="h-3 w-3" />
                </span>
              </Link>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-hairline-strong/70 bg-surface-raised/20 py-10 text-center">
              <FileStack className="h-8 w-8 text-ink-faint" />
              <p className="mt-3 text-[12px] text-ink-muted">Select a drawing above to open the engineering tools.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
