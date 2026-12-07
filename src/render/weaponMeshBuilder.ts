import * as THREE from 'three';
import { WEAPON_MOUNTS } from '../engine/gameEngine';
import { MeleeId, WeaponId } from '../model/gameModels';

export enum PrimitiveShape {
  CUBE = 'CUBE',
  CHAMFER_CUBE = 'CHAMFER_CUBE',
  WEDGE = 'WEDGE',
  CYLINDER = 'CYLINDER',
  OCTAHEDRON = 'OCTAHEDRON',
  SPHERE = 'SPHERE',
  QUAD = 'QUAD',
  RING = 'RING',
  BLADE_CLIP_POINT = 'BLADE_CLIP_POINT',
  BLADE_KATANA = 'BLADE_KATANA',
  TAPERED_LIMB = 'TAPERED_LIMB',
  ARMOR_PLATE = 'ARMOR_PLATE',
  TAC_HEAD = 'TAC_HEAD',
  TAC_HELMET = 'TAC_HELMET',
}

export enum PartMaterialRole {
  SKIN = 'SKIN',
  DARK_STEEL = 'DARK_STEEL',
  BRUSHED_STEEL = 'BRUSHED_STEEL',
  CHROME_STEEL = 'CHROME_STEEL',
  DAMASCUS_STEEL = 'DAMASCUS_STEEL',
  PARACORD_WRAP = 'PARACORD_WRAP',
  CARBON_FIBER = 'CARBON_FIBER',
  OPTIC_COATED = 'OPTIC_COATED',
  BRASS_ROUND = 'BRASS_ROUND',
  POLYMER = 'POLYMER',
  WALNUT = 'WALNUT',
  BRASS = 'BRASS',
  TITANIUM = 'TITANIUM',
  OBSIDIAN = 'OBSIDIAN',
  VIOLET_PLASMA = 'VIOLET_PLASMA',
  CYAN_ENERGY = 'CYAN_ENERGY',
  MAGMA_TIP = 'MAGMA_TIP',
  CRYSTAL_MAG = 'CRYSTAL_MAG',
  CRYSTAL_CORE = 'CRYSTAL_CORE',
  RETICLE = 'RETICLE',
  OPTIC_GLASS = 'OPTIC_GLASS',
  SHELL_RED = 'SHELL_RED',
  AMBER_MAG = 'AMBER_MAG',
  MEDKIT_WHITE = 'MEDKIT_WHITE',
  MEDKIT_RED = 'MEDKIT_RED',
  MEDKIT_BIO = 'MEDKIT_BIO',
}

export enum PartAttachGroup {
  BASE = 'BASE',
  MAG = 'MAG',
  CHARGING = 'CHARGING',
}

export interface ModelPart {
  shape: PrimitiveShape;
  role: PartMaterialRole;
  group: PartAttachGroup;
  sx: number;
  sy: number;
  sz: number;
  px: number;
  py: number;
  pz: number;
  rx: number;
  ry: number;
  rz: number;
  additive: boolean;
}

function part(
  shape: PrimitiveShape,
  role: PartMaterialRole,
  sx: number,
  sy: number,
  sz: number,
  px: number,
  py: number,
  pz: number,
  opts?: {
    group?: PartAttachGroup;
    rx?: number;
    ry?: number;
    rz?: number;
    additive?: boolean;
  },
): ModelPart {
  return {
    shape,
    role,
    group: opts?.group ?? PartAttachGroup.BASE,
    sx,
    sy,
    sz,
    px,
    py,
    pz,
    rx: opts?.rx ?? 0,
    ry: opts?.ry ?? 0,
    rz: opts?.rz ?? 0,
    additive: opts?.additive ?? false,
  };
}

export function buildBufferGeometryFromInterleaved(interleaved: Float32Array): THREE.BufferGeometry {
  const vertexCount = Math.floor(interleaved.length / 8);
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  for (let i = 0; i < vertexCount; i++) {
    const src = i * 8;
    const p = i * 3;
    const t = i * 2;
    positions[p] = interleaved[src];
    positions[p + 1] = interleaved[src + 1];
    positions[p + 2] = interleaved[src + 2];
    normals[p] = interleaved[src + 3];
    normals[p + 1] = interleaved[src + 4];
    normals[p + 2] = interleaved[src + 5];
    uvs[t] = interleaved[src + 6];
    uvs[t + 1] = interleaved[src + 7];
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.computeBoundingSphere();
  return geom;
}

export function buildUnitCubeData(): Float32Array {
  const d = new Float32Array(36 * 8);
  let idx = 0;
  const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, vv: number) => {
    d[idx++] = x;
    d[idx++] = y;
    d[idx++] = z;
    d[idx++] = nx;
    d[idx++] = ny;
    d[idx++] = nz;
    d[idx++] = u;
    d[idx++] = vv;
  };
  const face = (
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    nx: number, ny: number, nz: number,
  ) => {
    v(x0, y0, z0, nx, ny, nz, 0, 1);
    v(x1, y1, z1, nx, ny, nz, 1, 1);
    v(x2, y2, z2, nx, ny, nz, 1, 0);
    v(x0, y0, z0, nx, ny, nz, 0, 1);
    v(x2, y2, z2, nx, ny, nz, 1, 0);
    v(x3, y3, z3, nx, ny, nz, 0, 0);
  };
  const h = 0.5;
  face(-h, -h, h, h, -h, h, h, h, h, -h, h, h, 0, 0, 1);
  face(h, -h, -h, -h, -h, -h, -h, h, -h, h, h, -h, 0, 0, -1);
  face(h, -h, h, h, -h, -h, h, h, -h, h, h, h, 1, 0, 0);
  face(-h, -h, -h, -h, -h, h, -h, h, h, -h, h, -h, -1, 0, 0);
  face(-h, h, h, h, h, h, h, h, -h, -h, h, -h, 0, 1, 0);
  face(-h, -h, -h, h, -h, -h, h, -h, h, -h, -h, h, 0, -1, 0);
  return d;
}

export function buildUnitWedgeData(): Float32Array {
  const d = new Float32Array(24 * 8);
  let idx = 0;
  const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, vv: number) => {
    d[idx++] = x;
    d[idx++] = y;
    d[idx++] = z;
    d[idx++] = nx;
    d[idx++] = ny;
    d[idx++] = nz;
    d[idx++] = u;
    d[idx++] = vv;
  };
  const quad = (
    x0: number, y0: number, z0: number,
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number,
    nx: number, ny: number, nz: number,
  ) => {
    v(x0, y0, z0, nx, ny, nz, 0, 1);
    v(x1, y1, z1, nx, ny, nz, 1, 1);
    v(x2, y2, z2, nx, ny, nz, 1, 0);
    v(x0, y0, z0, nx, ny, nz, 0, 1);
    v(x2, y2, z2, nx, ny, nz, 1, 0);
    v(x3, y3, z3, nx, ny, nz, 0, 0);
  };
  const h = 0.5;
  const sn = 0.70710677;
  quad(-h, -h, -h, h, -h, -h, h, -h, h, -h, -h, h, 0, -1, 0);
  quad(h, -h, -h, -h, -h, -h, -h, h, -h, h, h, -h, 0, 0, -1);
  quad(-h, -h, h, h, -h, h, h, h, -h, -h, h, -h, 0, sn, sn);
  v(-h, -h, -h, -1, 0, 0, 0, 1);
  v(-h, -h, h, -1, 0, 0, 1, 1);
  v(-h, h, -h, -1, 0, 0, 0, 0);
  v(h, -h, h, 1, 0, 0, 0, 1);
  v(h, -h, -h, 1, 0, 0, 1, 1);
  v(h, h, -h, 1, 0, 0, 1, 0);
  return d;
}

