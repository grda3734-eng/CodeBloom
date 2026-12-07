import * as THREE from 'three';
import { MatTag } from '../engine/mapData';
import { SkinId, Team } from '../model/gameModels';

function argbToCss(argb: number): string {
  const a = ((argb >>> 24) & 0xff) / 255;
  const r = (argb >>> 16) & 0xff;
  const g = (argb >>> 8) & 0xff;
  const b = argb & 0xff;
  return a >= 0.999 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

function rgbCss(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, r | 0));
  const cg = Math.max(0, Math.min(255, g | 0));
  const cb = Math.max(0, Math.min(255, b | 0));
  return a >= 0.999 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}

class SeededRng {
  private s: number;
  constructor(seed: number) {
    this.s = seed | 0 || 1;
  }
  nextInt(bound?: number, max?: number): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x | 0;
    const u = (x >>> 0) / 4294967296;
    if (bound === undefined) return x | 0;
    if (max === undefined) return Math.floor(u * bound);
    return bound + Math.floor(u * (max - bound));
  }
  nextFloat(): number {
    let x = this.s;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.s = x | 0;
    return (x >>> 0) / 4294967296;
  }
  nextBoolean(): boolean {
    return this.nextFloat() < 0.5;
  }
}

function makeCanvas(w: number, h: number = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context');
  }
  return [canvas, ctx];
}

interface PbrSynthOptions {
  normalStrength?: number;
  roughnessRange?: [number, number];
  aoStrength?: number;
  invertHeight?: boolean;
  puddleThreshold?: number;
  waterRipple?: boolean;
  skipPbr?: boolean;
}

export class TextureStore {
  readonly mapTextures = new Map<MatTag, THREE.Texture>();
  readonly skinTextures = new Map<SkinId, THREE.Texture>();
  readonly pbrMaps = new Map<THREE.Texture, THREE.Texture>();

  gunMetalTex!: THREE.Texture;
  chromeSteelTex!: THREE.Texture;
  damascusBladeTex!: THREE.Texture;
  paracordWrapTex!: THREE.Texture;
  opticLensTex!: THREE.Texture;
  carbonFiberTex!: THREE.Texture;
  brassTex!: THREE.Texture;
  polymerTex!: THREE.Texture;
  woodOakTex!: THREE.Texture;
  sleeveTex!: THREE.Texture;
  gloveTex!: THREE.Texture;
  fleshTex!: THREE.Texture;
  forearmSkinTex!: THREE.Texture;
  multicamTex!: THREE.Texture;
  urbanCamoTex!: THREE.Texture;
  molleVestTex!: THREE.Texture;
  skullMaskTex!: THREE.Texture;
  halfMaskTex!: THREE.Texture;
  visorReflectTex!: THREE.Texture;
  combatBootTex!: THREE.Texture;
  watchDialTex!: THREE.Texture;
  whiteTex!: THREE.Texture;
  defaultPbrTex!: THREE.Texture;
  contactShadowTex!: THREE.Texture;
  muzzleFlashTex!: THREE.Texture;
  smokePuffTex!: THREE.Texture;

  private readonly allOwnedTextures: THREE.Texture[] = [];
  private noiseLut: Int8Array | null = null;
  private initializedWeapons = false;
  private initializedChars = false;
  private maxAnisotropy = 4;

  setMaxAnisotropy(aniso: number): void {
    this.maxAnisotropy = Math.max(1, Math.min(16, aniso | 0));
    for (const tex of this.allOwnedTextures) {
      if (tex.generateMipmaps) {
        tex.anisotropy = this.maxAnisotropy;
        tex.needsUpdate = true;
      }
    }
  }

  getPbrMap(albedo: THREE.Texture): THREE.Texture {
    return this.pbrMaps.get(albedo) ?? this.defaultPbrTex;
  }

  initMinimal(): void {
    if (!this.defaultPbrTex) {
      const data = new Uint8Array([128, 128, 170, 255, 128, 128, 170, 255, 128, 128, 170, 255, 128, 128, 170, 255]);
      const pbr = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
      pbr.colorSpace = THREE.NoColorSpace;
      pbr.wrapS = THREE.RepeatWrapping;
      pbr.wrapT = THREE.RepeatWrapping;
      pbr.minFilter = THREE.LinearFilter;
      pbr.magFilter = THREE.LinearFilter;
      pbr.generateMipmaps = false;
      pbr.needsUpdate = true;
      this.allOwnedTextures.push(pbr);
      this.defaultPbrTex = pbr;
    }
    if (!this.whiteTex) {
      this.whiteTex = this.createSolidTexture(0xffffffff);
    }
  }

  initWeaponTextures(): void {
    this.initMinimal();
    if (this.initializedWeapons) return;
    this.initializedWeapons = true;
    this.ensureNoiseLut();

    this.gunMetalTex = this.uploadSurface(this.genBrushedMetal(512, 0xff4f5762), true, true, {
      normalStrength: 2.2,
      roughnessRange: [0.75, 1.18],
      aoStrength: 0.45,
    });
    this.chromeSteelTex = this.uploadSurface(this.genChromeSteel(512), true, true, {
      normalStrength: 1.0,
      roughnessRange: [0.72, 1.06],
      aoStrength: 0.25,
    });
    this.damascusBladeTex = this.uploadSurface(this.genDamascusSteel(512), false, true, {
      normalStrength: 1.8,
      roughnessRange: [0.75, 1.15],
      aoStrength: 0.35,
    });
    this.paracordWrapTex = this.uploadSurface(this.genParacordWrap(256), true, true, {
      normalStrength: 3.4,
      roughnessRange: [0.9, 1.15],
      aoStrength: 0.72,
    });
    this.opticLensTex = this.uploadSurface(this.genOpticLens(256), false, false, {
      normalStrength: 0.4,
      roughnessRange: [0.6, 0.9],
      aoStrength: 0.15,
    });
    this.carbonFiberTex = this.uploadSurface(this.genCarbonWeave(256), true, true, {
      normalStrength: 2.8,
      roughnessRange: [0.68, 1.25],
      aoStrength: 0.55,
    });
    this.brassTex = this.uploadSurface(this.genMachinedBrass(256), true, true, {
      normalStrength: 1.4,
      roughnessRange: [0.75, 1.12],
      aoStrength: 0.3,
    });
    this.polymerTex = this.uploadSurface(this.genPolymerGrip(256), true, true, {
      normalStrength: 3.2,
      roughnessRange: [0.85, 1.22],
      aoStrength: 0.65,
    });
    this.woodOakTex = this.uploadSurface(this.genWood(512, 0xff7d502f, 0xff472711), true, true, {
      normalStrength: 2.6,
      roughnessRange: [0.78, 1.18],
      aoStrength: 0.6,
    });

    this.skinTextures.set(SkinId.MATTE_BLACK, this.carbonFiberTex);
    this.skinTextures.set(
      SkinId.GOLD,
      this.uploadSurface(this.genGoldCamo(512), true, true, {
        normalStrength: 2.3,
        roughnessRange: [0.62, 1.18],
        aoStrength: 0.45,
      }),
    );
    this.skinTextures.set(
      SkinId.RED_TIGER,
      this.uploadSurface(this.genRedTiger(512), true, true, {
        normalStrength: 2.4,
        roughnessRange: [0.7, 1.22],
        aoStrength: 0.5,
      }),
    );
    this.skinTextures.set(
      SkinId.CYBER_NEON,
      this.uploadSurface(this.genCyberNeon(512), true, true, {
        normalStrength: 2.5,
        roughnessRange: [0.65, 1.2],
        aoStrength: 0.5,
      }),
    );
  }

  initCharacterAndVfxTextures(): void {
    this.initMinimal();
    if (this.initializedChars) return;
    this.initializedChars = true;
    this.ensureNoiseLut();

    this.multicamTex = this.uploadSurface(this.genMulticamUniform(512), true, true, {
      normalStrength: 2.2,
      roughnessRange: [0.9, 1.15],
      aoStrength: 0.55,
    });
    this.urbanCamoTex = this.uploadSurface(this.genUrbanDigitalCamo(512), true, true, {
      normalStrength: 2.2,
      roughnessRange: [0.9, 1.15],
      aoStrength: 0.55,
    });
    this.molleVestTex = this.uploadSurface(this.genMolleVest(512), true, true, {
      normalStrength: 3.1,
      roughnessRange: [0.85, 1.2],
      aoStrength: 0.7,
    });
    this.skullMaskTex = this.uploadSurface(this.genGhostSkullBalaclava(512), false, true, {
      normalStrength: 2.1,
      roughnessRange: [0.88, 1.16],
      aoStrength: 0.55,
    });
    this.halfMaskTex = this.uploadSurface(this.genTacticalHalfMask(512), false, true, {
      normalStrength: 2.3,
      roughnessRange: [0.88, 1.16],
      aoStrength: 0.55,
    });
    this.visorReflectTex = this.uploadSurface(this.genBallisticVisor(256), false, false, {
      normalStrength: 0.5,
      roughnessRange: [0.65, 0.95],
      aoStrength: 0.1,
    });
    this.combatBootTex = this.uploadSurface(this.genCombatBoot(256), true, true, {
      normalStrength: 2.5,
      roughnessRange: [0.82, 1.18],
      aoStrength: 0.6,
    });
    this.forearmSkinTex = this.uploadSurface(this.genForearmSkin(256), true, true, {
      normalStrength: 1.2,
      roughnessRange: [0.88, 1.08],
      aoStrength: 0.35,
    });
    this.sleeveTex = this.multicamTex;
    this.gloveTex = this.uploadSurface(this.genTacticalGlove(256), true, true, {
      normalStrength: 3.0,
      roughnessRange: [0.82, 1.18],
      aoStrength: 0.65,
    });
    this.fleshTex = this.forearmSkinTex;
    this.watchDialTex = this.uploadSurface(this.genWatchDial(256), false, false, { skipPbr: true });
    this.contactShadowTex = this.uploadSurface(this.genRadialShadow(128), false, false, { skipPbr: true });
    this.muzzleFlashTex = this.uploadSurface(this.genStarburstFlash(256), false, false, { skipPbr: true });
    this.smokePuffTex = this.uploadSurface(this.genSmokePuff(256), false, false, { skipPbr: true });
  }

