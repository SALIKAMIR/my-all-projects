import { useEffect, useMemo, useState } from 'react';
import { Box, Columns3, Plus } from 'lucide-react';
import { MATERIALS } from './materials';
import { measureSurface, measureVolume, transformedMesh } from '../core/measure';
import {
  ELEMENT_LABELS,
  ELEMENT_MATERIALS,
  buildBeam,
  buildColumn,
  buildFooting,
  buildSlab,
  buildWall,
  type ElementKind,
  type ElementSummary,
} from './building-elements';
import type { SceneObject } from './scene-model';
import './modeler.css';

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
}

function NumberField({ label, value, onChange, step = 0.1, min = 0 }: NumberFieldProps) {
  return (
    <label className="mws-asm-param">
      <span>{label}</span>
      <input
        type="number"
        className="mws-input"
        value={Number.isFinite(value) ? value : 0}
        step={step}
        min={min}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function materialOptions(kind: ElementKind): string[] {
  const base = ['concrete_m20', 'concrete_m25', 'concrete_m30', 'brick_class_a', 'aac_block', 'steel_structural'];
  const preferred = ELEMENT_MATERIALS[kind];
  return [preferred, ...base.filter((id) => id !== preferred)];
}

/**
 * Building element tool panel.
 *
 * Every element here is real constructed geometry with a material, so the BOM
 * and quantities panels update as soon as it is inserted. Nothing is inserted
 * immediately: the panel arms the placement engine and the user confirms the
 * spot in the viewport (or types coordinates).
 */
export function BuildingElementsPanel({
  onInsert,
}: {
  onInsert: (objects: SceneObject[], label: string) => void;
}) {
  const [kind, setKind] = useState<ElementKind>('wall');
  const [materialId, setMaterialId] = useState<string>(ELEMENT_MATERIALS.wall);

  const [wall, setWall] = useState({ lengthM: 4, heightM: 3, thicknessM: 0.23, doorWidthM: 1.0, doorHeightM: 2.1 });
  const [column, setColumn] = useState({ widthM: 0.3, depthM: 0.45, heightM: 3.2, shape: 'rectangular' as 'rectangular' | 'square' | 'circular' });
  const [beam, setBeam] = useState({ lengthM: 4, widthM: 0.23, depthM: 0.45 });
  const [slab, setSlab] = useState({ lengthM: 4, widthM: 4, thicknessM: 0.15 });
  const [footing, setFooting] = useState({ lengthM: 1.5, widthM: 1.5, depthM: 0.3, columnWidthM: 0.3, columnDepthM: 0.3, starterHeightM: 0.6 });

  const built = useMemo(() => {
    if (kind === 'wall') {
      return buildWall({
        lengthM: wall.lengthM,
        heightM: wall.heightM,
        thicknessM: wall.thicknessM,
        materialId,
        openings:
          wall.doorWidthM > 0 && wall.doorHeightM > 0
            ? [{ startM: Math.max(0, (wall.lengthM - wall.doorWidthM) / 2), widthM: wall.doorWidthM, heightM: wall.doorHeightM, sillM: 0, kind: 'door' }]
            : [],
        openingMaterialId: 'timber_pine',
      });
    }
    if (kind === 'column') {
      return buildColumn({ shape: column.shape, widthM: column.widthM, depthM: column.depthM, heightM: column.heightM, materialId });
    }
    if (kind === 'beam') {
      return buildBeam({ lengthM: beam.lengthM, widthM: beam.widthM, depthM: beam.depthM, materialId });
    }
    if (kind === 'slab') {
      return buildSlab({ lengthM: slab.lengthM, widthM: slab.widthM, thicknessM: slab.thicknessM, materialId });
    }
    return buildFooting({
      lengthM: footing.lengthM,
      widthM: footing.widthM,
      depthM: footing.depthM,
      columnWidthM: footing.columnWidthM,
      columnDepthM: footing.columnDepthM,
      starterHeightM: footing.starterHeightM,
      materialId,
    });
  }, [kind, materialId, wall, column, beam, slab, footing]);

  // Independent check shown in the panel: measured from the actual mesh, not
  // from the numbers the user typed.
  const measured = useMemo(() => {
    let volumeM3 = 0;
    let surfaceM2 = 0;
    for (const object of built.objects) {
      const world = transformedMesh(object.mesh, object);
      volumeM3 += measureVolume(world).volumeM3;
      surfaceM2 += measureSurface(world).areaM2;
    }
    return { volumeM3, surfaceM2 };
  }, [built]);

  const selectKind = (next: ElementKind) => {
    setKind(next);
    setMaterialId(ELEMENT_MATERIALS[next]);
  };

  const summary: ElementSummary = built.summary;

  return (
    <div className="mws-asm">
      <div className="mws-asm-list mws-asm-list-row">
        {(Object.keys(ELEMENT_LABELS) as ElementKind[]).map((entry) => (
          <button
            key={entry}
            type="button"
            className={`mws-asm-item${entry === kind ? ' is-active' : ''}`}
            onClick={() => selectKind(entry)}
          >
            <span className="mws-asm-item-name">{ELEMENT_LABELS[entry]}</span>
          </button>
        ))}
      </div>

      <label className="mws-field">
        <span>Material</span>
        <select className="mws-select" value={materialId} onChange={(event) => setMaterialId(event.target.value)}>
          {materialOptions(kind).map((id) => {
            const spec = MATERIALS.find((material) => material.id === id);
            return (
              <option key={id} value={id}>
                {spec?.name ?? id}
              </option>
            );
          })}
        </select>
      </label>

      <div className="mws-asm-grid">
        {kind === 'wall' ? (
          <>
            <NumberField label="Length (m)" value={wall.lengthM} onChange={(value) => setWall({ ...wall, lengthM: value })} />
            <NumberField label="Height (m)" value={wall.heightM} onChange={(value) => setWall({ ...wall, heightM: value })} />
            <NumberField label="Thickness (m)" value={wall.thicknessM} step={0.01} min={0.05} onChange={(value) => setWall({ ...wall, thicknessM: value })} />
            <NumberField label="Door width (m)" value={wall.doorWidthM} onChange={(value) => setWall({ ...wall, doorWidthM: value })} min={0} />
            <NumberField label="Door height (m)" value={wall.doorHeightM} onChange={(value) => setWall({ ...wall, doorHeightM: value })} min={0} />
          </>
        ) : null}
        {kind === 'column' ? (
          <>
            <label className="mws-asm-param">
              <span>Section</span>
              <select
                className="mws-select"
                value={column.shape}
                onChange={(event) => setColumn({ ...column, shape: event.target.value as typeof column.shape })}
              >
                <option value="rectangular">Rectangular</option>
                <option value="square">Square</option>
                <option value="circular">Circular</option>
              </select>
            </label>
            <NumberField label={column.shape === 'circular' ? 'Diameter (m)' : 'Width (m)'} value={column.widthM} step={0.01} onChange={(value) => setColumn({ ...column, widthM: value })} />
            {column.shape !== 'circular' ? (
              <NumberField label="Depth (m)" value={column.depthM} step={0.01} onChange={(value) => setColumn({ ...column, depthM: value })} />
            ) : null}
            <NumberField label="Height (m)" value={column.heightM} onChange={(value) => setColumn({ ...column, heightM: value })} />
          </>
        ) : null}
        {kind === 'beam' ? (
          <>
            <NumberField label="Clear span (m)" value={beam.lengthM} onChange={(value) => setBeam({ ...beam, lengthM: value })} />
            <NumberField label="Width (m)" value={beam.widthM} step={0.01} onChange={(value) => setBeam({ ...beam, widthM: value })} />
            <NumberField label="Depth (m)" value={beam.depthM} step={0.01} onChange={(value) => setBeam({ ...beam, depthM: value })} />
          </>
        ) : null}
        {kind === 'slab' ? (
          <>
            <NumberField label="Length (m)" value={slab.lengthM} onChange={(value) => setSlab({ ...slab, lengthM: value })} />
            <NumberField label="Width (m)" value={slab.widthM} onChange={(value) => setSlab({ ...slab, widthM: value })} />
            <NumberField label="Thickness (m)" value={slab.thicknessM} step={0.01} onChange={(value) => setSlab({ ...slab, thicknessM: value })} />
          </>
        ) : null}
        {kind === 'footing' ? (
          <>
            <NumberField label="Pad length (m)" value={footing.lengthM} onChange={(value) => setFooting({ ...footing, lengthM: value })} />
            <NumberField label="Pad width (m)" value={footing.widthM} onChange={(value) => setFooting({ ...footing, widthM: value })} />
            <NumberField label="Pad depth (m)" value={footing.depthM} step={0.01} onChange={(value) => setFooting({ ...footing, depthM: value })} />
            <NumberField label="Starter width (m)" value={footing.columnWidthM} step={0.01} onChange={(value) => setFooting({ ...footing, columnWidthM: value })} />
            <NumberField label="Starter depth (m)" value={footing.columnDepthM} step={0.01} onChange={(value) => setFooting({ ...footing, columnDepthM: value })} />
            <NumberField label="Starter height (m)" value={footing.starterHeightM} step={0.05} onChange={(value) => setFooting({ ...footing, starterHeightM: value })} />
          </>
        ) : null}
      </div>

      <div className="mws-asm-totals">
        <span className="mws-asm-total">
          <b>{measured.volumeM3.toFixed(3)}</b> m³ <em>Measured volume</em>
        </span>
        <span className="mws-asm-total">
          <b>{measured.surfaceM2.toFixed(2)}</b> m² <em>Measured surface</em>
        </span>
        {kind === 'wall' ? (
          <span className="mws-asm-total">
            <b>{summary.openingAreaM2.toFixed(2)}</b> m² <em>Opening area cut</em>
          </span>
        ) : null}
        <span className="mws-asm-total">
          <b>{built.objects.length}</b> <em>{built.objects.length === 1 ? 'part' : 'parts'}</em>
        </span>
      </div>

      {summary.notes.map((note) => (
        <p key={note} className="mws-asm-warn">
          {note}
        </p>
      ))}
      <p className="mws-muted">
        <Columns3 size={11} /> Openings are cut by building the wall as piers, sills and headers — the door leaf is a
        separate, scheduled object, never a hidden cutter.
      </p>

      <button
        type="button"
        className="mws-btn mws-btn-primary"
        onClick={() => onInsert(built.objects, `${ELEMENT_LABELS[kind]} ready — click the ground to place it.`)}
      >
        <Plus size={13} /> Place {ELEMENT_LABELS[kind]}
      </button>
      <p className="mws-muted">
        <Box size={11} /> Quantities come from the same measured geometry the BOM uses.
      </p>
    </div>
  );
}