export function buildBeveledCubeData(bevel = 0.14): Float32Array {
  const h = 0.5;
  const c = Math.max(0.1, Math.min(0.48, h - bevel));
  const list: number[] = [];

  const emitTriOutward = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number,
  ) => {
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.max(1e-6, Math.sqrt(nx * nx + ny * ny + nz * nz));
    nx /= len;
    ny /= len;
    nz /= len;
    const mx = (ax + bx + cx) / 3;
    const my = (ay + by + cy) / 3;
    const mz = (az + bz + cz) / 3;
    if (nx * mx + ny * my + nz * mz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
      list.push(ax, ay, az, nx, ny, nz, au, av);
      list.push(cx, cy, cz, nx, ny, nz, cu, cv);
      list.push(bx, by, bz, nx, ny, nz, bu, bv);
    } else {
      list.push(ax, ay, az, nx, ny, nz, au, av);
      list.push(bx, by, bz, nx, ny, nz, bu, bv);
      list.push(cx, cy, cz, nx, ny, nz, cu, cv);
    }
  };

  type P3 = [number, number, number];
  const quad = (p0: P3, p1: P3, p2: P3, p3: P3) => {
    emitTriOutward(p0[0], p0[1], p0[2], 0, 1, p1[0], p1[1], p1[2], 1, 1, p2[0], p2[1], p2[2], 1, 0);
    emitTriOutward(p0[0], p0[1], p0[2], 0, 1, p2[0], p2[1], p2[2], 1, 0, p3[0], p3[1], p3[2], 0, 0);
  };

  quad([-c, -c, h], [c, -c, h], [c, c, h], [-c, c, h]);
  quad([c, -c, -h], [-c, -c, -h], [-c, c, -h], [c, c, -h]);
  quad([h, -c, c], [h, -c, -c], [h, c, -c], [h, c, c]);
  quad([-h, -c, -c], [-h, -c, c], [-h, c, c], [-h, c, -c]);
  quad([-c, h, c], [c, h, c], [c, h, -c], [-c, h, -c]);
  quad([-c, -h, -c], [c, -h, -c], [c, -h, c], [-c, -h, c]);

  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) {
      quad([-c, sy * c, sz * h], [c, sy * c, sz * h], [c, sy * h, sz * c], [-c, sy * h, sz * c]);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      quad([sx * h, sy * c, -c], [sx * h, sy * c, c], [sx * c, sy * h, c], [sx * c, sy * h, -c]);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      quad([sx * c, -c, sz * h], [sx * h, -c, sz * c], [sx * h, c, sz * c], [sx * c, c, sz * h]);
    }
  }
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        emitTriOutward(sx * h, sy * c, sz * c, 0, 0, sx * c, sy * h, sz * c, 1, 0, sx * c, sy * c, sz * h, 0.5, 1);
      }
    }
  }

  return new Float32Array(list);
}

export function buildUnitCylinderData(segments: number): Float32Array {
  const d = new Float32Array(segments * 12 * 8);
  let idx = 0;
  const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, vv: number) => {
    d[idx++] = x;
    d[idx++] = y;
    d[idx++] = z;
    d[idx++] = nx;
    d[idx++] = ny;
    d[idx++] = nz;
    d[idx++] = u;
    d[idx++] = vv;
  };
  const r = 0.5;
  const hh = 0.5;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * 2 * Math.PI;
    const a1 = ((i + 1) / segments) * 2 * Math.PI;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const u0 = i / segments;
    const u1 = (i + 1) / segments;

    v(c0 * r, -hh, s0 * r, c0, 0, s0, u0, 1);
    v(c1 * r, -hh, s1 * r, c1, 0, s1, u1, 1);
    v(c1 * r, hh, s1 * r, c1, 0, s1, u1, 0);
    v(c0 * r, -hh, s0 * r, c0, 0, s0, u0, 1);
    v(c1 * r, hh, s1 * r, c1, 0, s1, u1, 0);
    v(c0 * r, hh, s0 * r, c0, 0, s0, u0, 0);

    v(0, hh, 0, 0, 1, 0, 0.5, 0.5);
    v(c1 * r, hh, s1 * r, 0, 1, 0, c1 * 0.5 + 0.5, s1 * 0.5 + 0.5);
    v(c0 * r, hh, s0 * r, 0, 1, 0, c0 * 0.5 + 0.5, s0 * 0.5 + 0.5);

    v(0, -hh, 0, 0, -1, 0, 0.5, 0.5);
    v(c0 * r, -hh, s0 * r, 0, -1, 0, c0 * 0.5 + 0.5, s0 * 0.5 + 0.5);
    v(c1 * r, -hh, s1 * r, 0, -1, 0, c1 * 0.5 + 0.5, s1 * 0.5 + 0.5);
  }
  return d;
}

export function buildUnitRingData(majorSegs = 20, minorSegs = 10): Float32Array {
  const majorR = 0.37;
  const minorR = 0.13;
  const d = new Float32Array(majorSegs * minorSegs * 6 * 8);
  let idx = 0;
  const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, vv: number) => {
    d[idx++] = x;
    d[idx++] = y;
    d[idx++] = z;
    d[idx++] = nx;
    d[idx++] = ny;
    d[idx++] = nz;
    d[idx++] = u;
    d[idx++] = vv;
  };
  const emitPoint = (ct: number, st: number, cp: number, sp: number, uu: number, vv: number) => {
    const rad = majorR + minorR * cp;
    v(ct * rad, st * rad, minorR * sp, ct * cp, st * cp, sp, uu, vv);
  };
  for (let i = 0; i < majorSegs; i++) {
    const u0 = i / majorSegs;
    const u1 = (i + 1) / majorSegs;
    const t0 = u0 * 2 * Math.PI;
    const t1 = u1 * 2 * Math.PI;
    const ct0 = Math.cos(t0);
    const st0 = Math.sin(t0);
    const ct1 = Math.cos(t1);
    const st1 = Math.sin(t1);
    for (let j = 0; j < minorSegs; j++) {
      const v0 = j / minorSegs;
      const v1 = (j + 1) / minorSegs;
      const p0 = v0 * 2 * Math.PI;
      const p1 = v1 * 2 * Math.PI;
      const cp0 = Math.cos(p0);
      const sp0 = Math.sin(p0);
      const cp1 = Math.cos(p1);
      const sp1 = Math.sin(p1);

      emitPoint(ct0, st0, cp0, sp0, u0, v0);
      emitPoint(ct1, st1, cp0, sp0, u1, v0);
      emitPoint(ct1, st1, cp1, sp1, u1, v1);
      emitPoint(ct0, st0, cp0, sp0, u0, v0);
      emitPoint(ct1, st1, cp1, sp1, u1, v1);
      emitPoint(ct0, st0, cp1, sp1, u0, v1);
    }
  }
  return d;
}

interface BladeSection {
  z: number;
  spineY: number;
  ridgeY: number;
  edgeY: number;
  halfThickSpine: number;
  halfThickRidge: number;
}

function buildSweptBladeData(sections: BladeSection[], tipPoint: [number, number, number]): Float32Array {
  const list: number[] = [];
  type P3 = [number, number, number];
  type UV = [number, number];

  const emitTri = (p0: P3, uv0: UV, p1: P3, uv1: UV, p2: P3, uv2: UV) => {
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.max(1e-6, Math.sqrt(nx * nx + ny * ny + nz * nz));
    nx /= len;
    ny /= len;
    nz /= len;
    const pts = [p0, p1, p2];
    const uvs = [uv0, uv1, uv2];
    for (let k = 0; k < 3; k++) {
      list.push(pts[k][0], pts[k][1], pts[k][2], nx, ny, nz, uvs[k][0], uvs[k][1]);
    }
  };

  const emitQuad = (p0: P3, uv0: UV, p1: P3, uv1: UV, p2: P3, uv2: UV, p3: P3, uv3: UV) => {
    emitTri(p0, uv0, p1, uv1, p2, uv2);
    emitTri(p0, uv0, p2, uv2, p3, uv3);
  };

  const ringOf = (s: BladeSection): P3[] => [
    [s.halfThickSpine, s.spineY, s.z],
    [s.halfThickRidge, s.ridgeY, s.z],
    [0, s.edgeY, s.z],
    [-s.halfThickRidge, s.ridgeY, s.z],
    [-s.halfThickSpine, s.spineY, s.z],
  ];
  const vCoords = [0, 0.55, 1.0, 0.55, 0];

  const b = ringOf(sections[0]);
  emitTri(b[4], [0, 0], b[3], [0, 0.55], b[1], [0, 0.55]);
  emitTri(b[4], [0, 0], b[1], [0, 0.55], b[0], [0, 0]);
  emitTri(b[3], [0, 0.55], b[2], [0, 1], b[1], [0, 0.55]);

  for (let i = 0; i < sections.length - 1; i++) {
    const u0 = i / sections.length;
    const u1 = (i + 1) / sections.length;
    const r0 = ringOf(sections[i]);
    const r1 = ringOf(sections[i + 1]);
    emitQuad(r0[4], [u0, 0], r0[0], [u0, 0], r1[0], [u1, 0], r1[4], [u1, 0]);
    for (let k = 0; k < 4; k++) {
      const kn = k + 1;
      emitQuad(r0[k], [u0, vCoords[k]], r0[kn], [u0, vCoords[kn]], r1[kn], [u1, vCoords[kn]], r1[k], [u1, vCoords[k]]);
    }
  }

  const last = ringOf(sections[sections.length - 1]);
  const uLast = (sections.length - 1) / sections.length;
  emitTri(last[4], [uLast, 0], last[0], [uLast, 0], tipPoint, [1, 0.5]);
  for (let k = 0; k < 4; k++) {
    emitTri(last[k], [uLast, vCoords[k]], last[k + 1], [uLast, vCoords[k + 1]], tipPoint, [1, 0.7]);
  }

  return new Float32Array(list);
}

