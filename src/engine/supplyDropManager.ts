import { GameConstants } from '../model/gameConstants';
import {
  GameMode,
  LootKind,
  type SupplyDropRadarMarker,
  SupplyDropState,
  WeaponId,
} from '../model/gameModels';
import type { SoundEngine } from '../audio/soundEngine';
import type { MapBuildResult } from './mapData';
import { Math3D, Vec3 } from './math3d';

export interface SupplyCrate {
  id: number;
  position: Vec3;
  targetGroundY: number;
  state: SupplyDropState;
  openAnim: number;
  age: number;
  openedTimer: number;
  swayPhase: number;
  swayX: number;
  swayZ: number;
  flareScale: number;
  labelY: number;
  labelText: string;
}

export interface GroundLootItem {
  id: number;
  kind: LootKind;
  weaponId: WeaponId | null;
  ammoAmount: number | null;
  healAmount: number | null;
  labelFa: string;
  borderColorArgb: number;
  startPos: Vec3;
  position: Vec3;
  renderPos: Vec3;
  hopTimer: number;
  age: number;
  spinYaw: number;
  hoverOffsetY: number;
}

export type AiSupplyObjective =
  | { type: 'crate'; crate: SupplyCrate; position: Vec3 }
  | { type: 'loot'; item: GroundLootItem; position: Vec3 };

export const AMMO_DROP_AMOUNTS: Record<WeaponId, number> = {
  [WeaponId.M4A1]: 60,
  [WeaponId.AK47]: 60,
  [WeaponId.AK47_MYTHIC]: 76,
  [WeaponId.MP5]: 70,
  [WeaponId.P90]: 100,
  [WeaponId.SHOTGUN]: 16,
  [WeaponId.AWP]: 15,
  [WeaponId.DEAGLE]: 21,
};

export class SupplyDropManager {
  readonly crates: SupplyCrate[] = [];
  readonly lootItems: GroundLootItem[] = [];

  private nextDropTimer = 6.0;
  private seq = 1;

  reset(): void {
    this.crates.length = 0;
    this.lootItems.length = 0;
    this.nextDropTimer = 6.5;
  }

  update(
    dt: number,
    map: MapBuildResult,
    sound: SoundEngine,
    onAnnounce?: (msg: string) => void,
  ): void {
    this.nextDropTimer -= dt;
    let activeUnopened = 0;
    for (let i = 0; i < this.crates.length; i++) {
      if (this.crates[i].state !== SupplyDropState.OPENED) activeUnopened++;
    }

    if (this.nextDropTimer <= 0 && activeUnopened < 2) {
      this.spawnAirDrop(map);
      sound.playParachuteDropCue();
      onAnnounce?.('AIR-DROP INCOMING! SUPPLY CRATE PARACHUTING IN');
      this.nextDropTimer = 24 + Math.random() * 6;
    }

    for (let i = this.crates.length - 1; i >= 0; i--) {
      const c = this.crates[i];
      c.age += dt;
      if (c.state === SupplyDropState.FALLING) {
        c.swayPhase += dt * 1.6;
        c.position.y -= 5.6 * dt;
        c.swayZ = Math.sin(c.swayPhase) * 0.06;
        c.swayX = Math.cos(c.swayPhase * 0.85) * 0.04;
        if (c.position.y <= c.targetGroundY) {
          c.position.y = c.targetGroundY;
          c.state = SupplyDropState.LANDED;
          c.swayX = 0;
          c.swayZ = 0;
        }
      } else if (c.state === SupplyDropState.LANDED) {
        c.flareScale = 0.55 + Math.sin(c.age * 4.5) * 0.25;
        c.labelY = 1.45 + Math.sin(c.age * 2.6) * 0.06;
      } else {
        c.openAnim = Math.min(1, c.openAnim + dt * 4.2);
        c.openedTimer += dt;
        if (c.openedTimer > 14) {
          this.crates.splice(i, 1);
        }
      }
    }

    for (let i = this.lootItems.length - 1; i >= 0; i--) {
      const item = this.lootItems[i];
      item.age += dt;
      if (item.hopTimer < 0.45) {
        item.hopTimer = Math.min(0.45, item.hopTimer + dt);
        const t = item.hopTimer / 0.45;
        const arcY = Math.sin(t * Math.PI) * 0.95;
        item.renderPos.set(
          Math3D.lerp(item.startPos.x, item.position.x, t),
          Math3D.lerp(item.startPos.y, item.position.y, t) + arcY,
          Math3D.lerp(item.startPos.z, item.position.z, t),
        );
      } else {
        item.renderPos.copyFrom(item.position);
      }
      item.spinYaw += dt * 1.15;
      item.hoverOffsetY = 0.22 + Math.sin(item.age * 3.0 + item.id) * 0.045;

      if (item.age > 75) {
        this.lootItems.splice(i, 1);
      }
    }
  }

