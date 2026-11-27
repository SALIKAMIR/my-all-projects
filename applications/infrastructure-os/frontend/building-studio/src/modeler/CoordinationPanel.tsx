import { useState } from 'react';
import { AlertTriangle, Crosshair, Play, ShieldAlert } from 'lucide-react';
import { detectCoordination, type CoordinationReport } from './coordination';
import type { CoordinationNote, CoordinationStatus, SceneObject } from './scene-model';
import './modeler.css';

const STATUS_LABEL: Record<CoordinationStatus, string> = {
  open: 'Open',
  reviewing: 'Reviewing',
  resolved: 'Resolved',
};

/**
 * Geometry-based coordination review for the current model.
 *
 * The report separates surface intersections from clearance warnings and from
 * bounding-only fallbacks, and never labels a geometric overlap as an
 * engineering defect. Issue status/comments are keyed by the object pair and
 * stored in the model document, so they survive save/reopen.
 */
export function CoordinationPanel({
  objects,
  sceneKey,
  notes,
  onSelect,
  onNote,
}: {
  objects: SceneObject[];
  sceneKey: string;
  notes: Record<string, CoordinationNote>;
  onSelect: (ids: string[]) => void;
  onNote: (key: string, patch: Partial<CoordinationNote>) => void;
}) {
  const [clearance, setClearance] = useState(0.1);
  const [includeInternals, setIncludeInternals] = useState(false);
  const [report, setReport] = useState<CoordinationReport | null>(null);
  const [runKey, setRunKey] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const run = () => {
    setRunning(true);
    // Defer so the button state paints before the geometry test starts.
    window.setTimeout(() => {
      try {
        setReport(detectCoordination(objects, { clearanceM: clearance, includeAssemblyInternals: includeInternals }));
        setRunKey(sceneKey);
      } finally {
        setRunning(false);
      }
    }, 0);
  };

  const stale = report !== null && runKey !== sceneKey;

  return (
    <div className="mws-coord">
      <div className="mws-coord-controls">
        <label className="mws-field">
          <span>Working clearance (m)</span>
          <input
            className="mws-input"
            type="number"
            min={0}
            step={0.05}
            value={clearance}
            onChange={(event) => setClearance(Math.max(0, Number(event.target.value) || 0))}
          />
        </label>
        <label className="mws-check">
          <input type="checkbox" checked={includeInternals} onChange={(event) => setIncludeInternals(event.target.checked)} />
          Include parts inside the same assembly
        </label>
        <button type="button" className="mws-btn mws-btn-primary" onClick={run} disabled={running}>
          <Play size={12} /> {running ? 'Checking geometry…' : 'Run coordination check'}
        </button>
      </div>

      {report ? (
        <>
          {stale ? (
            <p className="mws-asm-warn">
              <AlertTriangle size={11} /> Geometry changed after this check. Re-run to refresh the issue list.
            </p>
          ) : null}
          <div className="mws-coord-summary">
            <span>
              <b>{report.issues.filter((issue) => issue.kind === 'intersection').length}</b> intersections
            </span>
            <span>
              <b>{report.issues.filter((issue) => issue.kind === 'clearance').length}</b> clearance warnings
            </span>
            <span>
              <b>{report.checkedObjects}</b> objects checked
            </span>
          </div>
          {report.issues.length === 0 ? (
            <p className="mws-muted">No spatial overlaps or clearance warnings were found in the checked geometry.</p>
          ) : (
            <div className="mws-coord-list">
              {report.issues.map((issue) => {
                const note = notes[issue.key] ?? { status: 'open' as CoordinationStatus };
                return (
                  <div key={issue.key} className={`mws-coord-issue is-${issue.kind}`}>
                    <div className="mws-coord-issue-head">
                      {issue.kind === 'intersection' ? <ShieldAlert size={12} /> : <AlertTriangle size={12} />}
                      <span>
                        <strong>{issue.aName}</strong> ↔ <strong>{issue.bName}</strong>
                      </span>
                      <em>{issue.kind === 'intersection' ? 'intersection' : 'clearance'}</em>
                    </div>
                    <div className="mws-coord-issue-meta">
                      <span>
                        {issue.kind === 'intersection'
                          ? `overlap ≈ ${issue.measureM.toFixed(3)} m`
                          : `gap ${issue.measureM.toFixed(3)} m`}
                      </span>
                      <span>
                        test: {issue.method === 'mesh' ? 'triangle surfaces' : 'bounding volumes'}
                      </span>
                      <button type="button" className="mws-mini-btn" title="Select both objects" onClick={() => onSelect([issue.aId, issue.bId])}>
                        <Crosshair size={11} /> Select
                      </button>
                    </div>
                    <div className="mws-coord-issue-actions">
                      <select
                        className="mws-select"
                        value={note.status}
                        onChange={(event) => onNote(issue.key, { status: event.target.value as CoordinationStatus })}
                      >
                        {(Object.keys(STATUS_LABEL) as CoordinationStatus[]).map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABEL[status]}
                          </option>
                        ))}
                      </select>
                      <input
                        className="mws-input"
                        placeholder="Review note…"
                        defaultValue={note.note ?? ''}
                        onBlur={(event) => {
                          if ((note.note ?? '') !== event.target.value) onNote(issue.key, { note: event.target.value });
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <div className="mws-asm-note">
            <ul>
              {report.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        </>
      ) : (
        <p className="mws-muted">
          Runs a real geometry test on visible, non-helper objects. Same-assembly parts are skipped by default because they
          are modelled to touch. Results are coordination prompts, not safety certification.
        </p>
      )}
    </div>
  );
}