export function buildClipPointBladeData(): Float32Array {
  return buildSweptBladeData(
    [
      { z: 0.5, spineY: 0.42, ridgeY: 0.06, edgeY: -0.45, halfThickSpine: 0.5, halfThickRidge: 0.48 },
      { z: 0.15, spineY: 0.44, ridgeY: 0.08, edgeY: -0.48, halfThickSpine: 0.46, halfThickRidge: 0.45 },
      { z: -0.18, spineY: 0.42, ridgeY: 0.06, edgeY: -0.42, halfThickSpine: 0.36, halfThickRidge: 0.35 },
      { z: -0.34, spineY: 0.24, ridgeY: 0.02, edgeY: -0.24, halfThickSpine: 0.2, halfThickRidge: 0.22 },
    ],
    [0, 0.08, -0.5],
  );
}

export function buildKatanaBladeData(): Float32Array {
  return buildSweptBladeData(
    [
      { z: 0.5, spineY: 0.16, ridgeY: -0.02, edgeY: -0.5, halfThickSpine: 0.48, halfThickRidge: 0.5 },
      { z: 0.22, spineY: 0.22, ridgeY: 0.04, edgeY: -0.42, halfThickSpine: 0.45, halfThickRidge: 0.48 },
      { z: -0.05, spineY: 0.32, ridgeY: 0.14, edgeY: -0.28, halfThickSpine: 0.4, halfThickRidge: 0.44 },
      { z: -0.28, spineY: 0.42, ridgeY: 0.26, edgeY: -0.12, halfThickSpine: 0.32, halfThickRidge: 0.36 },
      { z: -0.42, spineY: 0.48, ridgeY: 0.34, edgeY: 0.1, halfThickSpine: 0.16, halfThickRidge: 0.2 },
    ],
    [0, 0.46, -0.5],
  );
}

export function buildUnitOctahedronData(): Float32Array {
  const top = [0, 0.5, 0];
  const bot = [0, -0.5, 0];
  const p0 = [0.5, 0, 0];
  const p1 = [0, 0, 0.5];
  const p2 = [-0.5, 0, 0];
  const p3 = [0, 0, -0.5];
  const tris = [
    [top, p1, p0],
    [top, p0, p3],
    [top, p3, p2],
    [top, p2, p1],
    [bot, p0, p1],
    [bot, p3, p0],
    [bot, p2, p3],
    [bot, p1, p2],
  ];
  const d = new Float32Array(tris.length * 3 * 8);
  let idx = 0;
  const uvs = [
    [0.5, 0],
    [0, 1],
    [1, 1],
  ];
  for (const [a, b, c] of tris) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.max(1e-5, Math.sqrt(nx * nx + ny * ny + nz * nz));
    nx /= len;
    ny /= len;
    nz /= len;
    const pts = [a, b, c];
    for (let k = 0; k < 3; k++) {
      d[idx++] = pts[k][0];
      d[idx++] = pts[k][1];
      d[idx++] = pts[k][2];
      d[idx++] = nx;
      d[idx++] = ny;
      d[idx++] = nz;
      d[idx++] = uvs[k][0];
      d[idx++] = uvs[k][1];
    }
  }
  return d;
}

export function buildUnitSphereData(stacks: number, slices: number): Float32Array {
  const d = new Float32Array(stacks * slices * 6 * 8);
  let idx = 0;
  const v = (x: number, y: number, z: number, u: number, vv: number) => {
    d[idx++] = x * 0.5;
    d[idx++] = y * 0.5;
    d[idx++] = z * 0.5;
    d[idx++] = x;
    d[idx++] = y;
    d[idx++] = z;
    d[idx++] = u;
    d[idx++] = vv;
  };
  for (let i = 0; i < stacks; i++) {
    const phi0 = (Math.PI * i) / stacks;
    const phi1 = (Math.PI * (i + 1)) / stacks;
    const y0 = Math.cos(phi0);
    const r0 = Math.sin(phi0);
    const y1 = Math.cos(phi1);
    const r1 = Math.sin(phi1);
    for (let j = 0; j < slices; j++) {
      const th0 = (2 * Math.PI * j) / slices;
      const th1 = (2 * Math.PI * (j + 1)) / slices;
      const x00 = r0 * Math.cos(th0);
      const z00 = r0 * Math.sin(th0);
      const x01 = r0 * Math.cos(th1);
      const z01 = r0 * Math.sin(th1);
      const x10 = r1 * Math.cos(th0);
      const z10 = r1 * Math.sin(th0);
      const x11 = r1 * Math.cos(th1);
      const z11 = r1 * Math.sin(th1);
      const u0 = j / slices;
      const u1 = (j + 1) / slices;
      const v0 = i / stacks;
      const v1 = (i + 1) / stacks;
      v(x00, y0, z00, u0, v0);
      v(x10, y1, z10, u0, v1);
      v(x11, y1, z11, u1, v1);
      v(x00, y0, z00, u0, v0);
      v(x11, y1, z11, u1, v1);
      v(x01, y0, z01, u1, v0);
    }
  }
  return d;
}

export function buildUnitQuadData(): Float32Array {
  return new Float32Array([
    -0.5, -0.5, 0, 0, 0, 1, 0, 1,
    0.5, -0.5, 0, 0, 0, 1, 1, 1,
    0.5, 0.5, 0, 0, 0, 1, 1, 0,
    -0.5, -0.5, 0, 0, 0, 1, 0, 1,
    0.5, 0.5, 0, 0, 0, 1, 1, 0,
    -0.5, 0.5, 0, 0, 0, 1, 0, 0,
  ]);
}

export function buildTaperedLimbData(slices = 14): Float32Array {
  const ys = [-0.5, -0.46, -0.34, -0.06, 0.18, 0.38, 0.47, 0.5];
  const rx = [0.0, 0.3, 0.38, 0.43, 0.49, 0.48, 0.34, 0.0];
  const rz = [0.0, 0.31, 0.4, 0.45, 0.5, 0.49, 0.35, 0.0];
  const stacks = ys.length - 1;
  const list: number[] = [];

  const emitVert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => {
    const len = Math.max(1e-5, Math.sqrt(nx * nx + ny * ny + nz * nz));
    list.push(x, y, z, nx / len, ny / len, nz / len, u, v);
  };

  const ringPt = (stack: number, slice: number): number[] => {
    const th = (slice / slices) * 2 * Math.PI;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    const x = rx[stack] * ct;
    const y = ys[stack];
    const z = rz[stack] * st;
    let ny = 0;
    if (stack === 0) ny = -1;
    else if (stack === ys.length - 1) ny = 1;
    else if (stack === 1) ny = -0.55;
    else if (stack === ys.length - 2) ny = 0.55;
    const nx = rx[stack] > 0.01 ? ct : 0;
    const nz = rz[stack] > 0.01 ? st : 0;
    return [x, y, z, nx, ny, nz];
  };

  for (let s = 0; s < stacks; s++) {
    const v0 = 1 - (ys[s] + 0.5);
    const v1 = 1 - (ys[s + 1] + 0.5);
    for (let j = 0; j < slices; j++) {
      const u0 = j / slices;
      const u1 = (j + 1) / slices;
      const p00 = ringPt(s, j);
      const p10 = ringPt(s, j + 1);
      const p11 = ringPt(s + 1, j + 1);
      const p01 = ringPt(s + 1, j);
      emitVert(p00[0], p00[1], p00[2], p00[3], p00[4], p00[5], u0, v0);
      emitVert(p11[0], p11[1], p11[2], p11[3], p11[4], p11[5], u1, v1);
      emitVert(p10[0], p10[1], p10[2], p10[3], p10[4], p10[5], u1, v0);
      emitVert(p00[0], p00[1], p00[2], p00[3], p00[4], p00[5], u0, v0);
      emitVert(p01[0], p01[1], p01[2], p01[3], p01[4], p01[5], u0, v1);
      emitVert(p11[0], p11[1], p11[2], p11[3], p11[4], p11[5], u1, v1);
    }
  }
  return new Float32Array(list);
}

