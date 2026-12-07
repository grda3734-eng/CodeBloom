import { SoundEngine } from '../audio/soundEngine';
import { GameConstants } from '../model/gameConstants';
import {
  BotDifficulty,
  GameMode,
  GamePhase,
  type GameSettings,
  GraphicsQuality,
  type HitmarkerEvent,
  HudControlId,
  type HudControlPlacement,
  type HudLayoutConfig,
  type HudSnapshot,
  type KillFeedEntry,
  LootKind,
  MapId,
  MeleeId,
  type RadarEntity,
  type ScoreboardEntry,
  SkinId,
  Team,
  type UiBannerEvent,
  WeaponId,
} from '../model/gameModels';
import { type BotAgent, BotDeathStyle, BotManager } from './botManager';
import { type MapBuildResult, MapBuilder } from './mapData';
import { Math3D, Vec3 } from './math3d';
import { type GroundLootItem, type SupplyCrate, SupplyDropManager } from './supplyDropManager';
import { TracerStyle, VFXManager } from './vfxManager';

export interface LobbyUiState {
  lobbyViewMode: 'main' | 'loadout';
  activeLobbySlot: 0 | 1;
  loadoutWeapons: [WeaponId, WeaponId];
  selectedWeapon: WeaponId;
  selectedMelee: MeleeId;
  lobbyShowcaseMode: 'gun' | 'melee';
  selectedSkin: SkinId;
  selectedMap: MapId;
  selectedMode: GameMode;
}

export interface VictoryUiState {
  victory: boolean;
  snapshot: HudSnapshot;
}

export interface ViewModelAnimState {
  visible: boolean;
  slot: number;
  weaponId: WeaponId;
  meleeId: MeleeId;
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  magVisible: boolean;
  magX: number;
  magY: number;
  magZ: number;
  magRotX: number;
  magRotY: number;
  magRotZ: number;
  chargingHandleZ: number;
  leftHandX: number;
  leftHandY: number;
  leftHandZ: number;
  shellVisible: boolean;
  shellX: number;
  shellY: number;
  shellZ: number;
  shellRotX: number;
}

export interface WeaponMountSpec {
  hipOffset: Vec3;
  adsOffset: Vec3;
  muzzleLocal: Vec3;
  ejectLocal: Vec3;
  magRestPos: Vec3;
  chargingRestZ: number;
  chargingHandOffset: Vec3;
  leftHandRestPos: Vec3;
  rightGripPos: Vec3;
  idleRot: Vec3;
}

interface WeaponAmmoState {
  mag: number;
  reserve: number;
}

const SETTINGS_STORAGE_KEY = 'strikezone_settings_v1';
const HUD_LAYOUT_STORAGE_KEY = 'strikezone_hud_layout_v1';
const LOADOUT_STORAGE_KEY = 'strikezone_loadout_v1';

export const WEAPON_MOUNTS: Record<WeaponId, WeaponMountSpec> = {
  [WeaponId.M4A1]: {
    hipOffset: new Vec3(0.2, -0.185, -0.44),
    adsOffset: new Vec3(0, -0.074, -0.25),
    muzzleLocal: new Vec3(0, 0.01, -0.71),
    ejectLocal: new Vec3(0.034, 0.016, -0.02),
    magRestPos: new Vec3(0, -0.045, -0.082),
    chargingRestZ: 0.132,
    chargingHandOffset: new Vec3(-0.045, 0.036, 0.145),
    leftHandRestPos: new Vec3(-0.022, -0.036, -0.22),
    rightGripPos: new Vec3(0.01, -0.058, 0.088),
    idleRot: new Vec3(),
  },
  [WeaponId.AK47]: {
    hipOffset: new Vec3(0.2, -0.185, -0.44),
    adsOffset: new Vec3(0, -0.068, -0.24),
    muzzleLocal: new Vec3(0, 0.006, -0.68),
    ejectLocal: new Vec3(0.032, 0.018, -0.015),
    magRestPos: new Vec3(0, -0.042, -0.085),
    chargingRestZ: -0.025,
    chargingHandOffset: new Vec3(0.042, 0.022, -0.015),
    leftHandRestPos: new Vec3(-0.022, -0.036, -0.22),
    rightGripPos: new Vec3(0.01, -0.058, 0.088),
    idleRot: new Vec3(),
  },
  [WeaponId.AK47_MYTHIC]: {
    hipOffset: new Vec3(0.2, -0.185, -0.44),
    adsOffset: new Vec3(0, -0.069, -0.24),
    muzzleLocal: new Vec3(0, 0.005, -0.71),
    ejectLocal: new Vec3(0.032, 0.018, -0.015),
    magRestPos: new Vec3(0, -0.044, -0.085),
    chargingRestZ: -0.03,
    chargingHandOffset: new Vec3(0.044, 0.022, -0.015),
    leftHandRestPos: new Vec3(-0.022, -0.036, -0.22),
    rightGripPos: new Vec3(0.01, -0.058, 0.088),
    idleRot: new Vec3(),
  },
  [WeaponId.P90]: {
    hipOffset: new Vec3(0.19, -0.18, -0.42),
    adsOffset: new Vec3(0, -0.095, -0.21),
    muzzleLocal: new Vec3(0, 0.026, -0.44),
    ejectLocal: new Vec3(0.01, -0.055, 0.1),
    magRestPos: new Vec3(0, 0.052, 0.08),
    chargingRestZ: -0.14,
    chargingHandOffset: new Vec3(-0.045, 0.034, -0.13),
    leftHandRestPos: new Vec3(-0.022, -0.046, -0.17),
    rightGripPos: new Vec3(0.01, -0.058, 0.015),
    idleRot: new Vec3(),
  },
  [WeaponId.SHOTGUN]: {
    hipOffset: new Vec3(0.2, -0.19, -0.45),
    adsOffset: new Vec3(0, -0.056, -0.26),
    muzzleLocal: new Vec3(0, 0.018, -0.64),
    ejectLocal: new Vec3(0.035, 0.016, -0.02),
    magRestPos: new Vec3(-0.03, 0.006, 0),
    chargingRestZ: -0.32,
    chargingHandOffset: new Vec3(-0.022, -0.036, -0.31),
    leftHandRestPos: new Vec3(-0.022, -0.036, -0.31),
    rightGripPos: new Vec3(0.01, -0.058, 0.1),
    idleRot: new Vec3(),
  },
  [WeaponId.AWP]: {
    hipOffset: new Vec3(0.21, -0.19, -0.43),
    adsOffset: new Vec3(0, -0.086, -0.18),
    muzzleLocal: new Vec3(0, 0.024, -0.8),
    ejectLocal: new Vec3(0.035, 0.028, 0),
    magRestPos: new Vec3(0, -0.05, -0.065),
    chargingRestZ: 0.06,
    chargingHandOffset: new Vec3(0.048, 0.025, 0.07),
    leftHandRestPos: new Vec3(-0.022, -0.034, -0.21),
    rightGripPos: new Vec3(0.01, -0.058, 0.13),
    idleRot: new Vec3(),
  },
  [WeaponId.DEAGLE]: {
    hipOffset: new Vec3(0.17, -0.17, -0.42),
    adsOffset: new Vec3(0, -0.052, -0.29),
    muzzleLocal: new Vec3(0, 0.028, -0.17),
    ejectLocal: new Vec3(0.024, 0.036, -0.02),
    magRestPos: new Vec3(0, -0.066, 0.058),
    chargingRestZ: 0,
    chargingHandOffset: new Vec3(-0.028, 0.036, 0.025),
    leftHandRestPos: new Vec3(-0.018, -0.068, 0.036),
    rightGripPos: new Vec3(0.01, -0.054, 0.042),
    idleRot: new Vec3(),
  },
  [WeaponId.MP5]: {
    hipOffset: new Vec3(0.195, -0.18, -0.43),
    adsOffset: new Vec3(0, -0.074, -0.21),
    muzzleLocal: new Vec3(0, 0.008, -0.45),
    ejectLocal: new Vec3(0.03, 0.016, -0.02),
    magRestPos: new Vec3(0, -0.045, -0.072),
    chargingRestZ: -0.2,
    chargingHandOffset: new Vec3(-0.04, 0.038, -0.18),
    leftHandRestPos: new Vec3(-0.022, -0.036, -0.17),
    rightGripPos: new Vec3(0.01, -0.058, 0.068),
    idleRot: new Vec3(),
  },
};

export const MELEE_MOUNTS: Record<MeleeId, WeaponMountSpec> = {
  [MeleeId.KNIFE]: {
    hipOffset: new Vec3(0.2, -0.155, -0.42),
    adsOffset: new Vec3(0.2, -0.155, -0.42),
    muzzleLocal: new Vec3(0, 0, -0.35),
    ejectLocal: new Vec3(),
    magRestPos: new Vec3(),
    chargingRestZ: 0,
    chargingHandOffset: new Vec3(),
    leftHandRestPos: new Vec3(-0.22, -0.06, -0.11),
    rightGripPos: new Vec3(0.014, -0.03, 0.01),
    idleRot: new Vec3(0.24, 0.36, 0.38),
  },
  [MeleeId.WRENCH]: {
    hipOffset: new Vec3(0.23, -0.175, -0.44),
    adsOffset: new Vec3(0.23, -0.175, -0.44),
    muzzleLocal: new Vec3(0, 0, -0.35),
    ejectLocal: new Vec3(),
    magRestPos: new Vec3(),
    chargingRestZ: 0,
    chargingHandOffset: new Vec3(),
    leftHandRestPos: new Vec3(-0.24, -0.085, -0.14),
    rightGripPos: new Vec3(0.018, -0.036, 0.09),
    idleRot: new Vec3(0.92, -0.14, 0.16),
  },
  [MeleeId.KATANA]: {
    hipOffset: new Vec3(0.19, -0.17, -0.45),
    adsOffset: new Vec3(0.19, -0.17, -0.45),
    muzzleLocal: new Vec3(0, 0, -0.35),
    ejectLocal: new Vec3(),
    magRestPos: new Vec3(),
    chargingRestZ: 0,
    chargingHandOffset: new Vec3(),
    leftHandRestPos: new Vec3(-0.018, -0.048, 0.085),
    rightGripPos: new Vec3(0.015, -0.025, 0),
    idleRot: new Vec3(0.58, 0.52, -0.48),
  },
};

export const MEDKIT_HIP_OFFSET = new Vec3(0, -0.21, -0.44);

function createChannel<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: (): T => value,
    set: (next: T): void => {
      if (Object.is(value, next)) return;
      value = next;
      listeners.forEach((cb) => cb());
    },
    subscribe: (cb: () => void): (() => void) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
}

function readStorage(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, val: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, val);
  } catch {
    // Ignore storage quota/security errors
  }
}

export class GameEngine {
  readonly sound = new SoundEngine();
  readonly botManager = new BotManager();
  readonly supplyDrops = new SupplyDropManager();
  readonly vfx = new VFXManager();

  currentMap: MapBuildResult | null = null;
  mapRevision = 0;

  private readonly phaseChannel = createChannel<GamePhase>(GamePhase.LOBBY);
  private readonly hudChannel = createChannel<HudSnapshot>(this.createEmptyHudSnapshot());
  private readonly lobbyChannel = createChannel<LobbyUiState>({
    lobbyViewMode: 'main',
    activeLobbySlot: 0,
    loadoutWeapons: [WeaponId.M4A1, WeaponId.AWP],
    selectedWeapon: WeaponId.M4A1,
    selectedMelee: MeleeId.KNIFE,
    lobbyShowcaseMode: 'gun',
    selectedSkin: SkinId.MATTE_BLACK,
    selectedMap: MapId.NUKETOWN,
    selectedMode: GameMode.TDM,
  });
  private readonly settingsChannel = createChannel<GameSettings>(this.loadSavedSettings());
  private readonly hudLayoutChannel = createChannel<HudLayoutConfig>(this.loadSavedHudLayout());
  private readonly mutedChannel = createChannel<boolean>(false);
  private readonly scoreboardChannel = createChannel<boolean>(false);
  private readonly hitmarkerChannel = createChannel<HitmarkerEvent | null>(null);
  private readonly bannerChannel = createChannel<UiBannerEvent | null>(null);
  private readonly damageFlashChannel = createChannel<number>(0);
  private readonly victoryChannel = createChannel<VictoryUiState | null>(null);

  // Core match & loadout state
  gamePhase: GamePhase = GamePhase.LOBBY;
  private savedLoadoutWeapons: [WeaponId, WeaponId] = [WeaponId.M4A1, WeaponId.AWP];
  loadoutWeapons: [WeaponId, WeaponId] = [WeaponId.M4A1, WeaponId.AWP];
  activeLobbySlot: 0 | 1 = 0;
  selectedWeapon: WeaponId = WeaponId.M4A1;
  selectedMelee: MeleeId = MeleeId.KNIFE;
  lobbyShowcaseMode: 'gun' | 'melee' = 'gun';
  selectedSkin: SkinId = SkinId.MATTE_BLACK;
  selectedMap: MapId = MapId.NUKETOWN;
  selectedMode: GameMode = GameMode.TDM;
  lobbyViewMode: 'main' | 'loadout' = 'main';

  // Camera & Lobby showcase transforms
  readonly cameraPos = new Vec3(22, 7.5, 0);
  cameraPitch = 0;
  cameraYaw = 0;
  cameraRoll = 0;
  cameraFov = 72;

  lobbyOrbitAngle = 0;
  lobbyIdleTime = 0;
  lobbyDragYaw = 0.14;
  lobbyAnchorYaw = 0.14;
  lobbyWeaponSpinY = 0;
  lobbyWeaponBobY = 0;
  playerShotSeq = 0;
  playerReloading = false;
  playerReloadProgress = 0;

  viewModelState: ViewModelAnimState = {
    visible: false,
    slot: 0,
    weaponId: WeaponId.M4A1,
    meleeId: MeleeId.KNIFE,
    posX: 0.2,
    posY: -0.185,
    posZ: -0.44,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    magVisible: true,
    magX: 0,
    magY: 0,
    magZ: 0,
    magRotX: 0,
    magRotY: 0,
    magRotZ: 0,
    chargingHandleZ: 0,
    leftHandX: -0.022,
    leftHandY: -0.036,
    leftHandZ: -0.22,
    shellVisible: false,
    shellX: 0,
    shellY: 0,
    shellZ: 0,
    shellRotX: 0,
  };

  // Player physics state
  private readonly playerPos = new Vec3();
  private readonly prevPlayerPos = new Vec3();
  private readonly playerVelocity = new Vec3();
  private readonly airVel = new Vec3();
  private playerVelY = 0;
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private jumpTakeoffSpring = 0;
  private isCrouching = false;
  private slideTimer = 0;
  private slideCooldown = 0;
  private readonly slideDir = new Vec3(0, 0, -1);
  private currentEyeHeight = GameConstants.PLAYER_EYE_HEIGHT;
  private yaw = 0;
  private pitch = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private cameraShake = 0;
  private lookSwayX = 0;
  private lookSwayY = 0;

  private playerHealth = 100;
  private readonly playerMaxHealth = 100;
  private playerAlive = true;
  private playerRespawnTimer = 0;
  private playerKills = 0;
  private playerDeaths = 0;
  private readonly playerName = 'YOU (GHOST)';

  private activeSlot = 0;
  private prevSlotBeforeMedkit = 0;
  private activeWeapon: WeaponId = WeaponId.M4A1;
  private readonly ammoState = new Map<WeaponId, WeaponAmmoState>();
  private medkitCount = 0;
  private isHealing = false;
  private healTimer = 0;
  private nearbyCrate: SupplyCrate | null = null;
  private nearbyLoot: GroundLootItem | null = null;

  private fireCooldown = 0;
  private isReloading = false;
  private reloadTimer = 0;
  private shotgunReloadStage = 0;
  private shotgunStageTimer = 0;
  private shotgunStageDuration = 0.24;
  private shotgunInterruptToFire = false;
  private isSwapping = false;
  private swapTimer = 0;
  private readonly swapDuration = 0.68;
  private swapTargetSlot = 0;
  private swapSwitched = false;
  private meleeAttackTimer = 0;
  private meleeAttackDuration = 0.3;
  private meleeAttackHeavy = false;
  private meleeHitEvaluated = false;
  private isAds = false;
  private autoAdsHoldTimer = 0;
  private adsBlend = 0;
  private weaponKickZ = 0;
  private weaponKickRotX = 0;
  private walkBobTime = 0;
  private walkWeight = 0;
  private sprintBlend = 0;
  private isCurrentlySprinting = false;
  private lastStepSin = 0;
  private landingDip = 0;
  idleBreathTime = 0;
  private playerStamina = 1;
  private breathCooldown = 0;
  private postSprintBreaths = 0;
  private heartbeatTimer = 0;
  private deathElapsed = 0;
  private deathStartEye = GameConstants.PLAYER_EYE_HEIGHT;
  private deathRollDir = 1;