  spawnAirDrop(map: MapBuildResult): SupplyCrate {
    const combined = [...map.waypoints, ...map.coverPoints];
    const candidates = combined.filter(
      (pt) => !Math3D.hasOverheadCoverOrObstacle(pt.x, pt.z, map.colliders, 1.35),
    );
    const pool = candidates.length > 0 ? candidates : map.waypoints;
    const basePt = pool[Math.floor(Math.random() * pool.length)];
    const x = Math3D.clamp(
      basePt.x + (Math.random() - 0.5) * 2.2,
      map.worldBounds.minX + 3,
      map.worldBounds.maxX - 3,
    );
    const z = Math3D.clamp(
      basePt.z + (Math.random() - 0.5) * 2.2,
      map.worldBounds.minZ + 3,
      map.worldBounds.maxZ - 3,
    );
    const groundY = Math3D.sampleSurfaceHeight(x, z, map.colliders, 4.5);
    const crate: SupplyCrate = {
      id: this.seq++,
      position: new Vec3(x, groundY + 38, z),
      targetGroundY: groundY,
      state: SupplyDropState.FALLING,
      openAnim: 0,
      age: 0,
      openedTimer: 0,
      swayPhase: Math.random() * 6.28,
      swayX: 0,
      swayZ: 0,
      flareScale: 1,
      labelY: 1.45,
      labelText: 'SUPPLY CRATE • OPEN',
    };
    this.crates.push(crate);
    return crate;
  }

  openCrate(
    crate: SupplyCrate,
    map: MapBuildResult,
    mode: GameMode,
    playerLoadout: [WeaponId, WeaponId],
    sound: SoundEngine,
  ): void {
    if (crate.state === SupplyDropState.OPENED) return;
    crate.state = SupplyDropState.OPENED;
    sound.playCrateOpen();

    const origin = new Vec3(crate.position.x, crate.position.y + 0.6, crate.position.z);
    const specs: Array<[LootKind, WeaponId | null]> = [];

    if (mode === GameMode.KNIVES) {
      specs.push([LootKind.MEDKIT, null]);
      specs.push([LootKind.MEDKIT, null]);
      specs.push([LootKind.MEDKIT, null]);
    } else {
      const gunCount = Math.random() < 0.65 ? 2 : 1;
      for (let g = 0; g < gunCount; g++) {
        const wId =
          GameConstants.WEAPON_ORDER[
            Math.floor(Math.random() * GameConstants.WEAPON_ORDER.length)
          ];
        specs.push([LootKind.WEAPON, wId]);
      }
      const ammoGun1 = Math.random() < 0.5 ? playerLoadout[0] : playerLoadout[1];
      specs.push([LootKind.AMMO, ammoGun1]);
      const ammoGun2 =
        GameConstants.WEAPON_ORDER[
          Math.floor(Math.random() * GameConstants.WEAPON_ORDER.length)
        ];
      specs.push([LootKind.AMMO, ammoGun2]);
      if (Math.random() < 0.6) {
        const ammoGun3 =
          GameConstants.WEAPON_ORDER[
            Math.floor(Math.random() * GameConstants.WEAPON_ORDER.length)
          ];
        specs.push([LootKind.AMMO, ammoGun3]);
      }
      specs.push([LootKind.MEDKIT, null]);
      if (Math.random() < 0.45) {
        specs.push([LootKind.MEDKIT, null]);
      }
    }

    const total = specs.length;
    specs.forEach(([kind, weaponId], idx) => {
      const angle = (idx / total) * (Math.PI * 2) + (Math.random() - 0.5) * 0.4;
      const radius = 1.45 + Math.random() * 0.95;
      const lx = Math3D.clamp(
        crate.position.x + Math.cos(angle) * radius,
        map.worldBounds.minX + 1.4,
        map.worldBounds.maxX - 1.4,
      );
      const lz = Math3D.clamp(
        crate.position.z + Math.sin(angle) * radius,
        map.worldBounds.minZ + 1.4,
        map.worldBounds.maxZ - 1.4,
      );
      const ly = Math3D.sampleSurfaceHeight(lx, lz, map.colliders, 4.5);
      this.spawnGroundLoot(kind, weaponId, origin, new Vec3(lx, ly, lz));
    });
  }

