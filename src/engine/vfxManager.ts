import { Math3D, Vec3 } from './math3d';

export enum TracerStyle {
  PLAYER = 'PLAYER',
  ENEMY = 'ENEMY',
  MYTHIC = 'MYTHIC',
}

export enum ParticleKind {
  CASING = 'CASING',
  SPARK = 'SPARK',
  BLOOD = 'BLOOD',
  SMOKE = 'SMOKE',
}

export interface TracerItem {
  active: boolean;
  age: number;
  maxAge: number;
  start: Vec3;
  end: Vec3;
  style: TracerStyle;
}

export interface ParticleItem {
  active: boolean;
  age: number;
  maxAge: number;
  gravity: number;
  kind: ParticleKind;
  isMythic: boolean;
  pos: Vec3;
  vel: Vec3;
  rot: Vec3;
  rotVel: Vec3;
  startScale: number;
  endScale: number;
  currentScale: number;
  alpha: number;
  hasBounced: boolean;
}

export interface MuzzleBlastItem {
  active: boolean;
  age: number;
  maxAge: number;
  isMythic: boolean;
  pos: Vec3;
  rot: Vec3;
  baseScale: number;
  currentScale: number;
  ringScale: number;
  alpha: number;
}

export interface DiamondShardItem {
  active: boolean;
  age: number;
  maxAge: number;
  baseScale: number;
  currentScale: number;
  colorVariant: number;
  isSpike: boolean;
  alpha: number;
  emissivePulse: number;
  pos: Vec3;
  vel: Vec3;
  rot: Vec3;
  rotVel: Vec3;
}

export class VFXManager {
  readonly tracers: TracerItem[] = Array.from({ length: 36 }, () => ({
    active: false,
    age: 0,
    maxAge: 0.08,
    start: new Vec3(),
    end: new Vec3(),
    style: TracerStyle.PLAYER,
  }));

  readonly particles: ParticleItem[] = Array.from({ length: 140 }, (_, idx) => ({
    active: false,
    age: 0,
    maxAge: 0.6,
    gravity: 9.8,
    kind:
      idx < 24
        ? ParticleKind.CASING
        : idx >= 104
          ? ParticleKind.SMOKE
          : ParticleKind.SPARK,
    isMythic: false,
    pos: new Vec3(),
    vel: new Vec3(),
    rot: new Vec3(),
    rotVel: new Vec3(),
    startScale: 1,
    endScale: 1,
    currentScale: 1,
    alpha: 1,
    hasBounced: false,
  }));

  readonly blasts: MuzzleBlastItem[] = Array.from({ length: 8 }, () => ({
    active: false,
    age: 0,
    maxAge: 0.085,
    isMythic: false,
    pos: new Vec3(),
    rot: new Vec3(),
    baseScale: 1,
    currentScale: 1,
    ringScale: 0.6,
    alpha: 1,
  }));

  readonly diamondShards: DiamondShardItem[] = Array.from({ length: 84 }, (_, idx) => ({
    active: false,
    age: 0,
    maxAge: 1.35,
    baseScale: 1,
    currentScale: 1,
    colorVariant: idx % 3,
    isSpike: idx % 2 !== 0,
    alpha: 0.96,
    emissivePulse: 1,
    pos: new Vec3(),
    vel: new Vec3(),
    rot: new Vec3(),
    rotVel: new Vec3(),
  }));

  private readonly tmpMid = new Vec3();
  private readonly tmpFwd = new Vec3();
  private readonly tmpUp = new Vec3(0, 1, 0);