export function buildArmorPlateData(): Float32Array {
  const rings = [
    { y: -0.5, w: 0.36, df: 0.34, db: 0.34, bevelF: 0.24 },
    { y: -0.22, w: 0.4, df: 0.42, db: 0.4, bevelF: 0.3 },
    { y: 0.08, w: 0.47, df: 0.49, db: 0.45, bevelF: 0.34 },
    { y: 0.3, w: 0.5, df: 0.5, db: 0.46, bevelF: 0.35 },
    { y: 0.44, w: 0.44, df: 0.42, db: 0.42, bevelF: 0.28 },
    { y: 0.5, w: 0.3, df: 0.3, db: 0.3, bevelF: 0.2 },
  ];
  const perimeter = (r: (typeof rings)[number]): number[][] => {
    const w = r.w;
    const m = r.w * 0.72;
    const df = r.df;
    const db = r.db;
    const bf = r.bevelF;
    return [
      [0, r.y, df],
      [m, r.y, bf],
      [w, r.y, 0.14],
      [w, r.y, -0.16],
      [m, r.y, -db * 0.85],
      [0, r.y, -db],
      [-m, r.y, -db * 0.85],
      [-w, r.y, -0.16],
      [-w, r.y, 0.14],
      [-m, r.y, bf],
    ];
  };

  const list: number[] = [];
  const emitTri = (p0: number[], u0: number, v0: number, p1: number[], u1: number, v1: number, p2: number[], u2: number, v2: number) => {
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.max(1e-6, Math.sqrt(nx * nx + ny * ny + nz * nz));
    nx /= len;
    ny /= len;
    nz /= len;
    const pts = [p0, p1, p2];
    const uvs = [u0, v0, u1, v1, u2, v2];
    for (let k = 0; k < 3; k++) {
      list.push(pts[k][0], pts[k][1], pts[k][2], nx, ny, nz, uvs[k * 2], uvs[k * 2 + 1]);
    }
  };

  const nSeg = 10;
  for (let s = 0; s < rings.length - 1; s++) {
    const r0 = perimeter(rings[s]);
    const r1 = perimeter(rings[s + 1]);
    const v0 = 1 - (rings[s].y + 0.5);
    const v1 = 1 - (rings[s + 1].y + 0.5);
    for (let j = 0; j < nSeg; j++) {
      const jn = (j + 1) % nSeg;
      const u0 = j / nSeg;
      const u1 = (j + 1) / nSeg;
      emitTri(r0[j], u0, v0, r0[jn], u1, v0, r1[jn], u1, v1);
      emitTri(r0[j], u0, v0, r1[jn], u1, v1, r1[j], u0, v1);
    }
  }
  const bot = perimeter(rings[0]);
  const top = perimeter(rings[rings.length - 1]);
  const botCenter = [0, rings[0].y, 0];
  const topCenter = [0, rings[rings.length - 1].y, 0];
  for (let j = 0; j < nSeg; j++) {
    const jn = (j + 1) % nSeg;
    emitTri(botCenter, 0.5, 0.5, bot[jn], 0.9, 0.1, bot[j], 0.1, 0.1);
    emitTri(topCenter, 0.5, 0.5, top[j], 0.1, 0.9, top[jn], 0.9, 0.9);
  }
  return new Float32Array(list);
}

export function buildTacHeadData(slices = 16, stacks = 12): Float32Array {
  const d = new Float32Array(stacks * slices * 6 * 8);
  let idx = 0;
  const evalPos = (phi: number, theta: number): [number, number, number] => {
    const y = Math.cos(phi) * 0.5;
    const r = Math.sin(phi);
    let x = r * Math.sin(theta) * 0.45;
    let z = r * Math.cos(theta) * 0.48;
    if (y < 0.02) {
      const jawT = Math.max(0, Math.min(1, (-y + 0.02) / 0.52));
      x *= 1 - 0.34 * jawT;
      if (z > 0) {
        z *= 1 - 0.1 * jawT;
        if (Math.abs(Math.sin(theta)) < 0.45 && y < -0.18) z += 0.03;
      } else {
        z *= 1 - 0.25 * jawT;
      }
    }
    if (z > 0.15 && Math.abs(Math.sin(theta)) < 0.32 && y >= -0.14 && y <= 0.14) {
      const bridge = (1 - Math.abs(Math.sin(theta)) / 0.32) * (1 - Math.abs(y) / 0.14);
      z += bridge * 0.045;
    }
    return [x, y, z];
  };

  const emit = (p: [number, number, number]) => {
    const len = Math.max(1e-5, Math.sqrt(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]));
    const u = p[2] > -0.02 ? Math.max(0.05, Math.min(0.95, 0.5 + p[0] * 1.18)) : 0.03;
    const v = p[2] > -0.02 ? Math.max(0.04, Math.min(0.96, 0.48 - p[1] * 1.04)) : 0.03;
    d[idx++] = p[0];
    d[idx++] = p[1];
    d[idx++] = p[2];
    d[idx++] = p[0] / len;
    d[idx++] = p[1] / len;
    d[idx++] = p[2] / len;
    d[idx++] = u;
    d[idx++] = v;
  };

  for (let i = 0; i < stacks; i++) {
    const phi0 = (Math.PI * i) / stacks;
    const phi1 = (Math.PI * (i + 1)) / stacks;
    for (let j = 0; j < slices; j++) {
      const th0 = (2 * Math.PI * j) / slices;
      const th1 = (2 * Math.PI * (j + 1)) / slices;
      const p00 = evalPos(phi0, th0);
      const p10 = evalPos(phi1, th0);
      const p11 = evalPos(phi1, th1);
      const p01 = evalPos(phi0, th1);
      emit(p00);
      emit(p10);
      emit(p11);
      emit(p00);
      emit(p11);
      emit(p01);
    }
  }
  return d;
}

export function buildTacHelmetData(slices = 16): Float32Array {
  const stacks = 5;
  const list: number[] = [];

  const rimY = (theta: number): number => {
    const cz = Math.cos(theta);
    const ax = Math.abs(Math.sin(theta));
    const earCut = ax * ax * 0.13;
    const napeDrop = cz < 0 ? -cz * 0.3 : 0;
    return Math.max(-0.36, Math.min(0.14, -0.03 + earCut - napeDrop));
  };

  const shellPt = (stackFrac: number, theta: number, inner: boolean): number[] => {
    const bottomY = rimY(theta);
    const topY = inner ? 0.44 : 0.5;
    const y = bottomY + (topY - bottomY) * stackFrac;
    const phi = (1 - stackFrac) * (Math.PI * 0.52);
    const radScale = inner ? 0.87 : 1.0;
    const r = Math.sin(phi) * 0.5 * radScale;
    const x = r * Math.sin(theta) * 0.94;
    const z = r * Math.cos(theta) * 1.04 - (1 - stackFrac) * 0.02;
    const sign = inner ? -1 : 1;
    const nx = sign * Math.sin(phi) * Math.sin(theta);
    const ny = sign * Math.cos(phi);
    const nz = sign * Math.sin(phi) * Math.cos(theta);
    return [x, y, z, nx, ny, nz];
  };

  const emitVert = (p: number[], u: number, v: number) => {
    const len = Math.max(1e-5, Math.sqrt(p[3] * p[3] + p[4] * p[4] + p[5] * p[5]));
    list.push(p[0], p[1], p[2], p[3] / len, p[4] / len, p[5] / len, u, v);
  };

  for (let s = 0; s < stacks; s++) {
    const f0 = s / stacks;
    const f1 = (s + 1) / stacks;
    for (let j = 0; j < slices; j++) {
      const th0 = (2 * Math.PI * j) / slices;
      const th1 = (2 * Math.PI * (j + 1)) / slices;
      const u0 = j / slices;
      const u1 = (j + 1) / slices;
      const o00 = shellPt(f0, th0, false);
      const o10 = shellPt(f1, th0, false);
      const o11 = shellPt(f1, th1, false);
      const o01 = shellPt(f0, th1, false);
      emitVert(o00, u0, f0);
      emitVert(o01, u1, f0);
      emitVert(o11, u1, f1);
      emitVert(o00, u0, f0);
      emitVert(o11, u1, f1);
      emitVert(o10, u0, f1);

      const i00 = shellPt(f0, th0, true);
      const i10 = shellPt(f1, th0, true);
      const i11 = shellPt(f1, th1, true);
      const i01 = shellPt(f0, th1, true);
      emitVert(i00, u0, f0);
      emitVert(i11, u1, f1);
      emitVert(i01, u1, f0);
      emitVert(i00, u0, f0);
      emitVert(i10, u0, f1);
      emitVert(i11, u1, f1);
    }
  }

  for (let j = 0; j < slices; j++) {
    const th0 = (2 * Math.PI * j) / slices;
    const th1 = (2 * Math.PI * (j + 1)) / slices;
    const o0 = shellPt(0, th0, false);
    const o1 = shellPt(0, th1, false);
    const i0 = shellPt(0, th0, true);
    const i1 = shellPt(0, th1, true);
    o0[3] = 0; o0[4] = -1; o0[5] = 0;
    o1[3] = 0; o1[4] = -1; o1[5] = 0;
    i0[3] = 0; i0[4] = -1; i0[5] = 0;
    i1[3] = 0; i1[4] = -1; i1[5] = 0;
    emitVert(o0, 0.2, 0.2);
    emitVert(i0, 0.2, 0.8);
    emitVert(i1, 0.8, 0.8);
    emitVert(o0, 0.2, 0.2);
    emitVert(i1, 0.8, 0.8);
    emitVert(o1, 0.8, 0.2);
  }
  return new Float32Array(list);
}

