import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Boxes, Plus, RefreshCw, Unlink } from 'lucide-react';
import {
  INFRASTRUCTURE_DEFS,
  assemblyIdOf,
  defaultParams,
  definitionFor,
  generate,
  instantiateInfrastructure,
  summariseParts,
  type InfrastructureKind,
  type ParamBag,
  type ParamField,
} from './infrastructure';
import type { SceneObject } from './scene-model';
import './modeler.css';

function format(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 100000) return Math.round(value).toLocaleString('en-IN');
  return value.toFixed(digits).replace(/\.0+$/, '');
}

function FieldControl({
  field,
  value,
  onChange,
}: {
  field: ParamField;
  value: number | string;
  onChange: (value: number | string) => void;
}) {
  if (field.type === 'text') {
    return (
      <label className="mws-field">
        <span>{field.label}</span>
        <textarea
          className="mws-input mws-textarea"
          rows={3}
          value={typeof value === 'string' ? value : String(value ?? '')}
          onChange={(event) => onChange(event.target.value)}
          spellCheck={false}
        />
        {field.hint ? <em className="mws-field-hint">{field.hint}</em> : null}
      </label>
    );
  }
  if (field.type === 'select' || field.type === 'material') {
    return (
      <label className="mws-field">
        <span>{field.label}</span>
        <select className="mws-select" value={String(value ?? '')} onChange={(event) => onChange(event.target.value)}>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {field.hint ? <em className="mws-field-hint">{field.hint}</em> : null}
      </label>
    );
  }
  return (
    <label className="mws-asm-param">
      <span>
        {field.label}
        {field.unit ? <em> ({field.unit})</em> : null}
      </span>
      <input
        type="number"
        className="mws-input"
        value={Number.isFinite(Number(value)) ? Number(value) : ''}
        step={field.step ?? 0.1}
        min={field.min}
        max={field.max}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

/**
 * Parametric infrastructure authoring + editing.
 *
 * Creating: pick a type, tune parameters, watch the real generated geometry's
 * measured take-off, then insert it through the shared placement engine.
 *
 * Editing: selecting any part of a parametric assembly loads its stored source
 * parameters. "Update model" regenerates every part of that assembly in place,
 * keeping object ids, so undo/redo and save/reopen stay coherent.
 */
export function InfrastructurePanel({
  selected,
  onInsert,
  onRebuild,
  onConvert,
}: {
  selected: SceneObject[];
  onInsert: (objects: SceneObject[], label: string) => void;
  onRebuild: (assemblyId: string, params: ParamBag) => void;
  onConvert: (assemblyId: string) => void;
}) {
  const selectedAssembly = assemblyIdOf(selected.find((object) => object.parametric) ?? null);
  const selectedObject = selected.find((object) => object.parametric);
  const sourceSignature = selectedObject?.parametric ? JSON.stringify(selectedObject.parametric.params) : null;
  const [kind, setKind] = useState<InfrastructureKind>('road');
  const [params, setParams] = useState<ParamBag>(() => defaultParams('road'));
  const lastLoaded = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedAssembly) {
      lastLoaded.current = null;
      return;
    }
    // Reload when the selection changes *or* the stored source changes (undo/
    // redo, reopening a saved model). Typing in a field does not touch the
    // document, so this never clobbers in-progress edits.
    const key = `${selectedAssembly}:${sourceSignature ?? ''}`;
    if (lastLoaded.current === key) return;
    lastLoaded.current = key;
    const source = selectedObject?.parametric;
    if (source) {
      setKind(source.kind);
      setParams({ ...defaultParams(source.kind), ...source.params });
    }
  }, [selectedAssembly, selectedObject, sourceSignature]);

  const definition = definitionFor(kind);
  const editing = Boolean(selectedAssembly);

  const preview = useMemo(() => generate(kind, params), [kind, params]);
  const totals = useMemo(() => summariseParts(preview.parts), [preview]);
  const errorNote = preview.parts.length === 0 ? preview.notes[0] ?? 'This parameter set produces no geometry.' : null;

  const update = (key: string, value: number | string) => {
    setParams((current) => ({ ...current, [key]: value }));
  };

  const chooseKind = (next: InfrastructureKind) => {
    setKind(next);
    setParams(defaultParams(next));
    lastLoaded.current = null;
  };

  const insert = () => {
    const created = instantiateInfrastructure(kind, params);
    if (!created.objects.length) return;
    onInsert(created.objects, `${definition.name} — ${created.objects.length} editable parts.`);
  };

  return (
    <div className="mws-infra">
      <div className="mws-infra-kinds">
        {INFRASTRUCTURE_DEFS.map((entry) => (
          <button
            key={entry.kind}
            type="button"
            className={`mws-infra-kind${entry.kind === kind ? ' is-active' : ''}`}
            onClick={() => chooseKind(entry.kind)}
            title={entry.description}
          >
            <span>{entry.name}</span>
            <em>{entry.category}</em>
          </button>
        ))}
      </div>

      {editing ? (
        <div className="mws-infra-editing">
          <RefreshCw size={12} />
          <span>
            Editing the selected <strong>{definitionFor(kind).name}</strong> assembly. Changes regenerate every part and
            keep object ids.
          </span>
        </div>
      ) : null}

      <p className="mws-asm-desc">{definition.description}</p>

      <div className="mws-infra-fields">
        {definition.fields.map((field) => (
          <FieldControl key={field.key} field={field} value={params[field.key]} onChange={(value) => update(field.key, value)} />
        ))}
      </div>

      <div className="mws-asm-section">
        <span className="mws-asm-heading">Live take-off from the generated geometry</span>
        {errorNote ? (
          <p className="mws-asm-warn">
            <AlertTriangle size={11} /> {errorNote}
          </p>
        ) : (
          <>
            <div className="mws-asm-totals">
              <span className="mws-asm-total">
                <b>{format(totals.volumeM3, 2)}</b> m³ <em>Measured volume</em>
              </span>
              <span className="mws-asm-total">
                <b>{format(totals.surfaceM2, 1)}</b> m² <em>Measured surface</em>
              </span>
              <span className="mws-asm-total">
                <b>{totals.parts}</b> <em>Independent parts</em>
              </span>
            </div>
            {totals.measuredParts < totals.parts ? (
              <p className="mws-asm-warn">
                {totals.parts - totals.measuredParts} part(s) could not be measured as closed solids; their volume is not
                included.
              </p>
            ) : null}
          </>
        )}
        <details className="mws-asm-note" open>
          <summary>Assumptions & limitations</summary>
          <ul>
            {preview.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
            {definition.limitations.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </details>
      </div>

      {editing ? (
        <div className="mws-infra-actions">
          <button
            type="button"
            className="mws-btn mws-btn-primary"
            onClick={() => onRebuild(selectedAssembly!, params)}
            disabled={Boolean(errorNote)}
          >
            <RefreshCw size={12} /> Update model
          </button>
          <button
            type="button"
            className="mws-btn"
            onClick={() => {
              const created = instantiateInfrastructure(kind, params);
              if (created.objects.length) onInsert(created.objects, `${definition.name} (new copy).`);
            }}
            disabled={Boolean(errorNote)}
          >
            <Plus size={12} /> Insert as new
          </button>
          <button
            type="button"
            className="mws-btn"
            onClick={() => onConvert(selectedAssembly!)}
            title="Keep the current geometry but drop the parameter source"
          >
            <Unlink size={12} /> Convert to mesh
          </button>
        </div>
      ) : (
        <button type="button" className="mws-btn mws-btn-primary" onClick={insert} disabled={Boolean(errorNote)}>
          <Plus size={13} /> Insert {definition.name}
        </button>
      )}

      <p className="mws-muted">
        <Boxes size={11} /> Every part is a separate scene object with its own material and measured quantities.
      </p>
    </div>
  );
}