  spawnMuzzleFlash(worldPos: Vec3, dir: Vec3 | null, mythic = false): void {
    const slot = this.blasts.find((b) => !b.active) ?? this.blasts[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = mythic ? 0.11 : 0.085;
    slot.isMythic = mythic;
    slot.pos.copyFrom(worldPos);
    slot.rot.set(
      Math.random() * Math.PI,
      Math.random() * Math.PI,
      Math.random() * Math.PI,
    );
    slot.baseScale = (mythic ? 1.08 : 0.85) + Math.random() * 0.35;
    slot.currentScale = slot.baseScale;
    slot.ringScale = 0.6;
    slot.alpha = 1;

    if (dir) {
      this.tmpFwd.copyFrom(dir).normalize();
    } else {
      this.tmpFwd.set(0, 0, -1);
    }

    this.spawnBurstSparks(
      worldPos,
      this.tmpFwd,
      mythic ? 12 : 10,
      mythic ? 7.2 : 6.5,
      0.14,
      mythic,
    );
    this.spawnSmokePuff(worldPos, this.tmpFwd, 3, 0.35, 0.55);
  }

  private spawnBurstSparks(
    pos: Vec3,
    normal: Vec3,
    count: number,
    speed: number,
    life: number,
    mythic: boolean,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.kind !== ParticleKind.SPARK && p.kind !== ParticleKind.BLOOD) continue;
      if (p.active) continue;
      p.kind = ParticleKind.SPARK;
      p.isMythic = mythic;
      p.active = true;
      p.age = 0;
      p.maxAge = life * (0.75 + Math.random() * 0.5);
      p.gravity = 9.0;
      p.startScale = 0.85;
      p.endScale = 0.15;
      p.currentScale = 0.9;
      p.alpha = 0.96;
      p.pos.copyFrom(pos);
      p.vel.set(
        normal.x * speed + (Math.random() - 0.5) * speed * 0.85,
        normal.y * speed + (Math.random() - 0.3) * speed * 0.85,
        normal.z * speed + (Math.random() - 0.5) * speed * 0.85,
      );
      p.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      p.rotVel.set(0, 0, 0);
      spawned++;
    }
  }

  private spawnSmokePuff(
    pos: Vec3,
    normal: Vec3,
    count: number,
    startScale: number,
    endScale: number,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (p.kind !== ParticleKind.SMOKE || p.active) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.38 + Math.random() * 0.24;
      p.gravity = -1.2;
      p.startScale = startScale;
      p.endScale = endScale + Math.random() * 0.35;
      p.currentScale = startScale;
      p.alpha = 0.42;
      const push = 0.08 + Math.random() * 0.14;
      p.pos.set(pos.x + normal.x * push, pos.y + normal.y * push, pos.z + normal.z * push);
      p.rot.set(0, 0, Math.random() * Math.PI * 2);
      p.vel.set(
        normal.x * 1.1 + (Math.random() - 0.5) * 0.7,
        0.45 + Math.random() * 0.6,
        normal.z * 1.1 + (Math.random() - 0.5) * 0.7,
      );
      p.rotVel.set(0, 0, (Math.random() - 0.5) * 3.0);
      spawned++;
    }
  }

  spawnTracer(start: Vec3, end: Vec3, style: TracerStyle): void {
    const len = start.distanceTo(end);
    if (len < 0.1) return;
    const slot = this.tracers.find((t) => !t.active) ?? this.tracers[0];
    slot.active = true;
    slot.age = 0;
    slot.maxAge = style === TracerStyle.MYTHIC ? 0.11 : 0.075;
    slot.start.copyFrom(start);
    slot.end.copyFrom(end);
    slot.style = style;
  }

  spawnShellCasing(worldPos: Vec3, rightDir: Vec3, upDir: Vec3): void {
    const slot = this.particles.find(
      (p) => p.kind === ParticleKind.CASING && !p.active,
    );
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.maxAge = 1.1;
    slot.gravity = 12.5;
    slot.startScale = 1;
    slot.endScale = 1;
    slot.currentScale = 1;
    slot.alpha = 1;
    slot.hasBounced = false;
    slot.pos.copyFrom(worldPos);
    slot.rot.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const rSpeed = 1.8 + Math.random() * 0.9;
    const uSpeed = 1.4 + Math.random() * 0.6;
    slot.vel.set(
      rightDir.x * rSpeed + upDir.x * uSpeed,
      rightDir.y * rSpeed + upDir.y * uSpeed,
      rightDir.z * rSpeed + upDir.z * uSpeed,
    );
    slot.rotVel.set(18 + Math.random() * 14, 14 + Math.random() * 12, 20);
  }

  spawnImpact(point: Vec3, normal: Vec3, isBodyHit: boolean, mythic = false): void {
    if (isBodyHit) {
      let spawned = 0;
      for (let i = 0; i < this.particles.length && spawned < 8; i++) {
        const p = this.particles[i];
        if ((p.kind !== ParticleKind.SPARK && p.kind !== ParticleKind.BLOOD) || p.active)
          continue;
        p.kind = mythic ? ParticleKind.SPARK : ParticleKind.BLOOD;
        p.isMythic = mythic;
        p.active = true;
        p.age = 0;
        p.maxAge = 0.28;
        p.gravity = 10;
        p.startScale = 1.25;
        p.endScale = 0.4;
        p.currentScale = 1.2;
        p.alpha = 0.92;
        p.pos.copyFrom(point);
        p.vel.set(
          normal.x * 2.5 + (Math.random() - 0.5) * 4.0,
          normal.y * 2.5 + Math.random() * 3.0,
          normal.z * 2.5 + (Math.random() - 0.5) * 4.0,
        );
        p.rotVel.set(8, 8, 8);
        spawned++;
      }
      return;
    }

    this.spawnBurstSparks(point, normal, mythic ? 11 : 8, 4.4, 0.24, mythic);
    this.spawnSmokePuff(point, normal, 2, 0.55, 1.35);
  }

  spawnCrystalFreezeBurst(worldPos: Vec3): void {
    this.tmpMid.set(worldPos.x, worldPos.y + 1.05, worldPos.z);
    this.spawnBurstSparks(this.tmpMid, this.tmpUp, 12, 3.8, 0.34, true);
  }

  spawnCrystalCrackSparks(
    worldPos: Vec3,
    crouchAmount = 0,
    isSliding = false,
  ): void {
    const coreY = isSliding
      ? worldPos.y + 0.68
      : crouchAmount > 0.1
        ? worldPos.y + (1.05 - crouchAmount * 0.22)
        : worldPos.y + 1.05;
    this.tmpMid.set(worldPos.x, coreY, worldPos.z);
    this.spawnMuzzleFlash(this.tmpMid, this.tmpUp, true);
    this.spawnBurstSparks(this.tmpMid, this.tmpUp, 16, 5.2, 0.38, true);

    let splinters = 0;
    for (let i = 0; i < this.diamondShards.length && splinters < 7; i++) {
      const shard = this.diamondShards[i];
      if (shard.active) continue;
      shard.active = true;
      shard.age = 0;
      shard.maxAge = 0.68 + Math.random() * 0.25;
      shard.baseScale = 0.42 + Math.random() * 0.34;
      shard.currentScale = shard.baseScale;
      shard.alpha = 0.96;
      shard.emissivePulse = 2.2;

      const ang = Math.random() * Math.PI * 2;
      const rOff = 0.18 + Math.random() * 0.16;
      shard.pos.set(
        worldPos.x + Math.cos(ang) * rOff,
        coreY + (Math.random() - 0.35) * 0.55,
        worldPos.z + Math.sin(ang) * rOff,
      );
      shard.rot.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
      );
      const spd = 3.2 + Math.random() * 2.8;
      shard.vel.set(Math.cos(ang) * spd, 1.2 + Math.random() * 2.2, Math.sin(ang) * spd);
      shard.rotVel.set(
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
        (Math.random() - 0.5) * 20,
      );
      splinters++;
    }
  }

  spawnDiamondShatter(
    worldPos: Vec3,
    crouchAmount = 0,
    isSliding = false,
  ): void {
    const maxBodyH = isSliding
      ? 0.98
      : crouchAmount > 0.1
        ? 1.62 - crouchAmount * 0.28
        : 1.62;
    const coreY = worldPos.y + maxBodyH * 0.58;
    this.tmpMid.set(worldPos.x, coreY, worldPos.z);
    this.spawnMuzzleFlash(this.tmpMid, this.tmpUp, true);
    this.spawnBurstSparks(this.tmpMid, this.tmpUp, 20, 6.4, 0.42, true);

    let spawned = 0;
    for (let i = 0; i < this.diamondShards.length && spawned < 44; i++) {
      const shard = this.diamondShards[i];
      if (shard.active) continue;
      shard.active = true;
      shard.age = 0;
      shard.maxAge = 1.25 + Math.random() * 0.55;
      shard.baseScale = 0.65 + Math.random() * 0.92;
      shard.currentScale = shard.baseScale;
      shard.alpha = 0.98;
      shard.emissivePulse = 2.15;

      const heightFrac = Math.random();
      const bodyY = worldPos.y + 0.14 + heightFrac * maxBodyH;
      const spreadR = heightFrac > 0.78 ? 0.18 : 0.34;
      const angle = Math.random() * Math.PI * 2;
      shard.pos.set(
        worldPos.x + Math.cos(angle) * Math.random() * spreadR,
        bodyY,
        worldPos.z + Math.sin(angle) * Math.random() * spreadR,
      );
      shard.rot.set(
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
        Math.random() * Math.PI * 2,
      );
      const horizSpeed = 1.4 + Math.random() * 3.8;
      const upBurst = 0.8 + heightFrac * 2.4 + Math.random() * 2.6;
      shard.vel.set(Math.cos(angle) * horizSpeed, upBurst, Math.sin(angle) * horizSpeed);
      shard.rotVel.set(
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 18,
      );
      spawned++;
    }
  }

  update(dt: number, onCasingBounce?: () => void): void {
    for (let i = 0; i < this.blasts.length; i++) {
      const b = this.blasts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        continue;
      }
      const t = b.age / b.maxAge;
      const fade = 1 - t;
      b.currentScale = b.baseScale * (1 + t * 0.45);
      b.ringScale = 0.6 + t * 2.8;
      b.alpha = fade;
    }

    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.age += dt;
      if (t.age >= t.maxAge) {
        t.active = false;
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      const t = p.age / p.maxAge;
      p.vel.y -= p.gravity * dt;
      p.pos.addScaled(p.vel, dt);

      if (p.kind === ParticleKind.SMOKE) {
        p.rot.z += p.rotVel.z * dt;
        p.currentScale = Math3D.lerp(p.startScale, p.endScale, t);
        p.alpha = (1 - t) * 0.42;
      } else if (p.kind === ParticleKind.SPARK || p.kind === ParticleKind.BLOOD) {
        p.rot.x += p.rotVel.x * dt;
        p.rot.y += p.rotVel.y * dt;
        p.currentScale = Math3D.lerp(p.startScale, p.endScale, t);
        p.alpha = 1 - t * 0.5;
      } else {
        p.rot.x += p.rotVel.x * dt;
        p.rot.y += p.rotVel.y * dt;
        p.rot.z += p.rotVel.z * dt;
        if (p.pos.y < 0.03) {
          p.pos.y = 0.03;
          if (!p.hasBounced) {
            p.hasBounced = true;
            onCasingBounce?.();
          }
          p.vel.y = Math.abs(p.vel.y) * 0.35;
          p.vel.x *= 0.6;
          p.vel.z *= 0.6;
        }
      }
    }

    for (let i = 0; i < this.diamondShards.length; i++) {
      const s = this.diamondShards[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        continue;
      }
      const t = s.age / s.maxAge;
      s.vel.y -= 18.5 * dt;
      s.pos.addScaled(s.vel, dt);
      s.rot.x += s.rotVel.x * dt;
      s.rot.y += s.rotVel.y * dt;
      s.rot.z += s.rotVel.z * dt;
      if (s.pos.y < 0.06) {
        s.pos.y = 0.06;
        s.vel.y = Math.abs(s.vel.y) * 0.42;
        s.vel.x *= 0.72;
        s.vel.z *= 0.72;
        s.rotVel.set(s.rotVel.x * 0.75, s.rotVel.y * 0.75, s.rotVel.z * 0.75);
      }
      const fadeOut = t > 0.65 ? Math.max(0, 1 - (t - 0.65) / 0.35) : 1;
      s.alpha = 0.96 * fadeOut;
      s.emissivePulse = (1.65 + Math.sin(s.age * 16 + i) * 0.45) * fadeOut;
      s.currentScale = s.baseScale * (0.25 + 0.75 * fadeOut);
    }
  }

  clear(): void {
    for (const b of this.blasts) b.active = false;
    for (const t of this.tracers) t.active = false;
    for (const p of this.particles) p.active = false;
    for (const s of this.diamondShards) s.active = false;
  }
}
