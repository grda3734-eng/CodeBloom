import { type ColliderBox, MapId, type WorldBounds } from '../model/gameModels';
import { Vec3 } from './math3d';

export enum MatTag {
  ASPHALT = 'ASPHALT',
  GRASS = 'GRASS',
  CURB = 'CURB',
  BLUE_STUCCO = 'BLUE_STUCCO',
  YELLOW_STUCCO = 'YELLOW_STUCCO',
  PLASTER = 'PLASTER',
  OAK_FLOOR = 'OAK_FLOOR',
  BRICK = 'BRICK',
  ROOF = 'ROOF',
  WOOD = 'WOOD',
  TRIM_WHITE = 'TRIM_WHITE',
  WINDOW = 'WINDOW',
  BARREL_RED = 'BARREL_RED',
  BARREL_BLUE = 'BARREL_BLUE',
  BARREL_HAZARD = 'BARREL_HAZARD',
  DOCK_CONCRETE = 'DOCK_CONCRETE',
  CONTAINER_RED = 'CONTAINER_RED',
  CONTAINER_BLUE = 'CONTAINER_BLUE',
  CONTAINER_YELLOW = 'CONTAINER_YELLOW',
  CONTAINER_GREEN = 'CONTAINER_GREEN',
  STEEL = 'STEEL',
  TREADPLATE = 'TREADPLATE',
  HAZARD = 'HAZARD',
  CONCRETE_WALL = 'CONCRETE_WALL',
  TILE = 'TILE',
  WATER = 'WATER',
  SANDSTONE = 'SANDSTONE',
  TERRACOTTA = 'TERRACOTTA',
  AWNING_BLUE = 'AWNING_BLUE',
  AWNING_RED = 'AWNING_RED',
  TARGET_RED = 'TARGET_RED',
  NUKETOWN_SIGN = 'NUKETOWN_SIGN',
  BUS_YELLOW = 'BUS_YELLOW',
  CAR_TEAL = 'CAR_TEAL',
  CAR_RED = 'CAR_RED',
  MILITARY_GREEN = 'MILITARY_GREEN',
  TIRE_BLACK = 'TIRE_BLACK',
  GLASS_DARK = 'GLASS_DARK',
  STRIPE_GOLD = 'STRIPE_GOLD',
  CHROME = 'CHROME',
  CAR_GRILLE = 'CAR_GRILLE',
  HEADLIGHT = 'HEADLIGHT',
  TAILLIGHT = 'TAILLIGHT',
  WHEEL_RIM = 'WHEEL_RIM',
  WOOD_CRATE = 'WOOD_CRATE',
  SANDBAG = 'SANDBAG',
  STONE_PAVING = 'STONE_PAVING',
  DOOR_WOOD = 'DOOR_WOOD',
  METAL_SHUTTER = 'METAL_SHUTTER',
  AC_UNIT = 'AC_UNIT',
  CANVAS_OLIVE = 'CANVAS_OLIVE',
}

export enum MapShape {
  BOX = 'BOX',
  WEDGE = 'WEDGE',
}

export interface VisualBox {
  w: number;
  h: number;
  d: number;
  cx: number;
  cy: number;
  cz: number;
  mat: MatTag;
  rotX: number;
  rotY: number;
  rotZ: number;
  shape: MapShape;
}

export interface VisualCylinder {
  radius: number;
  height: number;
  cx: number;
  cy: number;
  cz: number;
  mat: MatTag;
  rotX: number;
  rotY: number;
  rotZ: number;
}

export interface MapBuildResult {
  mapId: MapId;
  boxes: VisualBox[];
  cylinders: VisualCylinder[];
  colliders: ColliderBox[];
  blueSpawns: Vec3[];
  redSpawns: Vec3[];
  ffaSpawns: Vec3[];
  waypoints: Vec3[];
  coverPoints: Vec3[];
  worldBounds: WorldBounds;
}

interface OpeningSpec {
  start: number;
  end: number;
  bottomY: number;
  topY: number;
}

function makeCollider(partial: Partial<ColliderBox> & {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}): ColliderBox {
  return {
    isRamp: false,
    rampAxis: 'x',
    rampSlope: 1,
    hollowUnder: false,
    isCylinder: false,
    cx: 0,
    cz: 0,
    radius: 0,
    rotY: 0,
    halfW: 0,
    halfD: 0,
    cosY: 1,
    sinY: 0,
    blocksMovement: true,
    blocksBullets: true,
    ...partial,
  };
}

