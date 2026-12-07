export enum WeaponId {
  M4A1 = 'm4a1',
  AK47 = 'ak47',
  AK47_MYTHIC = 'ak47_mythic',
  MP5 = 'mp5',
  P90 = 'p90',
  SHOTGUN = 'shotgun',
  AWP = 'awp',
  DEAGLE = 'deagle',
}

export enum MeleeId {
  KNIFE = 'knife',
  WRENCH = 'wrench',
  KATANA = 'katana',
}

export enum SkinId {
  MATTE_BLACK = 'matte_black',
  GOLD = 'gold',
  RED_TIGER = 'red_tiger',
  CYBER_NEON = 'cyber_neon',
}

export enum MapId {
  NUKETOWN = 'nuketown',
  CARGO = 'cargo',
  KILLHOUSE = 'killhouse',
  BAZAAR = 'bazaar',
}

export enum GameMode {
  TDM = 'tdm',
  DEATHMATCH = 'deathmatch',
  KNIVES = 'knives',
}

export enum Team {
  BLUE = 'BLUE',
  RED = 'RED',
  FFA = 'FFA',
}

export enum GamePhase {
  LOBBY = 'LOBBY',
  PLAYING = 'PLAYING',
  PAUSED = 'PAUSED',
  GAMEOVER = 'GAMEOVER',
}

export enum GraphicsQuality {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  ULTRA = 'ultra',
}

export enum BotDifficulty {
  EASY = 'easy',
  NORMAL = 'normal',
  HARD = 'hard',
  VETERAN = 'veteran',
}

export enum HudControlId {
  STICK = 'stick',
  FIRE = 'fire',
  ADS = 'ads',
  JUMP = 'jump',
  CROUCH = 'crouch',
  RELOAD = 'reload',
  HEAL = 'heal',
  INTERACT = 'interact',
  SLOTS = 'slots',
}

export enum LootKind {
  WEAPON = 'WEAPON',
  AMMO = 'AMMO',
  MEDKIT = 'MEDKIT',
}

export enum SupplyDropState {
  FALLING = 'FALLING',
  LANDED = 'LANDED',
  OPENED = 'OPENED',
}

export interface WeaponStats {
  damage: number;
  fireRate: number;
  accuracy: number;
  mobility: number;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  categoryFa: string;
  descriptionFa: string;
  isMythic?: boolean;
  slot: number;
  damage: number;
  headshotMultiplier: number;
  rpm: number;
  automatic: boolean;
  pellets: number;
  magSize: number;
  reserveAmmo: number;
  reloadTime: number;
  adsFov: number;
  adsSpeed: number;
  moveSpeedMult: number;
  hipSpread: number;
  adsSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  range: number;
  isSniperScope: boolean;
  stats: WeaponStats;
}

export interface MeleeStats {
  damage: number;
  speed: number;
  reach: number;
  mobility: number;
}

export interface MeleeConfig {
  id: MeleeId;
  name: string;
  nameFa: string;
  categoryFa: string;
  descriptionFa: string;
  damage: number;
  heavyDamage: number;
  headshotMultiplier: number;
  cooldown: number;
  heavyCooldown: number;
  reach: number;
  moveSpeedMult: number;
  stats: MeleeStats;
}

export interface SkinConfig {
  id: SkinId;
  nameFa: string;
  nameEn: string;
  swatchColor: number;
  accentColor: number;
}

export interface MapConfig {
  id: MapId;
  nameEn: string;
  nameFa: string;
  subtitleFa: string;
  skyTop: number;
  skyBottom: number;
  fogColor: number;
  fogDensity: number;
  ambientSky: number;
  ambientGround: number;
  sunColor: number;
  sunIntensity: number;
  sunPosition: [number, number, number];
}

export interface BotDifficultyConfig {
  id: BotDifficulty;
  nameFa: string;
  nameEn: string;
  descFa: string;
  reactionTime: number;
  aimSpreadMult: number;
  hitAccuracyMult: number;
  turnSpeed: number;
  moveSpeedMult: number;
  evadeChance: number;
  slideChance: number;
  crouchPeekChance: number;
  leadTarget: number;
  burstMax: number;
  memoryDuration: number;
  visionRange: number;
}

export interface GameModeConfig {
  id: GameMode;
  nameFa: string;
  nameEn: string;
  targetScore: number;
  descFa: string;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ColliderBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isRamp: boolean;
  rampAxis: 'x' | 'z';
  rampSlope: number;
  hollowUnder: boolean;
  isCylinder: boolean;
  cx: number;
  cz: number;
  radius: number;
  rotY: number;
  halfW: number;
  halfD: number;
  cosY: number;
  sinY: number;
  blocksMovement: boolean;
  blocksBullets: boolean;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  targetFps: number;
  sensitivity: number;
  botDifficulty: BotDifficulty;
  autoAdsOnFire: boolean;
}

export interface HudControlPlacement {
  xPct: number;
  yPct: number;
  scale: number;
}

export type HudLayoutConfig = Record<HudControlId, HudControlPlacement>;

export interface KillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponName: string;
  headshot: boolean;
  timestampMs: number;
}

export interface ScoreboardEntry {
  id: string;
  name: string;
  team: Team;
  kills: number;
  deaths: number;
  isPlayer: boolean;
}

export interface RadarEntity {
  x: number;
  z: number;
  yaw: number;
  team: Team;
  isFriendly: boolean;
}

export interface SupplyDropRadarMarker {
  x: number;
  z: number;
  state: SupplyDropState;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  ammoInMag: number;
  ammoReserve: number;
  isReloading: boolean;
  reloadProgress: number;
  isSwapping: boolean;
  activeSlot: number;
  activeWeapon: WeaponId;
  activeMelee: MeleeId;
  isMeleeEquipped: boolean;
  isMedkitEquipped: boolean;
  medkitCount: number;
  maxMedkits: number;
  isHealing: boolean;
  healProgress: number;
  meleeReachMeters: number;
  loadoutWeapons: [WeaponId, WeaponId];
  isAds: boolean;
  adsBlend: number;
  isSniperReleaseFire: boolean;
  isSliding: boolean;
  stamina: number;
  currentFps: number;
  blueScore: number;
  redScore: number;
  targetScore: number;
  timeRemaining: number;
  gameMode: GameMode;
  playerKills: number;
  playerDeaths: number;
  playerName: string;
  isDead: boolean;
  respawnTimer: number;
  crosshairSpread: number;
  nearbyInteractPrompt: string | null;
  nearbyInteractKind: string | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  radarEntities: RadarEntity[];
  supplyDropsOnRadar: SupplyDropRadarMarker[];
  killFeed: KillFeedEntry[];
  scoreboard: ScoreboardEntry[];
}

export interface UiBannerEvent {
  id: number;
  text: string;
  points: number;
  highlight: boolean;
}

export interface HitmarkerEvent {
  id: number;
  headshot: boolean;
  killed: boolean;
}
