import type { ColliderBox, WorldBounds } from '../model/gameModels';

export class Vec3 {
  x: number;
  y: number;
  z: number;

  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  set(nx: number, ny: number, nz: number): Vec3 {
    this.x = nx;
    this.y = ny;
    this.z = nz;
    return this;
  }

  copyFrom(o: Vec3): Vec3 {
    this.x = o.x;
    this.y = o.y;
    this.z = o.z;
    return this;
  }

  clone(): Vec3 {
    return new Vec3(this.x, this.y, this.z);
  }

  addScaled(dir: Vec3, scale: number): Vec3 {
    this.x += dir.x * scale;
    this.y += dir.y * scale;
    this.z += dir.z * scale;
    return this;
  }

  length(): number {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }

  lengthSq(): number {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }

  normalize(): Vec3 {
    const l = this.length();
    if (l > 1e-6) {
      this.x /= l;
      this.y /= l;
      this.z /= l;
    }
    return this;
  }

  distanceTo(o: Vec3): number {
    const dx = this.x - o.x;
    const dy = this.y - o.y;
    const dz = this.z - o.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  distanceToSquared(o: Vec3): number {
    const dx = this.x - o.x;
    const dy = this.y - o.y;
    const dz = this.z - o.z;
    return dx * dx + dy * dy + dz * dz;
  }
}

function isPointInsideColliderXZ(x: number, z: number, c: ColliderBox, pad = 0): boolean {
  if (x < c.minX - pad || x > c.maxX + pad || z < c.minZ - pad || z > c.maxZ + pad) return false;
  if (c.isCylinder) {
    const dx = x - c.cx;
    const dz = z - c.cz;
    const r = c.radius + pad;
    return dx * dx + dz * dz <= r * r;
  }
  if (c.rotY !== 0) {
    const dx = x - c.cx;
    const dz = z - c.cz;
    const lx = dx * c.cosY - dz * c.sinY;
    const lz = dx * c.sinY + dz * c.cosY;
    return Math.abs(lx) <= c.halfW + pad && Math.abs(lz) <= c.halfD + pad;
  }
  return true;
}

function pushOutHorizontal(pos: Vec3, radius: number, c: ColliderBox): void {
  if (c.isCylinder) {
    const dx = pos.x - c.cx;
    const dz = pos.z - c.cz;
    const minDist = radius + c.radius;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const scale = minDist / dist;
        pos.x = c.cx + dx * scale;
        pos.z = c.cz + dz * scale;
      } else {
        pos.x = c.cx + minDist;
      }
    }
    return;
  }

  if (c.rotY !== 0) {
    const relX = pos.x - c.cx;
    const relZ = pos.z - c.cz;
    let lx = relX * c.cosY - relZ * c.sinY;
    let lz = relX * c.sinY + relZ * c.cosY;

    const closestX = Math3D.clamp(lx, -c.halfW, c.halfW);
    const closestZ = Math3D.clamp(lz, -c.halfD, c.halfD);
    const dlx = lx - closestX;
    const dlz = lz - closestZ;
    const distSq = dlx * dlx + dlz * dlz;

    if (distSq < radius * radius) {
      if (distSq > 1e-5) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        lx += (dlx / dist) * push;
        lz += (dlz / dist) * push;
      } else {
        const penLeft = Math.abs(lx + c.halfW);
        const penRight = Math.abs(c.halfW - lx);
        const penFront = Math.abs(lz + c.halfD);
        const penBack = Math.abs(c.halfD - lz);
        const minPen = Math.min(Math.min(penLeft, penRight), Math.min(penFront, penBack));
        if (minPen === penLeft) lx = -c.halfW - radius;
        else if (minPen === penRight) lx = c.halfW + radius;
        else if (minPen === penFront) lz = -c.halfD - radius;
        else lz = c.halfD + radius;
      }
      pos.x = c.cx + lx * c.cosY + lz * c.sinY;
      pos.z = c.cz - lx * c.sinY + lz * c.cosY;
    }
    return;
  }

  const closestX = Math3D.clamp(pos.x, c.minX, c.maxX);
  const closestZ = Math3D.clamp(pos.z, c.minZ, c.maxZ);
  const dx = pos.x - closestX;
  const dz = pos.z - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq < radius * radius) {
    if (distSq > 1e-5) {
      const dist = Math.sqrt(distSq);
      const push = radius - dist;
      pos.x += (dx / dist) * push;
      pos.z += (dz / dist) * push;
    } else {
      const penLeft = Math.abs(pos.x - c.minX);
      const penRight = Math.abs(c.maxX - pos.x);
      const penFront = Math.abs(pos.z - c.minZ);
      const penBack = Math.abs(c.maxZ - pos.z);
      const minPen = Math.min(Math.min(penLeft, penRight), Math.min(penFront, penBack));
      if (minPen === penLeft) pos.x = c.minX - radius;
      else if (minPen === penRight) pos.x = c.maxX + radius;
      else if (minPen === penFront) pos.z = c.minZ - radius;
      else pos.z = c.maxZ + radius;
    }
  }
}