  // Dynamic Muzzle Light
  readonly muzzleLightPos = new Vec3();
  muzzleLightIntensity = 0;
  muzzleLightMythic = false;

  // Match tracking
  private blueScore = 0;
  private redScore = 0;
  private timeRemaining = GameConstants.MATCH_DURATION_SECONDS;
  private killFeed: KillFeedEntry[] = [];
  private killFeedSeq = 1;
  private eventSeq = 1;

  // Input state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private firingHeld = false;
  private fireJustPressed = false;
  private fireJustReleased = false;
  private sniperAimPendingFire = false;

  // FPS & HUD throttle
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private hudThrottle = 0;

  // Reusable scratch vectors
  private readonly tmpForward = new Vec3();
  private readonly tmpRight = new Vec3();
  private readonly tmpUp = new Vec3(0, 1, 0);
  private readonly tmpTarget = new Vec3();
  private readonly tmpRayDir = new Vec3();
  private readonly tmpMuzzlePos = new Vec3();
  private readonly tmpEjectPos = new Vec3();
  private readonly tmpMapNormal = new Vec3();
  private readonly tmpMagGrab = new Vec3();

  constructor() {
    for (const id of GameConstants.WEAPON_ORDER) {
      const cfg = GameConstants.WEAPONS[id];
      this.ammoState.set(id, { mag: cfg.magSize, reserve: cfg.reserveAmmo });
    }
    this.loadSavedLoadoutState();
    this.botManager.setDifficulty(this.settingsChannel.get().botDifficulty);
    this.loadMapInternal(this.selectedMap);
    this.publishLobbyUi();
    this.emitHud();
  }

  // ==================== SUBSCRIPTIONS & SNAPSHOTS ====================

  readonly getPhase = () => this.phaseChannel.get();
  readonly subscribePhase = (cb: () => void) => this.phaseChannel.subscribe(cb);

  readonly getHudSnapshot = () => this.hudChannel.get();
  readonly subscribeHud = (cb: () => void) => this.hudChannel.subscribe(cb);

  readonly getLobbyUiState = () => this.lobbyChannel.get();
  readonly subscribeLobby = (cb: () => void) => this.lobbyChannel.subscribe(cb);

  readonly getSettings = () => this.settingsChannel.get();
  readonly subscribeSettings = (cb: () => void) => this.settingsChannel.subscribe(cb);

  readonly getHudLayout = () => this.hudLayoutChannel.get();
  readonly subscribeHudLayout = (cb: () => void) => this.hudLayoutChannel.subscribe(cb);

  readonly isMuted = () => this.mutedChannel.get();
  readonly subscribeMuted = (cb: () => void) => this.mutedChannel.subscribe(cb);

  readonly isScoreboardVisible = () => this.scoreboardChannel.get();
  readonly subscribeScoreboard = (cb: () => void) => this.scoreboardChannel.subscribe(cb);

  readonly getHitmarkerEvent = () => this.hitmarkerChannel.get();
  readonly subscribeHitmarker = (cb: () => void) => this.hitmarkerChannel.subscribe(cb);

  readonly getBannerEvent = () => this.bannerChannel.get();
  readonly subscribeBanner = (cb: () => void) => this.bannerChannel.subscribe(cb);

  readonly getDamageFlashCount = () => this.damageFlashChannel.get();
  readonly subscribeDamageFlash = (cb: () => void) => this.damageFlashChannel.subscribe(cb);

  readonly getVictoryState = () => this.victoryChannel.get();
  readonly subscribeVictory = (cb: () => void) => this.victoryChannel.subscribe(cb);

  getPlayerBasePos(): Vec3 {
    return this.playerPos;
  }

  // ==================== LOBBY & LOADOUT CONTROLS ====================

  setLobbySlot(slot: number): void {
    this.activeLobbySlot = slot === 1 ? 1 : 0;
    this.lobbyShowcaseMode = 'gun';
    this.selectedWeapon =
      this.activeLobbySlot === 0 ? this.loadoutWeapons[0] : this.loadoutWeapons[1];
    this.saveLoadoutState();
    this.publishLobbyUi();
  }

  setLoadoutWeapon(weaponId: WeaponId, slot: number = this.activeLobbySlot): void {
    const targetSlot: 0 | 1 = slot === 1 ? 1 : 0;
    const currentFirst = this.loadoutWeapons[0];
    const currentSecond = this.loadoutWeapons[1];
    this.loadoutWeapons =
      targetSlot === 0
        ? currentSecond === weaponId
          ? [weaponId, currentFirst]
          : [weaponId, currentSecond]
        : currentFirst === weaponId
          ? [currentSecond, weaponId]
          : [currentFirst, weaponId];
    this.savedLoadoutWeapons = [this.loadoutWeapons[0], this.loadoutWeapons[1]];
    this.selectedWeapon = weaponId;
    this.lobbyShowcaseMode = 'gun';
    this.activeWeapon =
      this.activeLobbySlot === 0 ? this.loadoutWeapons[0] : this.loadoutWeapons[1];
    if (this.gamePhase !== GamePhase.LOBBY) {
      this.switchToSlotInternal(targetSlot, true);
    }
    this.saveLoadoutState();
    this.publishLobbyUi();
    this.emitHud();
  }

  setMelee(meleeId: MeleeId): void {
    this.selectedMelee = meleeId;
    this.lobbyShowcaseMode = 'melee';
    if (this.gamePhase !== GamePhase.LOBBY && this.activeSlot === 2) {
      this.switchToSlotInternal(2, true);
    }
    this.saveLoadoutState();
    this.publishLobbyUi();
    this.emitHud();
  }

  setSkin(skinId: SkinId): void {
    this.selectedSkin = skinId;
    this.saveLoadoutState();
    this.publishLobbyUi();
  }

  setMap(mapId: MapId): void {
    if (this.selectedMap !== mapId || !this.currentMap) {
      this.selectedMap = mapId;
      this.loadMapInternal(mapId);
    }
    this.saveLoadoutState();
    this.publishLobbyUi();
    this.emitHud();
  }

  setMode(mode: GameMode): void {
    this.selectedMode = mode;
    this.saveLoadoutState();
    this.publishLobbyUi();
    this.emitHud();
  }

  setLobbyViewMode(mode: 'main' | 'loadout'): void {
    this.lobbyViewMode = mode === 'loadout' ? 'loadout' : 'main';
    this.lobbyDragYaw = this.lobbyViewMode === 'main' ? 0.14 : 0;
    this.lobbyAnchorYaw = this.lobbyDragYaw;
    this.lobbyWeaponSpinY = 0;
    this.publishLobbyUi();
  }

  addLobbyDragYaw(dx: number): void {
    if (this.gamePhase !== GamePhase.LOBBY) return;
    this.lobbyDragYaw += dx * 0.0085;
  }

  toggleMute(): boolean {
    const nowMuted = this.sound.toggleMute();
    this.mutedChannel.set(nowMuted);
    this.saveLoadoutState();
    return nowMuted;
  }

  toggleScoreboard(visible?: boolean): void {
    const next = visible !== undefined ? visible : !this.scoreboardChannel.get();
    this.scoreboardChannel.set(next);
  }

  // ==================== MATCH LIFECYCLE ====================

  deployMatch(): void {
    const map = this.currentMap;
    if (!map) return;
    this.sound.unlock();
    this.sound.start();
    this.sound.playDeploy();

    this.gamePhase = GamePhase.PLAYING;
    this.phaseChannel.set(GamePhase.PLAYING);
    this.scoreboardChannel.set(false);
    this.victoryChannel.set(null);

    this.blueScore = 0;
    this.redScore = 0;
    this.playerKills = 0;
    this.playerDeaths = 0;
    this.timeRemaining = GameConstants.MATCH_DURATION_SECONDS;
    this.killFeed = [];
    this.vfx.clear();
    this.supplyDrops.reset();

    for (const id of GameConstants.WEAPON_ORDER) {
      const cfg = GameConstants.WEAPONS[id];
      this.ammoState.set(id, { mag: cfg.magSize, reserve: cfg.reserveAmmo });
    }
    this.medkitCount = 0;
    this.isHealing = false;
    this.healTimer = 0;
    this.autoAdsHoldTimer = 0;
    this.nearbyCrate = null;
    this.nearbyLoot = null;
    this.isSwapping = false;
    this.isReloading = false;
    this.shotgunReloadStage = 0;
    this.shotgunStageTimer = 0;
    this.shotgunInterruptToFire = false;
    this.meleeAttackTimer = 0;
    this.meleeHitEvaluated = false;
    this.fireJustPressed = false;
    this.fireJustReleased = false;
    this.sniperAimPendingFire = false;
    this.loadoutWeapons = [this.savedLoadoutWeapons[0], this.savedLoadoutWeapons[1]];
    this.activeWeapon = this.loadoutWeapons[0];

    if (this.selectedMode === GameMode.KNIVES) {
      this.prevSlotBeforeMedkit = 2;
      this.switchToSlotInternal(2, true);
    } else {
      this.prevSlotBeforeMedkit = 0;
      this.switchToSlotInternal(0, true);
    }

    this.spawnPlayer(map);
    this.botManager.spawnMatchBots(
      this.selectedMode,
      map,
      this.settingsChannel.get().botDifficulty,
    );
    this.updateViewModelState(0);
    this.emitHud();
  }

  pauseGame(): void {
    if (this.gamePhase !== GamePhase.PLAYING) return;
    this.gamePhase = GamePhase.PAUSED;
    this.isAds = false;
    this.autoAdsHoldTimer = 0;
    this.firingHeld = false;
    this.fireJustPressed = false;
    this.fireJustReleased = false;
    this.sniperAimPendingFire = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.phaseChannel.set(GamePhase.PAUSED);
    this.emitHud();
  }

  resumeGame(): void {
    if (this.gamePhase !== GamePhase.PAUSED) return;
    this.gamePhase = GamePhase.PLAYING;
    this.phaseChannel.set(GamePhase.PLAYING);
  }

  returnToLobby(): void {
    this.gamePhase = GamePhase.LOBBY;
    this.lobbyViewMode = 'main';
    this.lobbyDragYaw = 0.14;
    this.lobbyAnchorYaw = this.lobbyDragYaw;
    this.lobbyWeaponSpinY = 0;
    this.firingHeld = false;
    this.fireJustPressed = false;
    this.fireJustReleased = false;
    this.sniperAimPendingFire = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.scoreboardChannel.set(false);
    this.victoryChannel.set(null);
    this.phaseChannel.set(GamePhase.LOBBY);

    this.botManager.clear();
    this.supplyDrops.reset();
    this.vfx.clear();
    this.medkitCount = 0;
    this.isHealing = false;
    this.healTimer = 0;
    this.isAds = false;
    this.autoAdsHoldTimer = 0;
    this.loadoutWeapons = [this.savedLoadoutWeapons[0], this.savedLoadoutWeapons[1]];
    this.selectedWeapon =
      this.activeLobbySlot === 0 ? this.loadoutWeapons[0] : this.loadoutWeapons[1];
    this.activeWeapon = this.loadoutWeapons[0];
    this.cameraFov = 72;
    this.viewModelState = { ...this.viewModelState, visible: false };
    this.publishLobbyUi();
    this.emitHud();
  }

  // ==================== PLAYER INPUT HOOKS ====================

  setTouchMove(nx: number, ny: number): void {
    this.touchMoveX = Math3D.clamp(nx, -1, 1);
    this.touchMoveY = Math3D.clamp(ny, -1, 1);
  }

  addTouchLook(dx: number, dy: number): void {
    if (this.gamePhase !== GamePhase.PLAYING || !this.playerAlive) return;
    const settings = this.settingsChannel.get();
    const effectiveAds =
      this.isAds || (settings.autoAdsOnFire && this.autoAdsHoldTimer > 0);
    const zoomScale = effectiveAds
      ? this.activeWeapon === WeaponId.AWP
        ? 0.36
        : 0.65
      : 1.0;
    const sens = settings.sensitivity * 0.001 * 1.85 * zoomScale;
    this.yaw -= dx * sens;
    this.pitch = Math3D.clamp(this.pitch - dy * sens, -1.42, 1.42);
    const swayScale = effectiveAds ? 0.25 : 1.0;
    this.lookSwayX = Math3D.clamp(
      this.lookSwayX - dx * sens * 0.12 * swayScale,
      -0.038,
      0.038,
    );
    this.lookSwayY = Math3D.clamp(
      this.lookSwayY + dy * sens * 0.1 * swayScale,
      -0.03,
      0.03,
    );
  }

  setTouchFire(active: boolean): void {
    if (active && !this.firingHeld) {
      this.fireJustPressed = true;
    } else if (!active && this.firingHeld) {
      this.fireJustReleased = true;
    }
    this.firingHeld = active;
  }

  setTouchAds(active: boolean): void {
    if (this.gamePhase !== GamePhase.PLAYING) return;
    if (this.activeSlot === 2) {
      this.isAds = false;
      if (active) this.triggerMeleeAttackInternal(true);
      return;
    }
    if (this.activeSlot === 3) {
      this.isAds = false;
      return;
    }
    if (active && !this.isReloading) this.isAds = true;
    else if (!active) this.isAds = false;
  }

  toggleTouchAds(): void {
    if (this.gamePhase !== GamePhase.PLAYING) return;
    if (this.activeSlot === 2) {
      this.isAds = false;
      this.triggerMeleeAttackInternal(true);
      return;
    }
    if (this.activeSlot === 3) {
      this.isAds = false;
      return;
    }
    this.isAds = !this.isAds;
  }

  triggerJump(): void {
    if (this.gamePhase === GamePhase.PLAYING && this.playerAlive) {
      this.jumpBufferTimer = 0.13;
    }
  }

  triggerCrouchOrSlide(): void {
    if (this.gamePhase !== GamePhase.PLAYING || !this.playerAlive) return;
    const movingForward = this.touchMoveY < -0.35;
    const sprintingOrFast = this.touchMoveY < -0.75;
    if (
      this.isGrounded &&
      this.slideTimer <= 0 &&
      this.slideCooldown <= 0 &&
      (sprintingOrFast || movingForward)
    ) {
      this.slideTimer = GameConstants.PLAYER_SLIDE_DURATION;
      this.slideCooldown = 0.72;
      this.isCrouching = false;
      this.playerStamina = Math.max(0, this.playerStamina - 0.14);
      const f = -this.touchMoveY;
      const r = this.touchMoveX;
      this.tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      this.slideDir
        .set(0, 0, 0)
        .addScaled(this.tmpForward, f)
        .addScaled(this.tmpRight, r);
      if (this.slideDir.lengthSq() < 0.01) {
        this.slideDir.copyFrom(this.tmpForward);
      } else {
        this.slideDir.normalize();
      }
      this.sound.playSlide();
      return;
    }
    this.isCrouching = !this.isCrouching;
  }

  triggerReload(): void {
    this.triggerReloadInternal();
  }

  triggerInteract(): void {
    const map = this.currentMap;
    if (!map || this.gamePhase !== GamePhase.PLAYING || !this.playerAlive) return;
    const crate = this.nearbyCrate;
    if (crate) {
      this.supplyDrops.openCrate(
        crate,
        map,
        this.selectedMode,
        this.loadoutWeapons,
        this.sound,
      );
      this.nearbyCrate = null;
      this.emitBanner('SUPPLY CRATE OPENED!', 0, true);
      this.emitHud();
      return;
    }
    const loot = this.nearbyLoot;
    if (loot) {
      this.pickupLootInternal(loot);
      this.nearbyLoot = null;
      this.emitHud();
    }
  }

  triggerHeal(): void {
    if (
      this.gamePhase !== GamePhase.PLAYING ||
      !this.playerAlive ||
      this.medkitCount <= 0 ||
      this.isHealing
    ) {
      return;
    }
    if (this.playerHealth >= this.playerMaxHealth) {
      this.emitBanner('HEALTH ALREADY FULL (100 HP)', 0, false);
      return;
    }
    if (this.activeSlot !== 3) {
      this.switchToSlotInternal(3, true);
    }
    this.isHealing = true;
    this.healTimer = GameConstants.MEDKIT_USE_DURATION;
    this.isAds = false;
    this.autoAdsHoldTimer = 0;
    this.sniperAimPendingFire = false;
    this.sound.playMedkitHeal();
    this.emitHud();
  }

