/**
 * BIM Properties — element metadata, drawing-model link status and coordination.
 *
 * Geometry-derived values are always shown apart from editable metadata so a
 * typed value can never masquerade as a calculated quantity.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Boxes, Columns3, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { api, errorMessage } from '@/lib/api';
import { Badge, Button, EmptyState, Field, Input, PageHeader, Select, Spinner, StatCard } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { normalizeGeometry, UNITS, type GeometryObject, type GeometryUnits } from '../cad/geometry-core';
import { MATERIAL_LIBRARY } from '../cad/materials';
import { detectClashes, clashSeverityLabel, type ClashRecord } from '../cad/clash';

interface FloorRow {
  id: string;
  name: string | null;
  level: number | null;
  elevation_m: number | string | null;
  height_m: number | string | null;
}

interface ElementRow {
  id: string;
  source_element_id: string | null;
  type: string;
  name: string;
  description: string | null;
  status: string;
  floor_id: string | null;
  building_id: string | null;
  material_id: string | null;
  in_source: boolean;
  inSource?: boolean;
  updated_at?: string;
  length_mm?: number | null;
  width_mm?: number | null;
  depth_mm?: number | null;
  height_mm?: number | null;
  thickness_mm?: number | null;
  volume_mm3?: number | null;
  area_mm2?: number | null;
  perimeter_mm?: number | null;
  position_mm?: number | null;
  count?: number | null;
  properties?: Record<string, unknown> | null;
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
    objectCount: number;
    elementCount: number;
  };
  building: { id: string; name: string } | null;
  floors: FloorRow[];
  elements: ElementRow[];
  links: { id: string; model_id: string; role: string; synced_revision: string | null; last_synced_at: string | null }[];
  sync: { synced: boolean; currentHash: string | null; storedHash: string | null; syncedAt: string | null };
}

interface DrawingRow {
  id: string;
  number: string;
  title: string;
  floor_id: string | null;
  native_data: unknown;
}

interface SavedClashRow {
  id: string;
  type: string;
  kind: string | null;
  title: string | null;
  severity: string;
  status: string;
  element_ids: unknown;
  resolution_note: string | null;
  detected_at: string;
  floor_id: string | null;
}

const STATUSES = ['draft', 'in_review', 'approved', 'rejected', 'superseded'] as const;

function elevationHeightMm(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Math.round((Number.isFinite(parsed) && parsed > 0 ? parsed : 3) * 1000);
}

function elevationMm(value: number | string | null): number {
  const parsed = typeof value === 'number' ? value : parseFloat(String(value ?? '0'));
  return Math.round((Number.isFinite(parsed) ? parsed : 0) * 1000);
}

function formatMm(value: number | null | undefined, units: GeometryUnits['value']): string {
  if (value === null || value === undefined) return '—';
  return UNITS[units].format(Number(value), 2);
}

export function BimPage({ drawingId = '' }: { drawingId?: string }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'elements' | 'coordination'>('elements');
  const [selectedId, setSelectedId] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [floorFilter, setFloorFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [units, setUnits] = useState<GeometryUnits['value']>('mm');

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<string>('draft');
  const [materialId, setMaterialId] = useState('');
  const [floorId, setFloorId] = useState('');
  const [constructionStatus, setConstructionStatus] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [customRows, setCustomRows] = useState<{ key: string; value: string }[]>([]);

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

  const clashes = useQuery({
    queryKey: ['engineering-clashes', drawingId],
    queryFn: () => api.get<{ clashes: SavedClashRow[] }>(`engineering/clashes?drawingId=${drawingId}`),
    enabled: Boolean(drawingId),
  });

  const elements = context.data?.elements ?? [];
  const selected = elements.find((element) => element.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    setName(selected.name);
    setDescription(selected.description ?? '');
    setStatus(selected.status);
    setMaterialId(selected.material_id ?? '');
    setFloorId(selected.floor_id ?? '');
    setConstructionStatus(String(selected.properties?.constructionStatus ?? ''));
    setManufacturer(String(selected.properties?.manufacturerInfo ?? ''));
    const known = new Set(['constructionStatus', 'manufacturerInfo']);
    setCustomRows(
      Object.entries(selected.properties ?? {})
        .filter(([key]) => !known.has(key))
        .map(([key, value]) => ({ key, value: typeof value === 'string' ? value : JSON.stringify(value) })),
    );
  }, [selected]);

  const save = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error('Select an element first');
      const customProperties: Record<string, unknown> = {};
      for (const row of customRows) {
        if (!row.key.trim()) continue;
        const raw = row.value.trim();
        if (!raw) continue;
        try {
          customProperties[row.key.trim()] = JSON.parse(raw);
        } catch {
          customProperties[row.key.trim()] = raw;
        }
      }
      return api.patch(`engineering/elements/${selected.id}`, {
        name,
        description: description || null,
        status,
        materialId: materialId || null,
        floorId: floorId || null,
        constructionStatus: constructionStatus || undefined,
        manufacturerInfo: manufacturer || null,
        customProperties,
      });
    },
    onSuccess: () => {
      toast.success('Element updated', 'Metadata saved. Geometry-derived values are unchanged.');
      void queryClient.invalidateQueries({ queryKey: ['engineering-drawing', drawingId] });
    },
    onError: (error) => toast.error('Could not update element', errorMessage(error)),
  });

  const sync = useMutation({
    mutationFn: () => api.post<{ created: number; updated: number; stale: number }>('engineering/sync', { drawingId }),
    onSuccess: (result) => {
      toast.success('Model synchronized', `${result.created} created · ${result.updated} updated · ${result.stale} flagged stale.`);
      void queryClient.invalidateQueries({ queryKey: ['engineering-drawing', drawingId] });
    },
    onError: (error) => toast.error('Synchronization failed', errorMessage(error)),
  });

  // ---------------------------------------------------------------------------
  // Clash detection
  // ---------------------------------------------------------------------------

  const floorInputs = useMemo(() => {
    const data = context.data;
    const rows = drawings.data?.drawings ?? [];
    if (!data) return [];
    return data.floors.map((floor) => ({
      floorId: floor.id,
      heightMm: elevationHeightMm(floor.height_m),
      elevationMm: elevationMm(floor.elevation_m),
      drawings: rows
        .filter((row) => row.floor_id === floor.id)
        .map((row) => ({
          drawingId: row.id,
          objects: normalizeGeometry(row.native_data).objects as GeometryObject[],
        })),
    }));
  }, [context.data, drawings.data]);

  const detected = useMemo<ClashRecord[]>(() => {
    if (!floorInputs.length) return [];
    const suppressed = new Set(
      (clashes.data?.clashes ?? [])
        .filter((row) => row.status === 'suppressed')
        .map((row) => {
          const ids = Array.isArray(row.element_ids) ? (row.element_ids as string[]) : [];
          return [...ids].sort().join('|');
        }),
    );
    return detectClashes(floorInputs, { suppressed });
  }, [floorInputs, clashes.data]);

  const runClashes = useMutation({
    mutationFn: () => {
      const payload = detected
        .filter((record) => record.type !== 'connection')
        .map((record) => ({
          key: record.id,
          type: record.type,
          kind: record.kind,
          title: record.title,
          severity: record.severity,
          elementIds: [record.elementA, record.elementB],
          location: { x: Math.round(record.point.x), y: Math.round(record.point.y), z: Math.round(record.elevationMm) },
          note: record.note,
          floorId: /^[0-9a-f-]{36}$/i.test(record.floorId) ? record.floorId : null,
        }));
      return api.post<{ created: number; updated: number; total: number }>('engineering/clashes/run', {
        drawingId,
        clashes: payload,
      });
    },
    onSuccess: (result) => {
      toast.success('Clash detection complete', `${result.created} new · ${result.updated} refreshed.`);
      void queryClient.invalidateQueries({ queryKey: ['engineering-clashes', drawingId] });
    },
    onError: (error) => toast.error('Clash detection failed', errorMessage(error)),
  });

  const updateClash = useMutation({
    mutationFn: (input: { id: string; status: string; note?: string }) =>
      api.patch(`engineering/clashes/${input.id}`, { status: input.status, resolutionNote: input.note ?? null }),
    onSuccess: () => {
      toast.success('Clash updated');
      void queryClient.invalidateQueries({ queryKey: ['engineering-clashes', drawingId] });
    },
    onError: (error) => toast.error('Could not update clash', errorMessage(error)),
  });

  // ---------------------------------------------------------------------------

  const filtered = elements.filter((element) => {
    if (typeFilter !== 'all' && element.type !== typeFilter) return false;
    if (floorFilter !== 'all' && (element.floor_id ?? 'none') !== floorFilter) return false;
    if (search.trim() && !element.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
    return true;
  });

  const types = [...new Set(elements.map((element) => element.type))].sort();
  const openClashes = (clashes.data?.clashes ?? []).filter((row) => row.status === 'open' || row.status === 'reviewing');
  const highClashes = detectionsBySeverity(detected);

  if (!drawingId) {
    return (
      <div className="space-y-4">
        <PageHeader eyebrow="Building Studio" title="Building Model" description="Select a drawing to inspect its building elements." />
        <EmptyState title="No drawing selected" description="Building element details belong to a drawing and its floors." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Building Studio · Building model"
        title={context.data ? `Building Model — ${context.data.drawing.number}` : 'Building Model'}
        description="Element classification, materials, construction metadata and coordination checks. Calculated values are read-only and traced to source geometry."
        actions={
          <>
            <Link
              to={`/engineering?projectId=${projectId}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-hairline-strong/70 px-3 text-[12px] text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Engineering
            </Link>
            <Badge tone={context.data?.sync.synced ? 'positive' : 'warning'}>
              {context.data?.sync.synced ? 'Synced with drawing' : 'Out of sync'}
            </Badge>
            <Button variant="primary" onClick={() => sync.mutate()} loading={sync.isPending}>
              <RefreshCw className="h-3.5 w-3.5" /> Sync model
            </Button>
          </>
        }
      />

      {context.isLoading ? (
        <Spinner label="Loading building element data" />
      ) : context.error ? (
        <EmptyState title="Could not load building element data" description={errorMessage(context.error)} />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Model elements" value={elements.length} hint={`${elements.filter((element) => element.inSource ?? element.in_source).length} linked to drawing`} />
            <StatCard label="Floors" value={context.data?.floors.length ?? 0} hint={context.data?.building?.name ?? 'No building'} />
            <StatCard label="Open clashes" value={openClashes.length} hint={`${highClashes.high} high severity in current geometry`} />
            <StatCard label="Drawing objects" value={context.data?.drawing.objectCount ?? 0} hint={`Revision ${context.data?.drawing.revision}`} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['elements', 'Elements & properties'],
                ['coordination', 'Coordination / clashes'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setTab(value)}
                className={`h-8 rounded-md border px-3 text-[12px] transition-colors ${
                  tab === value
                    ? 'border-[var(--accent)]/60 bg-[var(--accent)]/10 accent-text'
                    : 'border-hairline-strong/60 text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1.5">
              <Link
                to={`/engineering/model/${drawingId}?projectId=${projectId}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline-strong/60 px-2.5 text-[11px] text-ink-muted hover:text-ink"
              >
                <Boxes className="h-3 w-3" /> Open 3D Models
              </Link>
              <Select value={units} onChange={(event) => setUnits(event.target.value as GeometryUnits['value'])} className="h-8 w-[84px] text-[11px]">
                {(['mm', 'cm', 'm', 'in', 'ft'] as const).map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </Select>
            </div>
          </div>

          {tab === 'elements' ? (
            <div className="grid min-h-0 gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
              <div className="panel flex min-h-0 flex-col p-3">
                <div className="flex flex-wrap items-center gap-2 pb-2">
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search element name"
                    className="h-8 w-[200px] text-[12px]"
                  />
                  <Select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-8 w-[140px] text-[11px]">
                    <option value="all">All types</option>
                    {types.map((type) => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </Select>
                  <Select value={floorFilter} onChange={(event) => setFloorFilter(event.target.value)} className="h-8 w-[160px] text-[11px]">
                    <option value="all">All floors</option>
                    {(context.data?.floors ?? []).map((floor) => (
                      <option key={floor.id} value={floor.id}>{floor.name ?? 'Floor'}</option>
                    ))}
                    <option value="none">Unassigned</option>
                  </Select>
                  <span className="ml-auto text-[10px] text-ink-faint">{filtered.length} shown</span>
                </div>
                <div className="min-h-0 overflow-y-auto scroll-thin">
                  {filtered.length === 0 ? (
                    <EmptyState
                      title="No elements"
                      description="Run “Sync model” to create model elements from the drawing's walls, openings, columns, beams, slabs, stairs and rooms."
                    />
                  ) : (
                    <table className="w-full text-left text-[12px]">
                      <thead className="sticky top-0 bg-surface text-[10px] uppercase tracking-wider text-ink-faint">
                        <tr>
                          <th className="px-2 py-1.5">Name</th>
                          <th className="px-2 py-1.5">Type</th>
                          <th className="px-2 py-1.5">Floor</th>
                          <th className="px-2 py-1.5">Material</th>
                          <th className="px-2 py-1.5">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filtered.map((element) => (
                          <tr
                            key={element.id}
                            onClick={() => setSelectedId(element.id)}
                            className={`cursor-pointer border-t border-hairline/60 transition-colors ${
                              selectedId === element.id ? 'bg-[var(--accent)]/8' : 'hover:bg-surface-hover/40'
                            }`}
                          >
                            <td className="px-2 py-1.5">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-ink">{element.name}</span>
                                {!(element.inSource ?? element.in_source) ? <Badge tone="warning">stale</Badge> : null}
                              </span>
                            </td>
                            <td className="px-2 py-1.5 uppercase text-[10px] text-ink-faint">{element.type}</td>
                            <td className="px-2 py-1.5 text-ink-muted">
                              {context.data?.floors.find((floor) => floor.id === element.floor_id)?.name ?? '—'}
                            </td>
                            <td className="px-2 py-1.5 text-ink-muted">
                              {MATERIAL_LIBRARY.find((material) => material.id === element.material_id)?.name ?? element.material_id ?? '—'}
                            </td>
                            <td className="px-2 py-1.5"><Badge>{element.status.replace('_', ' ')}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              <aside className="panel flex min-h-0 flex-col gap-3 overflow-y-auto scroll-thin p-3">
                {!selected ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <Columns3 className="h-7 w-7 text-ink-faint" />
                    <p className="mt-2 text-[12px] text-ink-muted">Select an element to edit its building details.</p>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex items-center justify-between">
                        <p className="text-[10px] uppercase tracking-wider text-ink-muted">Element</p>
                        <Badge>{selected.type}</Badge>
                      </div>
                      <p className="mt-1 truncate text-[13px] font-semibold text-ink">{selected.name}</p>
                      <p className="text-[10px] text-ink-faint">ID {selected.source_element_id ?? selected.id}</p>
                    </div>

                    <div className="space-y-2">
                      <Field label="Name">
                        <Input value={name} onChange={(event) => setName(event.target.value)} className="h-8 text-[12px]" />
                      </Field>
                      <Field label="Description">
                        <Input value={description} onChange={(event) => setDescription(event.target.value)} className="h-8 text-[12px]" />
                      </Field>
                      <Field label="Classification status">
                        <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-8 text-[12px]">
                          {STATUSES.map((option) => (
                            <option key={option} value={option}>{option.replace('_', ' ')}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Material">
                        <Select value={materialId} onChange={(event) => setMaterialId(event.target.value)} className="h-8 text-[12px]">
                          <option value="">— unassigned —</option>
                          {MATERIAL_LIBRARY.map((material) => (
                            <option key={material.id} value={material.id}>{material.name}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Floor">
                        <Select value={floorId} onChange={(event) => setFloorId(event.target.value)} className="h-8 text-[12px]">
                          <option value="">— unassigned —</option>
                          {(context.data?.floors ?? []).map((floor) => (
                            <option key={floor.id} value={floor.id}>{floor.name ?? 'Floor'}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Construction status">
                        <Input value={constructionStatus} onChange={(event) => setConstructionStatus(event.target.value)} placeholder="e.g. cast in situ" className="h-8 text-[12px]" />
                      </Field>
                      <Field label="Manufacturer information">
                        <Input value={manufacturer} onChange={(event) => setManufacturer(event.target.value)} placeholder="Optional" className="h-8 text-[12px]" />
                      </Field>
                    </div>

                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-ink-muted">Custom properties</p>
                      <div className="mt-1 space-y-1">
                        {customRows.map((row, index) => (
                          <div key={index} className="flex gap-1">
                            <Input
                              value={row.key}
                              onChange={(event) =>
                                setCustomRows((current) => current.map((entry, i) => (i === index ? { ...entry, key: event.target.value } : entry)))
                              }
                              placeholder="key"
                              className="h-7 w-[40%] text-[11px]"
                            />
                            <Input
                              value={row.value}
                              onChange={(event) =>
                                setCustomRows((current) => current.map((entry, i) => (i === index ? { ...entry, value: event.target.value } : entry)))
                              }
                              placeholder="value"
                              className="h-7 flex-1 text-[11px]"
                            />
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setCustomRows((current) => current.filter((_, i) => i !== index))}
                              aria-label="Remove property"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        ))}
                      </div>
                      <Button size="sm" variant="ghost" className="mt-1" onClick={() => setCustomRows((current) => [...current, { key: '', value: '' }])}>
                        <Plus className="h-3 w-3" /> Add property
                      </Button>
                    </div>

                    <div className="rounded-lg border border-hairline/70 p-2">
                      <p className="text-[10px] uppercase tracking-wider text-ink-muted">Calculated from geometry</p>
                      <p className="text-[9px] text-ink-faint">Read-only values derived from the linked drawing object.</p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1 text-[11px]">
                        {(
                          [
                            ['Length', selected.length_mm],
                            ['Width', selected.width_mm],
                            ['Height', selected.height_mm],
                            ['Depth', selected.depth_mm],
                            ['Thickness', selected.thickness_mm],
                            ['Position', selected.position_mm],
                            ['Area', selected.area_mm2],
                            ['Volume', selected.volume_mm3],
                            ['Perimeter', selected.perimeter_mm],
                            ['Count', selected.count],
                          ] as const
                        ).map(([label, value]) => (
                          <div key={label} className="flex justify-between gap-1">
                            <span className="text-ink-faint">{label}</span>
                            <span className="text-ink">{formatMm(value ?? null, units)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <Button variant="primary" onClick={() => save.mutate()} loading={save.isPending}>
                      Save element metadata
                    </Button>
                  </>
                )}
              </aside>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="panel flex flex-wrap items-center gap-2 p-3">
                <p className="text-[12px] text-ink-muted">
                  Geometry checks for wall/column, beam/column, slab/column and opening conflicts. Intentional structural connections are classified as
                  <Badge className="mx-1">connection</Badge> and excluded from hard clash reporting.
                </p>
                <Button className="ml-auto" variant="primary" onClick={() => runClashes.mutate()} loading={runClashes.isPending}>
                  <ShieldAlert className="h-3.5 w-3.5" /> Run detection
                </Button>
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="panel p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-muted">Live detection results</p>
                  <p className="text-[10px] text-ink-faint">
                    {detected.length} geometric conflicts · {highClashes.high} high · {highClashes.medium} medium · {highClashes.low} low ·{' '}
                    {detected.filter((record) => record.type === 'connection').length} intentional connections
                  </p>
                  <div className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto scroll-thin">
                    {detected.length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-ink-faint">No conflicts detected in the current geometry.</p>
                    ) : (
                      detected.slice(0, 80).map((record) => (
                        <div key={record.id} className="rounded-md border border-hairline/60 px-2 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <Badge tone={record.severity === 'high' ? 'danger' : record.severity === 'medium' ? 'warning' : 'neutral'}>
                              {clashSeverityLabel(record.severity)}
                            </Badge>
                            <span className="text-[11px] text-ink">{record.title}</span>
                          </div>
                          <p className="mt-0.5 text-[10px] text-ink-faint">
                            {record.type} · overlap {Math.round(record.overlapMm2).toLocaleString()} mm² · x {Math.round(record.point.x)} y {Math.round(record.point.y)} · z {(record.elevationMm / 1000).toFixed(2)} m
                          </p>
                          {record.note ? <p className="text-[10px] text-ink-muted">{record.note}</p> : null}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="panel p-3">
                  <p className="text-[10px] uppercase tracking-wider text-ink-muted">Recorded clashes</p>
                  <p className="text-[10px] text-ink-faint">Coordination records persist until resolved or suppressed. Suppressed pairs are skipped in later runs.</p>
                  <div className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto scroll-thin">
                    {(clashes.data?.clashes ?? []).length === 0 ? (
                      <p className="py-6 text-center text-[11px] text-ink-faint">No clash records stored for this drawing yet.</p>
                    ) : (
                      (clashes.data?.clashes ?? []).map((row) => (
                        <div key={row.id} className="rounded-md border border-hairline/60 px-2 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <Badge tone={row.severity === 'high' || row.severity === 'critical' ? 'danger' : row.severity === 'medium' ? 'warning' : 'neutral'}>
                              {row.severity}
                            </Badge>
                            <span className="text-[11px] text-ink">{row.title ?? row.kind ?? 'Clash'}</span>
                            <Badge className="ml-auto">{row.status}</Badge>
                          </div>
                          <p className="mt-0.5 text-[10px] text-ink-faint">
                            {row.type} · detected {new Date(row.detected_at).toLocaleString()}
                          </p>
                          <div className="mt-1 flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => updateClash.mutate({ id: row.id, status: 'resolved', note: 'Resolved in coordination review' })}
                            >
                              Resolve
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => updateClash.mutate({ id: row.id, status: 'suppressed' })}>
                              Suppress
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function detectionsBySeverity(records: ClashRecord[]): { high: number; medium: number; low: number } {
  return records.reduce(
    (counts, record) => {
      counts[record.severity] += 1;
      return counts;
    },
    { high: 0, medium: 0, low: 0 },
  );
}