  ensureMapTexturesFor(tags: Iterable<MatTag>): void {
    this.initMinimal();
    this.ensureNoiseLut();
    for (const tag of tags) {
      if (this.mapTextures.has(tag)) continue;
      let tex: THREE.Texture;
      switch (tag) {
        case MatTag.ASPHALT:
          tex = this.uploadSurface(this.genAsphalt(512), true, true, {
            normalStrength: 3.0,
            roughnessRange: [0.84, 1.16],
            aoStrength: 0.6,
            puddleThreshold: 0.64,
          });
          break;
        case MatTag.GRASS:
          tex = this.uploadSurface(this.genGrass(512), true, true, {
            normalStrength: 2.8,
            roughnessRange: [0.9, 1.12],
            aoStrength: 0.65,
          });
          break;
        case MatTag.CURB:
          tex = this.uploadSurface(this.genConcrete(512, 0xff7a8087, 20), true, true, {
            normalStrength: 2.6,
            roughnessRange: [0.84, 1.18],
            aoStrength: 0.6,
          });
          break;
        case MatTag.BLUE_STUCCO:
          tex = this.uploadSurface(this.genStucco(512, 0xff3e8bc2, 19), true, true, {
            normalStrength: 2.3,
            roughnessRange: [0.88, 1.15],
            aoStrength: 0.5,
          });
          break;
        case MatTag.YELLOW_STUCCO:
          tex = this.uploadSurface(this.genStucco(512, 0xffd9ae48, 19), true, true, {
            normalStrength: 2.3,
            roughnessRange: [0.88, 1.15],
            aoStrength: 0.5,
          });
          break;
        case MatTag.PLASTER:
          tex = this.uploadSurface(this.genStucco(512, 0xffe0dbd2, 15), true, true, {
            normalStrength: 2.0,
            roughnessRange: [0.88, 1.12],
            aoStrength: 0.45,
          });
          break;
        case MatTag.OAK_FLOOR:
        case MatTag.WOOD:
          if (!this.woodOakTex) {
            this.woodOakTex = this.uploadSurface(this.genWood(512, 0xff7d502f, 0xff472711), true, true, {
              normalStrength: 2.6,
              roughnessRange: [0.78, 1.18],
              aoStrength: 0.6,
            });
          }
          tex = this.woodOakTex;
          break;
        case MatTag.BRICK:
          tex = this.uploadSurface(this.genBrick(512), true, true, {
            normalStrength: 3.6,
            roughnessRange: [0.82, 1.24],
            aoStrength: 0.78,
          });
          break;
        case MatTag.ROOF:
          tex = this.uploadSurface(this.genCorrugatedRoof(512, 0xff4f5864), true, true, {
            normalStrength: 3.4,
            roughnessRange: [0.76, 1.2],
            aoStrength: 0.68,
          });
          break;
        case MatTag.TRIM_WHITE:
          tex = this.uploadSurface(this.genStucco(256, 0xffebf0f5, 9), true, true, {
            normalStrength: 1.4,
            roughnessRange: [0.88, 1.08],
            aoStrength: 0.35,
          });
          break;
        case MatTag.WINDOW:
          tex = this.uploadSurface(this.genWindowGlass(256), false, false, {
            normalStrength: 1.5,
            roughnessRange: [0.6, 1.3],
            aoStrength: 0.4,
          });
          break;
        case MatTag.BARREL_RED:
          tex = this.uploadSurface(this.genBarrel(256, 0xffb92626, 0xfff3f6fa), false, true, {
            normalStrength: 2.8,
            roughnessRange: [0.75, 1.22],
            aoStrength: 0.55,
          });
          break;
        case MatTag.BARREL_BLUE:
          tex = this.uploadSurface(this.genBarrel(256, 0xff2163a5, 0xfff3f6fa), false, true, {
            normalStrength: 2.8,
            roughnessRange: [0.75, 1.22],
            aoStrength: 0.55,
          });
          break;
        case MatTag.BARREL_HAZARD:
        case MatTag.HAZARD:
        case MatTag.STRIPE_GOLD: {
          let haz = this.mapTextures.get(MatTag.BARREL_HAZARD);
          if (!haz) {
            haz = this.uploadSurface(this.genHazard(256), true, true, {
              normalStrength: 2.1,
              roughnessRange: [0.8, 1.18],
              aoStrength: 0.45,
            });
            this.mapTextures.set(MatTag.BARREL_HAZARD, haz);
          }
          tex = haz;
          break;
        }
        case MatTag.DOCK_CONCRETE:
          tex = this.uploadSurface(this.genConcrete(512, 0xff5d646d, 24), true, true, {
            normalStrength: 2.9,
            roughnessRange: [0.82, 1.18],
            aoStrength: 0.65,
            puddleThreshold: 0.68,
          });
          break;
        case MatTag.CONTAINER_RED:
          tex = this.uploadSurface(this.genContainer(512, 0xffa82c26), true, true, {
            normalStrength: 3.6,
            roughnessRange: [0.74, 1.26],
            aoStrength: 0.72,
          });
          break;
        case MatTag.CONTAINER_BLUE:
          tex = this.uploadSurface(this.genContainer(512, 0xff255992), true, true, {
            normalStrength: 3.6,
            roughnessRange: [0.74, 1.26],
            aoStrength: 0.72,
          });
          break;
        case MatTag.CONTAINER_YELLOW:
          tex = this.uploadSurface(this.genContainer(512, 0xffc89122), true, true, {
            normalStrength: 3.6,
            roughnessRange: [0.74, 1.26],
            aoStrength: 0.72,
          });
          break;
        case MatTag.CONTAINER_GREEN:
          tex = this.uploadSurface(this.genContainer(512, 0xff2d764a), true, true, {
            normalStrength: 3.6,
            roughnessRange: [0.74, 1.26],
            aoStrength: 0.72,
          });
          break;
        case MatTag.STEEL:
          tex = this.uploadSurface(this.genBrushedMetal(512, 0xff66707c), true, true, {
            normalStrength: 2.4,
            roughnessRange: [0.74, 1.18],
            aoStrength: 0.5,
          });
          break;
        case MatTag.TREADPLATE:
          tex = this.uploadSurface(this.genTreadplate(512), true, true, {
            normalStrength: 3.8,
            roughnessRange: [0.7, 1.24],
            aoStrength: 0.72,
          });
          break;
        case MatTag.CONCRETE_WALL:
          tex = this.uploadSurface(this.genConcrete(512, 0xff8c8f8d, 22), true, true, {
            normalStrength: 2.7,
            roughnessRange: [0.86, 1.18],
            aoStrength: 0.62,
          });
          break;
        case MatTag.TILE:
          tex = this.uploadSurface(this.genTile(512), true, true, {
            normalStrength: 2.8,
            roughnessRange: [0.72, 1.22],
            aoStrength: 0.6,
          });
          break;
        case MatTag.WATER:
          tex = this.uploadSurface(this.genWater(512), true, true, {
            normalStrength: 2.6,
            roughnessRange: [0.55, 0.85],
            aoStrength: 0.1,
            waterRipple: true,
          });
          break;
        case MatTag.SANDSTONE:
          tex = this.uploadSurface(this.genSandstone(512), true, true, {
            normalStrength: 3.3,
            roughnessRange: [0.84, 1.18],
            aoStrength: 0.72,
          });
          break;
        case MatTag.TERRACOTTA:
          tex = this.uploadSurface(this.genStucco(512, 0xffb86a4b, 22), true, true, {
            normalStrength: 2.4,
            roughnessRange: [0.86, 1.16],
            aoStrength: 0.55,
          });
          break;
        case MatTag.AWNING_BLUE:
          tex = this.uploadSurface(this.genAwning(256, 0xff2563eb), true, true, {
            normalStrength: 2.1,
            roughnessRange: [0.88, 1.15],
            aoStrength: 0.45,
          });
          break;
        case MatTag.AWNING_RED:
          tex = this.uploadSurface(this.genAwning(256, 0xffdc2626), true, true, {
            normalStrength: 2.1,
            roughnessRange: [0.88, 1.15],
            aoStrength: 0.45,
          });
          break;
        case MatTag.TARGET_RED:
          tex = this.uploadSurface(this.genTarget(256), false, false, {
            normalStrength: 1.5,
            roughnessRange: [0.85, 1.12],
            aoStrength: 0.35,
          });
          break;
        case MatTag.NUKETOWN_SIGN:
          tex = this.uploadSurface(this.genNuketownSign(512, 256), false, false, {
            normalStrength: 1.8,
            roughnessRange: [0.76, 1.12],
            aoStrength: 0.4,
          });
          break;
        case MatTag.BUS_YELLOW:
          tex = this.uploadSurface(this.genSchoolBusPanel(512), true, true, {
            normalStrength: 2.4,
            roughnessRange: [0.7, 1.18],
            aoStrength: 0.5,
          });
          break;
        case MatTag.CAR_TEAL:
          tex = this.uploadSurface(this.genCarBodyPaint(512, 0xff1d8394, 0xff39aec0), true, true, {
            normalStrength: 1.5,
            roughnessRange: [0.68, 1.1],
            aoStrength: 0.35,
          });
          break;
        case MatTag.CAR_RED:
          tex = this.uploadSurface(this.genCarBodyPaint(512, 0xffb4242a, 0xffdc454b), true, true, {
            normalStrength: 1.5,
            roughnessRange: [0.68, 1.1],
            aoStrength: 0.35,
          });
          break;
        case MatTag.MILITARY_GREEN:
          tex = this.uploadSurface(this.genMilitaryArmor(512), true, true, {
            normalStrength: 2.8,
            roughnessRange: [0.82, 1.2],
            aoStrength: 0.62,
          });
          break;
        case MatTag.TIRE_BLACK:
          tex = this.uploadSurface(this.genTireTread(256), true, true, {
            normalStrength: 3.8,
            roughnessRange: [0.85, 1.18],
            aoStrength: 0.78,
          });
          break;
        case MatTag.GLASS_DARK:
          tex = this.uploadSurface(this.genTintedWindshield(256), false, false, {
            normalStrength: 1.0,
            roughnessRange: [0.55, 1.1],
            aoStrength: 0.3,
          });
          break;
        case MatTag.CHROME:
          if (!this.chromeSteelTex) {
            this.chromeSteelTex = this.uploadSurface(this.genChromeSteel(512), true, true, {
              normalStrength: 1.0,
              roughnessRange: [0.72, 1.06],
              aoStrength: 0.25,
            });
          }
          tex = this.chromeSteelTex;
          break;
        case MatTag.CAR_GRILLE:
          tex = this.uploadSurface(this.genCarGrille(256), true, true, {
            normalStrength: 3.4,
            roughnessRange: [0.72, 1.24],
            aoStrength: 0.75,
          });
          break;
        case MatTag.HEADLIGHT:
          tex = this.uploadSurface(this.genHeadlight(256), false, false, {
            normalStrength: 1.6,
            roughnessRange: [0.6, 1.05],
            aoStrength: 0.3,
          });
          break;
        case MatTag.TAILLIGHT:
          tex = this.uploadSurface(this.genTaillight(256), false, false, {
            normalStrength: 1.8,
            roughnessRange: [0.65, 1.08],
            aoStrength: 0.35,
          });
          break;
        case MatTag.WHEEL_RIM:
          tex = this.uploadSurface(this.genAlloyWheelRim(256), false, false, {
            normalStrength: 2.6,
            roughnessRange: [0.7, 1.2],
            aoStrength: 0.6,
          });
          break;
        case MatTag.WOOD_CRATE:
          tex = this.uploadSurface(this.genWoodCrate(512), false, true, {
            normalStrength: 3.1,
            roughnessRange: [0.8, 1.2],
            aoStrength: 0.68,
          });
          break;
        case MatTag.SANDBAG:
          tex = this.uploadSurface(this.genSandbag(256), true, true, {
            normalStrength: 3.0,
            roughnessRange: [0.9, 1.15],
            aoStrength: 0.68,
          });
          break;
        case MatTag.STONE_PAVING:
          tex = this.uploadSurface(this.genStonePaving(512), true, true, {
            normalStrength: 3.5,
            roughnessRange: [0.8, 1.22],
            aoStrength: 0.76,
          });
          break;
        case MatTag.DOOR_WOOD:
          tex = this.uploadSurface(this.genWoodDoor(256), false, true, {
            normalStrength: 2.8,
            roughnessRange: [0.78, 1.16],
            aoStrength: 0.6,
          });
          break;
        case MatTag.METAL_SHUTTER:
          tex = this.uploadSurface(this.genMetalShutter(256), true, true, {
            normalStrength: 3.3,
            roughnessRange: [0.74, 1.2],
            aoStrength: 0.68,
          });
          break;
        case MatTag.AC_UNIT:
          tex = this.uploadSurface(this.genAcUnit(256), false, false, {
            normalStrength: 3.0,
            roughnessRange: [0.78, 1.2],
            aoStrength: 0.68,
          });
          break;
        case MatTag.CANVAS_OLIVE:
          tex = this.uploadSurface(this.genCanvasOlive(256), true, true, {
            normalStrength: 2.4,
            roughnessRange: [0.9, 1.14],
            aoStrength: 0.55,
          });
          break;
      }
      this.mapTextures.set(tag, tex);
    }
  }