function raycastRampWedge(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minDist: number,
  maxDist: number,
  c: ColliderBox,
  outNormal?: Vec3 | null,
): number {
  let tmin = minDist;
  let tmax = maxDist;
  let nx = 0;
  let ny = 1;
  let nz = 0;

  if (Math.abs(dx) < 1e-6) {
    if (ox < c.minX || ox > c.maxX) return -1;
  } else {
    const inv = 1 / dx;
    let t1 = (c.minX - ox) * inv;
    let t2 = (c.maxX - ox) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = s;
      ny = 0;
      nz = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dy) < 1e-6) {
    if (oy < c.minY || oy > c.maxY) return -1;
  } else {
    const inv = 1 / dy;
    let t1 = (c.minY - oy) * inv;
    let t2 = (c.maxY - oy) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = s;
      nz = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  if (Math.abs(dz) < 1e-6) {
    if (oz < c.minZ || oz > c.maxZ) return -1;
  } else {
    const inv = 1 / dz;
    let t1 = (c.minZ - oz) * inv;
    let t2 = (c.maxZ - oz) * inv;
    let s = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      s = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = 0;
      nz = s;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }

  let k: number;
  let f0: number;
  let df: number;
  let snx: number;
  let snz: number;
  if (c.rampAxis === 'x') {
    const span = Math.max(1e-4, c.maxX - c.minX);
    k = ((c.maxY - c.minY) / span) * c.rampSlope;
    const base = c.rampSlope === 1 ? c.minX : c.maxX;
    f0 = oy - c.minY - k * (ox - base);
    df = dy - k * dx;
    snx = -k;
    snz = 0;
  } else {
    const span = Math.max(1e-4, c.maxZ - c.minZ);
    k = ((c.maxY - c.minY) / span) * c.rampSlope;
    const base = c.rampSlope === 1 ? c.minZ : c.maxZ;
    f0 = oy - c.minY - k * (oz - base);
    df = dy - k * dz;
    snx = 0;
    snz = -k;
  }

  if (Math.abs(df) < 1e-6) {
    if (f0 > 0) return -1;
  } else {
    const tSlope = -f0 / df;
    if (df < 0) {
      if (tSlope > tmin) {
        tmin = tSlope;
        const nLen = Math.sqrt(snx * snx + 1 + snz * snz);
        nx = snx / nLen;
        ny = 1 / nLen;
        nz = snz / nLen;
      }
    } else {
      tmax = Math.min(tmax, tSlope);
    }
    if (tmin > tmax) return -1;
  }

  if (tmin < minDist || tmin > maxDist) return -1;
  outNormal?.set(nx, ny, nz);
  return tmin;
}