export class PrimitiveLibrary {
  private readonly geometries = new Map<PrimitiveShape, THREE.BufferGeometry>();

  init(): void {
    if (this.geometries.size > 0) return;
    this.geometries.set(PrimitiveShape.CUBE, buildBufferGeometryFromInterleaved(buildUnitCubeData()));
    this.geometries.set(PrimitiveShape.CHAMFER_CUBE, buildBufferGeometryFromInterleaved(buildBeveledCubeData(0.14)));
    this.geometries.set(PrimitiveShape.WEDGE, buildBufferGeometryFromInterleaved(buildUnitWedgeData()));
    this.geometries.set(PrimitiveShape.CYLINDER, buildBufferGeometryFromInterleaved(buildUnitCylinderData(20)));
    this.geometries.set(PrimitiveShape.OCTAHEDRON, buildBufferGeometryFromInterleaved(buildUnitOctahedronData()));
    this.geometries.set(PrimitiveShape.SPHERE, buildBufferGeometryFromInterleaved(buildUnitSphereData(12, 16)));
    this.geometries.set(PrimitiveShape.QUAD, buildBufferGeometryFromInterleaved(buildUnitQuadData()));
    this.geometries.set(PrimitiveShape.RING, buildBufferGeometryFromInterleaved(buildUnitRingData(20, 10)));
    this.geometries.set(PrimitiveShape.BLADE_CLIP_POINT, buildBufferGeometryFromInterleaved(buildClipPointBladeData()));
    this.geometries.set(PrimitiveShape.BLADE_KATANA, buildBufferGeometryFromInterleaved(buildKatanaBladeData()));
    this.geometries.set(PrimitiveShape.TAPERED_LIMB, buildBufferGeometryFromInterleaved(buildTaperedLimbData(14)));
    this.geometries.set(PrimitiveShape.ARMOR_PLATE, buildBufferGeometryFromInterleaved(buildArmorPlateData()));
    this.geometries.set(PrimitiveShape.TAC_HEAD, buildBufferGeometryFromInterleaved(buildTacHeadData(16, 12)));
    this.geometries.set(PrimitiveShape.TAC_HELMET, buildBufferGeometryFromInterleaved(buildTacHelmetData(16)));
  }

  get(shape: PrimitiveShape): THREE.BufferGeometry {
    this.init();
    return this.geometries.get(shape)!;
  }

  dispose(): void {
    for (const g of this.geometries.values()) {
      g.dispose();
    }
    this.geometries.clear();
  }
}

const HALF_PI = Math.PI / 2;