  initAll(): void {
    this.initWeaponTextures();
    this.initCharacterAndVfxTextures();
    this.ensureMapTexturesFor(Object.values(MatTag));
    this.noiseLut = null;
  }

  getSkinTex(skinId: SkinId): THREE.Texture {
    return this.skinTextures.get(skinId) ?? this.whiteTex;
  }

  createSolidTexture(argb: number): THREE.Texture {
    const [canvas, ctx] = makeCanvas(2, 2);
    ctx.fillStyle = argbToCss(argb);
    ctx.fillRect(0, 0, 2, 2);
    return this.uploadCanvas(canvas, true, false);
  }

  uploadCanvas(canvas: HTMLCanvasElement, repeat: boolean, generateMipmaps = true): THREE.Texture {
    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false;
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = generateMipmaps;
    tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (generateMipmaps) {
      tex.anisotropy = this.maxAnisotropy;
    }
    tex.needsUpdate = true;
    this.allOwnedTextures.push(tex);
    return tex;
  }

  private uploadSurface(
    canvas: HTMLCanvasElement,
    repeat: boolean,
    generateMipmaps = true,
    opts?: PbrSynthOptions,
  ): THREE.Texture {
    if (opts?.skipPbr) {
      return this.uploadCanvas(canvas, repeat, generateMipmaps);
    }

    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, w, h);
    const px = imgData.data;
    const total = w * h;

    const heights = new Float32Array(total);
    const puddleMask = opts?.puddleThreshold ? new Float32Array(total) : null;

