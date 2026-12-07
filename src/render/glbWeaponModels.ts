import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinnedScene } from 'three/addons/utils/SkeletonUtils.js';

export interface Ak47FogUniforms {
  uAkFogColor: { value: THREE.Vector3 };
  uAkFogDensity: { value: number };
}

interface Ak47Template {
  scene: THREE.Group;
  fireClip: THREE.AnimationClip | null;
  reloadClip: THREE.AnimationClip | null;
  textures: THREE.Texture[];
}

// Slide_Bone translation delta along the receiver rail extracted from Fire clip keyframes
const SLIDE_RACK_DX = 0;
const SLIDE_RACK_DY = -2.338;
const SLIDE_RACK_DZ = 7.401;

export class Ak47GlbRig {
  readonly root: THREE.Group;
  private readonly mixer: THREE.AnimationMixer;
  private readonly fireAction: THREE.AnimationAction | null;
  private readonly reloadAction: THREE.AnimationAction | null;
  private readonly slideBone: THREE.Object3D | null;
  private readonly slideRestPos = new THREE.Vector3();

  private lastShotSeq = -1;
  private wasReloading = false;

  constructor(
    clonedScene: THREE.Group,
    fireClip: THREE.AnimationClip | null,
    reloadClip: THREE.AnimationClip | null,
    materials: Map<string, THREE.MeshStandardMaterial>,
  ) {
    this.root = new THREE.Group();
    this.root.matrixAutoUpdate = false;
    this.root.visible = false;

    // Normalize Unreal-cm GLB (+Z muzzle, -X charging handle) -> engine weapon convention (-Z muzzle, +X right)
    const pivot = new THREE.Group();
    pivot.position.set(0, -0.09016, 0.045);
    pivot.rotation.y = Math.PI;
    pivot.scale.setScalar(0.0092);
    pivot.add(clonedScene);
    this.root.add(pivot);

    clonedScene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => materials.get(m.name) ?? m);
        } else if (mesh.material) {
          mesh.material = materials.get(mesh.material.name) ?? mesh.material;
        }
      }
    });

    this.slideBone = clonedScene.getObjectByName('Slide_Bone') ?? null;
    if (this.slideBone) {
      this.slideRestPos.copy(this.slideBone.position);
    }

    this.mixer = new THREE.AnimationMixer(clonedScene);
    if (fireClip) {
      this.fireAction = this.mixer.clipAction(fireClip);
      this.fireAction.setLoop(THREE.LoopOnce, 1);
      this.fireAction.clampWhenFinished = false;
    } else {
      this.fireAction = null;
    }

    if (reloadClip) {
      this.reloadAction = this.mixer.clipAction(reloadClip);
      this.reloadAction.setLoop(THREE.LoopOnce, 1);
      this.reloadAction.clampWhenFinished = true;
    } else {
      this.reloadAction = null;
    }
  }

  setMatrix(mat: THREE.Matrix4): void {
    this.root.matrix.copy(mat);
    this.root.matrixWorldNeedsUpdate = true;
  }

  updateFirstPersonAnim(
    dt: number,
    shotSeq: number,
    isReloading: boolean,
    reloadProgress: number,
    boltRackFraction: number,
  ): void {
    if (this.lastShotSeq < 0) {
      this.lastShotSeq = shotSeq;
    } else if (shotSeq !== this.lastShotSeq) {
      this.lastShotSeq = shotSeq;
      if (this.fireAction) {
        this.fireAction.reset();
        this.fireAction.setEffectiveWeight(1);
        this.fireAction.play();
      }
    }

    if (isReloading) {
      if (!this.wasReloading && this.reloadAction) {
        this.fireAction?.stop();
        this.reloadAction.reset();
        this.reloadAction.setEffectiveWeight(1);
        this.reloadAction.play();
        this.reloadAction.paused = true;
      }
      if (this.reloadAction) {
        // Clip_Bone finishes mag insertion around the end of the 2.24s reload clip;
        // drive reload clip across the first 72% of game reloadTime so bolt rack happens cleanly afterwards.
        const magPhase = Math.min(1, Math.max(0, reloadProgress / 0.72));
        this.reloadAction.time = magPhase * this.reloadAction.getClip().duration;
        this.mixer.update(0);
      }
    } else {
      if (this.wasReloading && this.reloadAction) {
        this.reloadAction.stop();
        this.mixer.update(0);
      }
      if (this.fireAction && this.fireAction.isRunning()) {
        this.mixer.update(dt);
      }
    }
    this.wasReloading = isReloading;

    // During the bolt-rack tail of AK-47 reload (p = 0.68..0.88), slide the actual GLB Slide_Bone in sync
    if (this.slideBone && isReloading && boltRackFraction > 0.001) {
      this.slideBone.position.set(
        this.slideRestPos.x + SLIDE_RACK_DX * boltRackFraction,
        this.slideRestPos.y + SLIDE_RACK_DY * boltRackFraction,
        this.slideRestPos.z + SLIDE_RACK_DZ * boltRackFraction,
      );
    }
  }

  resetToRestPose(): void {
    if (this.fireAction?.isRunning()) this.fireAction.stop();
    if (this.reloadAction?.isRunning()) this.reloadAction.stop();
    this.wasReloading = false;
    this.mixer.update(0);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.root.removeFromParent();
  }
}

