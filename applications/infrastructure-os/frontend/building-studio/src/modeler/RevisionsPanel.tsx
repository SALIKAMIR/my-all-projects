import { useMemo, useState } from 'react';
import { GitCompare, History, RotateCcw, Save, Trash2 } from 'lucide-react';
import { diffRevisions } from './revisions';
import type { ModelRevision, ModelRevisionTotals, SceneObject } from './scene-model';
import './modeler.css';

function money(value: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

function volume(value: number): string {
  return `${value.toFixed(2)} m³`;
}

function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/**
 * Named model revisions stored inside the same model document.
 * Comparing is a real object-by-object diff against the live scene; restoring
 * replaces the scene through the normal commit path, so it is undoable.
 */
export function RevisionsPanel({
  revisions,
  objects,
  totals,
  onCapture,
  onRestore,
  onDelete,
}: {
  revisions: ModelRevision[];
  objects: SceneObject[];
  totals: ModelRevisionTotals;
  onCapture: (name: string, note?: string) => void;
  onRestore: (revision: ModelRevision) => void;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [compareId, setCompareId] = useState<string | null>(revisions[0]?.id ?? null);

  const compared = revisions.find((revision) => revision.id === compareId) ?? revisions[0] ?? null;
  const diff = useMemo(
    () => (compared ? diffRevisions({ objects: compared.objects, totals: compared.totals }, { objects, totals }) : null),
    [compared, objects, totals],
  );

  return (
    <div className="mws-revisions">
      <div className="mws-rev-capture">
        <input
          className="mws-input"
          placeholder="Revision name (e.g. Tender issue A)"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <input
          className="mws-input"
          placeholder="Optional note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <button
          type="button"
          className="mws-btn mws-btn-primary"
          onClick={() => {
            onCapture(name, note);
            setName('');
            setNote('');
          }}
        >
          <Save size={12} /> Capture current state
        </button>
        <p className="mws-muted">
          Snapshot includes every object, its parametric source, materials, modifiers and transforms. It is saved with the
          model.
        </p>
      </div>

      {revisions.length === 0 ? (
        <p className="mws-muted">No revisions yet. Capture one before a major change so you can compare or restore it.</p>
      ) : (
        <div className="mws-rev-list">
          {revisions.map((revision) => (
            <div key={revision.id} className={`mws-rev-row${revision.id === compared?.id ? ' is-active' : ''}`}>
              <button type="button" className="mws-rev-main" onClick={() => setCompareId(revision.id)}>
                <History size={12} />
                <span>
                  <strong>{revision.name}</strong>
                  <em>
                    {when(revision.createdAt)} · {revision.totals.objects} objects · {volume(revision.totals.volumeM3)}
                  </em>
                </span>
              </button>
              <button type="button" className="mws-mini-btn" title="Restore this revision (undoable)" onClick={() => onRestore(revision)}>
                <RotateCcw size={11} />
              </button>
              <button type="button" className="mws-mini-btn" title="Delete revision snapshot" onClick={() => onDelete(revision.id)}>
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      {compared && diff ? (
        <div className="mws-rev-compare">
          <div className="mws-rev-compare-head">
            <GitCompare size={12} />
            <span>
              <strong>{compared.name}</strong> → current scene
            </span>
          </div>
          <div className="mws-rev-counts">
            <span>
              <b className="is-added">+{diff.added.length}</b> added
            </span>
            <span>
              <b className="is-removed">−{diff.removed.length}</b> removed
            </span>
            <span>
              <b>{diff.modified.length}</b> modified
            </span>
          </div>
          <div className="mws-rev-deltas">
            <span>
              Volume <b>{diff.volumeDeltaM3 >= 0 ? '+' : ''}{diff.volumeDeltaM3.toFixed(2)} m³</b>
            </span>
            <span>
              Cost <b>{money(diff.costDeltaInr)}</b>
            </span>
          </div>
          {diff.added.length + diff.removed.length + diff.modified.length === 0 ? (
            <p className="mws-muted">This revision matches the current scene exactly.</p>
          ) : (
            <ul className="mws-rev-changes">
              {diff.added.slice(0, 6).map((entry) => (
                <li key={`add-${entry.id}`} className="is-added">
                  + {entry.name}
                </li>
              ))}
              {diff.removed.slice(0, 6).map((entry) => (
                <li key={`rem-${entry.id}`} className="is-removed">
                  − {entry.name}
                </li>
              ))}
              {diff.modified.slice(0, 8).map((entry) => (
                <li key={`mod-${entry.id}`}>
                  ~ {entry.name}: {entry.fields.join(', ')}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