  switchToSlot(slot: number, immediate = false): void {
    this.switchToSlotInternal(slot, immediate);
    this.emitHud();
  }

  // ==================== SETTINGS & HUD LAYOUT PERSISTENCE ====================

  updateSettings(patch: {
    graphicsQuality?: GraphicsQuality;
    targetFps?: number;
    sensitivity?: number;
    botDifficulty?: BotDifficulty;
    autoAdsOnFire?: boolean;
  }): void {
    const cur = this.settingsChannel.get();
    const next: GameSettings = {
      graphicsQuality: patch.graphicsQuality ?? cur.graphicsQuality,
      targetFps: patch.targetFps ?? cur.targetFps,
      sensitivity:
        patch.sensitivity !== undefined
          ? Math3D.clamp(patch.sensitivity, 1, 10)
          : cur.sensitivity,
      botDifficulty: patch.botDifficulty ?? cur.botDifficulty,
      autoAdsOnFire: patch.autoAdsOnFire ?? cur.autoAdsOnFire,
    };
    this.settingsChannel.set(next);
    if (patch.botDifficulty !== undefined) {
      this.botManager.setDifficulty(patch.botDifficulty);
    }
    this.saveSettings(next);
  }

  setHudLayout(layout: HudLayoutConfig): void {
    const sanitized = {} as HudLayoutConfig;
    for (const id of Object.values(HudControlId)) {
      const p = layout[id] ?? GameConstants.DEFAULT_HUD_LAYOUT[id];
      sanitized[id] = {
        xPct: Math3D.clamp(p.xPct, 4, 96),
        yPct: Math3D.clamp(p.yPct, 8, 95),
        scale: Math3D.clamp(p.scale, 0.65, 1.5),
      };
    }
    this.hudLayoutChannel.set(sanitized);
    this.saveHudLayout(sanitized);
  }

  resetHudLayout(): HudLayoutConfig {
    const fresh = {} as HudLayoutConfig;
    for (const id of Object.values(HudControlId)) {
      fresh[id] = { ...GameConstants.DEFAULT_HUD_LAYOUT[id] };
    }
    this.hudLayoutChannel.set(fresh);
    this.saveHudLayout(fresh);
    return fresh;
  }

  // ==================== SIMULATION STEP ====================

