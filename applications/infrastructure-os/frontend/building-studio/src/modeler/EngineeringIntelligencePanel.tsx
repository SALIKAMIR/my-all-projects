import { useEffect, useMemo, useState } from 'react';
import type { SceneObject } from './scene-model';
import {
  emptyEngineeringIntelligence,
  type EngineeringIntelligenceData,
  type Alignment,
  type TerrainSurface,
  type ConstructionActivity,
  type CostRecord,
  type QualityInspection,
  type AssetRecord,
  type DrawingLink,
  type ValidationIssue,
  type EarthworkResult,
  computeEarthwork,
  validateEngineering,
  costSummary,
  activityDurationDays,
  buildProjectReport,
} from './engineering-intelligence';

interface Props {
  data: EngineeringIntelligenceData | undefined;
  objects: SceneObject[];
  onChange: (next: EngineeringIntelligenceData) => void;
}

const TABS = ['Design', 'Alignments', 'Terrain', '4D', '5D', 'Quality', 'Assets', 'Drawings', 'Validation', 'Report'] as const;
type Tab = (typeof TABS)[number];

export function EngineeringIntelligencePanel({ data, objects, onChange }: Props) {
  const ei = data ?? emptyEngineeringIntelligence();
  const [tab, setTab] = useState<Tab>('Design');
  const [draft, setDraft] = useState<EngineeringIntelligenceData>(ei);
  useEffect(() => { setDraft(data ?? emptyEngineeringIntelligence()); }, [data]);

  // Keep draft in sync when document changes externally.
  // (Simple: reset when data identity changes is handled by parent remount via key.)

  const commit = (next: EngineeringIntelligenceData) => {
    setDraft(next);
    onChange(next);
  };

  const issues = useMemo(() => validateEngineering(draft, objects), [draft, objects]);
  // Auto-store validation into draft when it changes? Keep separate to avoid loops; show computed.

  return (
    <div className="mws-ei">
      <div className="mws-ei-tabs">
        {TABS.map((t) => (
          <button key={t} type="button" className={`mws-ei-tab${tab === t ? ' is-active' : ''}`} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="mws-ei-body">
        {tab === 'Design' && <DesignTab data={draft} objects={objects} onChange={commit} />}
        {tab === 'Alignments' && <AlignmentsTab data={draft} onChange={commit} />}
        {tab === 'Terrain' && <TerrainTab data={draft} onChange={commit} />}
        {tab === '4D' && <ActivitiesTab data={draft} objects={objects} onChange={commit} />}
        {tab === '5D' && <CostsTab data={draft} objects={objects} onChange={commit} />}
        {tab === 'Quality' && <QualityTab data={draft} objects={objects} onChange={commit} />}
        {tab === 'Assets' && <AssetsTab data={draft} objects={objects} onChange={commit} />}
        {tab === 'Drawings' && <DrawingsTab data={draft} objects={objects} onChange={commit} />}
        {tab === 'Validation' && <ValidationTab issues={issues} data={draft} onChange={commit} />}
        {tab === 'Report' && <ReportTab data={draft} objects={objects} />}
      </div>
    </div>
  );
}

function DesignTab({ data, objects, onChange }: { data: EngineeringIntelligenceData; objects: SceneObject[]; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [objectId, setObjectId] = useState(objects[0]?.id ?? '');
  const [discipline, setDiscipline] = useState('structural');
  const [standard, setStandard] = useState('');
  const [paramKey, setParamKey] = useState('');
  const [paramVal, setParamVal] = useState('');

  const add = () => {
    if (!objectId) return;
    const existing = data.designs.filter((d) => d.objectId !== objectId);
    const prev = data.designs.find((d) => d.objectId === objectId);
    const params = { ...(prev?.parameters ?? {}) };
    if (paramKey.trim()) params[paramKey.trim()] = paramVal;
    onChange({
      ...data,
      designs: [...existing, { objectId, discipline, designStandard: standard, parameters: params, assumptions: prev?.assumptions ?? [], limitations: prev?.limitations ?? ['User-provided design parameters; not a certified calculation.'], updatedAt: new Date().toISOString() }],
    });
  };

  return (
    <div>
      <p className="mws-muted">Attach engineering design parameters to a model object. Values are user-entered; no calculation is performed.</p>
      <label className="mws-label">Object
        <select value={objectId} onChange={(e) => setObjectId(e.target.value)}>
          {objects.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      <label className="mws-label">Discipline
        <input value={discipline} onChange={(e) => setDiscipline(e.target.value)} />
      </label>
      <label className="mws-label">Design standard (label only)
        <input value={standard} onChange={(e) => setStandard(e.target.value)} placeholder="e.g. IRC / IS / user-defined" />
      </label>
      <label className="mws-label">Parameter key
        <input value={paramKey} onChange={(e) => setParamKey(e.target.value)} />
      </label>
      <label className="mws-label">Parameter value
        <input value={paramVal} onChange={(e) => setParamVal(e.target.value)} />
      </label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Save design info</button>
      <div className="mws-ei-list">
        {data.designs.map((d) => (
          <div key={d.objectId} className="mws-ei-row">
            <strong>{objects.find((o) => o.id === d.objectId)?.name ?? d.objectId}</strong>
            <span>{d.discipline} · {d.designStandard || 'no standard'}</span>
            <span>{Object.keys(d.parameters).length} params</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AlignmentsTab({ data, onChange }: { data: EngineeringIntelligenceData; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [name, setName] = useState('');
  const [width, setWidth] = useState('7');
  const [lanes, setLanes] = useState('2');
  const [pts, setPts] = useState('');

  const add = () => {
    if (!name.trim()) return;
    const points = pts.split(';').map((s) => s.trim()).filter(Boolean).map((s, i) => {
      const [x, y, z] = s.split(',').map((n) => Number(n.trim()));
      return { stationM: i * 20, x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0, z: Number.isFinite(z) ? z : 0 };
    });
    const a: Alignment = { id: `aln_${Date.now()}`, name: name.trim(), kind: 'combined', widthM: Number(width) || 7, lanes: Number(lanes) || 2, points, notes: '' };
    onChange({ ...data, alignments: [...data.alignments, a] });
    setName(''); setPts('');
  };

  return (
    <div>
      <p className="mws-muted">Horizontal/vertical alignment as stationed points (x,y,z). Enter points as "x,y,z; x,y,z".</p>
      <label className="mws-label">Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mws-label">Width (m) <input value={width} onChange={(e) => setWidth(e.target.value)} /></label>
      <label className="mws-label">Lanes <input value={lanes} onChange={(e) => setLanes(e.target.value)} /></label>
      <label className="mws-label">Points <input value={pts} onChange={(e) => setPts(e.target.value)} placeholder="0,0,0; 20,0,0.5; 40,5,1" /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Add alignment</button>
      <div className="mws-ei-list">
        {data.alignments.map((a) => (
          <div key={a.id} className="mws-ei-row">
            <strong>{a.name}</strong>
            <span>{a.points.length} points · {a.widthM}m · {a.lanes} lanes</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function TerrainTab({ data, onChange }: { data: EngineeringIntelligenceData; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'existing' | 'proposed'>('existing');
  const [pts, setPts] = useState('');
  const [spacing, setSpacing] = useState('1');

  const addSurface = () => {
    if (!name.trim()) return;
    const points = pts.split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
      const [x, y, z] = s.split(',').map((n) => Number(n.trim()));
      return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0, z: Number.isFinite(z) ? z : 0 };
    });
    const surf: TerrainSurface = { id: `trn_${Date.now()}`, name: name.trim(), kind, points, method: 'user-entered survey points' };
    onChange({ ...data, terrain: [...data.terrain, surf] });
    setName(''); setPts('');
  };

  const runEarthwork = () => {
    const existing = data.terrain.find((t) => t.kind === 'existing') ?? null;
    const proposed = data.terrain.find((t) => t.kind === 'proposed') ?? null;
    const res = computeEarthwork(existing, proposed, Number(spacing) || 1);
    onChange({ ...data, earthwork: res });
  };

  return (
    <div>
      <p className="mws-muted">Survey points (x,y,z). Earthwork uses a simple grid method (see limitations).</p>
      <label className="mws-label">Surface name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mws-label">Kind
        <select value={kind} onChange={(e) => setKind(e.target.value as 'existing' | 'proposed')}>
          <option value="existing">Existing</option>
          <option value="proposed">Proposed</option>
        </select>
      </label>
      <label className="mws-label">Points <input value={pts} onChange={(e) => setPts(e.target.value)} placeholder="0,0,0; 10,0,2; 10,10,2.5" /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={addSurface}>Add surface</button>
      <div className="mws-ei-list">
        {data.terrain.map((t) => <div key={t.id} className="mws-ei-row"><strong>{t.name}</strong><span>{t.kind} · {t.points.length} pts</span></div>)}
      </div>
      <hr />
      <label className="mws-label">Grid spacing (m) <input value={spacing} onChange={(e) => setSpacing(e.target.value)} /></label>
      <button type="button" className="mws-btn" onClick={runEarthwork}>Compute earthwork</button>
      {data.earthwork && (
        <div className="mws-ei-row">
          <strong>Cut {data.earthwork.cutM3} m³ · Fill {data.earthwork.fillM3} m³ · Net {data.earthwork.netM3} m³</strong>
          <span>{data.earthwork.cellCount} cells · {data.earthwork.method}</span>
          <ul>{data.earthwork.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      )}
    </div>
  );
}

function ActivitiesTab({ data, objects, onChange }: { data: EngineeringIntelligenceData; objects: SceneObject[]; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [name, setName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [phase, setPhase] = useState('');
  const [objIds, setObjIds] = useState('');

  const add = () => {
    if (!name.trim()) return;
    const a: ConstructionActivity = {
      id: `act_${Date.now()}`,
      name: name.trim(),
      start: start || new Date().toISOString().slice(0, 10),
      end: end || new Date().toISOString().slice(0, 10),
      status: 'not_started',
      dependencyIds: [],
      objectIds: objIds.split(',').map((s) => s.trim()).filter(Boolean),
      phase: phase.trim(),
      notes: '',
    };
    onChange({ ...data, activities: [...data.activities, a] });
    setName(''); setStart(''); setEnd(''); setPhase(''); setObjIds('');
  };

  const setStatus = (id: string, status: ConstructionActivity['status']) => {
    onChange({ ...data, activities: data.activities.map((a) => (a.id === id ? { ...a, status } : a)) });
  };

  return (
    <div>
      <p className="mws-muted">Link model objects to construction activities. Durations derived from dates.</p>
      <label className="mws-label">Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mws-label">Start <input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label className="mws-label">End <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
      <label className="mws-label">Phase <input value={phase} onChange={(e) => setPhase(e.target.value)} /></label>
      <label className="mws-label">Object ids (comma) <input value={objIds} onChange={(e) => setObjIds(e.target.value)} /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Add activity</button>
      <div className="mws-ei-list">
        {data.activities.map((a) => (
          <div key={a.id} className="mws-ei-row">
            <strong>{a.name}</strong>
            <span>{a.start} → {a.end} ({activityDurationDays(a)} d) · {a.objectIds.length} objs</span>
            <select value={a.status} onChange={(e) => setStatus(a.id, e.target.value as ConstructionActivity['status'])}>
              <option value="not_started">not started</option>
              <option value="in_progress">in progress</option>
              <option value="complete">complete</option>
              <option value="delayed">delayed</option>
              <option value="on_hold">on hold</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function CostsTab({ data, objects, onChange }: { data: EngineeringIntelligenceData; objects: SceneObject[]; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('material');
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('nr');
  const [rate, setRate] = useState('');
  const [status, setStatus] = useState<CostRecord['status']>('manual');
  const [objId, setObjId] = useState('');

  const add = () => {
    if (!label.trim()) return;
    const r = rate.trim() ? Number(rate) : null;
    const q = Number(qty) || 0;
    const total = r != null && Number.isFinite(r) ? q * r : null;
    const c: CostRecord = { id: `cost_${Date.now()}`, label: label.trim(), category, quantity: q, unit, rate: r, total, status, source: 'user-entered', objectId: objId || null, activityId: null };
    onChange({ ...data, costs: [...data.costs, c] });
    setLabel(''); setRate('');
  };

  const cs = costSummary(data.costs);

  return (
    <div>
      <p className="mws-muted">Cost records. Rates are user-entered; no market prices are invented. Status distinguishes calculated/estimated/manual.</p>
      <label className="mws-label">Label <input value={label} onChange={(e) => setLabel(e.target.value)} /></label>
      <label className="mws-label">Category <input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
      <label className="mws-label">Quantity <input value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      <label className="mws-label">Unit <input value={unit} onChange={(e) => setUnit(e.target.value)} /></label>
      <label className="mws-label">Rate (user) <input value={rate} onChange={(e) => setRate(e.target.value)} placeholder="leave blank if unknown" /></label>
      <label className="mws-label">Status
        <select value={status} onChange={(e) => setStatus(e.target.value as CostRecord['status'])}>
          <option value="calculated">calculated</option>
          <option value="estimated">estimated</option>
          <option value="manual">manual</option>
          <option value="unavailable">unavailable</option>
        </select>
      </label>
      <label className="mws-label">Object id <input value={objId} onChange={(e) => setObjId(e.target.value)} /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Add cost record</button>
      <div className="mws-ei-row"><strong>Total ₹{cs.total}</strong><span>unavailable: {cs.unavailable}</span></div>
      <div className="mws-ei-list">
        {data.costs.map((c) => <div key={c.id} className="mws-ei-row"><strong>{c.label}</strong><span>{c.quantity} {c.unit} · {c.rate ?? '—'} · {c.total ?? '—'} · {c.status}</span></div>)}
      </div>
    </div>
  );
}

function QualityTab({ data, objects, onChange }: { data: EngineeringIntelligenceData; objects: SceneObject[]; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('inspection');
  const [objId, setObjId] = useState('');
  const [actId, setActId] = useState('');
  const [notes, setNotes] = useState('');

  const add = () => {
    if (!title.trim()) return;
    const i: QualityInspection = { id: `insp_${Date.now()}`, title: title.trim(), category, status: 'open', objectId: objId || null, activityId: actId || null, notes, createdAt: new Date().toISOString() };
    onChange({ ...data, inspections: [...data.inspections, i] });
    setTitle(''); setNotes('');
  };

  const setStatus = (id: string, status: QualityInspection['status']) => {
    onChange({ ...data, inspections: data.inspections.map((i) => (i.id === id ? { ...i, status } : i)) });
  };

  return (
    <div>
      <p className="mws-muted">Inspection records linked to objects/activities. Recorded inspections are not certified approvals.</p>
      <label className="mws-label">Title <input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="mws-label">Category <input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
      <label className="mws-label">Object id <input value={objId} onChange={(e) => setObjId(e.target.value)} /></label>
      <label className="mws-label">Activity id <input value={actId} onChange={(e) => setActId(e.target.value)} /></label>
      <label className="mws-label">Notes <input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Add inspection</button>
      <div className="mws-ei-list">
        {data.inspections.map((i) => (
          <div key={i.id} className="mws-ei-row">
            <strong>{i.title}</strong>
            <span>{i.category} · {i.objectId ?? 'no object'}</span>
            <select value={i.status} onChange={(e) => setStatus(i.id, e.target.value as QualityInspection['status'])}>
              <option value="open">open</option>
              <option value="passed">passed</option>
              <option value="failed">failed</option>
              <option value="closed">closed</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function AssetsTab({ data, objects, onChange }: { data: EngineeringIntelligenceData; objects: SceneObject[]; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('structure');
  const [objId, setObjId] = useState('');
  const [status, setStatus] = useState<AssetRecord['status']>('planned');
  const [installDate, setInstallDate] = useState('');

  const add = () => {
    if (!name.trim()) return;
    const a: AssetRecord = { id: `asset_${Date.now()}`, name: name.trim(), category, objectId: objId || null, status, installDate: installDate || null, notes: '' };
    onChange({ ...data, assets: [...data.assets, a] });
    setName('');
  };

  const updateStatus = (id: string, s: AssetRecord['status']) => {
    onChange({ ...data, assets: data.assets.map((a) => (a.id === id ? { ...a, status: s } : a)) });
  };

  return (
    <div>
      <p className="mws-muted">Asset lifecycle records linked to model objects. Manually maintained unless integrations exist.</p>
      <label className="mws-label">Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="mws-label">Category <input value={category} onChange={(e) => setCategory(e.target.value)} /></label>
      <label className="mws-label">Object id <input value={objId} onChange={(e) => setObjId(e.target.value)} /></label>
      <label className="mws-label">Status
        <select value={status} onChange={(e) => setStatus(e.target.value as AssetRecord['status'])}>
          <option value="planned">planned</option>
          <option value="installed">installed</option>
          <option value="commissioned">commissioned</option>
          <option value="operational">operational</option>
          <option value="maintenance">maintenance</option>
          <option value="retired">retired</option>
        </select>
      </label>
      <label className="mws-label">Install date <input type="date" value={installDate} onChange={(e) => setInstallDate(e.target.value)} /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Add asset</button>
      <div className="mws-ei-list">
        {data.assets.map((a) => (
          <div key={a.id} className="mws-ei-row">
            <strong>{a.name}</strong>
            <span>{a.category} · {a.objectId ?? 'no object'}</span>
            <select value={a.status} onChange={(e) => updateStatus(a.id, e.target.value as AssetRecord['status'])}>
              <option value="planned">planned</option>
              <option value="installed">installed</option>
              <option value="commissioned">commissioned</option>
              <option value="operational">operational</option>
              <option value="maintenance">maintenance</option>
              <option value="retired">retired</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

function DrawingsTab({ data, objects, onChange }: { data: EngineeringIntelligenceData; objects: SceneObject[]; onChange: (d: EngineeringIntelligenceData) => void }) {
  const [title, setTitle] = useState('');
  const [view, setView] = useState('plan');
  const [rev, setRev] = useState('A');
  const [objIds, setObjIds] = useState('');

  const add = () => {
    if (!title.trim()) return;
    const d: DrawingLink = { id: `drw_${Date.now()}`, title: title.trim(), view, objectIds: objIds.split(',').map((s) => s.trim()).filter(Boolean), revision: rev, updatedAt: new Date().toISOString() };
    onChange({ ...data, drawingLinks: [...data.drawingLinks, d] });
    setTitle('');
  };

  return (
    <div>
      <p className="mws-muted">Drawing sheet links to model objects. Model changes should trigger review of linked sheets.</p>
      <label className="mws-label">Title <input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="mws-label">View <input value={view} onChange={(e) => setView(e.target.value)} placeholder="plan/elevation/section" /></label>
      <label className="mws-label">Revision <input value={rev} onChange={(e) => setRev(e.target.value)} /></label>
      <label className="mws-label">Object ids (comma) <input value={objIds} onChange={(e) => setObjIds(e.target.value)} /></label>
      <button type="button" className="mws-btn mws-btn-primary" onClick={add}>Add drawing link</button>
      <div className="mws-ei-list">
        {data.drawingLinks.map((d) => <div key={d.id} className="mws-ei-row"><strong>{d.title}</strong><span>{d.view} · rev {d.revision} · {d.objectIds.length} objs</span></div>)}
      </div>
    </div>
  );
}

function ValidationTab({ issues, data, onChange }: { issues: ValidationIssue[]; data: EngineeringIntelligenceData; onChange: (d: EngineeringIntelligenceData) => void }) {
  const store = () => onChange({ ...data, validation: issues, lastValidatedAt: new Date().toISOString() });
  return (
    <div>
      <p className="mws-muted">Validation issues computed from current data. Store them into the document for traceability.</p>
      <button type="button" className="mws-btn mws-btn-primary" onClick={store}>Store validation snapshot</button>
      <div className="mws-ei-list">
        {issues.length === 0 && <p className="mws-muted">No issues found.</p>}
        {issues.map((i) => <div key={i.id} className="mws-ei-row"><strong>[{i.severity}]</strong><span>{i.message}</span><span>{i.source}</span></div>)}
      </div>
      {data.lastValidatedAt && <p className="mws-muted">Last stored: {data.lastValidatedAt}</p>}
    </div>
  );
}

function ReportTab({ data, objects }: { data: EngineeringIntelligenceData; objects: SceneObject[] }) {
  const report = buildProjectReport(data, objects);
  const download = () => {
    const blob = new Blob([report], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'engineering-report.txt';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div>
      <p className="mws-muted">Text report generated from current data. No invented results.</p>
      <button type="button" className="mws-btn mws-btn-primary" onClick={download}>Download report (.txt)</button>
      <pre className="mws-ei-report">{report}</pre>
    </div>
  );
}