function buildFirearmParts(id: WeaponId): ModelPart[] {
  const parts: ModelPart[] = [];
  const mount = WEAPON_MOUNTS[id];
  switch (id) {
    case WeaponId.M4A1:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.052, 0.064, 0.27, 0, 0.002, 0.002));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.042, 0.255, 0.042, 0, 0.024, -0.005, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.054, 0.02, 0.072, 0.005, 0.016, -0.022));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.DARK_STEEL, 0.018, 0.022, 0.028, 0.028, 0.022, 0.032, { ry: -HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.014, 0.034, 0.014, 0.028, 0.018, 0.068, { rx: HALF_PI, ry: -0.35 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.BRUSHED_STEEL, 0.006, 0.008, 0.024, -0.028, -0.008, 0.068, { rx: 0.5 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.026, 0.008, 0.44, 0, 0.042, -0.105));
      for (let i = 0; i < 12; i++) {
        parts.push(part(PrimitiveShape.CUBE, PartMaterialRole.BRUSHED_STEEL, 0.027, 0.003, 0.008, 0, 0.046, 0.08 - i * 0.033));
      }
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.018, 0.01, 0.068, 0, 0.035, -0.02, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.BRUSHED_STEEL, 0.056, 0.013, 0.018, 0, 0.035, 0.012, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.054, 0.056, 0.25, 0, 0.01, -0.255));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CARBON_FIBER, 0.012, 0.024, 0.18, -0.029, 0.01, -0.255));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CARBON_FIBER, 0.012, 0.024, 0.18, 0.029, 0.01, -0.255));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.038, 0.018, 0.038, 0, 0.01, -0.39, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.024, 0.3, 0.024, 0, 0.01, -0.5, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CHROME_STEEL, 0.008, 0.24, 0.008, 0, 0.028, -0.27, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.034, 0.058, 0.034, 0, 0.01, -0.672, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.038, 0.032, 0.012, 0, -0.034, 0.048, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.BRUSHED_STEEL, 0.006, 0.022, 0.014, 0, -0.032, 0.048, { rx: 0.25 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.032, 0.072, 0.046, 0, -0.052, -0.24, { rx: 0.25 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.034, 0.106, 0.044, 0, -0.074, 0.095, { rx: -0.32 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.029, 0.108, 0.058, 0, -0.034, 0, { group: PartAttachGroup.MAG, rx: 0.12 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.029, 0.086, 0.056, 0, -0.108, -0.016, { group: PartAttachGroup.MAG, rx: 0.28 }));
      parts.push(part(PrimitiveShape.CUBE, PartMaterialRole.BRASS_ROUND, 0.03, 0.048, 0.016, 0, -0.076, -0.008, { group: PartAttachGroup.MAG, rx: 0.2 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.033, 0.015, 0.068, 0, -0.145, -0.027, { group: PartAttachGroup.MAG, rx: -0.18 }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.038, 0.19, 0.038, 0, 0.008, 0.21, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRUSHED_STEEL, 0.044, 0.016, 0.044, 0, 0.008, 0.135, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.048, 0.088, 0.155, 0, -0.018, 0.292));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.05, 0.106, 0.026, 0, -0.028, 0.376));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.044, 0.009, 0.082, 0, 0.048, -0.01));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.005, 0.042, 0.074, -0.021, 0.073, -0.01));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.005, 0.042, 0.074, 0.021, 0.073, -0.01));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.047, 0.005, 0.074, 0, 0.094, -0.01));
      parts.push(part(PrimitiveShape.QUAD, PartMaterialRole.OPTIC_COATED, 0.036, 0.036, 0.002, 0, 0.074, -0.028));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0036, 0.0036, 0.0036, 0, 0.074, -0.01, { additive: true }));
      break;

    case WeaponId.AK47:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.048, 0.056, 0.265, 0, 0.004, 0));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.042, 0.245, 0.042, 0, 0.022, 0, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.012, 0.018, 0.078, 0.024, 0.015, -0.015));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CHROME_STEEL, 0.014, 0.028, 0.014, 0.032, 0.016, 0, { group: PartAttachGroup.CHARGING, rz: HALF_PI }));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.CHROME_STEEL, 0.016, 0.016, 0.016, 0.046, 0.016, 0, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.WALNUT, 0.046, 0.042, 0.185, 0, -0.002, -0.235));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.WALNUT, 0.035, 0.165, 0.035, 0, 0.025, -0.235, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.046, 0.018, 0.046, 0, 0.008, -0.325, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.024, 0.34, 0.024, 0, 0.006, -0.49, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.008, 0.28, 0.008, 0, -0.014, -0.44, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.018, 0.12, 0.018, 0, 0.028, -0.37, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.DARK_STEEL, 0.016, 0.034, 0.024, 0, 0.026, -0.58));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.03, 0.044, 0.03, 0, 0.006, -0.665, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.036, 0.032, 0.012, 0, -0.032, 0.048, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.BRUSHED_STEEL, 0.006, 0.022, 0.014, 0, -0.03, 0.048, { rx: 0.28 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.WALNUT, 0.038, 0.078, 0.22, 0, -0.026, 0.24, { rx: 0.16 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.04, 0.095, 0.014, 0, -0.042, 0.352));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.032, 0.102, 0.04, 0, -0.068, 0.092, { rx: -0.3 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.027, 0.1, 0.056, 0, -0.032, 0, { group: PartAttachGroup.MAG, rx: 0.14 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.027, 0.096, 0.054, 0, -0.108, -0.028, { group: PartAttachGroup.MAG, rx: 0.42 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.012, 0.022, 0.09, -0.026, 0.028, 0.02));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.042, 0.008, 0.068, 0, 0.047, 0));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.004, 0.038, 0.058, -0.019, 0.069, -0.002));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.004, 0.038, 0.058, 0.019, 0.069, -0.002));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.042, 0.004, 0.05, 0, 0.088, -0.002));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0036, 0.0036, 0.0036, 0, 0.068, -0.006, { additive: true }));
      break;

    case WeaponId.AK47_MYTHIC:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.OBSIDIAN, 0.052, 0.058, 0.295, 0, 0.004, 0));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.009, 0.028, 0.53, -0.024, 0.028, -0.145));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.009, 0.028, 0.53, 0.024, 0.028, -0.145));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.VIOLET_PLASMA, 0.032, 0.026, 0.48, 0, 0.025, -0.15));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.VIOLET_PLASMA, 0.038, 0.034, 0.46, 0, 0.025, -0.15, { additive: true }));
      for (let rib = 0; rib < 9; rib++) {
        const rz = 0.06 - rib * 0.054;
        parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.042, 0.015, 0.015, 0, 0.026, rz));
        parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.048, 0.02, 0.019, 0, 0.026, rz, { additive: true }));
      }
      for (let fin = 0; fin < 3; fin++) {
        const fz = -0.14 - fin * 0.095;
        parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.OBSIDIAN, 0.012, 0.024, 0.048, -0.029, 0.042, fz, { rx: 0.16, rz: 0.36 }));
        parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.OBSIDIAN, 0.012, 0.024, 0.048, 0.029, 0.042, fz, { rx: 0.16, rz: -0.36 }));
        parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.008, 0.008, 0.044, -0.028, 0.036, fz, { rz: 0.36, additive: true }));
        parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.008, 0.008, 0.044, 0.028, 0.036, fz, { rz: -0.36, additive: true }));
      }
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CRYSTAL_CORE, 0.034, 0.034, 0.034, 0.026, 0.006, -0.04));
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CRYSTAL_CORE, 0.034, 0.034, 0.034, -0.026, 0.006, -0.04));
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CYAN_ENERGY, 0.046, 0.046, 0.046, 0.026, 0.006, -0.04, { additive: true }));
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CYAN_ENERGY, 0.046, 0.046, 0.046, -0.026, 0.006, -0.04, { additive: true }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CYAN_ENERGY, 0.008, 0.24, 0.008, -0.028, -0.004, -0.18, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CYAN_ENERGY, 0.008, 0.24, 0.008, 0.028, -0.004, -0.18, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CYAN_ENERGY, 0.013, 0.245, 0.013, -0.028, -0.004, -0.18, { rx: HALF_PI, additive: true }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CYAN_ENERGY, 0.013, 0.245, 0.013, 0.028, -0.004, -0.18, { rx: HALF_PI, additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.026, 0.011, 0.014, 0.032, 0.015, 0, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CYAN_ENERGY, 0.016, 0.018, 0.018, 0.049, 0.015, 0, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CYAN_ENERGY, 0.024, 0.026, 0.026, 0.049, 0.015, 0, { group: PartAttachGroup.CHARGING, additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.OBSIDIAN, 0.046, 0.038, 0.28, 0, -0.004, -0.255));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.022, 0.007, 0.25, 0, -0.024, -0.255));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.028, 0.011, 0.255, 0, -0.024, -0.255, { additive: true }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.TITANIUM, 0.024, 0.37, 0.024, 0, 0.005, -0.52, { rx: HALF_PI }));
      for (let ringIdx = 0; ringIdx < 3; ringIdx++) {
        const rPosZ = -0.43 - ringIdx * 0.075;
        parts.push(part(PrimitiveShape.RING, PartMaterialRole.CYAN_ENERGY, 0.044, 0.044, 0.012, 0, 0.005, rPosZ));
        parts.push(part(PrimitiveShape.RING, PartMaterialRole.VIOLET_PLASMA, 0.052, 0.052, 0.016, 0, 0.005, rPosZ, { additive: true }));
      }
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.TITANIUM, 0.032, 0.034, 0.09, 0, 0.024, -0.64, { rx: -0.18 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.MAGMA_TIP, 0.026, 0.011, 0.056, 0, 0.014, -0.655));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.MAGMA_TIP, 0.034, 0.016, 0.062, 0, 0.014, -0.655, { additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.018, 0.014, 0.036, 0, 0.002, -0.682, { additive: true }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.TITANIUM, 0.036, 0.032, 0.012, 0, -0.032, 0.048, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.OBSIDIAN, 0.034, 0.052, 0.22, 0, -0.02, 0.24, { rx: 0.14 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.VIOLET_PLASMA, 0.016, 0.024, 0.165, 0, -0.016, 0.24));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.VIOLET_PLASMA, 0.022, 0.03, 0.17, 0, -0.016, 0.24, { additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.038, 0.105, 0.018, 0, -0.044, 0.355));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.TITANIUM, 0.01, 0.21, 0.01, 0, 0.024, 0.24, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.032, 0.1, 0.04, 0, -0.068, 0.095, { rx: -0.3 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CRYSTAL_MAG, 0.03, 0.1, 0.058, 0, -0.032, 0, { group: PartAttachGroup.MAG, rx: 0.14 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CRYSTAL_MAG, 0.03, 0.1, 0.056, 0, -0.11, -0.03, { group: PartAttachGroup.MAG, rx: 0.42 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CRYSTAL_CORE, 0.018, 0.125, 0.032, 0, -0.08, -0.02, { group: PartAttachGroup.MAG, rx: 0.32 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.024, 0.13, 0.038, 0, -0.08, -0.02, { group: PartAttachGroup.MAG, rx: 0.32, additive: true }));
      for (let c = 0; c < 4; c++) {
        parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.CRYSTAL_MAG, 0.03, 0.05, 0.034, 0, -0.018 - c * 0.034, -0.036 - c * 0.014, { group: PartAttachGroup.MAG, rx: 0.35 + c * 0.12, ry: 0.4 * c, rz: 0.2 }));
        parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.VIOLET_PLASMA, 0.038, 0.058, 0.042, 0, -0.018 - c * 0.034, -0.036 - c * 0.014, { group: PartAttachGroup.MAG, rx: 0.35 + c * 0.12, ry: 0.4 * c, rz: 0.2, additive: true }));
      }
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.034, 0.016, 0.068, 0, -0.16, -0.062, { group: PartAttachGroup.MAG, rx: -0.35 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.044, 0.008, 0.072, 0, 0.048, 0));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.OBSIDIAN, 0.0045, 0.038, 0.062, -0.02, 0.07, -0.002));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.OBSIDIAN, 0.0045, 0.038, 0.062, 0.02, 0.07, -0.002));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.003, 0.003, 0.058, -0.0205, 0.088, -0.002, { additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CYAN_ENERGY, 0.003, 0.003, 0.058, 0.0205, 0.088, -0.002, { additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.TITANIUM, 0.045, 0.0045, 0.052, 0, 0.089, -0.002));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0036, 0.0036, 0.0036, 0, 0.069, -0.006, { additive: true }));
      break;

    case WeaponId.P90:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.054, 0.095, 0.44, 0, -0.008, 0.015));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.SKIN, 0.052, 0.054, 0.09, 0, 0.004, -0.22, { ry: Math.PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.036, 0.078, 0.042, 0, -0.038, 0.01));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.POLYMER, 0.034, 0.032, 0.014, 0, -0.032, -0.048, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.056, 0.095, 0.022, 0, -0.012, 0.225));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.038, 0.028, 0.165, 0, 0.058, -0.12));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CHROME_STEEL, 0.012, 0.024, 0.012, -0.028, 0.032, 0, { group: PartAttachGroup.CHARGING, rz: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.AMBER_MAG, 0.046, 0.026, 0.24, 0, 0, 0, { group: PartAttachGroup.MAG }));
      for (let r = 0; r < 8; r++) {
        parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRASS_ROUND, 0.008, 0.032, 0.008, 0, 0, -0.085 + r * 0.022, { group: PartAttachGroup.MAG, rz: HALF_PI }));
      }
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.048, 0.028, 0.032, 0, 0.002, 0.11, { group: PartAttachGroup.MAG }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.042, 0.165, 0.042, 0, 0.026, -0.35, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRUSHED_STEEL, 0.046, 0.02, 0.046, 0, 0.026, -0.275, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.036, 0.007, 0.054, 0, 0.078, -0.12));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.0038, 0.03, 0.036, -0.0165, 0.095, -0.12));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.0038, 0.03, 0.036, 0.0165, 0.095, -0.12));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.0368, 0.0038, 0.036, 0, 0.11, -0.12));
      parts.push(part(PrimitiveShape.QUAD, PartMaterialRole.OPTIC_COATED, 0.028, 0.026, 0.002, 0, 0.095, -0.132));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0036, 0.0036, 0.0036, 0, 0.095, -0.12, { additive: true }));
      break;

    case WeaponId.SHOTGUN:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.052, 0.058, 0.25, 0, 0.004, 0));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.054, 0.022, 0.068, 0.005, 0.014, -0.02));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.03, 0.51, 0.03, 0, 0.018, -0.38, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.026, 0.43, 0.026, 0, -0.014, -0.34, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.BRUSHED_STEEL, 0.032, 0.052, 0.022, 0, 0.002, -0.52));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.POLYMER, 0.05, 0.165, 0.05, 0, -0.015, 0, { group: PartAttachGroup.CHARGING, rx: HALF_PI }));
      for (let rib = 0; rib <= 4; rib++) {
        parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.053, 0.008, 0.053, 0, -0.015, -0.05 + rib * 0.025, { group: PartAttachGroup.CHARGING, rx: HALF_PI }));
      }
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.036, 0.03, 0.012, 0, -0.032, 0.055, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.042, 0.072, 0.24, 0, -0.035, 0.25, { rx: 0.25 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.044, 0.088, 0.03, 0, -0.068, 0.37));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.034, 0.095, 0.042, 0, -0.065, 0.1, { rx: -0.3 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.024, 0.006, 0.16, 0, 0.038, 0.01));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.028, 0.028, 0.009, 0, 0.054, 0.06));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0055, 0.0055, 0.0055, 0, 0.049, -0.59, { additive: true }));
      for (let s = 0; s < 4; s++) {
        parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.SHELL_RED, 0.018, 0.052, 0.018, 0, 0, -0.035 + s * 0.023, { group: PartAttachGroup.MAG }));
        parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRASS_ROUND, 0.019, 0.016, 0.019, 0, -0.022, -0.035 + s * 0.023, { group: PartAttachGroup.MAG }));
      }
      break;

    case WeaponId.AWP:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.052, 0.054, 0.39, 0, -0.008, 0.04));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.048, 0.265, 0.048, 0, 0.026, 0, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.02, 0.016, 0.088, 0.017, 0.03, -0.01));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CHROME_STEEL, 0.012, 0.052, 0.012, 0.032, 0.02, 0, { group: PartAttachGroup.CHARGING, rz: 1.2 }));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.DARK_STEEL, 0.028, 0.028, 0.028, 0.054, 0.008, 0.005, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.032, 0.56, 0.032, 0, 0.024, -0.43, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.046, 0.038, 0.082, 0, 0.024, -0.75));
      parts.push(part(PrimitiveShape.CUBE, PartMaterialRole.BRUSHED_STEEL, 0.048, 0.014, 0.012, 0, 0.024, -0.73));
      parts.push(part(PrimitiveShape.CUBE, PartMaterialRole.BRUSHED_STEEL, 0.048, 0.014, 0.012, 0, 0.024, -0.76));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.018, 0.16, 0.018, -0.028, -0.036, -0.34, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.018, 0.16, 0.018, 0.028, -0.036, -0.34, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.POLYMER, 0.026, 0.024, 0.026, -0.028, -0.036, -0.42, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.POLYMER, 0.026, 0.024, 0.026, 0.028, -0.036, -0.42, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.038, 0.032, 0.012, 0, -0.038, 0.085, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.046, 0.068, 0.24, 0, -0.018, 0.29));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.042, 0.028, 0.105, 0, 0.028, 0.28));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.048, 0.105, 0.024, 0, -0.024, 0.415));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.034, 0.1, 0.042, 0, -0.065, 0.13, { rx: -0.22 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.036, 0.082, 0.074, 0, -0.02, 0, { group: PartAttachGroup.MAG }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.024, 0.008, 0.185, 0, 0.056, -0.01));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.056, 0.056, 0.022, 0, 0.086, 0.05));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.056, 0.056, 0.022, 0, 0.086, -0.07));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.038, 0.26, 0.038, 0, 0.086, -0.01, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRUSHED_STEEL, 0.022, 0.02, 0.022, 0, 0.112, -0.01));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRUSHED_STEEL, 0.02, 0.02, 0.02, 0.024, 0.086, -0.01, { rz: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.064, 0.09, 0.064, 0, 0.086, -0.19, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.OPTIC_COATED, 0.048, 0.004, 0.048, 0, 0.086, 0.131, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.OPTIC_COATED, 0.056, 0.004, 0.056, 0, 0.086, -0.236, { rx: HALF_PI }));
      break;

    case WeaponId.DEAGLE:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.038, 0.028, 0.24, 0, 0, -0.035));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.032, 0.026, 0.012, 0, -0.028, 0.006, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.036, 0.032, 0.22, 0, 0.028, -0.04, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.SKIN, 0.034, 0.026, 0.045, 0, 0.026, -0.155, { group: PartAttachGroup.CHARGING, ry: Math.PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.CHROME_STEEL, 0.021, 0.105, 0.021, 0, 0.034, -0.03, { group: PartAttachGroup.CHARGING, rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.007, 0.011, 0.014, -0.0085, 0.052, 0.054, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.007, 0.011, 0.014, 0.0085, 0.052, 0.054, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0028, 0.0028, 0.0028, -0.0085, 0.053, 0.062, { group: PartAttachGroup.CHARGING, additive: true }));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0028, 0.0028, 0.0028, 0.0085, 0.053, 0.062, { group: PartAttachGroup.CHARGING, additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.0045, 0.011, 0.012, 0, 0.05, -0.14, { group: PartAttachGroup.CHARGING }));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0036, 0.0036, 0.0036, 0, 0.052, -0.133, { group: PartAttachGroup.CHARGING, additive: true }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.036, 0.11, 0.05, 0, -0.062, 0.044, { rx: -0.26 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.022, 0.11, 0.04, 0, 0, 0, { group: PartAttachGroup.MAG }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.034, 0.014, 0.048, 0, -0.062, 0.008, { group: PartAttachGroup.MAG }));
      break;

    case WeaponId.MP5:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.046, 0.052, 0.25, 0, 0.004, -0.01));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.05, 0.018, 0.052, 0.005, 0.012, -0.02));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.03, 0.25, 0.03, 0, 0.034, -0.11, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.POLYMER, 0.013, 0.026, 0.013, -0.034, 0.042, 0, { group: PartAttachGroup.CHARGING, rz: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.048, 0.046, 0.165, 0, 0.002, -0.19));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.042, 0.19, 0.042, 0, 0.008, -0.35, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRUSHED_STEEL, 0.045, 0.018, 0.045, 0, 0.008, -0.27, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.POLYMER, 0.032, 0.028, 0.012, 0, -0.03, 0.032, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.POLYMER, 0.034, 0.098, 0.04, 0, -0.066, 0.072, { rx: -0.25 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.007, 0.011, 0.18, -0.023, 0.006, 0.18));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.007, 0.011, 0.18, 0.023, 0.006, 0.18));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.042, 0.092, 0.024, 0, -0.01, 0.27));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.024, 0.095, 0.04, 0, -0.02, 0, { group: PartAttachGroup.MAG, rx: 0.15 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.SKIN, 0.024, 0.09, 0.038, 0, -0.1, -0.026, { group: PartAttachGroup.MAG, rx: 0.36 }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.022, 0.008, 0.07, 0, 0.054, 0.005));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.004, 0.034, 0.052, -0.018, 0.074, 0));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.004, 0.034, 0.052, 0.018, 0.074, 0));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.04, 0.004, 0.052, 0, 0.092, 0));
      parts.push(part(PrimitiveShape.QUAD, PartMaterialRole.OPTIC_COATED, 0.03, 0.03, 0.002, 0, 0.074, -0.018));
      parts.push(part(PrimitiveShape.SPHERE, PartMaterialRole.RETICLE, 0.0036, 0.0036, 0.0036, 0, 0.074, -0.002, { additive: true }));
      break;
  }
  if (mount.chargingRestZ > 999) parts.length = 0;
  return parts;
}

