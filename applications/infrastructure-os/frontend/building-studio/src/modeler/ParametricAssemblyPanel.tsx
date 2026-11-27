import { useMemo, useState } from 'react';
import { Boxes, Plus } from 'lucide-react';
import { MATERIALS } from './materials';
import {
  ASSEMBLIES,
  assemblyById,
  assemblyToObjects,
  defaultMaterials,
  defaultValues,
  paramGroups,
  takeoffAssembly,
  type AssemblyId,
  type AssemblyMaterials,
  type AssemblyValues,
  type ParamDef,
} from './assemblies';
import type { SceneObject } from './scene-model';
import './modeler.css';

const UNIT_LABEL: Record<ParamDef['unit'], string> = { m: 'm', mm: 'mm', nr: '', '%': '%' };

function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 100000) return Math.round(value).toLocaleString('en-IN');
  return value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
}

export function ParametricAssemblyPanel({
  onInsert,
}: {
  onInsert: (objects: SceneObject[], label: string) => void;
}) {
  const [id, setId] = useState<AssemblyId>('small-house');
  const definition = useMemo(() => assemblyById(id), [id]);
  const [values, setValues] = useState<AssemblyValues>(() => defaultValues(ASSEMBLIES[0]));
  const [materials, setMaterials] = useState<AssemblyMaterials>(() => defaultMaterials(ASSEMBLIES[0]));

  const takeoff = useMemo(() => takeoffAssembly(id, values, materials), [id, values, materials]);
  const groups = useMemo(() => paramGroups(definition), [definition]);

  const selectTemplate = (nextId: AssemblyId) => {
    const next = assemblyById(nextId);
    setId(nextId);
    setValues(defaultValues(next));
    setMaterials(defaultMaterials(next));
  };

  const updateValue = (key: string, value: number) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const totals = [
    { label: 'Concrete', value: takeoff.totals.concreteM3, unit: 'm³' },
    { label: 'Masonry', value: takeoff.totals.masonryM3, unit: 'm³' },
    { label: 'Steel', value: takeoff.totals.steelKg, unit: 'kg' },
    { label: 'Formwork', value: takeoff.totals.formworkM2, unit: 'm²' },
    { label: 'Earthwork', value: takeoff.totals.earthworkM3, unit: 'm³' },
    { label: 'Paint', value: takeoff.totals.paintM2, unit: 'm²' },
    { label: 'Floor area', value: takeoff.totals.floorAreaM2, unit: 'm²' },
    { label: 'Pipe run', value: takeoff.totals.pipeLengthM, unit: 'm' },
  ].filter((entry) => entry.value > 0);

  return (
    <div className="mws-asm">
      <div className="mws-asm-list">
        {ASSEMBLIES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`mws-asm-item${entry.id === id ? ' is-active' : ''}`}
            onClick={() => selectTemplate(entry.id)}
          >
            <span className="mws-asm-item-name">{entry.name}</span>
            <span className="mws-asm-item-cat">{entry.category}</span>
          </button>
        ))}
      </div>

      <p className="mws-asm-desc">{definition.description}</p>

      <div className="mws-asm-section">
        <span className="mws-asm-heading">Materials</span>
        {definition.materials.map((slot) => (
          <label key={slot.key} className="mws-field">
            <span>{slot.label}</span>
            <select
              className="mws-select"
              value={materials[slot.key] ?? slot.defaultMaterialId}
              onChange={(event) =>
                setMaterials((current) => ({ ...current, [slot.key]: event.target.value }))
              }
            >
              {slot.optionIds.map((materialId) => {
                const spec = MATERIALS.find((entry) => entry.id === materialId);
                return (
                  <option key={materialId} value={materialId}>
                    {spec?.name ?? materialId}
                  </option>
                );
              })}
            </select>
          </label>
        ))}
      </div>

      {groups.map((group) => (
        <details key={group.group} className="mws-asm-group" open>
          <summary>{group.group}</summary>
          <div className="mws-asm-grid">
            {group.params.map((param) => (
              <label key={param.key} className="mws-asm-param" title={param.note ?? param.label}>
                <span>
                  {param.label}
                  {UNIT_LABEL[param.unit] ? <em> ({UNIT_LABEL[param.unit]})</em> : null}
                </span>
                <input
                  type="number"
                  className="mws-input"
                  value={Number.isFinite(values[param.key]) ? values[param.key] : param.default}
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  onChange={(event) => updateValue(param.key, Number(event.target.value))}
                />
              </label>
            ))}
          </div>
        </details>
      ))}

      <div className="mws-asm-section">
        <span className="mws-asm-heading">Quantity take-off · live from measured geometry</span>
        <div className="mws-asm-totals">
          {totals.length === 0 ? <span className="mws-muted">Nothing measurable at these values.</span> : null}
          {totals.map((entry) => (
            <span key={entry.label} className="mws-asm-total">
              <b>{formatNumber(entry.value)}</b> {entry.unit}
              <em>{entry.label}</em>
            </span>
          ))}
          {takeoff.totals.costInr > 0 ? (
            <span className="mws-asm-total">
              <b>₹{formatNumber(takeoff.totals.costInr, 0)}</b>
              <em>Material cost at catalogue rates</em>
            </span>
          ) : null}
          <span className="mws-asm-total">
            <b>{takeoff.parts.length}</b>
            <em>Editable parts</em>
          </span>
        </div>
        {takeoff.totals.massKg > 0 ? (
          <p className="mws-muted">{formatNumber(takeoff.totals.massKg / 1000, 1)} t of material in the model.</p>
        ) : null}

        {takeoff.calculations.map((calculation) => (
          <div key={calculation.id} className="mws-asm-calc">
            <span className="mws-asm-calc-title">{calculation.title}</span>
            <span className="mws-asm-calc-value">
              {calculation.result.status === 'calculated'
                ? `${formatNumber(calculation.result.value)} ${calculation.result.primaryUnit}`
                : 'unavailable'}
            </span>
            <details>
              <summary>Working ({calculation.result.steps.length} steps)</summary>
              <ul>
                {calculation.result.steps.map((step) => (
                  <li key={step.label}>
                    <b>{formatNumber(step.value, 3)}</b> {step.unit} · {step.label} · <code>{step.formula}</code>
                  </li>
                ))}
                {calculation.result.warnings.map((warning) => (
                  <li key={warning} className="mws-asm-warn">
                    {warning}
                  </li>
                ))}
              </ul>
            </details>
          </div>
        ))}

        {takeoff.warnings.slice(0, 5).map((warning) => (
          <p key={warning} className="mws-asm-warn">
            {warning}
          </p>
        ))}
        {takeoff.unmeasuredParts > 0 ? (
          <p className="mws-asm-warn">
            {takeoff.unmeasuredParts} part(s) could not be measured; their quantities are reported as zero rather than
            estimated.
          </p>
        ) : null}

        <details className="mws-asm-note">
          <summary>Assumptions & limitations</summary>
          <ul>
            {takeoff.assumptions.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
            {takeoff.limitations.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>
        </details>
      </div>

      <button
        type="button"
        className="mws-btn mws-btn-primary"
        onClick={() =>
          onInsert(
            assemblyToObjects(takeoff.parts),
            `${definition.name} inserted — ${takeoff.parts.length} editable parts.`,
          )
        }
      >
        <Plus size={13} /> Insert {definition.name}
      </button>
      <p className="mws-muted">
        <Boxes size={11} /> Parts are normal objects: move, scale, recolour or re-material them and the BOM follows.
      </p>
    </div>
  );
}
