import type { SoundEngine } from '../audio/soundEngine';
import { GameConstants } from '../model/gameConstants';
import {
  BotDifficulty,
  type ColliderBox,
  GameMode,
  LootKind,
  MeleeId,
  Team,
  WeaponId,
} from '../model/gameModels';
import type { MapBuildResult } from './mapData';
import { Math3D, Vec3 } from './math3d';
import type { SupplyDropManager } from './supplyDropManager';
import { TracerStyle, type VFXManager } from './vfxManager';

export enum BotAiRole {
  CAMPER = 'CAMPER',
  DEFENDER = 'DEFENDER',
  FLANKER = 'FLANKER',
  RUSHER = 'RUSHER',
}

export enum BotDeathStyle {
  NORMAL = 'NORMAL',
  DIAMOND = 'DIAMOND',
}

export interface BotAgent {
  id: string;
  name: string;
  team: Team;
  aiRole: BotAiRole;
  position: Vec3;
  prevPosition: Vec3;
  velocity: Vec3;
  yaw: number;
  health: number;
  maxHealth: number;
  alive: boolean;
  respawnTimer: number;
  kills: number;
  deaths: number;
  weapon: WeaponId;
  meleeId: MeleeId;
  holdingMelee: boolean;
  meleeSwingTimer: number;
  ammoInMag: number;
  reloadTimer: number;
  targetWaypoint: Vec3;
  camperSpotTimer: number;
  campLookYaw: number;
  campSecondaryYaw: number;
  campSweepPhase: number;
  campKillsHere: number;
  strafeDir: number;
  strafeTimer: number;
  fireCooldown: number;
  burstRemaining: number;
  burstPauseTimer: number;
  flashTimer: number;
  walkPhase: number;
  walkWeight: number;
  reactionTimer: number;
  takingCoverTimer: number;
  alertTimer: number;
  lastKnownEnemyPos: Vec3 | null;
  personalAmbushPos: Vec3 | null;
  personalAmbushHits: number;
  personalAmbushTime: number;
  preAimPos: Vec3 | null;
  counterFlankTarget: Vec3 | null;
  counterFlankTimer: number;
  crouchAmount: number;
  crouchTimer: number;
  slideTimer: number;
  slideCooldown: number;
  slideDir: Vec3;
  stuckTimer: number;
  lastCheckPos: Vec3;
  deathElapsed: number;
  deathDir: number;
  deathSideRoll: number;
  deathStyle: BotDeathStyle;
  crystalStage: number;
  badgeVisible: boolean;
  badgeRevision: number;
}

export interface BotHitTestResult {
  bot: BotAgent;
  distance: number;
  isHeadshot: boolean;
  point: Vec3;
  normal: Vec3;
}

interface CampAnchor {
  pos: Vec3;
  primaryYaw: number;
  secondaryYaw: number;
  sightScore: number;
  avgSightRange: number;
  hasNearbyCover: boolean;
  isElevated: boolean;
}

interface ThreatZone {
  attackerPos: Vec3;
  victimPos: Vec3;
  threatenedTeam: Team;
  attackerId: string;
  dangerCount: number;
  lastSeenTime: number;
}

function diffRank(d: BotDifficulty): number {
  switch (d) {
    case BotDifficulty.EASY:
      return 0;
    case BotDifficulty.NORMAL:
      return 1;
    case BotDifficulty.HARD:
      return 2;
    case BotDifficulty.VETERAN:
      return 3;
  }
}

export class BotManager {
  readonly bots: BotAgent[] = [];
  private difficulty: BotDifficulty = BotDifficulty.NORMAL;

  private readonly campAnchors: CampAnchor[] = [];
  private readonly threatZones: ThreatZone[] = [];

  private readonly eyePos = new Vec3();
  private readonly targetHead = new Vec3();
  private readonly targetChest = new Vec3();
  private readonly probeFrom = new Vec3();
  private readonly probeTo = new Vec3();
  private readonly muzzleWorld = new Vec3();
  private readonly rayDir = new Vec3();
  private readonly shotEnd = new Vec3();
  private readonly leadPos = new Vec3();
  private readonly flankGoal = new Vec3();
  private readonly tmpNormal = new Vec3();
  private readonly tmpHitNormal = new Vec3();
  private readonly tmpRight = new Vec3();
  private readonly tmpUp = new Vec3();
  private readonly tmpFwd = new Vec3();

  private elapsedClock = 0;

  setDifficulty(difficulty: BotDifficulty): void {
    this.difficulty = difficulty;
  }

  getDifficulty(): BotDifficulty {
    return this.difficulty;
  }

  findBot(id: string): BotAgent | undefined {
    return this.bots.find((b) => b.id === id);
  }

  spawnMatchBots(
    mode: GameMode,
    map: MapBuildResult,
    diff: BotDifficulty = this.difficulty,
  ): void {
    this.difficulty = diff;
    this.bots.length = 0;
    this.threatZones.length = 0;
    this.elapsedClock = 0;
    this.buildCampAnchors(map);

    const diffCfg = GameConstants.BOT_DIFFICULTY_CONFIGS[diff];
    const weapons = [
      WeaponId.M4A1,
      WeaponId.AK47,
      WeaponId.MP5,
      WeaponId.P90,
      WeaponId.SHOTGUN,
      WeaponId.AWP,
      WeaponId.DEAGLE,
    ];
    const isKnifeMode = mode === GameMode.KNIVES;

    const specs: Array<{
      id: string;
      name: string;
      team: Team;
      weapon: WeaponId;
      meleeId: MeleeId;
    }> = [];

    if (mode === GameMode.TDM || mode === GameMode.KNIVES) {
      GameConstants.BOT_NAMES_BLUE.forEach((name, idx) => {
        specs.push({
          id: `blue_${idx}`,
          name,
          team: Team.BLUE,
          weapon: weapons[idx % weapons.length],
          meleeId: GameConstants.MELEE_ORDER[idx % GameConstants.MELEE_ORDER.length],
        });
      });
      GameConstants.BOT_NAMES_RED.forEach((name, idx) => {
        specs.push({
          id: `red_${idx}`,
          name,
          team: Team.RED,
          weapon: weapons[(idx + 1) % weapons.length],
          meleeId: GameConstants.MELEE_ORDER[(idx + 1) % GameConstants.MELEE_ORDER.length],
        });
      });
    } else {
      GameConstants.BOT_NAMES_FFA.forEach((name, idx) => {
        specs.push({
          id: `ffa_${idx}`,
          name,
          team: Team.FFA,
          weapon: weapons[idx % weapons.length],
          meleeId: GameConstants.MELEE_ORDER[idx % GameConstants.MELEE_ORDER.length],
        });
      });
    }

    const roles = [
      BotAiRole.RUSHER,
      BotAiRole.FLANKER,
      BotAiRole.DEFENDER,
      BotAiRole.CAMPER,
    ];

    specs.forEach((cfg, idx) => {
      const pool =
        cfg.team === Team.BLUE
          ? map.blueSpawns
          : cfg.team === Team.RED
            ? map.redSpawns
            : map.ffaSpawns;
      const spawn = pool[idx % pool.length].clone();
      spawn.x += (Math.random() - 0.5) * 1.1;
      spawn.z += (Math.random() - 0.5) * 1.1;
      const spawnGround = Math3D.resolveCircleMovement(
        spawn,
        0.45,
        1.8,
        map.colliders,
        map.worldBounds,
      );
      spawn.y = spawnGround;

      const role = isKnifeMode
        ? idx % 2 === 0
          ? BotAiRole.RUSHER
          : BotAiRole.FLANKER
        : roles[idx % roles.length];
      const initYaw = cfg.team === Team.BLUE ? -Math.PI / 2 : Math.PI / 2;
      const wp =
        role === BotAiRole.CAMPER &&
        this.campAnchors.length > 0 &&
        diff !== BotDifficulty.EASY
          ? this.campAnchors[idx % this.campAnchors.length].pos.clone()
          : map.waypoints[Math.floor(Math.random() * map.waypoints.length)].clone();

      this.bots.push({
        id: cfg.id,
        name: cfg.name,
        team: cfg.team,
        aiRole: role,
        position: spawn.clone(),
        prevPosition: spawn.clone(),
        velocity: new Vec3(),
        yaw: initYaw,
        health: 100,
        maxHealth: 100,
        alive: true,
        respawnTimer: 0,
        kills: 0,
        deaths: 0,
        weapon: cfg.weapon,
        meleeId: cfg.meleeId,
        holdingMelee: isKnifeMode,
        meleeSwingTimer: 0,
        ammoInMag: GameConstants.WEAPONS[cfg.weapon].magSize,
        reloadTimer: 0,
        targetWaypoint: wp,
        camperSpotTimer: 0,
        campLookYaw: initYaw,
        campSecondaryYaw: initYaw + 0.5,
        campSweepPhase: Math.random() * 6.28,
        campKillsHere: 0,
        strafeDir: Math.random() < 0.5 ? 1 : -1,
        strafeTimer: 0.9 + Math.random() * 1.4,
        fireCooldown: 0.35 + Math.random() * 0.45,
        burstRemaining: diffCfg.burstMax,
        burstPauseTimer: 0,
        flashTimer: 0,
        walkPhase: Math.random() * 6,
        walkWeight: 0,
        reactionTimer: diffCfg.reactionTime,
        takingCoverTimer: 0,
        alertTimer: 0,
        lastKnownEnemyPos: null,
        personalAmbushPos: null,
        personalAmbushHits: 0,
        personalAmbushTime: -100,
        preAimPos: null,
        counterFlankTarget: null,
        counterFlankTimer: 0,
        crouchAmount: 0,
        crouchTimer: 0,
        slideTimer: 0,
        slideCooldown: 0,
        slideDir: new Vec3(0, 0, 1),
        stuckTimer: 0,
        lastCheckPos: spawn.clone(),
        deathElapsed: 0,
        deathDir: 1,
        deathSideRoll: 0,
        deathStyle: BotDeathStyle.NORMAL,
        crystalStage: 0,
        badgeVisible: true,
        badgeRevision: 1,
      });
    });
  }