export class Ak47GlbLibrary {
  private template: Ak47Template | null = null;
  private disposed = false;
  private loading = false;

  readonly overlayFog: Ak47FogUniforms = {
    uAkFogColor: { value: new THREE.Vector3(0.5, 0.6, 0.7) },
    uAkFogDensity: { value: 0 },
  };
  readonly worldFog: Ak47FogUniforms = {
    uAkFogColor: { value: new THREE.Vector3(0.5, 0.6, 0.7) },
    uAkFogDensity: { value: 0.01 },
  };

  private readonly overlayMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly worldMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly ownedMaterials: THREE.MeshStandardMaterial[] = [];

  private fpRig: Ak47GlbRig | null = null;
  private lobbyRig: Ak47GlbRig | null = null;
  private readonly worldPool: Ak47GlbRig[] = [];
  private worldCursor = 0;

  isReady(): boolean {
    return this.template !== null && !this.disposed;
  }

  load(maxAnisotropy: number, overlayScene: THREE.Scene): void {
    if (this.loading || this.template || this.disposed) return;
    this.loading = true;
    const loader = new GLTFLoader();
    loader.load(
      '/assets/models/ak_47.glb',
      (gltf) => {
        if (this.disposed) {
          this.disposeGltfResources(gltf.scene);
          return;
        }
        const collectedTex = new Set<THREE.Texture>();
        const templateMats = new Map<string, THREE.MeshStandardMaterial>();

        gltf.scene.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mesh = obj as THREE.Mesh;
          mesh.frustumCulled = false;
          const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of matList) {
            if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) continue;
            const std = m as THREE.MeshStandardMaterial;
            if (std.map) {
              std.map.colorSpace = THREE.SRGBColorSpace;
              std.map.anisotropy = maxAnisotropy;
              std.map.needsUpdate = true;
              collectedTex.add(std.map);
            }
            if (std.metalnessMap) {
              std.metalnessMap.colorSpace = THREE.NoColorSpace;
              std.metalnessMap.anisotropy = maxAnisotropy;
              collectedTex.add(std.metalnessMap);
            }
            if (std.roughnessMap) {
              std.roughnessMap.colorSpace = THREE.NoColorSpace;
              std.roughnessMap.anisotropy = maxAnisotropy;
              collectedTex.add(std.roughnessMap);
            }
            if (std.normalMap) {
              std.normalMap.colorSpace = THREE.NoColorSpace;
              std.normalMap.anisotropy = maxAnisotropy;
              collectedTex.add(std.normalMap);
            }
            templateMats.set(std.name, std);
          }
        });

        for (const [name, srcMat] of templateMats) {
          const ovMat = this.buildCalibratedMaterial(srcMat, this.overlayFog, 1.1);
          const wdMat = this.buildCalibratedMaterial(srcMat, this.worldFog, 0.95);
          this.overlayMaterials.set(name, ovMat);
          this.worldMaterials.set(name, wdMat);
          this.ownedMaterials.push(ovMat, wdMat);
          srcMat.dispose();
        }

        const fireClip = gltf.animations.find((a) => a.name === 'Fire') ?? null;
        const reloadClip = gltf.animations.find((a) => a.name === 'Reload') ?? null;

        this.template = {
          scene: gltf.scene,
          fireClip,
          reloadClip,
          textures: Array.from(collectedTex),
        };

        this.fpRig = this.createInstance(this.overlayMaterials);
        this.lobbyRig = this.createInstance(this.overlayMaterials);
        overlayScene.add(this.fpRig.root);
        overlayScene.add(this.lobbyRig.root);
      },
      undefined,
      () => {
        // Keep procedural AK-47 fallback active if load fails
        this.loading = false;
      },
    );
  }

  private buildCalibratedMaterial(
    src: THREE.MeshStandardMaterial,
    fogUniforms: Ak47FogUniforms,
    envIntensity: number,
  ): THREE.MeshStandardMaterial {
    const mat = src.clone();
    mat.toneMapped = false;
    mat.envMapIntensity = envIntensity;
    mat.customProgramCacheKey = () => 'strikezone_ak47_aces_srgb_v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uAkFogColor = fogUniforms.uAkFogColor;
      shader.uniforms.uAkFogDensity = fogUniforms.uAkFogDensity;
      shader.fragmentShader =
        `uniform vec3 uAkFogColor;\nuniform float uAkFogDensity;\n` + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <tonemapping_fragment>',
          `
          vec3 _akX = max(gl_FragColor.rgb * 1.02, vec3(0.0));
          gl_FragColor.rgb = clamp((_akX * (2.51 * _akX + 0.03)) / (_akX * (2.43 * _akX + 0.59) + 0.14), 0.0, 1.0);
          `,
        )
        .replace(
          '#include <colorspace_fragment>',
          `
          gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
          if (uAkFogDensity > 0.0001) {
            float _akDist = length(vViewPosition);
            float _akFog = clamp(exp(-pow(_akDist * uAkFogDensity, 1.45)), 0.0, 1.0);
            gl_FragColor.rgb = mix(uAkFogColor, gl_FragColor.rgb, _akFog);
          }
          `,
        );
    };
    return mat;
  }

  private createInstance(materials: Map<string, THREE.MeshStandardMaterial>): Ak47GlbRig {
    const t = this.template!;
    const cloned = cloneSkinnedScene(t.scene) as THREE.Group;
    return new Ak47GlbRig(cloned, t.fireClip, t.reloadClip, materials);
  }

  getFirstPersonRig(): Ak47GlbRig | null {
    return this.fpRig;
  }

  getLobbyRig(): Ak47GlbRig | null {
    return this.lobbyRig;
  }

  beginWorldFrame(): void {
    this.worldCursor = 0;
  }

  acquireWorldRig(worldScene: THREE.Scene): Ak47GlbRig | null {
    if (!this.template || this.disposed) return null;
    const idx = this.worldCursor++;
    if (idx < this.worldPool.length) {
      const rig = this.worldPool[idx];
      rig.root.visible = true;
      return rig;
    }
    const rig = this.createInstance(this.worldMaterials);
    rig.root.visible = true;
    worldScene.add(rig.root);
    this.worldPool.push(rig);
    return rig;
  }

  hideUnusedFrameRigs(showFp: boolean, showLobby: boolean): void {
    if (this.fpRig) {
      this.fpRig.root.visible = showFp;
      if (!showFp) this.fpRig.resetToRestPose();
    }
    if (this.lobbyRig) {
      this.lobbyRig.root.visible = showLobby;
    }
    for (let i = this.worldCursor; i < this.worldPool.length; i++) {
      this.worldPool[i].root.visible = false;
    }
  }

  private disposeGltfResources(scene: THREE.Group): void {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) m?.dispose();
      }
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.fpRig?.dispose();
    this.lobbyRig?.dispose();
    for (const r of this.worldPool) r.dispose();
    this.worldPool.length = 0;
    this.fpRig = null;
    this.lobbyRig = null;

    for (const m of this.ownedMaterials) m.dispose();
    this.ownedMaterials.length = 0;
    this.overlayMaterials.clear();
    this.worldMaterials.clear();

    if (this.template) {
      for (const tex of this.template.textures) tex.dispose();
      this.disposeGltfResources(this.template.scene);
      this.template = null;
    }
  }
}
