/**
 * BSP constructive solid geometry for the Boolean modifier.
 *
 * Port of the classic csg.js algorithm (Evan Wallace, MIT licence): polygons
 * are split by BSP planes, then union / difference / intersection are built
 * from clip and invert passes. Kept dependency-free and intentionally small —
 * used only for explicit Boolean modifier evaluation.
 */

import { add, cross, dot, len, mul, norm, sub, v3, type Mesh, type Vec3 } from './mesh-core';

const EPSILON = 1e-5;
const COPLANAR = 0;
const FRONT = 1;
const BACK = 2;
const SPANNING = 3;

interface PolygonVertex {
  pos: Vec3;
  normal: Vec3;
}

class Plane {
  normal: Vec3;
  w: number;

  constructor(normal: Vec3, w: number) {
    this.normal = normal;
    this.w = w;
  }

  static fromPoints(a: Vec3, b: Vec3, c: Vec3): Plane {
    const normal = norm(cross(sub(b, a), sub(c, a)));
    return new Plane(normal, dot(normal, a));
  }

  clone(): Plane {
    return new Plane({ ...this.normal }, this.w);
  }

  flip(): void {
    this.normal = mul(this.normal, -1);
    this.w = -this.w;
  }

  splitPolygon(
    polygon: Polygon,
    coplanarFront: Polygon[],
    coplanarBack: Polygon[],
    front: Polygon[],
    back: Polygon[],
  ): void {
    let polygonType = 0;
    const types: number[] = [];
    for (const vertex of polygon.vertices) {
      const t = dot(this.normal, vertex.pos) - this.w;
      const type = t < -EPSILON ? BACK : t > EPSILON ? FRONT : COPLANAR;
      polygonType |= type;
      types.push(type);
    }

    switch (polygonType) {
      case COPLANAR:
        (dot(this.normal, polygon.plane.normal) > 0 ? coplanarFront : coplanarBack).push(polygon);
        break;
      case FRONT:
        front.push(polygon);
        break;
      case BACK:
        back.push(polygon);
        break;
      default: {
        const frontVertices: PolygonVertex[] = [];
        const backVertices: PolygonVertex[] = [];
        for (let i = 0; i < polygon.vertices.length; i += 1) {
          const j = (i + 1) % polygon.vertices.length;
          const ti = types[i];
          const tj = types[j];
          const vi = polygon.vertices[i];
          const vj = polygon.vertices[j];
          if (ti !== BACK) frontVertices.push(vi);
          if (ti !== FRONT) backVertices.push(ti !== BACK ? { pos: { ...vi.pos }, normal: { ...vi.normal } } : vi);
          if ((ti | tj) === SPANNING) {
            const t =
              (this.w - dot(this.normal, vi.pos)) / dot(this.normal, sub(vj.pos, vi.pos));
            const position = add(vi.pos, mul(sub(vj.pos, vi.pos), t));
            const normal = add(vi.normal, mul(sub(vj.normal, vi.normal), t));
            frontVertices.push({ pos: position, normal });
            backVertices.push({ pos: position, normal });
          }
        }
        if (frontVertices.length >= 3) front.push(new Polygon(frontVertices));
        if (backVertices.length >= 3) back.push(new Polygon(backVertices));
        break;
      }
    }
  }
}

class Polygon {
  vertices: PolygonVertex[];
  plane: Plane;

  constructor(vertices: PolygonVertex[]) {
    this.vertices = vertices;
    this.plane = Plane.fromPoints(vertices[0].pos, vertices[1].pos, vertices[2].pos);
  }

  clone(): Polygon {
    return new Polygon(this.vertices.map((vertex) => ({ pos: { ...vertex.pos }, normal: { ...vertex.normal } })));
  }

  flip(): void {
    this.vertices.reverse().forEach((vertex) => {
      vertex.normal = mul(vertex.normal, -1);
    });
    this.plane.flip();
  }
}

class Node {
  plane: Plane | null = null;
  front: Node | null = null;
  back: Node | null = null;
  polygons: Polygon[] = [];

  constructor(polygons?: Polygon[]) {
    if (polygons) this.build(polygons);
  }

  clone(): Node {
    const node = new Node();
    node.plane = this.plane ? this.plane.clone() : null;
    node.front = this.front ? this.front.clone() : null;
    node.back = this.back ? this.back.clone() : null;
    node.polygons = this.polygons.map((polygon) => polygon.clone());
    return node;
  }

  invert(): void {
    this.polygons.forEach((polygon) => polygon.flip());
    this.plane?.flip();
    this.front?.invert();
    this.back?.invert();
    const temp = this.front;
    this.front = this.back;
    this.back = temp;
  }