function buildMeleeParts(id: MeleeId): ModelPart[] {
  const parts: ModelPart[] = [];
  switch (id) {
    case MeleeId.KNIFE:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.PARACORD_WRAP, 0.024, 0.031, 0.128, 0, 0, 0));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.DARK_STEEL, 0.028, 0.018, 0.028, 0, 0, 0.072, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.CHROME_STEEL, 0.02, 0.02, 0.008, 0, 0, 0.09, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.02, 0.074, 0.017, 0, 0.004, -0.064));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.CHROME_STEEL, 0.015, 0.019, 0.024, 0, -0.026, -0.064, { ry: Math.PI }));
      parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.CHROME_STEEL, 0.015, 0.015, 0.02, 0, 0.032, -0.064, { ry: Math.PI }));
      parts.push(part(PrimitiveShape.BLADE_CLIP_POINT, PartMaterialRole.DAMASCUS_STEEL, 0.0095, 0.044, 0.275, 0, 0.005, -0.208));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.0105, 0.006, 0.135, 0, 0.011, -0.16));
      for (let tooth = 0; tooth <= 4; tooth++) {
        parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.CHROME_STEEL, 0.007, 0.0055, 0.012, 0, 0.026, -0.096 - tooth * 0.019));
      }
      break;

    case MeleeId.WRENCH:
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.02, 0.032, 0.28, 0, 0, 0.015));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.024, 0.014, 0.13, 0, 0, -0.035));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.SHELL_RED, 0.038, 0.135, 0.038, 0, 0, 0.095, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.POLYMER, 0.04, 0.024, 0.04, 0, 0, 0.042, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.CHROME_STEEL, 0.03, 0.03, 0.012, 0, 0, 0.172, { ry: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.03, 0.072, 0.046, 0, 0.016, -0.145));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRASS_ROUND, 0.034, 0.028, 0.034, 0, 0.008, -0.145, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.BRUSHED_STEEL, 0.026, 0.022, 0.074, 0, -0.018, -0.19));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.BRUSHED_STEEL, 0.026, 0.022, 0.092, 0, 0.044, -0.2));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.CHROME_STEEL, 0.025, 0.032, 0.024, 0, 0.026, -0.236, { rx: 0.18 }));
      for (let t = 0; t <= 2; t++) {
        const tz = -0.182 - t * 0.018;
        parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.DARK_STEEL, 0.022, 0.008, 0.012, 0, -0.004, tz));
        parts.push(part(PrimitiveShape.WEDGE, PartMaterialRole.DARK_STEEL, 0.022, 0.008, 0.012, 0, 0.03, tz, { rx: Math.PI }));
      }
      break;

    case MeleeId.KATANA:
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.PARACORD_WRAP, 0.03, 0.23, 0.03, 0, 0, 0.04, { rx: HALF_PI }));
      for (let w = -2; w <= 5; w++) {
        parts.push(part(PrimitiveShape.RING, PartMaterialRole.SKIN, 0.033, 0.033, 0.01, 0, 0, w * 0.024));
      }
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.BRASS_ROUND, 0.01, 0.012, 0.018, -0.015, 0.002, 0.025));
      parts.push(part(PrimitiveShape.OCTAHEDRON, PartMaterialRole.BRASS_ROUND, 0.01, 0.012, 0.018, 0.015, 0.002, 0.065));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRASS_ROUND, 0.032, 0.018, 0.032, 0, 0, 0.168, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.CYLINDER, PartMaterialRole.BRASS_ROUND, 0.094, 0.008, 0.094, 0, 0, -0.082, { rx: HALF_PI }));
      parts.push(part(PrimitiveShape.RING, PartMaterialRole.DARK_STEEL, 0.098, 0.098, 0.01, 0, 0, -0.082));
      parts.push(part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.BRASS_ROUND, 0.015, 0.032, 0.03, 0, 0.006, -0.104));
      parts.push(part(PrimitiveShape.BLADE_KATANA, PartMaterialRole.DAMASCUS_STEEL, 0.009, 0.038, 0.68, 0, 0.025, -0.45, { rx: -0.045 }));
      parts.push(part(PrimitiveShape.BLADE_KATANA, PartMaterialRole.CHROME_STEEL, 0.0045, 0.022, 0.66, 0, 0.018, -0.445, { rx: -0.045 }));
      break;
  }
  return parts;
}