export const Math3D = {
  clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
  },

  lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  },

  damp(a: number, b: number, lambda: number, dt: number): number {
    return Math3D.lerp(a, b, 1 - Math.exp(-lambda * dt));
  },

  lerpAngle(a: number, b: number, t: number): number {
    let diff = ((b - a + Math.PI) % (2 * Math.PI)) - Math.PI;
    if (diff < -Math.PI) diff += 2 * Math.PI;
    return a + diff * t;
  },

  rotateYXZ(
    vx: number,
    vy: number,
    vz: number,
    pitch: number,
    yaw: number,
    roll: number,
    out: Vec3,
  ): void {
    const cz = Math.cos(roll);
    const sz = Math.sin(roll);
    const x1 = vx * cz - vy * sz;
    const y1 = vx * sz + vy * cz;
    const z1 = vz;

    const cx = Math.cos(pitch);
    const sx = Math.sin(pitch);
    const x2 = x1;
    const y2 = y1 * cx - z1 * sx;
    const z2 = y1 * sx + z1 * cx;

    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    out.x = x2 * cy + z2 * sy;
    out.y = y2;
    out.z = -x2 * sy + z2 * cy;
  },

  resolveCircleMovement(
    pos: Vec3,
    radius: number,
    bodyHeight: number,
    colliders: ColliderBox[],
    bounds: WorldBounds,
  ): number {
    let groundY = 0;
    pos.x = Math3D.clamp(pos.x, bounds.minX + radius, bounds.maxX - radius);
    pos.z = Math3D.clamp(pos.z, bounds.minZ + radius, bounds.maxZ - radius);
    const stepTolerance = 0.56;

    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.blocksMovement) continue;
        if (pos.x + radius <= c.minX || pos.x - radius >= c.maxX) continue;
        if (pos.z + radius <= c.minZ || pos.z - radius >= c.maxZ) continue;

        if (c.isRamp) {
          let t =
            c.rampAxis === 'z'
              ? (pos.z - c.minZ) / Math.max(0.001, c.maxZ - c.minZ)
              : (pos.x - c.minX) / Math.max(0.001, c.maxX - c.minX);
          t = Math3D.clamp(c.rampSlope === 1 ? t : 1 - t, 0, 1);
          const rampY = c.minY + t * (c.maxY - c.minY);
          if (pos.y >= rampY - 0.72 && pos.y <= c.maxY + 0.35) {
            if (rampY > groundY) groundY = rampY;
            continue;
          }
          if (!c.hollowUnder && pos.y + bodyHeight > c.minY && pos.y < rampY - 0.72) {
            pushOutHorizontal(pos, radius, c);
          }
          continue;
        }

        if (pos.y >= c.maxY - stepTolerance && pos.y <= c.maxY + 0.35) {
          if (isPointInsideColliderXZ(pos.x, pos.z, c, radius * 0.45)) {
            if (c.maxY > groundY) groundY = c.maxY;
            continue;
          }
        }

        if (pos.y >= c.maxY || pos.y + bodyHeight <= c.minY) continue;
        pushOutHorizontal(pos, radius, c);
      }
    }
    return groundY;
  },

  hasLineOfSight(from: Vec3, to: Vec3, colliders: ColliderBox[]): boolean {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1e-4) return true;
    const inv = 1 / dist;
    const hitDist = Math3D.raycastWorld(
      from.x,
      from.y,
      from.z,
      dx * inv,
      dy * inv,
      dz * inv,
      0.02,
      dist - 0.02,
      colliders,
      null,
    );
    return hitDist < 0;
  },

  raycastWorld(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
    colliders: ColliderBox[],
    outNormal?: Vec3 | null,
  ): number {
    let bestDist = maxDist;
    let hitAny = false;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.blocksBullets) continue;

      const broad = Math3D.raycastAABB(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        minDist,
        bestDist,
        c.minX,
        c.maxX,
        c.minY,
        c.maxY,
        c.minZ,
        c.maxZ,
        outNormal,
      );
      if (broad < minDist || broad > bestDist) continue;

      if (!c.isCylinder && !c.isRamp && c.rotY === 0) {
        bestDist = broad;
        hitAny = true;
        if (outNormal) {
          bestNx = outNormal.x;
          bestNy = outNormal.y;
          bestNz = outNormal.z;
        }
        continue;
      }

      if (c.isCylinder) {
        const d = Math3D.raycastCylinder(
          ox,
          oy,
          oz,
          dx,
          dy,
          dz,
          minDist,
          bestDist,
          c.cx,
          c.cz,
          c.radius,
          c.minY,
          c.maxY,
          outNormal,
        );
        if (d >= minDist && d <= bestDist) {
          bestDist = d;
          hitAny = true;
          if (outNormal) {
            bestNx = outNormal.x;
            bestNy = outNormal.y;
            bestNz = outNormal.z;
          }
        }
        continue;
      }

      if (c.rotY !== 0) {
        const relOx = ox - c.cx;
        const relOz = oz - c.cz;
        const lox = relOx * c.cosY - relOz * c.sinY;
        const loz = relOx * c.sinY + relOz * c.cosY;
        const ldx = dx * c.cosY - dz * c.sinY;
        const ldz = dx * c.sinY + dz * c.cosY;

        const d = Math3D.raycastAABB(
          lox,
          oy,
          loz,
          ldx,
          dy,
          ldz,
          minDist,
          bestDist,
          -c.halfW,
          c.halfW,
          c.minY,
          c.maxY,
          -c.halfD,
          c.halfD,
          outNormal,
        );
        if (d >= minDist && d <= bestDist) {
          bestDist = d;
          hitAny = true;
          if (outNormal) {
            const lnx = outNormal.x;
            const lny = outNormal.y;
            const lnz = outNormal.z;
            bestNx = lnx * c.cosY + lnz * c.sinY;
            bestNy = lny;
            bestNz = -lnx * c.sinY + lnz * c.cosY;
          }
        }
        continue;
      }

      if (c.isRamp) {
        const d = raycastRampWedge(ox, oy, oz, dx, dy, dz, minDist, bestDist, c, outNormal);
        if (d >= minDist && d <= bestDist) {
          bestDist = d;
          hitAny = true;
          if (outNormal) {
            bestNx = outNormal.x;
            bestNy = outNormal.y;
            bestNz = outNormal.z;
          }
        }
      }
    }

    if (!hitAny) return -1;
    outNormal?.set(bestNx, bestNy, bestNz);
    return bestDist;
  },

  raycastCylinder(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
    cx: number,
    cz: number,
    radius: number,
    minY: number,
    maxY: number,
    outNormal?: Vec3 | null,
  ): number {
    let bestT = maxDist;
    let hit = false;
    let nx = 0;
    let ny = 1;
    let nz = 0;

    const rx = ox - cx;
    const rz = oz - cz;
    const a = dx * dx + dz * dz;
    const b = rx * dx + rz * dz;
    const cc = rx * rx + rz * rz - radius * radius;

    if (a > 1e-8) {
      const disc = b * b - a * cc;
      if (disc >= 0) {
        const sqrtD = Math.sqrt(disc);
        const t0 = (-b - sqrtD) / a;
        if (t0 >= minDist && t0 <= bestT) {
          const hy = oy + t0 * dy;
          if (hy >= minY && hy <= maxY) {
            bestT = t0;
            hit = true;
            const invR = radius > 1e-5 ? 1 / radius : 1;
            nx = (rx + t0 * dx) * invR;
            ny = 0;
            nz = (rz + t0 * dz) * invR;
          }
        }
      }
    }

    if (Math.abs(dy) > 1e-6) {
      const tTop = (maxY - oy) / dy;
      if (tTop >= minDist && tTop <= bestT) {
        const hx = rx + tTop * dx;
        const hz = rz + tTop * dz;
        if (hx * hx + hz * hz <= radius * radius) {
          bestT = tTop;
          hit = true;
          nx = 0;
          ny = 1;
          nz = 0;
        }
      }
      const tBot = (minY - oy) / dy;
      if (tBot >= minDist && tBot <= bestT) {
        const hx = rx + tBot * dx;
        const hz = rz + tBot * dz;
        if (hx * hx + hz * hz <= radius * radius) {
          bestT = tBot;
          hit = true;
          nx = 0;
          ny = -1;
          nz = 0;
        }
      }
    }

    if (!hit) return -1;
    outNormal?.set(nx, ny, nz);
    return bestT;
  },

  raycastEllipsoid(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    outNormal?: Vec3 | null,
  ): number {
    const px = (ox - cx) / rx;
    const py = (oy - cy) / ry;
    const pz = (oz - cz) / rz;
    const vx = dx / rx;
    const vy = dy / ry;
    const vz = dz / rz;

    const a = vx * vx + vy * vy + vz * vz;
    if (a < 1e-8) return -1;
    const b = px * vx + py * vy + pz * vz;
    const c = px * px + py * py + pz * pz - 1;
    const disc = b * b - a * c;
    if (disc < 0) return -1;

    const sqrtD = Math.sqrt(disc);
    let t = (-b - sqrtD) / a;
    if (t < minDist) {
      t = (-b + sqrtD) / a;
    }
    if (t < minDist || t > maxDist) return -1;

    if (outNormal) {
      const hx = (ox + dx * t - cx) / (rx * rx);
      const hy = (oy + dy * t - cy) / (ry * ry);
      const hz = (oz + dz * t - cz) / (rz * rz);
      outNormal.set(hx, hy, hz).normalize();
    }
    return t;
  },

  raycastAABB(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    minZ: number,
    maxZ: number,
    outNormal?: Vec3 | null,
  ): number {
    let tmin = minDist;
    let tmax = maxDist;
    let hitAxis = 0;
    let hitSign = 1;

    if (Math.abs(dx) < 1e-6) {
      if (ox < minX || ox > maxX) return -1;
    } else {
      const inv = 1 / dx;
      let t1 = (minX - ox) * inv;
      let t2 = (maxX - ox) * inv;
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitAxis = 0;
        hitSign = s;
      }
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < minY || oy > maxY) return -1;
    } else {
      const inv = 1 / dy;
      let t1 = (minY - oy) * inv;
      let t2 = (maxY - oy) * inv;
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitAxis = 1;
        hitSign = s;
      }
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }

    if (Math.abs(dz) < 1e-6) {
      if (oz < minZ || oz > maxZ) return -1;
    } else {
      const inv = 1 / dz;
      let t1 = (minZ - oz) * inv;
      let t2 = (maxZ - oz) * inv;
      let s = -1;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
        s = 1;
      }
      if (t1 > tmin) {
        tmin = t1;
        hitAxis = 2;
        hitSign = s;
      }
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return -1;
    }

    if (tmin < minDist || tmin > maxDist) return -1;
    if (outNormal) {
      outNormal.set(
        hitAxis === 0 ? hitSign : 0,
        hitAxis === 1 ? hitSign : 0,
        hitAxis === 2 ? hitSign : 0,
      );
    }
    return tmin;
  },

  sampleSurfaceHeight(
    x: number,
    z: number,
    colliders: ColliderBox[],
    maxCeilingY = 8,
  ): number {
    let y = 0;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.blocksMovement) continue;
      if (!isPointInsideColliderXZ(x, z, c)) continue;
      if (c.isRamp) {
        let t =
          c.rampAxis === 'z'
            ? (z - c.minZ) / Math.max(0.001, c.maxZ - c.minZ)
            : (x - c.minX) / Math.max(0.001, c.maxX - c.minX);
        t = Math3D.clamp(c.rampSlope === 1 ? t : 1 - t, 0, 1);
        const ry = c.minY + t * (c.maxY - c.minY);
        if (ry <= maxCeilingY && ry > y) y = ry;
        continue;
      }
      if (c.maxY <= maxCeilingY && c.maxY > y) {
        y = c.maxY;
      }
    }
    return y;
  },

  hasOverheadCoverOrObstacle(
    x: number,
    z: number,
    colliders: ColliderBox[],
    radius = 1.15,
  ): boolean {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.blocksMovement) continue;
      if (!isPointInsideColliderXZ(x, z, c, radius)) continue;
      if (c.maxY > 0.65) return true;
    }
    return false;
  },
};