  clipPolygons(polygons: Polygon[]): Polygon[] {
    if (!this.plane) return [...polygons];
    let front: Polygon[] = [];
    let back: Polygon[] = [];
    for (const polygon of polygons) {
      this.plane.splitPolygon(polygon, front, back, front, back);
    }
    if (this.front) front = this.front.clipPolygons(front);
    back = this.back ? this.back.clipPolygons(back) : [];
    return [...front, ...back];
  }

  clipTo(other: Node): void {
    this.polygons = other.clipPolygons(this.polygons);
    this.front?.clipTo(other);
    this.back?.clipTo(other);
  }

  allPolygons(): Polygon[] {
    let polygons = [...this.polygons];
    if (this.front) polygons = polygons.concat(this.front.allPolygons());
    if (this.back) polygons = polygons.concat(this.back.allPolygons());
    return polygons;
  }

  build(polygons: Polygon[]): void {
    if (!polygons.length) return;
    if (!this.plane) this.plane = polygons[0].plane.clone();
    const front: Polygon[] = [];
    const back: Polygon[] = [];
    for (const polygon of polygons) {
      this.plane.splitPolygon(polygon, this.polygons, this.polygons, front, back);
    }
    if (front.length) {
      this.front = this.front ?? new Node();
      this.front.build(front);
    }
    if (back.length) {
      this.back = this.back ?? new Node();
      this.back.build(back);
    }
  }
}

function meshToPolygons(mesh: Mesh): Polygon[] {
  const polygons: Polygon[] = [];
  for (const face of mesh.faces) {
    if (face.length < 3) continue;
    for (let i = 1; i < face.length - 1; i += 1) {
      const a = mesh.vertices[face[0]];
      const b = mesh.vertices[face[i]];
      const c = mesh.vertices[face[i + 1]];
      if (!a || !b || !c) continue;
      const normal = norm(cross(sub(b, a), sub(c, a)));
      if (len(normal) < 0.5) continue;
      polygons.push(
        new Polygon([
          { pos: { ...a }, normal: { ...normal } },
          { pos: { ...b }, normal: { ...normal } },
          { pos: { ...c }, normal: { ...normal } },
        ]),
      );
    }
  }
  return polygons;
}

function polygonsToMesh(polygons: Polygon[]): Mesh {
  const vertices: Vec3[] = [];
  const faces: number[][] = [];
  const lookup = new Map<string, number>();
  const indexFor = (point: Vec3) => {
    const key = `${Math.round(point.x / 1e-5)}:${Math.round(point.y / 1e-5)}:${Math.round(point.z / 1e-5)}`;
    const existing = lookup.get(key);
    if (existing !== undefined) return existing;
    const index = vertices.length;
    vertices.push({ ...point });
    lookup.set(key, index);
    return index;
  };
  for (const polygon of polygons) {
    const face: number[] = [];
    for (const vertex of polygon.vertices) {
      const index = indexFor(vertex.pos);
      if (!face.includes(index)) face.push(index);
    }
    if (face.length >= 3) faces.push(face);
  }
  return { vertices, faces };
}

export type BooleanOperation = 'union' | 'difference' | 'intersection';

/** Boolean a mesh against another mesh. Inputs are treated as solid shells. */
export function booleanMesh(a: Mesh, b: Mesh, operation: BooleanOperation): Mesh {
  if (!a.faces.length) return { vertices: [], faces: [] };
  if (!b.faces.length) return { vertices: a.vertices.map((v) => ({ ...v })), faces: a.faces.map((f) => [...f]) };
  const nodeA = new Node(meshToPolygons(a));
  const nodeB = new Node(meshToPolygons(b));

  if (operation === 'union') {
    nodeA.clipTo(nodeB);
    nodeB.clipTo(nodeA);
    nodeB.invert();
    nodeB.clipTo(nodeA);
    nodeB.invert();
    nodeA.build(nodeB.allPolygons());
  } else if (operation === 'difference') {
    nodeA.invert();
    nodeA.clipTo(nodeB);
    nodeB.clipTo(nodeA);
    nodeB.invert();
    nodeB.clipTo(nodeA);
    nodeB.invert();
    nodeA.build(nodeB.allPolygons());
    nodeA.invert();
  } else if (operation === 'intersection') {
    nodeA.invert();
    nodeB.clipTo(nodeA);
    nodeB.invert();
    nodeA.clipTo(nodeB);
    nodeB.clipTo(nodeA);
    nodeA.build(nodeB.allPolygons());
    nodeA.invert();
  }

  const result = polygonsToMesh(nodeA.allPolygons());
  void v3;
  return result;
}