  private spawnGroundLoot(
    kind: LootKind,
    weaponId: WeaponId | null,
    startPos: Vec3,
    endPos: Vec3,
  ): void {
    let labelFa: string;
    let borderColor: number;
    let ammoAmt: number | null = null;
    let healAmt: number | null = null;

    if (kind === LootKind.WEAPON && weaponId !== null) {
      const cfg = GameConstants.WEAPONS[weaponId];
      labelFa = `WEAPON: ${cfg.name}`;
      borderColor = weaponId === WeaponId.AK47_MYTHIC ? 0xffe879f9 : 0xfff5b82e;
    } else if (kind === LootKind.AMMO && weaponId !== null) {
      const cfg = GameConstants.WEAPONS[weaponId];
      ammoAmt = AMMO_DROP_AMOUNTS[weaponId];
      labelFa = `AMMO: ${cfg.name} (+${ammoAmt})`;
      borderColor = 0xff38bdf8;
    } else {
      healAmt = GameConstants.MEDKIT_HEAL_AMOUNT;
      labelFa = 'MEDKIT (+HP)';
      borderColor = 0xff22c55e;
    }

    this.lootItems.push({
      id: this.seq++,
      kind,
      weaponId,
      ammoAmount: ammoAmt,
      healAmount: healAmt,
      labelFa,
      borderColorArgb: borderColor,
      startPos: startPos.clone(),
      position: endPos.clone(),
      renderPos: startPos.clone(),
      hopTimer: 0,
      age: 0,
      spinYaw: 0,
      hoverOffsetY: 0.22,
    });
  }

  getNearestUnopenedCrate(pos: Vec3, maxDist: number): SupplyCrate | null {
    let best: SupplyCrate | null = null;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (c.state !== SupplyDropState.LANDED) continue;
      const dx = c.position.x - pos.x;
      const dz = c.position.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestD && Math.abs(c.position.y - pos.y) < 2.2) {
        bestD = dSq;
        best = c;
      }
    }
    return best;
  }

  getNearestLoot(pos: Vec3, maxDist: number): GroundLootItem | null {
    let best: GroundLootItem | null = null;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < this.lootItems.length; i++) {
      const item = this.lootItems[i];
      if (item.hopTimer < 0.32) continue;
      const dx = item.position.x - pos.x;
      const dz = item.position.z - pos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestD && Math.abs(item.position.y - pos.y) < 2.0) {
        bestD = dSq;
        best = item;
      }
    }
    return best;
  }

  removeLootItem(item: GroundLootItem): void {
    const idx = this.lootItems.indexOf(item);
    if (idx >= 0) this.lootItems.splice(idx, 1);
  }

  getBestAiObjective(
    botPos: Vec3,
    botHealth: number,
    isKnifeMode: boolean,
  ): AiSupplyObjective | null {
    if (botHealth < 74) {
      let bestMed: GroundLootItem | null = null;
      let bestDist = 28;
      for (let i = 0; i < this.lootItems.length; i++) {
        const item = this.lootItems[i];
        if (item.kind !== LootKind.MEDKIT) continue;
        const d = botPos.distanceTo(item.position);
        if (d < bestDist) {
          bestDist = d;
          bestMed = item;
        }
      }
      if (bestMed) {
        return { type: 'loot', item: bestMed, position: bestMed.position };
      }
    }

    const crateRange = botHealth < 70 ? 40 : 25;
    let bestCrate: SupplyCrate | null = null;
    let bestCrateDist = crateRange;
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (c.state !== SupplyDropState.LANDED) continue;
      const d = botPos.distanceTo(c.position);
      if (d < bestCrateDist) {
        bestCrateDist = d;
        bestCrate = c;
      }
    }
    if (bestCrate) {
      return { type: 'crate', crate: bestCrate, position: bestCrate.position };
    }

    if (!isKnifeMode) {
      let bestLoot: GroundLootItem | null = null;
      let bestDist = 16;
      for (let i = 0; i < this.lootItems.length; i++) {
        const item = this.lootItems[i];
        if (item.kind === LootKind.MEDKIT && botHealth >= 88) continue;
        const d = botPos.distanceTo(item.position);
        if (d < bestDist) {
          bestDist = d;
          bestLoot = item;
        }
      }
      if (bestLoot) {
        return { type: 'loot', item: bestLoot, position: bestLoot.position };
      }
    }

    return null;
  }

  getRadarMarkers(): SupplyDropRadarMarker[] {
    const out: SupplyDropRadarMarker[] = [];
    for (let i = 0; i < this.crates.length; i++) {
      const c = this.crates[i];
      if (c.state !== SupplyDropState.OPENED) {
        out.push({ x: c.position.x, z: c.position.z, state: c.state });
      }
    }
    return out;
  }
}