    if (opts?.waterRipple) {
      const twoPi = Math.PI * 2;
      for (let y = 0; y < h; y++) {
        const v = (y / h) * twoPi;
        for (let x = 0; x < w; x++) {
          const u = (x / w) * twoPi;
          const wave =
            Math.sin(u * 3 + Math.cos(v * 2) * 1.4) * 0.35 +
            Math.cos(v * 5 + Math.sin(u * 4) * 1.1) * 0.25 +
            Math.sin((u + v) * 7) * 0.14 +
            Math.cos((u * 2 - v * 3) * 4) * 0.12;
          heights[y * w + x] = 0.5 + wave * 0.35;
        }
      }
    } else {
      const inv = opts?.invertHeight ? -1 : 1;
      const twoPi = Math.PI * 2;
      for (let y = 0; y < h; y++) {
        const vy = (y / h) * twoPi;
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          const luma = (px[p] * 0.299 + px[p + 1] * 0.587 + px[p + 2] * 0.114) / 255;
          let ht = opts?.invertHeight ? 1 - luma : luma;
          if (puddleMask) {
            const ux = (x / w) * twoPi;
            const n =
              0.5 +
              0.24 * Math.sin(ux * 1 + 0.6 + Math.cos(vy * 2) * 0.8) +
              0.18 * Math.cos(vy * 2 - 0.4 + Math.sin(ux * 1) * 0.7) +
              0.12 * Math.sin((ux + vy) * 3 + 1.2);
            const thresh = opts!.puddleThreshold!;
            const wet = Math.max(0, Math.min(1, (n - thresh) / 0.18));
            puddleMask[i] = wet * wet * (3 - 2 * wet);
            if (puddleMask[i] > 0.01) {
              const darken = 1 - puddleMask[i] * 0.32;
              px[p] = Math.round(px[p] * darken);
              px[p + 1] = Math.round(px[p + 1] * darken);
              px[p + 2] = Math.round(px[p + 2] * darken);
              ht = ht * (1 - puddleMask[i] * 0.88) + 0.42 * puddleMask[i] * 0.88;
            }
          } else if (inv < 0) {
            ht = 1 - luma;
          }
          heights[i] = ht;
        }
      }
      if (puddleMask) {
        ctx.putImageData(imgData, 0, 0);
      }
    }

    const albedoTex = this.uploadCanvas(canvas, repeat, generateMipmaps);

    const pbrBytes = new Uint8Array(total * 4);
    const strength = opts?.normalStrength ?? 2.2;
    const [rMin, rMax] = opts?.roughnessRange ?? [0.8, 1.16];
    const aoStrength = opts?.aoStrength ?? 0.5;

    for (let y = 0; y < h; y++) {
      const ym1 = repeat ? (y - 1 + h) % h : Math.max(0, y - 1);
      const yp1 = repeat ? (y + 1) % h : Math.min(h - 1, y + 1);
      const yRow = y * w;
      const ymRow = ym1 * w;
      const ypRow = yp1 * w;

      for (let x = 0; x < w; x++) {
        const xm1 = repeat ? (x - 1 + w) % w : Math.max(0, x - 1);
        const xp1 = repeat ? (x + 1) % w : Math.min(w - 1, x + 1);

        const hL = heights[yRow + xm1];
        const hR = heights[yRow + xp1];
        const hU = heights[ymRow + x];
        const hD = heights[ypRow + x];
        const hC = heights[yRow + x];

        let dx = (hL - hR) * strength;
        let dy = (hU - hD) * strength;

        const wet = puddleMask ? puddleMask[yRow + x] : 0;
        if (wet > 0.01) {
          dx *= 1 - wet * 0.94;
          dy *= 1 - wet * 0.94;
        }

        const invLen = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        const nx = dx * invLen;
        const ny = dy * invLen;

        const avgNbr = (hL + hR + hU + hD) * 0.25;
        const cavity = Math.max(0, avgNbr - hC);
        const ao = Math.max(0.32, Math.min(1, 1 - cavity * aoStrength * 3.8 - (1 - hC) * aoStrength * 0.28));

        let roughScale = rMax - hC * (rMax - rMin);
        if (cavity > 0.02) {
          roughScale = Math.min(1.35, roughScale + cavity * 1.4);
        }
        if (wet > 0.01) {
          roughScale = roughScale * (1 - wet) + 0.14 * wet;
        }

        const out = (yRow + x) * 4;
        pbrBytes[out] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
        pbrBytes[out + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
        pbrBytes[out + 2] = Math.max(0, Math.min(255, Math.round(Math.max(0.1, Math.min(1.5, roughScale)) * 170)));
        pbrBytes[out + 3] = Math.max(0, Math.min(255, Math.round(ao * 255)));
      }
    }

    const pbrTex = new THREE.DataTexture(pbrBytes, w, h, THREE.RGBAFormat);
    pbrTex.flipY = false;
    pbrTex.colorSpace = THREE.NoColorSpace;
    pbrTex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    pbrTex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    pbrTex.generateMipmaps = generateMipmaps;
    pbrTex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    pbrTex.magFilter = THREE.LinearFilter;
    if (generateMipmaps) {
      pbrTex.anisotropy = this.maxAnisotropy;
    }
    pbrTex.needsUpdate = true;

    this.allOwnedTextures.push(pbrTex);
    this.pbrMaps.set(albedoTex, pbrTex);
    return albedoTex;
  }

  updateBotBadgeTexture(
    existing: THREE.CanvasTexture | null,
    name: string,
    hpPct: number,
    team: Team,
  ): THREE.CanvasTexture {
    let tex = existing;
    let canvas: HTMLCanvasElement;
    if (!tex) {
      [canvas] = makeCanvas(256, 64);
      tex = new THREE.CanvasTexture(canvas);
      tex.flipY = false;
      tex.colorSpace = THREE.NoColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      this.allOwnedTextures.push(tex);
    } else {
      canvas = tex.image as HTMLCanvasElement;
    }

    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 64);

    const clamped = Math.max(0, Math.min(100, hpPct)) / 100;
    const fillColor =
      team === Team.BLUE
        ? '#38BDF8'
        : clamped > 0.5
          ? '#EF4444'
          : clamped > 0.25
            ? '#F97316'
            : '#FBBF24';

    ctx.font = 'bold 20px Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(5, 8, 12, 0.87)';
    ctx.strokeText(name, 128, 25);
    ctx.fillStyle = team === Team.BLUE ? '#BAE6FD' : '#F8FAFC';
    ctx.fillText(name, 128, 25);

    const barX = 28;
    const barY = 34;
    const barW = 200;
    const barH = 12;
    ctx.fillStyle = 'rgba(8, 12, 18, 0.86)';
    ctx.fillRect(barX - 2, barY - 2, barW + 4, barH + 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = fillColor;
    ctx.fillRect(barX, barY, barW * clamped, barH);
    if (clamped > 0.01) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(barX, barY, barW * clamped, 2.5);
    }

    tex.needsUpdate = true;
    return tex;
  }

  createLabelPillTexture(text: string, borderColorArgb: number): THREE.Texture {
    const [canvas, ctx] = makeCanvas(384, 72);
    ctx.clearRect(0, 0, 384, 72);

    const drawRoundRect = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
    };

    drawRoundRect(6, 8, 372, 56, 14);
    ctx.fillStyle = 'rgba(10, 16, 25, 0.85)';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = argbToCss(borderColorArgb);
    ctx.stroke();

    ctx.font = 'bold 22px Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(text, 192, 37);

    return this.uploadCanvas(canvas, false, false);
  }

  dispose(): void {
    for (const tex of this.allOwnedTextures) {
      tex.dispose();
    }
    this.allOwnedTextures.length = 0;
    this.mapTextures.clear();
    this.skinTextures.clear();
    this.pbrMaps.clear();
    this.initializedWeapons = false;
    this.initializedChars = false;
  }

  // ==================== PROCEDURAL GENERATORS ====================

  private ensureNoiseLut(): Int8Array {
    if (this.noiseLut) return this.noiseLut;
    const arr = new Int8Array(65536);
    let s = 0x243f6a88 | 0;
    for (let i = 0; i < arr.length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      arr[i] = ((s & 0xff) - 128) | 0;
    }
    this.noiseLut = arr;
    return arr;
  }

  private genNoiseTint(size: number, baseColor: number, variance: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const [canvas, ctx] = makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const lut = this.ensureNoiseLut();
    const lutMask = lut.length - 1;
    const seedOff = ((baseColor >>> 8) ^ baseColor) & lutMask;
    const r0 = (baseColor >>> 16) & 0xff;
    const g0 = (baseColor >>> 8) & 0xff;
    const b0 = baseColor & 0xff;
    const total = size * size;
    for (let i = 0; i < total; i++) {
      const nFine = (lut[(i + seedOff) & lutMask] * variance) >> 7;
      const nCoarse = (lut[((i >> 2) + seedOff * 3) & lutMask] * (variance >> 1)) >> 7;
      const n = nFine + nCoarse;
      const p = i * 4;
      data[p] = Math.max(0, Math.min(255, r0 + n));
      data[p + 1] = Math.max(0, Math.min(255, g0 + n));
      data[p + 2] = Math.max(0, Math.min(255, b0 + n));
      data[p + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return [canvas, ctx];
  }

  private genAsphalt(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff292e36, 26);
    const rng = new SeededRng(101);
    const scale = size / 256;

    // Tar & wear blotches
    for (let i = 0; i <= 42; i++) {
      ctx.fillStyle = rng.nextBoolean() ? argbToCss(0x18090b0e) : argbToCss(0x16434b56);
      ctx.beginPath();
      ctx.arc(rng.nextFloat() * size, rng.nextFloat() * size, (18 + rng.nextFloat() * 44) * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle tire wear tracks
    ctx.fillStyle = 'rgba(12, 15, 20, 0.14)';
    ctx.fillRect(size * 0.16, 0, size * 0.18, size);
    ctx.fillRect(size * 0.64, 0, size * 0.18, size);

    // Fine mineral aggregate stones (basalt + quartz flecks)
    const count = Math.round(4200 * (scale * scale));
    for (let i = 0; i < count; i++) {
      const x = rng.nextFloat() * size;
      const y = rng.nextFloat() * size;
      const pick = rng.nextInt(10);
      ctx.fillStyle =
        pick === 0
          ? 'rgba(220, 228, 238, 0.24)'
          : pick <= 3
            ? 'rgba(148, 158, 170, 0.22)'
            : 'rgba(12, 14, 18, 0.34)';
      const r = 0.6 + rng.nextFloat() * 1.4;
      ctx.fillRect(x, y, r, r);
    }

    // Branching asphalt cracks with subtle tar seal highlight
    for (let k = 0; k <= 9; k++) {
      ctx.beginPath();
      let cx = rng.nextFloat() * size;
      let cy = rng.nextFloat() * size;
      ctx.moveTo(cx, cy);
      for (let s = 0; s <= 9; s++) {
        cx += (rng.nextFloat() - 0.5) * (size * 0.16);
        cy += (rng.nextFloat() - 0.5) * (size * 0.16);
        ctx.lineTo(cx, cy);
      }
      ctx.strokeStyle = 'rgba(8, 10, 14, 0.52)';
      ctx.lineWidth = 2.0 * scale;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(180, 190, 205, 0.08)';
      ctx.lineWidth = 0.9 * scale;
      ctx.stroke();
    }
    return canvas;
  }

  private genGrass(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff35602c, 26);
    const rng = new SeededRng(202);
    const scale = size / 256;

    // Soil & moss patches
    for (let i = 0; i <= 54; i++) {
      const pick = rng.nextInt(3);
      ctx.fillStyle =
        pick === 0
          ? 'rgba(34, 62, 26, 0.20)'
          : pick === 1
            ? 'rgba(92, 142, 74, 0.16)'
            : 'rgba(72, 58, 36, 0.14)';
      ctx.beginPath();
      ctx.arc(rng.nextFloat() * size, rng.nextFloat() * size, (14 + rng.nextFloat() * 34) * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine layered grass blades
    const blades = Math.round(3200 * (scale * scale * 0.7));
    ctx.lineCap = 'round';
    for (let i = 0; i < blades; i++) {
      const x = rng.nextFloat() * size;
      const y = rng.nextFloat() * size;
      const pick = rng.nextInt(5);
      ctx.strokeStyle =
        pick === 0
          ? '#68A354'
          : pick === 1
            ? '#24461E'
            : pick === 2
              ? '#4B7D3B'
              : pick === 3
                ? '#7CAE5C'
                : '#8C9B54';
      ctx.lineWidth = 1.2 + rng.nextFloat() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng.nextFloat() - 0.5) * 6 * scale, y + (3.5 + rng.nextFloat() * 6.5) * scale);
      ctx.stroke();
    }
    return canvas;
  }

  private genConcrete(size: number, base: number, variance: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, variance);
    const rng = new SeededRng((base | 0) + 17);
    const scale = size / 256;

    // Mineral mottling & water stains
    for (let i = 0; i <= 88; i++) {
      ctx.fillStyle = rng.nextBoolean() ? 'rgba(0,0,0,0.085)' : 'rgba(255,255,255,0.075)';
      ctx.beginPath();
      ctx.arc(rng.nextFloat() * size, rng.nextFloat() * size, (10 + rng.nextFloat() * 30) * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine pitting / air-void pores
    for (let i = 0; i <= 650; i++) {
      ctx.fillStyle = rng.nextBoolean() ? 'rgba(10,12,16,0.22)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(rng.nextFloat() * size, rng.nextFloat() * size, 1.4 * scale, 1.4 * scale);
    }

    // Formwork slab expansion joints
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 2.6 * scale;
    ctx.strokeRect(1.5, 1.5, size - 3, size - 3);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.4 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5 + 2.6 * scale);
    ctx.lineTo(size, size * 0.5 + 2.6 * scale);
    ctx.moveTo(size * 0.5 + 2.6 * scale, 0);
    ctx.lineTo(size * 0.5 + 2.6 * scale, size);
    ctx.stroke();

    // Formwork tie-rod holes & subtle rust drip
    for (const rx of [size * 0.12, size * 0.38, size * 0.62, size * 0.88]) {
      for (const ry of [size * 0.14, size * 0.64]) {
        const dripGrad = ctx.createLinearGradient(rx, ry, rx, ry + 18 * scale);
        dripGrad.addColorStop(0, 'rgba(65, 38, 22, 0.25)');
        dripGrad.addColorStop(1, 'rgba(65, 38, 22, 0)');
        ctx.fillStyle = dripGrad;
        ctx.fillRect(rx - 2 * scale, ry, 4 * scale, 18 * scale);

        ctx.fillStyle = argbToCss(0x6410141a);
        ctx.beginPath();
        ctx.arc(rx, ry, 3.0 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Hairline concrete fracture
    ctx.strokeStyle = 'rgba(12, 14, 18, 0.28)';
    ctx.lineWidth = 1.1 * scale;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      let cx = rng.nextFloat() * size;
      let cy = rng.nextFloat() * size;
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (rng.nextFloat() - 0.5) * size * 0.14;
        cy += (rng.nextFloat() - 0.5) * size * 0.14;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    return canvas;
  }

  private genStucco(size: number, base: number, variance: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, variance);
    const rng = new SeededRng((base | 0) + 99);
    const scale = size / 256;

    for (let i = 0; i <= 180; i++) {
      ctx.fillStyle = rng.nextBoolean() ? 'rgba(255,255,255,0.068)' : 'rgba(0,0,0,0.078)';
      const cx = rng.nextFloat() * size;
      const cy = rng.nextFloat() * size;
      ctx.beginPath();
      ctx.ellipse(cx, cy, (14 + rng.nextFloat() * 14) * scale, (6 + rng.nextFloat() * 8) * scale, rng.nextFloat() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rain / weathering streaks
    ctx.lineWidth = 2.0 * scale;
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let i = 0; i <= 32; i++) {
      const x = rng.nextFloat() * size;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + (rng.nextFloat() - 0.5) * 10 * scale, size);
      ctx.stroke();
    }
    return canvas;
  }

  private genSandstone(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xffcdb184, 22);
    const rng = new SeededRng(701);
    const scale = size / 256;
    const rows = 10;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 5;
      const colW = size / cols;
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * colW + offset;
        const y = r * rowH;
        const shade = rng.nextInt(-22, 22);
        ctx.fillStyle = rgbCss(205 + shade, 177 + shade, 132 + shade);
        ctx.fillRect(x + 2 * scale, y + 2 * scale, colW - 4 * scale, rowH - 4 * scale);

        // Sedimentary strata bands inside each stone block
        for (let s = 0; s < 3; s++) {
          ctx.fillStyle = s % 2 === 0 ? 'rgba(92, 68, 40, 0.10)' : 'rgba(255, 245, 220, 0.09)';
          const sy = y + (4 + s * 7 + rng.nextFloat() * 3) * scale;
          if (sy < y + rowH - 4 * scale) {
            ctx.fillRect(x + 3 * scale, sy, colW - 6 * scale, 2.2 * scale);
          }
        }

        ctx.lineWidth = 2.6 * scale;
        ctx.strokeStyle = argbToCss(0x4c584024);
        ctx.strokeRect(x + 1 * scale, y + 1 * scale, colW - 2 * scale, rowH - 2 * scale);
        ctx.lineWidth = 1.2 * scale;
        ctx.strokeStyle = argbToCss(0x28fff5df);
        ctx.beginPath();
        ctx.moveTo(x + 3 * scale, y + 3 * scale);
        ctx.lineTo(x + colW - 3 * scale, y + 3 * scale);
        ctx.stroke();
      }
    }
    return canvas;
  }

  private genStonePaving(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff7b7366, 20);
    const rng = new SeededRng(911);
    const scale = size / 256;
    const rows = 10;
    const cols = 8;
    const rowH = size / rows;
    const colW = size / cols;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 === 0 ? 0 : colW * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * colW + off + 2.5 * scale;
        const y = r * rowH + 2.5 * scale;
        const w = colW - 5 * scale;
        const h = rowH - 5 * scale;
        const v = rng.nextInt(-24, 24);
        ctx.fillStyle = rgbCss(154 + v, 142 + v, 122 + v);
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 5 * scale);
        ctx.fill();

        // Chiseled granite speckles
        ctx.fillStyle = 'rgba(255,250,240,0.09)';
        ctx.fillRect(x + w * 0.15, y + h * 0.25, w * 0.35, 1.8 * scale);

        ctx.lineWidth = 2.2 * scale;
        ctx.strokeStyle = argbToCss(0x56262018);
        ctx.stroke();
        ctx.lineWidth = 1.3 * scale;
        ctx.strokeStyle = argbToCss(0x2afff4df);
        ctx.beginPath();
        ctx.moveTo(x + 4 * scale, y + 2 * scale);
        ctx.lineTo(x + w - 4 * scale, y + 2 * scale);
        ctx.stroke();
      }
    }
    return canvas;
  }

  private genBrick(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff9e9689, 14);
    const scale = size / 256;
    const rows = 12;
    const cols = 6;
    const rowH = size / rows;
    const colW = size / cols;
    const rng = new SeededRng(303);
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 0 ? 0 : colW * 0.5;
      for (let col = -1; col <= cols; col++) {
        const x = col * colW + offset + 2.4 * scale;
        const y = r * rowH + 2.4 * scale;
        const bw = colW - 4.8 * scale;
        const bh = rowH - 4.8 * scale;
        const red = rng.nextInt(112, 176);
        const grn = rng.nextInt(44, 74);
        const blu = rng.nextInt(32, 54);
        ctx.fillStyle = rgbCss(red, grn, blu);
        ctx.fillRect(x, y, bw, bh);

        // Fired clay pitting & soot variation
        for (let d = 0; d < 6; d++) {
          ctx.fillStyle = rng.nextBoolean() ? 'rgba(20, 12, 10, 0.20)' : 'rgba(255, 220, 195, 0.11)';
          ctx.fillRect(x + rng.nextFloat() * (bw - 3 * scale), y + rng.nextFloat() * (bh - 2 * scale), 3 * scale, 2 * scale);
        }

        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.6 * scale;
        ctx.beginPath();
        ctx.moveTo(x, y + scale);
        ctx.lineTo(x + bw, y + scale);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(0,0,0,0.34)';
        ctx.lineWidth = 2.1 * scale;
        ctx.beginPath();
        ctx.moveTo(x, y + bh);
        ctx.lineTo(x + bw, y + bh);
        ctx.stroke();

        if (rng.nextInt(4) === 0) {
          ctx.fillStyle = argbToCss(0x281b1410);
          ctx.fillRect(x + rng.nextFloat() * bw * 0.4, y, bw * 0.45, bh);
        }
      }
    }
    return canvas;
  }

  private genWood(size: number, base: number, dark: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, 16);
    const rng = new SeededRng(77);
    const scale = size / 256;
    const dr = (dark >>> 16) & 0xff;
    const dg = (dark >>> 8) & 0xff;
    const db = dark & 0xff;

    // Fine wood grain fibers
    for (let y = 0; y < size; y += 3 * scale) {
      const alpha = rng.nextInt(45, 138) / 255;
      ctx.strokeStyle = rgbCss(dr, dg, db, alpha);
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(
        size * 0.33,
        y + Math.sin(y * 0.14) * 5 * scale,
        size * 0.66,
        y - Math.cos(y * 0.11) * 5 * scale,
        size,
        y + scale,
      );
      ctx.stroke();
    }

    // Wood knots
    for (let k = 0; k < 4; k++) {
      const kx = rng.nextFloat() * size;
      const ky = rng.nextFloat() * size;
      ctx.strokeStyle = rgbCss(dr, dg, db, 0.36);
      ctx.lineWidth = 1.5 * scale;
      for (let r = 1; r <= 3; r++) {
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 6 * scale, r * 2.5 * scale, 0.05, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Plank seams
    const plankStep = Math.floor(size / 8);
    for (let y = 0; y < size; y += plankStep) {
      ctx.strokeStyle = argbToCss(0xc21e0f05);
      ctx.lineWidth = 2.6 * scale;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      ctx.strokeStyle = argbToCss(0x32ffe5c2);
      ctx.lineWidth = 1.3 * scale;
      ctx.beginPath();
      ctx.moveTo(0, y + 2.5 * scale);
      ctx.lineTo(size, y + 2.5 * scale);
      ctx.stroke();
    }
    return canvas;
  }

  private genWoodCrate(size: number): HTMLCanvasElement {
    const canvas = this.genWood(size, 0xff9c7245, 0xff64401e);
    const ctx = canvas.getContext('2d')!;
    const scale = size / 256;
    const rim = size * 0.11;
    ctx.fillStyle = '#6B4824';
    ctx.fillRect(0, 0, size, rim);
    ctx.fillRect(0, size - rim, size, rim);
    ctx.fillRect(0, 0, rim, size);
    ctx.fillRect(size - rim, 0, rim, size);

    ctx.lineWidth = rim * 0.9;
    ctx.strokeStyle = '#775029';
    ctx.beginPath();
    ctx.moveTo(rim * 0.5, rim * 0.5);
    ctx.lineTo(size - rim * 0.5, size - rim * 0.5);
    ctx.stroke();

    ctx.lineWidth = 3.5 * scale;
    ctx.strokeStyle = argbToCss(0x661f1105);
    ctx.strokeRect(rim, rim, size - rim * 2, size - rim * 2);

    // Stenciled cargo marking
    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 8, 0.52)';
    ctx.font = `bold ${Math.round(size * 0.085)}px Rajdhani, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('ORD-7.62', size * 0.5, size * 0.3);
    ctx.restore();

    // Iron corner bolts
    ctx.fillStyle = '#242930';
    for (const nx of [rim * 0.5, size - rim * 0.5]) {
      for (const ny of [rim * 0.5, size * 0.5, size - rim * 0.5]) {
        ctx.beginPath();
        ctx.arc(nx, ny, 4.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  private genWoodDoor(size: number): HTMLCanvasElement {
    const canvas = this.genWood(size, 0xff6a4024, 0xff3e2210);
    const ctx = canvas.getContext('2d')!;
    const scale = size / 128;
    ctx.lineWidth = 6 * scale;
    ctx.strokeStyle = argbToCss(0x88211005);
    ctx.strokeRect(14 * scale, 14 * scale, size - 28 * scale, size * 0.45 - 14 * scale);
    ctx.strokeRect(14 * scale, size * 0.52, size - 28 * scale, size - 14 * scale - size * 0.52);
    ctx.fillStyle = '#D4AF37';
    ctx.beginPath();
    ctx.roundRect(size * 0.78, size * 0.46, size * 0.11, size * 0.16, 5 * scale);
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(size * 0.835, size * 0.52, 8 * scale, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  private genCorrugatedRoof(size: number, base: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, 16);
    const scale = size / 256;
    const step = 16 * scale;
    for (let x = 0; x < size; x += step) {
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.fillRect(x, 0, 5 * scale, size);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 5 * scale, 0, 4 * scale, size);
    }
    const rng = new SeededRng((base | 0) + 19);
    ctx.fillStyle = 'rgba(90, 42, 20, 0.20)';
    for (let i = 0; i < 22; i++) {
      ctx.fillRect(rng.nextFloat() * size, rng.nextFloat() * size, 6 * scale, 14 * scale);
    }
    return canvas;
  }

  private genContainer(size: number, base: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, 16);
    const scale = size / 256;
    const ribStep = 24 * scale;
    for (let x = 0; x < size; x += ribStep) {
      ctx.fillStyle = 'rgba(0,0,0,0.36)';
      ctx.fillRect(x, 0, 7 * scale, size);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 7 * scale, 0, 6 * scale, size);
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(x + 13 * scale, 0, 4 * scale, size);
    }
    const rng = new SeededRng((base | 0) + 31);
    // Rust streaks & chipped primer edges
    for (let i = 0; i <= 40; i++) {
      const rx = rng.nextFloat() * size;
      const ry = rng.nextFloat() * size;
      ctx.fillStyle = rng.nextBoolean() ? 'rgba(92, 42, 20, 0.24)' : 'rgba(130, 62, 26, 0.18)';
      ctx.fillRect(rx, ry, (4 + rng.nextFloat() * 14) * scale, (16 + rng.nextFloat() * 44) * scale);
    }
    ctx.lineWidth = 14 * scale;
    ctx.strokeStyle = argbToCss(0x760b0f14);
    ctx.strokeRect(0, 0, size, size);
    ctx.lineWidth = 2.6 * scale;
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.strokeRect(10 * scale, 10 * scale, size - 20 * scale, size - 20 * scale);

    // Subtle stenciled ISO spec code
    ctx.fillStyle = 'rgba(245, 248, 252, 0.42)';
    ctx.font = `bold ${Math.round(size * 0.055)}px Rajdhani, monospace`;
    ctx.fillText('ISO 40G1', size * 0.66, size * 0.16);
    return canvas;
  }

  private genTile(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xffc5b398, 14);
    const scale = size / 256;
    const count = 8;
    const step = size / count;
    const rng = new SeededRng(612);
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        const d = rng.nextInt(-9, 10);
        ctx.fillStyle = rgbCss(197 + d, 179 + d, 152 + d, 0.35);
        ctx.fillRect(c * step + 3, r * step + 3, step - 6, step - 6);
      }
    }
    for (let i = 0; i <= count; i++) {
      ctx.strokeStyle = argbToCss(0x643a2e1f);
      ctx.lineWidth = 3.2 * scale;
      ctx.beginPath();
      ctx.moveTo(i * step, 0);
      ctx.lineTo(i * step, size);
      ctx.moveTo(0, i * step);
      ctx.lineTo(size, i * step);
      ctx.stroke();

      ctx.strokeStyle = argbToCss(0x2efff7e8);
      ctx.lineWidth = 1.4 * scale;
      ctx.beginPath();
      ctx.moveTo(i * step + 2.5 * scale, 0);
      ctx.lineTo(i * step + 2.5 * scale, size);
      ctx.moveTo(0, i * step + 2.5 * scale);
      ctx.lineTo(size, i * step + 2.5 * scale);
      ctx.stroke();
    }
    return canvas;
  }

  private genWater(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff13547a, 14);
    const scale = size / 128;
    ctx.strokeStyle = argbToCss(0x4a98e6ff);
    ctx.lineWidth = 1.8 * scale;
    for (let y = 6 * scale; y < size; y += 14 * scale) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(size * 0.3, y - 5 * scale, size * 0.7, y + 6 * scale, size, y);
      ctx.stroke();
    }
    return canvas;
  }

  private genAwning(size: number, stripeColor: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const stripeW = size / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? argbToCss(stripeColor) : '#F3F6FA';
      ctx.fillRect(i * stripeW, 0, stripeW + 0.5, size);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)';
    ctx.lineWidth = 1;
    for (let y = 0; y < size; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    return canvas;
  }

  private genHazard(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    ctx.fillStyle = '#E5A11A';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#1A1E24';
    ctx.lineWidth = size * 0.14;
    const step = Math.max(16, Math.floor(size * 0.28));
    for (let i = -size; i <= size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - size, size);
      ctx.stroke();
    }
    const rng = new SeededRng(44);
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let k = 0; k <= 140; k++) {
      ctx.beginPath();
      ctx.arc(rng.nextFloat() * size, rng.nextFloat() * size, 2 + rng.nextFloat() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  private genBarrel(size: number, bodyColor: number, bandColor: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, bodyColor, 16);
    ctx.fillStyle = argbToCss(bandColor);
    ctx.fillRect(0, size * 0.42, size, size * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fillRect(0, size * 0.24, size, size * 0.035);
    ctx.fillRect(0, size * 0.72, size, size * 0.035);
    ctx.fillStyle = 'rgba(255,255,255,0.24)';
    ctx.fillRect(0, size * 0.225, size, size * 0.015);
    ctx.fillRect(0, size * 0.705, size, size * 0.015);
    const rng = new SeededRng((bodyColor | 0) + 12);
    ctx.fillStyle = 'rgba(60, 26, 12, 0.22)';
    for (let i = 0; i < 24; i++) {
      ctx.fillRect(rng.nextFloat() * size, rng.nextFloat() * size, 3 + rng.nextFloat() * 8, 5 + rng.nextFloat() * 14);
    }
    return canvas;
  }

  private genWindowGlass(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#79B8DE');
    grad.addColorStop(1, '#1B3347');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.beginPath();
    ctx.moveTo(size * 0.15, 0);
    ctx.lineTo(size * 0.36, 0);
    ctx.lineTo(size * 0.1, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();

    const sw = size * 0.055;
    ctx.strokeStyle = '#18222E';
    ctx.lineWidth = sw;
    ctx.strokeRect(sw * 0.5, sw * 0.5, size - sw, size - sw);
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.stroke();
    return canvas;
  }

  private genTarget(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    ctx.fillStyle = '#F3EFE6';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, size * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F3EFE6';
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, size * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  private genNuketownSign(w: number, h: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(w, h);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#234775');
    grad.addColorStop(1, '#122742');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#F5B82E';
    ctx.lineWidth = Math.round(h * 0.075);
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${Math.round(h * 0.28)}px Orbitron, Rajdhani, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NUKETOWN', w * 0.5, h * 0.52);
    return canvas;
  }

  private genTreadplate(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff4f5660, 15);
    const scale = size / 256;
    ctx.lineCap = 'round';
    const step = 24 * scale;
    for (let y = 12 * scale; y < size; y += step) {
      for (let x = 12 * scale; x < size; x += step) {
        const diag = Math.floor((x + y) / step) % 2 === 0;
        ctx.strokeStyle = 'rgba(0,0,0,0.38)';
        ctx.lineWidth = 4.6 * scale;
        ctx.beginPath();
        if (diag) {
          ctx.moveTo(x - 5 * scale, y - 4 * scale);
          ctx.lineTo(x + 6 * scale, y + 7 * scale);
        } else {
          ctx.moveTo(x - 5 * scale, y + 6 * scale);
          ctx.lineTo(x + 6 * scale, y - 5 * scale);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.40)';
        ctx.lineWidth = 2.8 * scale;
        ctx.beginPath();
        if (diag) {
          ctx.moveTo(x - 6 * scale, y - 6 * scale);
          ctx.lineTo(x + 5 * scale, y + 5 * scale);
        } else {
          ctx.moveTo(x - 6 * scale, y + 5 * scale);
          ctx.lineTo(x + 5 * scale, y - 6 * scale);
        }
        ctx.stroke();
      }
    }
    return canvas;
  }

  private genBrushedMetal(size: number, base = 0xff565e68): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, 12);
    const scale = size / 256;
    ctx.lineWidth = 1.1;
    const rng = new SeededRng(404);
    for (let y = 0; y < size; y += 1) {
      const alpha = rng.nextInt(8, 34) / 255;
      ctx.strokeStyle = rng.nextBoolean() ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    // Fine diagonal micro-scratches
    ctx.lineWidth = 0.9;
    for (let s = 0; s < 28; s++) {
      const sx = rng.nextFloat() * size;
      const sy = rng.nextFloat() * size;
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (12 + rng.nextFloat() * 28) * scale, sy + (rng.nextFloat() - 0.5) * 14 * scale);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2.2 * scale;
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5 + 2 * scale);
    ctx.lineTo(size, size * 0.5 + 2 * scale);
    ctx.stroke();
    ctx.fillStyle = argbToCss(0x58101418);
    for (const rx of [18 * scale, size - 18 * scale]) {
      for (const ry of [18 * scale, size - 18 * scale]) {
        ctx.beginPath();
        ctx.arc(rx, ry, 4.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  private genChromeSteel(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const grad = ctx.createLinearGradient(0, 0, size, size * 0.6);
    grad.addColorStop(0, '#E5ECF4');
    grad.addColorStop(0.38, '#B8C4D0');
    grad.addColorStop(0.72, '#F4F8FC');
    grad.addColorStop(1, '#9EAAB8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const rng = new SeededRng(409);
    ctx.lineWidth = 1.1;
    for (let y = 0; y < size; y += 2) {
      ctx.strokeStyle = rng.nextBoolean() ? 'rgba(255,255,255,0.086)' : 'rgba(0,0,0,0.07)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    return canvas;
  }

  private genDamascusSteel(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const img = ctx.createImageData(size, size);
    const data = img.data;
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const wave =
          Math.sin(u * 28 + Math.sin(v * 15) * 2.4) +
          Math.cos(v * 36 + Math.sin(u * 13) * 1.9) * 0.65;
        const band = (Math.sin(wave * Math.PI * 1.45) + 1) * 0.5;
        let shade = 142 + band * 78;
        if (v > 0.8) {
          const edgeT = Math.max(0, Math.min(1, (v - 0.8) / 0.2));
          shade = shade * (1 - edgeT) + 245 * edgeT;
        }
        const p = (y * size + x) * 4;
        data[p] = Math.max(0, Math.min(255, (shade - 6) | 0));
        data[p + 1] = Math.max(0, Math.min(255, shade | 0));
        data[p + 2] = Math.max(0, Math.min(255, (shade + 10) | 0));
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  private genParacordWrap(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff20252c, 12);
    const scale = size / 128;
    ctx.lineWidth = 10 * scale;
    const step = 28 * scale;
    for (let i = -size; i <= size * 2; i += step) {
      ctx.strokeStyle = '#39424E';
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();

      ctx.strokeStyle = '#13171D';
      ctx.beginPath();
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();
    }
    return canvas;
  }

  private genOpticLens(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx * 0.82, cy * 0.82, 0, cx * 0.82, cy * 0.82, size * 0.56);
    grad.addColorStop(0, '#34D399');
    grad.addColorStop(0.35, '#0E7490');
    grad.addColorStop(0.72, '#0B2545');
    grad.addColorStop(1, '#050A14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255,255,255,0.40)';
    ctx.beginPath();
    ctx.arc(size * 0.34, size * 0.32, size * 0.08, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  private genMachinedBrass(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xffd4ac3e, 11);
    ctx.lineWidth = 1.2;
    const rng = new SeededRng(819);
    for (let y = 0; y < size; y += 2) {
      ctx.strokeStyle = rng.nextBoolean() ? argbToCss(0x1cfff5c0) : argbToCss(0x185e4208);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    return canvas;
  }

  private genPolymerGrip(size: number, base = 0xff282d34): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, base, 11);
    const scale = size / 128;
    const step = 10 * scale;
    for (let y = 5 * scale; y < size; y += step) {
      const xOff = Math.floor(y / step) % 2 === 0 ? 0 : step * 0.5;
      for (let x = 5 * scale; x < size; x += step) {
        const px = x + xOff;
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.arc(px, y, 2.3 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.beginPath();
        ctx.arc(px - 0.7 * scale, y - 0.7 * scale, 1.15 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  private genTacticalGlove(size: number): HTMLCanvasElement {
    const canvas = this.genPolymerGrip(size, 0xff2d333c);
    const ctx = canvas.getContext('2d')!;
    const scale = size / 128;
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 3 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.45);
    ctx.lineTo(size, size * 0.45);
    ctx.moveTo(0, size * 0.72);
    ctx.lineTo(size, size * 0.72);
    ctx.stroke();
    return canvas;
  }

  private genSchoolBusPanel(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xffe5a91a, 9);
    const scale = size / 256;
    ctx.fillStyle = '#1A1E24';
    ctx.fillRect(0, size * 0.39, size, size * 0.08);
    ctx.fillRect(0, size * 0.67, size, size * 0.07);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, size * 0.38, size, size * 0.01);
    ctx.strokeStyle = 'rgba(0,0,0,0.34)';
    ctx.lineWidth = 2.6 * scale;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    for (let y = 16 * scale; y < size; y += 26 * scale) {
      ctx.beginPath();
      ctx.arc(size * 0.5 - 8 * scale, y, 2.5 * scale, 0, Math.PI * 2);
      ctx.arc(size * 0.5 + 8 * scale, y, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  private genCarBodyPaint(size: number, baseColor: number, highlightColor: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 256;
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, argbToCss(highlightColor));
    grad.addColorStop(0.5, argbToCss(baseColor));
    grad.addColorStop(1, argbToCss(highlightColor));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const rng = new SeededRng(baseColor | 0);
    for (let i = 0; i <= 1400; i++) {
      ctx.fillStyle = rng.nextBoolean() ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rng.nextFloat() * size, rng.nextFloat() * size, 1.4 * scale, 1.4 * scale);
    }
    ctx.lineWidth = 3.5 * scale;
    ctx.strokeStyle = argbToCss(0x520a0d12);
    ctx.strokeRect(2, 2, size - 4, size - 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.36);
    ctx.lineTo(size, size * 0.36);
    ctx.stroke();
    return canvas;
  }

  private genCarGrille(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    ctx.fillStyle = '#101317';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#9AA4B2';
    ctx.lineWidth = 5 * scale;
    for (let y = 16 * scale; y < size; y += 24 * scale) {
      ctx.beginPath();
      ctx.moveTo(8 * scale, y);
      ctx.lineTo(size - 8 * scale, y);
      ctx.stroke();
    }
    ctx.strokeStyle = '#47505C';
    ctx.lineWidth = 4 * scale;
    for (let x = 18 * scale; x < size; x += 28 * scale) {
      ctx.beginPath();
      ctx.moveTo(x, 6 * scale);
      ctx.lineTo(x, size - 6 * scale);
      ctx.stroke();
    }
    ctx.strokeStyle = '#D1D8E0';
    ctx.lineWidth = 10 * scale;
    ctx.strokeRect(5 * scale, 5 * scale, size - 10 * scale, size - 10 * scale);
    return canvas;
  }

  private genHeadlight(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    ctx.fillStyle = '#1C232D';
    ctx.fillRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.45);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.35, '#FFF7D6');
    grad.addColorStop(0.68, '#93C5FD');
    grad.addColorStop(1, '#1E293B');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    return canvas;
  }

  private genTaillight(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    ctx.fillStyle = '#2B090C';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(12 * scale, 14 * scale, size - 24 * scale, size * 0.64 - 14 * scale, 10 * scale);
    ctx.fill();
    ctx.fillStyle = '#FCA5A5';
    ctx.beginPath();
    ctx.roundRect(20 * scale, 22 * scale, size - 40 * scale, size * 0.4 - 22 * scale, 6 * scale);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(12 * scale, size * 0.7, size - 24 * scale, size - 14 * scale - size * 0.7, 8 * scale);
    ctx.fill();
    return canvas;
  }

  private genAlloyWheelRim(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    ctx.fillStyle = '#181C22';
    ctx.fillRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.strokeStyle = '#D0D8E2';
    ctx.lineWidth = 12 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.44, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#9AA6B4';
    ctx.lineWidth = 18 * scale;
    for (let i = 0; i < 5; i++) {
      const a = i * ((2 * Math.PI) / 5);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * size * 0.42, cy + Math.sin(a) * size * 0.42);
      ctx.stroke();
    }
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1F2937';
    for (let i = 0; i < 5; i++) {
      const a = i * ((2 * Math.PI) / 5) + 0.3;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * size * 0.08, cy + Math.sin(a) * size * 0.08, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  private genMilitaryArmor(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff47573b, 16);
    const scale = size / 256;
    const rng = new SeededRng(808);
    for (let i = 0; i <= 26; i++) {
      ctx.fillStyle = rng.nextBoolean() ? argbToCss(0x28323e29) : argbToCss(0x225a6b4a);
      const x0 = rng.nextFloat() * size - 30 * scale;
      const y0 = rng.nextFloat() * size - 20 * scale;
      const x1 = rng.nextFloat() * size + 50 * scale;
      const y1 = rng.nextFloat() * size + 40 * scale;
      ctx.beginPath();
      ctx.ellipse((x0 + x1) * 0.5, (y0 + y1) * 0.5, Math.abs(x1 - x0) * 0.5, Math.abs(y1 - y0) * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = argbToCss(0x58141a10);
    ctx.lineWidth = 4 * scale;
    ctx.strokeRect(4 * scale, 4 * scale, size - 8 * scale, size - 8 * scale);
    ctx.beginPath();
    ctx.moveTo(0, size * 0.5);
    ctx.lineTo(size, size * 0.5);
    ctx.stroke();
    ctx.fillStyle = argbToCss(0x701a2016);
    for (const bx of [16 * scale, size * 0.5 - 14 * scale, size * 0.5 + 14 * scale, size - 16 * scale]) {
      for (const by of [16 * scale, size - 16 * scale]) {
        ctx.beginPath();
        ctx.arc(bx, by, 4.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  private genTireTread(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff171a1f, 9);
    const scale = size / 128;
    ctx.lineCap = 'square';
    for (let y = -size; y <= size * 2; y += 26 * scale) {
      ctx.strokeStyle = '#080A0D';
      ctx.lineWidth = 10 * scale;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size * 0.5, y + 24 * scale);
      ctx.moveTo(size, y);
      ctx.lineTo(size * 0.5, y + 24 * scale);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2.4 * scale;
      ctx.beginPath();
      ctx.moveTo(0, y - 5 * scale);
      ctx.lineTo(size * 0.5, y + 19 * scale);
      ctx.moveTo(size, y - 5 * scale);
      ctx.lineTo(size * 0.5, y + 19 * scale);
      ctx.stroke();
    }
    return canvas;
  }

  private genTintedWindshield(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#426785');
    grad.addColorStop(1, '#0E1824');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = argbToCss(0x42bae6fd);
    ctx.beginPath();
    ctx.moveTo(size * 0.16, 0);
    ctx.lineTo(size * 0.34, 0);
    ctx.lineTo(size * 0.12, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0D1117';
    ctx.lineWidth = 8 * scale;
    ctx.strokeRect(4 * scale, 4 * scale, size - 8 * scale, size - 8 * scale);
    return canvas;
  }

  private genSandbag(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff9f8962, 18);
    const scale = size / 128;
    ctx.strokeStyle = argbToCss(0x1c42341e);
    ctx.lineWidth = 1.4 * scale;
    for (let i = 0; i < size; i += 5 * scale) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = argbToCss(0x553b2c17);
    ctx.lineWidth = 5 * scale;
    ctx.beginPath();
    ctx.roundRect(4 * scale, 4 * scale, size - 8 * scale, size - 8 * scale, 14 * scale);
    ctx.stroke();
    return canvas;
  }

  private genMetalShutter(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff5a6470, 14);
    const scale = size / 128;
    for (let y = 0; y < size; y += 16 * scale) {
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.fillRect(0, y, size, 4.5 * scale);
      ctx.fillStyle = 'rgba(255,255,255,0.20)';
      ctx.fillRect(0, y + 4.5 * scale, size, 2.8 * scale);
    }
    ctx.fillStyle = '#1F242C';
    ctx.fillRect(0, size - 14 * scale, size, 14 * scale);
    return canvas;
  }

  private genAcUnit(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xffb8c0c8, 12);
    const scale = size / 128;
    ctx.fillStyle = '#1E242B';
    ctx.beginPath();
    ctx.arc(size * 0.42, size * 0.5, size * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6B7480';
    ctx.lineWidth = 3 * scale;
    for (let r = 1; r <= 4; r++) {
      ctx.beginPath();
      ctx.arc(size * 0.42, size * 0.5, size * 0.08 * r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const a = i * (Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(size * 0.42, size * 0.5);
      ctx.lineTo(size * 0.42 + Math.cos(a) * size * 0.34, size * 0.5 + Math.sin(a) * size * 0.34);
      ctx.stroke();
    }
    ctx.fillStyle = '#3E4652';
    for (let y = 24 * scale; y < size - 24 * scale; y += 16 * scale) {
      ctx.fillRect(size * 0.8, y, size * 0.12, 8 * scale);
    }
    return canvas;
  }

  private genCanvasOlive(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff4c5b3d, 15);
    const scale = size / 128;
    for (let x = 0; x < size; x += 28 * scale) {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.fillRect(x, 0, 5 * scale, size);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(x + 5 * scale, 0, 5 * scale, size);
    }
    return canvas;
  }

  private genCarbonWeave(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    ctx.fillStyle = '#161A21';
    ctx.fillRect(0, 0, size, size);
    const step = Math.max(8, Math.round(size / 16));
    for (let y = 0; y < size; y += step) {
      const rowIdx = Math.floor(y / step);
      for (let x = 0; x < size; x += step) {
        const odd = (Math.floor(x / step) + rowIdx) % 2 === 0;
        ctx.fillStyle = odd ? '#323A49' : '#1B202A';
        ctx.fillRect(x, y, step - 1, step - 1);
        if (odd) {
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y + 1);
          ctx.lineTo(x + step - 2, y + 1);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(255,255,255,0.08)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x + 1, y);
          ctx.lineTo(x + 1, y + step - 2);
          ctx.stroke();
        }
      }
    }
    return canvas;
  }

  private genGoldCamo(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 256;
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#FFEE9F');
    grad.addColorStop(0.5, '#B87F12');
    grad.addColorStop(1, '#FFEE9F');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = argbToCss(0x55fff9db);
    ctx.lineWidth = 2.6 * scale;
    for (let i = -size; i <= size * 2; i += 24 * scale) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size * 0.45, size);
      ctx.stroke();
    }
    ctx.strokeStyle = argbToCss(0x4a7c4d00);
    ctx.lineWidth = 2.2 * scale;
    for (let y = 24 * scale; y < size; y += 48 * scale) {
      for (let x = 24 * scale; x < size; x += 48 * scale) {
        ctx.beginPath();
        ctx.moveTo(x, y - 14 * scale);
        ctx.lineTo(x + 14 * scale, y);
        ctx.lineTo(x, y + 14 * scale);
        ctx.lineTo(x - 14 * scale, y);
        ctx.closePath();
        ctx.stroke();
      }
    }
    return canvas;
  }

  private genRedTiger(size: number): HTMLCanvasElement {
    const canvas = this.genCarbonWeave(size);
    const ctx = canvas.getContext('2d')!;
    const scale = size / 256;
    ctx.lineCap = 'round';
    const rng = new SeededRng(505);
    for (let i = 0; i <= 28; i++) {
      const y0 = rng.nextFloat() * size;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(
        size * 0.33,
        y0 + (rng.nextFloat() * 90 - 45) * scale,
        size * 0.66,
        y0 + (rng.nextFloat() * 90 - 45) * scale,
        size,
        y0 + (rng.nextFloat() * 60 - 30) * scale,
      );
      ctx.strokeStyle = argbToCss(0xcc7f0d18);
      ctx.lineWidth = 20 * scale;
      ctx.stroke();
      ctx.strokeStyle = i % 2 === 0 ? '#EF233C' : '#C1121F';
      ctx.lineWidth = 10 * scale;
      ctx.stroke();
    }
    return canvas;
  }

  private genCyberNeon(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 256;
    ctx.fillStyle = '#071320';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < size; i += 40 * scale) {
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 3.2 * scale;
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
      ctx.strokeStyle = '#9D4EDD';
      ctx.lineWidth = 2.6 * scale;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 34 * scale, size);
      ctx.stroke();
    }
    ctx.fillStyle = '#67E8F9';
    for (let y = 40 * scale; y < size; y += 80 * scale) {
      for (let x = 40 * scale; x < size; x += 80 * scale) {
        ctx.beginPath();
        ctx.arc(x, y, 5.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return canvas;
  }

  private genWatchDial(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    ctx.fillStyle = '#061322';
    ctx.fillRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 6 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.5 * scale;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.53)';
    for (let i = 0; i < 12; i++) {
      const a = i * (Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * size * 0.34, cy + Math.sin(a) * size * 0.34);
      ctx.lineTo(cx + Math.cos(a) * size * 0.4, cy + Math.sin(a) * size * 0.4);
      ctx.stroke();
    }
    ctx.fillStyle = '#38BDF8';
    ctx.font = `bold ${Math.round(size * 0.2)}px Orbitron, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('14:30', cx, cy + size * 0.02);
    return canvas;
  }

  private genRadialShadow(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    ctx.clearRect(0, 0, size, size);
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = size * 0.48;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, argbToCss(0xb0000000));
    grad.addColorStop(0.55, argbToCss(0x55000000));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  private genStarburstFlash(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    ctx.clearRect(0, 0, size, size);
    const scale = size / 128;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.48);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.25, argbToCss(0xccffd984));
    grad.addColorStop(0.55, argbToCss(0x55ff7b1c));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = argbToCss(0xeefff5d0);
    ctx.lineWidth = 3.5 * scale;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? size * 0.46 : size * 0.3;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    return canvas;
  }

  private genSmokePuff(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 0, size * 0.5, size * 0.5, size * 0.48);
    grad.addColorStop(0, argbToCss(0x88cfd8e3));
    grad.addColorStop(0.55, argbToCss(0x44a0acb8));
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
    return canvas;
  }

  private genMulticamUniform(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff9c9682, 12);
    const scale = size / 256;
    const rng = new SeededRng(701);
    const palette = [0x8a5d6249, 0x7a7c6a50, 0x70b7b096, 0x663b3d32];
    for (let i = 0; i <= 72; i++) {
      ctx.fillStyle = argbToCss(palette[i % palette.length]);
      const cx = rng.nextFloat() * size;
      const cy = rng.nextFloat() * size;
      const rx = (16 + rng.nextFloat() * 34) * scale;
      const ry = (9 + rng.nextFloat() * 22) * scale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rng.nextFloat() * Math.PI);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = argbToCss(0x22151812);
    ctx.lineWidth = 1.0 * scale;
    for (let i = 0; i < size; i += 5 * scale) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.strokeStyle = argbToCss(0x4a1a1c16);
    ctx.lineWidth = 2.0 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.48);
    ctx.lineTo(size, size * 0.48);
    ctx.moveTo(size * 0.5, 0);
    ctx.lineTo(size * 0.5, size);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.49);
    ctx.lineTo(size, size * 0.49);
    ctx.stroke();
    return canvas;
  }

  private genUrbanDigitalCamo(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff7d8590, 11);
    const scale = size / 256;
    const rng = new SeededRng(811);
    const colors = [0x90434c58, 0x80272e38, 0x78a8b2bf, 0x70586473];
    const block = 12 * scale;
    const grid = Math.max(1, Math.floor(size / block));
    for (let i = 0; i <= 125; i++) {
      ctx.fillStyle = argbToCss(colors[rng.nextInt(colors.length)]);
      const x = rng.nextInt(grid) * block;
      const y = rng.nextInt(grid) * block;
      const w = (1 + rng.nextInt(3)) * block;
      const h = (1 + rng.nextInt(2)) * block;
      ctx.fillRect(x, y, w, h);
    }
    ctx.strokeStyle = argbToCss(0x240d1117);
    ctx.lineWidth = 1.0 * scale;
    for (let i = 0; i < size; i += 5 * scale) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    return canvas;
  }

  private genMolleVest(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff8a8579, 13);
    const scale = size / 256;
    ctx.lineWidth = 1.2 * scale;
    for (let i = 0; i < size; i += 4 * scale) {
      ctx.strokeStyle = Math.round(i / scale) % 8 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
    }
    const rowStep = size / 6;
    for (let row = 1; row <= 5; row++) {
      const y = row * rowStep;
      ctx.fillStyle = argbToCss(0x6415181c);
      ctx.fillRect(0, y - 9 * scale, size, 18 * scale);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, y - 9 * scale, size, 3 * scale);
      ctx.fillStyle = argbToCss(0x740a0c10);
      ctx.fillRect(0, y + 7 * scale, size, 4 * scale);
      ctx.strokeStyle = argbToCss(0x8812151a);
      ctx.lineWidth = 2.8 * scale;
      for (let x = 18 * scale; x < size; x += 36 * scale) {
        ctx.beginPath();
        ctx.moveTo(x, y - 9 * scale);
        ctx.lineTo(x, y + 9 * scale);
        ctx.stroke();
      }
    }
    return canvas;
  }

  private genGhostSkullBalaclava(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff22272e, 9);
    const scale = size / 256;
    ctx.lineWidth = 1.2 * scale;
    for (let y = 0; y < size; y += 4 * scale) {
      ctx.strokeStyle = Math.round(y / scale) % 8 === 0 ? 'rgba(0,0,0,0.11)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }

    const cx = size * 0.5;
    ctx.fillStyle = '#0E1116';
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.125, size * 0.345, size * 0.085, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + size * 0.125, size * 0.345, size * 0.085, size * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D9D5C8';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.24, size * 0.44);
    ctx.lineTo(cx - size * 0.14, size * 0.42);
    ctx.lineTo(cx - size * 0.05, size * 0.46);
    ctx.lineTo(cx, size * 0.41);
    ctx.lineTo(cx + size * 0.05, size * 0.46);
    ctx.lineTo(cx + size * 0.14, size * 0.42);
    ctx.lineTo(cx + size * 0.24, size * 0.44);
    ctx.lineTo(cx + size * 0.26, size * 0.59);
    ctx.lineTo(cx + size * 0.19, size * 0.72);
    ctx.lineTo(cx + size * 0.12, size * 0.87);
    ctx.lineTo(cx, size * 0.9);
    ctx.lineTo(cx - size * 0.12, size * 0.87);
    ctx.lineTo(cx - size * 0.19, size * 0.72);
    ctx.lineTo(cx - size * 0.26, size * 0.59);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#282D34';
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.23, size * 0.56);
    ctx.lineTo(cx - size * 0.14, size * 0.62);
    ctx.lineTo(cx - size * 0.18, size * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + size * 0.23, size * 0.56);
    ctx.lineTo(cx + size * 0.14, size * 0.62);
    ctx.lineTo(cx + size * 0.18, size * 0.72);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#101318';
    ctx.beginPath();
    ctx.moveTo(cx, size * 0.47);
    ctx.lineTo(cx + size * 0.048, size * 0.6);
    ctx.lineTo(cx + size * 0.014, size * 0.61);
    ctx.lineTo(cx, size * 0.57);
    ctx.lineTo(cx - size * 0.014, size * 0.61);
    ctx.lineTo(cx - size * 0.048, size * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#14181E';
    ctx.beginPath();
    ctx.roundRect(cx - size * 0.145, size * 0.65, size * 0.29, size * 0.15, 8 * scale);
    ctx.fill();

    ctx.fillStyle = '#ECE8DC';
    const teethCount = 6;
    const teethW = size * 0.25;
    const startX = cx - teethW * 0.5;
    const toothW = teethW / teethCount;
    for (let t = 0; t < teethCount; t++) {
      const tx0 = startX + t * toothW + 2.2 * scale;
      const w = toothW - 4.4 * scale;
      ctx.beginPath();
      ctx.roundRect(tx0, size * 0.64, w, size * 0.075, 3 * scale);
      ctx.roundRect(tx0, size * 0.73, w, size * 0.075, 3 * scale);
      ctx.fill();
    }

    const rng = new SeededRng(919);
    for (let i = 0; i <= 180; i++) {
      ctx.fillStyle = rng.nextBoolean() ? argbToCss(0x2a1a1e24) : 'rgba(255,255,255,0.12)';
      const px = cx + (rng.nextFloat() - 0.5) * size * 0.52;
      const py = size * 0.42 + rng.nextFloat() * size * 0.48;
      ctx.beginPath();
      ctx.arc(px, py, (1.4 + rng.nextFloat() * 3.2) * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  }

  private genTacticalHalfMask(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff232830, 9);
    const scale = size / 256;
    const cx = size * 0.5;
    ctx.fillStyle = '#D0A084';
    ctx.fillRect(size * 0.18, size * 0.26, size * 0.64, size * 0.22);
    ctx.fillStyle = argbToCss(0x55281c14);
    ctx.fillRect(size * 0.22, size * 0.28, size * 0.56, size * 0.06);
    ctx.fillStyle = '#1A1E24';
    ctx.fillRect(0, size * 0.47, size, size * 0.53);
    ctx.strokeStyle = '#333B46';
    ctx.lineWidth = 2.4 * scale;
    for (let y = Math.floor(size * 0.54); y < Math.floor(size * 0.84); y += Math.round(8 * scale)) {
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.15, y);
      ctx.lineTo(cx + size * 0.15, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#0E1217';
    ctx.beginPath();
    ctx.arc(cx, size * 0.67, size * 0.065, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3 * scale;
    ctx.stroke();
    return canvas;
  }

  private genBallisticVisor(size: number): HTMLCanvasElement {
    const [canvas, ctx] = makeCanvas(size, size);
    const scale = size / 128;
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#475569');
    grad.addColorStop(0.45, '#0F172A');
    grad.addColorStop(1, '#020617');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.moveTo(size * 0.12, 0);
    ctx.lineTo(size * 0.34, 0);
    ctx.lineTo(size * 0.08, size);
    ctx.lineTo(0, size);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.14);
    ctx.lineTo(size, size * 0.06);
    ctx.stroke();
    return canvas;
  }

  private genCombatBoot(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xff2b241e, 11);
    const scale = size / 128;
    ctx.strokeStyle = 'rgba(0,0,0,0.15)';
    ctx.lineWidth = 1 * scale;
    for (let y = 0; y < size; y += 5 * scale) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#141619';
    ctx.fillRect(0, size * 0.78, size, size * 0.22);
    ctx.strokeStyle = '#9E7B4F';
    ctx.lineWidth = 2.5 * scale;
    ctx.beginPath();
    ctx.moveTo(0, size * 0.76);
    ctx.lineTo(size, size * 0.76);
    ctx.stroke();
    return canvas;
  }

  private genForearmSkin(size: number): HTMLCanvasElement {
    const [canvas, ctx] = this.genNoiseTint(size, 0xffd9a686, 8);
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, argbToCss(0x225a3422));
    grad.addColorStop(0.5, 'rgba(255,255,255,0)');
    grad.addColorStop(1, argbToCss(0x1e4a2a1a));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return canvas;
  }
}