  private buildCampAnchors(map: MapBuildResult): void {
    this.campAnchors.length = 0;
    const from = new Vec3();
    const to = new Vec3();

    for (const cp of map.coverPoints) {
      from.set(cp.x, cp.y + 1.32, cp.z);
      let bestScore = -1;
      let bestYaw = Math.atan2(-cp.x, -cp.z);
      let secondScore = -1;
      let secondYaw = bestYaw + 0.6;
      let totalDist = 0;
      let visibleCount = 0;

      for (const wp of map.waypoints) {
        const dx = wp.x - cp.x;
        const dz = wp.z - cp.z;
        const d = Math.hypot(dx, dz);
        if (d < 4.5) continue;
        to.set(wp.x, wp.y + 1.35, wp.z);
        if (Math3D.hasLineOfSight(from, to, map.colliders)) {
          visibleCount++;
          totalDist += d;
          const centerBias = Math.max(0.35, 1.4 - Math.hypot(wp.x, wp.z) / 36);
          const score = d * centerBias;
          const yaw = Math.atan2(dx, dz);
          if (score > bestScore) {
            if (bestScore > 0 && Math.abs(this.angleDiff(yaw, bestYaw)) > 0.42) {
              secondScore = bestScore;
              secondYaw = bestYaw;
            }
            bestScore = score;
            bestYaw = yaw;
          } else if (score > secondScore && Math.abs(this.angleDiff(yaw, bestYaw)) > 0.42) {
            secondScore = score;
            secondYaw = yaw;
          }
        }
      }

      if (secondScore < 0) {
        secondYaw = bestYaw + (cp.x < 0 ? 0.52 : -0.52);
      }

      let blockedDirs = 0;
      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI * 0.25);
        to.set(cp.x + Math.sin(ang) * 1.65, cp.y + 1.05, cp.z + Math.cos(ang) * 1.65);
        if (!Math3D.hasLineOfSight(from, to, map.colliders)) {
          blockedDirs++;
        }
      }

