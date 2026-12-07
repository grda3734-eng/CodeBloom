import { GameConstants } from '../model/gameConstants';
import { MeleeId, WeaponId } from '../model/gameModels';

const SAMPLE_RATE = 22050;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly pcmCache = new Map<string, Float32Array>();
  private muted = false;
  private stepParity = 0;
  private prebaked = false;
  private rngSeed = 42;

  constructor() {
    this.prebakeCoreSounds();
  }

  private rand(): number {
    // Deterministic fast LCG for repeatable procedural SFX
    this.rngSeed = (this.rngSeed * 1664525 + 1013904223) >>> 0;
    return this.rngSeed / 4294967296;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.72;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.72, this.ctx.currentTime);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  start(): void {
    this.ensureContext();
  }

  release(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.bufferCache.clear();
    }
  }

  private playBuffer(key: string, gain: number): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    let audioBuf = this.bufferCache.get(key);
    if (!audioBuf) {
      const pcm = this.pcmCache.get(key);
      if (!pcm) return;
      audioBuf = ctx.createBuffer(1, pcm.length, SAMPLE_RATE);
      const ch = audioBuf.getChannelData(0);
      for (let i = 0; i < pcm.length; i++) {
        ch[i] = Math.max(-0.98, Math.min(0.98, pcm[i]));
      }
      this.bufferCache.set(key, audioBuf);
    }

    try {
      const src = ctx.createBufferSource();
      src.buffer = audioBuf;
      const g = ctx.createGain();
      g.gain.value = Math.max(0.02, Math.min(1.0, gain));
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
    } catch {
      // Ignore transient WebAudio errors
    }
  }

  private prebakeCoreSounds(): void {
    if (this.prebaked) return;
    this.prebaked = true;

    for (const w of Object.values(WeaponId)) {
      this.pcmCache.set(`shot_${w}_1`, this.synthShot(w, true));
      this.pcmCache.set(`shot_${w}_0`, this.synthShot(w, false));
      if (w !== WeaponId.SHOTGUN) {
        this.pcmCache.set(`reload_${w}`, this.synthWeaponReload(w));
      }
    }
    this.pcmCache.set('shotgun_shell', this.synthShotgunShellInsert());
    this.pcmCache.set('shotgun_pump', this.synthShotgunPump());
    this.pcmCache.set('equip', this.synthEquip());
    this.pcmCache.set('empty', this.synthClick(1500, 0.16));
    this.pcmCache.set('hm_0_0', this.synthHitmarker(false, false));
    this.pcmCache.set('hm_1_0', this.synthHitmarker(true, false));
    this.pcmCache.set('hm_0_1', this.synthHitmarker(false, true));
    this.pcmCache.set('hm_1_1', this.synthHitmarker(true, true));
    this.pcmCache.set('body_0', this.synthBodyImpact(false));
    this.pcmCache.set('body_1', this.synthBodyImpact(true));
    for (const m of Object.values(MeleeId)) {
      this.pcmCache.set(`swing_${m}_0`, this.synthMeleeSwing(m, false));
      this.pcmCache.set(`swing_${m}_1`, this.synthMeleeSwing(m, true));
      this.pcmCache.set(`mhit_${m}_flesh`, this.synthMeleeHit(m, 'flesh'));
      this.pcmCache.set(`mhit_${m}_head`, this.synthMeleeHit(m, 'head'));
      this.pcmCache.set(`mhit_${m}_wall`, this.synthMeleeHit(m, 'wall'));
    }
    this.pcmCache.set('hurt', this.synthHurt());
    this.pcmCache.set('step_0', this.synthFootstep(false, 0));
    this.pcmCache.set('step_1', this.synthFootstep(false, 1));
    this.pcmCache.set('step_sprint_0', this.synthFootstep(true, 0));
    this.pcmCache.set('step_sprint_1', this.synthFootstep(true, 1));
    this.pcmCache.set('land', this.synthLand(false));
    this.pcmCache.set('land_heavy', this.synthLand(true));
    this.pcmCache.set('slide', this.synthSlide());
    this.pcmCache.set('jump', this.synthJump());
    this.pcmCache.set('breath_light', this.synthBreath(false));
    this.pcmCache.set('breath_heavy', this.synthBreath(true));
    this.pcmCache.set('heartbeat', this.synthHeartbeat());
    this.pcmCache.set('casing', this.synthCasingClink());
    this.pcmCache.set('crystal_freeze', this.synthCrystalFreeze());
    this.pcmCache.set('crystal_crack', this.synthCrystalCrack());
    this.pcmCache.set('crystal', this.synthCrystalShatter());
    this.pcmCache.set('death', this.synthDeathGroan());
    this.pcmCache.set('ui', this.synthUiClick());
    this.pcmCache.set('deploy', this.synthDeploy());
    this.pcmCache.set('win', this.synthMatchEnd(true));
    this.pcmCache.set('lose', this.synthMatchEnd(false));
    this.pcmCache.set('airdrop', this.synthParachuteCue());
    this.pcmCache.set('crate', this.synthCrateOpen());
    this.pcmCache.set('loot', this.synthLootPickup());
    this.pcmCache.set('medkit', this.synthMedkitHeal());
  }

  playShot(weapon: WeaponId, volumeScale = 1.0): void {
    const localFlag = volumeScale > 0.5 ? '1' : '0';
    this.playBuffer(`shot_${weapon}_${localFlag}`, volumeScale);
  }

  playBotShot(weapon: WeaponId, distance: number): void {
    const atten = Math.max(0.04, 1 - distance / 58);
    if (atten <= 0.04) return;
    this.playShot(weapon, atten * 0.48);
  }

  playReload(weaponId: WeaponId): void {
    if (weaponId === WeaponId.SHOTGUN) {
      this.playShotgunShellInsert();
      return;
    }
    const key = `reload_${weaponId}`;
    if (!this.pcmCache.has(key)) {
      this.pcmCache.set(key, this.synthWeaponReload(weaponId));
    }
    this.playBuffer(key, 0.82);
  }

  playShotgunShellInsert(): void {
    this.playBuffer('shotgun_shell', 0.82);
  }

  playShotgunPump(): void {
    this.playBuffer('shotgun_pump', 0.86);
  }

  playWeaponEquip(): void {
    this.playBuffer('equip', 0.72);
  }

  playEmptyClick(): void {
    this.playBuffer('empty', 0.7);
  }

  playHitmarker(headshot: boolean, killed: boolean): void {
    this.playBuffer(`hm_${headshot ? 1 : 0}_${killed ? 1 : 0}`, 0.85);
  }

  playBulletBodyImpact(headshot: boolean): void {
    this.playBuffer(`body_${headshot ? 1 : 0}`, 0.85);
  }

  playMeleeSwing(meleeId: MeleeId, heavy: boolean): void {
    this.playBuffer(`swing_${meleeId}_${heavy ? 1 : 0}`, 0.85);
  }

  playMeleeHit(meleeId: MeleeId, hitType: string): void {
    this.playBuffer(`mhit_${meleeId}_${hitType}`, 0.85);
  }

  playHurt(): void {
    this.playBuffer('hurt', 0.82);
  }

  playFootstep(sprinting: boolean): void {
    this.stepParity = 1 - this.stepParity;
    const key = sprinting
      ? `step_sprint_${this.stepParity}`
      : `step_${this.stepParity}`;
    this.playBuffer(key, sprinting ? 0.56 : 0.38);
  }

  playLandImpact(impactSpeed = 7): void {
    const heavy = impactSpeed > 9.5;
    this.playBuffer(heavy ? 'land_heavy' : 'land', heavy ? 0.86 : 0.72);
  }

  playSlide(): void {
    this.playBuffer('slide', 0.72);
  }

  playJumpTakeoff(): void {
    this.playBuffer('jump', 0.78);
  }

  playPlayerBreath(heavy: boolean, volume = 0.52): void {
    this.playBuffer(heavy ? 'breath_heavy' : 'breath_light', volume);
  }

  playLowHpHeartbeat(volume = 0.65): void {
    this.playBuffer('heartbeat', volume);
  }

  playCasingClink(): void {
    this.playBuffer('casing', 0.24);
  }

  playCrystalFreeze(): void {
    this.playBuffer('crystal_freeze', 0.85);
  }

  playCrystalCrack(distance = 0): void {
    const vol =
      distance <= 0 ? 0.86 : Math.max(0.08, (1 - distance / 46) * 0.82);
    if (vol <= 0.08) return;
    this.playBuffer('crystal_crack', vol);
  }

  playCrystalShatter(distance = 0): void {
    const vol =
      distance <= 0 ? 0.92 : Math.max(0.08, (1 - distance / 46) * 0.88);
    if (vol <= 0.08) return;
    this.playBuffer('crystal', vol);
  }

  playDeathGroan(distance = 0): void {
    const vol =
      distance <= 0 ? 0.85 : Math.max(0.06, (1 - distance / 42) * 0.72);
    if (vol <= 0.06) return;
    this.playBuffer('death', vol);
  }

  playUiClick(): void {
    this.playBuffer('ui', 0.55);
  }

  playDeploy(): void {
    this.playBuffer('deploy', 0.75);
  }

  playMatchEnd(victory: boolean): void {
    this.playBuffer(victory ? 'win' : 'lose', 0.75);
  }

  playParachuteDropCue(): void {
    this.playBuffer('airdrop', 0.7);
  }

  playCrateOpen(): void {
    this.playBuffer('crate', 0.8);
  }

  playLootPickup(): void {
    this.playBuffer('loot', 0.72);
  }

  playMedkitHeal(): void {
    this.playBuffer('medkit', 0.75);
  }

  private makeBuf(durSec: number): Float32Array {
    return new Float32Array(Math.max(1, Math.floor(SAMPLE_RATE * durSec)));
  }

  private addTone(
    buf: Float32Array,
    startSec: number,
    durSec: number,
    f0: number,
    f1: number,
    amp: number,
    wave = 0,
  ): void {
    const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
    const len = Math.max(1, Math.floor(durSec * SAMPLE_RATE));
    const endIdx = Math.min(buf.length, startIdx + len);
    let phase = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / len;
      const freq = f0 * Math.pow(f1 / Math.max(1, f0), t);
      phase += freq / SAMPLE_RATE;
      const p = phase - Math.floor(phase);
      let sample: number;
      if (wave === 1) sample = 1 - 4 * Math.abs(p - 0.5);
      else if (wave === 2) sample = 2 * p - 1;
      else if (wave === 3) sample = p < 0.5 ? 1 : -1;
      else sample = Math.sin(p * 2 * Math.PI);
      const env = Math.exp(-5.2 * t);
      buf[i] += sample * amp * env;
    }
  }

  private addFilteredNoise(
    buf: Float32Array,
    startSec: number,
    durSec: number,
    cutoff0: number,
    cutoff1: number,
    amp: number,
    highpass = false,
    decayRate = 4.8,
    attackFrac = 0.04,
  ): void {
    const startIdx = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
    const len = Math.max(1, Math.floor(durSec * SAMPLE_RATE));
    const endIdx = Math.min(buf.length, startIdx + len);
    let lp = 0;
    let prevIn = 0;
    let hp = 0;
    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / len;
      const white = this.rand() * 2 - 1;
      const fc = cutoff0 * Math.pow(cutoff1 / Math.max(20, cutoff0), t);
      const rc = 1 / (2 * Math.PI * fc);
      const dt = 1 / SAMPLE_RATE;
      const alpha = dt / (rc + dt);
      let filtered: number;
      if (highpass) {
        hp = (1 - alpha) * (hp + white - prevIn);
        prevIn = white;
        filtered = hp;
      } else {
        lp += alpha * (white - lp);
        filtered = lp;
      }
      const attack = attackFrac > 0 && t < attackFrac ? t / attackFrac : 1;
      const env = attack * Math.exp(-decayRate * Math.max(0, t - attackFrac));
      buf[i] += filtered * amp * env;
    }
  }

  private synthShot(w: WeaponId, isLocal: boolean): Float32Array {
    const dur =
      w === WeaponId.AWP ? 0.72 : w === WeaponId.SHOTGUN ? 0.56 : 0.3;
    const buf = this.makeBuf(dur);
    switch (w) {
      case WeaponId.M4A1:
        this.addTone(buf, 0, 0.12, 185, 44, 0.62, 1);
        this.addFilteredNoise(buf, 0, 0.18, 2200, 380, 0.72, false, 5.4);
        this.addFilteredNoise(buf, 0.04, 0.24, 900, 240, 0.24, false, 3.2);
        this.addTone(buf, 0.014, 0.03, 960, 260, 0.18, 3);
        break;
      case WeaponId.AK47:
        this.addTone(buf, 0, 0.16, 165, 36, 0.76, 2);
        this.addFilteredNoise(buf, 0, 0.21, 1480, 300, 0.8, false, 4.6);
        this.addFilteredNoise(buf, 0.05, 0.24, 820, 210, 0.26, false, 3.0);
        this.addTone(buf, 0.02, 0.036, 720, 310, 0.18, 3);
        break;
      case WeaponId.AK47_MYTHIC:
        this.addTone(buf, 0, 0.18, 175, 32, 0.78, 2);
        this.addTone(buf, 0, 0.14, 1950, 460, 0.3, 1);
        this.addTone(buf, 0.01, 0.2, 2640, 1480, 0.16, 0);
        this.addFilteredNoise(buf, 0, 0.22, 1850, 360, 0.78);
        break;
      case WeaponId.SHOTGUN:
        this.addTone(buf, 0, 0.3, 130, 24, 0.96, 0);
        this.addFilteredNoise(buf, 0, 0.42, 3400, 220, 0.96, false, 3.6);
        if (isLocal) {
          this.addTone(buf, 0.32, 0.045, 640, 270, 0.24, 3);
          this.addTone(buf, 0.43, 0.045, 910, 390, 0.26, 3);
        }
        break;
      case WeaponId.DEAGLE:
        this.addTone(buf, 0, 0.19, 255, 40, 0.84, 1);
        this.addFilteredNoise(buf, 0, 0.26, 2800, 440, 0.88);
        this.addTone(buf, 0.024, 0.038, 1520, 620, 0.22, 3);
        break;
      case WeaponId.AWP:
        this.addTone(buf, 0, 0.38, 145, 26, 0.96, 0);
        this.addFilteredNoise(buf, 0, 0.65, 4200, 240, 0.92, false, 3.2);
        if (isLocal) {
          this.addTone(buf, 0.36, 0.045, 1140, 480, 0.2, 3);
          this.addTone(buf, 0.49, 0.045, 840, 350, 0.22, 3);
        }
        break;
      case WeaponId.P90:
        this.addTone(buf, 0, 0.06, 290, 86, 0.42, 1);
        this.addFilteredNoise(buf, 0, 0.09, 3100, 880, 0.5);
        break;
      case WeaponId.MP5:
        this.addTone(buf, 0, 0.075, 235, 72, 0.46, 1);
        this.addFilteredNoise(buf, 0, 0.1, 2500, 680, 0.5);
        break;
    }
    return buf;
  }

  private synthClick(freq: number, amp: number): Float32Array {
    const buf = this.makeBuf(0.05);
    this.addTone(buf, 0, 0.045, freq, freq * 0.45, amp, 3);
    return buf;
  }

  private synthWeaponReload(weapon: WeaponId): Float32Array {
    const dur = GameConstants.WEAPONS[weapon].reloadTime;
    const buf = this.makeBuf(dur);
    switch (weapon) {
      case WeaponId.M4A1:
        this.addTone(buf, dur * 0.14, 0.035, 920, 410, 0.25, 3);
        this.addFilteredNoise(buf, dur * 0.16, 0.16, 1600, 700, 0.24);
        this.addTone(buf, dur * 0.56, 0.045, 460, 210, 0.34, 3);
        this.addFilteredNoise(buf, dur * 0.57, 0.09, 1100, 480, 0.22);
        this.addTone(buf, dur * 0.63, 0.035, 1180, 560, 0.26, 3);
        this.addFilteredNoise(buf, dur * 0.74, 0.11, 2200, 1300, 0.26, true);
        this.addTone(buf, dur * 0.77, 0.04, 1080, 520, 0.25, 3);
        this.addTone(buf, dur * 0.86, 0.045, 1480, 640, 0.34, 3);
        break;
      case WeaponId.AK47:
        this.addTone(buf, dur * 0.13, 0.04, 740, 310, 0.28, 3);
        this.addFilteredNoise(buf, dur * 0.16, 0.18, 1250, 460, 0.28);
        this.addTone(buf, dur * 0.5, 0.045, 620, 280, 0.24, 3);
        this.addTone(buf, dur * 0.58, 0.055, 310, 130, 0.42, 2);
        this.addFilteredNoise(buf, dur * 0.58, 0.1, 950, 350, 0.28);
        this.addFilteredNoise(buf, dur * 0.74, 0.13, 1900, 950, 0.32, true);
        this.addTone(buf, dur * 0.76, 0.045, 890, 390, 0.28, 3);
        this.addTone(buf, dur * 0.85, 0.05, 1220, 490, 0.36, 3);
        break;
      case WeaponId.AK47_MYTHIC:
        this.addTone(buf, dur * 0.12, 0.09, 1760, 880, 0.22, 0);
        this.addFilteredNoise(buf, dur * 0.15, 0.2, 2400, 900, 0.22, true);
        this.addTone(buf, dur * 0.54, 0.16, 660, 1320, 0.24, 1);
        this.addTone(buf, dur * 0.58, 0.18, 2217, 2640, 0.18, 0);
        this.addTone(buf, dur * 0.59, 0.05, 320, 140, 0.34, 2);
        this.addFilteredNoise(buf, dur * 0.74, 0.14, 3200, 1600, 0.26, true);
        this.addTone(buf, dur * 0.83, 0.2, 1480, 2960, 0.2, 0);
        this.addTone(buf, dur * 0.85, 0.05, 1320, 540, 0.3, 3);
        break;
      case WeaponId.MP5:
        this.addTone(buf, dur * 0.14, 0.035, 880, 390, 0.24, 3);
        this.addFilteredNoise(buf, dur * 0.16, 0.14, 1700, 750, 0.22);
        this.addTone(buf, dur * 0.55, 0.045, 440, 210, 0.32, 3);
        this.addTone(buf, dur * 0.61, 0.035, 1040, 510, 0.24, 3);
        this.addTone(buf, dur * 0.77, 0.055, 260, 95, 0.42, 1);
        this.addFilteredNoise(buf, dur * 0.77, 0.08, 2600, 1100, 0.36);
        this.addTone(buf, dur * 0.81, 0.045, 1680, 760, 0.36, 3);
        break;
      case WeaponId.P90:
        this.addTone(buf, dur * 0.12, 0.035, 1280, 640, 0.22, 3);
        this.addFilteredNoise(buf, dur * 0.15, 0.24, 2100, 1150, 0.22);
        this.addFilteredNoise(buf, dur * 0.48, 0.18, 1350, 2200, 0.2);
        this.addTone(buf, dur * 0.62, 0.045, 520, 230, 0.34, 3);
        this.addTone(buf, dur * 0.66, 0.035, 1460, 720, 0.28, 3);
        this.addFilteredNoise(buf, dur * 0.78, 0.1, 2000, 1200, 0.22, true);
        this.addTone(buf, dur * 0.85, 0.04, 1350, 610, 0.3, 3);
        break;
      case WeaponId.DEAGLE:
        this.addTone(buf, dur * 0.13, 0.03, 1320, 620, 0.24, 3);
        this.addFilteredNoise(buf, dur * 0.15, 0.12, 2400, 1200, 0.2, true);
        this.addTone(buf, dur * 0.56, 0.04, 540, 240, 0.34, 3);
        this.addTone(buf, dur * 0.61, 0.03, 1520, 780, 0.26, 3);
        this.addTone(buf, dur * 0.77, 0.04, 1180, 520, 0.28, 3);
        this.addTone(buf, dur * 0.85, 0.045, 1740, 760, 0.38, 3);
        this.addFilteredNoise(buf, dur * 0.85, 0.07, 2800, 1400, 0.26);
        break;
      case WeaponId.AWP:
        this.addTone(buf, dur * 0.12, 0.045, 620, 260, 0.3, 3);
        this.addFilteredNoise(buf, dur * 0.15, 0.2, 1100, 420, 0.26);
        this.addTone(buf, dur * 0.54, 0.06, 260, 110, 0.44, 2);
        this.addTone(buf, dur * 0.58, 0.04, 940, 440, 0.28, 3);
        this.addTone(buf, dur * 0.72, 0.038, 1240, 560, 0.28, 3);
        this.addFilteredNoise(buf, dur * 0.76, 0.11, 1850, 900, 0.26, true);
        this.addTone(buf, dur * 0.84, 0.045, 880, 370, 0.3, 3);
        this.addTone(buf, dur * 0.9, 0.045, 1120, 480, 0.34, 3);
        break;
      case WeaponId.SHOTGUN:
        return this.synthShotgunShellInsert();
    }
    return buf;
  }

  private synthShotgunShellInsert(): Float32Array {
    const buf = this.makeBuf(0.32);
    this.addTone(buf, 0.02, 0.032, 1240, 540, 0.28, 3);
    this.addTone(buf, 0.09, 0.085, 235, 82, 0.46, 1);
    this.addFilteredNoise(buf, 0.08, 0.11, 1450, 520, 0.3);
    this.addTone(buf, 0.2, 0.035, 1520, 680, 0.3, 3);
    return buf;
  }

  private synthShotgunPump(): Float32Array {
    const buf = this.makeBuf(0.38);
    this.addFilteredNoise(buf, 0.02, 0.12, 1800, 880, 0.3, true);
    this.addTone(buf, 0.04, 0.045, 680, 290, 0.34, 3);
    this.addFilteredNoise(buf, 0.18, 0.13, 2100, 750, 0.34);
    this.addTone(buf, 0.2, 0.055, 960, 380, 0.42, 3);
    this.addTone(buf, 0.22, 0.09, 220, 75, 0.36, 1);
    return buf;
  }

  private synthEquip(): Float32Array {
    const buf = this.makeBuf(0.36);
    this.addFilteredNoise(buf, 0, 0.2, 900, 420, 0.22);
    this.addTone(buf, 0.18, 0.04, 960, 430, 0.22, 3);
    this.addTone(buf, 0.29, 0.04, 1320, 590, 0.26, 3);
    return buf;
  }

  private synthHitmarker(headshot: boolean, killed: boolean): Float32Array {
    const buf = this.makeBuf(0.24);
    this.addTone(
      buf,
      0,
      0.055,
      headshot ? 2100 : 1450,
      headshot ? 1100 : 720,
      0.36,
      0,
    );
    if (headshot) this.addTone(buf, 0, 0.14, 2900, 2400, 0.26, 1);
    if (killed) this.addTone(buf, 0.02, 0.18, 160, 55, 0.42, 0);
    return buf;
  }

  private synthBodyImpact(headshot: boolean): Float32Array {
    const buf = this.makeBuf(0.12);
    this.addTone(buf, 0, 0.085, headshot ? 195 : 148, 42, 0.64, 1);
    this.addFilteredNoise(buf, 0, 0.095, headshot ? 1350 : 880, 240, 0.74);
    if (headshot) this.addFilteredNoise(buf, 0, 0.085, 2750, 1900, 0.62, true);
    return buf;
  }

  private synthMeleeSwing(m: MeleeId, heavy: boolean): Float32Array {
    const dur = heavy ? 0.26 : 0.19;
    const buf = this.makeBuf(dur);
    const f0 =
      m === MeleeId.WRENCH
        ? heavy
          ? 520
          : 680
        : m === MeleeId.KATANA
          ? heavy
            ? 1850
            : 2300
          : heavy
            ? 1600
            : 2100;
    const f1 = m === MeleeId.WRENCH ? 170 : m === MeleeId.KATANA ? 520 : 640;
    this.addFilteredNoise(buf, 0, dur, f0, f1, heavy ? 0.58 : 0.42);
    return buf;
  }

  private synthMeleeHit(m: MeleeId, hitType: string): Float32Array {
    const buf = this.makeBuf(0.22);
    if (hitType === 'wall') {
      const freq =
        m === MeleeId.WRENCH ? 460 : m === MeleeId.KATANA ? 1780 : 1420;
      this.addTone(buf, 0, 0.045, freq, freq * 0.45, 0.36, 3);
      this.addTone(buf, 0.015, 0.045, freq * 1.45, freq * 0.65, 0.22, 3);
      return buf;
    }
    this.addTone(
      buf,
      0,
      m === MeleeId.WRENCH ? 0.18 : 0.11,
      m === MeleeId.WRENCH ? 140 : 185,
      34,
      0.8,
      1,
    );
    this.addFilteredNoise(
      buf,
      0,
      0.13,
      m === MeleeId.WRENCH ? 680 : 2100,
      m === MeleeId.WRENCH ? 190 : 580,
      0.72,
    );
    if (hitType === 'head' || m === MeleeId.WRENCH) {
      this.addTone(
        buf,
        0,
        0.04,
        hitType === 'head' ? 1950 : 620,
        320,
        0.28,
        3,
      );
    }
    return buf;
  }

  private synthHurt(): Float32Array {
    const buf = this.makeBuf(0.18);
    this.addTone(buf, 0, 0.14, 165, 75, 0.34, 1);
    this.addFilteredNoise(buf, 0, 0.16, 720, 240, 0.52);
    return buf;
  }

  private synthFootstep(sprinting: boolean, parity: number): Float32Array {
    const buf = this.makeBuf(0.12);
    this.addTone(
      buf,
      0,
      0.065,
      parity === 0 ? 98 : 88,
      38,
      sprinting ? 0.34 : 0.2,
      0,
    );
    this.addFilteredNoise(
      buf,
      0,
      0.09,
      parity === 0 ? 560 : 480,
      180,
      sprinting ? 0.36 : 0.22,
    );
    if (sprinting) {
      this.addFilteredNoise(buf, 0.02, 0.08, 1600, 900, 0.14, true);
    }
    return buf;
  }

  private synthLand(heavy: boolean): Float32Array {
    const buf = this.makeBuf(heavy ? 0.28 : 0.21);
    this.addTone(
      buf,
      0,
      0.19,
      heavy ? 115 : 98,
      30,
      heavy ? 0.62 : 0.44,
      0,
    );
    this.addTone(buf, 0.028, 0.12, 82, 28, heavy ? 0.4 : 0.26, 1);
    this.addFilteredNoise(buf, 0, 0.17, 640, 160, heavy ? 0.48 : 0.34);
    this.addFilteredNoise(
      buf,
      0.015,
      0.14,
      1550,
      820,
      heavy ? 0.22 : 0.14,
      true,
    );
    if (heavy) {
      this.addTone(buf, 0.01, 0.15, 145, 88, 0.26, 2);
    }
    return buf;
  }

  private synthSlide(): Float32Array {
    const buf = this.makeBuf(0.56);
    this.addTone(buf, 0, 0.14, 130, 52, 0.28, 0);
    this.addFilteredNoise(buf, 0, 0.52, 1650, 340, 0.44, false, 3.2, 0.06);
    this.addFilteredNoise(buf, 0.02, 0.42, 2600, 1150, 0.2, true, 3.6);
    return buf;
  }

  private synthJump(): Float32Array {
    const buf = this.makeBuf(0.22);
    this.addTone(buf, 0, 0.1, 138, 64, 0.36, 0);
    this.addTone(buf, 0.02, 0.13, 158, 118, 0.18, 1);
    this.addFilteredNoise(buf, 0, 0.16, 580, 1850, 0.28, false, 4.2);
    this.addFilteredNoise(buf, 0.03, 0.15, 920, 620, 0.2, false, 4.8, 0.15);
    return buf;
  }

  private synthBreath(heavy: boolean): Float32Array {
    const dur = heavy ? 0.72 : 0.58;
    const buf = this.makeBuf(dur);
    const inDur = heavy ? 0.25 : 0.2;
    const exStart = inDur + 0.04;
    const exDur = dur - exStart;
    this.addFilteredNoise(
      buf,
      0,
      inDur,
      480,
      920,
      heavy ? 0.34 : 0.2,
      false,
      2.0,
      0.32,
    );
    this.addFilteredNoise(
      buf,
      exStart,
      exDur,
      heavy ? 840 : 680,
      310,
      heavy ? 0.42 : 0.25,
      false,
      2.6,
      0.18,
    );
    if (heavy) {
      this.addTone(buf, exStart + 0.02, exDur * 0.7, 155, 115, 0.09, 1);
    }
    return buf;
  }

  private synthHeartbeat(): Float32Array {
    const buf = this.makeBuf(0.46);
    this.addTone(buf, 0, 0.13, 64, 36, 0.52, 0);
    this.addTone(buf, 0.18, 0.15, 54, 32, 0.4, 0);
    return buf;
  }

  private synthCasingClink(): Float32Array {
    const buf = this.makeBuf(0.11);
    this.addTone(buf, 0, 0.06, 4280, 3920, 0.22, 0);
    this.addTone(buf, 0.038, 0.05, 4720, 4450, 0.14, 0);
    return buf;
  }

  private synthCrystalFreeze(): Float32Array {
    const buf = this.makeBuf(0.38);
    this.addTone(buf, 0, 0.2, 220, 64, 0.36, 0);
    this.addTone(buf, 0, 0.24, 1760, 2637.02, 0.2, 0);
    this.addTone(buf, 0.03, 0.26, 2637.02, 3520, 0.16, 1);
    this.addTone(buf, 0.07, 0.25, 3520, 4698.63, 0.14, 0);
    this.addFilteredNoise(buf, 0, 0.3, 3800, 5200, 0.22, true, 4.2);
    return buf;
  }

  private synthCrystalCrack(): Float32Array {
    const buf = this.makeBuf(0.45);
    const snapTimes = [0.0, 0.1, 0.2, 0.3, 0.38];
    snapTimes.forEach((t, idx) => {
      const f = 1480 + idx * 340;
      this.addTone(buf, t, 0.055, f, f * 0.42, 0.26 + idx * 0.03, 3);
      this.addFilteredNoise(buf, t, 0.075, 3200, 1400, 0.24 + idx * 0.03, true);
    });
    this.addTone(buf, 0.04, 0.4, 440, 1320, 0.18, 1);
    this.addTone(buf, 0.08, 0.36, 880, 2217.46, 0.16, 0);
    return buf;
  }

  private synthCrystalShatter(): Float32Array {
    const buf = this.makeBuf(0.58);
    this.addTone(buf, 0, 0.26, 195, 38, 0.5, 0);
    const chimes = [2217.46, 2793.83, 3322.44, 3951.07, 4434.92, 5274.04];
    chimes.forEach((freq, idx) => {
      this.addTone(buf, idx * 0.022, 0.3, freq, freq * 0.88, 0.22, 1);
    });
    const tinkles = [3135.96, 4186.01, 3729.31, 4698.63];
    tinkles.forEach((freq, idx) => {
      this.addTone(buf, 0.18 + idx * 0.075, 0.14, freq, freq * 0.94, 0.11, 0);
    });
    this.addFilteredNoise(buf, 0, 0.44, 3200, 1600, 0.32, true);
    return buf;
  }

  private synthDeathGroan(): Float32Array {
    const buf = this.makeBuf(0.62);
    this.addTone(buf, 0, 0.54, 145, 80, 0.42, 2);
    this.addFilteredNoise(buf, 0, 0.56, 920, 420, 0.22);
    this.addTone(buf, 0.34, 0.2, 88, 30, 0.52, 0);
    return buf;
  }

  private synthUiClick(): Float32Array {
    const buf = this.makeBuf(0.045);
    this.addTone(buf, 0, 0.04, 980, 520, 0.16, 0);
    return buf;
  }

  private synthDeploy(): Float32Array {
    const buf = this.makeBuf(0.42);
    [220, 330, 440].forEach((f, idx) => {
      this.addTone(buf, idx * 0.07, 0.25, f, f, 0.2, 1);
    });
    return buf;
  }

  private synthMatchEnd(victory: boolean): Float32Array {
    const buf = this.makeBuf(0.95);
    const notes = victory
      ? [392, 493.88, 587.33, 783.99]
      : [330, 293.66, 246.94, 196];
    notes.forEach((f, idx) => {
      this.addTone(buf, idx * 0.13, 0.44, f, f, 0.18, 1);
    });
    return buf;
  }

  private synthParachuteCue(): Float32Array {
    const buf = this.makeBuf(0.35);
    this.addTone(buf, 0, 0.18, 660, 660, 0.18, 0);
    this.addTone(buf, 0.11, 0.18, 880, 880, 0.18, 0);
    return buf;
  }

  private synthCrateOpen(): Float32Array {
    const buf = this.makeBuf(0.45);
    this.addTone(buf, 0, 0.04, 780, 360, 0.28, 3);
    this.addTone(buf, 0.08, 0.04, 1020, 460, 0.26, 3);
    this.addFilteredNoise(buf, 0.06, 0.35, 550, 1600, 0.26);
    return buf;
  }

  private synthLootPickup(): Float32Array {
    const buf = this.makeBuf(0.16);
    this.addTone(buf, 0, 0.04, 1180, 520, 0.2, 3);
    this.addTone(buf, 0.02, 0.12, 520, 980, 0.18, 1);
    return buf;
  }

  private synthMedkitHeal(): Float32Array {
    const buf = this.makeBuf(0.95);
    this.addFilteredNoise(buf, 0, 0.55, 1800, 1400, 0.16, true);
    [440, 554.37, 659.25].forEach((f, idx) => {
      this.addTone(buf, 0.25 + idx * 0.12, 0.35, f, f, 0.18, 0);
    });
    return buf;
  }
}
