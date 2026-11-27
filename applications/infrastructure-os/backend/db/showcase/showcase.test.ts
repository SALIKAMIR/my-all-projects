import { describe, expect, it } from 'vitest';
import { SHOWCASE_PROJECTS, boqSubtotal } from './index';
import { buildElevation, buildFloorPlan, derivePlanQuantities } from './plan';

describe('showcase portfolio', () => {
  it('defines exactly the six named projects with unique codes', () => {
    expect(SHOWCASE_PROJECTS).toHaveLength(6);
    const codes = SHOWCASE_PROJECTS.map((project) => project.code);
    expect(new Set(codes).size).toBe(6);
    expect(SHOWCASE_PROJECTS.map((project) => project.name)).toEqual(
      expect.arrayContaining([
        'Marina Bay Residences',
        'Al Rayyan Interchange',
        'Meridian Business Tower',
        'Crescent Medical Centre',
        'Atlas Logistics Park',
        'Greenfield Urban Infrastructure',
      ]),
    );
  });

  it.each(SHOWCASE_PROJECTS.map((project) => [project.code, project] as const))(
    '%s has consistent buildings, floors, drawings and commercial data',
    (_code, project) => {
      expect(project.buildings.length).toBeGreaterThan(0);
      const drawingNumbers = new Set<string>();
      for (const sheet of [...(project.projectDrawings ?? []), ...(project.extraSheets ?? [])]) {
        expect(drawingNumbers.has(sheet.number)).toBe(false);
        drawingNumbers.add(sheet.number);
      }
      for (const building of project.buildings) {
        expect(building.floors.length).toBeGreaterThan(0);
        const levels = building.floors.map((floor) => floor.level);
        expect(new Set(levels).size).toBe(levels.length);
      }
      expect(project.phases.length).toBeGreaterThanOrEqual(4);
      expect(project.tasks.length).toBeGreaterThanOrEqual(8);
      const phaseIndexes = project.tasks.map((task) => task.phase);
      phaseIndexes.forEach((index) => expect(index).toBeLessThan(project.phases.length));
      expect(project.tasks.every((task) => task.days > 0 && task.progress >= 0 && task.progress <= 100)).toBe(true);
      expect(boqSubtotal(project.boq.items)).toBeGreaterThan(0);
      const cost = project.expenses.reduce((sum, expense) => sum + expense.amount, 0);
      expect(cost).toBeLessThan(project.approvedBudget);
      const materialCodes = new Set(project.materials.map((material) => material.code));
      project.purchases.forEach((purchase) =>
        purchase.items.forEach((item) => expect(materialCodes.has(item.materialCode)).toBe(true)),
      );
      const supplierKeys = new Set(project.suppliers.map((supplier) => supplier.key));
      project.purchases.forEach((purchase) => expect(supplierKeys.has(purchase.supplierKey)).toBe(true));
      expect(project.quality.inspections.length).toBeGreaterThan(0);
      expect(project.safety.length).toBeGreaterThan(0);
      expect(project.dprs.length).toBeGreaterThan(0);
    },
  );
});

describe('showcase plan geometry', () => {
  const plan = buildFloorPlan({
    kind: 'apartment',
    widthMm: 18_000,
    depthMm: 14_000,
    baysX: 2,
    baysY: 2,
    title: 'Test floor plan',
  });

  it('builds unique objects with walls, rooms and hosted openings', () => {
    const ids = plan.map((object) => object.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.filter((object) => object.type === 'wall').length).toBeGreaterThanOrEqual(4);
    expect(plan.filter((object) => object.type === 'room')).toHaveLength(4);
    const doors = plan.filter((object) => object.type === 'door');
    const windows = plan.filter((object) => object.type === 'window');
    expect(doors.length).toBeGreaterThan(0);
    expect(windows.length).toBeGreaterThan(0);
    doors.forEach((door) => expect(door.props?.hostWallId).toBe('w-south'));
    windows.forEach((window) => expect(window.props?.hostWallId).toBe('w-north'));
  });

  it('derives positive, traceable quantities in base units', () => {
    const quantities = derivePlanQuantities(plan);
    expect(quantities.length).toBeGreaterThan(0);
    quantities.forEach((quantity) => {
      expect(quantity.value).toBeGreaterThan(0);
      expect(['mm', 'mm2', 'mm3', 'count']).toContain(quantity.unit);
      expect(['m', 'm2', 'm3', 'nr']).toContain(quantity.displayUnit);
    });
    const roomAreas = quantities.filter((quantity) => quantity.kind === 'room_area');
    expect(roomAreas).toHaveLength(4);
    // A 2x2 bay layout on 18 000 x 14 000 mm yields 9 m x 7 m rooms.
    roomAreas.forEach((area) => expect(area.value).toBeGreaterThan(50_000_000));
  });

  it('draws storey outlines from real floor elevations', () => {
    const objects = buildElevation({
      title: 'Test section',
      widthMm: 20_000,
      floors: [
        { name: 'Ground Floor', elevationM: 0, heightM: 4 },
        { name: 'Level 01', elevationM: 4, heightM: 3.2 },
      ],
    });
    expect(objects.filter((object) => object.type === 'column')).toHaveLength(4);
    expect(objects.filter((object) => object.type === 'room').length).toBeGreaterThanOrEqual(2);
    expect(objects.some((object) => object.id === 'title')).toBe(true);
  });
});