      const avgRange = visibleCount > 0 ? totalDist / visibleCount : 10;
      const sightScore =
        visibleCount * 2.2 +
        (cp.y > 1.5 ? 3.5 : 0) +
        (blockedDirs >= 1 && blockedDirs <= 4 ? 2.5 : 0);
      this.campAnchors.push({
        pos: cp.clone(),
        primaryYaw: bestYaw,
        secondaryYaw: secondYaw,
        sightScore,
        avgSightRange: avgRange,
        hasNearbyCover: blockedDirs >= 1 && blockedDirs <= 5,
        isElevated: cp.y > 1.5,
      });
    }
  }

  private recordThreatZone(
    attackerPos: Vec3,
    attackerId: string,
    victim: BotAgent,
    isKill: boolean,
  ): void {
    if (this.difficulty === BotDifficulty.EASY) return;
    const existing = this.threatZones.find(
      (z) =>
        z.threatenedTeam === victim.team &&
        (victim.team !== Team.FFA || z.attackerId === attackerId) &&
        z.attackerPos.distanceToSquared(attackerPos) < 42,
    );
    if (existing) {
      existing.dangerCount += isKill ? 2 : 1;
      existing.attackerPos.copyFrom(attackerPos);
      existing.victimPos.copyFrom(victim.position);
      existing.lastSeenTime = this.elapsedClock;
    } else {
      if (this.threatZones.length >= 18) {
        this.threatZones.shift();
      }
      this.threatZones.push({
        attackerPos: attackerPos.clone(),
        victimPos: victim.position.clone(),
        threatenedTeam: victim.team,
        attackerId,
        dangerCount: isKill ? 2 : 1,
        lastSeenTime: this.elapsedClock,
      });
    }
  }

  notifyBotDamaged(bot: BotAgent, attackerPos: Vec3, attackerId = 'enemy'): void {
    if (!bot.alive) return;
    const diffCfg = GameConstants.BOT_DIFFICULTY_CONFIGS[this.difficulty];

    const toAttackerX = attackerPos.x - bot.position.x;
    const toAttackerZ = attackerPos.z - bot.position.z;
    const distToAttacker = Math.max(1e-4, Math.hypot(toAttackerX, toAttackerZ));
    const forwardDot =
      (Math.sin(bot.yaw) * toAttackerX + Math.cos(bot.yaw) * toAttackerZ) /
      distToAttacker;
    const wasAmbushed =
      forwardDot < 0.45 || bot.reactionTimer > 0 || distToAttacker > 13;

    bot.lastKnownEnemyPos = attackerPos.clone();
    bot.alertTimer = diffCfg.memoryDuration;

    if (this.difficulty !== BotDifficulty.EASY) {
      const prev = bot.personalAmbushPos;
      if (prev && prev.distanceToSquared(attackerPos) < 42) {
        bot.personalAmbushHits += 1;
      } else {
        bot.personalAmbushPos = attackerPos.clone();
        bot.personalAmbushHits = wasAmbushed ? 1 : 0;
      }
      bot.personalAmbushTime = this.elapsedClock;
      if (wasAmbushed) {
        this.recordThreatZone(attackerPos, attackerId, bot, false);
      }
    }

    if (bot.camperSpotTimer > 0 && (forwardDot < 0.2 || bot.health < 65)) {
      bot.camperSpotTimer = 0;
      bot.campKillsHere = 0;
    }

    bot.reactionTimer = Math.min(bot.reactionTimer, diffCfg.reactionTime * 0.45);

    if (
      bot.slideTimer <= 0 &&
      bot.slideCooldown <= 0 &&
      Math.random() < diffCfg.slideChance
    ) {
      this.startTacticalSlide(bot, attackerPos);
    } else if (Math.random() < diffCfg.crouchPeekChance) {
      bot.crouchTimer = 0.8 + Math.random() * 0.7;
    }

    const coverThreshold =
      this.difficulty === BotDifficulty.VETERAN && bot.aiRole !== BotAiRole.RUSHER
        ? 70
        : bot.aiRole === BotAiRole.DEFENDER || bot.aiRole === BotAiRole.CAMPER
          ? 62
          : 42;
    if (bot.health < coverThreshold && Math.random() < diffCfg.evadeChance) {
      bot.takingCoverTimer = 1.9 + Math.random() * 1.1;
    }
  }

  damageBot(
    bot: BotAgent,
    amount: number,
    attackerPos: Vec3 | null = null,
    deathStyle: BotDeathStyle = BotDeathStyle.NORMAL,
    attackerId = 'enemy',
  ): boolean {
    if (!bot.alive) return false;
    bot.health = Math.max(0, bot.health - amount);
    bot.badgeRevision++;

    if (bot.health > 0) {
      if (attackerPos) {
        this.notifyBotDamaged(bot, attackerPos, attackerId);
      } else if (bot.health < 45) {
        bot.takingCoverTimer = 2.1;
      }
      return false;
    }

    if (attackerPos) {
      this.recordThreatZone(attackerPos, attackerId, bot, true);
      const prev = bot.personalAmbushPos;
      if (prev && prev.distanceToSquared(attackerPos) < 42) {
        bot.personalAmbushHits += 1;
      } else {
        bot.personalAmbushPos = attackerPos.clone();
        bot.personalAmbushHits = 1;
      }
      bot.personalAmbushTime = this.elapsedClock;
    }

    bot.alive = false;
    bot.deaths += 1;
    bot.respawnTimer = deathStyle === BotDeathStyle.DIAMOND ? 3.5 : 3.2;
    bot.deathElapsed = 0;
    bot.deathDir = Math.random() > 0.35 ? -1 : 1;
    bot.deathSideRoll = (Math.random() - 0.5) * 0.55;
    bot.deathStyle = deathStyle;
    bot.crystalStage = 0;
    bot.flashTimer = 0;
    bot.camperSpotTimer = 0;
    bot.campKillsHere = 0;
    return true;
  }

  raycastSingleBot(
    bot: BotAgent,
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
  ): BotHitTestResult | null {
    if (!bot.alive) return null;

    const bx = bot.position.x - ox;
    const by = bot.position.y + 0.95 - oy;
    const bz = bot.position.z - oz;
    const proj = bx * dx + by * dy + bz * dz;
    if (proj < -1.4 || proj > maxDist + 1.4) return null;

    const botCos = Math.cos(bot.yaw);
    const botSin = Math.sin(bot.yaw);
    const relOx = ox - bot.position.x;
    const relOy = oy - bot.position.y;
    const relOz = oz - bot.position.z;
    const lox = relOx * botCos - relOz * botSin;
    const loz = relOx * botSin + relOz * botCos;
    const ldx = dx * botCos - dz * botSin;
    const ldz = dx * botSin + dz * botCos;

    let bestDist = maxDist;
    let hitAny = false;
    let bestHeadshot = false;
    let bestNx = 0;
    let bestNy = 1;
    let bestNz = 0;

    if (bot.slideTimer > 0) {
      const bodyY = -0.34;
      const cX = Math.cos(-0.78);
      const sX = Math.sin(-0.78);
      const py0 = relOy - bodyY;
      const pox = lox;
      const poy = py0 * cX + loz * sX;
      const poz = -py0 * sX + loz * cX;
      const pdx = ldx;
      const pdy = dy * cX + ldz * sX;
      const pdz = -dy * sX + ldz * cX;

      const headD = Math3D.raycastEllipsoid(
        pox,
        poy,
        poz,
        pdx,
        pdy,
        pdz,
        minDist,
        bestDist,
        0,
        1.66,
        0.015,
        0.135,
        0.145,
        0.14,
        this.tmpNormal,
      );
      if (headD >= minDist && headD <= bestDist) {
        bestDist = headD;
        hitAny = true;
        bestHeadshot = true;
        const ny1 = this.tmpNormal.y * cX - this.tmpNormal.z * sX;
        const nz1 = this.tmpNormal.y * sX + this.tmpNormal.z * cX;
        bestNx = this.tmpNormal.x * botCos + nz1 * botSin;
        bestNy = ny1;
        bestNz = -this.tmpNormal.x * botSin + nz1 * botCos;
      }

      const torsoD = Math3D.raycastAABB(
        pox,
        poy,
        poz,
        pdx,
        pdy,
        pdz,
        minDist,
        bestDist,
        -0.25,
        0.25,
        0.84,
        1.52,
        -0.2,
        0.19,
        this.tmpNormal,
      );
      if (torsoD >= minDist && torsoD <= bestDist) {
        bestDist = torsoD;
        hitAny = true;
        bestHeadshot = false;
        const ny1 = this.tmpNormal.y * cX - this.tmpNormal.z * sX;
        const nz1 = this.tmpNormal.y * sX + this.tmpNormal.z * cX;
        bestNx = this.tmpNormal.x * botCos + nz1 * botSin;
        bestNy = ny1;
        bestNz = -this.tmpNormal.x * botSin + nz1 * botCos;
      }

      const legsD = Math3D.raycastAABB(
        pox,
        poy,
        poz,
        pdx,
        pdy,
        pdz,
        minDist,
        bestDist,
        -0.22,
        0.22,
        0.05,
        0.88,
        -0.16,
        0.38,
        this.tmpNormal,
      );
      if (legsD >= minDist && legsD <= bestDist) {
        bestDist = legsD;
        hitAny = true;
        bestHeadshot = false;
        const ny1 = this.tmpNormal.y * cX - this.tmpNormal.z * sX;
        const nz1 = this.tmpNormal.y * sX + this.tmpNormal.z * cX;
        bestNx = this.tmpNormal.x * botCos + nz1 * botSin;
        bestNy = ny1;
        bestNz = -this.tmpNormal.x * botSin + nz1 * botCos;
      }
    } else {
      const walkW = bot.walkWeight;
      const bob = Math.abs(Math.sin(bot.walkPhase)) * 0.052 * walkW - bot.crouchAmount * 0.04;
      const bodyY = -bot.crouchAmount * 0.24;
      const waistY = bodyY + 0.98 + bob;
      const upperRotY = Math.cos(bot.walkPhase) * 0.06 * walkW;
      const upperRotX = 0.07 * walkW + bot.crouchAmount * 0.22;

      const cy = Math.cos(upperRotY);
      const sy = Math.sin(upperRotY);
      const cx = Math.cos(upperRotX);
      const sx = Math.sin(upperRotX);

      const wy0 = relOy - waistY;
      const wx1 = lox * cy - loz * sy;
      const wz1 = lox * sy + loz * cy;
      const wox = wx1;
      const woy = wy0 * cx + wz1 * sx;
      const woz = -wy0 * sx + wz1 * cx;

      const wdx1 = ldx * cy - ldz * sy;
      const wdz1 = ldx * sy + ldz * cy;
      const wdx = wdx1;
      const wdy = dy * cx + wdz1 * sx;
      const wdz = -dy * sx + wdz1 * cx;

      const headD = Math3D.raycastEllipsoid(
        wox,
        woy,
        woz,
        wdx,
        wdy,
        wdz,
        minDist,
        bestDist,
        0,
        0.695,
        0.012,
        0.135,
        0.145,
        0.142,
        this.tmpNormal,
      );
      if (headD >= minDist && headD <= bestDist) {
        bestDist = headD;
        hitAny = true;
        bestHeadshot = true;
        const ny1 = this.tmpNormal.y * cx - this.tmpNormal.z * sx;
        const nz1 = this.tmpNormal.y * sx + this.tmpNormal.z * cx;
        const nx2 = this.tmpNormal.x * cy + nz1 * sy;
        const nz2 = -this.tmpNormal.x * sy + nz1 * cy;
        bestNx = nx2 * botCos + nz2 * botSin;
        bestNy = ny1;
        bestNz = -nx2 * botSin + nz2 * botCos;
      }

      const torsoD = Math3D.raycastAABB(
        wox,
        woy,
        woz,
        wdx,
        wdy,
        wdz,
        minDist,
        bestDist,
        -0.255,
        0.255,
        -0.14,
        0.56,
        -0.22,
        0.19,
        this.tmpNormal,
      );
      if (torsoD >= minDist && torsoD <= bestDist) {
        bestDist = torsoD;
        hitAny = true;
        bestHeadshot = false;
        const ny1 = this.tmpNormal.y * cx - this.tmpNormal.z * sx;
        const nz1 = this.tmpNormal.y * sx + this.tmpNormal.z * cx;
        const nx2 = this.tmpNormal.x * cy + nz1 * sy;
        const nz2 = -this.tmpNormal.x * sy + nz1 * cy;
        bestNx = nx2 * botCos + nz2 * botSin;
        bestNy = ny1;
        bestNz = -nx2 * botSin + nz2 * botCos;
      }

      const legsTopY = Math.max(0.32, 0.9 + bodyY + bob);
      const legsFrontZ = 0.16 + bot.crouchAmount * 0.22;
      const legsD = Math3D.raycastAABB(
        lox,
        relOy,
        loz,
        ldx,
        dy,
        ldz,
        minDist,
        bestDist,
        -0.22,
        0.22,
        0,
        legsTopY,
        -0.16,
        legsFrontZ,
        this.tmpNormal,
      );
      if (legsD >= minDist && legsD <= bestDist) {
        bestDist = legsD;
        hitAny = true;
        bestHeadshot = false;
        bestNx = this.tmpNormal.x * botCos + this.tmpNormal.z * botSin;
        bestNy = this.tmpNormal.y;
        bestNz = -this.tmpNormal.x * botSin + this.tmpNormal.z * botCos;
      }
    }

    if (!hitAny) return null;
    return {
      bot,
      distance: bestDist,
      isHeadshot: bestHeadshot,
      point: new Vec3(ox + dx * bestDist, oy + dy * bestDist, oz + dz * bestDist),
      normal: new Vec3(bestNx, bestNy, bestNz),
    };
  }

  raycastBots(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
    playerTeam: Team,
    isTeamMode: boolean,
  ): BotHitTestResult | null {
    let best: BotHitTestResult | null = null;
    let closestDist = maxDist;

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];
      if (!bot.alive) continue;
      if (isTeamMode && bot.team === playerTeam) continue;

      const hit = this.raycastSingleBot(bot, ox, oy, oz, dx, dy, dz, minDist, closestDist);
      if (hit && hit.distance <= closestDist) {
        closestDist = hit.distance;
        best = hit;
      }
    }
    return best;
  }

  private raycastPlayerHitbox(
    ox: number,
    oy: number,
    oz: number,
    dx: number,
    dy: number,
    dz: number,
    minDist: number,
    maxDist: number,
    playerBasePos: Vec3,
    playerEyeHeight: number,
    playerYaw: number,
  ): { distance: number; isHeadshot: boolean } | null {
    const eyeY = playerBasePos.y + playerEyeHeight;
    let bestDist = maxDist;
    let hit = false;
    let isHead = false;

    const headCenterY = eyeY - 0.015;
    const headD = Math3D.raycastEllipsoid(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      minDist,
      bestDist,
      playerBasePos.x,
      headCenterY,
      playerBasePos.z,
      0.135,
      0.14,
      0.135,
      null,
    );
    if (headD >= minDist && headD <= bestDist) {
      bestDist = headD;
      hit = true;
      isHead = true;
    }

    const cosP = Math.cos(playerYaw);
    const sinP = Math.sin(playerYaw);
    const rx = ox - playerBasePos.x;
    const ry = oy - playerBasePos.y;
    const rz = oz - playerBasePos.z;
    const lox = rx * cosP - rz * sinP;
    const loz = rx * sinP + rz * cosP;
    const ldx = dx * cosP - dz * sinP;
    const ldz = dx * sinP + dz * cosP;
    const bodyTopY = Math.max(0.35, playerEyeHeight - 0.15);
    const bodyD = Math3D.raycastAABB(
      lox,
      ry,
      loz,
      ldx,
      dy,
      ldz,
      minDist,
      bestDist,
      -0.24,
      0.24,
      0,
      bodyTopY,
      -0.18,
      0.18,
      null,
    );
    if (bodyD >= minDist && bodyD <= bestDist) {
      bestDist = bodyD;
      hit = true;
      isHead = false;
    }

    return hit ? { distance: bestDist, isHeadshot: isHead } : null;
  }

  private computeBotHeadCenterY(bot: BotAgent): number {
    if (bot.slideTimer > 0) {
      const cX = Math.cos(-0.78);
      return bot.position.y - 0.34 + 1.66 * cX;
    }
    const bob =
      Math.abs(Math.sin(bot.walkPhase)) * 0.052 * bot.walkWeight - bot.crouchAmount * 0.04;
    const bodyY = -bot.crouchAmount * 0.24;
    const waistY = bodyY + 0.98 + bob;
    const upperRotX = 0.07 * bot.walkWeight + bot.crouchAmount * 0.22;
    return bot.position.y + waistY + 0.695 * Math.cos(upperRotX);
  }

  private computeBotChestY(bot: BotAgent): number {
    if (bot.slideTimer > 0) return bot.position.y + 0.62;
    return bot.position.y + 1.24 - bot.crouchAmount * 0.26;
  }

  update(
    dt: number,
    map: MapBuildResult,
    playerBasePos: Vec3,
    playerEyePos: Vec3,
    playerEyeHeight: number,
    playerYaw: number,
    playerVelocity: Vec3,
    playerAlive: boolean,
    playerTeam: Team,
    mode: GameMode,
    playerLoadout: [WeaponId, WeaponId],
    supplyDrops: SupplyDropManager,
    vfx: VFXManager,
    sound: SoundEngine,
    onDamagePlayer: (dmg: number, attacker: BotAgent, headshot: boolean) => void,
    onBotKilledBot: (killer: BotAgent, victim: BotAgent, headshot: boolean) => void,
  ): void {
    this.elapsedClock += dt;
    const diffCfg = GameConstants.BOT_DIFFICULTY_CONFIGS[this.difficulty];
    const isKnifeMode = mode === GameMode.KNIVES;
    const rank = diffRank(this.difficulty);

    if (this.threatZones.length > 0) {
      const maxAge =
        this.difficulty === BotDifficulty.VETERAN
          ? 40
          : this.difficulty === BotDifficulty.HARD
            ? 28
            : this.difficulty === BotDifficulty.NORMAL
              ? 18
              : 8;
      for (let zIdx = this.threatZones.length - 1; zIdx >= 0; zIdx--) {
        if (this.elapsedClock - this.threatZones[zIdx].lastSeenTime > maxAge) {
          this.threatZones.splice(zIdx, 1);
        }
      }
    }

    for (let i = 0; i < this.bots.length; i++) {
      const bot = this.bots[i];

      if (bot.flashTimer > 0) {
        bot.flashTimer -= dt;
      }

      if (!bot.alive) {
        bot.deathElapsed += dt;
        if (bot.deathStyle === BotDeathStyle.DIAMOND) {
          const distToPlayer = bot.position.distanceTo(playerEyePos);
          if (bot.deathElapsed >= 0.5 && bot.crystalStage === 0) {
            bot.crystalStage = 1;
            vfx.spawnCrystalCrackSparks(bot.position, bot.crouchAmount, bot.slideTimer > 0);
            if (distToPlayer < 45) {
              sound.playCrystalCrack(distToPlayer);
            }
          }
          if (bot.deathElapsed >= 0.95 && bot.crystalStage === 1) {
            bot.crystalStage = 2;
            vfx.spawnDiamondShatter(bot.position, bot.crouchAmount, bot.slideTimer > 0);
            if (distToPlayer < 45) {
              sound.playCrystalShatter(distToPlayer);
            }
          }
        }
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          this.respawnBot(bot, map, playerEyePos, mode);
        }
        continue;
      }

      bot.prevPosition.copyFrom(bot.position);

      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      if (bot.meleeSwingTimer > 0) bot.meleeSwingTimer = Math.max(0, bot.meleeSwingTimer - dt);
      if (bot.takingCoverTimer > 0) bot.takingCoverTimer -= dt;
      if (bot.camperSpotTimer > 0) {
        bot.camperSpotTimer -= dt;
        bot.campSweepPhase += dt;
      }
      if (bot.counterFlankTimer > 0) {
        bot.counterFlankTimer -= dt;
        if (bot.counterFlankTimer <= 0) bot.counterFlankTarget = null;
      }
      if (bot.alertTimer > 0) {
        bot.alertTimer -= dt;
        if (bot.alertTimer <= 0) bot.lastKnownEnemyPos = null;
      }
      if (bot.crouchTimer > 0) bot.crouchTimer -= dt;
      if (bot.slideCooldown > 0) bot.slideCooldown -= dt;
      if (bot.burstPauseTimer > 0) {
        bot.burstPauseTimer -= dt;
        if (bot.burstPauseTimer <= 0) {
          bot.burstRemaining = Math.max(
            1,
            Math.round(diffCfg.burstMax * (0.65 + Math.random() * 0.5)),
          );
        }
      }

      if (!isKnifeMode) {
        if (bot.reloadTimer > 0) {
          bot.reloadTimer -= dt;
          if (bot.reloadTimer <= 0) {
            bot.ammoInMag = GameConstants.WEAPONS[bot.weapon].magSize;
            bot.burstRemaining = diffCfg.burstMax;
          }
        } else if (bot.ammoInMag <= 0) {
          const rt = GameConstants.WEAPONS[bot.weapon].reloadTime;
          bot.reloadTimer = rt;
          bot.takingCoverTimer = Math.max(bot.takingCoverTimer, rt * 0.9);
        }
      } else {
        bot.reloadTimer = 0;
      }

      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeDir *= -1;
        bot.strafeTimer = 0.75 + Math.random() * 1.15;
      }

      // Crate & Loot Interaction
      const nearCrate = supplyDrops.getNearestUnopenedCrate(bot.position, 2.45);
      if (nearCrate) {
        supplyDrops.openCrate(nearCrate, map, mode, playerLoadout, sound);
      }
      const nearLoot = supplyDrops.getNearestLoot(bot.position, 1.85);
      if (nearLoot) {
        let consumed = false;
        if (nearLoot.kind === LootKind.MEDKIT && bot.health < bot.maxHealth - 4) {
          bot.health = Math.min(
            bot.maxHealth,
            bot.health + (nearLoot.healAmount ?? GameConstants.MEDKIT_HEAL_AMOUNT),
          );
          bot.badgeRevision++;
          consumed = true;
        } else if (!isKnifeMode && nearLoot.kind === LootKind.WEAPON && nearLoot.weaponId) {
          bot.weapon = nearLoot.weaponId;
          bot.ammoInMag = GameConstants.WEAPONS[bot.weapon].magSize;
          bot.reloadTimer = 0;
          consumed = true;
        } else if (!isKnifeMode && nearLoot.kind === LootKind.AMMO) {
          bot.ammoInMag = GameConstants.WEAPONS[bot.weapon].magSize;
          bot.reloadTimer = 0;
          consumed = true;
        }
        if (consumed) {
          supplyDrops.removeLootItem(nearLoot);
          if (bot.position.distanceTo(playerEyePos) < 18) {
            sound.playLootPickup();
          }
        }
      }

      // 1. Target Acquisition
      const botEyeH = bot.slideTimer > 0 ? 0.85 : 1.56 - bot.crouchAmount * 0.28;
      this.eyePos.set(bot.position.x, bot.position.y + botEyeH, bot.position.z);
      let bestTargetIsPlayer = false;
      let bestTargetBot: BotAgent | null = null;
      let bestTargetExposedHeadOnly = false;
      let bestScore = Infinity;
      let bestDist = diffCfg.visionRange;

      const playerIsEnemy = mode === GameMode.DEATHMATCH || playerTeam !== bot.team;
      if (playerAlive && playerIsEnemy) {
        const d = this.eyePos.distanceTo(playerEyePos);
        if (d < diffCfg.visionRange) {
          this.targetHead.set(playerBasePos.x, playerEyePos.y, playerBasePos.z);
          this.targetChest.set(
            playerBasePos.x,
            playerBasePos.y + Math.max(0.35, playerEyeHeight * 0.72),
            playerBasePos.z,
          );
          const seeChest = Math3D.hasLineOfSight(this.eyePos, this.targetChest, map.colliders);
          const seeHead =
            seeChest || Math3D.hasLineOfSight(this.eyePos, this.targetHead, map.colliders);
          if (seeHead) {
            const score = d * 0.92;
            if (score < bestScore) {
              bestScore = score;
              bestDist = d;
              bestTargetIsPlayer = true;
              bestTargetExposedHeadOnly = !seeChest;
            }
          }
        }
      }

      for (let j = 0; j < this.bots.length; j++) {
        if (i === j) continue;
        const other = this.bots[j];
        if (!other.alive) continue;
        const isEnemy = mode === GameMode.DEATHMATCH || other.team !== bot.team;
        if (!isEnemy) continue;
        const d = bot.position.distanceTo(other.position);
        if (d < diffCfg.visionRange) {
          this.targetChest.set(other.position.x, this.computeBotChestY(other), other.position.z);
          this.targetHead.set(
            other.position.x,
            this.computeBotHeadCenterY(other),
            other.position.z,
          );
          const seeChest = Math3D.hasLineOfSight(this.eyePos, this.targetChest, map.colliders);
          const seeHead =
            seeChest || Math3D.hasLineOfSight(this.eyePos, this.targetHead, map.colliders);
          if (seeHead) {
            if (d < bestScore) {
              bestScore = d;
              bestDist = d;
              bestTargetIsPlayer = false;
              bestTargetBot = other;
              bestTargetExposedHeadOnly = !seeChest;
            }
          }
        }
      }

      const hasTarget = bestTargetIsPlayer || bestTargetBot !== null;
      bot.holdingMelee =
        isKnifeMode ||
        (hasTarget && (bestDist <= 2.35 || (bot.reloadTimer > 0 && bestDist <= 3.3)));

      const aiObjective = supplyDrops.getBestAiObjective(
        bot.position,
        bot.health,
        isKnifeMode,
      );
      const prioritizeSupplyGoal =
        aiObjective !== null &&
        ((bot.health < 66 &&
          aiObjective.type === 'loot' &&
          aiObjective.item.kind === LootKind.MEDKIT) ||
          !hasTarget);

      // 2. Movement & Combat
      let moving = false;
      const sliding = bot.slideTimer > 0;
      const wepMoveMult = bot.holdingMelee
        ? GameConstants.MELEES[bot.meleeId].moveSpeedMult
        : GameConstants.WEAPONS[bot.weapon].moveSpeedMult;

      if (sliding) {
        bot.slideTimer -= dt;
        const slideT = Math.max(0, bot.slideTimer / 0.48);
        const slideSpeed = Math3D.lerp(4.2, 10.6, slideT * slideT) * diffCfg.moveSpeedMult;
        bot.position.x += bot.slideDir.x * slideSpeed * dt;
        bot.position.z += bot.slideDir.z * slideSpeed * dt;

        if (hasTarget) {
          const tx = bestTargetIsPlayer ? playerEyePos.x : bestTargetBot!.position.x;
          const tz = bestTargetIsPlayer ? playerEyePos.z : bestTargetBot!.position.z;
          const desiredYaw = Math.atan2(tx - bot.position.x, tz - bot.position.z);
          bot.yaw = Math3D.lerpAngle(bot.yaw, desiredYaw, Math.min(1, dt * diffCfg.turnSpeed));
        }
      } else if (
        hasTarget &&
        !prioritizeSupplyGoal &&
        (bot.holdingMelee || (bot.takingCoverTimer <= 0 && bot.reloadTimer <= 0))
      ) {
        const targetPos = bestTargetIsPlayer ? playerEyePos : bestTargetBot!.position;
        const targetVel = bestTargetIsPlayer ? playerVelocity : bestTargetBot!.velocity;

        bot.lastKnownEnemyPos = targetPos.clone();
        bot.alertTimer = diffCfg.memoryDuration;

        if (bot.holdingMelee) {
          bot.camperSpotTimer = 0;
          const meleeCfg = GameConstants.MELEES[bot.meleeId];
          const desiredYaw = Math.atan2(
            targetPos.x - bot.position.x,
            targetPos.z - bot.position.z,
          );
          bot.yaw = Math3D.lerpAngle(
            bot.yaw,
            desiredYaw,
            Math.min(1, dt * diffCfg.turnSpeed * 1.15),
          );

          const fwdX = Math.sin(bot.yaw);
          const fwdZ = Math.cos(bot.yaw);
          const rightX = Math.cos(bot.yaw);
          const rightZ = -Math.sin(bot.yaw);
          const weave = bestDist > 2.6 ? 0.42 : 0.2;
          let moveX = fwdX + rightX * bot.strafeDir * weave;
          let moveZ = fwdZ + rightZ * bot.strafeDir * weave;
          const mLen = Math.max(1e-4, Math.hypot(moveX, moveZ));
          moveX /= mLen;
          moveZ /= mLen;

          if (bestDist > meleeCfg.reach * 0.72) {
            const [sx, sz] = this.steerAroundObstacles(
              bot.position,
              moveX,
              moveZ,
              map.colliders,
            );
            const rushSpeed = 5.15 * wepMoveMult * diffCfg.moveSpeedMult;
            bot.position.x += sx * rushSpeed * dt;
            bot.position.z += sz * rushSpeed * dt;
            moving = true;
          }

          if (
            bestDist >= 4.0 &&
            bestDist <= 10.5 &&
            bot.slideCooldown <= 0 &&
            Math.random() < diffCfg.slideChance * dt * 0.55
          ) {
            this.startTacticalSlide(bot, targetPos);
          }

          bot.reactionTimer -= dt;
          if (
            bestDist <= meleeCfg.reach + 0.12 &&
            bot.fireCooldown <= 0 &&
            bot.reactionTimer <= 0
          ) {
            bot.meleeSwingTimer = 0.34;
            bot.fireCooldown = meleeCfg.cooldown * 1.15;
            const distToPlayer = bot.position.distanceTo(playerEyePos);
            if (distToPlayer < 22) {
              sound.playMeleeSwing(bot.meleeId, false);
            }
            if (bestDist <= meleeCfg.reach + 0.08) {
              const meleeDmg = Math.max(
                18,
                Math.round(meleeCfg.damage * (0.48 + diffCfg.hitAccuracyMult * 0.24)),
              );
              if (bestTargetIsPlayer) {
                onDamagePlayer(meleeDmg, bot, false);
              } else if (bestTargetBot) {
                const killed = this.damageBot(
                  bestTargetBot,
                  meleeDmg,
                  bot.position,
                  BotDeathStyle.NORMAL,
                  bot.id,
                );
                if (distToPlayer < 22) sound.playMeleeHit(bot.meleeId, 'flesh');
                if (killed) {
                  bot.kills += 1;
                  sound.playDeathGroan(bestTargetBot.position.distanceTo(playerEyePos));
                  onBotKilledBot(bot, bestTargetBot, false);
                }
              }
            }
          }
        } else {
          const isAnchoredCamper =
            bot.camperSpotTimer > 0 &&
            (bot.aiRole === BotAiRole.CAMPER ||
              (rank >= diffRank(BotDifficulty.HARD) && bot.aiRole === BotAiRole.DEFENDER));
          if (!isAnchoredCamper) {
            bot.camperSpotTimer = 0;
          }

          const leadTime = (bestDist / 56) * diffCfg.leadTarget;
          this.leadPos.set(
            targetPos.x + targetVel.x * leadTime,
            targetPos.y,
            targetPos.z + targetVel.z * leadTime,
          );
          const desiredYaw = Math.atan2(
            this.leadPos.x - bot.position.x,
            this.leadPos.z - bot.position.z,
          );
          bot.yaw = Math3D.lerpAngle(bot.yaw, desiredYaw, Math.min(1, dt * diffCfg.turnSpeed));

          if (isAnchoredCamper) {
            const microStrafe =
              rank >= diffRank(BotDifficulty.HARD) && bot.burstPauseTimer > 0 ? 0.25 : 0;
            if (microStrafe > 0) {
              const rightX = Math.cos(bot.yaw);
              const rightZ = -Math.sin(bot.yaw);
              const sp = 2.0 * wepMoveMult * diffCfg.moveSpeedMult;
              bot.position.x += rightX * bot.strafeDir * sp * dt;
              bot.position.z += rightZ * bot.strafeDir * sp * dt;
              moving = true;
            }
            if (bot.burstPauseTimer > 0) {
              bot.crouchTimer = Math.max(bot.crouchTimer, 0.35);
            } else if (bestTargetExposedHeadOnly && bot.crouchTimer > 0) {
              bot.crouchTimer = 0;
            }
          } else {
            const baseWeaponDist =
              bot.weapon === WeaponId.AWP
                ? 22
                : bot.weapon === WeaponId.SHOTGUN
                  ? 6.2
                  : bot.weapon === WeaponId.MP5 || bot.weapon === WeaponId.P90
                    ? 8.0
                    : bot.weapon === WeaponId.DEAGLE
                      ? 11.5
                      : 13.5;
            const roleMult =
              bot.aiRole === BotAiRole.CAMPER
                ? 1.25
                : bot.aiRole === BotAiRole.RUSHER
                  ? 0.72
                  : 1.0;
            const desiredDist = baseWeaponDist * roleMult;

            const fwdX = Math.sin(bot.yaw);
            const fwdZ = Math.cos(bot.yaw);
            const rightX = Math.cos(bot.yaw);
            const rightZ = -Math.sin(bot.yaw);
            const fwdWeight =
              bestDist > desiredDist + 3.2
                ? 0.68
                : bestDist < desiredDist - 2.8
                  ? -0.52
                  : bot.aiRole === BotAiRole.CAMPER
                    ? 0
                    : 0.08;
            const strafeWeight = bot.aiRole === BotAiRole.CAMPER ? 0.35 : 0.85;
            let moveX = fwdX * fwdWeight + rightX * bot.strafeDir * strafeWeight;
            let moveZ = fwdZ * fwdWeight + rightZ * bot.strafeDir * strafeWeight;
            const mLen = Math.max(1e-4, Math.hypot(moveX, moveZ));
            moveX /= mLen;
            moveZ /= mLen;

            const [sx, sz] = this.steerAroundObstacles(
              bot.position,
              moveX,
              moveZ,
              map.colliders,
            );
            const combatSpeed =
              (bot.crouchTimer > 0 ? 2.6 : 4.15) * wepMoveMult * diffCfg.moveSpeedMult;
            bot.position.x += sx * combatSpeed * dt;
            bot.position.z += sz * combatSpeed * dt;
            moving = true;

            const crouchProb =
              bot.aiRole === BotAiRole.CAMPER
                ? diffCfg.crouchPeekChance * 1.4
                : diffCfg.crouchPeekChance;
            if (bot.crouchTimer <= 0 && Math.random() < crouchProb * dt * 0.65) {
              bot.crouchTimer = 0.8 + Math.random() * 0.75;
            }
            const isRushGun =
              bot.aiRole === BotAiRole.RUSHER ||
              bot.weapon === WeaponId.MP5 ||
              bot.weapon === WeaponId.P90 ||
              bot.weapon === WeaponId.SHOTGUN;
            if (
              isRushGun &&
              bestDist >= 6.5 &&
              bestDist <= 16 &&
              bot.slideCooldown <= 0 &&
              Math.random() < diffCfg.slideChance * dt * 0.45
            ) {
              this.startTacticalSlide(bot, targetPos);
            }
          }

          bot.reactionTimer -= dt;
          if (
            bot.fireCooldown <= 0 &&
            bot.reactionTimer <= 0 &&
            bot.burstPauseTimer <= 0 &&
            bot.ammoInMag > 0
          ) {
            this.fireBotPhysicalShot(
              bot,
              map,
              bestDist,
              bestTargetIsPlayer,
              bestTargetBot,
              bestTargetExposedHeadOnly,
              playerBasePos,
              playerEyePos,
              playerEyeHeight,
              playerYaw,
              vfx,
              sound,
              onDamagePlayer,
              onBotKilledBot,
            );
          }
        }
      } else {
        bot.reactionTimer = diffCfg.reactionTime;
        const activeThreat = this.findRelevantThreat(bot);

        let cautiousPreAim = false;
        if (activeThreat) {
          const distToKillzone = bot.position.distanceTo(activeThreat.victimPos);
          const distToAttacker = bot.position.distanceTo(activeThreat.attackerPos);
          const cautionDist =
            this.difficulty === BotDifficulty.VETERAN
              ? 26
              : this.difficulty === BotDifficulty.HARD
                ? 21
                : this.difficulty === BotDifficulty.NORMAL
                  ? 15
                  : 0;
          if (distToAttacker < cautionDist || distToKillzone < 12) {
            bot.preAimPos = activeThreat.attackerPos;
            cautiousPreAim = true;
          } else {
            bot.preAimPos = null;
          }

          if (
            this.difficulty === BotDifficulty.VETERAN &&
            activeThreat.dangerCount >= 2 &&
            (bot.aiRole === BotAiRole.FLANKER || bot.aiRole === BotAiRole.RUSHER) &&
            bot.counterFlankTarget === null &&
            bot.takingCoverTimer <= 0 &&
            aiObjective === null
          ) {
            bot.counterFlankTarget = this.computeCounterFlankPoint(bot, activeThreat, map);
            bot.counterFlankTimer = 7.5;
          }
        } else {
          bot.preAimPos = null;
        }

        let goal: Vec3;
        if (aiObjective) {
          goal = aiObjective.position;
        } else if (bot.takingCoverTimer > 0 && map.coverPoints.length > 0) {
          goal = this.pickTacticalCoverPoint(
            bot,
            map,
            bot.lastKnownEnemyPos ?? playerEyePos,
          );
        } else if (bot.counterFlankTarget) {
          goal = bot.counterFlankTarget;
        } else if (bot.alertTimer > 0 && bot.lastKnownEnemyPos) {
          const lastPos = bot.lastKnownEnemyPos;
          if (
            bot.aiRole === BotAiRole.FLANKER ||
            (rank >= diffRank(BotDifficulty.HARD) && bot.personalAmbushHits >= 2)
          ) {
            const toDx = lastPos.x - bot.position.x;
            const toDz = lastPos.z - bot.position.z;
            const toLen = Math.max(1e-4, Math.hypot(toDx, toDz));
            const px = (-toDz / toLen) * bot.strafeDir * 7.2;
            const pz = (toDx / toLen) * bot.strafeDir * 7.2;
            this.flankGoal.set(
              Math3D.clamp(lastPos.x + px, map.worldBounds.minX + 2, map.worldBounds.maxX - 2),
              lastPos.y,
              Math3D.clamp(lastPos.z + pz, map.worldBounds.minZ + 2, map.worldBounds.maxZ - 2),
            );
            goal = this.flankGoal;
          } else {
            goal = lastPos;
          }
        } else {
          goal = bot.targetWaypoint;
        }

        const dx = goal.x - bot.position.x;
        const dz = goal.z - bot.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 1.35) {
          if (aiObjective) {
            moving = false;
          } else if (bot.counterFlankTarget && goal === bot.counterFlankTarget) {
            if (activeThreat) {
              bot.lastKnownEnemyPos = activeThreat.attackerPos.clone();
              bot.alertTimer = diffCfg.memoryDuration * 1.15;
            }
            bot.counterFlankTarget = null;
            bot.counterFlankTimer = 0;
          } else {
            const wantsCamp = this.shouldStartCamping(bot);
            if (wantsCamp && bot.camperSpotTimer <= 0) {
              const anchor = this.findNearestCampAnchor(bot.position);
              const holdBase =
                this.difficulty === BotDifficulty.EASY
                  ? 1.8
                  : this.difficulty === BotDifficulty.NORMAL
                    ? 3.8
                    : this.difficulty === BotDifficulty.HARD
                      ? 5.6
                      : 7.2;
              bot.camperSpotTimer = holdBase + Math.random() * 2.5;
              bot.campKillsHere = 0;
              if (anchor) {
                bot.campLookYaw = anchor.primaryYaw;
                bot.campSecondaryYaw = anchor.secondaryYaw;
              } else {
                bot.campLookYaw = Math.atan2(-bot.position.x, -bot.position.z);
                bot.campSecondaryYaw = bot.campLookYaw + 0.55;
              }
              if (rank >= diffRank(BotDifficulty.NORMAL)) {
                bot.crouchTimer = Math.max(bot.crouchTimer, bot.camperSpotTimer * 0.72);
              }
            } else if (bot.camperSpotTimer > 0) {
              moving = false;
              const sweepT = (Math.sin(bot.campSweepPhase * 0.85) + 1) * 0.5;
              const desiredWatchYaw =
                bot.preAimPos && rank >= diffRank(BotDifficulty.HARD)
                  ? Math.atan2(
                      bot.preAimPos.x - bot.position.x,
                      bot.preAimPos.z - bot.position.z,
                    )
                  : Math3D.lerpAngle(bot.campLookYaw, bot.campSecondaryYaw, sweepT);
              bot.yaw = Math3D.lerpAngle(
                bot.yaw,
                desiredWatchYaw,
                Math.min(1, dt * diffCfg.turnSpeed * 0.48),
              );
              if (rank >= diffRank(BotDifficulty.HARD) && bot.campSweepPhase % 3.2 < 0.25) {
                bot.crouchTimer = Math.max(bot.crouchTimer, 1.4);
              }
            } else {
              if (
                bot.alertTimer > 0 &&
                bot.lastKnownEnemyPos &&
                goal === bot.lastKnownEnemyPos
              ) {
                bot.alertTimer = 0;
                bot.lastKnownEnemyPos = null;
              }
              bot.targetWaypoint = this.pickSmartWaypoint(bot, map);
            }
          }
        } else {
          const dirX = dx / dist;
          const dirZ = dz / dist;
          const [sx, sz] = this.steerAroundObstacles(
            bot.position,
            dirX,
            dirZ,
            map.colliders,
          );

          const lookTarget =
            cautiousPreAim && rank >= diffRank(BotDifficulty.NORMAL) && bot.preAimPos
              ? bot.preAimPos
              : bot.alertTimer > 0 && bot.lastKnownEnemyPos && dist < 12
                ? bot.lastKnownEnemyPos
                : null;
          const desiredYaw =
            lookTarget && rank >= diffRank(BotDifficulty.HARD)
              ? Math.atan2(lookTarget.x - bot.position.x, lookTarget.z - bot.position.z)
              : Math.atan2(sx, sz);
          bot.yaw = Math3D.lerpAngle(
            bot.yaw,
            desiredYaw,
            Math.min(1, dt * diffCfg.turnSpeed * 0.78),
          );

          if (
            cautiousPreAim &&
            activeThreat &&
            rank >= diffRank(BotDifficulty.HARD) &&
            dist < 11
          ) {
            if (
              this.difficulty === BotDifficulty.VETERAN &&
              bot.slideCooldown <= 0 &&
              Math.random() < 0.25 * dt * 2
            ) {
              this.startTacticalSlide(bot, activeThreat.attackerPos);
            } else if (bot.crouchTimer <= 0 && Math.random() < 0.45 * dt * 2) {
              bot.crouchTimer = 0.75;
            }
          }

          const baseSpeed =
            bot.takingCoverTimer > 0
              ? 5.6
              : cautiousPreAim && rank >= diffRank(BotDifficulty.HARD)
                ? 3.65
                : aiObjective
                  ? 5.2
                  : bot.alertTimer > 0
                    ? 5.0
                    : 4.4;
          const speed = baseSpeed * wepMoveMult * diffCfg.moveSpeedMult;
          bot.position.x += sx * speed * dt;
          bot.position.z += sz * speed * dt;
          moving = true;
        }

        bot.stuckTimer += dt;
        if (bot.stuckTimer >= 0.85) {
          const movedSq = bot.position.distanceToSquared(bot.lastCheckPos);
          if (movedSq < 0.25 && moving) {
            bot.targetWaypoint = this.pickSmartWaypoint(bot, map);
            bot.alertTimer = 0;
            bot.lastKnownEnemyPos = null;
            bot.counterFlankTarget = null;
            bot.strafeDir *= -1;
          }
          bot.lastCheckPos.copyFrom(bot.position);
          bot.stuckTimer = 0;
        }
      }

      const bodyH = sliding ? 1.05 : bot.crouchTimer > 0 ? 1.32 : 1.8;
      const groundY = Math3D.resolveCircleMovement(
        bot.position,
        0.45,
        bodyH,
        map.colliders,
        map.worldBounds,
      );
      bot.position.y = groundY;

      if (dt > 0.001) {
        const vx = (bot.position.x - bot.prevPosition.x) / dt;
        const vz = (bot.position.z - bot.prevPosition.z) / dt;
        bot.velocity.x = Math3D.damp(bot.velocity.x, vx, 10, dt);
        bot.velocity.z = Math3D.damp(bot.velocity.z, vz, 10, dt);
      }

      bot.badgeVisible =
        (mode === GameMode.TDM || mode === GameMode.KNIVES) && bot.team === playerTeam
          ? true
          : bot.position.distanceTo(playerEyePos) < 58;

      const targetCrouch = bot.crouchTimer > 0 && !sliding ? 1 : 0;
      bot.crouchAmount = Math3D.damp(bot.crouchAmount, targetCrouch, 12, dt);

      const speedScale = bot.takingCoverTimer > 0 ? 1.25 : hasTarget ? 0.94 : 1.06;
      bot.walkWeight = Math3D.damp(bot.walkWeight, moving && !sliding ? 1 : 0, 12, dt);
      if (bot.walkWeight > 0.01 && !sliding) {
        bot.walkPhase += dt * 10.2 * speedScale;
      }
    }
  }

  private fireBotPhysicalShot(
    bot: BotAgent,
    map: MapBuildResult,
    bestDist: number,
    bestTargetIsPlayer: boolean,
    bestTargetBot: BotAgent | null,
    targetExposedHeadOnly: boolean,
    playerBasePos: Vec3,
    playerEyePos: Vec3,
    playerEyeHeight: number,
    playerYaw: number,
    vfx: VFXManager,
    sound: SoundEngine,
    onDamagePlayer: (dmg: number, attacker: BotAgent, headshot: boolean) => void,
    onBotKilledBot: (killer: BotAgent, victim: BotAgent, headshot: boolean) => void,
  ): void {
    const diffCfg = GameConstants.BOT_DIFFICULTY_CONFIGS[this.difficulty];
    const wepCfg = GameConstants.WEAPONS[bot.weapon];
    const interval =
      bot.weapon === WeaponId.AWP
        ? 1.48
        : bot.weapon === WeaponId.SHOTGUN
          ? 0.92
          : bot.weapon === WeaponId.DEAGLE
            ? 0.46
            : bot.weapon === WeaponId.P90
              ? 0.1
              : bot.weapon === WeaponId.MP5
                ? 0.12
                : bot.weapon === WeaponId.AK47 || bot.weapon === WeaponId.AK47_MYTHIC
                  ? 0.22
                  : 0.19;
    bot.fireCooldown = interval + Math.random() * 0.08;
    bot.ammoInMag -= 1;
    bot.burstRemaining -= 1;
    if (
      bot.burstRemaining <= 0 &&
      bot.weapon !== WeaponId.AWP &&
      bot.weapon !== WeaponId.SHOTGUN &&
      bot.weapon !== WeaponId.DEAGLE
    ) {
      bot.burstPauseTimer = 0.26 + (1 - diffCfg.hitAccuracyMult * 0.4) * 0.25;
    }

    bot.flashTimer = 0.05;
    const barrelLocalX = -0.08;
    const barrelLocalY = bot.slideTimer > 0 ? 0.86 : 1.29 - bot.crouchAmount * 0.26;
    const barrelLocalZ = 0.9;
    this.muzzleWorld.set(
      bot.position.x + barrelLocalX * Math.cos(bot.yaw) + barrelLocalZ * Math.sin(bot.yaw),
      bot.position.y + barrelLocalY,
      bot.position.z - barrelLocalX * Math.sin(bot.yaw) + barrelLocalZ * Math.cos(bot.yaw),
    );

    const aimY = bestTargetIsPlayer
      ? targetExposedHeadOnly
        ? playerEyePos.y - 0.01
        : playerBasePos.y + Math.max(0.32, playerEyeHeight * 0.78)
      : targetExposedHeadOnly
        ? this.computeBotHeadCenterY(bestTargetBot!)
        : this.computeBotChestY(bestTargetBot!);

    this.tmpFwd.set(
      this.leadPos.x - this.muzzleWorld.x,
      aimY - this.muzzleWorld.y,
      this.leadPos.z - this.muzzleWorld.z,
    );
    const dirLen = Math.max(1e-4, this.tmpFwd.length());
    this.tmpFwd.x /= dirLen;
    this.tmpFwd.y /= dirLen;
    this.tmpFwd.z /= dirLen;

    this.tmpRight.set(this.tmpFwd.z, 0, -this.tmpFwd.x);
    if (this.tmpRight.lengthSq() < 1e-4) this.tmpRight.set(1, 0, 0);
    else this.tmpRight.normalize();

    this.tmpUp
      .set(
        this.tmpRight.y * this.tmpFwd.z - this.tmpRight.z * this.tmpFwd.y,
        this.tmpRight.z * this.tmpFwd.x - this.tmpRight.x * this.tmpFwd.z,
        this.tmpRight.x * this.tmpFwd.y - this.tmpRight.y * this.tmpFwd.x,
      )
      .normalize();

    const weaponSpreadRad =
      bot.weapon === WeaponId.AWP
        ? 0.012
        : bot.weapon === WeaponId.DEAGLE
          ? 0.02
          : bot.weapon === WeaponId.M4A1
            ? 0.024
            : bot.weapon === WeaponId.AK47 || bot.weapon === WeaponId.AK47_MYTHIC
              ? 0.028
              : bot.weapon === WeaponId.MP5 || bot.weapon === WeaponId.P90
                ? 0.032
                : 0.068;
    const crouchStability = bot.crouchAmount > 0.5 ? 0.76 : 1.0;
    const angularSpread = weaponSpreadRad * diffCfg.aimSpreadMult * crouchStability;
    const pelletCount = bot.weapon === WeaponId.SHOTGUN ? 5 : 1;

    const distToPlayer = bot.position.distanceTo(playerEyePos);
    if (distToPlayer < 36) {
      vfx.spawnMuzzleFlash(this.muzzleWorld, this.tmpFwd, false);
    }
    sound.playBotShot(bot.weapon, distToPlayer);

    const baseDmgPerHit =
      bot.weapon === WeaponId.AWP
        ? 36
        : bot.weapon === WeaponId.SHOTGUN
          ? bestDist < 12
            ? 9
            : 3
          : bot.weapon === WeaponId.DEAGLE
            ? 20
            : bot.weapon === WeaponId.AK47 || bot.weapon === WeaponId.AK47_MYTHIC
              ? 14
              : bot.weapon === WeaponId.M4A1
                ? 12
                : 9;

    let playerTotalDmg = 0;
    let playerAnyHead = false;
    let botTotalDmg = 0;
    let botAnyHead = false;

    for (let p = 0; p < pelletCount; p++) {
      const spreadX = (Math.random() - 0.5) * 2 * angularSpread;
      const spreadY = (Math.random() - 0.5) * 2 * angularSpread;
      this.rayDir
        .set(
          this.tmpFwd.x + this.tmpRight.x * spreadX + this.tmpUp.x * spreadY,
          this.tmpFwd.y + this.tmpRight.y * spreadX + this.tmpUp.y * spreadY,
          this.tmpFwd.z + this.tmpRight.z * spreadX + this.tmpUp.z * spreadY,
        )
        .normalize();

      const hitMapDist = Math3D.raycastWorld(
        this.muzzleWorld.x,
        this.muzzleWorld.y,
        this.muzzleWorld.z,
        this.rayDir.x,
        this.rayDir.y,
        this.rayDir.z,
        0.05,
        wepCfg.range,
        map.colliders,
        this.tmpHitNormal,
      );
      const effectiveMaxDist = hitMapDist > 0 ? hitMapDist : wepCfg.range;

      if (bestTargetIsPlayer) {
        const playerHit = this.raycastPlayerHitbox(
          this.muzzleWorld.x,
          this.muzzleWorld.y,
          this.muzzleWorld.z,
          this.rayDir.x,
          this.rayDir.y,
          this.rayDir.z,
          0.05,
          effectiveMaxDist,
          playerBasePos,
          playerEyeHeight,
          playerYaw,
        );
        if (playerHit) {
          this.shotEnd.set(
            this.muzzleWorld.x + this.rayDir.x * playerHit.distance,
            this.muzzleWorld.y + this.rayDir.y * playerHit.distance,
            this.muzzleWorld.z + this.rayDir.z * playerHit.distance,
          );
          if (p === 0 || p % 2 === 0) {
            vfx.spawnTracer(this.muzzleWorld, this.shotEnd, TracerStyle.ENEMY);
          }
          playerTotalDmg += baseDmgPerHit * (playerHit.isHeadshot ? 1.35 : 1);
          if (playerHit.isHeadshot) playerAnyHead = true;
        } else if (hitMapDist > 0) {
          this.shotEnd.set(
            this.muzzleWorld.x + this.rayDir.x * hitMapDist,
            this.muzzleWorld.y + this.rayDir.y * hitMapDist,
            this.muzzleWorld.z + this.rayDir.z * hitMapDist,
          );
          if (p === 0 || p % 2 === 0) {
            vfx.spawnTracer(this.muzzleWorld, this.shotEnd, TracerStyle.ENEMY);
          }
          if (p === 0 && distToPlayer < 32) {
            vfx.spawnImpact(this.shotEnd, this.tmpHitNormal, false);
          }
        } else {
          this.shotEnd.set(
            this.muzzleWorld.x + this.rayDir.x * 50,
            this.muzzleWorld.y + this.rayDir.y * 50,
            this.muzzleWorld.z + this.rayDir.z * 50,
          );
          if (p === 0) vfx.spawnTracer(this.muzzleWorld, this.shotEnd, TracerStyle.ENEMY);
        }
      } else if (bestTargetBot) {
        const bHit = this.raycastSingleBot(
          bestTargetBot,
          this.muzzleWorld.x,
          this.muzzleWorld.y,
          this.muzzleWorld.z,
          this.rayDir.x,
          this.rayDir.y,
          this.rayDir.z,
          0.05,
          effectiveMaxDist,
        );
        if (bHit) {
          if (p === 0 || p % 2 === 0) {
            vfx.spawnTracer(this.muzzleWorld, bHit.point, TracerStyle.ENEMY);
          }
          if (p === 0 && distToPlayer < 32) {
            vfx.spawnImpact(bHit.point, bHit.normal, true);
          }
          botTotalDmg += baseDmgPerHit * (bHit.isHeadshot ? 1.45 : 1);
          if (bHit.isHeadshot) botAnyHead = true;
        } else if (hitMapDist > 0) {
          this.shotEnd.set(
            this.muzzleWorld.x + this.rayDir.x * hitMapDist,
            this.muzzleWorld.y + this.rayDir.y * hitMapDist,
            this.muzzleWorld.z + this.rayDir.z * hitMapDist,
          );
          if (p === 0) {
            vfx.spawnTracer(this.muzzleWorld, this.shotEnd, TracerStyle.ENEMY);
            if (distToPlayer < 32) vfx.spawnImpact(this.shotEnd, this.tmpHitNormal, false);
          }
        } else {
          this.shotEnd.set(
            this.muzzleWorld.x + this.rayDir.x * 50,
            this.muzzleWorld.y + this.rayDir.y * 50,
            this.muzzleWorld.z + this.rayDir.z * 50,
          );
          if (p === 0) vfx.spawnTracer(this.muzzleWorld, this.shotEnd, TracerStyle.ENEMY);
        }
      }
    }

    if (playerTotalDmg > 0) {
      onDamagePlayer(playerTotalDmg, bot, playerAnyHead);
    } else if (botTotalDmg > 0 && bestTargetBot && bestTargetBot.alive) {
      const killed = this.damageBot(
        bestTargetBot,
        botTotalDmg,
        bot.position,
        BotDeathStyle.NORMAL,
        bot.id,
      );
      if (killed) {
        bot.kills += 1;
        if (bot.camperSpotTimer > 0) {
          bot.campKillsHere += 1;
          const relocateCap = this.difficulty === BotDifficulty.VETERAN ? 1 : 2;
          if (bot.campKillsHere >= relocateCap) {
            bot.camperSpotTimer = 0;
            bot.campKillsHere = 0;
            bot.targetWaypoint = this.pickSmartWaypoint(bot, map);
          }
        }
        sound.playDeathGroan(bestTargetBot.position.distanceTo(playerEyePos));
        onBotKilledBot(bot, bestTargetBot, botAnyHead);
      }
    }
  }

  private shouldStartCamping(bot: BotAgent): boolean {
    if (bot.aiRole === BotAiRole.CAMPER) {
      switch (this.difficulty) {
        case BotDifficulty.EASY:
          return Math.random() < 0.28;
        case BotDifficulty.NORMAL:
          return Math.random() < 0.72;
        case BotDifficulty.HARD:
          return Math.random() < 0.86;
        case BotDifficulty.VETERAN:
          return Math.random() < 0.92;
      }
    }
    if (bot.aiRole === BotAiRole.DEFENDER) {
      if (this.difficulty === BotDifficulty.HARD) return Math.random() < 0.35;
      if (this.difficulty === BotDifficulty.VETERAN) return Math.random() < 0.45;
      return false;
    }
    return false;
  }

  private findNearestCampAnchor(pos: Vec3): CampAnchor | null {
    let best: CampAnchor | null = null;
    let bestDist = 4.5 * 4.5;
    for (const a of this.campAnchors) {
      const d = a.pos.distanceToSquared(pos);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
    return best;
  }

  private findRelevantThreat(bot: BotAgent): ThreatZone | null {
    if (this.difficulty === BotDifficulty.EASY) return null;
    if (this.difficulty === BotDifficulty.NORMAL) {
      const p = bot.personalAmbushPos;
      if (p && bot.personalAmbushHits >= 2 && this.elapsedClock - bot.personalAmbushTime < 20) {
        return {
          attackerPos: p,
          victimPos: bot.position,
          threatenedTeam: bot.team,
          attackerId: 'personal',
          dangerCount: bot.personalAmbushHits,
          lastSeenTime: bot.personalAmbushTime,
        };
      }
      return null;
    }

    const minDanger = this.difficulty === BotDifficulty.VETERAN ? 1 : 2;
    let best: ThreatZone | null = null;
    let bestScore = -1;
    for (const z of this.threatZones) {
      if (z.threatenedTeam !== bot.team) continue;
      if (z.dangerCount < minDanger) continue;
      const recency = Math.max(0, 1 - (this.elapsedClock - z.lastSeenTime) / 35);
      const score = z.dangerCount * 2.5 + recency * 3;
      if (score > bestScore) {
        bestScore = score;
        best = z;
      }
    }
    if (best) return best;

    const p = bot.personalAmbushPos;
    if (
      p &&
      bot.personalAmbushHits >= minDanger &&
      this.elapsedClock - bot.personalAmbushTime < 26
    ) {
      return {
        attackerPos: p,
        victimPos: bot.position,
        threatenedTeam: bot.team,
        attackerId: 'personal',
        dangerCount: bot.personalAmbushHits,
        lastSeenTime: bot.personalAmbushTime,
      };
    }
    return null;
  }

  private computeCounterFlankPoint(
    bot: BotAgent,
    threat: ThreatZone,
    map: MapBuildResult,
  ): Vec3 {
    const dx = threat.attackerPos.x - bot.position.x;
    const dz = threat.attackerPos.z - bot.position.z;
    const len = Math.max(1e-4, Math.hypot(dx, dz));
    const side = Math.random() < 0.5 ? 1 : -1;
    const perpX = (-dz / len) * side;
    const perpZ = (dx / len) * side;
    const candidate = new Vec3(
      Math3D.clamp(
        threat.attackerPos.x + perpX * 10.5 - (dx / len) * 4,
        map.worldBounds.minX + 2.5,
        map.worldBounds.maxX - 2.5,
      ),
      0,
      Math3D.clamp(
        threat.attackerPos.z + perpZ * 10.5 - (dz / len) * 4,
        map.worldBounds.minZ + 2.5,
        map.worldBounds.maxZ - 2.5,
      ),
    );
    candidate.y = Math3D.sampleSurfaceHeight(candidate.x, candidate.z, map.colliders, 4);
    Math3D.resolveCircleMovement(candidate, 0.45, 1.8, map.colliders, map.worldBounds);
    return candidate;
  }

  private angleDiff(a: number, b: number): number {
    let diff = ((b - a + Math.PI) % (2 * Math.PI)) - Math.PI;
    if (diff < -Math.PI) diff += 2 * Math.PI;
    return diff;
  }

  private startTacticalSlide(bot: BotAgent, threatPos: Vec3): void {
    const toThreatX = threatPos.x - bot.position.x;
    const toThreatZ = threatPos.z - bot.position.z;
    const len = Math.max(1e-4, Math.hypot(toThreatX, toThreatZ));
    const perpX = -toThreatZ / len;
    const perpZ = toThreatX / len;
    const rushBias =
      bot.holdingMelee ||
      bot.weapon === WeaponId.MP5 ||
      bot.weapon === WeaponId.P90 ||
      bot.weapon === WeaponId.SHOTGUN
        ? 0.45
        : -0.15;
    bot.slideDir
      .set(
        perpX * bot.strafeDir + (toThreatX / len) * rushBias,
        0,
        perpZ * bot.strafeDir + (toThreatZ / len) * rushBias,
      )
      .normalize();
    bot.slideTimer = 0.48;
    bot.slideCooldown = 2.8 + Math.random() * 1.4;
    bot.crouchTimer = 0;
  }

  private steerAroundObstacles(
    pos: Vec3,
    dirX: number,
    dirZ: number,
    colliders: ColliderBox[],
  ): [number, number] {
    const probeDist = 2.2;
    this.probeFrom.set(pos.x, pos.y + 0.92, pos.z);
    this.probeTo.set(pos.x + dirX * probeDist, pos.y + 0.92, pos.z + dirZ * probeDist);
    if (Math3D.hasLineOfSight(this.probeFrom, this.probeTo, colliders)) {
      return [dirX, dirZ];
    }
    const angles = [0.74, -0.74, 1.38, -1.38];
    for (const ang of angles) {
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      const rx = dirX * c - dirZ * s;
      const rz = dirX * s + dirZ * c;
      this.probeTo.set(pos.x + rx * probeDist, pos.y + 0.92, pos.z + rz * probeDist);
      if (Math3D.hasLineOfSight(this.probeFrom, this.probeTo, colliders)) {
        return [rx, rz];
      }
    }
    return [-dirZ, dirX];
  }

  private pickSmartWaypoint(bot: BotAgent, map: MapBuildResult): Vec3 {
    const threat = this.findRelevantThreat(bot);
    const rank = diffRank(this.difficulty);

    if (
      (bot.aiRole === BotAiRole.CAMPER ||
        (rank >= diffRank(BotDifficulty.HARD) && bot.aiRole === BotAiRole.DEFENDER)) &&
      this.campAnchors.length > 0 &&
      Math.random() < (bot.aiRole === BotAiRole.CAMPER ? 0.8 : 0.45)
    ) {
      let bestAnchor: CampAnchor | null = null;
      let bestScore = -Infinity;
      const prefersLong =
        bot.weapon === WeaponId.AWP ||
        bot.weapon === WeaponId.AK47 ||
        bot.weapon === WeaponId.M4A1 ||
        bot.weapon === WeaponId.AK47_MYTHIC;

      for (const a of this.campAnchors) {
        if (a.pos.distanceToSquared(bot.position) < 6) continue;
        let score = a.sightScore + Math.random() * 2.5;
        if (prefersLong && (a.avgSightRange > 14 || a.isElevated)) score += 3.0;
        if (!prefersLong && a.avgSightRange < 15) score += 2.2;
        if (a.hasNearbyCover) score += 1.8;

        if (threat) {
          const attackerEye = new Vec3(
            threat.attackerPos.x,
            threat.attackerPos.y + 1.4,
            threat.attackerPos.z,
          );
          const anchorEye = new Vec3(a.pos.x, a.pos.y + 1.3, a.pos.z);
          if (
            Math3D.hasLineOfSight(anchorEye, attackerEye, map.colliders) &&
            a.pos.distanceTo(threat.victimPos) < 8
          ) {
            score -= 12;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestAnchor = a;
        }
      }
      if (bestAnchor) {
        return bestAnchor.pos.clone();
      }
    }

    const candidates = map.waypoints.filter((w) => w.distanceToSquared(bot.position) > 9);
    const pool = candidates.length > 0 ? candidates : map.waypoints;

    if (!threat || this.difficulty === BotDifficulty.EASY) {
      return pool[Math.floor(Math.random() * pool.length)].clone();
    }

    let chosen = pool[0];
    let bestScore = -Infinity;
    const attackerEye = new Vec3(
      threat.attackerPos.x,
      threat.attackerPos.y + 1.45,
      threat.attackerPos.z,
    );
    for (const wp of pool) {
      let score = Math.random() * 6;
      const distToKillzone = wp.distanceTo(threat.victimPos);
      if (distToKillzone < 8) {
        const wpEye = new Vec3(wp.x, wp.y + 1.45, wp.z);
        if (Math3D.hasLineOfSight(wpEye, attackerEye, map.colliders)) {
          score -= this.difficulty === BotDifficulty.NORMAL ? 7 : 18;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        chosen = wp;
      }
    }
    return chosen.clone();
  }

  private pickTacticalCoverPoint(
    bot: BotAgent,
    map: MapBuildResult,
    threatPos: Vec3,
  ): Vec3 {
    const coverPoints = map.coverPoints;
    let best = coverPoints[0];
    let bestScore = Infinity;
    const threatEye = new Vec3(threatPos.x, threatPos.y + 1.4, threatPos.z);
    const coverEye = new Vec3();

    for (let i = 0; i < coverPoints.length; i++) {
      const c = coverPoints[i];
      let score = bot.position.distanceTo(c) - threatPos.distanceTo(c) * 0.45;
      if (this.difficulty !== BotDifficulty.EASY) {
        coverEye.set(c.x, c.y + 1.15, c.z);
        const breaksLos = !Math3D.hasLineOfSight(coverEye, threatEye, map.colliders);
        if (breaksLos) score -= 14;
      }
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  private respawnBot(
    bot: BotAgent,
    map: MapBuildResult,
    playerPos: Vec3,
    mode: GameMode,
  ): void {
    const pool =
      bot.team === Team.BLUE
        ? map.blueSpawns
        : bot.team === Team.RED
          ? map.redSpawns
          : map.ffaSpawns;
    let chosen = pool[0];
    let bestDist = -1;
    for (const s of pool) {
      const d = s.distanceToSquared(playerPos);
      if (d > bestDist) {
        bestDist = d;
        chosen = s;
      }
    }
    bot.position.copyFrom(chosen);
    bot.position.x += (Math.random() - 0.5) * 1.1;
    bot.position.z += (Math.random() - 0.5) * 1.1;
    const groundY = Math3D.resolveCircleMovement(
      bot.position,
      0.45,
      1.8,
      map.colliders,
      map.worldBounds,
    );
    bot.position.y = groundY;

    bot.prevPosition.copyFrom(bot.position);
    bot.velocity.set(0, 0, 0);
    bot.lastCheckPos.copyFrom(bot.position);
    bot.health = bot.maxHealth;
    bot.ammoInMag = GameConstants.WEAPONS[bot.weapon].magSize;
    bot.reloadTimer = 0;
    bot.holdingMelee = mode === GameMode.KNIVES;
    bot.meleeSwingTimer = 0;
    bot.alive = true;
    bot.takingCoverTimer = 0;
    bot.camperSpotTimer = 0;
    bot.campKillsHere = 0;
    bot.counterFlankTarget = null;
    bot.counterFlankTimer = 0;
    bot.preAimPos = null;
    bot.alertTimer = 0;
    bot.lastKnownEnemyPos = null;
    bot.crouchAmount = 0;
    bot.crouchTimer = 0;
    bot.slideTimer = 0;
    bot.slideCooldown = 0;
    bot.stuckTimer = 0;
    bot.deathElapsed = 0;
    bot.deathStyle = BotDeathStyle.NORMAL;
    bot.crystalStage = 0;
    bot.walkWeight = 0;
    bot.targetWaypoint = this.pickSmartWaypoint(bot, map);
    bot.badgeRevision++;
  }

  clear(): void {
    this.bots.length = 0;
    this.threatZones.length = 0;
    this.campAnchors.length = 0;
  }
}

export { MeleeId };