export const WeaponBlueprintFactory = {
  weaponParts: {
    [WeaponId.M4A1]: buildFirearmParts(WeaponId.M4A1),
    [WeaponId.AK47]: buildFirearmParts(WeaponId.AK47),
    [WeaponId.AK47_MYTHIC]: buildFirearmParts(WeaponId.AK47_MYTHIC),
    [WeaponId.MP5]: buildFirearmParts(WeaponId.MP5),
    [WeaponId.P90]: buildFirearmParts(WeaponId.P90),
    [WeaponId.SHOTGUN]: buildFirearmParts(WeaponId.SHOTGUN),
    [WeaponId.AWP]: buildFirearmParts(WeaponId.AWP),
    [WeaponId.DEAGLE]: buildFirearmParts(WeaponId.DEAGLE),
  } as Record<WeaponId, ModelPart[]>,

  meleeParts: {
    [MeleeId.KNIFE]: buildMeleeParts(MeleeId.KNIFE),
    [MeleeId.WRENCH]: buildMeleeParts(MeleeId.WRENCH),
    [MeleeId.KATANA]: buildMeleeParts(MeleeId.KATANA),
  } as Record<MeleeId, ModelPart[]>,

  medkitParts: [
    part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.MEDKIT_WHITE, 0.21, 0.095, 0.16, 0, 0, 0, { rx: -0.42, ry: 0.08, rz: 0.06 }),
    part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.DARK_STEEL, 0.216, 0.014, 0.168, 0, 0, 0, { rx: -0.42, ry: 0.08, rz: 0.06 }),
    part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.MEDKIT_RED, 0.026, 0.008, 0.076, 0, 0.05, -0.018, { rx: -0.42, ry: 0.08, rz: 0.06 }),
    part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.MEDKIT_RED, 0.076, 0.008, 0.026, 0, 0.05, -0.018, { rx: -0.42, ry: 0.08, rz: 0.06 }),
    part(PrimitiveShape.CHAMFER_CUBE, PartMaterialRole.MEDKIT_BIO, 0.062, 0.008, 0.01, 0, 0.025, 0.048, { rx: -0.42, ry: 0.08, rz: 0.06 }),
  ] as ModelPart[],

  shotgunShellParts: [
    part(PrimitiveShape.CYLINDER, PartMaterialRole.SHELL_RED, 0.019, 0.044, 0.019, 0, 0.008, 0),
    part(PrimitiveShape.CYLINDER, PartMaterialRole.BRASS_ROUND, 0.0205, 0.018, 0.0205, 0, -0.02, 0),
    part(PrimitiveShape.SPHERE, PartMaterialRole.SHELL_RED, 0.018, 0.012, 0.018, 0, 0.03, 0),
  ] as ModelPart[],
};
