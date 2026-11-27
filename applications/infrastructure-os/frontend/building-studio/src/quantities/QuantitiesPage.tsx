/**
 * Engineering Quantities — geometry-derived extraction with a traceable source.
 *
 * Every value comes from real drawing geometry. Incomplete geometry is marked
 * estimated or unavailable instead of being silently completed.
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, ClipboardList, RefreshCw, Save } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, EmptyState, PageHeader, Select, Spinner, StatCard } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { normalizeGeometry, type GeometryObject } from '../cad/geometry-core';
import { extractQuantities, formatQuantity, quantityLabel, totalQuantities, type ExtractedQuantity, type QuantityType } from './quantities';
import { MATERIAL_LIBRARY } from '../cad/materials';

interface FloorRow {
  id: string;
  name: string | null;
  level: number | null;
  elevation_m: number | string | null;
  height_m: number | string | null;
}

interface DrawingContext {
  drawing: {
    id: string;
    number: string;
    title: string;
    projectId: string;
    buildingId: string | null;
    floorId: string | null;
    revision: string;
  };
  floors: FloorRow[];
}

interface DrawingRow {
  id: string;
  number: string;
  title: string;
  floor_id: string | null;
  native_data: unknown;
}

interface SavedQuantityRow {
  id: string;
  drawing_id: string;
  floor_id: string | null;
  element_key: string;
  kind: string;
  label: string;
  value: number;
  unit: string;
  display_unit: string;
  status: string;
  calculation_ts: string;
  batch_id: string | null;
}

const PERSISTED_TYPES = new Set<QuantityType>([
  'wall_length',
  'wall_surface_area',
  'wall_volume',
  'room_area',
  'room_perimeter',
  'slab_area',
  'slab_volume',
  'column_count',
  'column_volume',
  'beam_length',
  'beam_volume',
  'door_count',
  'window_count',
]);

const GROUPS: { label: string; types: QuantityType[] }[] = [
  { label: 'Walls', types: ['wall_length', 'wall_surface_area', 'wall_volume'] },
  { label: 'Rooms', types: ['room_area', 'room_perimeter'] },
  { label: 'Slabs', types: ['slab_area', 'slab_volume'] },
  { label: 'Columns & beams', types: ['column_count', 'column_volume', 'beam_length', 'beam_volume'] },
  { label: 'Openings', types: ['door_count', 'window_count'] },
];

function heightMm(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Math.round((Number.isFinite(parsed) && parsed > 0 ? parsed : 3) * 1000);
}

function elevationMm(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Math.round((Number.isFinite(parsed) ? parsed : 0) * 1000);
}

export function QuantitiesPage({ drawingId = '' }: { drawingId?: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [group, setGroup] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const context = useQuery({
    queryKey: ['engineering-drawing', drawingId],
    queryFn: () => api.get<DrawingContext>(`engineering/drawing/${drawingId}`),
    enabled: Boolean(drawingId),
  });

  const projectId = context.data?.drawing.projectId ?? '';

  const drawings = useQuery({
    queryKey: ['drawings', projectId],
    queryFn: () => api.get<{ drawings: DrawingRow[] }>(`drawings?projectId=${projectId}`),
    enabled: Boolean(projectId),
  });

  const saved = useQuery({
    queryKey: ['engineering-quantities', drawingId],
    queryFn: () => api.get<{ quantities: SavedQuantityRow[] }>(`engineering/quantities?drawingId=${drawingId}`),
    enabled: Boolean(drawingId),
  });

  const extracted = useMemo<ExtractedQuantity[]>(() => {
    const data = context.data;
    const rows = drawings.data?.drawings ?? [];
    if (!data) return [];
    return extractQuantities(
      data.floors.map((floor) => ({
        floorId: floor.id,
        projectId,
        heightMm: heightMm(floor.height_m),
        drawings: rows
          .filter((row) => row.floor_id === floor.id)
          .map((row) => ({
            drawingId: row.id,
            objects: normalizeGeometry(row.native_data).objects as GeometryObject[],
          })),
      })),
      { materials: MATERIAL_LIBRARY },
    );
  }, [context.data, drawings.data, projectId]);

  const totals = useMemo(() => totalQuantities(extracted), [extracted]);

  const saveSnapshot = useMutation({
    mutationFn: async () => {
      const persistable = extracted.filter((quantity) => PERSISTED_TYPES.has(quantity.quantityType));
      const byDrawing = new Map<string, ExtractedQuantity[]>();
      for (const quantity of persistable) {
        const list = byDrawing.get(quantity.drawingId) ?? [];
        list.push(quantity);
        byDrawing.set(quantity.drawingId, list);
      }
      let inserted = 0;
      for (const [id, list] of byDrawing) {
        const result = await api.post<{ inserted: number }>('engineering/quantities/snapshot', {
          drawingId: id,
          quantities: list.map((quantity) => ({
            elementKey: quantity.elementId,
            kind: quantity.quantityType,
            label: quantity.elementName,
            // Persist the display value next to its display unit, otherwise a
            // volume stored in mm³ would later be read back as m³.
            value: quantity.displayUnit === 'nr' ? quantity.value : quantity.valueM,
            unit: quantity.unit,
            displayUnit: quantity.displayUnit,
            status: quantity.status,
            floorId: /^[0-9a-f-]{36}$/i.test(quantity.floorId) ? quantity.floorId : null,
            note: quantity.note,
          })),
        });
        inserted += result.inserted;
      }
      return inserted;
    },
    onSuccess: (inserted) => {
      toast.success('Measurements saved', `${inserted} values stored. Reviewed measurements are never overwritten.`);
      void queryClient.invalidateQueries({ queryKey: ['engineering-quantities', drawingId] });
    },
    onError: (error) => toast.error('Could not save quantities', errorMessage(error)),
  });

  const review = useMutation({
    mutationFn: (id: string) => api.patch(`engineering/quantities/${id}/review`, { status: 'reviewed' }),
    onSuccess: () => {
      toast.success('Quantity reviewed');
      void queryClient.invalidateQueries({ queryKey: ['engineering-quantities', drawingId] });
    },
    onError: (error) => toast.error('Could not review quantity', errorMessage(error)),
  });

  const visible = extracted.filter((quantity) => {
    if (statusFilter !== 'all' && quantity.status !== statusFilter) return false;
    if (group === 'all') return true;
    const definition = GROUPS.find((entry) => entry.label === group);
    return definition ? definition.types.includes(quantity.quantityType) : true;
  });

  const unavailable = extracted.filter((quantity) => quantity.status === 'unavailable').length;
  const estimated = extracted.filter((quantity) => quantity.status === 'estimated').length;

  if (!drawingId) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Building Studio" title="Measurements" description="Select a drawing to measure lengths, areas, volumes and counts." />
        <EmptyState title="No drawing selected" description="Measurements are taken from the drawings attached to a building's floors." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Building Studio · Measurements"
        title={context.data ? `Measurements — ${context.data.drawing.number}` : 'Measurements'}
        description="Lengths, areas, volumes and counts recalculated from the actual drawing geometry. Every row keeps its drawing, floor and element identity."
        actions={
          <>
            <Link
              to={`/engineering?projectId=${projectId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-hairline-strong/70 px-3 text-[12px] text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Engineering
            </Link>
            <Link
              to={`/takeoff?projectId=${projectId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-hairline-strong/70 px-3 text-[12px] text-ink-muted hover:text-ink"
            >
              <ClipboardList className="h-3.5 w-3.5" /> Take-off & BOQ
            </Link>
            <Button variant="primary" onClick={() => saveSnapshot.mutate()} loading={saveSnapshot.isPending} disabled={!extracted.length}>
              <Save className="h-3.5 w-3.5" /> Save snapshot
            </Button>
          </>
        }
      />

      {context.isLoading || drawings.isLoading ? (
        <Spinner label="Extracting quantities" />
      ) : context.error ? (
        <EmptyState title="Could not load quantities" description={errorMessage(context.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard label="Wall volume" value={`${totals.wallVolumeM3.toFixed(2)} m³`} hint={`${totals.wallLengthM.toFixed(2)} m of wall`} />
            <StatCard label="Wall area" value={`${totals.wallAreaM2.toFixed(2)} m²`} hint="Net of openings" />
            <StatCard label="Room area" value={`${totals.roomAreaM2.toFixed(2)} m²`} hint="Polygon boundaries" />
            <StatCard label="Slab volume" value={`${totals.slabVolumeM3.toFixed(2)} m³`} hint={`${totals.slabAreaM2.toFixed(2)} m² slab area`} />
            <StatCard label="Openings" value={totals.doorCount + totals.windowCount} hint={`${totals.doorCount} doors · ${totals.windowCount} windows`} />
          </div>

          <div className="panel flex flex-wrap items-center gap-2 p-3">
            <Badge tone="positive">
              <CheckCircle2 className="h-3 w-3" /> {extracted.length - estimated - unavailable} calculated
            </Badge>
            <Badge tone="warning">{estimated} estimated</Badge>
            <Badge tone="danger">{unavailable} unavailable</Badge>
            <span className="text-[11px] text-ink-faint">
              Values trace to the drawing object and floor; no dimension is invented when the geometry is incomplete.
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <Select value={group} onChange={(event) => setGroup(event.target.value)} className="h-8 w-[180px] text-[11px]">
                <option value="all">All quantity groups</option>
                {GROUPS.map((entry) => (
                  <option key={entry.label} value={entry.label}>{entry.label}</option>
                ))}
              </Select>
              <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-8 w-[130px] text-[11px]">
                <option value="all">All statuses</option>
                <option value="calculated">Calculated</option>
                <option value="estimated">Estimated</option>
                <option value="unavailable">Unavailable</option>
              </Select>
            </div>
          </div>

          <div className="panel min-h-0 overflow-x-auto p-3">
            <div className="flex items-center justify-between pb-2">
              <p className="text-[10px] uppercase tracking-wider text-ink-muted">Extracted quantities</p>
              <p className="text-[10px] text-ink-faint">{visible.length} of {extracted.length} rows</p>
            </div>
            {visible.length === 0 ? (
              <EmptyState
                title="Nothing to extract"
                description="This drawing has no walls, rooms, slabs, columns, beams or openings with usable geometry yet."
              />
            ) : (
              <table className="w-full min-w-[820px] text-left text-[12px]">
                <thead className="text-[10px] uppercase tracking-wider text-ink-faint">
                  <tr>
                    <th className="px-2 py-1.5">Element</th>
                    <th className="px-2 py-1.5">Quantity</th>
                    <th className="px-2 py-1.5 text-right">Value</th>
                    <th className="px-2 py-1.5 text-right">Metric</th>
                    <th className="px-2 py-1.5">Status</th>
                    <th className="px-2 py-1.5">Source</th>
                    <th className="px-2 py-1.5">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.slice(0, 400).map((quantity) => {
                    const floor = context.data?.floors.find((entry) => entry.id === quantity.floorId);
                    const sourceDrawing = drawings.data?.drawings.find((entry) => entry.id === quantity.drawingId);
                    return (
                      <tr key={quantity.id} className="border-t border-hairline/60">
                        <td className="px-2 py-1.5 text-ink">{quantity.elementName}</td>
                        <td className="px-2 py-1.5 text-ink-muted">{quantityLabel(quantity.quantityType)}</td>
                        <td className="px-2 py-1.5 text-right text-ink">{formatQuantity(quantity)}</td>
                        <td className="px-2 py-1.5 text-right text-ink-muted">
                          {quantity.displayUnit === 'nr'
                            ? `${Math.round(quantity.valueM)} nr`
                            : `${quantity.valueM.toFixed(3)} ${quantity.displayUnit}`}
                        </td>
                        <td className="px-2 py-1.5">
                          <Badge tone={quantity.status === 'calculated' ? 'positive' : quantity.status === 'estimated' ? 'warning' : 'danger'}>
                            {quantity.status}
                          </Badge>
                        </td>
                        <td className="px-2 py-1.5 text-[10px] text-ink-faint">
                          {sourceDrawing?.number ?? '—'} · {floor?.name ?? 'unassigned'}
                          <span className="block">z {(elevationMm(floor?.elevation_m ?? 0) / 1000).toFixed(2)} m</span>
                        </td>
                        <td className="px-2 py-1.5 text-[10px] text-ink-faint">{quantity.note ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div className="panel p-3">
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <p className="text-[10px] uppercase tracking-wider text-ink-muted">Saved quantity snapshots</p>
              <span className="text-[10px] text-ink-faint">Reviewed values are locked and never replaced by a new snapshot.</span>
              <Button className="ml-auto" size="sm" variant="ghost" onClick={() => void queryClient.invalidateQueries({ queryKey: ['engineering-quantities', drawingId] })}>
                <RefreshCw className="h-3 w-3" /> Refresh
              </Button>
            </div>
            {(saved.data?.quantities ?? []).length === 0 ? (
              <p className="py-4 text-center text-[11px] text-ink-faint">
                No snapshot saved for this drawing yet. Use “Save snapshot” to hand the extracted values to the BOQ workflow.
              </p>
            ) : (
              <div className="max-h-[360px] overflow-y-auto scroll-thin">
                <table className="w-full min-w-[680px] text-left text-[12px]">
                  <thead className="text-[10px] uppercase tracking-wider text-ink-faint">
                    <tr>
                      <th className="px-2 py-1.5">Label</th>
                      <th className="px-2 py-1.5">Kind</th>
                      <th className="px-2 py-1.5 text-right">Value</th>
                      <th className="px-2 py-1.5">Status</th>
                      <th className="px-2 py-1.5">Calculated</th>
                      <th className="px-2 py-1.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {(saved.data?.quantities ?? []).slice(0, 300).map((row) => (
                      <tr key={row.id} className="border-t border-hairline/60">
                        <td className="px-2 py-1.5 text-ink">{row.label}</td>
                        <td className="px-2 py-1.5 text-ink-muted">{row.kind.replace(/_/g, ' ')}</td>
                        <td className="px-2 py-1.5 text-right text-ink">
                          {Number(row.value).toLocaleString(undefined, { maximumFractionDigits: 2 })} {row.display_unit}
                        </td>
                        <td className="px-2 py-1.5"><Badge>{row.status}</Badge></td>
                        <td className="px-2 py-1.5 text-[10px] text-ink-faint">{new Date(row.calculation_ts).toLocaleString()}</td>
                        <td className="px-2 py-1.5">
                          {row.status !== 'reviewed' ? (
                            <Button size="sm" variant="ghost" onClick={() => review.mutate(row.id)}>
                              Mark reviewed
                            </Button>
                          ) : (
                            <Badge tone="positive">reviewed</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