  stepSimulation(rawDt: number): void {
    const dt = Math3D.clamp(rawDt, 0.001, 0.05);
    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.4) {
      this.currentFps = Math.round(this.fpsFrames / Math.max(0.01, this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    if (this.gamePhase === GamePhase.LOBBY) {
      this.updateLobby(dt);
      return;
    }
    if (this.gamePhase !== GamePhase.PLAYING) {
      return;
    }

    this.timeRemaining = Math.max(0, this.timeRemaining - dt);
    if (this.timeRemaining <= 0) {
      this.finishMatchInternal();
      return;
    }

    if (!this.playerAlive) {
      this.playerVelocity.set(0, 0, 0);
      this.updatePlayerDeath(dt);
      this.playerRespawnTimer -= dt;
      if (this.playerRespawnTimer <= 0 && this.currentMap) {
        this.spawnPlayer(this.currentMap);
      }
    } else {
      this.prevPlayerPos.copyFrom(this.playerPos);
      this.updatePlayerMovement(dt);
      if (dt > 0.001) {
        this.playerVelocity.set(
          (this.playerPos.x - this.prevPlayerPos.x) / dt,
          0,
          (this.playerPos.z - this.prevPlayerPos.z) / dt,
        );
      }
      this.updateWeaponSystem(dt);
    }

    const map = this.currentMap;
    if (map) {
      this.supplyDrops.update(dt, map, this.sound, (msg) => {
        this.emitBanner(msg, 0, true);
      });

      if (this.playerAlive) {
        this.nearbyCrate = this.supplyDrops.getNearestUnopenedCrate(this.playerPos, 3.2);
        this.nearbyLoot = this.supplyDrops.getNearestLoot(this.playerPos, 2.2);

        const loot = this.nearbyLoot;
        if (loot && !this.nearbyCrate) {
          const dx = loot.position.x - this.playerPos.x;
          const dz = loot.position.z - this.playerPos.z;
          if (dx * dx + dz * dz < 1.55 * 1.55) {
            if (loot.kind === LootKind.MEDKIT && this.medkitCount < GameConstants.MAX_MEDKITS) {
              this.pickupLootInternal(loot);
              this.nearbyLoot = null;
            } else if (
              this.selectedMode !== GameMode.KNIVES &&
              loot.kind === LootKind.AMMO &&
              loot.weaponId &&
              (this.loadoutWeapons[0] === loot.weaponId ||
                this.loadoutWeapons[1] === loot.weaponId)
            ) {
              this.pickupLootInternal(loot);
              this.nearbyLoot = null;
            }
          }
        }
      } else {
        this.nearbyCrate = null;
        this.nearbyLoot = null;
      }

      const isTeamMode =
        this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
      const playerTeam = isTeamMode ? Team.BLUE : Team.FFA;
      this.tmpTarget.set(
        this.playerPos.x,
        this.playerPos.y + this.currentEyeHeight,
        this.playerPos.z,
      );
      this.botManager.update(
        dt,
        map,
        this.playerPos,
        this.tmpTarget,
        this.currentEyeHeight,
        this.yaw,
        this.playerVelocity,
        this.playerAlive,
        playerTeam,
        this.selectedMode,
        this.loadoutWeapons,
        this.supplyDrops,
        this.vfx,
        this.sound,
        (dmg, attacker, headshot) => this.applyPlayerDamage(dmg, attacker, headshot),
        (killer, victim, headshot) => this.handleBotKilledBot(killer, victim, headshot),
      );
    }

    this.vfx.update(dt, () => {
      if (this.playerAlive && this.activeSlot < 2) {
        this.sound.playCasingClink();
      }
    });
    if (this.muzzleLightIntensity > 0) {
      this.muzzleLightIntensity = Math.max(0, this.muzzleLightIntensity - dt * 14);
    }

    const nowMs = Date.now();
    if (this.killFeed.length > 0 && nowMs - this.killFeed[0].timestampMs > 6500) {
      this.killFeed = this.killFeed.filter((e) => nowMs - e.timestampMs <= 6500);
    }

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.05) {
      this.hudThrottle = 0;
      this.emitHud();
    }
  }

  // ==================== INTERNAL GAMEPLAY IMPLEMENTATION ====================

  private loadMapInternal(mapId: MapId): void {
    this.currentMap = MapBuilder.buildMap(mapId);
    this.mapRevision++;
  }

  private publishLobbyUi(): void {
    this.lobbyChannel.set({
      lobbyViewMode: this.lobbyViewMode,
      activeLobbySlot: this.activeLobbySlot,
      loadoutWeapons: [this.loadoutWeapons[0], this.loadoutWeapons[1]],
      selectedWeapon: this.selectedWeapon,
      selectedMelee: this.selectedMelee,
      lobbyShowcaseMode: this.lobbyShowcaseMode,
      selectedSkin: this.selectedSkin,
      selectedMap: this.selectedMap,
      selectedMode: this.selectedMode,
    });
  }

  private emitBanner(text: string, points: number, highlight: boolean): void {
    this.bannerChannel.set({ id: this.eventSeq++, text, points, highlight });
  }

  private emitHitmarker(headshot: boolean, killed: boolean): void {
    this.hitmarkerChannel.set({ id: this.eventSeq++, headshot, killed });
  }

  private updateLobby(dt: number): void {
    this.lobbyOrbitAngle += dt * 0.14;
    this.lobbyIdleTime += dt;
    const radius = 22;
    const camX = Math.cos(this.lobbyOrbitAngle) * radius;
    const camY = 7.5;
    const camZ = Math.sin(this.lobbyOrbitAngle) * radius;
    this.cameraPos.set(camX, camY, camZ);

    const dx = -camX;
    const dy = 2.2 - camY;
    const dz = -camZ;
    const horiz = Math.hypot(dx, dz);
    this.cameraYaw = Math.atan2(-dx, -dz);
    this.cameraPitch = Math.atan2(dy, Math.max(0.001, horiz));
    this.cameraRoll = 0;
    this.cameraFov = 72;

    this.lobbyAnchorYaw = Math3D.damp(this.lobbyAnchorYaw, this.lobbyDragYaw, 10, dt);
    if (this.lobbyViewMode === 'main') {
      this.lobbyWeaponSpinY = 0;
      this.lobbyWeaponBobY = 0;
    } else {
      this.lobbyWeaponSpinY += dt * 0.55;
      this.lobbyWeaponBobY = Math.sin(this.lobbyIdleTime * 2.1) * 0.015;
    }
  }

  private spawnPlayer(map: MapBuildResult): void {
    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
    const pool = isTeamMode ? map.blueSpawns : map.ffaSpawns;
    const spawn = pool[Math.floor(Math.random() * pool.length)];
    this.playerPos.copyFrom(spawn);
    this.prevPlayerPos.copyFrom(spawn);
    this.playerVelocity.set(0, 0, 0);
    this.airVel.set(0, 0, 0);
    this.playerVelY = 0;
    this.isGrounded = true;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.jumpTakeoffSpring = 0;
    this.isCrouching = false;
    this.slideTimer = 0;
    this.walkWeight = 0;
    this.sprintBlend = 0;
    this.adsBlend = 0;
    this.autoAdsHoldTimer = 0;
    this.isHealing = false;
    this.healTimer = 0;
    this.cameraRoll = 0;
    this.landingDip = 0;
    this.deathElapsed = 0;
    this.currentEyeHeight = GameConstants.PLAYER_EYE_HEIGHT;
    this.cameraFov = 72;
    this.playerHealth = this.playerMaxHealth;
    this.playerStamina = 1;
    this.breathCooldown = 0;
    this.postSprintBreaths = 0;
    this.heartbeatTimer = 0;
    this.muzzleLightIntensity = 0;
    this.playerAlive = true;
    this.yaw = spawn.x < 0 ? -Math.PI / 2 : Math.PI / 2;
    this.pitch = 0;
    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.lookSwayX = 0;
    this.lookSwayY = 0;
    this.cameraPos.set(
      this.playerPos.x,
      this.playerPos.y + this.currentEyeHeight,
      this.playerPos.z,
    );
    this.cameraPitch = this.pitch;
    this.cameraYaw = this.yaw;
  }

  private updatePlayerDeath(dt: number): void {
    this.deathElapsed += dt;
    const t = Math.min(1, this.deathElapsed / 0.56);
    const ease = 1 - Math.pow(1 - t, 2.5);
    const bounce =
      t > 0.7 ? Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.07 : 0;

    this.currentEyeHeight =
      Math3D.lerp(this.deathStartEye, GameConstants.PLAYER_DEATH_EYE_HEIGHT, ease) + bounce;
    this.cameraShake = Math3D.damp(this.cameraShake, 0, 10, dt);
    this.cameraPos.set(
      this.playerPos.x,
      this.playerPos.y + this.currentEyeHeight,
      this.playerPos.z,
    );
    this.cameraPitch = Math3D.clamp(this.pitch + 0.36 * ease, -1.48, 1.48);
    this.cameraYaw = this.yaw + this.deathRollDir * 0.22 * ease;
    this.cameraRoll = this.deathRollDir * 0.88 * ease;
    this.cameraFov = Math3D.damp(this.cameraFov, 72, 8, dt);

    this.viewModelState = {
      ...this.viewModelState,
      visible: true,
      posY: -0.45 * ease,
      rotX: 0.45 * ease,
      rotZ: this.deathRollDir * 0.75 * ease,
    };
  }

  private updatePlayerMovement(dt: number): void {
    const map = this.currentMap;
    if (!map) return;
    if (this.slideCooldown > 0) this.slideCooldown -= dt;
    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    const moveSpeedMult =
      this.activeSlot === 2
        ? GameConstants.MELEES[this.selectedMelee].moveSpeedMult
        : this.activeSlot === 3
          ? 1.12
          : GameConstants.WEAPONS[this.activeWeapon].moveSpeedMult;

    let sliding = this.slideTimer > 0;
    const sprinting = !sliding && !this.isCrouching && this.touchMoveY < -0.75;
    this.isCurrentlySprinting = sprinting;

    let inputF = -this.touchMoveY;
    let inputR = this.touchMoveX;
    const len = Math.hypot(inputF, inputR);
    if (len > 1) {
      inputF /= len;
      inputR /= len;
    }

    this.tmpForward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.tmpRight.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const baseSpeed = this.isCrouching
      ? GameConstants.PLAYER_CROUCH_SPEED
      : sprinting
        ? GameConstants.PLAYER_SPRINT_SPEED
        : GameConstants.PLAYER_WALK_SPEED;
    const effectiveAds =
      this.isAds ||
      (this.settingsChannel.get().autoAdsOnFire && this.autoAdsHoldTimer > 0);
    const groundSpeed = baseSpeed * moveSpeedMult * (effectiveAds ? 0.78 : 1.0);

    if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
      this.jumpBufferTimer = 0;
      this.coyoteTimer = 0;
      this.playerVelY = GameConstants.PLAYER_JUMP_VELOCITY;
      this.isGrounded = false;
      this.isCrouching = false;
      this.jumpTakeoffSpring = -0.058;
      this.playerStamina = Math.max(0, this.playerStamina - 0.1);
      this.sound.playJumpTakeoff();

      if (sliding) {
        const t = Math.max(0, this.slideTimer / GameConstants.PLAYER_SLIDE_DURATION);
        const slideSpeed = Math3D.lerp(
          GameConstants.PLAYER_WALK_SPEED * 0.9,
          GameConstants.PLAYER_SLIDE_SPEED,
          t * t,
        );
        this.airVel
          .copyFrom(this.slideDir)
          .set(this.slideDir.x * slideSpeed * 0.94, 0, this.slideDir.z * slideSpeed * 0.94);
        this.slideTimer = 0;
        sliding = false;
      } else {
        this.airVel
          .set(0, 0, 0)
          .addScaled(this.tmpForward, inputF * groundSpeed)
          .addScaled(this.tmpRight, inputR * groundSpeed);
      }
    }

    if (sliding) {
      this.slideTimer -= dt;
      const t = Math.max(0, this.slideTimer / GameConstants.PLAYER_SLIDE_DURATION);
      const slideSpeed = Math3D.lerp(
        GameConstants.PLAYER_WALK_SPEED * 0.9,
        GameConstants.PLAYER_SLIDE_SPEED,
        t * t,
      );
      this.playerPos.addScaled(this.slideDir, slideSpeed * dt);
      this.playerPos.addScaled(this.tmpRight, inputR * 2.2 * dt);
    } else if (this.isGrounded) {
      this.playerPos.addScaled(this.tmpForward, inputF * groundSpeed * dt);
      this.playerPos.addScaled(this.tmpRight, inputR * groundSpeed * dt);
      this.airVel
        .set(0, 0, 0)
        .addScaled(this.tmpForward, inputF * groundSpeed)
        .addScaled(this.tmpRight, inputR * groundSpeed);
    } else {
      const drag = Math.exp(-1.15 * dt);
      this.airVel.x *= drag;
      this.airVel.z *= drag;
      this.tmpTarget
        .set(0, 0, 0)
        .addScaled(this.tmpForward, inputF)
        .addScaled(this.tmpRight, inputR);
      if (this.tmpTarget.lengthSq() > 0.001) {
        this.tmpTarget.normalize();
        const curAirLen = this.airVel.length();
        const maxAirSpeed = Math.max(GameConstants.PLAYER_SPRINT_SPEED * 1.12, curAirLen);
        this.airVel.addScaled(this.tmpTarget, 13.5 * dt);
        const newLen = this.airVel.length();
        if (newLen > maxAirSpeed && newLen > 1e-4) {
          const s = maxAirSpeed / newLen;
          this.airVel.x *= s;
          this.airVel.y *= s;
          this.airVel.z *= s;
        }
      }
      this.playerPos.addScaled(this.airVel, dt);
    }

    const wasGrounded = this.isGrounded;
    const prevVelY = this.playerVelY;
    this.playerVelY -= GameConstants.GRAVITY * dt;
    this.playerPos.y += this.playerVelY * dt;

    const bodyH = sliding
      ? GameConstants.PLAYER_SLIDE_HEIGHT + 0.25
      : this.isCrouching
        ? GameConstants.PLAYER_CROUCH_HEIGHT + 0.25
        : GameConstants.PLAYER_EYE_HEIGHT + 0.15;
    const groundY = Math3D.resolveCircleMovement(
      this.playerPos,
      GameConstants.PLAYER_RADIUS,
      bodyH,
      map.colliders,
      map.worldBounds,
    );
    if (this.playerPos.y <= groundY) {
      this.playerPos.y = groundY;
      this.playerVelY = 0;
      this.isGrounded = true;
      this.coyoteTimer = 0.12;
      if (!wasGrounded && prevVelY < -3.0) {
        const impactSpeed = Math.abs(prevVelY);
        this.landingDip = -Math.min(0.16, impactSpeed * 0.016);
        this.sound.playLandImpact(impactSpeed);
      }
    } else {
      this.isGrounded = false;
    }

    this.landingDip = Math3D.damp(this.landingDip, 0, 12, dt);
    this.jumpTakeoffSpring = Math3D.damp(this.jumpTakeoffSpring, 0, 15, dt);

    const targetEye = sliding
      ? GameConstants.PLAYER_SLIDE_HEIGHT
      : this.isCrouching
        ? GameConstants.PLAYER_CROUCH_HEIGHT
        : GameConstants.PLAYER_EYE_HEIGHT;
    this.currentEyeHeight = Math3D.damp(this.currentEyeHeight, targetEye, 16, dt);

    this.recoilPitch = Math3D.damp(this.recoilPitch, 0, 12, dt);
    this.recoilYaw = Math3D.damp(this.recoilYaw, 0, 12, dt);
    this.cameraShake = Math3D.damp(this.cameraShake, 0, 16, dt);

    const moving = len > 0.1 && this.isGrounded && !sliding;
    this.walkWeight = Math3D.damp(this.walkWeight, moving ? 1 : 0, 11, dt);
    this.idleBreathTime += dt;

    if (sprinting && moving) {
      this.playerStamina = Math.max(0, this.playerStamina - dt * 0.2);
      if (this.playerStamina < 0.55) {
        this.postSprintBreaths = Math.max(this.postSprintBreaths, 2);
      }
    } else {
      const recoverRate = moving ? 0.14 : 0.24;
      this.playerStamina = Math.min(1, this.playerStamina + dt * recoverRate);
    }

    if (this.breathCooldown > 0) this.breathCooldown -= dt;
    if (this.breathCooldown <= 0) {
      if (this.playerStamina < 0.28 || (this.playerHealth < 35 && (sprinting || moving))) {
        this.sound.playPlayerBreath(true, 0.58);
        this.breathCooldown = 0.78;
      } else if ((sprinting && this.playerStamina < 0.72) || this.postSprintBreaths > 0) {
        this.sound.playPlayerBreath(this.playerStamina < 0.45, 0.44);
        if (!sprinting && this.postSprintBreaths > 0) this.postSprintBreaths--;
        this.breathCooldown = 0.92;
      }
    }

    if (this.playerHealth < 35 && this.playerAlive) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const urgency = (35 - this.playerHealth) / 35;
        this.sound.playLowHpHeartbeat(0.45 + urgency * 0.35);
        this.heartbeatTimer = Math3D.lerp(1.05, 0.58, urgency);
      }
    } else {
      this.heartbeatTimer = 0;
    }

    if (moving) {
      const strideFreq = sprinting ? 13.8 : this.isCrouching ? 7.6 : 10.0;
      this.walkBobTime += dt * strideFreq;
      const stepSin = Math.sin(this.walkBobTime);
      if (
        (this.lastStepSin < 0 && stepSin >= 0) ||
        (this.lastStepSin > 0 && stepSin <= 0)
      ) {
        this.sound.playFootstep(sprinting);
      }
      this.lastStepSin = stepSin;
    }

    const bobAtten = this.walkWeight * (1 - this.adsBlend * 0.82);
    const bobVertAmp = sprinting ? 0.095 : this.isCrouching ? 0.038 : 0.064;
    const bobVert = (Math.abs(Math.sin(this.walkBobTime)) - 0.5) * bobVertAmp * bobAtten;
    const bobHoriz = Math.cos(this.walkBobTime) * (sprinting ? 0.044 : 0.024) * bobAtten;
    const stepRoll = Math.sin(this.walkBobTime) * (sprinting ? 0.017 : 0.0085) * bobAtten;
    const stepPitch = Math.cos(this.walkBobTime * 2) * (sprinting ? 0.0085 : 0.004) * bobAtten;
    const strafeRoll = -inputR * 0.016 * (1 - this.adsBlend * 0.65);

    const targetRoll = sliding ? -0.075 : stepRoll + strafeRoll;
    this.cameraRoll = Math3D.damp(this.cameraRoll, targetRoll, 14, dt);

    const shakeX = (Math.random() - 0.5) * this.cameraShake;
    const shakeY = (Math.random() - 0.5) * this.cameraShake;

    this.cameraPos.set(
      this.playerPos.x + this.tmpRight.x * bobHoriz,
      this.playerPos.y +
        this.currentEyeHeight +
        this.landingDip +
        this.jumpTakeoffSpring +
        bobVert,
      this.playerPos.z + this.tmpRight.z * bobHoriz,
    );
    this.cameraPitch = Math3D.clamp(
      this.pitch + this.recoilPitch + stepPitch + shakeY,
      -1.48,
      1.48,
    );
    this.cameraYaw = this.yaw + this.recoilYaw + shakeX;
  }

  private updateWeaponSystem(dt: number): void {
    if (this.isSwapping) {
      this.swapTimer -= dt;
      const swapProgress = Math3D.clamp(1 - this.swapTimer / this.swapDuration, 0, 1);
      if (swapProgress >= 0.34 && !this.swapSwitched) {
        this.swapSwitched = true;
        this.activeSlot = this.swapTargetSlot;
        if (this.activeSlot === 0 || this.activeSlot === 1) {
          this.activeWeapon =
            this.activeSlot === 0 ? this.loadoutWeapons[0] : this.loadoutWeapons[1];
        }
        this.sound.playWeaponEquip();
      }
      if (this.swapTimer <= 0) {
        this.isSwapping = false;
        this.swapTimer = 0;
      }
    }

    if (this.fireCooldown > 0) this.fireCooldown -= dt;

    // SLOT 4: MEDKIT
    if (this.activeSlot === 3) {
      this.isAds = false;
      this.autoAdsHoldTimer = 0;
      this.sniperAimPendingFire = false;
      this.fireJustReleased = false;
      this.adsBlend = Math3D.damp(this.adsBlend, 0, 14, dt);
      this.cameraFov = Math3D.damp(this.cameraFov, 72, 12, dt);

      if (this.fireJustPressed) {
        this.fireJustPressed = false;
        if (!this.isHealing && this.medkitCount > 0 && this.playerHealth < this.playerMaxHealth) {
          this.isHealing = true;
          this.healTimer = GameConstants.MEDKIT_USE_DURATION;
          this.sound.playMedkitHeal();
        } else if (this.playerHealth >= this.playerMaxHealth) {
          this.emitBanner('HEALTH ALREADY FULL (100 HP)', 0, false);
        }
      }

      if (this.isHealing) {
        this.healTimer -= dt;
        if (this.healTimer <= 0) {
          this.isHealing = false;
          this.healTimer = 0;
          this.playerHealth = Math.min(
            this.playerMaxHealth,
            this.playerHealth + GameConstants.MEDKIT_HEAL_AMOUNT,
          );
          this.medkitCount = Math.max(0, this.medkitCount - 1);
          this.sound.playLootPickup();
          this.emitBanner(
            `RESTORED +${Math.round(GameConstants.MEDKIT_HEAL_AMOUNT)} HP`,
            0,
            true,
          );
          if (this.medkitCount <= 0) {
            const backSlot =
              this.selectedMode === GameMode.KNIVES ? 2 : this.prevSlotBeforeMedkit;
            this.switchToSlotInternal(backSlot, false);
          }
        }
      }

      this.updateViewModelState(dt);
      return;
    }

    // SLOT 3: MELEE
    if (this.activeSlot === 2) {
      this.isAds = false;
      this.autoAdsHoldTimer = 0;
      this.sniperAimPendingFire = false;
      this.adsBlend = Math3D.damp(this.adsBlend, 0, 14, dt);
      this.cameraFov = Math3D.damp(this.cameraFov, 72, 12, dt);
      this.weaponKickZ = Math3D.damp(this.weaponKickZ, 0, 16, dt);
      this.weaponKickRotX = Math3D.damp(this.weaponKickRotX, 0, 14, dt);

      const wantsLightSwing = this.fireJustPressed || this.firingHeld;
      this.fireJustPressed = false;
      this.fireJustReleased = false;
      if (
        wantsLightSwing &&
        !this.isSwapping &&
        this.fireCooldown <= 0 &&
        this.meleeAttackTimer <= 0
      ) {
        this.triggerMeleeAttackInternal(false);
      }

      if (this.meleeAttackTimer > 0) {
        this.meleeAttackTimer -= dt;
        const swingP = Math3D.clamp(
          1 - this.meleeAttackTimer / Math.max(0.01, this.meleeAttackDuration),
          0,
          1,
        );
        if (swingP >= 0.28 && !this.meleeHitEvaluated) {
          this.meleeHitEvaluated = true;
          this.evaluateMeleeHit();
        }
        if (this.meleeAttackTimer <= 0) this.meleeAttackTimer = 0;
      }

      const wantsTacSprint =
        this.isCurrentlySprinting &&
        this.walkWeight > 0.35 &&
        !this.isSwapping &&
        this.meleeAttackTimer <= 0;
      this.sprintBlend = Math3D.damp(this.sprintBlend, wantsTacSprint ? 1 : 0, 10, dt);
      this.updateViewModelState(dt);
      return;
    }

    // SLOT 1 / 2: FIREARM
    const cfg = GameConstants.WEAPONS[this.activeWeapon];
    const ammo = this.ammoState.get(this.activeWeapon)!;
    const settings = this.settingsChannel.get();

    const justPressed = this.fireJustPressed;
    const justReleased = this.fireJustReleased;
    this.fireJustPressed = false;
    this.fireJustReleased = false;

    const isSniperReleaseMode = cfg.isSniperScope && settings.autoAdsOnFire;
    if (!isSniperReleaseMode) {
      this.sniperAimPendingFire = false;
    }
    const wantsFire = isSniperReleaseMode
      ? false
      : cfg.automatic
        ? this.firingHeld
        : justPressed;

    if (this.isReloading) {
      if (this.activeWeapon === WeaponId.SHOTGUN) {
        if ((wantsFire || this.firingHeld) && ammo.mag > 0 && this.shotgunReloadStage < 3) {
          this.shotgunInterruptToFire = true;
          if (this.shotgunReloadStage === 1) {
            this.shotgunReloadStage = 3;
            this.shotgunStageDuration = 0.2;
            this.shotgunStageTimer = 0.2;
          }
        }
        this.shotgunStageTimer -= dt;
        if (this.shotgunStageTimer <= 0) {
          if (this.shotgunReloadStage === 1) {
            this.shotgunReloadStage = 2;
            this.shotgunStageDuration = 0.36;
            this.shotgunStageTimer = 0.36;
            this.sound.playShotgunShellInsert();
          } else if (this.shotgunReloadStage === 2) {
            if (ammo.mag < cfg.magSize && ammo.reserve > 0) {
              ammo.mag++;
              ammo.reserve--;
            }
            if (
              this.shotgunInterruptToFire ||
              ammo.mag >= cfg.magSize ||
              ammo.reserve <= 0
            ) {
              this.shotgunReloadStage = 3;
              this.shotgunStageDuration = 0.4;
              this.shotgunStageTimer = 0.4;
              this.sound.playShotgunPump();
            } else {
              this.shotgunStageDuration = 0.36;
              this.shotgunStageTimer = 0.36;
              this.sound.playShotgunShellInsert();
            }
          } else {
            this.isReloading = false;
            this.shotgunReloadStage = 0;
            this.shotgunStageTimer = 0;
            this.reloadTimer = 0;
            if (this.shotgunInterruptToFire && ammo.mag > 0) {
              this.shotgunInterruptToFire = false;
              this.firePlayerWeapon(false);
            }
            this.shotgunInterruptToFire = false;
          }
        }
      } else {
        this.reloadTimer -= dt;
        if (this.reloadTimer <= 0) {
          const needed = cfg.magSize - ammo.mag;
          const transfer = Math.min(needed, ammo.reserve);
          ammo.mag += transfer;
          ammo.reserve -= transfer;
          this.isReloading = false;
        }
      }
    }

    if (isSniperReleaseMode) {
      if (justPressed && !this.isReloading && !this.isSwapping) {
        if (ammo.mag > 0) {
          this.sniperAimPendingFire = true;
          this.autoAdsHoldTimer = 0.2;
        } else if (this.fireCooldown <= 0) {
          this.fireCooldown = 0.35;
          this.sound.playEmptyClick();
          if (ammo.reserve > 0) this.triggerReloadInternal();
        }
      }
      if (
        this.sniperAimPendingFire &&
        this.firingHeld &&
        !this.isReloading &&
        !this.isSwapping
      ) {
        this.autoAdsHoldTimer = 0.2;
      }
      if (justReleased && this.sniperAimPendingFire) {
        this.sniperAimPendingFire = false;
        if (!this.isReloading && !this.isSwapping && this.fireCooldown <= 0) {
          if (ammo.mag > 0) {
            this.autoAdsHoldTimer = 0.24;
            this.firePlayerWeapon(this.isAds || this.adsBlend >= 0.35);
          } else {
            this.fireCooldown = 0.35;
            this.sound.playEmptyClick();
            if (ammo.reserve > 0) this.triggerReloadInternal();
          }
        }
      }
    } else if (settings.autoAdsOnFire && !this.isReloading && !this.isSwapping) {
      if (wantsFire || (this.firingHeld && !cfg.automatic)) {
        this.autoAdsHoldTimer = cfg.automatic ? 0.16 : 0.34;
      }
    }
    if (this.autoAdsHoldTimer > 0) {
      this.autoAdsHoldTimer = Math.max(0, this.autoAdsHoldTimer - dt);
    }

    const allowAds =
      (this.isAds || (settings.autoAdsOnFire && this.autoAdsHoldTimer > 0)) &&
      !this.isReloading &&
      !this.isSwapping;

    if (
      !isSniperReleaseMode &&
      wantsFire &&
      !this.isReloading &&
      !this.isSwapping &&
      this.fireCooldown <= 0
    ) {
      if (ammo.mag > 0) {
        this.firePlayerWeapon(allowAds);
      } else {
        this.fireCooldown = 0.35;
        this.sound.playEmptyClick();
        if (ammo.reserve > 0) this.triggerReloadInternal();
      }
    }

    this.adsBlend = Math3D.damp(this.adsBlend, allowAds ? 1 : 0, cfg.adsSpeed, dt);
    const adsEase = this.adsBlend * this.adsBlend * (3 - 2 * this.adsBlend);
    const sprintFovBoost =
      this.isCurrentlySprinting && this.walkWeight > 0.35 && !allowAds
        ? 4.2
        : this.slideTimer > 0 && !allowAds
          ? 5.5
          : 0;
    this.cameraFov = Math3D.damp(
      this.cameraFov,
      Math3D.lerp(72 + sprintFovBoost, cfg.adsFov, adsEase),
      12,
      dt,
    );

    this.weaponKickZ = Math3D.damp(this.weaponKickZ, 0, 16, dt);
    this.weaponKickRotX = Math3D.damp(this.weaponKickRotX, 0, 14, dt);

    const wantsTacSprint =
      this.isCurrentlySprinting &&
      this.walkWeight > 0.35 &&
      !this.firingHeld &&
      !allowAds &&
      !this.isReloading &&
      !this.isSwapping &&
      this.fireCooldown <= 0;
    this.sprintBlend = Math3D.damp(this.sprintBlend, wantsTacSprint ? 1 : 0, 10, dt);

    this.updateViewModelState(dt);
  }

  private updateViewModelState(dt: number): void {
    this.playerReloading = false;
    this.playerReloadProgress = 0;
    if (dt > 0) {
      this.lookSwayX = Math3D.damp(this.lookSwayX, 0, 12, dt);
      this.lookSwayY = Math3D.damp(this.lookSwayY, 0, 12, dt);
    }
    const swayAtten = 1 - this.adsBlend * 0.78;

    if (this.activeSlot === 3) {
      const wAmp = this.walkWeight;
      const swayX = Math.cos(this.walkBobTime) * 0.016 * wAmp;
      const swayY = Math.abs(Math.sin(this.walkBobTime)) * 0.02 * wAmp;
      const breathY = Math.sin(this.idleBreathTime * 1.9) * 0.0025;
      const healBob = this.isHealing
        ? Math.sin(
            Math3D.clamp(1 - this.healTimer / GameConstants.MEDKIT_USE_DURATION, 0, 1) *
              Math.PI *
              3,
          ) * 0.018
        : 0;

      this.viewModelState = {
        ...this.viewModelState,
        visible: true,
        slot: 3,
        weaponId: this.activeWeapon,
        meleeId: this.selectedMelee,
        posX: MEDKIT_HIP_OFFSET.x + swayX + this.lookSwayX * 0.55,
        posY:
          MEDKIT_HIP_OFFSET.y -
          (swayY + breathY - this.landingDip * 0.25 - healBob) +
          (this.isHealing ? 0.025 : 0) +
          this.lookSwayY * 0.55,
        posZ: MEDKIT_HIP_OFFSET.z + (this.isHealing ? 0.04 : 0),
        rotX: (this.isHealing ? 0.14 : 0) - this.lookSwayY * 0.7,
        rotY:
          (this.isHealing ? Math.sin(this.idleBreathTime * 6) * 0.05 : 0) +
          this.lookSwayX * 0.9,
        rotZ: Math.sin(this.walkBobTime) * 0.03 * wAmp - this.lookSwayX * 0.6,
      };
      return;
    }

    if (this.activeSlot === 2) {
      const mount = MELEE_MOUNTS[this.selectedMelee];
      const wAmp = this.walkWeight;
      const swayX = Math.cos(this.walkBobTime) * (0.02 + this.sprintBlend * 0.024) * wAmp;
      const swayY =
        Math.abs(Math.sin(this.walkBobTime)) * (0.024 + this.sprintBlend * 0.026) * wAmp;
      const breathY = Math.sin(this.idleBreathTime * 1.9) * 0.0028;

      let px = mount.hipOffset.x + swayX - 0.04 * this.sprintBlend;
      let py =
        mount.hipOffset.y -
        (swayY + breathY + 0.02 * this.sprintBlend - this.landingDip * 0.28);
      let pz = mount.hipOffset.z + 0.02 * this.sprintBlend;

      const slideCant = this.slideTimer > 0 ? 0.32 : 0;
      const walkRoll = Math.sin(this.walkBobTime) * 0.044 * wAmp;
      const walkPitch = Math.cos(this.walkBobTime * 2) * 0.026 * wAmp;

      let extraRotX = 0;
      let extraRotY = 0;
      let extraRotZ = 0;

      if (this.isSwapping) {
        const sp = Math3D.clamp(1 - this.swapTimer / this.swapDuration, 0, 1);
        if (sp < 0.34) {
          const down = sp / 0.34;
          const easeDown = down * down;
          py -= 0.34 * easeDown;
          extraRotX = -0.62 * easeDown;
          extraRotZ = 0.28 * easeDown;
        } else {
          const up = (sp - 0.34) / 0.66;
          const easeLift = 1 - Math.pow(1 - Math.min(1, up / 0.48), 3);
          py -= 0.34 * (1 - easeLift);
          extraRotX = -0.48 * (1 - easeLift) + Math.sin(up * Math.PI) * 0.14;
          extraRotZ = 0.35 * Math.sin(up * Math.PI);
        }
      } else if (this.meleeAttackTimer > 0) {
        const swingP = Math3D.clamp(
          1 - this.meleeAttackTimer / Math.max(0.01, this.meleeAttackDuration),
          0,
          1,
        );
        const lunge = swingP < 0.3 ? swingP / 0.3 : 1 - (swingP - 0.3) / 0.7;
        const easeStrike =
          swingP < 0.18
            ? -Math.sin((swingP / 0.18) * Math.PI * 0.5) * 0.42
            : swingP < 0.4
              ? Math3D.lerp(-0.42, 1.0, (swingP - 0.18) / 0.22)
              : 1.0 - (swingP - 0.4) / 0.6;

        if (this.selectedMelee === MeleeId.KNIFE) {
          if (this.meleeAttackHeavy) {
            pz -= 0.22 * lunge;
            px -= 0.08 * Math.max(0, easeStrike);
            py += 0.06 * Math.max(0, -easeStrike) - 0.06 * Math.max(0, easeStrike);
            extraRotX = -0.95 * easeStrike;
            extraRotY = 0.28 * easeStrike;
            extraRotZ = 0.45 * easeStrike;
          } else {
            pz -= 0.14 * lunge;
            px -= 0.19 * easeStrike;
            py -= 0.05 * Math.max(0, easeStrike);
            extraRotX = -0.32 * easeStrike;
            extraRotY = 1.05 * easeStrike;
            extraRotZ = 0.95 * easeStrike;
          }
        } else if (this.selectedMelee === MeleeId.WRENCH) {
          if (this.meleeAttackHeavy) {
            const windup =
              swingP < 0.24 ? swingP / 0.24 : 1 - Math.min(1, (swingP - 0.24) / 0.18);
            const smash = Math.max(0, easeStrike);
            pz -= 0.16 * lunge;
            px -= 0.1 * smash;
            py += 0.14 * windup - 0.18 * smash;
            extraRotX = 0.55 * windup - 1.65 * smash;
            extraRotY = 0.32 * smash;
            extraRotZ = 0.36 * smash;
          } else {
            pz -= 0.14 * lunge;
            px -= 0.22 * easeStrike;
            py -= 0.04 * Math.max(0, easeStrike);
            extraRotX = -0.45 * easeStrike;
            extraRotY = 0.85 * easeStrike;
            extraRotZ = 1.15 * easeStrike;
          }
        } else {
          if (this.meleeAttackHeavy) {
            const overhead =
              swingP < 0.25 ? swingP / 0.25 : 1 - Math.min(1, (swingP - 0.25) / 0.18);
            const cleave = Math.max(0, easeStrike);
            pz -= 0.24 * lunge;
            px -= 0.12 * overhead - 0.06 * cleave;
            py += 0.16 * overhead - 0.22 * cleave;
            extraRotX = 0.72 * overhead - 1.75 * cleave;
            extraRotY = 0.42 * cleave;
            extraRotZ = 0.48 * overhead + 0.38 * cleave;
          } else {
            pz -= 0.16 * lunge;
            px -= 0.26 * easeStrike;
            py -= 0.08 * Math.max(0, easeStrike);
            extraRotX = -0.45 * easeStrike;
            extraRotY = 1.35 * easeStrike;
            extraRotZ = 1.15 * easeStrike;
          }
        }
      }

      this.viewModelState = {
        ...this.viewModelState,
        visible: true,
        slot: 2,
        weaponId: this.activeWeapon,
        meleeId: this.selectedMelee,
        posX: px + this.lookSwayX * 0.65,
        posY: py + this.lookSwayY * 0.65,
        posZ: pz,
        rotX:
          mount.idleRot.x +
          extraRotX +
          walkPitch +
          0.12 * this.sprintBlend -
          this.lookSwayY * 0.85,
        rotY:
          mount.idleRot.y +
          extraRotY +
          0.32 * this.sprintBlend +
          this.lookSwayX * 1.15,
        rotZ:
          mount.idleRot.z +
          extraRotZ +
          slideCant +
          walkRoll -
          0.16 * this.sprintBlend -
          this.lookSwayX * 0.75,
        leftHandX: mount.leftHandRestPos.x,
        leftHandY: mount.leftHandRestPos.y,
        leftHandZ: mount.leftHandRestPos.z,
      };
      return;
    }

    // FIREARM (SLOT 0 / 1)
    const cfg = GameConstants.WEAPONS[this.activeWeapon];
    const mount = WEAPON_MOUNTS[this.activeWeapon];
    const hideForScope = cfg.isSniperScope && this.adsBlend > 0.78 && !this.isSwapping;

    const wAmp = this.walkWeight * (1 - this.adsBlend * 0.88);
    const swayX = Math.cos(this.walkBobTime) * (0.019 + this.sprintBlend * 0.025) * wAmp;
    const swayY =
      Math.abs(Math.sin(this.walkBobTime)) * (0.022 + this.sprintBlend * 0.026) * wAmp;
    const breathY =
      Math.sin(this.idleBreathTime * 1.9) * 0.0026 * (1 - this.adsBlend * 0.75);
    const airLagY = !this.isGrounded
      ? Math3D.clamp(-this.playerVelY * 0.0038, -0.028, 0.022) *
        (1 - this.adsBlend * 0.7)
      : 0;

    let px =
      Math3D.lerp(mount.hipOffset.x, mount.adsOffset.x, this.adsBlend) +
      swayX -
      0.055 * this.sprintBlend;
    let py =
      Math3D.lerp(mount.hipOffset.y, mount.adsOffset.y, this.adsBlend) -
      (swayY + breathY + 0.034 * this.sprintBlend - this.landingDip * 0.28 - airLagY);
    let pz =
      Math3D.lerp(mount.hipOffset.z, mount.adsOffset.z, this.adsBlend) +
      this.weaponKickZ +
      0.024 * this.sprintBlend;

    const settings = this.settingsChannel.get();
    const allowAds =
      (this.isAds || (settings.autoAdsOnFire && this.autoAdsHoldTimer > 0)) &&
      !this.isReloading &&
      !this.isSwapping;
    const slideCant = this.slideTimer > 0 && !allowAds ? 0.34 : 0;
    const walkRoll = Math.sin(this.walkBobTime) * 0.042 * wAmp;
    const walkPitch = Math.cos(this.walkBobTime * 2) * 0.025 * wAmp;

    let extraRotX = 0;
    let extraRotY = 0;
    let extraRotZ = 0;
    let magVisible = true;
    let magX = mount.magRestPos.x;
    let magY = mount.magRestPos.y;
    let magZ = mount.magRestPos.z;
    let magRotX = 0;
    const magRotY = 0;
    const magRotZ = 0;
    let chZ = mount.chargingRestZ;
    let lhX = mount.leftHandRestPos.x;
    let lhY = mount.leftHandRestPos.y;
    let lhZ = mount.leftHandRestPos.z;
    let shellVisible = false;
    let shellX = 0;
    let shellY = 0;
    let shellZ = 0;
    let shellRotX = 0;

    if (this.isSwapping) {
      const sp = Math3D.clamp(1 - this.swapTimer / this.swapDuration, 0, 1);
      if (sp < 0.34) {
        const down = sp / 0.34;
        const easeDown = down * down;
        py -= 0.34 * easeDown;
        pz += 0.06 * easeDown;
        extraRotX = -0.62 * easeDown;
        extraRotZ = 0.25 * easeDown;
      } else {
        const up = (sp - 0.34) / 0.66;
        const lift = Math.min(1, up / 0.36);
        const easeLift = 1 - Math.pow(1 - lift, 3);
        py -= 0.34 * (1 - easeLift);
        extraRotX = -0.45 * (1 - easeLift) + Math.sin(up * Math.PI) * 0.08;
        extraRotY = 0.22 * Math.sin(up * Math.PI);
        extraRotZ = 0.32 * Math.sin(up * Math.PI);

        if (up < 0.28) {
          const k = up / 0.28;
          lhX = Math3D.lerp(mount.leftHandRestPos.x, mount.chargingHandOffset.x, k);
          lhY = Math3D.lerp(mount.leftHandRestPos.y, mount.chargingHandOffset.y, k);
          lhZ = Math3D.lerp(mount.leftHandRestPos.z, mount.chargingHandOffset.z, k);
        } else if (up < 0.56) {
          const pull = (up - 0.28) / 0.28;
          const pullZ = pull * 0.056;
          chZ = mount.chargingRestZ + pullZ;
          lhX = mount.chargingHandOffset.x;
          lhY = mount.chargingHandOffset.y;
          lhZ = mount.chargingHandOffset.z + pullZ;
        } else if (up < 0.72) {
          const snap = 1 - (up - 0.56) / 0.16;
          const pullZ = snap * 0.056;
          chZ = mount.chargingRestZ + pullZ;
          lhX = mount.chargingHandOffset.x;
          lhY = mount.chargingHandOffset.y;
          lhZ = mount.chargingHandOffset.z + pullZ * 0.6;
        } else {
          const ret = (up - 0.72) / 0.28;
          lhX = Math3D.lerp(mount.chargingHandOffset.x, mount.leftHandRestPos.x, ret);
          lhY = Math3D.lerp(mount.chargingHandOffset.y, mount.leftHandRestPos.y, ret);
          lhZ = Math3D.lerp(mount.chargingHandOffset.z, mount.leftHandRestPos.z, ret);
        }
      }
    } else if (this.isReloading) {
      if (this.activeWeapon === WeaponId.SHOTGUN) {
        const sp = Math3D.clamp(
          1 - this.shotgunStageTimer / Math.max(0.01, this.shotgunStageDuration),
          0,
          1,
        );
        if (this.shotgunReloadStage === 1) {
          const e = sp * sp * (3 - 2 * sp);
          px -= 0.045 * e;
          py += 0.025 * e;
          extraRotX = 0.24 * e;
          extraRotY = 0.28 * e;
          extraRotZ = 0.56 * e;
          lhX = Math3D.lerp(mount.leftHandRestPos.x, 0.015, e);
          lhY = Math3D.lerp(mount.leftHandRestPos.y, -0.22, e);
          lhZ = Math3D.lerp(mount.leftHandRestPos.z, -0.02, e);
        } else if (this.shotgunReloadStage === 2) {
          const feedKick =
            sp > 0.55 ? Math.sin(((sp - 0.55) / 0.45) * Math.PI) * 0.014 : 0;
          px -= 0.045;
          py += 0.025 + feedKick;
          extraRotX = 0.24 + feedKick * 1.4;
          extraRotY = 0.28;
          extraRotZ = 0.56;

          const handUp =
            sp < 0.68 ? 1 - Math.pow(1 - sp / 0.68, 2) : 1 - (sp - 0.68) / 0.32;
          lhX = Math3D.lerp(0.015, 0.0, handUp);
          lhY = Math3D.lerp(-0.22, -0.055, handUp);
          lhZ = Math3D.lerp(-0.02, -0.042, handUp);

          shellVisible = sp < 0.72;
          const sLift = Math.min(1, sp / 0.68);
          const sEase = 1 - Math.pow(1 - sLift, 2.2);
          shellX = 0;
          shellY = Math3D.lerp(-0.18, -0.018, sEase);
          shellZ = Math3D.lerp(-0.015, -0.048, sEase);
          shellRotX = Math3D.lerp(0.75, 1.48, sEase);
        } else {
          const levelOut = Math.min(1, sp / 0.35);
          const cantRemain = 1 - levelOut * levelOut;
          px -= 0.045 * cantRemain;
          py += 0.025 * cantRemain;
          extraRotX = 0.24 * cantRemain;
          extraRotY = 0.28 * cantRemain;
          extraRotZ = 0.56 * cantRemain;

          const pumpSlide =
            sp < 0.25
              ? 0
              : sp < 0.58
                ? ((sp - 0.25) / 0.33) * 0.078
                : sp < 0.85
                  ? (1 - (sp - 0.58) / 0.27) * 0.078
                  : 0;
          chZ = mount.chargingRestZ + pumpSlide;
          if (sp < 0.25) {
            const k = sp / 0.25;
            lhX = Math3D.lerp(0.015, mount.leftHandRestPos.x, k);
            lhY = Math3D.lerp(-0.22, mount.leftHandRestPos.y, k);
            lhZ = Math3D.lerp(-0.02, mount.leftHandRestPos.z, k);
          } else {
            lhX = mount.leftHandRestPos.x;
            lhY = mount.leftHandRestPos.y;
            lhZ = mount.leftHandRestPos.z + pumpSlide;
          }
        }
      } else {
        const p = Math3D.clamp(1 - this.reloadTimer / cfg.reloadTime, 0, 1);
        this.playerReloading = true;
        this.playerReloadProgress = p;
        const cant = Math.sin(p * Math.PI);

        if (this.activeWeapon === WeaponId.P90) {
          px -= 0.025 * cant;
          py -= 0.022 * cant;
          extraRotX = 0.14 * cant;
          extraRotY = 0.26 * cant;
          extraRotZ = 0.24 * cant;
          this.tmpMagGrab.set(
            mount.magRestPos.x - 0.016,
            mount.magRestPos.y + 0.022,
            mount.magRestPos.z - 0.02,
          );
          const magOutY = mount.magRestPos.y + 0.18;
          if (p < 0.16) {
            const k = p / 0.16;
            lhX = Math3D.lerp(mount.leftHandRestPos.x, this.tmpMagGrab.x, k);
            lhY = Math3D.lerp(mount.leftHandRestPos.y, this.tmpMagGrab.y, k);
            lhZ = Math3D.lerp(mount.leftHandRestPos.z, this.tmpMagGrab.z, k);
          } else if (p < 0.44) {
            const k = (p - 0.16) / 0.28;
            const lift = k * k;
            magVisible = p < 0.4;
            magY = Math3D.lerp(mount.magRestPos.y, magOutY, lift);
            magZ = Math3D.lerp(mount.magRestPos.z, mount.magRestPos.z - 0.03, lift);
            magRotX = -0.26 * lift;
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(this.tmpMagGrab.y, magOutY + 0.03, lift);
            lhZ = this.tmpMagGrab.z;
          } else if (p < 0.7) {
            const k = (p - 0.44) / 0.26;
            const seat = 1 - Math.pow(1 - k, 2.5);
            magVisible = p > 0.46;
            magY = Math3D.lerp(magOutY, mount.magRestPos.y, seat);
            magZ = Math3D.lerp(mount.magRestPos.z - 0.03, mount.magRestPos.z, seat);
            magRotX = -0.26 * (1 - seat);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(magOutY + 0.03, this.tmpMagGrab.y, seat);
            lhZ = this.tmpMagGrab.z;
          } else if (p < 0.88) {
            const r = (p - 0.7) / 0.18;
            if (r < 0.36) {
              const k = r / 0.36;
              lhX = Math3D.lerp(this.tmpMagGrab.x, mount.chargingHandOffset.x, k);
              lhY = Math3D.lerp(this.tmpMagGrab.y, mount.chargingHandOffset.y, k);
              lhZ = Math3D.lerp(this.tmpMagGrab.z, mount.chargingHandOffset.z, k);
            } else if (r < 0.72) {
              const pull = ((r - 0.36) / 0.36) * 0.048;
              chZ = mount.chargingRestZ + pull;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + pull;
            } else {
              const snap = (1 - (r - 0.72) / 0.28) * 0.048;
              chZ = mount.chargingRestZ + snap;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + snap * 0.5;
            }
          } else {
            const k = (p - 0.88) / 0.12;
            lhX = Math3D.lerp(mount.chargingHandOffset.x, mount.leftHandRestPos.x, k);
            lhY = Math3D.lerp(mount.chargingHandOffset.y, mount.leftHandRestPos.y, k);
            lhZ = Math3D.lerp(mount.chargingHandOffset.z, mount.leftHandRestPos.z, k);
          }
        } else if (this.activeWeapon === WeaponId.DEAGLE) {
          px -= 0.035 * cant;
          py += 0.015 * cant;
          extraRotX = 0.22 * cant;
          extraRotY = 0.24 * cant;
          extraRotZ = 0.48 * cant;
          this.tmpMagGrab.set(
            mount.magRestPos.x - 0.012,
            mount.magRestPos.y - 0.048,
            mount.magRestPos.z + 0.012,
          );
          if (p < 0.14) {
            const k = p / 0.14;
            lhX = Math3D.lerp(mount.leftHandRestPos.x, this.tmpMagGrab.x, k);
            lhY = Math3D.lerp(mount.leftHandRestPos.y, this.tmpMagGrab.y, k);
            lhZ = Math3D.lerp(mount.leftHandRestPos.z, this.tmpMagGrab.z, k);
          } else if (p < 0.42) {
            const k = (p - 0.14) / 0.28;
            const drop = k * k;
            magVisible = p < 0.37;
            magY = mount.magRestPos.y - 0.2 * drop;
            magZ = mount.magRestPos.z + 0.055 * drop;
            magRotX = -0.26;
            lhX = this.tmpMagGrab.x;
            lhY = this.tmpMagGrab.y - 0.18 * drop;
            lhZ = this.tmpMagGrab.z + 0.048 * drop;
          } else if (p < 0.68) {
            const k = (p - 0.42) / 0.26;
            const ease = 1 - Math.pow(1 - k, 2.5);
            magVisible = p > 0.45;
            magY = Math3D.lerp(mount.magRestPos.y - 0.2, mount.magRestPos.y, ease);
            magZ = Math3D.lerp(mount.magRestPos.z + 0.055, mount.magRestPos.z, ease);
            magRotX = -0.26 * (1 - ease);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(this.tmpMagGrab.y - 0.18, this.tmpMagGrab.y, ease);
            lhZ = Math3D.lerp(this.tmpMagGrab.z + 0.048, this.tmpMagGrab.z, ease);
          } else if (p < 0.88) {
            const r = (p - 0.68) / 0.2;
            if (r < 0.35) {
              const k = r / 0.35;
              lhX = Math3D.lerp(this.tmpMagGrab.x, mount.chargingHandOffset.x, k);
              lhY = Math3D.lerp(this.tmpMagGrab.y, mount.chargingHandOffset.y, k);
              lhZ = Math3D.lerp(this.tmpMagGrab.z, mount.chargingHandOffset.z, k);
            } else if (r < 0.7) {
              const pull = ((r - 0.35) / 0.35) * 0.052;
              chZ = mount.chargingRestZ + pull;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + pull;
            } else {
              const snap = (1 - (r - 0.7) / 0.3) * 0.052;
              chZ = mount.chargingRestZ + snap;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + snap * 0.5;
            }
          } else {
            const k = (p - 0.88) / 0.12;
            lhX = Math3D.lerp(mount.chargingHandOffset.x, mount.leftHandRestPos.x, k);
            lhY = Math3D.lerp(mount.chargingHandOffset.y, mount.leftHandRestPos.y, k);
            lhZ = Math3D.lerp(mount.chargingHandOffset.z, mount.leftHandRestPos.z, k);
          }
        } else if (
          this.activeWeapon === WeaponId.AK47 ||
          this.activeWeapon === WeaponId.AK47_MYTHIC
        ) {
          px -= 0.032 * cant;
          py -= 0.016 * cant;
          extraRotX = 0.2 * cant;
          extraRotY = 0.34 * cant;
          extraRotZ = 0.38 * cant;
          this.tmpMagGrab.set(
            mount.magRestPos.x - 0.018,
            mount.magRestPos.y - 0.072,
            mount.magRestPos.z - 0.012,
          );
          const magOutY = mount.magRestPos.y - 0.19;
          if (p < 0.15) {
            const k = p / 0.15;
            lhX = Math3D.lerp(mount.leftHandRestPos.x, this.tmpMagGrab.x, k);
            lhY = Math3D.lerp(mount.leftHandRestPos.y, this.tmpMagGrab.y, k);
            lhZ = Math3D.lerp(mount.leftHandRestPos.z, this.tmpMagGrab.z, k);
          } else if (p < 0.42) {
            const k = (p - 0.15) / 0.27;
            const drop = k * k;
            magVisible = p < 0.38;
            magRotX = 0.58 * Math.min(1, k * 1.4);
            magY = Math3D.lerp(mount.magRestPos.y, magOutY, drop);
            magZ = Math3D.lerp(mount.magRestPos.z, mount.magRestPos.z - 0.045, drop);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(this.tmpMagGrab.y, magOutY - 0.055, drop);
            lhZ = Math3D.lerp(this.tmpMagGrab.z, this.tmpMagGrab.z - 0.04, drop);
          } else if (p < 0.68) {
            const k = (p - 0.42) / 0.26;
            const ease = 1 - Math.pow(1 - k, 2.4);
            magVisible = p > 0.45;
            magRotX = 0.52 * (1 - ease);
            magY = Math3D.lerp(magOutY, mount.magRestPos.y, ease);
            magZ = Math3D.lerp(mount.magRestPos.z - 0.045, mount.magRestPos.z, ease);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(magOutY - 0.055, this.tmpMagGrab.y, ease);
            lhZ = Math3D.lerp(this.tmpMagGrab.z - 0.04, this.tmpMagGrab.z, ease);
          } else if (p < 0.88) {
            const r = (p - 0.68) / 0.2;
            if (r < 0.38) {
              const k = r / 0.38;
              lhX = Math3D.lerp(this.tmpMagGrab.x, mount.chargingHandOffset.x, k);
              lhY = Math3D.lerp(this.tmpMagGrab.y, mount.chargingHandOffset.y, k);
              lhZ = Math3D.lerp(this.tmpMagGrab.z, mount.chargingHandOffset.z, k);
            } else if (r < 0.72) {
              const pull = ((r - 0.38) / 0.34) * 0.062;
              chZ = mount.chargingRestZ + pull;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + pull;
            } else {
              const snap = (1 - (r - 0.72) / 0.28) * 0.062;
              chZ = mount.chargingRestZ + snap;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + snap * 0.4;
            }
          } else {
            const k = (p - 0.88) / 0.12;
            lhX = Math3D.lerp(mount.chargingHandOffset.x, mount.leftHandRestPos.x, k);
            lhY = Math3D.lerp(mount.chargingHandOffset.y, mount.leftHandRestPos.y, k);
            lhZ = Math3D.lerp(mount.chargingHandOffset.z, mount.leftHandRestPos.z, k);
          }
        } else if (this.activeWeapon === WeaponId.MP5) {
          px -= 0.03 * cant;
          py -= 0.015 * cant;
          extraRotX = 0.16 * cant;
          extraRotY = 0.3 * cant;
          extraRotZ = 0.36 * cant;
          this.tmpMagGrab.set(
            mount.magRestPos.x - 0.016,
            mount.magRestPos.y - 0.064,
            mount.magRestPos.z,
          );
          const magOutY = mount.magRestPos.y - 0.18;
          if (p < 0.16) {
            const k = p / 0.16;
            lhX = Math3D.lerp(mount.leftHandRestPos.x, this.tmpMagGrab.x, k);
            lhY = Math3D.lerp(mount.leftHandRestPos.y, this.tmpMagGrab.y, k);
            lhZ = Math3D.lerp(mount.leftHandRestPos.z, this.tmpMagGrab.z, k);
          } else if (p < 0.42) {
            const k = (p - 0.16) / 0.26;
            const drop = k * k;
            magVisible = p < 0.38;
            magRotX = 0.22 * drop;
            magY = Math3D.lerp(mount.magRestPos.y, magOutY, drop);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(this.tmpMagGrab.y, magOutY - 0.05, drop);
            lhZ = this.tmpMagGrab.z;
          } else if (p < 0.66) {
            const k = (p - 0.42) / 0.24;
            const ease = 1 - Math.pow(1 - k, 2.5);
            magVisible = p > 0.45;
            magRotX = 0.22 * (1 - ease);
            magY = Math3D.lerp(magOutY, mount.magRestPos.y, ease);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(magOutY - 0.05, this.tmpMagGrab.y, ease);
            lhZ = this.tmpMagGrab.z;
          } else if (p < 0.88) {
            const r = (p - 0.66) / 0.22;
            if (r < 0.4) {
              const k = r / 0.4;
              chZ = mount.chargingRestZ + 0.038;
              lhX = Math3D.lerp(this.tmpMagGrab.x, mount.chargingHandOffset.x - 0.025, k);
              lhY = Math3D.lerp(this.tmpMagGrab.y, mount.chargingHandOffset.y + 0.045, k);
              lhZ = Math3D.lerp(this.tmpMagGrab.z, mount.chargingHandOffset.z + 0.035, k);
            } else if (r < 0.68) {
              const slap = (r - 0.4) / 0.28;
              chZ = mount.chargingRestZ + (1 - slap) * 0.038;
              extraRotZ -= 0.12 * Math.sin(slap * Math.PI);
              py -= 0.012 * Math.sin(slap * Math.PI);
              lhX = Math3D.lerp(
                mount.chargingHandOffset.x - 0.025,
                mount.chargingHandOffset.x,
                slap,
              );
              lhY = Math3D.lerp(
                mount.chargingHandOffset.y + 0.045,
                mount.chargingHandOffset.y - 0.01,
                slap,
              );
              lhZ = mount.chargingHandOffset.z + (1 - slap) * 0.035;
            } else {
              const ret = (r - 0.68) / 0.32;
              lhX = Math3D.lerp(mount.chargingHandOffset.x, mount.leftHandRestPos.x, ret);
              lhY = Math3D.lerp(mount.chargingHandOffset.y, mount.leftHandRestPos.y, ret);
              lhZ = Math3D.lerp(mount.chargingHandOffset.z, mount.leftHandRestPos.z, ret);
            }
          } else {
            lhX = mount.leftHandRestPos.x;
            lhY = mount.leftHandRestPos.y;
            lhZ = mount.leftHandRestPos.z;
          }
        } else {
          px -= 0.03 * cant;
          py -= 0.015 * cant;
          extraRotX = (this.activeWeapon === WeaponId.AWP ? 0.22 : 0.18) * cant;
          extraRotY = 0.32 * cant;
          extraRotZ = 0.36 * cant;

          this.tmpMagGrab.set(
            mount.magRestPos.x - 0.018,
            mount.magRestPos.y - 0.068,
            mount.magRestPos.z,
          );
          const magOutY = mount.magRestPos.y - 0.19;
          const boltPull = this.activeWeapon === WeaponId.AWP ? 0.072 : 0.056;

          if (p < 0.16) {
            const k = p / 0.16;
            lhX = Math3D.lerp(mount.leftHandRestPos.x, this.tmpMagGrab.x, k);
            lhY = Math3D.lerp(mount.leftHandRestPos.y, this.tmpMagGrab.y, k);
            lhZ = Math3D.lerp(mount.leftHandRestPos.z, this.tmpMagGrab.z, k);
          } else if (p < 0.42) {
            const k = (p - 0.16) / 0.26;
            const drop = k * k;
            magVisible = p < 0.38;
            magY = Math3D.lerp(mount.magRestPos.y, magOutY, drop);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(this.tmpMagGrab.y, magOutY - 0.055, drop);
            lhZ = this.tmpMagGrab.z;
          } else if (p < 0.68) {
            const k = (p - 0.42) / 0.26;
            const ease = 1 - Math.pow(1 - k, 2.5);
            magVisible = p > 0.45;
            magY = Math3D.lerp(magOutY, mount.magRestPos.y, ease);
            lhX = this.tmpMagGrab.x;
            lhY = Math3D.lerp(magOutY - 0.055, this.tmpMagGrab.y, ease);
            lhZ = this.tmpMagGrab.z;
          } else if (p < 0.88) {
            const r = (p - 0.68) / 0.2;
            if (r < 0.38) {
              const k = r / 0.38;
              lhX = Math3D.lerp(this.tmpMagGrab.x, mount.chargingHandOffset.x, k);
              lhY = Math3D.lerp(this.tmpMagGrab.y, mount.chargingHandOffset.y, k);
              lhZ = Math3D.lerp(this.tmpMagGrab.z, mount.chargingHandOffset.z, k);
            } else if (r < 0.72) {
              const pull = (r - 0.38) / 0.34;
              const pullZ = pull * boltPull;
              chZ = mount.chargingRestZ + pullZ;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + pullZ;
            } else {
              const snap = 1 - (r - 0.72) / 0.28;
              const pullZ = snap * boltPull;
              chZ = mount.chargingRestZ + pullZ;
              lhX = mount.chargingHandOffset.x;
              lhY = mount.chargingHandOffset.y;
              lhZ = mount.chargingHandOffset.z + pullZ * 0.5;
            }
          } else {
            const k = (p - 0.88) / 0.12;
            lhX = Math3D.lerp(mount.chargingHandOffset.x, mount.leftHandRestPos.x, k);
            lhY = Math3D.lerp(mount.chargingHandOffset.y, mount.leftHandRestPos.y, k);
            lhZ = Math3D.lerp(mount.chargingHandOffset.z, mount.leftHandRestPos.z, k);
          }
        }
      }
    }

    this.viewModelState = {
      visible: !hideForScope,
      slot: this.activeSlot,
      weaponId: this.activeWeapon,
      meleeId: this.selectedMelee,
      posX: px + this.lookSwayX * 0.45 * swayAtten,
      posY: py + this.lookSwayY * 0.45 * swayAtten,
      posZ: pz,
      rotX:
        this.weaponKickRotX +
        extraRotX +
        walkPitch +
        0.12 * this.sprintBlend -
        this.lookSwayY * 0.75 * swayAtten,
      rotY: extraRotY + 0.44 * this.sprintBlend + this.lookSwayX * 0.95 * swayAtten,
      rotZ:
        extraRotZ +
        slideCant +
        walkRoll -
        0.22 * this.sprintBlend -
        this.lookSwayX * 0.65 * swayAtten,
      magVisible,
      magX,
      magY,
      magZ,
      magRotX,
      magRotY,
      magRotZ,
      chargingHandleZ: chZ,
      leftHandX: lhX,
      leftHandY: lhY,
      leftHandZ: lhZ,
      shellVisible,
      shellX,
      shellY,
      shellZ,
      shellRotX,
    };
  }

  private triggerReloadInternal(): void {
    if (
      this.gamePhase !== GamePhase.PLAYING ||
      !this.playerAlive ||
      this.activeSlot === 2 ||
      this.activeSlot === 3 ||
      this.isReloading ||
      this.isSwapping
    ) {
      return;
    }
    const cfg = GameConstants.WEAPONS[this.activeWeapon];
    const ammo = this.ammoState.get(this.activeWeapon)!;
    if (ammo.mag >= cfg.magSize || ammo.reserve <= 0) return;
    this.isReloading = true;
    this.isAds = false;
    this.sniperAimPendingFire = false;
    if (this.activeWeapon === WeaponId.SHOTGUN) {
      this.shotgunInterruptToFire = false;
      this.shotgunReloadStage = 1;
      this.shotgunStageDuration = 0.22;
      this.shotgunStageTimer = 0.22;
      this.reloadTimer = 0.22;
    } else {
      this.reloadTimer = cfg.reloadTime;
      this.sound.playReload(this.activeWeapon);
    }
  }

  private switchToSlotInternal(slot: number, immediate: boolean): void {
    if (this.selectedMode === GameMode.KNIVES && (slot === 0 || slot === 1)) return;
    if (slot === 3 && this.medkitCount <= 0) return;
    if (!immediate && slot === this.activeSlot && !this.isSwapping) return;
    if (!immediate && this.isSwapping && slot === this.swapTargetSlot) return;

    if (this.isReloading) {
      this.isReloading = false;
      this.reloadTimer = 0;
      this.shotgunReloadStage = 0;
      this.shotgunStageTimer = 0;
      this.shotgunInterruptToFire = false;
    }
    if (this.isHealing) {
      this.isHealing = false;
      this.healTimer = 0;
    }
    this.isAds = false;
    this.autoAdsHoldTimer = 0;
    this.sniperAimPendingFire = false;
    this.fireJustPressed = false;
    this.fireJustReleased = false;
    this.meleeAttackTimer = 0;
    this.meleeHitEvaluated = false;

    if (slot !== 3) {
      this.prevSlotBeforeMedkit = slot;
    }

    if (immediate) {
      this.isSwapping = false;
      this.swapTimer = 0;
      this.swapSwitched = true;
      this.activeSlot = slot;
      if (slot === 0 || slot === 1) {
        this.activeWeapon = slot === 0 ? this.loadoutWeapons[0] : this.loadoutWeapons[1];
      }
      this.fireCooldown = 0.15;
      return;
    }

    this.isSwapping = true;
    this.swapTimer = this.swapDuration;
    this.swapTargetSlot = slot;
    this.swapSwitched = false;
    this.fireCooldown = 0.25;
  }

  private triggerMeleeAttackInternal(heavy: boolean): void {
    if (
      this.gamePhase !== GamePhase.PLAYING ||
      !this.playerAlive ||
      this.activeSlot !== 2 ||
      this.isSwapping ||
      this.fireCooldown > 0 ||
      this.meleeAttackTimer > 0
    ) {
      return;
    }
    const cfg = GameConstants.MELEES[this.selectedMelee];
    this.meleeAttackHeavy = heavy;
    this.meleeAttackDuration =
      this.selectedMelee === MeleeId.KNIFE
        ? heavy
          ? 0.4
          : 0.26
        : this.selectedMelee === MeleeId.WRENCH
          ? heavy
            ? 0.48
            : 0.33
          : heavy
            ? 0.46
            : 0.3;
    this.meleeAttackTimer = this.meleeAttackDuration;
    this.fireCooldown = heavy ? cfg.heavyCooldown : cfg.cooldown;
    this.meleeHitEvaluated = false;
    this.sound.playMeleeSwing(this.selectedMelee, heavy);
  }

  private evaluateMeleeHit(): void {
    const map = this.currentMap;
    if (!map) return;
    const cfg = GameConstants.MELEES[this.selectedMelee];
    Math3D.rotateYXZ(
      0,
      0,
      -1,
      this.cameraPitch,
      this.cameraYaw,
      this.cameraRoll,
      this.tmpRayDir,
    );
    this.tmpRayDir.normalize();

    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
    const playerTeam = isTeamMode ? Team.BLUE : Team.FFA;

    const rawMapDist = Math3D.raycastWorld(
      this.cameraPos.x,
      this.cameraPos.y,
      this.cameraPos.z,
      this.tmpRayDir.x,
      this.tmpRayDir.y,
      this.tmpRayDir.z,
      0.05,
      cfg.reach,
      map.colliders,
      this.tmpMapNormal,
    );
    const hitMap = rawMapDist >= 0.05 && rawMapDist <= cfg.reach;
    const mapDist = hitMap ? rawMapDist : cfg.reach;

    const botHit = this.botManager.raycastBots(
      this.cameraPos.x,
      this.cameraPos.y,
      this.cameraPos.z,
      this.tmpRayDir.x,
      this.tmpRayDir.y,
      this.tmpRayDir.z,
      0.05,
      mapDist,
      playerTeam,
      isTeamMode,
    );

    if (botHit) {
      const bot = botHit.bot;
      const headshot = botHit.isHeadshot;
      const baseDmg = this.meleeAttackHeavy ? cfg.heavyDamage : cfg.damage;
      const dmg = Math.round(baseDmg * (headshot ? cfg.headshotMultiplier : 1));
      this.vfx.spawnImpact(botHit.point, botHit.normal, true);
      const killed = this.botManager.damageBot(
        bot,
        dmg,
        this.playerPos,
        BotDeathStyle.NORMAL,
        'player',
      );
      this.sound.playMeleeHit(this.selectedMelee, headshot ? 'head' : 'flesh');
      this.sound.playHitmarker(headshot, killed);
      this.emitHitmarker(headshot, killed);
      this.cameraShake = this.meleeAttackHeavy ? 0.022 : 0.012;

      if (killed) {
        this.playerKills++;
        this.sound.playDeathGroan(bot.position.distanceTo(this.cameraPos));
        if (isTeamMode) this.blueScore++;
        else this.blueScore = Math.max(this.blueScore, this.playerKills);
        this.pushKillFeed(
          this.playerName,
          playerTeam,
          bot.name,
          bot.team,
          cfg.name,
          headshot,
        );
        this.emitBanner(
          headshot ? `${cfg.name} HEADSHOT!` : `${cfg.name} KILL`,
          headshot ? 160 : 125,
          headshot,
        );
        this.checkScoreVictory();
      }
      return;
    }

    if (hitMap) {
      const pt = new Vec3(
        this.cameraPos.x + this.tmpRayDir.x * mapDist,
        this.cameraPos.y + this.tmpRayDir.y * mapDist,
        this.cameraPos.z + this.tmpRayDir.z * mapDist,
      );
      this.vfx.spawnImpact(pt, this.tmpMapNormal, false);
      this.sound.playMeleeHit(this.selectedMelee, 'wall');
      this.cameraShake = 0.006;
    }
  }

  private firePlayerWeapon(effectiveAds: boolean): void {
    const map = this.currentMap;
    if (!map) return;
    const cfg = GameConstants.WEAPONS[this.activeWeapon];
    const ammo = this.ammoState.get(this.activeWeapon)!;
    const mount = WEAPON_MOUNTS[this.activeWeapon];

    ammo.mag = Math.max(0, ammo.mag - 1);
    this.playerShotSeq++;
    this.fireCooldown = 60 / cfg.rpm;

    this.recoilPitch += cfg.recoilPitch * (effectiveAds ? 0.65 : 1.0);
    this.recoilYaw += (Math.random() - 0.5) * cfg.recoilYaw;
    const isMythic = this.activeWeapon === WeaponId.AK47_MYTHIC;
    const heavyKick =
      this.activeWeapon === WeaponId.AWP || this.activeWeapon === WeaponId.SHOTGUN;
    const medKick =
      this.activeWeapon === WeaponId.DEAGLE ||
      this.activeWeapon === WeaponId.AK47 ||
      isMythic;
    this.weaponKickZ = heavyKick ? 0.11 : medKick ? 0.072 : 0.044;
    this.weaponKickRotX = heavyKick ? 0.18 : medKick ? 0.12 : 0.062;
    this.cameraShake = heavyKick ? 0.025 : medKick ? 0.015 : 0.0075;

    this.sound.playShot(this.activeWeapon, 1.0);

    const vm = this.viewModelState;
    const localMuzX = vm.posX + mount.muzzleLocal.x;
    const localMuzY = vm.posY + mount.muzzleLocal.y;
    const localMuzZ = vm.posZ + mount.muzzleLocal.z;
    Math3D.rotateYXZ(
      localMuzX,
      localMuzY,
      localMuzZ,
      this.cameraPitch,
      this.cameraYaw,
      this.cameraRoll,
      this.tmpMuzzlePos,
    );
    this.tmpMuzzlePos.x += this.cameraPos.x;
    this.tmpMuzzlePos.y += this.cameraPos.y;
    this.tmpMuzzlePos.z += this.cameraPos.z;

    if (!cfg.isSniperScope || this.adsBlend < 0.78) {
      Math3D.rotateYXZ(
        0,
        0,
        -1,
        this.cameraPitch,
        this.cameraYaw,
        this.cameraRoll,
        this.tmpForward,
      );
      this.vfx.spawnMuzzleFlash(this.tmpMuzzlePos, this.tmpForward, isMythic);
      this.muzzleLightPos.copyFrom(this.tmpMuzzlePos);
      this.muzzleLightIntensity = 1.0;
      this.muzzleLightMythic = isMythic;
    }

    const localEjX = vm.posX + mount.ejectLocal.x;
    const localEjY = vm.posY + mount.ejectLocal.y;
    const localEjZ = vm.posZ + mount.ejectLocal.z;
    Math3D.rotateYXZ(
      localEjX,
      localEjY,
      localEjZ,
      this.cameraPitch,
      this.cameraYaw,
      this.cameraRoll,
      this.tmpEjectPos,
    );
    this.tmpEjectPos.x += this.cameraPos.x;
    this.tmpEjectPos.y += this.cameraPos.y;
    this.tmpEjectPos.z += this.cameraPos.z;
    Math3D.rotateYXZ(
      1,
      0,
      0,
      this.cameraPitch,
      this.cameraYaw,
      this.cameraRoll,
      this.tmpRight,
    );
    Math3D.rotateYXZ(
      0,
      1,
      0,
      this.cameraPitch,
      this.cameraYaw,
      this.cameraRoll,
      this.tmpUp,
    );
    this.vfx.spawnShellCasing(this.tmpEjectPos, this.tmpRight, this.tmpUp);

    const spread = effectiveAds ? cfg.adsSpread : cfg.hipSpread;
    const pellets = cfg.pellets;
    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
    const playerTeam = isTeamMode ? Team.BLUE : Team.FFA;

    const botDmgTotals = new Map<BotAgent, { dmg: number; headshot: boolean }>();

    for (let p = 0; p < pellets; p++) {
      const sx = (Math.random() - 0.5) * spread;
      const sy = (Math.random() - 0.5) * spread;
      Math3D.rotateYXZ(
        sx,
        sy,
        -1,
        this.cameraPitch,
        this.cameraYaw,
        this.cameraRoll,
        this.tmpRayDir,
      );
      this.tmpRayDir.normalize();

      const rawMapDist = Math3D.raycastWorld(
        this.cameraPos.x,
        this.cameraPos.y,
        this.cameraPos.z,
        this.tmpRayDir.x,
        this.tmpRayDir.y,
        this.tmpRayDir.z,
        0.1,
        cfg.range,
        map.colliders,
        this.tmpMapNormal,
      );
      const hitMap = rawMapDist >= 0.1 && rawMapDist <= cfg.range;
      const mapDist = hitMap ? rawMapDist : cfg.range;

      const botHit = this.botManager.raycastBots(
        this.cameraPos.x,
        this.cameraPos.y,
        this.cameraPos.z,
        this.tmpRayDir.x,
        this.tmpRayDir.y,
        this.tmpRayDir.z,
        0.1,
        mapDist,
        playerTeam,
        isTeamMode,
      );

      const tracerStyle = isMythic ? TracerStyle.MYTHIC : TracerStyle.PLAYER;
      if (botHit) {
        this.vfx.spawnTracer(this.tmpMuzzlePos, botHit.point, tracerStyle);
        this.vfx.spawnImpact(botHit.point, botHit.normal, true, isMythic);
        const dmg = Math.round(cfg.damage * (botHit.isHeadshot ? cfg.headshotMultiplier : 1));
        const prev = botDmgTotals.get(botHit.bot);
        if (!prev) {
          botDmgTotals.set(botHit.bot, { dmg, headshot: botHit.isHeadshot });
        } else {
          prev.dmg += dmg;
          prev.headshot = prev.headshot || botHit.isHeadshot;
        }
      } else if (hitMap) {
        const hitPt = new Vec3(
          this.cameraPos.x + this.tmpRayDir.x * mapDist,
          this.cameraPos.y + this.tmpRayDir.y * mapDist,
          this.cameraPos.z + this.tmpRayDir.z * mapDist,
        );
        this.vfx.spawnTracer(this.tmpMuzzlePos, hitPt, tracerStyle);
        this.vfx.spawnImpact(hitPt, this.tmpMapNormal, false, isMythic);
      } else {
        const farEnd = new Vec3(
          this.cameraPos.x + this.tmpRayDir.x * 60,
          this.cameraPos.y + this.tmpRayDir.y * 60,
          this.cameraPos.z + this.tmpRayDir.z * 60,
        );
        this.vfx.spawnTracer(this.tmpMuzzlePos, farEnd, tracerStyle);
      }
    }

    if (botDmgTotals.size > 0) {
      let anyHeadshot = false;
      let anyKilled = false;
      for (const [bot, info] of botDmgTotals.entries()) {
        if (!bot.alive) continue;
        const killed = this.botManager.damageBot(
          bot,
          info.dmg,
          this.playerPos,
          isMythic ? BotDeathStyle.DIAMOND : BotDeathStyle.NORMAL,
          'player',
        );
        if (info.headshot) anyHeadshot = true;
        if (killed) {
          anyKilled = true;
          this.playerKills++;
          if (isMythic) {
            this.vfx.spawnCrystalFreezeBurst(bot.position);
            this.sound.playCrystalFreeze();
          } else {
            this.sound.playDeathGroan(bot.position.distanceTo(this.cameraPos));
          }
          if (isTeamMode) this.blueScore++;
          else this.blueScore = Math.max(this.blueScore, this.playerKills);
          this.pushKillFeed(
            this.playerName,
            playerTeam,
            bot.name,
            bot.team,
            cfg.name,
            info.headshot,
          );
          this.emitBanner(
            isMythic && info.headshot
              ? 'MYTHIC HEADSHOT SHATTER!'
              : isMythic
                ? 'CRYSTAL SHATTER KILL!'
                : info.headshot
                  ? 'HEADSHOT KILL!'
                  : `ELIMINATED ${bot.name}`,
            info.headshot ? 150 : 100,
            info.headshot,
          );
        }
      }
      this.sound.playBulletBodyImpact(anyHeadshot);
      this.sound.playHitmarker(anyHeadshot, anyKilled);
      this.emitHitmarker(anyHeadshot, anyKilled);
      if (anyKilled) this.checkScoreVictory();
    }
  }

  private pickupLootInternal(item: GroundLootItem): void {
    if (item.kind === LootKind.MEDKIT) {
      if (this.medkitCount >= GameConstants.MAX_MEDKITS) {
        this.emitBanner(
          `MEDKIT CAPACITY FULL (${GameConstants.MAX_MEDKITS}/${GameConstants.MAX_MEDKITS})`,
          0,
          false,
        );
        return;
      }
      this.medkitCount++;
      this.sound.playLootPickup();
      this.supplyDrops.removeLootItem(item);
      this.emitBanner('PICKED UP MEDKIT [+1]', 0, true);
    } else if (item.kind === LootKind.AMMO) {
      if (this.selectedMode === GameMode.KNIVES || !item.weaponId) return;
      const amt = item.ammoAmount ?? 30;
      const st = this.ammoState.get(item.weaponId)!;
      st.reserve += amt;
      this.sound.playLootPickup();
      this.supplyDrops.removeLootItem(item);
      this.emitBanner(
        `AMMO PICKUP: ${GameConstants.WEAPONS[item.weaponId].name} (+${amt})`,
        0,
        false,
      );
    } else if (item.kind === LootKind.WEAPON) {
      if (this.selectedMode === GameMode.KNIVES || !item.weaponId) return;
      const wId = item.weaponId;
      const cfg = GameConstants.WEAPONS[wId];
      if (this.loadoutWeapons[0] === wId) {
        this.ammoState.get(wId)!.reserve += cfg.magSize * 2;
        this.switchToSlotInternal(0, true);
      } else if (this.loadoutWeapons[1] === wId) {
        this.ammoState.get(wId)!.reserve += cfg.magSize * 2;
        this.switchToSlotInternal(1, true);
      } else {
        const targetSlot = this.activeSlot === 1 ? 1 : 0;
        this.loadoutWeapons =
          targetSlot === 0
            ? [wId, this.loadoutWeapons[1]]
            : [this.loadoutWeapons[0], wId];
        const st = this.ammoState.get(wId)!;
        st.mag = cfg.magSize;
        st.reserve = Math.max(st.reserve, cfg.magSize * 3);
        this.switchToSlotInternal(targetSlot, true);
        this.publishLobbyUi();
      }
      this.sound.playLootPickup();
      this.supplyDrops.removeLootItem(item);
      this.emitBanner(`EQUIPPED ${cfg.name}`, 0, true);
    }
  }

  private applyPlayerDamage(amount: number, attacker: BotAgent, headshot = false): void {
    if (!this.playerAlive || this.gamePhase !== GamePhase.PLAYING) return;
    this.playerHealth = Math.max(0, this.playerHealth - amount);
    this.cameraShake = headshot ? 0.032 : 0.022;
    this.sound.playHurt();
    this.damageFlashChannel.set(this.damageFlashChannel.get() + 1);

    if (this.playerHealth <= 0) {
      this.playerAlive = false;
      this.playerDeaths++;
      this.playerRespawnTimer = 3.0;
      this.deathElapsed = 0;
      this.deathStartEye = this.currentEyeHeight;
      this.deathRollDir = Math.random() < 0.5 ? 1 : -1;
      this.isAds = false;
      this.autoAdsHoldTimer = 0;
      this.isReloading = false;
      this.shotgunReloadStage = 0;
      this.shotgunInterruptToFire = false;
      this.isHealing = false;
      this.healTimer = 0;
      this.firingHeld = false;
      this.fireJustPressed = false;
      this.fireJustReleased = false;
      this.sniperAimPendingFire = false;
      this.sound.playDeathGroan(0);
      attacker.kills++;

      const isTeamMode =
        this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
      if (isTeamMode) this.redScore++;
      const attackerWeaponName = attacker.holdingMelee
        ? GameConstants.MELEES[attacker.meleeId].name
        : GameConstants.WEAPONS[attacker.weapon].name;
      this.pushKillFeed(
        attacker.name,
        attacker.team,
        this.playerName,
        isTeamMode ? Team.BLUE : Team.FFA,
        attackerWeaponName,
        headshot,
      );
      this.checkScoreVictory();
    }
  }

  private handleBotKilledBot(
    killer: BotAgent,
    victim: BotAgent,
    headshot = false,
  ): void {
    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
    if (isTeamMode) {
      if (killer.team === Team.BLUE) this.blueScore++;
      else if (killer.team === Team.RED) this.redScore++;
    } else {
      this.redScore = Math.max(this.redScore, killer.kills);
    }
    const weaponName = killer.holdingMelee
      ? GameConstants.MELEES[killer.meleeId].name
      : GameConstants.WEAPONS[killer.weapon].name;
    this.pushKillFeed(killer.name, killer.team, victim.name, victim.team, weaponName, headshot);
    this.checkScoreVictory();
  }

  private pushKillFeed(
    killerName: string,
    killerTeam: Team,
    victimName: string,
    victimTeam: Team,
    weaponName: string,
    headshot: boolean,
  ): void {
    this.killFeed.push({
      id: this.killFeedSeq++,
      killerName,
      killerTeam,
      victimName,
      victimTeam,
      weaponName,
      headshot,
      timestampMs: Date.now(),
    });
    if (this.killFeed.length > 5) this.killFeed.shift();
  }

  private checkScoreVictory(): void {
    const target = GameConstants.GAME_MODES[this.selectedMode].targetScore;
    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
    if (isTeamMode) {
      if (this.blueScore >= target || this.redScore >= target) {
        this.finishMatchInternal();
      }
    } else {
      let topBotKills = 0;
      for (const b of this.botManager.bots) {
        if (b.kills > topBotKills) topBotKills = b.kills;
      }
      if (this.playerKills >= target || topBotKills >= target) {
        this.finishMatchInternal();
      }
    }
  }

  private finishMatchInternal(): void {
    if (this.gamePhase === GamePhase.GAMEOVER) return;
    this.gamePhase = GamePhase.GAMEOVER;
    this.isAds = false;
    this.autoAdsHoldTimer = 0;
    this.isHealing = false;
    this.firingHeld = false;
    this.fireJustPressed = false;
    this.fireJustReleased = false;
    this.sniperAimPendingFire = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.scoreboardChannel.set(false);

    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;
    let victory: boolean;
    if (isTeamMode) {
      victory = this.blueScore >= this.redScore;
    } else {
      let topBot = 0;
      for (const b of this.botManager.bots) {
        if (b.kills > topBot) topBot = b.kills;
      }
      victory = this.playerKills >= topBot;
    }

    this.sound.playMatchEnd(victory);
    const snap = this.buildSnapshot();
    this.hudChannel.set(snap);
    this.phaseChannel.set(GamePhase.GAMEOVER);
    this.victoryChannel.set({ victory, snapshot: snap });
  }

  private createEmptyHudSnapshot(): HudSnapshot {
    return {
      health: 100,
      maxHealth: 100,
      ammoInMag: 30,
      ammoReserve: 150,
      isReloading: false,
      reloadProgress: 0,
      isSwapping: false,
      activeSlot: 0,
      activeWeapon: WeaponId.M4A1,
      activeMelee: MeleeId.KNIFE,
      isMeleeEquipped: false,
      isMedkitEquipped: false,
      medkitCount: 0,
      maxMedkits: GameConstants.MAX_MEDKITS,
      isHealing: false,
      healProgress: 0,
      meleeReachMeters: GameConstants.MELEES[MeleeId.KNIFE].reach,
      loadoutWeapons: [WeaponId.M4A1, WeaponId.AWP],
      isAds: false,
      adsBlend: 0,
      isSniperReleaseFire: false,
      isSliding: false,
      stamina: 1,
      currentFps: 60,
      blueScore: 0,
      redScore: 0,
      targetScore: 30,
      timeRemaining: GameConstants.MATCH_DURATION_SECONDS,
      gameMode: GameMode.TDM,
      playerKills: 0,
      playerDeaths: 0,
      playerName: 'YOU (GHOST)',
      isDead: false,
      respawnTimer: 0,
      crosshairSpread: 12,
      nearbyInteractPrompt: null,
      nearbyInteractKind: null,
      playerX: 0,
      playerZ: 0,
      playerYaw: 0,
      radarEntities: [],
      supplyDropsOnRadar: [],
      killFeed: [],
      scoreboard: [],
    };
  }

  private buildSnapshot(): HudSnapshot {
    const cfg = GameConstants.WEAPONS[this.activeWeapon];
    const ammo = this.ammoState.get(this.activeWeapon)!;
    const modeCfg = GameConstants.GAME_MODES[this.selectedMode];
    const isTeamMode =
      this.selectedMode === GameMode.TDM || this.selectedMode === GameMode.KNIVES;

    const scoreboard: ScoreboardEntry[] = [
      {
        id: 'player',
        name: this.playerName,
        team: isTeamMode ? Team.BLUE : Team.FFA,
        kills: this.playerKills,
        deaths: this.playerDeaths,
        isPlayer: true,
      },
      ...this.botManager.bots.map((b) => ({
        id: b.id,
        name: b.name,
        team: b.team,
        kills: b.kills,
        deaths: b.deaths,
        isPlayer: false,
      })),
    ];
    scoreboard.sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);

    let topFfaBot = 0;
    for (const b of this.botManager.bots) {
      if (b.kills > topFfaBot) topFfaBot = b.kills;
    }

    let nearbyPrompt: string | null = null;
    let nearbyKind: string | null = null;
    if (this.nearbyCrate) {
      nearbyPrompt = 'OPEN SUPPLY CRATE';
      nearbyKind = 'crate';
    } else if (this.nearbyLoot) {
      nearbyPrompt = `PICK UP • ${this.nearbyLoot.labelFa}`;
      nearbyKind = this.nearbyLoot.kind.toLowerCase();
    }

    const settings = this.settingsChannel.get();
    const effectiveAds =
      this.isAds || (settings.autoAdsOnFire && this.autoAdsHoldTimer > 0);
    const spreadPx =
      this.activeSlot === 2
        ? this.meleeAttackTimer > 0
          ? 20
          : 8
        : this.activeSlot === 3
          ? 6
          : effectiveAds
            ? 4
            : this.firingHeld
              ? 24
              : 12;

    const reloadProg = !this.isReloading
      ? 0
      : this.activeWeapon === WeaponId.SHOTGUN
        ? Math3D.clamp(ammo.mag / Math.max(1, cfg.magSize), 0.05, 1)
        : Math3D.clamp(1 - this.reloadTimer / cfg.reloadTime, 0, 1);

    const radarEntities: RadarEntity[] = [];
    for (const b of this.botManager.bots) {
      if (!b.alive) continue;
      radarEntities.push({
        x: b.position.x,
        z: b.position.z,
        yaw: b.yaw,
        team: b.team,
        isFriendly: isTeamMode && b.team === Team.BLUE,
      });
    }

    return {
      health: this.playerHealth,
      maxHealth: this.playerMaxHealth,
      ammoInMag: ammo.mag,
      ammoReserve: ammo.reserve,
      isReloading: this.isReloading,
      reloadProgress: reloadProg,
      isSwapping: this.isSwapping,
      activeSlot: this.activeSlot,
      activeWeapon: this.activeWeapon,
      activeMelee: this.selectedMelee,
      isMeleeEquipped: this.activeSlot === 2,
      isMedkitEquipped: this.activeSlot === 3,
      medkitCount: this.medkitCount,
      maxMedkits: GameConstants.MAX_MEDKITS,
      isHealing: this.isHealing,
      healProgress: this.isHealing
        ? Math3D.clamp(1 - this.healTimer / GameConstants.MEDKIT_USE_DURATION, 0, 1)
        : 0,
      meleeReachMeters: GameConstants.MELEES[this.selectedMelee].reach,
      loadoutWeapons: [this.loadoutWeapons[0], this.loadoutWeapons[1]],
      isAds: effectiveAds,
      adsBlend: this.adsBlend,
      isSniperReleaseFire:
        this.activeSlot < 2 && cfg.isSniperScope && settings.autoAdsOnFire,
      isSliding: this.slideTimer > 0,
      stamina: this.playerStamina,
      currentFps: this.currentFps,
      blueScore: isTeamMode ? this.blueScore : this.playerKills,
      redScore: isTeamMode ? this.redScore : topFfaBot,
      targetScore: modeCfg.targetScore,
      timeRemaining: this.timeRemaining,
      gameMode: this.selectedMode,
      playerKills: this.playerKills,
      playerDeaths: this.playerDeaths,
      playerName: this.playerName,
      isDead: !this.playerAlive,
      respawnTimer: Math.max(0, this.playerRespawnTimer),
      crosshairSpread: spreadPx,
      nearbyInteractPrompt: nearbyPrompt,
      nearbyInteractKind: nearbyKind,
      playerX: this.playerPos.x,
      playerZ: this.playerPos.z,
      playerYaw: this.yaw,
      radarEntities,
      supplyDropsOnRadar: this.supplyDrops.getRadarMarkers(),
      killFeed: [...this.killFeed],
      scoreboard,
    };
  }

  private emitHud(): void {
    this.hudChannel.set(this.buildSnapshot());
  }

  private loadSavedSettings(): GameSettings {
    const raw = readStorage(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        graphicsQuality: GraphicsQuality.HIGH,
        targetFps: 60,
        sensitivity: 4.8,
        botDifficulty: BotDifficulty.NORMAL,
        autoAdsOnFire: false,
      };
    }
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const gq = Object.values(GraphicsQuality).find((v) => v === obj.graphicsQuality);
      const diff = Object.values(BotDifficulty).find((v) => v === obj.botDifficulty);
      const fps =
        typeof obj.targetFps === 'number' && GameConstants.FPS_OPTIONS.includes(obj.targetFps)
          ? obj.targetFps
          : 60;
      return {
        graphicsQuality: gq ?? GraphicsQuality.HIGH,
        targetFps: fps,
        sensitivity: Math3D.clamp(
          typeof obj.sensitivity === 'number' ? obj.sensitivity : 4.8,
          1,
          10,
        ),
        botDifficulty: diff ?? BotDifficulty.NORMAL,
        autoAdsOnFire: Boolean(obj.autoAdsOnFire),
      };
    } catch {
      return {
        graphicsQuality: GraphicsQuality.HIGH,
        targetFps: 60,
        sensitivity: 4.8,
        botDifficulty: BotDifficulty.NORMAL,
        autoAdsOnFire: false,
      };
    }
  }

  private saveSettings(s: GameSettings): void {
    writeStorage(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({
        graphicsQuality: s.graphicsQuality,
        targetFps: s.targetFps,
        sensitivity: s.sensitivity,
        botDifficulty: s.botDifficulty,
        autoAdsOnFire: s.autoAdsOnFire,
      }),
    );
  }

  private loadSavedHudLayout(): HudLayoutConfig {
    const base = {} as HudLayoutConfig;
    for (const id of Object.values(HudControlId)) {
      base[id] = { ...GameConstants.DEFAULT_HUD_LAYOUT[id] };
    }
    const raw = readStorage(HUD_LAYOUT_STORAGE_KEY);
    if (!raw) return base;
    try {
      const obj = JSON.parse(raw) as Record<string, Partial<HudControlPlacement>>;
      for (const id of Object.values(HudControlId)) {
        const p = obj[id];
        if (!p) continue;
        base[id] = {
          xPct: Math3D.clamp(p.xPct ?? base[id].xPct, 4, 96),
          yPct: Math3D.clamp(p.yPct ?? base[id].yPct, 8, 95),
          scale: Math3D.clamp(p.scale ?? 1.0, 0.65, 1.5),
        };
      }
      return base;
    } catch {
      return base;
    }
  }

  private saveHudLayout(layout: HudLayoutConfig): void {
    writeStorage(HUD_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  }

  private loadSavedLoadoutState(): void {
    const raw = readStorage(LOADOUT_STORAGE_KEY);
    if (!raw) return;
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const slot0 =
        Object.values(WeaponId).find((v) => v === obj.slot0Weapon) ?? WeaponId.M4A1;
      let slot1 =
        Object.values(WeaponId).find((v) => v === obj.slot1Weapon) ?? WeaponId.AWP;
      if (slot0 === slot1) {
        slot1 = slot0 === WeaponId.AWP ? WeaponId.M4A1 : WeaponId.AWP;
      }
      this.savedLoadoutWeapons = [slot0, slot1];
      this.loadoutWeapons = [slot0, slot1];
      this.activeLobbySlot = obj.activeLobbySlot === 1 ? 1 : 0;
      this.selectedWeapon =
        Object.values(WeaponId).find((v) => v === obj.selectedWeapon) ??
        (this.activeLobbySlot === 0 ? slot0 : slot1);
      this.selectedMelee =
        Object.values(MeleeId).find((v) => v === obj.selectedMelee) ?? MeleeId.KNIFE;
      this.lobbyShowcaseMode = obj.lobbyShowcaseMode === 'melee' ? 'melee' : 'gun';
      this.selectedSkin =
        Object.values(SkinId).find((v) => v === obj.selectedSkin) ?? SkinId.MATTE_BLACK;
      this.selectedMap =
        Object.values(MapId).find((v) => v === obj.selectedMap) ?? MapId.NUKETOWN;
      this.selectedMode =
        Object.values(GameMode).find((v) => v === obj.selectedMode) ?? GameMode.TDM;
      const isMuted = Boolean(obj.muted);
      this.mutedChannel.set(isMuted);
      this.sound.setMuted(isMuted);
      this.activeWeapon = this.activeLobbySlot === 0 ? slot0 : slot1;
    } catch {
      // Ignore corrupt saved loadout
    }
  }

  private saveLoadoutState(): void {
    writeStorage(
      LOADOUT_STORAGE_KEY,
      JSON.stringify({
        slot0Weapon: this.savedLoadoutWeapons[0],
        slot1Weapon: this.savedLoadoutWeapons[1],
        activeLobbySlot: this.activeLobbySlot,
        selectedWeapon: this.selectedWeapon,
        selectedMelee: this.selectedMelee,
        lobbyShowcaseMode: this.lobbyShowcaseMode,
        selectedSkin: this.selectedSkin,
        selectedMap: this.selectedMap,
        selectedMode: this.selectedMode,
        muted: this.mutedChannel.get(),
      }),
    );
  }

  release(): void {
    this.sound.release();
  }
}

export const gameEngine = new GameEngine();