class Builder {
  readonly boxes: VisualBox[] = [];
  readonly cylinders: VisualCylinder[] = [];
  readonly colliders: ColliderBox[] = [];

  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    yBottom: number,
    z: number,
    mat: MatTag,
    collide = true,
    shape: MapShape = MapShape.BOX,
  ): void {
    this.boxes.push({
      w,
      h,
      d,
      cx: x,
      cy: yBottom + h * 0.5,
      cz: z,
      mat,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      shape,
    });
    if (collide) {
      this.colliders.push(
        makeCollider({
          minX: x - w * 0.5,
          maxX: x + w * 0.5,
          minY: yBottom,
          maxY: yBottom + h,
          minZ: z - d * 0.5,
          maxZ: z + d * 0.5,
        }),
      );
    }
  }

  addRotatedBox(
    w: number,
    h: number,
    d: number,
    cx: number,
    cy: number,
    cz: number,
    mat: MatTag,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
    shape: MapShape = MapShape.BOX,
  ): void {
    this.boxes.push({ w, h, d, cx, cy, cz, mat, rotX, rotY, rotZ, shape });
  }

  addCylinder(
    radius: number,
    height: number,
    cx: number,
    cy: number,
    cz: number,
    mat: MatTag,
    rotX = 0,
    rotY = 0,
    rotZ = 0,
  ): void {
    this.cylinders.push({ radius, height, cx, cy, cz, mat, rotX, rotY, rotZ });
  }

  addWallWithOpenings(
    axis: 'x' | 'z',
    fixedCoord: number,
    spanStart: number,
    spanEnd: number,
    yBottom: number,
    height: number,
    thickness: number,
    openings: OpeningSpec[],
    mat: MatTag,
    trimMat: MatTag | null = null,
    addGlassInWindows = false,
  ): void {
    const sorted = [...openings].sort((a, b) => a.start - b.start);
    let cursor = spanStart;

    const emitSegment = (s0: number, s1: number, segY: number, segH: number) => {
      const len = s1 - s0;
      if (len < 0.05 || segH < 0.05) return;
      const mid = (s0 + s1) * 0.5;
      if (axis === 'z') {
        this.addBox(thickness, segH, len, fixedCoord, segY, mid, mat, true);
      } else {
        this.addBox(len, segH, thickness, mid, segY, fixedCoord, mat, true);
      }
    };

    for (const op of sorted) {
      if (op.start > cursor) emitSegment(cursor, op.start, yBottom, height);
      if (op.bottomY > yBottom)
        emitSegment(op.start, op.end, yBottom, op.bottomY - yBottom);
      const wallTop = yBottom + height;
      if (op.topY < wallTop)
        emitSegment(op.start, op.end, op.topY, wallTop - op.topY);

      const opLen = op.end - op.start;
      const opMid = (op.start + op.end) * 0.5;
      const isWindow = op.bottomY > yBottom + 0.35;
      if (trimMat !== null) {
        const fThick = thickness + 0.08;
        if (axis === 'z') {
          this.addBox(fThick, 0.08, opLen + 0.12, fixedCoord, op.topY - 0.04, opMid, trimMat, false);
          this.addBox(fThick, 0.07, 0.07, fixedCoord, op.bottomY, op.start + 0.03, trimMat, false);
          this.addBox(fThick, 0.07, 0.07, fixedCoord, op.bottomY, op.end - 0.03, trimMat, false);
          if (isWindow) {
            this.addBox(fThick + 0.06, 0.09, opLen + 0.16, fixedCoord, op.bottomY - 0.04, opMid, trimMat, false);
            this.addBox(fThick, op.topY - op.bottomY, 0.06, fixedCoord, op.bottomY, op.start + 0.03, trimMat, false);
            this.addBox(fThick, op.topY - op.bottomY, 0.06, fixedCoord, op.bottomY, op.end - 0.03, trimMat, false);
          } else {
            this.addBox(fThick, op.topY - op.bottomY, 0.07, fixedCoord, op.bottomY, op.start + 0.03, trimMat, false);
            this.addBox(fThick, op.topY - op.bottomY, 0.07, fixedCoord, op.bottomY, op.end - 0.03, trimMat, false);
          }
        } else {
          this.addBox(opLen + 0.12, 0.08, fThick, opMid, op.topY - 0.04, fixedCoord, trimMat, false);
          if (isWindow) {
            this.addBox(opLen + 0.16, 0.09, fThick + 0.06, opMid, op.bottomY - 0.04, fixedCoord, trimMat, false);
            this.addBox(0.06, op.topY - op.bottomY, fThick, op.start + 0.03, op.bottomY, fixedCoord, trimMat, false);
            this.addBox(0.06, op.topY - op.bottomY, fThick, op.end - 0.03, op.bottomY, fixedCoord, trimMat, false);
          } else {
            this.addBox(0.07, op.topY - op.bottomY, fThick, op.start + 0.03, op.bottomY, fixedCoord, trimMat, false);
            this.addBox(0.07, op.topY - op.bottomY, fThick, op.end - 0.03, op.bottomY, fixedCoord, trimMat, false);
          }
        }
      }
      if (addGlassInWindows && isWindow) {
        const paneH = op.topY - op.bottomY - 0.08;
        if (axis === 'z') {
          this.addBox(0.03, paneH, opLen - 0.08, fixedCoord, op.bottomY + 0.04, opMid, MatTag.WINDOW, false);
        } else {
          this.addBox(opLen - 0.08, paneH, 0.03, opMid, op.bottomY + 0.04, fixedCoord, MatTag.WINDOW, false);
        }
      }
      cursor = Math.max(cursor, op.end);
    }
    if (cursor < spanEnd) emitSegment(cursor, spanEnd, yBottom, height);
  }

  addRamp(
    w: number,
    h: number,
    d: number,
    x: number,
    yBottom: number,
    z: number,
    axis: 'x' | 'z',
    slope: number,
    mat: MatTag,
    trimMat: MatTag | null = null,
  ): void {
    const steps = 14;
    const stepH = h / steps;
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const fillH = (i + 1) * stepH;
      if (axis === 'z') {
        const sz = z - d * 0.5 + (slope === 1 ? t : 1 - t) * d;
        this.addBox(w, fillH, d / steps + 0.03, x, yBottom, sz, mat, false);
      } else {
        const sx = x - w * 0.5 + (slope === 1 ? t : 1 - t) * w;
        this.addBox(w / steps + 0.03, fillH, d, sx, yBottom, z, mat, false);
      }
    }
    if (trimMat !== null) {
      if (axis === 'z') {
        for (const ox of [-w * 0.5 + 0.06, w * 0.5 - 0.06]) {
          this.addBox(0.1, h * 0.45 + 0.35, 0.14, x + ox, yBottom, z - d * 0.5 + 0.1, trimMat, false);
          this.addBox(0.1, h * 0.45 + 0.35, 0.14, x + ox, yBottom, z + d * 0.5 - 0.1, trimMat, false);
        }
      } else {
        for (const oz of [-d * 0.5 + 0.06, d * 0.5 - 0.06]) {
          this.addBox(0.14, h * 0.45 + 0.35, 0.1, x - w * 0.5 + 0.1, yBottom, z + oz, trimMat, false);
          this.addBox(0.14, h * 0.45 + 0.35, 0.1, x + w * 0.5 - 0.1, yBottom, z + oz, trimMat, false);
        }
      }
    }
    this.colliders.push(
      makeCollider({
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minY: yBottom,
        maxY: yBottom + h,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        isRamp: true,
        rampAxis: axis,
        rampSlope: slope,
        hollowUnder: false,
      }),
    );
  }

  addRailing(
    axis: 'x' | 'z',
    fixedCoord: number,
    spanStart: number,
    spanEnd: number,
    yBottom: number,
    height: number,
    mat: MatTag,
  ): void {
    const len = spanEnd - spanStart;
    const mid = (spanStart + spanEnd) * 0.5;
    const posts = Math.max(2, Math.round(len / 1.6) + 1);
    if (axis === 'x') {
      this.addBox(len, 0.09, 0.1, mid, yBottom + height - 0.09, fixedCoord, mat, false);
      this.addBox(len, 0.06, 0.06, mid, yBottom + height * 0.48, fixedCoord, mat, false);
      for (let i = 0; i < posts; i++) {
        const px = spanStart + (i / (posts - 1)) * len;
        this.addBox(0.08, height, 0.08, px, yBottom, fixedCoord, mat, false);
      }
      this.colliders.push(
        makeCollider({
          minX: spanStart,
          maxX: spanEnd,
          minY: yBottom,
          maxY: yBottom + height,
          minZ: fixedCoord - 0.08,
          maxZ: fixedCoord + 0.08,
          blocksMovement: true,
          blocksBullets: false,
        }),
      );
      this.colliders.push(
        makeCollider({
          minX: spanStart,
          maxX: spanEnd,
          minY: yBottom + height - 0.09,
          maxY: yBottom + height,
          minZ: fixedCoord - 0.05,
          maxZ: fixedCoord + 0.05,
          blocksMovement: false,
          blocksBullets: true,
        }),
      );
      this.colliders.push(
        makeCollider({
          minX: spanStart,
          maxX: spanEnd,
          minY: yBottom + height * 0.48,
          maxY: yBottom + height * 0.48 + 0.06,
          minZ: fixedCoord - 0.03,
          maxZ: fixedCoord + 0.03,
          blocksMovement: false,
          blocksBullets: true,
        }),
      );
    } else {
      this.addBox(0.1, 0.09, len, fixedCoord, yBottom + height - 0.09, mid, mat, false);
      this.addBox(0.06, 0.06, len, fixedCoord, yBottom + height * 0.48, mid, mat, false);
      for (let i = 0; i < posts; i++) {
        const pz = spanStart + (i / (posts - 1)) * len;
        this.addBox(0.08, height, 0.08, fixedCoord, yBottom, pz, mat, false);
      }
      this.colliders.push(
        makeCollider({
          minX: fixedCoord - 0.08,
          maxX: fixedCoord + 0.08,
          minY: yBottom,
          maxY: yBottom + height,
          minZ: spanStart,
          maxZ: spanEnd,
          blocksMovement: true,
          blocksBullets: false,
        }),
      );
      this.colliders.push(
        makeCollider({
          minX: fixedCoord - 0.05,
          maxX: fixedCoord + 0.05,
          minY: yBottom + height - 0.09,
          maxY: yBottom + height,
          minZ: spanStart,
          maxZ: spanEnd,
          blocksMovement: false,
          blocksBullets: true,
        }),
      );
      this.colliders.push(
        makeCollider({
          minX: fixedCoord - 0.03,
          maxX: fixedCoord + 0.03,
          minY: yBottom + height * 0.48,
          maxY: yBottom + height * 0.48 + 0.06,
          minZ: spanStart,
          maxZ: spanEnd,
          blocksMovement: false,
          blocksBullets: true,
        }),
      );
    }
  }

  addCylinderCollider(
    cx: number,
    cz: number,
    radius: number,
    minY: number,
    maxY: number,
    blocksMovement = true,
    blocksBullets = true,
  ): void {
    this.colliders.push(
      makeCollider({
        minX: cx - radius,
        maxX: cx + radius,
        minY,
        maxY,
        minZ: cz - radius,
        maxZ: cz + radius,
        isCylinder: true,
        cx,
        cz,
        radius,
        blocksMovement,
        blocksBullets,
      }),
    );
  }

  addObbCollider(
    cx: number,
    cz: number,
    rotY: number,
    halfX: number,
    halfZ: number,
    minY: number,
    maxY: number,
    blocksMovement = true,
    blocksBullets = true,
  ): void {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cAbs = Math.abs(cosY);
    const sAbs = Math.abs(sinY);
    const ex = halfX * cAbs + halfZ * sAbs;
    const ez = halfX * sAbs + halfZ * cAbs;
    this.colliders.push(
      makeCollider({
        minX: cx - ex,
        maxX: cx + ex,
        minY,
        maxY,
        minZ: cz - ez,
        maxZ: cz + ez,
        rotY,
        cx,
        cz,
        halfW: halfX,
        halfD: halfZ,
        cosY,
        sinY,
        blocksMovement,
        blocksBullets,
      }),
    );
  }

  private addVehicleLocalCollider(
    x: number,
    z: number,
    rotY: number,
    lx: number,
    lz: number,
    halfW: number,
    halfD: number,
    minY: number,
    maxY: number,
    blocksMovement = true,
    blocksBullets = true,
  ): void {
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const wx = x + lx * cosY + lz * sinY;
    const wz = z - lx * sinY + lz * cosY;
    this.addObbCollider(wx, wz, rotY, halfW, halfD, minY, maxY, blocksMovement, blocksBullets);
  }

  addDetailedBarrel(bx: number, by: number, bz: number, mat: MatTag, collide = true): void {
    this.addCylinder(0.41, 1.14, bx, by + 0.57, bz, mat);
    this.addCylinder(0.435, 0.055, bx, by + 0.36, bz, MatTag.STEEL);
    this.addCylinder(0.435, 0.055, bx, by + 0.78, bz, MatTag.STEEL);
    this.addCylinder(0.43, 0.045, bx, by + 1.12, bz, MatTag.STEEL);
    this.addCylinder(0.06, 0.04, bx + 0.2, by + 1.15, bz + 0.14, MatTag.CHROME);
    if (collide) {
      this.addCylinderCollider(bx, bz, 0.435, by, by + 1.15);
    }
  }

  addDetailedCrate(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    rotY = 0,
    collide = true,
  ): void {
    if (rotY === 0) {
      this.addBox(w, h, d, cx, cy, cz, MatTag.WOOD_CRATE, collide);
      this.addBox(w + 0.04, 0.09, d + 0.04, cx, cy + h - 0.09, cz, MatTag.WOOD, false);
      this.addBox(w + 0.04, 0.09, d + 0.04, cx, cy, cz, MatTag.WOOD, false);
    } else {
      this.addRotatedBox(w, h, d, cx, cy + h * 0.5, cz, MatTag.WOOD_CRATE, 0, rotY, 0);
      this.addRotatedBox(w + 0.04, 0.09, d + 0.04, cx, cy + h - 0.045, cz, MatTag.WOOD, 0, rotY, 0);
      this.addRotatedBox(w + 0.04, 0.09, d + 0.04, cx, cy + 0.045, cz, MatTag.WOOD, 0, rotY, 0);
      if (collide) {
        this.addObbCollider(cx, cz, rotY, w * 0.5, d * 0.5, cy, cy + h);
      }
    }
  }

  addJerseyBarrier(cx: number, cy: number, cz: number, length: number, axis: 'x' | 'z'): void {
    if (axis === 'x') {
      this.addBox(length, 0.42, 0.78, cx, cy, cz, MatTag.CONCRETE_WALL, false);
      this.addBox(length, 0.72, 0.34, cx, cy + 0.42, cz, MatTag.CONCRETE_WALL, false);
      this.addRotatedBox(length, 0.48, 0.22, cx, cy + 0.62, cz + 0.28, MatTag.CONCRETE_WALL, 0, 0, 0, MapShape.WEDGE);
      this.addRotatedBox(length, 0.48, 0.22, cx, cy + 0.62, cz - 0.28, MatTag.CONCRETE_WALL, 0, Math.PI, 0, MapShape.WEDGE);
      this.addBox(length, 0.08, 0.36, cx, cy + 1.07, cz, MatTag.STRIPE_GOLD, false);
      this.colliders.push(
        makeCollider({
          minX: cx - length * 0.5,
          maxX: cx + length * 0.5,
          minY: cy,
          maxY: cy + 1.15,
          minZ: cz - 0.4,
          maxZ: cz + 0.4,
        }),
      );
    } else {
      this.addBox(0.78, 0.42, length, cx, cy, cz, MatTag.CONCRETE_WALL, false);
      this.addBox(0.34, 0.72, length, cx, cy + 0.42, cz, MatTag.CONCRETE_WALL, false);
      this.addRotatedBox(length, 0.48, 0.22, cx + 0.28, cy + 0.62, cz, MatTag.CONCRETE_WALL, 0, Math.PI * 0.5, 0, MapShape.WEDGE);
      this.addRotatedBox(length, 0.48, 0.22, cx - 0.28, cy + 0.62, cz, MatTag.CONCRETE_WALL, 0, -Math.PI * 0.5, 0, MapShape.WEDGE);
      this.addBox(0.36, 0.08, length, cx, cy + 1.07, cz, MatTag.STRIPE_GOLD, false);
      this.colliders.push(
        makeCollider({
          minX: cx - 0.4,
          maxX: cx + 0.4,
          minY: cy,
          maxY: cy + 1.15,
          minZ: cz - length * 0.5,
          maxZ: cz + length * 0.5,
        }),
      );
    }
  }

  addSandbagWall(cx: number, cy: number, cz: number, length: number, axis: 'x' | 'z'): void {
    const rows = 3;
    const bagH = 0.28;
    const cols = Math.max(2, Math.floor(length / 0.72));
    const step = length / cols;
    for (let r = 0; r < rows; r++) {
      const y = cy + r * bagH;
      for (let c = 0; c < cols; c++) {
        const off = -length * 0.5 + (c + 0.5) * step;
        const stagger = r % 2 === 1 ? 0.06 : -0.04;
        if (axis === 'x') {
          this.addBox(step * 0.94, bagH * 0.96, 0.58 - r * 0.06, cx + off, y, cz + stagger, MatTag.SANDBAG, false);
        } else {
          this.addBox(0.58 - r * 0.06, bagH * 0.96, step * 0.94, cx + stagger, y, cz + off, MatTag.SANDBAG, false);
        }
      }
    }
    if (axis === 'x') {
      this.colliders.push(
        makeCollider({
          minX: cx - length * 0.5,
          maxX: cx + length * 0.5,
          minY: cy,
          maxY: cy + rows * bagH,
          minZ: cz - 0.34,
          maxZ: cz + 0.34,
        }),
      );
    } else {
      this.colliders.push(
        makeCollider({
          minX: cx - 0.34,
          maxX: cx + 0.34,
          minY: cy,
          maxY: cy + rows * bagH,
          minZ: cz - length * 0.5,
          maxZ: cz + length * 0.5,
        }),
      );
    }
  }

  addLightPole(x: number, z: number, rotY = 0): void {
    this.addCylinder(0.11, 5.2, x, 2.6, z, MatTag.STEEL);
    this.addCylinder(0.22, 0.32, x, 0.16, z, MatTag.CONCRETE_WALL);
    const armDx = Math.sin(rotY) * 0.85;
    const armDz = Math.cos(rotY) * 0.85;
    this.addRotatedBox(0.12, 0.12, 1.6, x + armDx * 0.7, 5.15, z + armDz * 0.7, MatTag.STEEL, 0, rotY, 0);
    this.addRotatedBox(0.46, 0.12, 0.64, x + armDx * 1.45, 5.05, z + armDz * 1.45, MatTag.HEADLIGHT, 0, rotY, 0);
    this.colliders.push(
      makeCollider({ minX: x - 0.2, maxX: x + 0.2, minY: 0, maxY: 5.2, minZ: z - 0.2, maxZ: z + 0.2 }),
    );
  }

  addAcUnit(cx: number, yBottom: number, cz: number, rotY = 0): void {
    this.addRotatedBox(1.45, 0.95, 1.05, cx, yBottom + 0.475, cz, MatTag.AC_UNIT, 0, rotY, 0);
    this.addRotatedBox(1.52, 0.08, 1.12, cx, yBottom + 0.98, cz, MatTag.STEEL, 0, rotY, 0);
  }

  createPerimeterWalls(bounds: WorldBounds, height: number, mat: MatTag): void {
    const t = 1.6;
    const w = bounds.maxX - bounds.minX + t * 2;
    const d = bounds.maxZ - bounds.minZ + t * 2;
    this.addBox(w, height, t, (bounds.minX + bounds.maxX) * 0.5, 0, bounds.minZ - t * 0.5, mat);
    this.addBox(w, height, t, (bounds.minX + bounds.maxX) * 0.5, 0, bounds.maxZ + t * 0.5, mat);
    this.addBox(t, height, d, bounds.minX - t * 0.5, 0, (bounds.minZ + bounds.maxZ) * 0.5, mat);
    this.addBox(t, height, d, bounds.maxX + t * 0.5, 0, (bounds.minZ + bounds.maxZ) * 0.5, mat);
  }

  private emitVehicleBox(
    x: number,
    z: number,
    rotY: number,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number,
    mat: MatTag,
    localRotX = 0,
    localRotY = 0,
    localRotZ = 0,
    shape: MapShape = MapShape.BOX,
  ): void {
    const wx = x + lx * Math.cos(rotY) + lz * Math.sin(rotY);
    const wz = z - lx * Math.sin(rotY) + lz * Math.cos(rotY);
    this.addRotatedBox(w, h, d, wx, ly, wz, mat, localRotX, rotY + localRotY, localRotZ, shape);
  }

  private emitVehicleWheel(
    x: number,
    z: number,
    rotY: number,
    lx: number,
    lz: number,
    radius: number,
    width: number,
  ): void {
    const px = x + lx * Math.cos(rotY) + lz * Math.sin(rotY);
    const pz = z - lx * Math.sin(rotY) + lz * Math.cos(rotY);
    this.addCylinder(radius, width, px, radius, pz, MatTag.TIRE_BLACK, 0, rotY, Math.PI / 2);
    this.addCylinder(radius * 0.62, width + 0.025, px, radius, pz, MatTag.WHEEL_RIM, 0, rotY, Math.PI / 2);
    this.addCylinder(radius * 0.22, width + 0.045, px, radius, pz, MatTag.CHROME, 0, rotY, Math.PI / 2);
  }

  addSchoolBus(x: number, z: number, rotY: number): void {
    this.emitVehicleBox(x, z, rotY, 0, 0.46, 0, 2.52, 0.34, 10.35, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 0.5, 5.45, 2.58, 0.3, 0.28, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 0, 0.5, -4.42, 2.58, 0.3, 0.28, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 0, 1.02, 0.05, 2.55, 0.92, 8.65, MatTag.BUS_YELLOW);
    this.emitVehicleBox(x, z, rotY, 0, 2.24, 0.05, 2.5, 0.42, 8.6, MatTag.BUS_YELLOW);
    this.emitVehicleBox(x, z, rotY, 0, 1.78, 0.05, 2.4, 0.66, 8.35, MatTag.GLASS_DARK);
    for (const pz of [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]) {
      this.emitVehicleBox(x, z, rotY, 0, 1.78, pz, 2.53, 0.68, 0.14, MatTag.BUS_YELLOW);
    }
    this.emitVehicleBox(x, z, rotY, 0, 1.84, 4.18, 2.42, 0.66, 0.42, MatTag.GLASS_DARK, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 2.54, 0.05, 2.38, 0.24, 8.35, MatTag.TRIM_WHITE);
    this.emitVehicleBox(x, z, rotY, 0, 2.7, -1.6, 0.88, 0.1, 0.88, MatTag.TRIM_WHITE);
    this.emitVehicleBox(x, z, rotY, 0, 2.7, 1.8, 0.88, 0.1, 0.88, MatTag.TRIM_WHITE);
    this.emitVehicleBox(x, z, rotY, 0, 1.02, 4.82, 2.22, 0.78, 1.55, MatTag.BUS_YELLOW);
    this.emitVehicleBox(x, z, rotY, 0, 1.46, 4.86, 2.16, 0.22, 1.45, MatTag.BUS_YELLOW, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 1.04, 5.6, 1.25, 0.56, 0.08, MatTag.CAR_GRILLE);
    this.emitVehicleBox(x, z, rotY, -0.85, 0.98, 5.6, 0.28, 0.22, 0.08, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.85, 0.98, 5.6, 0.28, 0.22, 0.08, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0, 1.46, -4.3, 0.96, 1.55, 0.08, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, -0.98, 1.04, -4.3, 0.3, 0.2, 0.08, MatTag.TAILLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.98, 1.04, -4.3, 0.3, 0.2, 0.08, MatTag.TAILLIGHT);
    this.emitVehicleBox(x, z, rotY, -1.38, 1.72, 4.15, 0.14, 0.34, 0.18, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 1.38, 1.72, 4.15, 0.14, 0.34, 0.18, MatTag.CHROME);
    for (const wz of [-3.1, 3.3]) {
      for (const wx of [-1.18, 1.18]) {
        this.emitVehicleWheel(x, z, rotY, wx, wz, 0.46, 0.36);
      }
    }
    this.addVehicleLocalCollider(x, z, rotY, 0, 0.05, 1.28, 4.35, 0, 2.66);
    this.addVehicleLocalCollider(x, z, rotY, 0, 4.92, 1.12, 0.72, 0, 1.54);
  }

  addMilitaryTruck(x: number, z: number, rotY: number, colorMat: MatTag = MatTag.MILITARY_GREEN): void {
    this.emitVehicleBox(x, z, rotY, 0, 0.48, 0, 2.46, 0.34, 6.55, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 0.62, 3.32, 2.48, 0.36, 0.24, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 1.24, 1.92, 2.34, 1.22, 2.05, colorMat);
    this.emitVehicleBox(x, z, rotY, 0, 1.88, 1.55, 2.32, 0.42, 1.45, colorMat);
    this.emitVehicleBox(x, z, rotY, 0, 1.78, 2.45, 2.08, 0.56, 0.42, MatTag.GLASS_DARK, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 1.24, 2.86, 2.18, 0.64, 1.02, colorMat);
    this.emitVehicleBox(x, z, rotY, 0, 1.18, 3.38, 1.36, 0.5, 0.08, MatTag.CAR_GRILLE);
    this.emitVehicleBox(x, z, rotY, -0.84, 1.15, 3.38, 0.28, 0.22, 0.08, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.84, 1.15, 3.38, 0.28, 0.22, 0.08, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, -1.24, 1.95, 1.05, 0.14, 1.45, 0.14, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, -1.3, 1.68, 2.15, 0.12, 0.32, 0.16, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 1.3, 1.68, 2.15, 0.12, 0.32, 0.16, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 1.12, -1.25, 2.48, 0.88, 4.05, colorMat);
    this.emitVehicleBox(x, z, rotY, 0, 1.98, -1.25, 2.38, 0.92, 3.92, MatTag.CANVAS_OLIVE);
    this.emitVehicleBox(x, z, rotY, -0.92, 0.85, -3.28, 0.32, 0.18, 0.08, MatTag.TAILLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.92, 0.85, -3.28, 0.32, 0.18, 0.08, MatTag.TAILLIGHT);
    for (const wz of [-2.25, -0.55, 2.05]) {
      for (const wx of [-1.15, 1.15]) {
        this.emitVehicleWheel(x, z, rotY, wx, wz, 0.48, 0.38);
      }
    }
    this.addVehicleLocalCollider(x, z, rotY, 0, -1.25, 1.24, 2.04, 0, 2.44);
    this.addVehicleLocalCollider(x, z, rotY, 0, 1.65, 1.18, 0.88, 0, 2.12);
    this.addVehicleLocalCollider(x, z, rotY, 0, 2.94, 1.12, 0.48, 0, 1.58);
  }

  addSedan(x: number, z: number, rotY: number, mat: MatTag): void {
    this.emitVehicleBox(x, z, rotY, 0, 0.56, 0, 1.92, 0.54, 4.38, mat);
    this.emitVehicleBox(x, z, rotY, 0, 0.28, 0, 1.88, 0.16, 4.28, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 0.9, 1.48, 1.78, 0.18, 1.35, mat, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 0.9, -1.62, 1.76, 0.16, 1.05, mat, 0, Math.PI, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 1.42, -0.18, 1.54, 0.12, 1.32, mat);
    this.emitVehicleBox(x, z, rotY, 0, 1.14, 0.72, 1.56, 0.54, 0.58, MatTag.GLASS_DARK, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 1.14, -1.04, 1.54, 0.54, 0.54, MatTag.GLASS_DARK, 0, Math.PI, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 1.16, -0.18, 1.58, 0.44, 1.28, MatTag.GLASS_DARK);
    this.emitVehicleBox(x, z, rotY, 0, 1.18, -0.18, 1.62, 0.48, 0.14, mat);
    this.emitVehicleBox(x, z, rotY, 0, 0.36, 2.22, 1.94, 0.22, 0.18, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 0, 0.36, -2.22, 1.94, 0.22, 0.18, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 0, 0.64, 2.2, 0.96, 0.26, 0.06, MatTag.CAR_GRILLE);
    this.emitVehicleBox(x, z, rotY, -0.7, 0.66, 2.2, 0.34, 0.2, 0.06, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.7, 0.66, 2.2, 0.34, 0.2, 0.06, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, -0.68, 0.68, -2.2, 0.38, 0.18, 0.06, MatTag.TAILLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.68, 0.68, -2.2, 0.38, 0.18, 0.06, MatTag.TAILLIGHT);
    this.emitVehicleBox(x, z, rotY, -0.96, 0.96, 0.45, 0.16, 0.11, 0.12, mat);
    this.emitVehicleBox(x, z, rotY, 0.96, 0.96, 0.45, 0.16, 0.11, 0.12, mat);
    this.emitVehicleBox(x, z, rotY, 0.58, 0.24, -2.28, 0.1, 0.1, 0.22, MatTag.CHROME);
    for (const wz of [-1.35, 1.35]) {
      for (const wx of [-0.88, 0.88]) {
        this.emitVehicleWheel(x, z, rotY, wx, wz, 0.34, 0.24);
      }
    }
    this.addVehicleLocalCollider(x, z, rotY, 0, 0, 0.96, 2.22, 0, 0.88);
    this.addVehicleLocalCollider(x, z, rotY, 0, -0.18, 0.8, 1.05, 0.88, 1.48);
  }

  addForklift(x: number, z: number, rotY: number): void {
    this.emitVehicleBox(x, z, rotY, 0, 0.56, -0.1, 1.36, 0.72, 2.05, MatTag.CONTAINER_YELLOW);
    this.emitVehicleBox(x, z, rotY, 0, 0.92, -0.82, 1.3, 0.48, 0.75, MatTag.CONTAINER_YELLOW, 0, Math.PI, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, -0.54, 1.52, -0.45, 0.09, 1.25, 0.09, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0.54, 1.52, -0.45, 0.09, 1.25, 0.09, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, -0.54, 1.52, 0.58, 0.09, 1.25, 0.09, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0.54, 1.52, 0.58, 0.09, 1.25, 0.09, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 2.16, 0.06, 1.2, 0.08, 1.22, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 2.27, -0.35, 0.16, 0.14, 0.16, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0, 1.1, -0.15, 0.52, 0.42, 0.48, MatTag.TIRE_BLACK);
    this.emitVehicleBox(x, z, rotY, -0.42, 1.35, 1.15, 0.16, 2.45, 0.18, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0.42, 1.35, 1.15, 0.16, 2.45, 0.18, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, -0.32, 0.28, 1.65, 0.12, 0.07, 1.1, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 0.32, 0.28, 1.65, 0.12, 0.07, 1.1, MatTag.CHROME);
    this.emitVehicleBox(x, z, rotY, 0, 0.65, 1.72, 0.92, 0.68, 0.92, MatTag.WOOD_CRATE);
    for (const wz of [-0.68, 0.62]) {
      for (const wx of [-0.64, 0.64]) {
        this.emitVehicleWheel(x, z, rotY, wx, wz, 0.32, 0.24);
      }
    }
    this.addVehicleLocalCollider(x, z, rotY, 0, -0.1, 0.69, 1.04, 0, 2.22);
    this.addVehicleLocalCollider(x, z, rotY, 0, 1.15, 0.5, 0.14, 0, 2.45);
    this.addVehicleLocalCollider(x, z, rotY, 0, 1.72, 0.48, 0.48, 0, 1.02);
  }

  addHumvee(x: number, z: number, rotY: number, desertTan: boolean): void {
    const mat = desertTan ? MatTag.SANDSTONE : MatTag.MILITARY_GREEN;
    this.emitVehicleBox(x, z, rotY, 0, 0.78, 0, 2.24, 0.72, 4.65, mat);
    this.emitVehicleBox(x, z, rotY, 0, 1.22, 1.52, 2.02, 0.22, 1.55, mat, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 0.82, 2.38, 2.18, 0.42, 0.2, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, 0, 0.98, 2.34, 1.24, 0.36, 0.06, MatTag.CAR_GRILLE);
    this.emitVehicleBox(x, z, rotY, -0.82, 0.96, 2.34, 0.26, 0.2, 0.06, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.82, 0.96, 2.34, 0.26, 0.2, 0.06, MatTag.HEADLIGHT);
    this.emitVehicleBox(x, z, rotY, 0, 1.66, -0.25, 1.98, 0.26, 2.15, mat);
    this.emitVehicleBox(x, z, rotY, 0, 1.44, 0.76, 1.88, 0.48, 0.42, MatTag.GLASS_DARK, 0, 0, 0, MapShape.WEDGE);
    this.emitVehicleBox(x, z, rotY, 0, 1.42, -0.35, 1.96, 0.46, 1.95, MatTag.GLASS_DARK);
    this.emitVehicleBox(x, z, rotY, 0, 1.42, -0.35, 2.02, 0.5, 0.16, mat);
    this.emitVehicleBox(x, z, rotY, 0, 1.38, -1.78, 1.98, 0.54, 1.08, mat, 0, Math.PI, 0, MapShape.WEDGE);
    const tx = x - Math.sin(rotY) * 0.2;
    const tz = z - Math.cos(rotY) * 0.2;
    this.addCylinder(0.46, 0.22, tx, 1.88, tz, MatTag.STEEL);
    this.emitVehicleBox(x, z, rotY, -0.88, 0.88, -2.34, 0.28, 0.18, 0.06, MatTag.TAILLIGHT);
    this.emitVehicleBox(x, z, rotY, 0.88, 0.88, -2.34, 0.28, 0.18, 0.06, MatTag.TAILLIGHT);
    for (const wz of [-1.52, 1.52]) {
      for (const wx of [-1.05, 1.05]) {
        this.emitVehicleWheel(x, z, rotY, wx, wz, 0.45, 0.36);
      }
    }
    this.addVehicleLocalCollider(x, z, rotY, 0, 0, 1.14, 2.36, 0, 1.16);
    this.addVehicleLocalCollider(x, z, rotY, 0, -0.45, 1.02, 1.48, 1.16, 1.98);
  }
}

function buildNuketown(): MapBuildResult {
  const b = new Builder();
  const wb: WorldBounds = { minX: -38, maxX: 38, minZ: -24, maxZ: 24 };

  b.addBox(112, 0.1, 82, 0, -0.1, 0, MatTag.ASPHALT, false);
  b.addBox(23, 0.05, 50, -27.5, 0, 0, MatTag.GRASS, false);
  b.addBox(23, 0.05, 50, 27.5, 0, 0, MatTag.GRASS, false);
  b.addBox(1.1, 0.07, 48, -16.2, 0, 0, MatTag.CURB, false);
  b.addBox(1.1, 0.07, 48, 16.2, 0, 0, MatTag.CURB, false);
  for (let z = -20; z <= 20; z += 4) {
    b.addBox(0.28, 0.02, 2.2, 0, 0, z, MatTag.STRIPE_GOLD, false);
  }

  b.createPerimeterWalls(wb, 6.2, MatTag.BRICK);

  b.addSchoolBus(-3.35, -2.25, 0.22);
  b.addMilitaryTruck(4.45, 3.35, -0.28);
  b.addSedan(-9.5, 12.5, 0.42, MatTag.CAR_TEAL);
  b.addSedan(9.6, -12.4, -0.45, MatTag.CAR_RED);

  b.addBox(4.0, 0.35, 0.85, 0, 0, -17.5, MatTag.CURB);
  b.addBox(0.25, 3.4, 0.25, -1.6, 0, -17.5, MatTag.WOOD);
  b.addBox(0.25, 3.4, 0.25, 1.6, 0, -17.5, MatTag.WOOD);
  b.addBox(3.8, 1.9, 0.16, 0, 1.8, -17.5, MatTag.NUKETOWN_SIGN);

  b.addLightPole(-15.5, -14.5, Math.PI * 0.5);
  b.addLightPole(15.5, 14.5, -Math.PI * 0.5);

  const buildEnterableHouse = (isBlue: boolean) => {
    const sign = isBlue ? -1 : 1;
    const extMat = isBlue ? MatTag.BLUE_STUCCO : MatTag.YELLOW_STUCCO;
    const xInner = sign * 17;
    const xOuter = sign * 29;
    const xMid = sign * 23;
    const xMin = Math.min(xInner, xOuter);
    const xMax = Math.max(xInner, xOuter);

    b.addBox(12.2, 0.08, 18, (xInner + xOuter) * 0.5, 0, 0, MatTag.OAK_FLOOR, false);
    b.addBox(2.8, 0.12, 8, xInner - sign * 1.4, 0, 0, MatTag.CURB, false);
    b.addBox(12.4, 0.24, 18.2, xMid, 0, 0, MatTag.CURB, false);

    b.addWallWithOpenings(
      'z',
      xInner,
      -9,
      9,
      0,
      3.25,
      0.42,
      [
        { start: -6.4, end: -3.2, bottomY: 1.0, topY: 2.4 },
        { start: -1.6, end: 1.6, bottomY: 0, topY: 2.55 },
        { start: 3.2, end: 6.4, bottomY: 1.0, topY: 2.4 },
      ],
      extMat,
      MatTag.TRIM_WHITE,
      true,
    );
    b.addWallWithOpenings(
      'z',
      xOuter,
      -9,
      9,
      0,
      3.25,
      0.42,
      [
        { start: -1.7, end: 1.7, bottomY: 0, topY: 2.55 },
        { start: 3.4, end: 6.4, bottomY: 1.0, topY: 2.4 },
      ],
      extMat,
      MatTag.TRIM_WHITE,
      true,
    );
    b.addWallWithOpenings(
      'x',
      -9,
      xMin + 0.2,
      xMax - 0.2,
      0,
      3.25,
      0.42,
      isBlue
        ? [{ start: -24.5, end: -21.5, bottomY: 0, topY: 2.55 }]
        : [{ start: 21.5, end: 24.5, bottomY: 1.0, topY: 2.4 }],
      extMat,
      MatTag.TRIM_WHITE,
      true,
    );
    b.addWallWithOpenings(
      'x',
      9,
      xMin + 0.2,
      xMax - 0.2,
      0,
      3.25,
      0.42,
      isBlue
        ? [{ start: -24.5, end: -21.5, bottomY: 1.0, topY: 2.4 }]
        : [{ start: 21.5, end: 24.5, bottomY: 0, topY: 2.55 }],
      extMat,
      MatTag.TRIM_WHITE,
      true,
    );
    b.addWallWithOpenings(
      'z',
      xMid,
      -8.6,
      8.6,
      0,
      3.25,
      0.34,
      [
        { start: -6.5, end: -4.2, bottomY: 0, topY: 2.55 },
        { start: -1.8, end: 1.8, bottomY: 0, topY: 2.6 },
      ],
      MatTag.PLASTER,
      MatTag.DOOR_WOOD,
    );

    b.addDetailedCrate(sign * 20, 0, -4.5, 2.2, 0.88, 1.3);
    b.addDetailedCrate(sign * 20.2, 0, 4.8, 1.5, 1.15, 1.5);
    b.addBox(2.0, 0.95, 1.2, sign * 25.4, 0, -5.0, MatTag.OAK_FLOOR);

    const stairWellZ0 = isBlue ? 1.5 : -8.5;
    const stairWellZ1 = isBlue ? 8.5 : -1.5;
    b.addBox(6.2, 0.24, 18.2, (xInner + xMid) * 0.5, 3.24, 0, MatTag.OAK_FLOOR);
    const slabCenterZ = isBlue ? -3.75 : 3.75;
    b.addBox(6.0, 0.24, 10.5, (xMid + xOuter) * 0.5, 3.24, slabCenterZ, MatTag.OAK_FLOOR);
    b.addBox(3.1, 0.24, 7.2, sign * 24.5, 3.24, (stairWellZ0 + stairWellZ1) * 0.5, MatTag.OAK_FLOOR);

    b.addRamp(
      2.4,
      3.48,
      6.8,
      sign * 27.35,
      0,
      (stairWellZ0 + stairWellZ1) * 0.5,
      'z',
      isBlue ? -1 : 1,
      MatTag.OAK_FLOOR,
      MatTag.WOOD,
    );

    const extBalconyZ = isBlue ? 10.6 : -10.6;
    const extStairZ = isBlue ? 14.9 : -14.9;
    b.addBox(5.2, 0.24, 3.4, xMid, 3.24, extBalconyZ, MatTag.WOOD);
    b.addRamp(3.2, 3.48, 5.4, xMid, 0, extStairZ, 'z', isBlue ? -1 : 1, MatTag.WOOD, MatTag.BRICK);
    b.addRailing('z', xMid - 2.5, extBalconyZ - 1.6, extBalconyZ + 1.6, 3.48, 0.95, MatTag.TRIM_WHITE);
    b.addRailing('z', xMid + 2.5, extBalconyZ - 1.6, extBalconyZ + 1.6, 3.48, 0.95, MatTag.TRIM_WHITE);

    const frontBalcX = xInner - sign * 1.45;
    b.addBox(2.9, 0.24, 11.4, frontBalcX, 3.24, 0, MatTag.WOOD);
    b.addBox(0.22, 3.24, 0.22, xInner - sign * 2.65, 0, -5.2, MatTag.TRIM_WHITE);
    b.addBox(0.22, 3.24, 0.22, xInner - sign * 2.65, 0, 5.2, MatTag.TRIM_WHITE);
    b.addRailing('z', xInner - sign * 2.8, -5.6, 5.6, 3.48, 0.96, MatTag.TRIM_WHITE);
    b.addRailing('x', -5.6, Math.min(xInner, frontBalcX - sign * 1.4), Math.max(xInner, frontBalcX - sign * 1.4), 3.48, 0.96, MatTag.TRIM_WHITE);
    b.addRailing('x', 5.6, Math.min(xInner, frontBalcX - sign * 1.4), Math.max(xInner, frontBalcX - sign * 1.4), 3.48, 0.96, MatTag.TRIM_WHITE);

    b.addWallWithOpenings(
      'z',
      xInner,
      -9,
      9,
      3.48,
      3.1,
      0.38,
      [
        { start: -5.2, end: -2.6, bottomY: 4.35, topY: 5.8 },
        { start: -1.5, end: 1.5, bottomY: 3.48, topY: 6.0 },
        { start: 2.6, end: 5.2, bottomY: 4.35, topY: 5.8 },
      ],
      extMat,
      MatTag.TRIM_WHITE,
      true,
    );
    b.addWallWithOpenings(
      'z',
      xOuter,
      -9,
      9,
      3.48,
      3.1,
      0.38,
      [{ start: -4.2, end: -1.4, bottomY: 4.35, topY: 5.8 }],
      extMat,
      MatTag.TRIM_WHITE,
      true,
    );
    b.addWallWithOpenings(
      'x',
      -9,
      xMin + 0.2,
      xMax - 0.2,
      3.48,
      3.1,
      0.38,
      !isBlue ? [{ start: 21.4, end: 24.6, bottomY: 3.48, topY: 6.0 }] : [],
      extMat,
      MatTag.TRIM_WHITE,
    );
    b.addWallWithOpenings(
      'x',
      9,
      xMin + 0.2,
      xMax - 0.2,
      3.48,
      3.1,
      0.38,
      isBlue ? [{ start: -24.6, end: -21.4, bottomY: 3.48, topY: 6.0 }] : [],
      extMat,
      MatTag.TRIM_WHITE,
    );

    b.addRotatedBox(7.4, 0.24, 19.6, xMid - 3.1, 7.6, 0, MatTag.ROOF, 0, 0, 0.34);
    b.addRotatedBox(7.4, 0.24, 19.6, xMid + 3.1, 7.6, 0, MatTag.ROOF, 0, 0, -0.34);
    b.addBox(12.6, 0.24, 18.6, xMid, 6.55, 0, MatTag.TRIM_WHITE);
    for (const gz of [-8.85, 8.85]) {
      b.addRotatedBox(0.32, 2.15, 6.1, xMid - 3.05, 7.62, gz, extMat, 0, -Math.PI * 0.5, 0, MapShape.WEDGE);
      b.addRotatedBox(0.32, 2.15, 6.1, xMid + 3.05, 7.62, gz, extMat, 0, Math.PI * 0.5, 0, MapShape.WEDGE);
    }
    b.addBox(1.1, 2.6, 1.1, xOuter - sign * 2.2, 7.2, -3.5, MatTag.BRICK, false);
    b.addBox(1.3, 0.16, 1.3, xOuter - sign * 2.2, 9.8, -3.5, MatTag.CURB, false);
  };

  buildEnterableHouse(true);
  buildEnterableHouse(false);

  b.addDetailedCrate(-11.5, 0, -5.5, 1.2, 1.3, 1.2);
  b.addDetailedCrate(-11.5, 0, -4.1, 1.2, 1.3, 1.2);
  b.addDetailedCrate(11.5, 0, 5.5, 1.2, 1.3, 1.2);
  b.addDetailedCrate(11.5, 0, 4.1, 1.2, 1.3, 1.2);

  b.addJerseyBarrier(-7.2, 0, -8.5, 2.8, 'z');
  b.addJerseyBarrier(7.2, 0, 8.5, 2.8, 'z');

  b.addDetailedBarrel(-13.8, 0, 6.5, MatTag.BARREL_RED);
  b.addDetailedBarrel(-14.6, 0, 7.3, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(13.8, 0, -6.5, MatTag.BARREL_BLUE);
  b.addDetailedBarrel(14.6, 0, -7.3, MatTag.BARREL_RED);
  b.addDetailedBarrel(0.6, 0, 9.2, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(-0.8, 0, -9.2, MatTag.BARREL_RED);

  b.addBox(0.28, 1.75, 11, -33.2, 0, -14.5, MatTag.WOOD);
  b.addBox(0.28, 1.75, 11, -33.2, 0, 14.5, MatTag.WOOD);
  b.addBox(0.28, 1.75, 11, 33.2, 0, -14.5, MatTag.WOOD);
  b.addBox(0.28, 1.75, 11, 33.2, 0, 14.5, MatTag.WOOD);

  return {
    mapId: MapId.NUKETOWN,
    boxes: b.boxes,
    cylinders: b.cylinders,
    colliders: b.colliders,
    blueSpawns: [new Vec3(-34, 0, -4), new Vec3(-34, 0, 4), new Vec3(-31, 0, -14), new Vec3(-31, 0, 14)],
    redSpawns: [new Vec3(34, 0, 4), new Vec3(34, 0, -4), new Vec3(31, 0, 14), new Vec3(31, 0, -14)],
    ffaSpawns: [
      new Vec3(-34, 0, -16),
      new Vec3(34, 0, 16),
      new Vec3(-34, 0, 16),
      new Vec3(34, 0, -16),
      new Vec3(0, 0, -20),
      new Vec3(0, 0, 20),
    ],
    waypoints: [
      new Vec3(0, 0, -13),
      new Vec3(0, 0, 13),
      new Vec3(-9, 0, 0),
      new Vec3(9, 0, 0),
      new Vec3(-19.5, 0, 0),
      new Vec3(-25, 0, -4),
      new Vec3(19.5, 0, 0),
      new Vec3(25, 0, 4),
      new Vec3(-23, 3.48, 10.6),
      new Vec3(-15.5, 3.48, 0),
      new Vec3(23, 3.48, -10.6),
      new Vec3(15.5, 3.48, 0),
      new Vec3(-13, 0, -15),
      new Vec3(13, 0, 15),
    ],
    coverPoints: [
      new Vec3(-11.5, 0, -6.95),
      new Vec3(11.5, 0, 6.95),
      new Vec3(-6.2, 0, 5.8),
      new Vec3(6.2, 0, -5.8),
      new Vec3(-21.6, 0, -4.5),
      new Vec3(21.6, 0, 4.5),
      new Vec3(-15.5, 3.48, 3.2),
      new Vec3(15.5, 3.48, -3.2),
    ],
    worldBounds: wb,
  };
}

function buildCargo(): MapBuildResult {
  const b = new Builder();
  const wb: WorldBounds = { minX: -40, maxX: 40, minZ: -26, maxZ: 26 };

  b.addBox(118, 0.1, 86, 0, -0.1, 0, MatTag.DOCK_CONCRETE, false);
  b.addBox(240, 0.1, 120, 0, -0.45, -88, MatTag.WATER, false);

  b.addBox(46, 5.4, 13, 0, -0.4, -36.5, MatTag.STEEL, false);
  b.addBox(47, 0.45, 13.4, 0, 4.95, -36.5, MatTag.STRIPE_GOLD, false);
  b.addBox(12, 8.2, 8, -14, 5.0, -36.5, MatTag.CONTAINER_BLUE, false);
  b.addBox(10, 4.0, 6, 12, 5.0, -36.5, MatTag.CONTAINER_RED, false);
  b.addBox(1.5, 16, 1.5, -18, 0, -28.5, MatTag.CONTAINER_YELLOW, false);
  b.addBox(1.5, 16, 1.5, 18, 0, -28.5, MatTag.CONTAINER_YELLOW, false);
  b.addBox(42, 1.8, 2.2, 0, 15.2, -28.5, MatTag.CONTAINER_YELLOW, false);
  b.addBox(4.2, 2.4, 3.4, 4, 12.8, -28.5, MatTag.GLASS_DARK, false);

  b.createPerimeterWalls(wb, 6.2, MatTag.STEEL);

  const addWalkThroughContainer = (
    cx: number,
    cy: number,
    cz: number,
    length: number,
    axis: 'x' | 'z',
    mat: MatTag,
  ) => {
    const w = 3.0;
    const h = 3.05;
    const t = 0.18;
    if (axis === 'z') {
      b.addBox(t, h, length, cx - w * 0.5, cy, cz, mat);
      b.addBox(t, h, length, cx + w * 0.5, cy, cz, mat);
      b.addBox(w + 0.15, 0.22, length, cx, cy + h - 0.22, cz, mat);
      b.addBox(w - 0.2, 0.08, length, cx, cy, cz, MatTag.TREADPLATE, false);
      b.addBox(0.24, h, 0.24, cx - w * 0.5, cy, cz - length * 0.5, MatTag.STEEL, false);
      b.addBox(0.24, h, 0.24, cx + w * 0.5, cy, cz - length * 0.5, MatTag.STEEL, false);
      b.addBox(0.24, h, 0.24, cx - w * 0.5, cy, cz + length * 0.5, MatTag.STEEL, false);
      b.addBox(0.24, h, 0.24, cx + w * 0.5, cy, cz + length * 0.5, MatTag.STEEL, false);
    } else {
      b.addBox(length, h, t, cx, cy, cz - w * 0.5, mat);
      b.addBox(length, h, t, cx, cy, cz + w * 0.5, mat);
      b.addBox(length, 0.22, w + 0.15, cx, cy + h - 0.22, cz, mat);
      b.addBox(length, 0.08, w - 0.2, cx, cy, cz, MatTag.TREADPLATE, false);
      b.addBox(0.24, h, 0.24, cx - length * 0.5, cy, cz - w * 0.5, MatTag.STEEL, false);
      b.addBox(0.24, h, 0.24, cx + length * 0.5, cy, cz - w * 0.5, MatTag.STEEL, false);
      b.addBox(0.24, h, 0.24, cx - length * 0.5, cy, cz + w * 0.5, MatTag.STEEL, false);
      b.addBox(0.24, h, 0.24, cx + length * 0.5, cy, cz + w * 0.5, MatTag.STEEL, false);
    }
  };

  addWalkThroughContainer(-14.5, 0, 4.5, 8.6, 'x', MatTag.CONTAINER_RED);
  addWalkThroughContainer(14.5, 0, -4.5, 8.6, 'x', MatTag.CONTAINER_BLUE);
  addWalkThroughContainer(0, 0, -14.5, 8.2, 'z', MatTag.CONTAINER_GREEN);
  addWalkThroughContainer(0, 0, 14.5, 8.2, 'z', MatTag.CONTAINER_YELLOW);

  b.addBox(3.1, 3.05, 8.6, -24, 0, 10, MatTag.CONTAINER_YELLOW);
  b.addBox(3.1, 3.05, 8.6, -24, 3.05, 10, MatTag.CONTAINER_GREEN);
  b.addBox(3.1, 3.05, 8.6, 24, 0, -10, MatTag.CONTAINER_RED);
  b.addBox(3.1, 3.05, 8.6, 24, 3.05, -10, MatTag.CONTAINER_YELLOW);
  b.addBox(8.6, 3.05, 3.1, -18, 0, -16, MatTag.CONTAINER_BLUE);
  b.addBox(8.6, 3.05, 3.1, 18, 0, 16, MatTag.CONTAINER_GREEN);

  b.addBox(11.0, 0.26, 8.4, 0, 2.8, 0, MatTag.TREADPLATE);
  b.addRamp(5.0, 3.06, 2.8, -8.0, 0, 0, 'x', 1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRamp(5.0, 3.06, 2.8, 8.0, 0, 0, 'x', -1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRailing('x', -4.1, -5.3, 5.3, 3.06, 0.96, MatTag.HAZARD);
  b.addRailing('x', 4.1, -5.3, 5.3, 3.06, 0.96, MatTag.HAZARD);
  b.addDetailedCrate(-1.8, 3.06, -1.6, 1.5, 1.1, 1.5);
  b.addDetailedCrate(1.8, 3.06, 1.6, 1.5, 1.1, 1.5);

  b.addBox(12.2, 0.08, 10.2, -28, 0, -9, MatTag.TILE, false);
  b.addWallWithOpenings('z', -22, -14, -4, 0, 3.3, 0.4, [{ start: -10.6, end: -7.4, bottomY: 0, topY: 2.55 }], MatTag.CONCRETE_WALL, MatTag.STEEL);
  b.addWallWithOpenings('z', -34, -14, -4, 0, 3.3, 0.4, [{ start: -10.5, end: -7.5, bottomY: 0, topY: 2.55 }], MatTag.CONCRETE_WALL, MatTag.STEEL);
  b.addWallWithOpenings('x', -4, -34, -22, 0, 3.3, 0.4, [{ start: -29.5, end: -26.5, bottomY: 0, topY: 2.55 }], MatTag.CONCRETE_WALL, MatTag.STEEL);
  b.addWallWithOpenings('x', -14, -34, -22, 0, 3.3, 0.4, [{ start: -29.5, end: -26.5, bottomY: 0.95, topY: 2.35 }], MatTag.CONCRETE_WALL, MatTag.STEEL, true);
  b.addBox(12.4, 0.24, 10.4, -28, 3.3, -9, MatTag.TREADPLATE);
  b.addAcUnit(-31, 3.54, -11);
  b.addDetailedCrate(-25.8, 0, -6.8, 1.4, 0.95, 1.1);
  b.addRamp(5.0, 3.54, 2.8, -19.5, 0, -9, 'x', -1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRailing('x', -4.0, -33.6, -22.4, 3.54, 0.92, MatTag.HAZARD);

  b.addBox(12.2, 0.08, 10.2, 28, 0, 9, MatTag.TILE, false);
  b.addWallWithOpenings('z', 22, 4, 14, 0, 3.3, 0.4, [{ start: 7.4, end: 10.6, bottomY: 0, topY: 2.55 }], MatTag.CONCRETE_WALL, MatTag.STEEL);
  b.addWallWithOpenings('z', 34, 4, 14, 0, 3.3, 0.4, [{ start: 7.4, end: 10.6, bottomY: 0, topY: 2.55 }], MatTag.CONCRETE_WALL, MatTag.STEEL);
  b.addWallWithOpenings('x', 4, 22, 34, 0, 3.3, 0.4, [{ start: 26.5, end: 29.5, bottomY: 0, topY: 2.55 }], MatTag.CONCRETE_WALL, MatTag.STEEL);
  b.addWallWithOpenings('x', 14, 22, 34, 0, 3.3, 0.4, [{ start: 26.5, end: 29.5, bottomY: 0.95, topY: 2.35 }], MatTag.CONCRETE_WALL, MatTag.STEEL, true);
  b.addBox(12.4, 0.24, 10.4, 28, 3.3, 9, MatTag.TREADPLATE);
  b.addAcUnit(31, 3.54, 11);
  b.addDetailedCrate(25.8, 0, 6.8, 1.4, 0.95, 1.1);
  b.addRamp(5.0, 3.54, 2.8, 19.5, 0, 9, 'x', 1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRailing('x', 4.0, 22.4, 33.6, 3.54, 0.92, MatTag.HAZARD);

  b.addForklift(-11.5, -6.5, 0.5);
  b.addForklift(11.5, 6.5, -2.6);
  b.addMilitaryTruck(28, -20, 1.57, MatTag.STEEL);
  b.addLightPole(-22, 20, Math.PI);
  b.addLightPole(22, -20, 0);
  b.addJerseyBarrier(-7, 0, 19, 3.2, 'x');
  b.addJerseyBarrier(7, 0, -19, 3.2, 'x');

  b.addDetailedCrate(-12, 0, 16, 1.4, 1.35, 1.4);
  b.addDetailedCrate(12, 0, -16, 1.4, 1.35, 1.4);
  b.addDetailedBarrel(-5.5, 0, -7.2, MatTag.BARREL_RED);
  b.addDetailedBarrel(-6.4, 0, -6.4, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(5.5, 0, 7.2, MatTag.BARREL_BLUE);
  b.addDetailedBarrel(6.4, 0, 6.4, MatTag.BARREL_RED);
  b.addDetailedBarrel(-17, 0, 0, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(17, 0, 0, MatTag.BARREL_BLUE);

  return {
    mapId: MapId.CARGO,
    boxes: b.boxes,
    cylinders: b.cylinders,
    colliders: b.colliders,
    blueSpawns: [new Vec3(-36, 0, 16), new Vec3(-36, 0, 0), new Vec3(-35, 0, -19), new Vec3(-30, 0, 19)],
    redSpawns: [new Vec3(36, 0, -14), new Vec3(36, 0, 0), new Vec3(35, 0, 19), new Vec3(34.5, 0, -10.5)],
    ffaSpawns: [
      new Vec3(-35, 0, -19),
      new Vec3(35, 0, 19),
      new Vec3(-35, 0, 19),
      new Vec3(35, 0, -14),
      new Vec3(0, 0, -21),
      new Vec3(0, 0, 21),
    ],
    waypoints: [
      new Vec3(0, 3.06, 0),
      new Vec3(-14.5, 0, 4.5),
      new Vec3(14.5, 0, -4.5),
      new Vec3(0, 0, -14.5),
      new Vec3(0, 0, 14.5),
      new Vec3(-28, 0, -9),
      new Vec3(-28, 3.54, -9),
      new Vec3(28, 0, 9),
      new Vec3(28, 3.54, 9),
      new Vec3(-14, 0, -10),
      new Vec3(14, 0, 10),
      new Vec3(-14, 0, 14),
      new Vec3(14, 0, -14),
    ],
    coverPoints: [
      new Vec3(-14.5, 0, 4.5),
      new Vec3(14.5, 0, -4.5),
      new Vec3(-28, 0, -9),
      new Vec3(28, 0, 9),
      new Vec3(-12, 0, 14.3),
      new Vec3(12, 0, -14.3),
      new Vec3(-1.8, 3.06, -3.0),
      new Vec3(1.8, 3.06, 3.0),
    ],
    worldBounds: wb,
  };
}

function buildKillhouse(): MapBuildResult {
  const b = new Builder();
  const wb: WorldBounds = { minX: -36, maxX: 36, minZ: -26, maxZ: 26 };

  b.addBox(110, 0.1, 84, 0, -0.1, 0, MatTag.ASPHALT, false);
  b.createPerimeterWalls(wb, 6.2, MatTag.CONCRETE_WALL);

  b.addBox(20.2, 0.08, 18.2, 0, 0, 0, MatTag.TILE, false);
  b.addWallWithOpenings('z', -10, -9, 9, 0, 3.2, 0.38, [{ start: -6.5, end: -3.5, bottomY: 0, topY: 2.5 }, { start: 3.5, end: 6.5, bottomY: 0, topY: 2.5 }], MatTag.WOOD, MatTag.STEEL);
  b.addWallWithOpenings('z', 10, -9, 9, 0, 3.2, 0.38, [{ start: -6.5, end: -3.5, bottomY: 0, topY: 2.5 }, { start: 3.5, end: 6.5, bottomY: 0, topY: 2.5 }], MatTag.WOOD, MatTag.STEEL);
  b.addWallWithOpenings('x', -9, -10, 10, 0, 3.2, 0.38, [{ start: -2.2, end: 2.2, bottomY: 0, topY: 2.5 }, { start: 4.5, end: 7.8, bottomY: 1.0, topY: 2.35 }], MatTag.CONCRETE_WALL, MatTag.HAZARD);
  b.addWallWithOpenings('x', 9, -10, 10, 0, 3.2, 0.38, [{ start: -2.2, end: 2.2, bottomY: 0, topY: 2.5 }, { start: -7.8, end: -4.5, bottomY: 1.0, topY: 2.35 }], MatTag.CONCRETE_WALL, MatTag.HAZARD);
  b.addWallWithOpenings('x', 0, -9.6, 9.6, 0, 3.2, 0.32, [{ start: -7.2, end: -4.2, bottomY: 0, topY: 2.55 }, { start: 4.2, end: 7.2, bottomY: 0, topY: 2.55 }], MatTag.WOOD, MatTag.STEEL);
  b.addWallWithOpenings('z', 0, -8.6, 8.6, 0, 3.2, 0.32, [{ start: -6.8, end: -3.8, bottomY: 0, topY: 2.55 }, { start: 3.8, end: 6.8, bottomY: 0, topY: 2.55 }], MatTag.WOOD, MatTag.STEEL);

  b.addBox(20.4, 0.24, 6.6, 0, 3.0, -5.8, MatTag.TREADPLATE);
  b.addBox(20.4, 0.24, 6.6, 0, 3.0, 5.8, MatTag.TREADPLATE);
  b.addBox(6.6, 0.24, 5.2, -6.8, 3.0, 0, MatTag.TREADPLATE);
  b.addBox(6.6, 0.24, 5.2, 6.8, 3.0, 0, MatTag.TREADPLATE);
  b.addRamp(2.8, 3.24, 5.2, 0, 0, -11.6, 'z', 1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRamp(2.8, 3.24, 5.2, 0, 0, 11.6, 'z', -1, MatTag.TREADPLATE, MatTag.HAZARD);

  b.addRailing('x', -9.0, -10.0, -1.6, 3.24, 0.96, MatTag.HAZARD);
  b.addRailing('x', -9.0, 1.6, 10.0, 3.24, 0.96, MatTag.HAZARD);
  b.addRailing('x', 9.0, -10.0, -1.6, 3.24, 0.96, MatTag.HAZARD);
  b.addRailing('x', 9.0, 1.6, 10.0, 3.24, 0.96, MatTag.HAZARD);
  b.addRailing('z', -10.0, -9.0, 9.0, 3.24, 0.96, MatTag.HAZARD);
  b.addRailing('z', 10.0, -9.0, 9.0, 3.24, 0.96, MatTag.HAZARD);

  b.addBox(6.5, 0.28, 6.5, -24, 2.82, -13, MatTag.TREADPLATE);
  b.addBox(0.4, 3.0, 0.4, -27, 0, -16, MatTag.CONCRETE_WALL);
  b.addBox(0.4, 3.0, 0.4, -21, 0, -16, MatTag.CONCRETE_WALL);
  b.addBox(0.4, 3.0, 0.4, -27, 0, -10, MatTag.CONCRETE_WALL);
  b.addBox(0.4, 3.0, 0.4, -21, 0, -10, MatTag.CONCRETE_WALL);
  b.addRamp(2.8, 3.1, 5.6, -24, 0, -7.0, 'z', -1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRailing('x', -16.1, -27.1, -20.9, 3.1, 0.95, MatTag.HAZARD);
  b.addRailing('z', -20.8, -16.1, -9.9, 3.1, 0.95, MatTag.HAZARD);

  b.addBox(6.5, 0.28, 6.5, 24, 2.82, 13, MatTag.TREADPLATE);
  b.addBox(0.4, 3.0, 0.4, 27, 0, 16, MatTag.CONCRETE_WALL);
  b.addBox(0.4, 3.0, 0.4, 21, 0, 16, MatTag.CONCRETE_WALL);
  b.addBox(0.4, 3.0, 0.4, 27, 0, 10, MatTag.CONCRETE_WALL);
  b.addBox(0.4, 3.0, 0.4, 21, 0, 10, MatTag.CONCRETE_WALL);
  b.addRamp(2.8, 3.1, 5.6, 24, 0, 7.0, 'z', 1, MatTag.TREADPLATE, MatTag.HAZARD);
  b.addRailing('x', 16.1, 20.9, 27.1, 3.1, 0.95, MatTag.HAZARD);
  b.addRailing('z', 20.8, 9.9, 16.1, 3.1, 0.95, MatTag.HAZARD);

  b.addBox(0.35, 2.5, 7.5, -18, 0, 10, MatTag.WOOD);
  b.addBox(5.5, 2.5, 0.35, -20.5, 0, 14, MatTag.WOOD);
  b.addBox(0.35, 2.5, 7.5, 18, 0, -10, MatTag.WOOD);
  b.addBox(5.5, 2.5, 0.35, 20.5, 0, -14, MatTag.WOOD);

  for (const [tx, tz] of [[-15, 13], [15, -13], [-4.5, -5.5], [4.5, 5.5]]) {
    b.addBox(0.65, 1.55, 0.08, tx, 0, tz, MatTag.TARGET_RED, false);
    b.addBox(0.85, 0.14, 0.45, tx, 0, tz, MatTag.WOOD, false);
  }

  b.addHumvee(-22, 1.5, 0.4, false);
  b.addForklift(22, -1.5, -2.7);
  b.addSandbagWall(-14, 0, -17, 2.8, 'x');
  b.addSandbagWall(14, 0, 17, 2.8, 'x');
  b.addJerseyBarrier(-12.5, 0, 0, 3.2, 'z');
  b.addJerseyBarrier(12.5, 0, 0, 3.2, 'z');
  b.addLightPole(-28, 17, -Math.PI * 0.75);
  b.addLightPole(28, -17, Math.PI * 0.25);

  b.addDetailedBarrel(-13.5, 0, -4.5, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(-14.2, 0, -3.5, MatTag.BARREL_RED);
  b.addDetailedBarrel(13.5, 0, 4.5, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(14.2, 0, 3.5, MatTag.BARREL_RED);

  return {
    mapId: MapId.KILLHOUSE,
    boxes: b.boxes,
    cylinders: b.cylinders,
    colliders: b.colliders,
    blueSpawns: [new Vec3(-32, 0, -6), new Vec3(-32, 0, 6), new Vec3(-29, 0, -19), new Vec3(-29, 0, 19)],
    redSpawns: [new Vec3(32, 0, 6), new Vec3(32, 0, -6), new Vec3(29, 0, 19), new Vec3(29, 0, -19)],
    ffaSpawns: [
      new Vec3(-32, 0, -20),
      new Vec3(32, 0, 20),
      new Vec3(-32, 0, 20),
      new Vec3(32, 0, -20),
      new Vec3(0, 0, -22),
      new Vec3(0, 0, 22),
    ],
    waypoints: [
      new Vec3(-5, 0, -4.5),
      new Vec3(5, 0, -4.5),
      new Vec3(-5, 0, 4.5),
      new Vec3(5, 0, 4.5),
      new Vec3(0, 3.24, -6),
      new Vec3(0, 3.24, 6),
      new Vec3(-24, 3.1, -13),
      new Vec3(24, 3.1, 13),
      new Vec3(-15, 0, 8),
      new Vec3(15, 0, -8),
      new Vec3(-14, 0, -14),
      new Vec3(14, 0, 14),
    ],
    coverPoints: [
      new Vec3(-4.5, 0, -5),
      new Vec3(4.5, 0, 5),
      new Vec3(-19.5, 0, 11.2),
      new Vec3(19.5, 0, -11.2),
      new Vec3(-14, 0, -18.3),
      new Vec3(14, 0, 18.3),
      new Vec3(-7, 3.24, 0),
      new Vec3(7, 3.24, 0),
    ],
    worldBounds: wb,
  };
}

function buildBazaar(): MapBuildResult {
  const b = new Builder();
  const wb: WorldBounds = { minX: -38, maxX: 38, minZ: -26, maxZ: 26 };

  b.addBox(114, 0.1, 84, 0, -0.1, 0, MatTag.STONE_PAVING, false);
  b.createPerimeterWalls(wb, 6.4, MatTag.SANDSTONE);

  b.addBox(5.2, 0.72, 5.2, 0, 0, 0, MatTag.SANDSTONE);
  b.addBox(4.4, 0.12, 4.4, 0, 0.64, 0, MatTag.WATER, false);
  b.addBox(1.8, 2.2, 1.8, 0, 0.72, 0, MatTag.TERRACOTTA);
  b.addBox(2.2, 0.24, 2.2, 0, 2.75, 0, MatTag.SANDSTONE, false);

  const addStall = (sx: number, sz: number, canopyMat: MatTag) => {
    b.addBox(3.4, 0.95, 1.4, sx, 0, sz, MatTag.WOOD);
    b.addBox(0.16, 3.1, 0.16, sx - 1.5, 0, sz - 0.6, MatTag.WOOD);
    b.addBox(0.16, 3.1, 0.16, sx + 1.5, 0, sz - 0.6, MatTag.WOOD);
    b.addBox(0.16, 3.1, 0.16, sx - 1.5, 0, sz + 0.6, MatTag.WOOD);
    b.addBox(0.16, 3.1, 0.16, sx + 1.5, 0, sz + 0.6, MatTag.WOOD);
    b.addRotatedBox(4.0, 0.14, 2.5, sx, 3.16, sz, canopyMat, sz < 0 ? 0.14 : -0.14, 0, 0);
    b.addBox(0.75, 0.35, 0.65, sx - 0.85, 0.95, sz, MatTag.WOOD_CRATE, false);
    b.addBox(0.65, 0.32, 0.65, sx + 0.85, 0.95, sz, MatTag.TERRACOTTA, false);
  };
  addStall(-6.5, -4.5, MatTag.AWNING_RED);
  addStall(6.5, 4.5, MatTag.AWNING_BLUE);
  addStall(-6.5, 4.5, MatTag.AWNING_BLUE);
  addStall(6.5, -4.5, MatTag.AWNING_RED);

  const buildKasbah = (zSide: number) => {
    const zNear = zSide * 11.5;
    const zFar = zSide * 21.5;
    const zMid = zSide * 16.5;
    b.addBox(24.2, 0.08, 10.2, 0, 0, zMid, MatTag.TILE, false);
    b.addWallWithOpenings(
      'x',
      zNear,
      -12,
      12,
      0,
      3.2,
      0.45,
      [
        { start: -8.6, end: -5.4, bottomY: 0, topY: 2.55 },
        { start: -1.6, end: 1.6, bottomY: 0, topY: 2.55 },
        { start: 5.4, end: 8.6, bottomY: 0, topY: 2.55 },
      ],
      MatTag.SANDSTONE,
      MatTag.DOOR_WOOD,
    );
    b.addWallWithOpenings(
      'x',
      zFar,
      -12,
      12,
      0,
      3.2,
      0.45,
      [
        { start: -7.5, end: -4.5, bottomY: 1.0, topY: 2.35 },
        { start: -1.6, end: 1.6, bottomY: 0, topY: 2.55 },
        { start: 4.5, end: 7.5, bottomY: 1.0, topY: 2.35 },
      ],
      MatTag.SANDSTONE,
      MatTag.DOOR_WOOD,
    );
    b.addWallWithOpenings('z', -12, Math.min(zNear, zFar), Math.max(zNear, zFar), 0, 3.2, 0.45, [{ start: zMid - 1.6, end: zMid + 1.6, bottomY: 0, topY: 2.55 }], MatTag.SANDSTONE, MatTag.DOOR_WOOD);
    b.addWallWithOpenings('z', 12, Math.min(zNear, zFar), Math.max(zNear, zFar), 0, 3.2, 0.45, [{ start: zMid - 1.6, end: zMid + 1.6, bottomY: 0, topY: 2.55 }], MatTag.SANDSTONE, MatTag.DOOR_WOOD);
    b.addWallWithOpenings('z', 0, Math.min(zNear, zFar) + 0.3, Math.max(zNear, zFar) - 0.3, 0, 3.2, 0.34, [{ start: zMid - 1.6, end: zMid + 1.6, bottomY: 0, topY: 2.55 }], MatTag.TERRACOTTA, MatTag.DOOR_WOOD);
    b.addDetailedCrate(-5.5, 0, zMid, 1.8, 1.05, 1.2);
    b.addDetailedCrate(5.5, 0, zMid, 1.8, 1.05, 1.2);

    b.addBox(24.4, 0.24, 10.4, 0, 2.96, zMid, MatTag.SANDSTONE);
    b.addRamp(5.6, 3.2, 3.2, -14.8, 0, zMid, 'x', 1, MatTag.SANDSTONE, MatTag.TERRACOTTA);
    b.addRamp(5.6, 3.2, 3.2, 14.8, 0, zMid, 'x', -1, MatTag.SANDSTONE, MatTag.TERRACOTTA);
    b.addRailing('x', zNear - zSide * 0.2, -11.6, 11.6, 3.2, 0.96, MatTag.TERRACOTTA);
    b.addRailing('x', zFar + zSide * 0.2, -11.6, 11.6, 3.2, 0.96, MatTag.TERRACOTTA);
    b.addAcUnit(0, 3.2, zMid + zSide * 2.2);
  };
  buildKasbah(-1);
  buildKasbah(1);

  const addAlleyShop = (xSign: number) => {
    const xC = xSign * 24.5;
    b.addBox(7.2, 0.08, 13.0, xC, 0, 0, MatTag.TILE, false);
    b.addWallWithOpenings('z', xC - xSign * 3.5, -6.5, 6.5, 0, 3.2, 0.4, [{ start: -1.6, end: 1.6, bottomY: 0, topY: 2.55 }], MatTag.TERRACOTTA, MatTag.DOOR_WOOD);
    b.addWallWithOpenings('z', xC + xSign * 3.5, -6.5, 6.5, 0, 3.2, 0.4, [{ start: -1.6, end: 1.6, bottomY: 0, topY: 2.55 }], MatTag.TERRACOTTA, MatTag.DOOR_WOOD);
    b.addWallWithOpenings('x', -6.5, xC - 3.3, xC + 3.3, 0, 3.2, 0.4, [{ start: xC - 1.5, end: xC + 1.5, bottomY: 0, topY: 2.55 }], MatTag.SANDSTONE, MatTag.DOOR_WOOD);
    b.addWallWithOpenings('x', 6.5, xC - 3.3, xC + 3.3, 0, 3.2, 0.4, [{ start: xC - 1.5, end: xC + 1.5, bottomY: 0, topY: 2.55 }], MatTag.SANDSTONE, MatTag.DOOR_WOOD);
    b.addBox(7.4, 0.24, 13.2, xC, 3.2, 0, MatTag.SANDSTONE);
    b.addBox(0.16, 2.2, 3.1, xC - xSign * 3.7, 0.8, 4.1, MatTag.METAL_SHUTTER, false);
    b.addDetailedCrate(xC, 0, 2.5, 1.5, 1.0, 1.5);
  };
  addAlleyShop(-1);
  addAlleyShop(1);

  b.addHumvee(-14.5, 5.2, 0.6, true);
  b.addMilitaryTruck(14.5, -5.2, -2.5, MatTag.SANDSTONE);
  b.addSandbagWall(-17.5, 0, -6.5, 2.8, 'z');
  b.addSandbagWall(17.5, 0, 6.5, 2.8, 'z');
  b.addDetailedBarrel(-11.5, 0, -2.5, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(-12.2, 0, -1.6, MatTag.BARREL_RED);
  b.addDetailedBarrel(11.5, 0, 2.5, MatTag.BARREL_HAZARD);
  b.addDetailedBarrel(12.2, 0, 1.6, MatTag.BARREL_RED);
  b.addDetailedCrate(-2.5, 0, -7.2, 1.5, 1.2, 1.5);
  b.addDetailedCrate(2.5, 0, 7.2, 1.5, 1.2, 1.5);

  return {
    mapId: MapId.BAZAAR,
    boxes: b.boxes,
    cylinders: b.cylinders,
    colliders: b.colliders,
    blueSpawns: [new Vec3(-34, 0, -8), new Vec3(-34, 0, 8), new Vec3(-32, 0, -18), new Vec3(-32, 0, 18)],
    redSpawns: [new Vec3(34, 0, 8), new Vec3(34, 0, -8), new Vec3(32, 0, 18), new Vec3(32, 0, -18)],
    ffaSpawns: [
      new Vec3(-34, 0, -19),
      new Vec3(34, 0, 19),
      new Vec3(-34, 0, 19),
      new Vec3(34, 0, -19),
      new Vec3(0, 0, -24),
      new Vec3(0, 0, 24),
    ],
    waypoints: [
      new Vec3(-3.5, 0, 0),
      new Vec3(3.5, 0, 0),
      new Vec3(0, 0, -6),
      new Vec3(0, 0, 6),
      new Vec3(0, 0, -16.5),
      new Vec3(0, 0, 16.5),
      new Vec3(0, 3.2, -16.5),
      new Vec3(0, 3.2, 16.5),
      new Vec3(-24.5, 0, 0),
      new Vec3(24.5, 0, 0),
      new Vec3(-12, 0, -8),
      new Vec3(12, 0, 8),
    ],
    coverPoints: [
      new Vec3(-6.5, 0, -6.5),
      new Vec3(6.5, 0, 6.5),
      new Vec3(-3.8, 0, 3.8),
      new Vec3(3.8, 0, -3.8),
      new Vec3(-24.5, 0, -1.2),
      new Vec3(24.5, 0, -1.2),
      new Vec3(-5, 3.2, -14),
      new Vec3(5, 3.2, 14),
    ],
    worldBounds: wb,
  };
}

export const MapBuilder = {
  buildMap(mapId: MapId): MapBuildResult {
    switch (mapId) {
      case MapId.NUKETOWN:
        return buildNuketown();
      case MapId.CARGO:
        return buildCargo();
      case MapId.KILLHOUSE:
        return buildKillhouse();
      case MapId.BAZAAR:
        return buildBazaar();
    }
  },
};
