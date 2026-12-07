import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BotDeathStyle } from '../engine/botManager';
import { gameEngine, MELEE_MOUNTS, WEAPON_MOUNTS, type WeaponMountSpec } from '../engine/gameEngine';
import {
  type MapBuildResult,
  MapShape,
  MatTag,
} from '../engine/mapData';
import { ParticleKind, TracerStyle } from '../engine/vfxManager';
import { GameConstants } from '../model/gameConstants';
import {
  GamePhase,
  GraphicsQuality,
  LootKind,
  type MapConfig,
  MeleeId,
  SkinId,
  SupplyDropState,
  Team,
  WeaponId,
} from '../model/gameModels';
import { Ak47GlbLibrary } from './glbWeaponModels';
import { TextureStore } from './proceduralTextures';
import {
  buildBufferGeometryFromInterleaved,
  buildUnitCubeData,
  buildUnitCylinderData,
  buildUnitQuadData,
  buildUnitWedgeData,
  type ModelPart,
  PartAttachGroup,
  PartMaterialRole,
  PrimitiveLibrary,
  PrimitiveShape,
} from './weaponMeshBuilder';
import { WeaponBlueprintFactory } from './weaponMeshBuilder';

interface PbrParams {
  metallic: number;
  roughness: number;
  envReflect: number;
  bumpScale: number;
}

interface PartVisual {
  tex: THREE.Texture;
  tintHex: number;
  emissiveHex: number;
  alpha: number;
  pbr: PbrParams;
  emissiveBoost: number;
}

interface CachedBadge {
  revision: number;
  tex: THREE.CanvasTexture | null;
}

interface MapBatchEntry {
  matTag: MatTag;
  geometry: THREE.BufferGeometry;
  isTranslucent: boolean;
  mesh: THREE.Mesh;
  shadowMesh: THREE.Mesh | null;
}

interface PooledMeshEntry {
  mesh: THREE.Mesh;
  mat: THREE.RawShaderMaterial;
}

const SKY_VS = `
in vec3 position;
out vec2 vNdc;
void main() {
  vec2 ndc = position.xy * 2.0;
  vNdc = ndc;
  gl_Position = vec4(ndc, 0.9999, 1.0);
}
`;

const SKY_FS = `
precision highp float;
in vec2 vNdc;
uniform vec3 uSkyTop;
uniform vec3 uSkyBottom;
uniform vec3 uFogColor;
uniform vec3 uSunDir;
uniform vec3 uCamFwd;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform float uTime;
uniform int uCloudOctaves;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise2d(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p, int octs) {
  float v = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    if (i >= octs) break;
    v += amp * noise2d(p);
    p = p * 2.04 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec3 rayDir = normalize(uCamFwd + vNdc.x * uAspect * uTanHalfFov * uCamRight + vNdc.y * uTanHalfFov * uCamUp);
  float h = clamp(rayDir.y, -0.25, 1.0);
  vec3 sky = mix(uSkyBottom, uSkyTop, pow(clamp(h * 1.15, 0.0, 1.0), 0.72));

  float horizon = exp(-abs(rayDir.y) * 7.2);
  sky = mix(sky, uFogColor, horizon * 0.62);

  vec3 sunD = normalize(uSunDir);
  float sunDot = max(dot(rayDir, sunD), 0.0);
  sky += vec3(1.0, 0.86, 0.62) * pow(sunDot, 10.0) * 0.34;
  sky += vec3(1.0, 0.96, 0.86) * smoothstep(0.9955, 0.9994, sunDot) * 1.35;

  if (uCloudOctaves > 0 && rayDir.y > 0.02) {
    vec2 cloudUv = rayDir.xz / (rayDir.y + 0.14) * 1.32 + vec2(uTime * 0.015, uTime * 0.007);
    float c = fbm(cloudUv, uCloudOctaves);
    float cLit = fbm(cloudUv + sunD.xz * 0.08, max(1, uCloudOctaves - 1));
    float density = smoothstep(0.46, 0.78, c) * smoothstep(0.02, 0.22, rayDir.y);
    float selfShade = clamp(0.65 + (c - cLit) * 2.2, 0.35, 1.05);
    vec3 cloudBase = mix(vec3(0.76, 0.83, 0.92), vec3(1.0, 0.96, 0.88), pow(sunDot, 2.6) * 0.75 + selfShade * 0.25);
    sky = mix(sky, cloudBase, density * 0.68);
  }

  fragColor = vec4(sky, 1.0);
}
`;

const SHADOW_VS = `
in vec3 position;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
void main() {
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const SHADOW_FS = `
precision mediump float;
out vec4 fragColor;
void main() {
  fragColor = vec4(1.0);
}
`;

const LIT_VS = `
in vec3 position;
in vec3 normal;
in vec2 uv;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
uniform mat3 uNormalMat;
uniform mat4 uLightVP;
out vec3 vWorldPos;
out vec3 vWorldNormal;
out vec2 vUv;
out vec4 vLightSpacePos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(uNormalMat * normal);
  vUv = uv;
  vLightSpacePos = uLightVP * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const LIT_FS = `
precision highp float;
in vec3 vWorldPos;
in vec3 vWorldNormal;
in vec2 vUv;
in vec4 vLightSpacePos;
uniform sampler2D uTex;
uniform sampler2D uPbrMap;
uniform highp sampler2D uShadowMap;
uniform vec4 uTint;
uniform vec3 uEmissive;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uMuzzlePos;
uniform vec3 uMuzzleColor;
uniform float uWorldAo;
uniform vec3 uMatProps;
uniform float uBumpScale;
uniform float uShadowStrength;
uniform float uShadowTexelSize;
uniform int uShadowSamples;
uniform int uShadowsEnabled;
uniform int uDetailLevel;
uniform float uTime;
uniform float uIsWater;
uniform vec4 uCrystalFx;
uniform float uStudioLight;
out vec4 fragColor;

const float PI = 3.14159265359;

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float worldNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

vec3 crystalHash3(vec3 p) {
  p = vec3(
    dot(p, vec3(127.1, 311.7, 74.7)),
    dot(p, vec3(269.5, 183.3, 246.1)),
    dot(p, vec3(113.5, 271.9, 124.6))
  );
  return fract(sin(p) * 43758.5453);
}

vec3 crystalVoronoi3D(vec3 x) {
  vec3 n = floor(x);
  vec3 f = fract(x);
  float f1 = 8.0;
  float f2 = 8.0;
  float cellId = 0.0;
  for (int k = 0; k <= 1; k++) {
    for (int j = 0; j <= 1; j++) {
      for (int i = 0; i <= 1; i++) {
        vec3 g = vec3(float(i), float(j), float(k)) - 0.5;
        vec3 o = crystalHash3(n + g);
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < f1) {
          f2 = f1;
          f1 = d;
          cellId = o.x;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
  }
  return vec3(sqrt(f1), sqrt(f2) - sqrt(f1), cellId);
}

vec3 perturbNormal(vec3 N, vec3 pos, vec2 uv, vec2 normalXY, float strength) {
  vec3 dp1 = dFdx(pos);
  vec3 dp2 = dFdy(pos);
  vec2 duv1 = dFdx(uv);
  vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, N);
  vec3 dp1perp = cross(N, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float maxSq = max(dot(T, T), dot(B, B));
  if (maxSq < 1e-8) return N;
  float invmax = inversesqrt(maxSq);
  T *= invmax;
  B *= invmax;
  vec3 mapN = vec3((normalXY * 2.0 - 1.0) * strength, 0.0);
  float xySq = dot(mapN.xy, mapN.xy);
  if (xySq > 0.92) {
    mapN.xy *= inversesqrt(xySq) * 0.96;
    xySq = 0.9216;
  }
  mapN.z = sqrt(max(0.05, 1.0 - xySq));
  return normalize(T * mapN.x + B * mapN.y + N * mapN.z);
}

float D_GGX(float ndh, float r) {
  float a = r * r;
  float a2 = a * a;
  float d = (ndh * ndh) * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 0.0001);
}

float G_SchlickGGX(float ndx, float r) {
  float k = ((r + 1.0) * (r + 1.0)) * 0.125;
  return ndx / max(ndx * (1.0 - k) + k, 0.0001);
}

float G_Smith(float ndv, float ndl, float r) {
  return G_SchlickGGX(ndv, r) * G_SchlickGGX(ndl, r);
}

vec3 F_SchlickRoughness(float cosTheta, vec3 F0, float r) {
  return F0 + (max(vec3(1.0 - r), F0) - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

vec3 sampleEnvironment(vec3 reflDir, vec3 sunDir, vec3 skyCol, vec3 groundCol, vec3 sunCol, vec3 fogColLin, float roughness) {
  float upFactor = clamp(reflDir.y * 0.5 + 0.5, 0.0, 1.0);
  float sharpness = mix(0.18, 0.85, roughness);
  vec3 env = mix(groundCol * 0.92, skyCol * 1.24, smoothstep(0.15 - sharpness * 0.12, 0.88, upFactor));
  float horizonGlow = exp(-abs(reflDir.y) * mix(7.5, 3.2, roughness));
  env = mix(env, fogColLin * 1.08, horizonGlow * 0.52);
  float sunSpecExp = mix(110.0, 8.0, roughness);
  float sunSpec = pow(max(dot(reflDir, sunDir), 0.0), sunSpecExp) * mix(1.4, 0.25, roughness);
  env += sunCol * sunSpec;
  return env;
}

float sampleShadowCmp(vec2 uv, float cmpDepth) {
  float storedDepth = texture(uShadowMap, uv).r;
  return step(cmpDepth, storedDepth);
}

float computeDirectionalShadow(vec3 geomN, vec3 sunDir) {
  if (uShadowsEnabled == 0) return 1.0;
  vec3 proj = vLightSpacePos.xyz / max(vLightSpacePos.w, 0.0001);
  proj = proj * 0.5 + 0.5;
  if (proj.z >= 1.0 || proj.z <= 0.0) return 1.0;
  vec2 edgeDist = abs(proj.xy - 0.5) * 2.0;
  float frustumEdge = max(edgeDist.x, edgeDist.y);
  if (frustumEdge >= 1.0) return 1.0;

  float ndl = max(dot(geomN, sunDir), 0.0);
  float bias = max(0.0006, 0.0022 * (1.0 - ndl));
  float cmpDepth = proj.z - bias;

  float vis = 0.0;
  if (uShadowSamples <= 1) {
    vis = sampleShadowCmp(proj.xy, cmpDepth);
  } else if (uShadowSamples <= 4) {
    float r = uShadowTexelSize * 1.35;
    vis += sampleShadowCmp(proj.xy + vec2(-r, -r), cmpDepth);
    vis += sampleShadowCmp(proj.xy + vec2( r, -r), cmpDepth);
    vis += sampleShadowCmp(proj.xy + vec2(-r,  r), cmpDepth);
    vis += sampleShadowCmp(proj.xy + vec2( r,  r), cmpDepth);
    vis *= 0.25;
  } else {
    float angle = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853;
    float ca = cos(angle);
    float sa = sin(angle);
    mat2 rot = mat2(ca, -sa, sa, ca);
    float spread = uShadowTexelSize * 1.85;
    vec2 poisson[9];
    poisson[0] = vec2(0.0, 0.0);
    poisson[1] = vec2(0.9558, -0.1816);
    poisson[2] = vec2(0.5015, -0.7850);
    poisson[3] = vec2(-0.3418, -0.8920);
    poisson[4] = vec2(-0.9210, -0.2562);
    poisson[5] = vec2(-0.6844, 0.6540);
    poisson[6] = vec2(0.1120, 0.9420);
    poisson[7] = vec2(0.7520, 0.5910);
    poisson[8] = vec2(-0.1800, 0.3400);
    for (int i = 0; i < 9; i++) {
      vec2 offset = (rot * poisson[i]) * spread;
      vis += sampleShadowCmp(proj.xy + offset, cmpDepth);
    }
    vis /= 9.0;
  }

  float edgeFade = smoothstep(0.84, 0.99, frustumEdge);
  float rawShadow = mix(vis, 1.0, edgeFade);
  return mix(1.0, rawShadow, uShadowStrength);
}

vec3 acesToneMap(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 uv = vUv;
  if (uIsWater > 0.5) {
    uv += vec2(sin(vWorldPos.z * 1.4 + uTime * 2.1) * 0.035, cos(vWorldPos.x * 1.6 + uTime * 1.8) * 0.035);
  }
  vec4 texel = texture(uTex, uv);
  float alpha = texel.a * uTint.a;
  if (alpha < 0.04) discard;
  vec3 albedo = texel.rgb * uTint.rgb;

  vec4 pbrSample = texture(uPbrMap, uv);
  float roughScale = clamp(pbrSample.b * 1.5, 0.08, 1.45);
  float microAo = mix(1.0, pbrSample.a, 0.85);
  vec2 normalXY = pbrSample.rg;

  vec3 geomN = normalize(vWorldNormal);
  vec3 n = geomN;

  if (uIsWater > 0.5) {
    vec2 wUv1 = uv * 1.45 + vec2(uTime * 0.032, uTime * 0.021);
    vec2 wUv2 = uv * 2.15 - vec2(uTime * 0.026, uTime * 0.038);
    vec2 wN1 = texture(uPbrMap, wUv1).rg;
    vec2 wN2 = texture(uPbrMap, wUv2).rg;
    normalXY = (wN1 + wN2) * 0.5;
    n = perturbNormal(geomN, vWorldPos, uv, normalXY, 1.15 * uBumpScale);
  } else if (uDetailLevel >= 1 && uBumpScale > 0.01) {
    n = perturbNormal(geomN, vWorldPos, uv, normalXY, uBumpScale * 0.92);
  } else if (uBumpScale > 0.01) {
    float luma = dot(texel.rgb, vec3(0.299, 0.587, 0.114));
    vec3 dPdx = dFdx(vWorldPos);
    vec3 dPdy = dFdy(vWorldPos);
    float dLdx = dFdx(luma);
    float dLdy = dFdy(luma);
    vec3 surfGrad = dPdx * dLdx + dPdy * dLdy;
    if (length(surfGrad) > 0.0001) {
      vec3 bump = normalize(n - clamp(surfGrad * (2.4 * uBumpScale), vec3(-0.38), vec3(0.38)));
      n = normalize(mix(n, bump, clamp(0.42 * uBumpScale, 0.0, 0.62)));
    }
  }

  if (uDetailLevel >= 2 && uWorldAo > 0.5 && uIsWater < 0.5) {
    float macroNoise = worldNoise(vWorldPos.xz * 0.27);
    float microNoise = worldNoise(vWorldPos.xz * 2.8 + vWorldPos.yy * 1.9);
    albedo *= 0.92 + 0.16 * (macroNoise * 0.65 + microNoise * 0.35);
    roughScale *= 0.92 + 0.16 * macroNoise;
    if (abs(geomN.y) < 0.45 && vWorldPos.y >= -0.05 && vWorldPos.y < 0.85) {
      float grime = 1.0 - smoothstep(0.0, 0.85, vWorldPos.y);
      albedo *= mix(1.0, 0.78, grime * 0.68);
      microAo *= mix(1.0, 0.74, grime * 0.65);
    }
  }

  float metallic = clamp(uMatProps.x, 0.0, 1.0);
  float roughness = clamp(uMatProps.y * roughScale, 0.04, 1.0);
  float envReflect = clamp(uMatProps.z, 0.0, 1.0);
  if (roughScale < 0.35 && uIsWater < 0.5) {
    envReflect = max(envReflect, mix(0.68, 0.12, roughness));
  }

  float crystalAmt = clamp(uCrystalFx.x, 0.0, 1.0);
  float crackAmt = clamp(uCrystalFx.y, 0.0, 1.0);
  float innerLightAmt = max(uCrystalFx.z, 0.0);
  vec3 crystalEmissive = vec3(0.0);

  if (crystalAmt > 0.001) {
    vec3 cPos = vec3(vWorldPos.x, vWorldPos.y - uCrystalFx.w, vWorldPos.z) * 5.6;
    vec3 cell = crystalVoronoi3D(cPos);
    vec3 macroCell = crystalVoronoi3D(cPos * 0.44 + vec3(2.3, -0.8, 1.7));

    vec3 facetN = normalize(n + (crystalHash3(floor(cPos * 1.4)) - 0.5) * (0.72 * crystalAmt));
    n = normalize(mix(n, facetN, crystalAmt * 0.85));

    vec3 crystalCyan = vec3(0.30, 0.88, 1.0);
    vec3 crystalViolet = vec3(0.68, 0.34, 1.0);
    vec3 crystalCol = mix(crystalCyan, crystalViolet, cell.z);
    float edgeSparkle = 1.0 - smoothstep(0.0, 0.14, cell.y);
    crystalCol += vec3(0.28, 0.36, 0.45) * edgeSparkle;

    albedo = mix(albedo, crystalCol, crystalAmt * 0.90);
    metallic = mix(metallic, 0.22, crystalAmt);
    roughness = mix(roughness, 0.11, crystalAmt);
    envReflect = mix(envReflect, 0.96, crystalAmt);

    float cRim = pow(clamp(1.0 - max(dot(n, normalize(uCamPos - vWorldPos)), 0.0), 0.0, 1.0), 2.3);
    crystalEmissive += mix(crystalViolet, crystalCyan, cRim) * (0.28 + 0.55 * cRim) * crystalAmt;

    if (crackAmt > 0.001) {
      float relY = vWorldPos.y - uCrystalFx.w;
      float coreDist = abs(relY - 1.02);
      float wave = clamp(crackAmt * 1.55 - coreDist * 0.42, 0.0, 1.0);
      float mainCrack = 1.0 - smoothstep(0.012, 0.048 + wave * 0.125, macroCell.y);
      float branchCrack = 1.0 - smoothstep(0.010, 0.036 + wave * 0.075, cell.y);
      float crackMask = clamp(mainCrack + branchCrack * 0.65, 0.0, 1.0) * smoothstep(0.0, 0.20, wave);

      float crackHalo = (1.0 - smoothstep(0.02, 0.34, macroCell.y)) * wave;
      vec3 lightCoreCol = mix(vec3(0.45, 0.94, 1.0), vec3(1.0, 0.98, 1.0), clamp(innerLightAmt * 0.45, 0.0, 1.0));
      vec3 haloCol = mix(vec3(0.68, 0.28, 1.0), vec3(0.22, 0.92, 1.0), cell.z);

      albedo = mix(albedo, vec3(0.95, 0.99, 1.0), crackMask * 0.85);
      crystalEmissive += lightCoreCol * crackMask * (1.85 * innerLightAmt + 0.65);
      crystalEmissive += haloCol * crackHalo * (0.75 * innerLightAmt);
    }
  }

  vec3 albedoLin = srgbToLinear(albedo);
  vec3 sunColLin = srgbToLinear(uSunColor) * 1.48;
  vec3 ambSkyLin = srgbToLinear(uAmbientSky) * 1.18;
  vec3 ambGroundLin = srgbToLinear(uAmbientGround) * 1.08;
  vec3 fogColLin = srgbToLinear(uFogColor);
  vec3 muzzleColLin = srgbToLinear(uMuzzleColor) * 1.32;
  vec3 emissiveLin = srgbToLinear(uEmissive) + srgbToLinear(crystalEmissive);

  vec3 sunDir = normalize(uSunDir);
  vec3 viewDir = normalize(uCamPos - vWorldPos);
  vec3 halfDir = normalize(sunDir + viewDir);
  vec3 reflDir = reflect(-viewDir, n);

  float shadow = computeDirectionalShadow(geomN, sunDir);

  vec3 hemi = mix(ambGroundLin, ambSkyLin, n.y * 0.5 + 0.5);
  float groundAo = mix(1.0, 0.78 + 0.22 * smoothstep(0.0, 0.60, vWorldPos.y), uWorldAo);
  float combinedAo = groundAo * microAo;

  float ndl = max(dot(n, sunDir), 0.0);
  float wrapNdl = max(dot(n, sunDir) * 0.76 + 0.24, 0.0);
  float ndv = max(dot(n, viewDir), 0.001);
  float ndh = max(dot(n, halfDir), 0.0);
  float vdh = max(dot(viewDir, halfDir), 0.0);

  vec3 f0 = mix(vec3(0.04), albedoLin, metallic);
  vec3 F_dir = f0 + (1.0 - f0) * pow(clamp(1.0 - vdh, 0.0, 1.0), 5.0);
  float NDF = D_GGX(ndh, roughness);
  float G = G_Smith(ndv, max(ndl, 0.001), roughness);
  vec3 directSpec = (NDF * G * F_dir) / max(4.0 * ndv * max(ndl, 0.001), 0.025);

  vec3 kD = (vec3(1.0) - F_dir) * (1.0 - metallic * 0.85);
  vec3 directLight = (kD * albedoLin * (ndl * 0.88 + wrapNdl * 0.12) + directSpec * ndl * 0.68) * sunColLin * shadow;

  vec3 F_env = F_SchlickRoughness(ndv, f0, roughness);
  vec3 envCol = sampleEnvironment(reflDir, sunDir, ambSkyLin, ambGroundLin, sunColLin, fogColLin, roughness);
  float envMask = envReflect * (1.0 - roughness * 0.62) * mix(0.42, 1.0, shadow * 0.55 + 0.45) * microAo;
  vec3 indirectSpec = envCol * F_env * envMask;
  if (uIsWater > 0.5) {
    float waterFresnel = pow(clamp(1.0 - ndv, 0.0, 1.0), 3.6);
    indirectSpec += envCol * (0.28 + 0.72 * waterFresnel);
    alpha = mix(0.76, 0.94, waterFresnel);
  }

  vec3 toMuzzle = uMuzzlePos - vWorldPos;
  float mDist = length(toMuzzle);
  float mAtten = 1.0 / (1.0 + 0.18 * mDist * mDist);
  float mNdl = max(dot(n, toMuzzle / max(mDist, 0.001)), 0.0);
  vec3 muzzleLight = albedoLin * (1.0 - metallic * 0.5) * muzzleColLin * (mAtten * (0.35 + 0.65 * mNdl));

  vec3 studioLight = vec3(0.0);
  if (uStudioLight > 0.001) {
    vec3 upRef = abs(viewDir.y) > 0.98 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    vec3 camRight = normalize(cross(upRef, viewDir));
    vec3 camUp = cross(viewDir, camRight);
    vec3 keyDir = normalize(viewDir * 0.68 + camRight * 0.52 + camUp * 0.52);
    vec3 fillDir = normalize(viewDir * 0.60 - camRight * 0.74 + camUp * 0.28);
    float keyNdl = max(dot(n, keyDir) * 0.80 + 0.20, 0.0);
    float fillNdl = max(dot(n, fillDir) * 0.75 + 0.25, 0.0);
    vec3 keyCol = vec3(1.32, 1.24, 1.12);
    vec3 fillCol = vec3(0.32, 0.48, 0.76);
    vec3 keyHalf = normalize(keyDir + viewDir);
    float keyNdh = max(dot(n, keyHalf), 0.0);
    float keySpec = D_GGX(keyNdh, roughness) * G_Smith(ndv, keyNdl, roughness) * 0.24;
    float rim = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.5) * smoothstep(-0.25, 0.75, n.y * 0.5 + 0.5);
    vec3 rimCol = vec3(0.55, 0.82, 1.15) * (rim * 0.72);
    vec3 studioDiff = albedoLin * (1.0 - metallic * 0.7) * (keyCol * keyNdl * 0.92 + fillCol * fillNdl * 0.52);
    studioLight = (studioDiff + keyCol * keySpec * F_env + rimCol) * uStudioLight;
  }

  vec3 colorLin = albedoLin * (1.0 - metallic * 0.68) * hemi * combinedAo
                + directLight
                + indirectSpec
                + muzzleLight
                + studioLight
                + emissiveLin;

  vec3 color = linearToSrgb(acesToneMap(colorLin));

  float dist = length(uCamPos - vWorldPos);
  float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 0.92));

  fragColor = vec4(color, alpha);
}
`;

const UNLIT_VS = `
in vec3 position;
in vec2 uv;
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}
`;

const UNLIT_FS = `
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec4 uColor;
out vec4 fragColor;
void main() {
  vec4 texel = texture(uTex, vUv) * uColor;
  if (texel.a < 0.02) discard;
  fragColor = texel;
}
`;

const POST_VS = `
in vec3 position;
out vec2 vUv;
void main() {
  vec2 ndc = position.xy * 2.0;
  vUv = ndc * 0.5 + 0.5;
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const BLOOM_EXTRACT_FS = `
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uThreshold;
out vec4 fragColor;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float soft = clamp((luma - uThreshold) / 0.35, 0.0, 1.0);
  fragColor = vec4(c * soft * soft, 1.0);
}
`;

const BLOOM_BLUR_FS = `
precision mediump float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexelStep;
out vec4 fragColor;
void main() {
  vec3 acc = texture(uTex, vUv).rgb * 0.227027;
  acc += texture(uTex, vUv + uTexelStep * 1.3846).rgb * 0.316216;
  acc += texture(uTex, vUv - uTexelStep * 1.3846).rgb * 0.316216;
  acc += texture(uTex, vUv + uTexelStep * 3.2308).rgb * 0.070270;
  acc += texture(uTex, vUv - uTexelStep * 3.2308).rgb * 0.070270;
  fragColor = vec4(acc, 1.0);
}
`;

const BLOOM_COMPOSITE_FS = `
precision highp float;
in vec2 vUv;
uniform sampler2D uSceneTex;
uniform sampler2D uBloomTex;
uniform vec2 uTexelSize;
uniform float uBloomStrength;
out vec4 fragColor;
void main() {
  vec3 center = texture(uSceneTex, vUv).rgb;
  vec3 blurN = (
    texture(uSceneTex, vUv + vec2(uTexelSize.x, 0.0)).rgb +
    texture(uSceneTex, vUv - vec2(uTexelSize.x, 0.0)).rgb +
    texture(uSceneTex, vUv + vec2(0.0, uTexelSize.y)).rgb +
    texture(uSceneTex, vUv - vec2(0.0, uTexelSize.y)).rgb
  ) * 0.25;
  vec3 sharp = clamp(center + (center - blurN) * 0.14, 0.0, 1.0);
  vec3 bloom = texture(uBloomTex, vUv).rgb * uBloomStrength;
  vec3 col = sharp + bloom;
  vec2 vigUv = vUv - 0.5;
  float vig = 1.0 - dot(vigUv, vigUv) * 0.22;
  fragColor = vec4(clamp(col * vig, 0.0, 1.0), 1.0);
}
`;

function rgbComponents(hex: number): [number, number, number] {
  return [
    ((hex >>> 16) & 0xff) / 255,
    ((hex >>> 8) & 0xff) / 255,
    (hex & 0xff) / 255,
  ];
}

function mapUvFrequency(tag: MatTag): number {
  switch (tag) {
    case MatTag.WINDOW:
    case MatTag.TARGET_RED:
    case MatTag.NUKETOWN_SIGN:
    case MatTag.BARREL_RED:
    case MatTag.BARREL_BLUE:
    case MatTag.GLASS_DARK:
    case MatTag.HEADLIGHT:
    case MatTag.TAILLIGHT:
    case MatTag.WHEEL_RIM:
    case MatTag.WOOD_CRATE:
    case MatTag.DOOR_WOOD:
    case MatTag.AC_UNIT:
      return 0;
    case MatTag.ASPHALT:
    case MatTag.GRASS:
    case MatTag.DOCK_CONCRETE:
    case MatTag.TILE:
    case MatTag.STONE_PAVING:
      return 0.58;
    case MatTag.BRICK:
    case MatTag.CONTAINER_RED:
    case MatTag.CONTAINER_BLUE:
    case MatTag.CONTAINER_YELLOW:
    case MatTag.CONTAINER_GREEN:
    case MatTag.SANDBAG:
      return 0.62;
    default:
      return 0.48;
  }
}

function mapMatTint(tag: MatTag): [number, number, number] {
  if (tag === MatTag.BLUE_STUCCO) return [0.88, 0.94, 1.0];
  if (tag === MatTag.YELLOW_STUCCO) return [1.0, 0.95, 0.85];
  return [1, 1, 1];
}

function mapMatEmissive(tag: MatTag): [number, number, number] {
  if (tag === MatTag.HEADLIGHT) return [0.85, 0.82, 0.72];
  if (tag === MatTag.TAILLIGHT) return [0.75, 0.1, 0.08];
  return [0, 0, 0];
}

function mapMatPbr(tag: MatTag): PbrParams {
  switch (tag) {
    case MatTag.CHROME:
      return { metallic: 0.98, roughness: 0.14, envReflect: 0.94, bumpScale: 0.35 };
    case MatTag.WHEEL_RIM:
      return { metallic: 0.92, roughness: 0.22, envReflect: 0.8, bumpScale: 0.7 };
    case MatTag.STEEL:
    case MatTag.TREADPLATE:
    case MatTag.METAL_SHUTTER:
    case MatTag.CAR_GRILLE:
      return { metallic: 0.82, roughness: 0.36, envReflect: 0.56, bumpScale: 1.0 };
    case MatTag.CAR_TEAL:
    case MatTag.CAR_RED:
    case MatTag.BUS_YELLOW:
      return { metallic: 0.28, roughness: 0.16, envReflect: 0.72, bumpScale: 0.45 };
    case MatTag.GLASS_DARK:
    case MatTag.WINDOW:
      return { metallic: 0.18, roughness: 0.08, envReflect: 0.92, bumpScale: 0.15 };
    case MatTag.WATER:
      return { metallic: 0.1, roughness: 0.06, envReflect: 0.96, bumpScale: 0.8 };
    case MatTag.HEADLIGHT:
    case MatTag.TAILLIGHT:
      return { metallic: 0.15, roughness: 0.12, envReflect: 0.75, bumpScale: 0.2 };
    case MatTag.CONTAINER_RED:
    case MatTag.CONTAINER_BLUE:
    case MatTag.CONTAINER_YELLOW:
    case MatTag.CONTAINER_GREEN:
    case MatTag.BARREL_RED:
    case MatTag.BARREL_BLUE:
    case MatTag.BARREL_HAZARD:
    case MatTag.ROOF:
    case MatTag.AC_UNIT:
      return { metallic: 0.55, roughness: 0.45, envReflect: 0.38, bumpScale: 1.0 };
    case MatTag.MILITARY_GREEN:
      return { metallic: 0.32, roughness: 0.54, envReflect: 0.25, bumpScale: 0.95 };
    case MatTag.TIRE_BLACK:
      return { metallic: 0.04, roughness: 0.76, envReflect: 0.12, bumpScale: 1.25 };
    case MatTag.ASPHALT:
    case MatTag.DOCK_CONCRETE:
    case MatTag.CONCRETE_WALL:
    case MatTag.STONE_PAVING:
      return { metallic: 0.02, roughness: 0.82, envReflect: 0.12, bumpScale: 1.25 };
    case MatTag.TILE:
      return { metallic: 0.04, roughness: 0.48, envReflect: 0.24, bumpScale: 0.95 };
    case MatTag.GRASS:
    case MatTag.SANDBAG:
    case MatTag.CANVAS_OLIVE:
      return { metallic: 0.02, roughness: 0.92, envReflect: 0.04, bumpScale: 1.3 };
    default:
      return { metallic: 0.04, roughness: 0.74, envReflect: 0.12, bumpScale: 1.05 };
  }
}

function hashCodeStr(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return h;
}

class StrikeZoneThreeRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly textures = new TextureStore();
  private readonly primitives = new PrimitiveLibrary();

  private readonly skyScene = new THREE.Scene();
  private readonly worldScene = new THREE.Scene();
  private readonly overlayScene = new THREE.Scene();
  private readonly shadowScene = new THREE.Scene();
  private readonly postScene = new THREE.Scene();

  private readonly envRenderTarget: THREE.WebGLRenderTarget;
  private readonly ak47Lib = new Ak47GlbLibrary();
  private readonly overlaySunLight: THREE.DirectionalLight;
  private readonly overlayFillLight: THREE.DirectionalLight;
  private readonly overlayHemiLight: THREE.HemisphereLight;
  private readonly overlayMuzzleLight: THREE.PointLight;
  private readonly worldSunLight: THREE.DirectionalLight;
  private readonly worldHemiLight: THREE.HemisphereLight;
  private showFpAk = false;
  private showLobbyAk = false;
  private lastFrameDt = 0.016;

  private readonly camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 380);
  private readonly skyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly shadowCamera = new THREE.OrthographicCamera(-38, 38, 38, -38, 10, 200);

  private shadowTarget: THREE.WebGLRenderTarget | null = null;
  private shadowMapSize = 0;
  private shadowsReady = false;
  private shadowDepthMat: THREE.RawShaderMaterial;
  private skyMat: THREE.RawShaderMaterial;
  private skyGeom: THREE.BufferGeometry;

  private sceneTarget: THREE.WebGLRenderTarget | null = null;
  private bloomTargetA: THREE.WebGLRenderTarget | null = null;
  private bloomTargetB: THREE.WebGLRenderTarget | null = null;
  private postTargetW = 0;
  private postTargetH = 0;
  private readonly isSoftwareGl: boolean;
  private readonly msaaSamples: number;
  private readonly postMesh: THREE.Mesh;
  private readonly bloomExtractMat: THREE.RawShaderMaterial;
  private readonly bloomBlurMat: THREE.RawShaderMaterial;
  private readonly bloomCompositeMat: THREE.RawShaderMaterial;

  private readonly sharedLit = {
    uLightVP: { value: new THREE.Matrix4() },
    uShadowMap: { value: null as THREE.Texture | null },
    uFogColor: { value: new THREE.Vector3(0.5, 0.6, 0.7) },
    uFogDensity: { value: 0.01 },
    uCamPos: { value: new THREE.Vector3() },
    uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
    uSunColor: { value: new THREE.Vector3(1, 0.95, 0.85) },
    uAmbientSky: { value: new THREE.Vector3(0.3, 0.4, 0.5) },
    uAmbientGround: { value: new THREE.Vector3(0.2, 0.2, 0.2) },
    uMuzzlePos: { value: new THREE.Vector3() },
    uMuzzleColor: { value: new THREE.Vector3() },
    uWorldAo: { value: 1 },
    uShadowStrength: { value: 1 },
    uShadowTexelSize: { value: 1 / 1024 },
    uShadowSamples: { value: 4 },
    uShadowsEnabled: { value: 1 },
    uDetailLevel: { value: 2 },
    uTime: { value: 0 },
    uCrystalFx: { value: new THREE.Vector4(0, 0, 0, 0) },
    uStudioLight: { value: 0 },
  };

  private readonly mapBatches: MapBatchEntry[] = [];
  private lastMapRevision = -1;

  private readonly worldLitPool: PooledMeshEntry[] = [];
  private worldLitCursor = 0;
  private readonly worldUnlitPool: PooledMeshEntry[] = [];
  private worldUnlitCursor = 0;
  private readonly overlayLitPool: PooledMeshEntry[] = [];
  private overlayLitCursor = 0;
  private readonly overlayUnlitPool: PooledMeshEntry[] = [];
  private overlayUnlitCursor = 0;
  private readonly shadowPool: THREE.Mesh[] = [];
  private shadowCursor = 0;

  private readonly botBadges = new Map<string, CachedBadge>();
  private readonly labelTextures = new Map<string, THREE.Texture>();

  private dynamicPerfTier = 0;
  private lastFrameMs = 0;
  private lastRenderTickMs = 0;
  private elapsedClock = 0;
  private currentPbr: PbrParams = { metallic: 0.04, roughness: 0.74, envReflect: 0.12, bumpScale: 1.0 };
  private currentWorldAo = 1;
  private currentShadowStrength = 1;
  private currentStudioLight = 0;
  private readonly currentCrystalFx = new THREE.Vector4(0, 0, 0, 0);

  private readonly camFwd = new THREE.Vector3();
  private readonly camRight = new THREE.Vector3();
  private readonly camUp = new THREE.Vector3();
  private readonly lightViewProjMatrix = new THREE.Matrix4();

  private readonly mRoot = new THREE.Matrix4();
  private readonly mBody = new THREE.Matrix4();
  private readonly mWaist = new THREE.Matrix4();
  private readonly mSub = new THREE.Matrix4();
  private readonly mSub2 = new THREE.Matrix4();
  private readonly mPart = new THREE.Matrix4();
  private readonly mPartLocal = new THREE.Matrix4();
  private readonly mLimbTmp = new THREE.Matrix4();
  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpVec4 = new THREE.Vector4();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpNormalMat = new THREE.Matrix3();
  private readonly halfPi = Math.PI * 0.5;

  private disposed = false;
  private contextLost = false;
  private animId = 0;
  private viewportW = 1280;
  private viewportH = 720;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      depth: true,
      stencil: false,
    });
    this.renderer.autoClear = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;

    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    this.isSoftwareGl = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(rendererStr);
    this.dynamicPerfTier = this.isSoftwareGl ? 1 : 0;
    const maxSamples = typeof gl.MAX_SAMPLES === 'number' ? Number(gl.getParameter(gl.MAX_SAMPLES) || 0) : 0;
    this.msaaSamples = this.isSoftwareGl ? 0 : Math.min(4, maxSamples);

    const maxAniso = this.isSoftwareGl ? 2 : Math.min(16, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.setMaxAnisotropy(maxAniso);
    this.textures.initAll();
    this.primitives.init();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
    roomEnv.dispose();
    pmrem.dispose();

    this.overlayScene.environment = this.envRenderTarget.texture;
    this.overlayScene.environmentIntensity = 0.85;
    this.worldScene.environment = this.envRenderTarget.texture;
    this.worldScene.environmentIntensity = 0.72;

    this.overlaySunLight = new THREE.DirectionalLight(0xffffff, 2.2);
    this.overlayFillLight = new THREE.DirectionalLight(0x9ec5ff, 0.65);
    this.overlayHemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3a322a, 0.8);
    this.overlayMuzzleLight = new THREE.PointLight(0xffb454, 0, 1.8, 2.0);
    this.overlayScene.add(
      this.overlaySunLight,
      this.overlayFillLight,
      this.overlayHemiLight,
      this.overlayMuzzleLight,
    );

    this.worldSunLight = new THREE.DirectionalLight(0xffffff, 2.1);
    this.worldHemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3a322a, 0.75);
    this.worldScene.add(this.worldSunLight, this.worldHemiLight);

    this.ak47Lib.load(maxAniso, this.overlayScene);

    this.shadowDepthMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SHADOW_VS,
      fragmentShader: SHADOW_FS,
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: 2.0,
      polygonOffsetUnits: 3.5,
    });
    this.shadowScene.overrideMaterial = this.shadowDepthMat;

    this.skyGeom = buildBufferGeometryFromInterleaved(buildUnitQuadData());
    this.skyMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uSkyTop: { value: new THREE.Vector3() },
        uSkyBottom: { value: new THREE.Vector3() },
        uFogColor: { value: new THREE.Vector3() },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uCamFwd: { value: new THREE.Vector3(0, 0, -1) },
        uCamRight: { value: new THREE.Vector3(1, 0, 0) },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
        uTanHalfFov: { value: 0.7 },
        uAspect: { value: 16 / 9 },
        uTime: { value: 0 },
        uCloudOctaves: { value: 3 },
      },
    });
    const skyMesh = new THREE.Mesh(this.skyGeom, this.skyMat);
    skyMesh.frustumCulled = false;
    skyMesh.scale.set(2, 2, 1);
    skyMesh.updateMatrix();
    skyMesh.matrixAutoUpdate = false;
    this.skyScene.add(skyMesh);

    this.bloomExtractMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: POST_VS,
      fragmentShader: BLOOM_EXTRACT_FS,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: null },
        uThreshold: { value: 0.80 },
      },
    });
    this.bloomBlurMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: POST_VS,
      fragmentShader: BLOOM_BLUR_FS,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: null },
        uTexelStep: { value: new THREE.Vector2(1 / 320, 0) },
      },
    });
    this.bloomCompositeMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: POST_VS,
      fragmentShader: BLOOM_COMPOSITE_FS,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uSceneTex: { value: null },
        uBloomTex: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uBloomStrength: { value: 0.34 },
      },
    });
    this.postMesh = new THREE.Mesh(this.skyGeom, this.bloomCompositeMat);
    this.postMesh.frustumCulled = false;
    this.postMesh.scale.set(2, 2, 1);
    this.postMesh.updateMatrix();
    this.postMesh.matrixAutoUpdate = false;
    this.postScene.add(this.postMesh);

    this.resize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight);

    canvas.addEventListener('webglcontextlost', this.onContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored, false);

    this.lastFrameMs = performance.now();
    this.lastRenderTickMs = this.lastFrameMs;
    this.animId = requestAnimationFrame(this.loop);
  }

  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
  };

  private readonly onContextRestored = () => {
    this.contextLost = false;
    this.shadowsReady = false;
    this.shadowMapSize = 0;
    this.postTargetW = 0;
    this.postTargetH = 0;
  };

  private disposePostTargets(): void {
    this.sceneTarget?.dispose();
    this.bloomTargetA?.dispose();
    this.bloomTargetB?.dispose();
    this.sceneTarget = null;
    this.bloomTargetA = null;
    this.bloomTargetB = null;
    this.postTargetW = 0;
    this.postTargetH = 0;
  }

  private ensurePostTargets(renderW: number, renderH: number): void {
    const rw = Math.max(2, renderW | 0);
    const rh = Math.max(2, renderH | 0);
    if (this.sceneTarget && this.postTargetW === rw && this.postTargetH === rh) return;
    this.disposePostTargets();
    this.postTargetW = rw;
    this.postTargetH = rh;
    this.sceneTarget = new THREE.WebGLRenderTarget(rw, rh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      samples: this.msaaSamples,
    });
    const bw = Math.max(2, Math.floor(rw * 0.25));
    const bh = Math.max(2, Math.floor(rh * 0.25));
    this.bloomTargetA = new THREE.WebGLRenderTarget(bw, bh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });
    this.bloomTargetB = new THREE.WebGLRenderTarget(bw, bh, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.viewportW && h === this.viewportH) return;
    this.viewportW = w;
    this.viewportH = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.dynamicPerfTier >= 1 ? 1.5 : 2);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private effectiveQuality(requested: GraphicsQuality): GraphicsQuality {
    if (this.dynamicPerfTier >= 2) {
      if (requested === GraphicsQuality.ULTRA) return GraphicsQuality.MEDIUM;
      return GraphicsQuality.LOW;
    }
    if (this.dynamicPerfTier === 1) {
      if (requested === GraphicsQuality.ULTRA) return GraphicsQuality.HIGH;
      if (requested === GraphicsQuality.HIGH) return GraphicsQuality.MEDIUM;
      return requested;
    }
    return requested;
  }

  private ensureShadowMapSize(size: number): void {
    if (this.shadowMapSize === size && this.shadowTarget) return;
    if (this.shadowTarget) {
      this.shadowTarget.depthTexture?.dispose();
      this.shadowTarget.dispose();
      this.shadowTarget = null;
    }
    this.shadowMapSize = size;
    const depthTex = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;
    depthTex.wrapS = THREE.ClampToEdgeWrapping;
    depthTex.wrapT = THREE.ClampToEdgeWrapping;
    depthTex.generateMipmaps = false;

    this.shadowTarget = new THREE.WebGLRenderTarget(size, size, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: depthTex,
    });
    this.sharedLit.uShadowMap.value = depthTex;
    this.shadowsReady = true;
  }

  private readonly loop = (nowMs: number) => {
    if (this.disposed) return;
    this.animId = requestAnimationFrame(this.loop);
    if (this.contextLost) return;

    const settings = gameEngine.getSettings();
    const targetFps = Math.max(30, Math.min(120, settings.targetFps));
    const minFrameMs = 1000 / targetFps;
    if (targetFps < 110 && nowMs - this.lastRenderTickMs < minFrameMs * 0.85) {
      return;
    }
    this.lastRenderTickMs = nowMs;

    const rawDt = Math.max(0.001, (nowMs - this.lastFrameMs) / 1000);
    this.lastFrameMs = nowMs;
    this.lastFrameDt = Math.min(0.05, rawDt);
    this.elapsedClock += this.lastFrameDt;

    gameEngine.stepSimulation(rawDt);

    const frameStartMs = performance.now();
    this.renderFrame();
    const spentMs = performance.now() - frameStartMs;
    if (spentMs > 120 && this.dynamicPerfTier < 2) {
      this.dynamicPerfTier++;
    }
  };

  private createLitMaterial(): THREE.RawShaderMaterial {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: LIT_VS,
      fragmentShader: LIT_FS,
      uniforms: {
        uNormalMat: { value: new THREE.Matrix3() },
        uLightVP: this.sharedLit.uLightVP,
        uTex: { value: this.textures.whiteTex },
        uPbrMap: { value: this.textures.defaultPbrTex },
        uShadowMap: this.sharedLit.uShadowMap,
        uTint: { value: new THREE.Vector4(1, 1, 1, 1) },
        uEmissive: { value: new THREE.Vector3(0, 0, 0) },
        uFogColor: this.sharedLit.uFogColor,
        uFogDensity: this.sharedLit.uFogDensity,
        uCamPos: this.sharedLit.uCamPos,
        uSunDir: this.sharedLit.uSunDir,
        uSunColor: this.sharedLit.uSunColor,
        uAmbientSky: this.sharedLit.uAmbientSky,
        uAmbientGround: this.sharedLit.uAmbientGround,
        uMuzzlePos: this.sharedLit.uMuzzlePos,
        uMuzzleColor: this.sharedLit.uMuzzleColor,
        uWorldAo: { value: 1 },
        uMatProps: { value: new THREE.Vector3(0.04, 0.74, 0.12) },
        uBumpScale: { value: 1 },
        uShadowStrength: { value: 1 },
        uShadowTexelSize: this.sharedLit.uShadowTexelSize,
        uShadowSamples: this.sharedLit.uShadowSamples,
        uShadowsEnabled: this.sharedLit.uShadowsEnabled,
        uDetailLevel: this.sharedLit.uDetailLevel,
        uTime: this.sharedLit.uTime,
        uIsWater: { value: 0 },
        uCrystalFx: { value: new THREE.Vector4(0, 0, 0, 0) },
        uStudioLight: { value: 0 },
      },
    });
  }

  private createUnlitMaterial(): THREE.RawShaderMaterial {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: UNLIT_VS,
      fragmentShader: UNLIT_FS,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: this.textures.whiteTex },
        uColor: { value: new THREE.Vector4(1, 1, 1, 1) },
      },
    });
  }

  private acquireLitEntry(isOverlay: boolean): PooledMeshEntry {
    const pool = isOverlay ? this.overlayLitPool : this.worldLitPool;
    const idx = isOverlay ? this.overlayLitCursor++ : this.worldLitCursor++;
    if (idx < pool.length) {
      const entry = pool[idx];
      entry.mesh.visible = true;
      return entry;
    }
    const mat = this.createLitMaterial();
    const mesh = new THREE.Mesh(this.primitives.get(PrimitiveShape.CUBE), mat);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    (isOverlay ? this.overlayScene : this.worldScene).add(mesh);
    const entry = { mesh, mat };
    pool.push(entry);
    return entry;
  }

  private acquireUnlitEntry(isOverlay: boolean): PooledMeshEntry {
    const pool = isOverlay ? this.overlayUnlitPool : this.worldUnlitPool;
    const idx = isOverlay ? this.overlayUnlitCursor++ : this.worldUnlitCursor++;
    if (idx < pool.length) {
      const entry = pool[idx];
      entry.mesh.visible = true;
      return entry;
    }
    const mat = this.createUnlitMaterial();
    const mesh = new THREE.Mesh(this.primitives.get(PrimitiveShape.QUAD), mat);
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    (isOverlay ? this.overlayScene : this.worldScene).add(mesh);
    const entry = { mesh, mat };
    pool.push(entry);
    return entry;
  }

  private acquireShadowMesh(): THREE.Mesh {
    const idx = this.shadowCursor++;
    if (idx < this.shadowPool.length) {
      const m = this.shadowPool[idx];
      m.visible = true;
      return m;
    }
    const m = new THREE.Mesh(this.primitives.get(PrimitiveShape.CUBE), this.shadowDepthMat);
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    this.shadowScene.add(m);
    this.shadowPool.push(m);
    return m;
  }

  private hideUnusedPoolEntries(): void {
    for (let i = this.worldLitCursor; i < this.worldLitPool.length; i++) {
      this.worldLitPool[i].mesh.visible = false;
    }
    for (let i = this.worldUnlitCursor; i < this.worldUnlitPool.length; i++) {
      this.worldUnlitPool[i].mesh.visible = false;
    }
    for (let i = this.overlayLitCursor; i < this.overlayLitPool.length; i++) {
      this.overlayLitPool[i].mesh.visible = false;
    }
    for (let i = this.overlayUnlitCursor; i < this.overlayUnlitPool.length; i++) {
      this.overlayUnlitPool[i].mesh.visible = false;
    }
    for (let i = this.shadowCursor; i < this.shadowPool.length; i++) {
      this.shadowPool[i].visible = false;
    }
  }

  private renderFrame(): void {
    const settings = gameEngine.getSettings();
    const phase = gameEngine.gamePhase;
    const selectedMap = gameEngine.selectedMap;
    const mapCfg = GameConstants.MAPS[selectedMap];
    const effQuality = this.effectiveQuality(settings.graphicsQuality);

    const desiredShadowRes =
      effQuality === GraphicsQuality.LOW
        ? 512
        : effQuality === GraphicsQuality.MEDIUM
          ? 1024
          : effQuality === GraphicsQuality.HIGH
            ? 1536
            : this.isSoftwareGl
              ? 1024
              : 2048;
    if (desiredShadowRes !== this.shadowMapSize) {
      this.ensureShadowMapSize(desiredShadowRes);
    }

    if (this.lastMapRevision !== gameEngine.mapRevision) {
      this.rebuildMapBatches(gameEngine.currentMap, mapCfg);
      this.lastMapRevision = gameEngine.mapRevision;
    }

    this.worldLitCursor = 0;
    this.worldUnlitCursor = 0;
    this.overlayLitCursor = 0;
    this.overlayUnlitCursor = 0;
    this.shadowCursor = 0;
    this.showFpAk = false;
    this.showLobbyAk = false;
    this.ak47Lib.beginWorldFrame();

    const fov = Math.max(18, Math.min(95, gameEngine.cameraFov));
    this.camera.fov = fov;
    this.camera.aspect = this.viewportW / Math.max(1, this.viewportH);
    this.camera.updateProjectionMatrix();

    const camPos = gameEngine.cameraPos;
    this.camera.position.set(camPos.x, camPos.y, camPos.z);
    this.tmpEuler.set(gameEngine.cameraPitch, gameEngine.cameraYaw, gameEngine.cameraRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(this.tmpEuler);
    this.camera.updateMatrixWorld(true);

    const ce = this.camera.matrixWorld.elements;
    this.camRight.set(ce[0], ce[1], ce[2]);
    this.camUp.set(ce[4], ce[5], ce[6]);
    this.camFwd.set(-ce[8], -ce[9], -ce[10]);

    const [sx, sy, sz] = mapCfg.sunPosition;
    const sLen = Math.max(0.001, Math.hypot(sx, sy, sz));
    const sdx = sx / sLen;
    const sdy = sy / sLen;
    const sdz = sz / sLen;

    // 0. Shadow Pass setup + dynamic shadow casters
    this.setupShadowCamera(phase, sdx, sdy, sdz);
    if (phase !== GamePhase.LOBBY) {
      this.drawBotsShadow();
      this.drawSupplyCratesShadow();
      this.drawGroundLootShadow();
    }

    // 1. Update shared lit uniforms for world
    this.updateFrameLitUniforms(mapCfg, sdx, sdy, sdz, effQuality);

    // Sync GLB PBR lighting and atmospheric fog parity
    const [akFgR, akFgG, akFgB] = rgbComponents(mapCfg.fogColor);
    this.ak47Lib.worldFog.uAkFogColor.value.set(akFgR, akFgG, akFgB);
    this.ak47Lib.worldFog.uAkFogDensity.value = mapCfg.fogDensity;
    this.worldSunLight.position.set(sdx, sdy, sdz);
    this.worldSunLight.color.setHex(mapCfg.sunColor);
    this.worldHemiLight.color.setHex(mapCfg.ambientSky);
    this.worldHemiLight.groundColor.setHex(mapCfg.ambientGround);

    if (phase === GamePhase.LOBBY) {
      this.overlaySunLight.position.set(
        this.camRight.x * 0.65 + this.camUp.x * 0.75 - this.camFwd.x * 0.45,
        this.camRight.y * 0.65 + this.camUp.y * 0.75 - this.camFwd.y * 0.45,
        this.camRight.z * 0.65 + this.camUp.z * 0.75 - this.camFwd.z * 0.45,
      );
      this.overlaySunLight.color.setHex(0xfff4e6);
      this.overlaySunLight.intensity = 2.4;
      this.overlayFillLight.position.set(
        -this.camRight.x * 0.7 + this.camUp.x * 0.25 + this.camFwd.x * 0.35,
        -this.camRight.y * 0.7 + this.camUp.y * 0.25 + this.camFwd.y * 0.35,
        -this.camRight.z * 0.7 + this.camUp.z * 0.25 + this.camFwd.z * 0.35,
      );
      this.overlayFillLight.intensity = 0.85;
      this.overlayHemiLight.color.setHex(0xdbeafe);
      this.overlayHemiLight.groundColor.setHex(0x3a322a);
      this.overlayHemiLight.intensity = 0.85;
      this.overlayMuzzleLight.intensity = 0;
    } else {
      this.overlaySunLight.position.set(sdx, sdy, sdz);
      this.overlaySunLight.color.setHex(mapCfg.sunColor);
      this.overlaySunLight.intensity = 2.2;
      this.overlayFillLight.position.set(-sdx, 0.35, -sdz);
      this.overlayFillLight.intensity = 0.35;
      this.overlayHemiLight.color.setHex(mapCfg.ambientSky);
      this.overlayHemiLight.groundColor.setHex(mapCfg.ambientGround);
      this.overlayHemiLight.intensity = 0.8;
      this.overlayMuzzleLight.position.set(
        gameEngine.muzzleLightPos.x,
        gameEngine.muzzleLightPos.y,
        gameEngine.muzzleLightPos.z,
      );
      this.overlayMuzzleLight.intensity = gameEngine.muzzleLightIntensity * 4.5;
    }

    // Populate world dynamic entities
    this.currentWorldAo = 1;
    this.currentShadowStrength = this.shadowsReady ? 1.0 : 0;
    this.currentStudioLight = 0;
    this.currentCrystalFx.set(0, 0, 0, 0);

    if (phase !== GamePhase.LOBBY) {
      this.drawBotsOpaque();
      this.drawSupplyCratesOpaque();
      this.drawGroundLootOpaque();
      this.drawVfxOpaque();

      this.currentShadowStrength = this.shadowsReady ? 0.72 : 0;
      this.drawWorldTranslucentEntities();
    }

    // Populate overlay layer (Lobby showcase or First-Person Viewmodel)
    if (phase === GamePhase.LOBBY) {
      this.drawLobbyShowcase();
    } else if (gameEngine.viewModelState.visible) {
      this.drawFirstPersonViewModel();
    }

    this.hideUnusedPoolEntries();
    this.ak47Lib.hideUnusedFrameRigs(this.showFpAk, this.showLobbyAk);

    // Update sky uniforms
    const [stR, stG, stB] = rgbComponents(mapCfg.skyTop);
    const [sbR, sbG, sbB] = rgbComponents(mapCfg.skyBottom);
    const [fgR, fgG, fgB] = rgbComponents(mapCfg.fogColor);
    this.skyMat.uniforms.uSkyTop.value.set(stR, stG, stB);
    this.skyMat.uniforms.uSkyBottom.value.set(sbR, sbG, sbB);
    this.skyMat.uniforms.uFogColor.value.set(fgR, fgG, fgB);
    this.skyMat.uniforms.uSunDir.value.set(sdx, sdy, sdz);
    this.skyMat.uniforms.uCamFwd.value.copy(this.camFwd);
    this.skyMat.uniforms.uCamRight.value.copy(this.camRight);
    this.skyMat.uniforms.uCamUp.value.copy(this.camUp);
    this.skyMat.uniforms.uTanHalfFov.value = Math.tan((fov * 0.5 * Math.PI) / 180);
    this.skyMat.uniforms.uAspect.value = this.camera.aspect;
    this.skyMat.uniforms.uTime.value = this.elapsedClock;
    this.skyMat.uniforms.uCloudOctaves.value =
      effQuality === GraphicsQuality.LOW
        ? 1
        : effQuality === GraphicsQuality.MEDIUM
          ? 2
          : effQuality === GraphicsQuality.HIGH
            ? 3
            : 4;

    // Update static map batch shadow uniforms
    for (const batch of this.mapBatches) {
      const mat = batch.mesh.material as THREE.RawShaderMaterial;
      mat.uniforms.uShadowStrength.value = batch.isTranslucent
        ? this.shadowsReady
          ? 0.72
          : 0
        : this.shadowsReady
          ? 1.0
          : 0;
    }

    // Execute GPU render passes
    if (this.shadowsReady && this.shadowTarget) {
      this.renderer.setRenderTarget(this.shadowTarget);
      this.renderer.clearDepth();
      this.renderer.render(this.shadowScene, this.shadowCamera);
    }

    const usePost =
      !this.isSoftwareGl &&
      this.dynamicPerfTier === 0 &&
      (effQuality === GraphicsQuality.HIGH || effQuality === GraphicsQuality.ULTRA);

    if (usePost) {
      const dpr = this.renderer.getPixelRatio();
      const renderW = Math.max(2, Math.floor(this.viewportW * dpr));
      const renderH = Math.max(2, Math.floor(this.viewportH * dpr));
      this.ensurePostTargets(renderW, renderH);
    }

    if (usePost && this.sceneTarget && this.bloomTargetA && this.bloomTargetB) {
      this.renderer.setRenderTarget(this.sceneTarget);
      this.renderer.setClearColor(mapCfg.fogColor, 1);
      this.renderer.clear(true, true, false);

      // 1. Sky Dome
      this.renderer.render(this.skyScene, this.skyCamera);
      // 2 + 3. World Opaque & Translucent
      this.renderer.render(this.worldScene, this.camera);
      // 4. Camera-space ViewModel / Lobby Showcase
      this.renderer.clearDepth();
      this.renderer.render(this.overlayScene, this.camera);

      // 5. Extract Bright Highlights -> BloomTargetA
      this.postMesh.material = this.bloomExtractMat;
      this.bloomExtractMat.uniforms.uTex.value = this.sceneTarget.texture;
      this.bloomExtractMat.uniforms.uThreshold.value = effQuality === GraphicsQuality.ULTRA ? 0.76 : 0.82;
      this.renderer.setRenderTarget(this.bloomTargetA);
      this.renderer.clear(true, false, false);
      this.renderer.render(this.postScene, this.skyCamera);

      // 6. Dual-pass Separable Gaussian Blur (H + V)
      const stepX = 1 / Math.max(1, this.bloomTargetA.width);
      const stepY = 1 / Math.max(1, this.bloomTargetA.height);
      this.postMesh.material = this.bloomBlurMat;

      this.bloomBlurMat.uniforms.uTex.value = this.bloomTargetA.texture;
      this.bloomBlurMat.uniforms.uTexelStep.value.set(stepX, 0);
      this.renderer.setRenderTarget(this.bloomTargetB);
      this.renderer.render(this.postScene, this.skyCamera);

      this.bloomBlurMat.uniforms.uTex.value = this.bloomTargetB.texture;
      this.bloomBlurMat.uniforms.uTexelStep.value.set(0, stepY);
      this.renderer.setRenderTarget(this.bloomTargetA);
      this.renderer.render(this.postScene, this.skyCamera);

      // Second wider blur pass for softer cinematic glow
      this.bloomBlurMat.uniforms.uTex.value = this.bloomTargetA.texture;
      this.bloomBlurMat.uniforms.uTexelStep.value.set(stepX * 1.8, 0);
      this.renderer.setRenderTarget(this.bloomTargetB);
      this.renderer.render(this.postScene, this.skyCamera);

      this.bloomBlurMat.uniforms.uTex.value = this.bloomTargetB.texture;
      this.bloomBlurMat.uniforms.uTexelStep.value.set(0, stepY * 1.8);
      this.renderer.setRenderTarget(this.bloomTargetA);
      this.renderer.render(this.postScene, this.skyCamera);

      // 7. Composite Bloom + Subtle Sharpen Clarity & Vignette to Screen
      this.postMesh.material = this.bloomCompositeMat;
      this.bloomCompositeMat.uniforms.uSceneTex.value = this.sceneTarget.texture;
      this.bloomCompositeMat.uniforms.uBloomTex.value = this.bloomTargetA.texture;
      this.bloomCompositeMat.uniforms.uTexelSize.value.set(1 / Math.max(1, this.postTargetW), 1 / Math.max(1, this.postTargetH));
      this.bloomCompositeMat.uniforms.uBloomStrength.value = effQuality === GraphicsQuality.ULTRA ? 0.36 : 0.28;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.postScene, this.skyCamera);
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.setClearColor(mapCfg.fogColor, 1);
      this.renderer.clear(true, true, false);

      // 1. Sky Dome
      this.renderer.render(this.skyScene, this.skyCamera);
      // 2 + 3. World Opaque & Translucent
      this.renderer.render(this.worldScene, this.camera);
      // 4. Camera-space ViewModel / Lobby Showcase
      this.renderer.clearDepth();
      this.renderer.render(this.overlayScene, this.camera);
    }
  }

  private setupShadowCamera(phase: GamePhase, sdx: number, sdy: number, sdz: number): void {
    let focusX = 0;
    let focusZ = 0;
    let orthoExtent = 44;
    if (phase !== GamePhase.LOBBY) {
      focusX = gameEngine.cameraPos.x + this.camFwd.x * 14;
      focusZ = gameEngine.cameraPos.z + this.camFwd.z * 14;
      orthoExtent = 38;
    }

    this.shadowCamera.left = -orthoExtent;
    this.shadowCamera.right = orthoExtent;
    this.shadowCamera.top = orthoExtent;
    this.shadowCamera.bottom = -orthoExtent;
    this.shadowCamera.near = 10;
    this.shadowCamera.far = 200;
    this.shadowCamera.updateProjectionMatrix();

    this.shadowCamera.position.set(focusX + sdx * 95, 1.5 + sdy * 95, focusZ + sdz * 95);
    this.shadowCamera.up.set(0, 1, 0);
    this.shadowCamera.lookAt(focusX, 1.5, focusZ);
    this.shadowCamera.updateMatrixWorld(true);

    this.lightViewProjMatrix.multiplyMatrices(
      this.shadowCamera.projectionMatrix,
      this.shadowCamera.matrixWorldInverse,
    );

    if (this.shadowMapSize > 0) {
      this.tmpVec4.set(0, 0, 0, 1).applyMatrix4(this.lightViewProjMatrix);
      const halfRes = this.shadowMapSize * 0.5;
      const tx = this.tmpVec4.x * halfRes;
      const ty = this.tmpVec4.y * halfRes;
      const roundOffX = (Math.floor(tx + 0.5) - tx) / halfRes;
      const roundOffY = (Math.floor(ty + 0.5) - ty) / halfRes;
      this.shadowCamera.projectionMatrix.elements[12] += roundOffX;
      this.shadowCamera.projectionMatrix.elements[13] += roundOffY;
      this.lightViewProjMatrix.multiplyMatrices(
        this.shadowCamera.projectionMatrix,
        this.shadowCamera.matrixWorldInverse,
      );
    }

    this.sharedLit.uLightVP.value.copy(this.lightViewProjMatrix);
  }

  private updateFrameLitUniforms(
    mapCfg: MapConfig,
    sdx: number,
    sdy: number,
    sdz: number,
    quality: GraphicsQuality,
  ): void {
    const [fgR, fgG, fgB] = rgbComponents(mapCfg.fogColor);
    const [scR, scG, scB] = rgbComponents(mapCfg.sunColor);
    const [asR, asG, asB] = rgbComponents(mapCfg.ambientSky);
    const [agR, agG, agB] = rgbComponents(mapCfg.ambientGround);

    this.sharedLit.uFogColor.value.set(fgR, fgG, fgB);
    this.sharedLit.uFogDensity.value = mapCfg.fogDensity;
    this.sharedLit.uCamPos.value.set(
      gameEngine.cameraPos.x,
      gameEngine.cameraPos.y,
      gameEngine.cameraPos.z,
    );
    this.sharedLit.uSunDir.value.set(sdx, sdy, sdz);
    const sunMul = mapCfg.sunIntensity * 0.56;
    this.sharedLit.uSunColor.value.set(scR * sunMul, scG * sunMul, scB * sunMul);
    this.sharedLit.uAmbientSky.value.set(asR * 0.66, asG * 0.66, asB * 0.66);
    this.sharedLit.uAmbientGround.value.set(agR * 0.56, agG * 0.56, agB * 0.56);

    const mInt = gameEngine.muzzleLightIntensity;
    this.sharedLit.uMuzzlePos.value.set(
      gameEngine.muzzleLightPos.x,
      gameEngine.muzzleLightPos.y,
      gameEngine.muzzleLightPos.z,
    );
    if (gameEngine.muzzleLightMythic) {
      this.sharedLit.uMuzzleColor.value.set(
        0.72 * mInt * 2.4,
        0.34 * mInt * 2.4,
        1.0 * mInt * 2.4,
      );
    } else {
      this.sharedLit.uMuzzleColor.value.set(
        1.0 * mInt * 2.2,
        0.68 * mInt * 2.2,
        0.28 * mInt * 2.2,
      );
    }

    this.sharedLit.uTime.value = this.elapsedClock;
    this.sharedLit.uShadowTexelSize.value = 1 / Math.max(1, this.shadowMapSize);
    this.sharedLit.uShadowSamples.value =
      quality === GraphicsQuality.LOW
        ? 1
        : quality === GraphicsQuality.MEDIUM || quality === GraphicsQuality.HIGH
          ? 4
          : 9;
    this.sharedLit.uShadowsEnabled.value = this.shadowsReady ? 1 : 0;
    this.sharedLit.uDetailLevel.value =
      quality === GraphicsQuality.LOW ? 0 : quality === GraphicsQuality.MEDIUM ? 1 : 2;
  }

  // ==================== MATRIX HELPERS ====================

  private applyTranslate(m: THREE.Matrix4, x: number, y: number, z: number): void {
    this.tmpMat.makeTranslation(x, y, z);
    m.multiply(this.tmpMat);
  }

  private applyRotateY(m: THREE.Matrix4, rad: number): void {
    this.tmpMat.makeRotationY(rad);
    m.multiply(this.tmpMat);
  }

  private applyRotateX(m: THREE.Matrix4, rad: number): void {
    this.tmpMat.makeRotationX(rad);
    m.multiply(this.tmpMat);
  }

  private applyRotateZ(m: THREE.Matrix4, rad: number): void {
    this.tmpMat.makeRotationZ(rad);
    m.multiply(this.tmpMat);
  }

  private applyEulerXYZ(m: THREE.Matrix4, rx: number, ry: number, rz: number): void {
    if (rx === 0 && ry === 0 && rz === 0) return;
    this.tmpEuler.set(rx, ry, rz, 'XYZ');
    this.tmpMat.makeRotationFromEuler(this.tmpEuler);
    m.multiply(this.tmpMat);
  }

  private applyScale(m: THREE.Matrix4, sx: number, sy: number, sz: number): void {
    this.tmpScale.set(sx, sy, sz);
    m.scale(this.tmpScale);
  }

  // ==================== DRAW PRIMITIVE HELPERS ====================

  private setPbrUniforms(pbr: PbrParams): void {
    this.currentPbr = pbr;
  }

  private emitLitDraw(
    isOverlay: boolean,
    geometry: THREE.BufferGeometry,
    modelMatrix: THREE.Matrix4,
    tex: THREE.Texture,
    r: number,
    g: number,
    b: number,
    alpha: number,
    er: number,
    eg: number,
    eb: number,
    pbr: PbrParams,
  ): void {
    const entry = this.acquireLitEntry(isOverlay);
    entry.mesh.geometry = geometry;
    entry.mesh.matrix.copy(modelMatrix);

    const isTransparent = alpha < 0.999;
    entry.mesh.renderOrder = isTransparent ? 20 : 0;
    const mat = entry.mat;
    if (mat.transparent !== isTransparent || mat.depthWrite !== !isTransparent) {
      mat.transparent = isTransparent;
      mat.depthWrite = !isTransparent;
      mat.blending = THREE.NormalBlending;
    }

    this.tmpNormalMat.getNormalMatrix(modelMatrix);
    mat.uniforms.uNormalMat.value.copy(this.tmpNormalMat);
    mat.uniforms.uTex.value = tex;
    mat.uniforms.uPbrMap.value = this.textures.getPbrMap(tex);
    mat.uniforms.uTint.value.set(r, g, b, alpha);
    mat.uniforms.uEmissive.value.set(er, eg, eb);
    mat.uniforms.uWorldAo.value = this.currentWorldAo;
    mat.uniforms.uMatProps.value.set(pbr.metallic, pbr.roughness, pbr.envReflect);
    mat.uniforms.uBumpScale.value = pbr.bumpScale;
    mat.uniforms.uShadowStrength.value = this.currentShadowStrength;
    mat.uniforms.uShadowsEnabled.value =
      this.shadowsReady && this.currentShadowStrength > 0.01 ? 1 : 0;
    mat.uniforms.uIsWater.value = 0;
    mat.uniforms.uCrystalFx.value.copy(this.currentCrystalFx);
    mat.uniforms.uStudioLight.value = this.currentStudioLight;
  }

  private drawLitShape(
    isOverlay: boolean,
    parentMatrix: THREE.Matrix4,
    shape: PrimitiveShape,
    tex: THREE.Texture,
    tintHex: number,
    emissiveHex: number,
    px: number,
    py: number,
    pz: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    this.mPartLocal.makeTranslation(px, py, pz);
    this.applyEulerXYZ(this.mPartLocal, rx, ry, rz);
    this.applyScale(this.mPartLocal, sx, sy, sz);
    this.mPart.multiplyMatrices(parentMatrix, this.mPartLocal);

    const [tr, tg, tb] = rgbComponents(tintHex);
    const [er, eg, eb] = rgbComponents(emissiveHex);
    this.emitLitDraw(
      isOverlay,
      this.primitives.get(shape),
      this.mPart,
      tex,
      tr,
      tg,
      tb,
      1,
      er,
      eg,
      eb,
      this.currentPbr,
    );
  }

  private drawShadowShape(
    parentMatrix: THREE.Matrix4,
    shape: PrimitiveShape,
    px: number,
    py: number,
    pz: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    this.mPartLocal.makeTranslation(px, py, pz);
    this.applyEulerXYZ(this.mPartLocal, rx, ry, rz);
    this.applyScale(this.mPartLocal, sx, sy, sz);
    this.mPart.multiplyMatrices(parentMatrix, this.mPartLocal);
    const m = this.acquireShadowMesh();
    m.geometry = this.primitives.get(shape);
    m.matrix.copy(this.mPart);
  }

  private drawShadowModelParts(parentMatrix: THREE.Matrix4, parts: ModelPart[]): void {
    for (const p of parts) {
      if (p.additive || p.role === PartMaterialRole.RETICLE) continue;
      this.mPartLocal.makeTranslation(p.px, p.py, p.pz);
      this.applyEulerXYZ(this.mPartLocal, p.rx, p.ry, p.rz);
      this.applyScale(this.mPartLocal, p.sx, p.sy, p.sz);
      this.mPart.multiplyMatrices(parentMatrix, this.mPartLocal);
      const m = this.acquireShadowMesh();
      m.geometry = this.primitives.get(p.shape);
      m.matrix.copy(this.mPart);
    }
  }

  private drawUnlitMesh(
    isOverlay: boolean,
    geometry: THREE.BufferGeometry,
    modelMatrix: THREE.Matrix4,
    tex: THREE.Texture,
    r: number,
    g: number,
    b: number,
    a: number,
    additive: boolean,
    renderOrder = 30,
  ): void {
    const entry = this.acquireUnlitEntry(isOverlay);
    entry.mesh.geometry = geometry;
    entry.mesh.matrix.copy(modelMatrix);
    entry.mesh.renderOrder = renderOrder;
    entry.mat.uniforms.uTex.value = tex;
    entry.mat.uniforms.uColor.value.set(r, g, b, a);
    entry.mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    entry.mat.side = THREE.DoubleSide;
  }

  private drawUnlitQuad(
    isOverlay: boolean,
    modelMatrix: THREE.Matrix4,
    tex: THREE.Texture,
    r: number,
    g: number,
    b: number,
    a: number,
    additive: boolean,
    renderOrder = 30,
  ): void {
    this.drawUnlitMesh(
      isOverlay,
      this.primitives.get(PrimitiveShape.QUAD),
      modelMatrix,
      tex,
      r,
      g,
      b,
      a,
      additive,
      renderOrder,
    );
  }

  private buildBillboardMatrix(
    out: THREE.Matrix4,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rollRad: number,
  ): void {
    const e = out.elements;
    e[0] = this.camRight.x;
    e[1] = this.camRight.y;
    e[2] = this.camRight.z;
    e[3] = 0;
    e[4] = this.camUp.x;
    e[5] = this.camUp.y;
    e[6] = this.camUp.z;
    e[7] = 0;
    e[8] = -this.camFwd.x;
    e[9] = -this.camFwd.y;
    e[10] = -this.camFwd.z;
    e[11] = 0;
    e[12] = x;
    e[13] = y;
    e[14] = z;
    e[15] = 1;
    if (rollRad !== 0) {
      this.applyRotateZ(out, rollRad);
    }
    this.applyScale(out, w, h, 1);
  }

  private drawBeamBillboard(
    sx: number,
    sy: number,
    sz: number,
    ex: number,
    ey: number,
    ez: number,
    width: number,
    r: number,
    g: number,
    b: number,
    a: number,
  ): void {
    const mx = (sx + ex) * 0.5;
    const my = (sy + ey) * 0.5;
    const mz = (sz + ez) * 0.5;
    const dx = ex - sx;
    const dy = ey - sy;
    const dz = ez - sz;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.05) return;
    const ux = dx / len;
    const uy = dy / len;
    const uz = dz / len;

    const toCamX = gameEngine.cameraPos.x - mx;
    const toCamY = gameEngine.cameraPos.y - my;
    const toCamZ = gameEngine.cameraPos.z - mz;
    let sideX = uy * toCamZ - uz * toCamY;
    let sideY = uz * toCamX - ux * toCamZ;
    let sideZ = ux * toCamY - uy * toCamX;
    const sideLen = Math.hypot(sideX, sideY, sideZ);
    if (sideLen < 1e-4) {
      sideX = 1;
      sideY = 0;
      sideZ = 0;
    } else {
      sideX /= sideLen;
      sideY /= sideLen;
      sideZ /= sideLen;
    }
    const normX = sideY * uz - sideZ * uy;
    const normY = sideZ * ux - sideX * uz;
    const normZ = sideX * uy - sideY * ux;

    const e = this.mRoot.elements;
    e[0] = sideX * width;
    e[1] = sideY * width;
    e[2] = sideZ * width;
    e[3] = 0;
    e[4] = ux * len;
    e[5] = uy * len;
    e[6] = uz * len;
    e[7] = 0;
    e[8] = normX;
    e[9] = normY;
    e[10] = normZ;
    e[11] = 0;
    e[12] = mx;
    e[13] = my;
    e[14] = mz;
    e[15] = 1;

    this.drawUnlitQuad(false, this.mRoot, this.textures.whiteTex, r, g, b, a, true, 32);
  }

  private drawLimbBetween(
    isOverlay: boolean,
    parentMatrix: THREE.Matrix4,
    shape: PrimitiveShape,
    tex: THREE.Texture,
    tintHex: number,
    emissiveHex: number,
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    widthX: number,
    widthZ: number,
  ): void {
    const dx = x0 - x1;
    const dy = y0 - y1;
    const dz = z0 - z1;
    const len = Math.max(0.001, Math.hypot(dx, dy, dz));
    const uyX = dx / len;
    const uyY = dy / len;
    const uyZ = dz / len;

    let refX = 0;
    let refY = 0;
    let refZ = 1;
    if (Math.abs(uyZ) > 0.94) {
      refX = 1;
      refY = 0;
      refZ = 0;
    }
    let uxX = uyY * refZ - uyZ * refY;
    let uxY = uyZ * refX - uyX * refZ;
    let uxZ = uyX * refY - uyY * refX;
    const uLen = Math.max(1e-5, Math.hypot(uxX, uxY, uxZ));
    uxX /= uLen;
    uxY /= uLen;
    uxZ /= uLen;

    const uzX = uxY * uyZ - uxZ * uyY;
    const uzY = uxZ * uyX - uxX * uyZ;
    const uzZ = uxX * uyY - uxY * uyX;

    const e = this.mLimbTmp.elements;
    e[0] = uxX * widthX;
    e[4] = uyX * len;
    e[8] = uzX * widthZ;
    e[12] = (x0 + x1) * 0.5;
    e[1] = uxY * widthX;
    e[5] = uyY * len;
    e[9] = uzY * widthZ;
    e[13] = (y0 + y1) * 0.5;
    e[2] = uxZ * widthX;
    e[6] = uyZ * len;
    e[10] = uzZ * widthZ;
    e[14] = (z0 + z1) * 0.5;
    e[3] = 0;
    e[7] = 0;
    e[11] = 0;
    e[15] = 1;

    this.mPart.multiplyMatrices(parentMatrix, this.mLimbTmp);
    const [tr, tg, tb] = rgbComponents(tintHex);
    const [er, eg, eb] = rgbComponents(emissiveHex);
    this.emitLitDraw(
      isOverlay,
      this.primitives.get(shape),
      this.mPart,
      tex,
      tr,
      tg,
      tb,
      1,
      er,
      eg,
      eb,
      this.currentPbr,
    );
  }

  // ==================== LOBBY SHOWCASE ====================

  private drawLobbyShowcase(): void {
    this.currentWorldAo = 0;
    this.currentShadowStrength = 0;
    this.currentCrystalFx.set(0, 0, 0, 0);

    if (gameEngine.lobbyViewMode === 'main') {
      this.tmpMat.makeTranslation(0, -0.8, -2.18);
      this.mRoot.multiplyMatrices(this.camera.matrixWorld, this.tmpMat);
      this.applyRotateY(this.mRoot, gameEngine.lobbyAnchorYaw);

      this.mSub.copy(this.mRoot);
      this.applyTranslate(this.mSub, 0, 0.016, 0);
      this.applyRotateX(this.mSub, -this.halfPi);
      this.applyScale(this.mSub, 1.38, 1.38, 1);
      this.drawUnlitQuad(true, this.mSub, this.textures.contactShadowTex, 1, 1, 1, 0.72, false, 1);

      this.currentStudioLight = 1.0;

      this.setPbrUniforms({ metallic: 0.22, roughness: 0.42, envReflect: 0.32, bumpScale: 0.9 });
      this.drawLitShape(
        true,
        this.mRoot,
        PrimitiveShape.CYLINDER,
        this.textures.carbonFiberTex,
        0x1a212c,
        0,
        0,
        -0.024,
        0,
        0,
        0,
        0,
        1.24,
        0.044,
        1.24,
      );
      this.setPbrUniforms({ metallic: 0.75, roughness: 0.3, envReflect: 0.65, bumpScale: 0.6 });
      this.drawLitShape(
        true,
        this.mRoot,
        PrimitiveShape.CYLINDER,
        this.textures.gunMetalTex,
        0x3a4554,
        0,
        0,
        0.002,
        0,
        0,
        0,
        0,
        1.08,
        0.014,
        1.08,
      );
      this.setPbrUniforms({ metallic: 0.88, roughness: 0.24, envReflect: 0.8, bumpScale: 0.3 });
      this.drawLitShape(
        true,
        this.mRoot,
        PrimitiveShape.CYLINDER,
        this.textures.brassTex,
        0xd49b35,
        0x452d06,
        0,
        0.001,
        0,
        0,
        0,
        0,
        1.115,
        0.006,
        1.115,
      );

      this.drawLobbyOperatorRig();
      this.currentStudioLight = 0;
    } else {
      this.tmpMat.makeTranslation(0.04, -0.02, -0.94);
      this.mRoot.multiplyMatrices(this.camera.matrixWorld, this.tmpMat);
      this.applyRotateY(this.mRoot, gameEngine.lobbyAnchorYaw);

      this.currentStudioLight = 1.0;
      this.setPbrUniforms({ metallic: 0.22, roughness: 0.42, envReflect: 0.32, bumpScale: 0.9 });
      this.drawLitShape(
        true,
        this.mRoot,
        PrimitiveShape.CYLINDER,
        this.textures.carbonFiberTex,
        0x1a212c,
        0,
        0,
        -0.19,
        0,
        0,
        0,
        0,
        0.7,
        0.024,
        0.7,
      );
      this.setPbrUniforms({ metallic: 0.88, roughness: 0.24, envReflect: 0.8, bumpScale: 0.3 });
      this.drawLitShape(
        true,
        this.mRoot,
        PrimitiveShape.CYLINDER,
        this.textures.brassTex,
        0xd49b35,
        0x452d06,
        0,
        -0.175,
        0,
        0,
        0,
        0,
        0.72,
        0.007,
        0.72,
      );

      this.mBody.copy(this.mRoot);
      this.applyTranslate(this.mBody, 0, gameEngine.lobbyWeaponBobY, 0);
      const baseRotY = Math.PI / 2.2 + gameEngine.lobbyWeaponSpinY;
      this.applyRotateY(this.mBody, baseRotY);

      if (gameEngine.lobbyShowcaseMode === 'melee') {
        const mId = gameEngine.selectedMelee;
        const sc = mId === MeleeId.KATANA ? 0.68 : mId === MeleeId.WRENCH ? 1.15 : 1.32;
        this.applyRotateX(this.mBody, -0.22);
        this.applyRotateZ(this.mBody, 0.18);
        this.applyScale(this.mBody, sc, sc, sc);
        this.drawModelParts(
          true,
          this.mBody,
          WeaponBlueprintFactory.meleeParts[mId],
          gameEngine.selectedSkin,
          null,
          0,
          0,
          0,
          0,
          true,
        );
      } else {
        const wId = gameEngine.selectedWeapon;
        const sc =
          wId === WeaponId.DEAGLE
            ? 1.38
            : wId === WeaponId.MP5 || wId === WeaponId.P90
              ? 1.06
              : wId === WeaponId.AWP
                ? 0.78
                : wId === WeaponId.SHOTGUN
                  ? 0.88
                  : 0.95;
        this.applyScale(this.mBody, sc, sc, sc);
        const lobbyRig = wId === WeaponId.AK47 ? this.ak47Lib.getLobbyRig() : null;
        if (lobbyRig) {
          lobbyRig.setMatrix(this.mBody);
          lobbyRig.resetToRestPose();
          this.showLobbyAk = true;
        } else {
          const mount = WEAPON_MOUNTS[wId];
          this.drawModelParts(
            true,
            this.mBody,
            WeaponBlueprintFactory.weaponParts[wId],
            gameEngine.selectedSkin,
            mount,
            0,
            0,
            0,
            0,
            true,
          );
        }
      }
      this.currentStudioLight = 0;
    }
  }

  private drawLobbyOperatorRig(): void {
    const elapsed = gameEngine.lobbyIdleTime;
    const breathe = Math.sin(elapsed * 1.75) * 0.007;
    const shirtCol = 0xaca68e;
    const pantsCol = 0x6a6d63;
    const vestCol = 0x4e4a3e;
    const gearCol = 0x20242b;
    const metalCol = 0x8a95a5;
    const brassCol = 0xd9a441;
    const skinCol = 0xecc8b2;

    const legs = [
      {
        side: -1,
        hipX: -0.145, hipY: 0.92, hipZ: 0.02,
        kneeX: -0.175, kneeY: 0.48, kneeZ: 0.11,
        ankleX: -0.18, ankleY: 0.1, ankleZ: 0.08,
        footYaw: -0.22,
      },
      {
        side: 1,
        hipX: 0.145, hipY: 0.92, hipZ: -0.02,
        kneeX: 0.185, kneeY: 0.48, kneeZ: 0.02,
        ankleX: 0.2, ankleY: 0.1, ankleZ: -0.1,
        footYaw: 0.3,
      },
    ];

    for (const lp of legs) {
      this.setPbrUniforms({ metallic: 0.04, roughness: 0.82, envReflect: 0.1, bumpScale: 1.05 });
      this.drawLimbBetween(
        true,
        this.mRoot,
        PrimitiveShape.TAPERED_LIMB,
        this.textures.multicamTex,
        pantsCol,
        0,
        lp.hipX,
        lp.hipY,
        lp.hipZ,
        lp.kneeX,
        lp.kneeY,
        lp.kneeZ,
        0.185,
        0.195,
      );
      this.drawLimbBetween(
        true,
        this.mRoot,
        PrimitiveShape.TAPERED_LIMB,
        this.textures.multicamTex,
        pantsCol,
        0,
        lp.kneeX,
        lp.kneeY + 0.02,
        lp.kneeZ,
        lp.ankleX,
        lp.ankleY,
        lp.ankleZ,
        0.155,
        0.165,
      );

      const thighMidX = (lp.hipX + lp.kneeX) * 0.5 + lp.side * 0.095;
      const thighMidY = (lp.hipY + lp.kneeY) * 0.5;
      const thighMidZ = (lp.hipZ + lp.kneeZ) * 0.5;
      this.setPbrUniforms({ metallic: 0.18, roughness: 0.54, envReflect: 0.24, bumpScale: 0.9 });
      if (lp.side > 0) {
        this.drawLitShape(
          true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
          thighMidX, thighMidY, thighMidZ + 0.01, 0, 0.15, -0.05, 0.065, 0.21, 0.125,
        );
        this.drawLitShape(
          true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.gunMetalTex, 0x2f3640, 0,
          thighMidX + 0.01, thighMidY + 0.1, thighMidZ - 0.01, -0.35, 0.15, 0, 0.036, 0.09, 0.045,
        );
        this.drawLitShape(
          true, this.mRoot, PrimitiveShape.CYLINDER, this.textures.molleVestTex, vestCol, 0,
          (lp.hipX + lp.kneeX) * 0.5, thighMidY + 0.04, thighMidZ, 0, 0, 0, 0.185, 0.024, 0.195,
        );
        this.drawLitShape(
          true, this.mRoot, PrimitiveShape.CYLINDER, this.textures.molleVestTex, vestCol, 0,
          (lp.hipX + lp.kneeX) * 0.5, thighMidY - 0.06, thighMidZ, 0, 0, 0, 0.178, 0.024, 0.188,
        );
      } else {
        this.drawLitShape(
          true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
          thighMidX, thighMidY, thighMidZ, 0, -0.15, 0.04, 0.06, 0.18, 0.14,
        );
        this.drawLitShape(
          true, this.mRoot, PrimitiveShape.CYLINDER, this.textures.polymerTex, gearCol, 0,
          (lp.hipX + lp.kneeX) * 0.5, thighMidY, thighMidZ, 0, 0, 0, 0.185, 0.026, 0.195,
        );
      }

      this.mSub.copy(this.mRoot);
      this.applyTranslate(this.mSub, lp.kneeX, lp.kneeY, lp.kneeZ);
      this.applyRotateY(this.mSub, lp.footYaw * 0.5);
      this.setPbrUniforms({ metallic: 0.22, roughness: 0.44, envReflect: 0.28, bumpScale: 0.8 });
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x282d35, 0,
        0, 0, 0.072, 0, 0, 0, 0.135, 0.125, 0.06,
      );
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.CYLINDER, this.textures.polymerTex, gearCol, 0,
        0, 0, 0.005, 0, 0, 0, 0.165, 0.045, 0.172,
      );

      this.mSub.copy(this.mRoot);
      this.applyTranslate(this.mSub, lp.ankleX, 0, lp.ankleZ);
      this.applyRotateY(this.mSub, lp.footYaw);
      this.setPbrUniforms({ metallic: 0.14, roughness: 0.52, envReflect: 0.22, bumpScale: 0.9 });
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.TAPERED_LIMB, this.textures.combatBootTex, 0x453c33, 0,
        0, 0.12, 0, 0, 0, 0, 0.138, 0.17, 0.145,
      );
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.combatBootTex, 0x3d352d, 0,
        0, 0.052, 0.045, 0.08, 0, 0, 0.128, 0.082, 0.24,
      );
      this.setPbrUniforms({ metallic: 0.08, roughness: 0.72, envReflect: 0.12, bumpScale: 1.0 });
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x13161b, 0,
        0, 0.018, 0.045, 0, 0, 0, 0.138, 0.032, 0.26,
      );
    }

    // Pelvis & Tactical War-Belt
    this.setPbrUniforms({ metallic: 0.04, roughness: 0.82, envReflect: 0.1, bumpScale: 1.05 });
    this.drawLitShape(
      true, this.mRoot, PrimitiveShape.ARMOR_PLATE, this.textures.multicamTex, pantsCol, 0,
      0, 0.91, 0, 0, -0.06, 0, 0.39, 0.18, 0.25,
    );
    this.setPbrUniforms({ metallic: 0.16, roughness: 0.58, envReflect: 0.22, bumpScale: 0.95 });
    this.drawLitShape(
      true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
      0, 0.96, 0, 0, -0.06, 0, 0.42, 0.075, 0.275,
    );
    this.setPbrUniforms({ metallic: 0.88, roughness: 0.26, envReflect: 0.8, bumpScale: 0.4 });
    this.drawLitShape(
      true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.brassTex, brassCol, 0x422b05,
      0, 0.96, 0.138, 0, -0.06, 0, 0.075, 0.056, 0.025,
    );
    this.setPbrUniforms({ metallic: 0.16, roughness: 0.58, envReflect: 0.22, bumpScale: 0.95 });
    this.drawLitShape(
      true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
      -0.19, 0.95, 0.06, 0, 0, 0, 0.065, 0.095, 0.09,
    );
    this.drawLitShape(
      true, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
      0, 0.95, -0.15, 0, 0, 0, 0.18, 0.1, 0.075,
    );

    // Upper torso
    this.mWaist.copy(this.mRoot);
    this.applyTranslate(this.mWaist, 0, 0.98 + breathe, 0);
    this.applyEulerXYZ(this.mWaist, Math.sin(elapsed * 1.75) * 0.012, -0.22, 0);

    this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.08, bumpScale: 1.05 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.ARMOR_PLATE, this.textures.multicamTex, shirtCol, 0,
      0, 0.29, 0, 0, 0, 0, 0.48, 0.56, 0.28,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CYLINDER, this.textures.multicamTex, shirtCol, 0,
      0, 0.56, -0.01, 0, 0, 0, 0.2, 0.085, 0.2,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
      0, 0.54, 0.06, 0.25, 0, 0, 0.1, 0.08, 0.08,
    );

    this.setPbrUniforms({ metallic: 0.14, roughness: 0.64, envReflect: 0.18, bumpScale: 1.1 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.ARMOR_PLATE, this.textures.molleVestTex, vestCol, 0,
      0, 0.3, 0.005, 0, 0, 0, 0.515, 0.43, 0.315,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
      -0.15, 0.525, 0, 0, 0, -0.14, 0.1, 0.05, 0.22,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
      0.15, 0.525, 0, 0, 0, 0.14, 0.1, 0.05, 0.22,
    );
    this.setPbrUniforms({ metallic: 0.85, roughness: 0.24, envReflect: 0.78, bumpScale: 0.4 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.RING, this.textures.gunMetalTex, metalCol, 0,
      0.145, 0.45, 0.135, 0.2, 0.1, 0, 0.036, 0.048, 0.016,
    );

    this.setPbrUniforms({ metallic: 0.12, roughness: 0.66, envReflect: 0.18, bumpScale: 1.0 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, 0x8a7f68, 0,
      0, 0.385, 0.155, -0.06, 0, 0, 0.175, 0.09, 0.035,
    );
    for (let pIdx = -1; pIdx <= 1; pIdx++) {
      const px = pIdx * 0.088;
      this.setPbrUniforms({ metallic: 0.15, roughness: 0.62, envReflect: 0.18, bumpScale: 1.05 });
      this.drawLitShape(
        true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
        px, 0.19, 0.165, 0, 0, 0, 0.075, 0.135, 0.06,
      );
      this.setPbrUniforms({ metallic: 0.28, roughness: 0.42, envReflect: 0.32, bumpScale: 0.8 });
      this.drawLitShape(
        true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x181c22, 0,
        px, 0.255, 0.168, -0.06, 0, 0, 0.054, 0.065, 0.036,
      );
    }
    this.setPbrUniforms({ metallic: 0.24, roughness: 0.4, envReflect: 0.36, bumpScale: 0.7 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
      -0.155, 0.35, 0.145, 0, 0.2, 0.08, 0.06, 0.115, 0.045,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CYLINDER, this.textures.polymerTex, 0x12151a, 0,
      -0.17, 0.48, 0.135, 0, 0, 0.12, 0.01, 0.18, 0.01,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CUBE, this.textures.whiteTex, 0x22c55e, 0x16a34a,
      -0.15, 0.385, 0.17, 0, 0.2, 0, 0.012, 0.012, 0.008,
    );

    this.setPbrUniforms({ metallic: 0.14, roughness: 0.65, envReflect: 0.16, bumpScale: 1.05 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, 0x3a3830, 0,
      0, 0.31, -0.195, 0, 0, 0, 0.32, 0.38, 0.14,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CYLINDER, this.textures.multicamTex, pantsCol, 0,
      0, 0.14, -0.21, 0, 0, this.halfPi, 0.095, 0.29, 0.095,
    );

    // Ghost Head
    this.mSub.copy(this.mWaist);
    this.applyTranslate(this.mSub, 0, 0.65, 0.01);
    this.applyEulerXYZ(this.mSub, 0.05 + Math.sin(elapsed * 1.15) * 0.018, 0.21, 0);

    this.setPbrUniforms({ metallic: 0.04, roughness: 0.88, envReflect: 0.06, bumpScale: 0.9 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.TAPERED_LIMB, this.textures.polymerTex, 0x1d2128, 0,
      0, -0.08, -0.01, 0, 0, 0, 0.15, 0.15, 0.15,
    );
    this.setPbrUniforms({ metallic: 0.04, roughness: 0.82, envReflect: 0.08, bumpScale: 0.95 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.TAC_HEAD, this.textures.skullMaskTex, 0xffffff, 0,
      0, 0.045, 0.005, 0, 0, 0, 0.245, 0.275, 0.265,
    );

    this.setPbrUniforms({ metallic: 0.2, roughness: 0.35, envReflect: 0.45, bumpScale: 0.4 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x14181f, 0,
      0, 0.078, 0.118, 0.05, 0, 0, 0.195, 0.016, 0.035,
    );
    this.setPbrUniforms({ metallic: 0.25, roughness: 0.08, envReflect: 0.95, bumpScale: 0.05 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, 0x2c3e50, 0x050c14,
      -0.048, 0.062, 0.122, 0.08, -0.14, 0, 0.078, 0.042, 0.025,
    );
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, 0x2c3e50, 0x050c14,
      0.048, 0.062, 0.122, 0.08, 0.14, 0, 0.078, 0.042, 0.025,
    );

    this.setPbrUniforms({ metallic: 0.22, roughness: 0.44, envReflect: 0.35, bumpScale: 0.8 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.RING, this.textures.polymerTex, 0x3a3f38, 0,
      0, 0.065, 0, 0, 0, 0, 0.255, 0.275, 0.042,
    );
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CYLINDER, this.textures.gunMetalTex, 0x3d433c, 0,
      -0.118, 0.045, 0, 0, 0, this.halfPi, 0.095, 0.045, 0.105,
    );
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CYLINDER, this.textures.gunMetalTex, 0x3d433c, 0,
      0.118, 0.045, 0, 0, 0, this.halfPi, 0.095, 0.045, 0.105,
    );
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CYLINDER, this.textures.polymerTex, 0x14171c, 0,
      -0.126, 0.015, 0.075, 1.15, -0.58, 0, 0.012, 0.135, 0.012,
    );
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.SPHERE, this.textures.polymerTex, 0x101216, 0,
      -0.055, -0.015, 0.132, 0, 0, 0, 0.024, 0.022, 0.028,
    );

    // Arms & Weapon Hold
    const isMelee = gameEngine.lobbyShowcaseMode === 'melee';
    const lShoulder = [-0.265, 0.485, 0];
    const rShoulder = [0.265, 0.485, 0];
    const lElbow = isMelee ? [-0.33, 0.24, 0.04] : [-0.34, 0.22, 0.06];
    const lHand = isMelee ? [-0.21, 0.14, 0.19] : [-0.17, 0.13, 0.33];
    const rElbow = isMelee ? [0.35, 0.26, 0.05] : [0.34, 0.23, 0.04];
    const rHand = isMelee ? [0.25, 0.26, 0.29] : [0.11, 0.18, 0.24];

    this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.08, bumpScale: 1.05 });
    this.drawLimbBetween(
      true, this.mWaist, PrimitiveShape.TAPERED_LIMB, this.textures.multicamTex, shirtCol, 0,
      lShoulder[0], lShoulder[1], lShoulder[2], lElbow[0], lElbow[1], lElbow[2], 0.145, 0.145,
    );
    this.drawLimbBetween(
      true, this.mWaist, PrimitiveShape.TAPERED_LIMB, this.textures.multicamTex, shirtCol, 0,
      rShoulder[0], rShoulder[1], rShoulder[2], rElbow[0], rElbow[1], rElbow[2], 0.145, 0.145,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CYLINDER, this.textures.multicamTex, 0x8f8a72, 0,
      lElbow[0], lElbow[1] + 0.03, lElbow[2], 0.2, 0, -0.25, 0.128, 0.055, 0.128,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CYLINDER, this.textures.multicamTex, 0x8f8a72, 0,
      rElbow[0], rElbow[1] + 0.03, rElbow[2], 0.2, 0, 0.25, 0.128, 0.055, 0.128,
    );

    this.setPbrUniforms({ metallic: 0.02, roughness: 0.68, envReflect: 0.14, bumpScale: 0.7 });
    this.drawLimbBetween(
      true, this.mWaist, PrimitiveShape.TAPERED_LIMB, this.textures.forearmSkinTex, skinCol, 0,
      lElbow[0], lElbow[1], lElbow[2], lHand[0], lHand[1], lHand[2], 0.112, 0.112,
    );
    this.drawLimbBetween(
      true, this.mWaist, PrimitiveShape.TAPERED_LIMB, this.textures.forearmSkinTex, skinCol, 0,
      rElbow[0], rElbow[1], rElbow[2], rHand[0], rHand[1], rHand[2], 0.112, 0.112,
    );

    const lWristX = lElbow[0] * 0.3 + lHand[0] * 0.7;
    const lWristY = lElbow[1] * 0.3 + lHand[1] * 0.7;
    const lWristZ = lElbow[2] * 0.3 + lHand[2] * 0.7;
    this.setPbrUniforms({ metallic: 0.18, roughness: 0.5, envReflect: 0.25, bumpScale: 0.8 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
      lWristX, lWristY, lWristZ, 0.2, -0.5, 0, 0.095, 0.075, 0.1,
    );
    this.setPbrUniforms({ metallic: 0.1, roughness: 0.15, envReflect: 0.85, bumpScale: 0.1 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.QUAD, this.textures.watchDialTex, 0xffffff, 0x164e63,
      lWristX - 0.02, lWristY + 0.028, lWristZ + 0.044, -0.45, -0.35, 0, 0.048, 0.048, 0.01,
    );

    this.setPbrUniforms({ metallic: 0.16, roughness: 0.56, envReflect: 0.22, bumpScale: 0.9 });
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.gloveTex, 0x2b3038, 0,
      lHand[0], lHand[1], lHand[2], 0.2, 0.4, 0, 0.088, 0.082, 0.105,
    );
    this.drawLitShape(
      true, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.gloveTex, 0x2b3038, 0,
      rHand[0], rHand[1], rHand[2], 0.2, -0.4, 0, 0.088, 0.082, 0.105,
    );

    this.mSub.copy(this.mWaist);
    if (isMelee) {
      this.applyTranslate(this.mSub, rHand[0], rHand[1] + 0.02, rHand[2] + 0.02);
      this.applyEulerXYZ(this.mSub, -0.42, -0.35, -0.25);
      const mId = gameEngine.selectedMelee;
      const sc = mId === MeleeId.KATANA ? 0.62 : mId === MeleeId.WRENCH ? 0.88 : 0.95;
      this.applyScale(this.mSub, sc, sc, sc);
      this.drawModelParts(
        true, this.mSub, WeaponBlueprintFactory.meleeParts[mId], gameEngine.selectedSkin, null,
        0, 0, 0, 0, true,
      );
    } else {
      this.applyTranslate(this.mSub, 0.025, 0.215, 0.295);
      this.applyRotateY(this.mSub, 1.88);
      this.applyRotateX(this.mSub, -0.42);
      this.applyRotateZ(this.mSub, 0.16);
      const wId = gameEngine.selectedWeapon;
      const sc =
        wId === WeaponId.DEAGLE
          ? 1.02
          : wId === WeaponId.AWP
            ? 0.72
            : wId === WeaponId.SHOTGUN
              ? 0.84
              : 0.88;
      this.applyScale(this.mSub, sc, sc, sc);
      const lobbyRig = wId === WeaponId.AK47 ? this.ak47Lib.getLobbyRig() : null;
      if (lobbyRig) {
        lobbyRig.setMatrix(this.mSub);
        lobbyRig.resetToRestPose();
        this.showLobbyAk = true;
      } else {
        const mount = WEAPON_MOUNTS[wId];
        this.drawModelParts(
          true, this.mSub, WeaponBlueprintFactory.weaponParts[wId], gameEngine.selectedSkin, mount,
          0, 0, 0, 0, true,
        );
      }
    }
  }

  // ==================== FIRST-PERSON VIEWMODEL ====================

  private drawFirstPersonViewModel(): void {
    const vm = gameEngine.viewModelState;
    this.tmpMat.makeTranslation(vm.posX, vm.posY, vm.posZ);
    this.mRoot.multiplyMatrices(this.camera.matrixWorld, this.tmpMat);
    this.applyRotateY(this.mRoot, vm.rotY);
    this.applyRotateX(this.mRoot, vm.rotX);
    this.applyRotateZ(this.mRoot, vm.rotZ);

    this.currentWorldAo = 0;
    this.currentShadowStrength = this.shadowsReady ? 0.68 : 0;
    this.currentStudioLight = 0;
    this.currentCrystalFx.set(0, 0, 0, 0);

    if (vm.slot === 2) {
      this.drawModelParts(
        true,
        this.mRoot,
        WeaponBlueprintFactory.meleeParts[vm.meleeId],
        gameEngine.selectedSkin,
        null,
        0,
        0,
        0,
        0,
        true,
      );
      const mount = MELEE_MOUNTS[vm.meleeId];
      this.drawFirstPersonArms(
        this.mRoot,
        mount.rightGripPos.x,
        mount.rightGripPos.y,
        mount.rightGripPos.z,
        vm.leftHandX,
        vm.leftHandY,
        vm.leftHandZ,
        false,
      );
    } else if (vm.slot === 3) {
      this.drawModelParts(
        true,
        this.mRoot,
        WeaponBlueprintFactory.medkitParts,
        gameEngine.selectedSkin,
        null,
        0,
        0,
        0,
        0,
        true,
      );
      this.drawFirstPersonArms(
        this.mRoot,
        0.11,
        -0.02,
        0.04,
        -0.11,
        -0.02,
        0.04,
        true,
      );
    } else {
      const mount = WEAPON_MOUNTS[vm.weaponId];
      const fpRig = vm.weaponId === WeaponId.AK47 ? this.ak47Lib.getFirstPersonRig() : null;
      if (fpRig) {
        fpRig.setMatrix(this.mRoot);
        const boltDelta = Math.max(0, (vm.chargingHandleZ - mount.chargingRestZ) / 0.062);
        fpRig.updateFirstPersonAnim(
          this.lastFrameDt,
          gameEngine.playerShotSeq,
          gameEngine.playerReloading,
          gameEngine.playerReloadProgress,
          boltDelta,
        );
        this.showFpAk = true;
      } else {
        this.drawModelParts(
          true,
          this.mRoot,
          WeaponBlueprintFactory.weaponParts[vm.weaponId],
          gameEngine.selectedSkin,
          mount,
          vm.magX,
          vm.magY,
          vm.magZ,
          vm.chargingHandleZ,
          vm.magVisible,
          vm.magRotX,
          vm.magRotY,
          vm.magRotZ,
        );
      }
      if (vm.shellVisible) {
        this.mSub.copy(this.mRoot);
        this.applyTranslate(this.mSub, vm.shellX, vm.shellY, vm.shellZ);
        this.applyRotateX(this.mSub, vm.shellRotX);
        this.drawModelParts(
          true,
          this.mSub,
          WeaponBlueprintFactory.shotgunShellParts,
          gameEngine.selectedSkin,
          null,
          0,
          0,
          0,
          0,
          true,
        );
      }
      this.drawFirstPersonArms(
        this.mRoot,
        mount.rightGripPos.x,
        mount.rightGripPos.y,
        mount.rightGripPos.z,
        vm.leftHandX,
        vm.leftHandY,
        vm.leftHandZ,
        false,
      );
    }
  }

  private drawFirstPersonArms(
    rootMat: THREE.Matrix4,
    rgX: number,
    rgY: number,
    rgZ: number,
    lhX: number,
    lhY: number,
    lhZ: number,
    isMedkit: boolean,
  ): void {
    this.drawArmLimb(rootMat, 0.25, -0.15, 0.44, rgX, rgY, rgZ, false, isMedkit);
    this.drawArmLimb(rootMat, -0.25, -0.15, 0.44, lhX, lhY, lhZ, true, isMedkit);
  }

  private drawArmLimb(
    rootMat: THREE.Matrix4,
    shoulderX: number,
    shoulderY: number,
    shoulderZ: number,
    handX: number,
    handY: number,
    handZ: number,
    isLeftArm: boolean,
    isMedkit: boolean,
  ): void {
    const dx = handX - shoulderX;
    const dy = handY - shoulderY;
    const dz = handZ - shoulderZ;
    const len = Math.max(0.05, Math.hypot(dx, dy, dz));
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;

    const yawRad = Math.atan2(-nx, -nz);
    const pitchRad = Math.asin(Math.max(-1, Math.min(1, ny)));

    this.mSub.copy(rootMat);
    this.applyTranslate(this.mSub, handX, handY, handZ);
    this.applyRotateY(this.mSub, yawRad);
    this.applyRotateX(this.mSub, pitchRad);

    this.setPbrUniforms({ metallic: 0.14, roughness: 0.58, envReflect: 0.16, bumpScale: 0.9 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.gloveTex, 0x3d444e, 0,
      0, 0, 0, 0, 0, 0, 0.068, 0.054, 0.088,
    );
    this.setPbrUniforms({ metallic: 0.32, roughness: 0.34, envReflect: 0.45, bumpScale: 0.6 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.carbonFiberTex, 0x262b32, 0,
      0, 0.026, -0.014, 0, 0, 0, 0.064, 0.012, 0.032,
    );
    this.setPbrUniforms({ metallic: 0.02, roughness: 0.72, envReflect: 0.05, bumpScale: 0.4 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.fleshTex, 0xe3b9a3, 0,
      0, 0.005, -0.048, 0.18, 0, 0, 0.06, 0.034, 0.024,
    );
    const thumbSide = isLeftArm ? 0.036 : -0.036;
    this.setPbrUniforms({ metallic: 0.14, roughness: 0.58, envReflect: 0.16, bumpScale: 0.9 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.gloveTex, 0x363d46, 0,
      thumbSide, 0.014, -0.022, 0, 0, isLeftArm ? -0.3 : 0.3, 0.02, 0.022, 0.044,
    );

    this.setPbrUniforms({ metallic: 0.1, roughness: 0.72, envReflect: 0.12, bumpScale: 0.8 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x22262c, 0,
      0, 0, 0.046, 0, 0, 0, 0.072, 0.058, 0.026,
    );

    const armCenterZ = len * 0.48;
    this.setPbrUniforms({ metallic: 0.04, roughness: 0.86, envReflect: 0.06, bumpScale: 1.15 });
    this.drawLitShape(
      true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.sleeveTex, 0xa8b0a6, 0,
      0, 0, armCenterZ, 0, 0, 0, 0.084, 0.082, len * 0.9,
    );

    if (isLeftArm && !isMedkit) {
      this.setPbrUniforms({ metallic: 0.65, roughness: 0.25, envReflect: 0.6, bumpScale: 0.4 });
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.gunMetalTex, 0x242a32, 0,
        0, 0.04, 0.095, 0, 0, 0, 0.048, 0.012, 0.046,
      );
      this.setPbrUniforms({ metallic: 0.1, roughness: 0.15, envReflect: 0.85, bumpScale: 0.1 });
      this.drawLitShape(
        true, this.mSub, PrimitiveShape.CUBE, this.textures.watchDialTex, 0x38bdf8, 0x164e63,
        0, 0.047, 0.095, 0, 0, 0, 0.038, 0.004, 0.038,
      );
    }
  }

  // ==================== BOTS RENDERING ====================

  private drawBotsOpaque(): void {
    const bots = gameEngine.botManager.bots;
    this.currentStudioLight = 0.34;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      const isCrystalDeath = !bot.alive && bot.deathStyle === BotDeathStyle.DIAMOND;
      if (isCrystalDeath && bot.deathElapsed >= 0.95) continue;

      const crystalAmount = isCrystalDeath
        ? (() => {
            const t = Math.min(1, Math.max(0, bot.deathElapsed / 0.28));
            return t * t * (3 - 2 * t);
          })()
        : 0;
      const crackAmount =
        isCrystalDeath && bot.deathElapsed > 0.5
          ? (() => {
              const t = Math.min(1, Math.max(0, (bot.deathElapsed - 0.5) / 0.45));
              return t * t * (3 - 2 * t);
            })()
          : 0;
      const innerLight =
        isCrystalDeath && bot.deathElapsed > 0.5
          ? 0.42 + 2.45 * Math.pow(crackAmount, 1.25)
          : 0;

      const jitterAmp = isCrystalDeath && crackAmount > 0 ? crackAmount * crackAmount * 0.018 : 0;
      const jx = jitterAmp > 0 ? Math.sin(this.elapsedClock * 68 + i * 2.1) * jitterAmp : 0;
      const jz = jitterAmp > 0 ? Math.cos(this.elapsedClock * 61 + i * 1.7) * jitterAmp : 0;

      this.mRoot.makeTranslation(bot.position.x + jx, bot.position.y, bot.position.z + jz);
      this.applyRotateY(this.mRoot, bot.yaw);

      const archetype = (hashCodeStr(bot.id) & 0x7fffffff) % 4;
      const vestCol =
        bot.team === Team.BLUE
          ? archetype === 0
            ? 0x354b6b
            : archetype === 1
              ? 0x264a78
              : archetype === 2
                ? 0x2f445c
                : 0x3a4f59
          : bot.team === Team.RED
            ? archetype === 0
              ? 0x6e272a
              : archetype === 1
                ? 0x822326
                : archetype === 2
                  ? 0x5c262b
                  : 0x6b302c
            : archetype === 0
              ? 0x4e463b
              : archetype === 1
                ? 0x544438
                : archetype === 2
                  ? 0x483e59
                  : 0x465242;

      const uniformCol =
        bot.team === Team.BLUE
          ? archetype === 2
            ? 0x5e6f85
            : 0x556373
          : bot.team === Team.RED
            ? archetype === 2
              ? 0x524547
              : 0x634848
            : archetype === 0
              ? 0x9c9680
              : 0x6e6c5e;

      const uniformTex =
        archetype === 2 || bot.team === Team.BLUE
          ? this.textures.urbanCamoTex
          : this.textures.multicamTex;

      const visorCol =
        bot.team === Team.BLUE ? 0x38bdf8 : bot.team === Team.RED ? 0xff5238 : 0xfbbf24;
      const visorEmissiveBase =
        bot.team === Team.BLUE ? 0x0ea5e9 : bot.team === Team.RED ? 0xcc2914 : 0xb45309;
      const gearCol = 0x1e2228;
      const skinCol = 0xe6c2ac;

      let bodyY = 0;
      let bodyRotX = 0;
      let bodyRotZ = 0;
      if (!bot.alive && !isCrystalDeath) {
        const t = Math.min(1, bot.deathElapsed / 0.44);
        const ease = 1 - Math.pow(1 - t, 2.5);
        bodyRotX = bot.deathDir * 1.48 * ease;
        bodyRotZ = bot.deathSideRoll * ease;
        bodyY = 0.14 * ease;
      } else if (bot.slideTimer > 0) {
        bodyRotX = -0.78;
        bodyY = -0.34;
      } else if (bot.crouchAmount > 0.01) {
        bodyY = -bot.crouchAmount * 0.24;
      }

      this.mBody.copy(this.mRoot);
      this.applyTranslate(this.mBody, 0, bodyY, 0);
      if (!bot.alive && !isCrystalDeath) {
        this.applyEulerXYZ(this.mBody, bodyRotX, 0, bodyRotZ);
      } else if (bot.slideTimer > 0) {
        this.applyRotateX(this.mBody, bodyRotX);
      }

      this.currentCrystalFx.set(crystalAmount, crackAmount, innerLight, bot.position.y);

      const preservePose = bot.alive || isCrystalDeath;
      const walkW = preservePose ? bot.walkWeight : 0;
      const stride = Math.sin(bot.walkPhase) * 0.62 * walkW;
      const lKnee = Math.max(0, Math.sin(bot.walkPhase + 0.55)) * 0.92 * walkW;
      const rKnee = Math.max(0, -Math.sin(bot.walkPhase + 0.55)) * 0.92 * walkW;
      const crouchHip = preservePose && bot.slideTimer <= 0 ? bot.crouchAmount * 0.58 : 0;
      const crouchKnee = preservePose && bot.slideTimer <= 0 ? bot.crouchAmount * 1.05 : 0;
      const bob =
        preservePose && bot.slideTimer <= 0
          ? Math.abs(Math.sin(bot.walkPhase)) * 0.052 * walkW - bot.crouchAmount * 0.04
          : 0;

      for (const side of [-1, 1]) {
        const hipAngle = !preservePose
          ? 0
          : bot.slideTimer > 0
            ? side < 0
              ? 0.35
              : 0.12
            : (side < 0 ? stride : -stride) - crouchHip;
        const kneeAngle = !preservePose
          ? 0
          : bot.slideTimer > 0
            ? side < 0
              ? 0.45
              : 1.25
            : (side < 0 ? lKnee : rKnee) + crouchKnee;

        this.mSub.copy(this.mBody);
        this.applyTranslate(this.mSub, side * 0.135, 0.9, 0);
        this.applyRotateX(this.mSub, hipAngle);

        this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.09, bumpScale: 1.05 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.TAPERED_LIMB, uniformTex, uniformCol, 0,
          0, -0.21, 0, 0, 0, 0, 0.18, 0.44, 0.19,
        );
        this.setPbrUniforms({ metallic: 0.16, roughness: 0.54, envReflect: 0.22, bumpScale: 0.9 });
        if (side > 0) {
          this.drawLitShape(
            false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
            0.095, -0.2, 0.01, 0, 0, 0, 0.055, 0.18, 0.115,
          );
        } else if (archetype === 1 || archetype === 2) {
          this.drawLitShape(
            false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
            -0.092, -0.21, 0, 0, 0, 0, 0.05, 0.16, 0.12,
          );
        }

        this.mSub2.copy(this.mSub);
        this.applyTranslate(this.mSub2, 0, -0.42, 0);
        this.applyRotateX(this.mSub2, kneeAngle);
        this.setPbrUniforms({ metallic: 0.2, roughness: 0.46, envReflect: 0.26, bumpScale: 0.85 });
        this.drawLitShape(
          false, this.mSub2, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x262b33, 0,
          0, -0.015, 0.068, 0, 0, 0, 0.13, 0.12, 0.055,
        );
        this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.09, bumpScale: 1.05 });
        this.drawLitShape(
          false, this.mSub2, PrimitiveShape.TAPERED_LIMB, uniformTex, uniformCol, 0,
          0, -0.2, 0, 0, 0, 0, 0.15, 0.36, 0.16,
        );
        this.setPbrUniforms({ metallic: 0.14, roughness: 0.56, envReflect: 0.2, bumpScale: 0.9 });
        this.drawLitShape(
          false, this.mSub2, PrimitiveShape.TAPERED_LIMB, this.textures.combatBootTex, 0x3d352e, 0,
          0, -0.35, 0, 0, 0, 0, 0.135, 0.15, 0.14,
        );
        this.drawLitShape(
          false, this.mSub2, PrimitiveShape.CHAMFER_CUBE, this.textures.combatBootTex, 0x2d2620, 0,
          0, -0.415, 0.04, 0, 0, 0, 0.13, 0.09, 0.24,
        );
      }

      // Pelvis & War-Belt
      this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.09, bumpScale: 1.05 });
      this.drawLitShape(
        false, this.mBody, PrimitiveShape.ARMOR_PLATE, uniformTex, uniformCol, 0,
        0, 0.9 + bob, 0, 0, 0, 0, 0.39, 0.17, 0.24,
      );
      this.setPbrUniforms({ metallic: 0.18, roughness: 0.54, envReflect: 0.22, bumpScale: 0.9 });
      this.drawLitShape(
        false, this.mBody, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
        0, 0.95 + bob, 0, 0, 0, 0, 0.41, 0.07, 0.265,
      );

      const upperRotY = preservePose && bot.slideTimer <= 0 ? Math.cos(bot.walkPhase) * 0.06 * walkW : 0;
      const upperRotX = preservePose && bot.slideTimer <= 0 ? 0.07 * walkW + bot.crouchAmount * 0.22 : 0;
      this.mWaist.copy(this.mBody);
      this.applyTranslate(this.mWaist, 0, 0.98 + bob, 0);
      this.applyRotateY(this.mWaist, upperRotY);
      this.applyRotateX(this.mWaist, upperRotX);

      // Combat Shirt + MOLLE Carrier
      this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.08, bumpScale: 1.05 });
      this.drawLitShape(
        false, this.mWaist, PrimitiveShape.ARMOR_PLATE, uniformTex, uniformCol, 0,
        0, 0.28, 0, 0, 0, 0, 0.47, 0.55, 0.27,
      );
      this.setPbrUniforms({ metallic: 0.18, roughness: 0.58, envReflect: 0.22, bumpScale: 1.05 });
      this.drawLitShape(
        false, this.mWaist, PrimitiveShape.ARMOR_PLATE, this.textures.molleVestTex, vestCol, 0,
        0, 0.29, 0.005, 0, 0, 0, 0.51, 0.42, 0.31,
      );
      this.drawLitShape(
        false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
        -0.145, 0.515, 0, 0, 0, -0.14, 0.095, 0.045, 0.21,
      );
      this.drawLitShape(
        false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
        0.145, 0.515, 0, 0, 0, 0.14, 0.095, 0.045, 0.21,
      );
      this.drawLitShape(
        false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, gearCol, 0,
        0, 0.3, -0.185, 0, 0, 0, 0.3, 0.35, 0.13,
      );

      if (archetype === 1) {
        this.drawLitShape(
          false, this.mWaist, PrimitiveShape.CYLINDER, this.textures.molleVestTex, vestCol, 0,
          0, 0.53, 0, 0, 0, 0, 0.27, 0.1, 0.25,
        );
        for (let sIdx = -1; sIdx <= 2; sIdx++) {
          const sx = (sIdx - 0.5) * 0.042;
          this.setPbrUniforms({ metallic: 0.12, roughness: 0.4, envReflect: 0.35, bumpScale: 0.6 });
          this.drawLitShape(
            false, this.mWaist, PrimitiveShape.CYLINDER, this.textures.polymerTex, 0xc82020, 0,
            sx, 0.36, 0.165, 0, 0, 0, 0.022, 0.07, 0.022,
          );
        }
        for (let pIdx = -1; pIdx <= 1; pIdx++) {
          this.setPbrUniforms({ metallic: 0.16, roughness: 0.6, envReflect: 0.2, bumpScale: 0.9 });
          this.drawLitShape(
            false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
            pIdx * 0.088, 0.18, 0.165, 0, 0, 0, 0.074, 0.12, 0.055,
          );
        }
      } else {
        for (let pIdx = -1; pIdx <= 1; pIdx++) {
          this.setPbrUniforms({ metallic: 0.16, roughness: 0.6, envReflect: 0.2, bumpScale: 0.9 });
          this.drawLitShape(
            false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
            pIdx * 0.084, 0.185, 0.16, 0, 0, 0, 0.072, 0.125, 0.055,
          );
          this.drawLitShape(
            false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x16191f, 0,
            pIdx * 0.084, 0.245, 0.162, -0.05, 0, 0, 0.052, 0.055, 0.032,
          );
        }
        this.drawLitShape(
          false, this.mWaist, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, gearCol, 0,
          -0.145, 0.35, 0.14, 0, 0.2, 0, 0.055, 0.105, 0.042,
        );
        this.drawLitShape(
          false, this.mWaist, PrimitiveShape.CYLINDER, this.textures.polymerTex, 0x111418, 0,
          -0.16, 0.46, 0.13, 0, 0, 0.1, 0.009, 0.15, 0.009,
        );
      }

      // Head & Headgear
      this.mSub.copy(this.mWaist);
      this.applyTranslate(this.mSub, 0, 0.64, 0.01);
      this.setPbrUniforms({ metallic: 0.04, roughness: 0.86, envReflect: 0.08, bumpScale: 0.95 });
      this.drawLitShape(
        false, this.mSub, PrimitiveShape.TAPERED_LIMB, this.textures.polymerTex, gearCol, 0,
        0, -0.08, -0.01, 0, 0, 0, 0.145, 0.14, 0.145,
      );
      const headTex = archetype === 0 ? this.textures.skullMaskTex : this.textures.halfMaskTex;
      this.drawLitShape(
        false, this.mSub, PrimitiveShape.TAC_HEAD, headTex, 0xffffff, 0,
        0, 0.04, 0.005, 0, 0, 0, 0.24, 0.265, 0.255,
      );

      const visorTint = crackAmount > 0.2 ? 0xe0fcff : isCrystalDeath ? 0xa855f7 : visorCol;
      const visorEmissive = crackAmount > 0.2 ? 0xe0fcff : isCrystalDeath ? 0xa855f7 : visorEmissiveBase;

      if (archetype === 0) {
        this.setPbrUniforms({ metallic: 0.24, roughness: 0.12, envReflect: 0.92, bumpScale: 0.08 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, visorTint, visorEmissive,
          -0.046, 0.058, 0.12, 0.08, -0.14, 0, 0.075, 0.038, 0.024,
        );
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, visorTint, visorEmissive,
          0.046, 0.058, 0.12, 0.08, 0.14, 0, 0.075, 0.038, 0.024,
        );
        this.setPbrUniforms({ metallic: 0.22, roughness: 0.44, envReflect: 0.35, bumpScale: 0.8 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.RING, this.textures.polymerTex, 0x3a3f38, 0,
          0, 0.06, 0, 0, 0, 0, 0.25, 0.27, 0.04,
        );
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CYLINDER, this.textures.gunMetalTex, 0x3d433c, 0,
          -0.115, 0.04, 0, 0, 0, this.halfPi, 0.09, 0.042, 0.098,
        );
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CYLINDER, this.textures.gunMetalTex, 0x3d433c, 0,
          0.115, 0.04, 0, 0, 0, this.halfPi, 0.09, 0.042, 0.098,
        );
      } else if (archetype === 1) {
        this.setPbrUniforms({ metallic: 0.55, roughness: 0.38, envReflect: 0.42, bumpScale: 0.8 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.TAC_HELMET, this.textures.gunMetalTex, vestCol, 0,
          0, 0.075, -0.008, 0, 0, 0, 0.305, 0.255, 0.325,
        );
        this.setPbrUniforms({ metallic: 0.2, roughness: 0.1, envReflect: 0.95, bumpScale: 0.08 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, visorTint, visorEmissive,
          0, 0.052, 0.128, 0, 0, 0, 0.2, 0.062, 0.042,
        );
      } else if (archetype === 2) {
        this.setPbrUniforms({ metallic: 0.45, roughness: 0.42, envReflect: 0.35, bumpScale: 0.85 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.TAC_HELMET, this.textures.urbanCamoTex, vestCol, 0,
          0, 0.075, -0.008, 0, 0, 0, 0.295, 0.245, 0.315,
        );
        this.setPbrUniforms({ metallic: 0.7, roughness: 0.28, envReflect: 0.6, bumpScale: 0.5 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.gunMetalTex, gearCol, 0,
          0, 0.145, 0.148, 0, 0, 0, 0.075, 0.042, 0.04,
        );
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CYLINDER, this.textures.gunMetalTex, 0x262b33, 0,
          -0.032, 0.155, 0.185, this.halfPi, 0, 0, 0.028, 0.075, 0.028,
        );
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CYLINDER, this.textures.gunMetalTex, 0x262b33, 0,
          0.032, 0.155, 0.185, this.halfPi, 0, 0, 0.028, 0.075, 0.028,
        );
        this.setPbrUniforms({ metallic: 0.2, roughness: 0.1, envReflect: 0.95, bumpScale: 0.08 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, visorTint, visorEmissive,
          0, 0.055, 0.122, 0, 0, 0, 0.185, 0.052, 0.035,
        );
      } else {
        this.setPbrUniforms({ metallic: 0.05, roughness: 0.84, envReflect: 0.08, bumpScale: 1.0 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.TAC_HELMET, this.textures.multicamTex, uniformCol, 0,
          0, 0.075, -0.006, 0, 0, 0, 0.275, 0.215, 0.295,
        );
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.multicamTex, uniformCol, 0,
          0, 0.095, 0.135, 0.15, 0, 0, 0.17, 0.018, 0.11,
        );
        this.setPbrUniforms({ metallic: 0.2, roughness: 0.1, envReflect: 0.95, bumpScale: 0.08 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.visorReflectTex, visorTint, visorEmissive,
          0, 0.055, 0.122, 0, 0, 0, 0.18, 0.048, 0.035,
        );
      }

      // Arms & Bot Weapon
      const meleeSwingPhase =
        bot.meleeSwingTimer > 0 ? Math.sin((bot.meleeSwingTimer / 0.34) * Math.PI) : 0;
      const lArmRotX = bot.holdingMelee ? 0.18 - meleeSwingPhase * 0.35 : -0.05 * walkW;
      const rArmRotX = bot.holdingMelee
        ? -0.25 + meleeSwingPhase * 1.35
        : bot.flashTimer > 0
          ? -0.08
          : 0;
      const rArmRotY = bot.holdingMelee ? meleeSwingPhase * 0.55 : 0;
      const rArmRotZ = bot.holdingMelee ? meleeSwingPhase * 0.35 : 0;
      const bareForearms = archetype === 0 || archetype === 3;

      this.mSub.copy(this.mWaist);
      this.applyTranslate(this.mSub, -0.27, 0.47, 0);
      this.applyRotateX(this.mSub, lArmRotX);
      if (archetype === 1) {
        this.setPbrUniforms({ metallic: 0.5, roughness: 0.38, envReflect: 0.4, bumpScale: 0.8 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
          -0.02, -0.02, 0, 0, 0, 0.18, 0.135, 0.15, 0.17,
        );
      }
      const lElbowX = bot.holdingMelee ? -0.05 : 0.02;
      const lElbowY = -0.22;
      const lElbowZ = bot.holdingMelee ? 0.04 : 0.14;
      const lHandX = bot.holdingMelee ? 0.05 : 0.44;
      const lHandY = bot.holdingMelee ? -0.17 : -0.18;
      const lHandZ = bot.holdingMelee ? 0.24 : 0.54;

      this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.08, bumpScale: 1.05 });
      this.drawLimbBetween(
        false, this.mSub, PrimitiveShape.TAPERED_LIMB, uniformTex, uniformCol, 0,
        0, 0, 0, lElbowX, lElbowY, lElbowZ, 0.135, 0.135,
      );
      if (bareForearms) {
        this.setPbrUniforms({ metallic: 0.02, roughness: 0.68, envReflect: 0.14, bumpScale: 0.7 });
        this.drawLimbBetween(
          false, this.mSub, PrimitiveShape.TAPERED_LIMB, this.textures.forearmSkinTex, skinCol, 0,
          lElbowX, lElbowY, lElbowZ, lHandX, lHandY, lHandZ, 0.108, 0.108,
        );
      } else {
        this.drawLimbBetween(
          false, this.mSub, PrimitiveShape.TAPERED_LIMB, uniformTex, uniformCol, 0,
          lElbowX, lElbowY, lElbowZ, lHandX, lHandY, lHandZ, 0.115, 0.115,
        );
      }
      this.setPbrUniforms({ metallic: 0.16, roughness: 0.56, envReflect: 0.22, bumpScale: 0.9 });
      this.drawLitShape(
        false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.gloveTex, gearCol, 0,
        lHandX, lHandY, lHandZ, 0, 0, 0, 0.085, 0.085, 0.1,
      );

      this.mSub.copy(this.mWaist);
      this.applyTranslate(this.mSub, 0.27, 0.47, 0);
      this.applyEulerXYZ(this.mSub, rArmRotX, rArmRotY, rArmRotZ);
      if (archetype === 1) {
        this.setPbrUniforms({ metallic: 0.5, roughness: 0.38, envReflect: 0.4, bumpScale: 0.8 });
        this.drawLitShape(
          false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.molleVestTex, vestCol, 0,
          0.02, -0.02, 0, 0, 0, -0.18, 0.135, 0.15, 0.17,
        );
      }
      this.setPbrUniforms({ metallic: 0.04, roughness: 0.84, envReflect: 0.08, bumpScale: 1.05 });
      this.drawLimbBetween(
        false, this.mSub, PrimitiveShape.TAPERED_LIMB, uniformTex, uniformCol, 0,
        0, 0, 0, 0.04, -0.22, 0.04, 0.135, 0.135,
      );
      if (bareForearms) {
        this.setPbrUniforms({ metallic: 0.02, roughness: 0.68, envReflect: 0.14, bumpScale: 0.7 });
        this.drawLimbBetween(
          false, this.mSub, PrimitiveShape.TAPERED_LIMB, this.textures.forearmSkinTex, skinCol, 0,
          0.04, -0.22, 0.04, -0.07, -0.17, 0.29, 0.108, 0.108,
        );
      } else {
        this.drawLimbBetween(
          false, this.mSub, PrimitiveShape.TAPERED_LIMB, uniformTex, uniformCol, 0,
          0.04, -0.22, 0.04, -0.07, -0.17, 0.29, 0.115, 0.115,
        );
      }
      this.setPbrUniforms({ metallic: 0.16, roughness: 0.56, envReflect: 0.22, bumpScale: 0.9 });
      this.drawLitShape(
        false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.gloveTex, gearCol, 0,
        -0.07, -0.17, 0.29, 0, 0, 0, 0.085, 0.085, 0.1,
      );

      if (bot.holdingMelee) {
        this.mSub2.copy(this.mSub);
        this.applyTranslate(this.mSub2, -0.06, -0.18, 0.34);
        this.applyRotateY(this.mSub2, Math.PI);
        this.applyRotateX(this.mSub2, 0.65);
        this.applyScale(this.mSub2, 1.35, 1.35, 1.35);
        this.drawModelParts(
          false, this.mSub2, WeaponBlueprintFactory.meleeParts[MeleeId.KNIFE], SkinId.MATTE_BLACK, null,
          0, 0, 0, 0, true,
        );
      } else {
        this.mSub2.copy(this.mSub);
        this.applyTranslate(this.mSub2, -0.08, -0.16, 0.36);
        this.applyRotateY(this.mSub2, Math.PI);
        this.applyScale(this.mSub2, 0.92, 0.92, 0.92);
        const botWeapon =
          archetype === 1
            ? WeaponId.SHOTGUN
            : archetype === 3
              ? WeaponId.AK47
              : WeaponId.M4A1;
        const botRig = botWeapon === WeaponId.AK47 ? this.ak47Lib.acquireWorldRig(this.worldScene) : null;
        if (botRig) {
          botRig.setMatrix(this.mSub2);
        } else {
          const botSkin = bot.team === Team.RED ? SkinId.RED_TIGER : SkinId.MATTE_BLACK;
          this.drawModelParts(
            false,
            this.mSub2,
            WeaponBlueprintFactory.weaponParts[botWeapon],
            botSkin,
            WEAPON_MOUNTS[botWeapon],
            0,
            0,
            0,
            0,
            true,
          );
        }
      }

      if (isCrystalDeath && crystalAmount > 0.05) {
        const grow = Math.min(1, bot.deathElapsed / 0.3);
        const expand = 1 + crackAmount * 0.16;
        this.setPbrUniforms({ metallic: 0.25, roughness: 0.08, envReflect: 0.95, bumpScale: 0.2 });
        const spikeEmissive = crackAmount > 0 ? 0x67e8f9 : 0x4c1d95;
        this.drawLitShape(false, this.mWaist, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0x67e8f9, spikeEmissive, -0.25 * expand, 0.48, -0.02, 0.28, 0.4, 0.72, 0.16 * grow, 0.38 * grow, 0.16 * grow);
        this.drawLitShape(false, this.mWaist, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0xc084fc, spikeEmissive, 0.25 * expand, 0.46, 0.04, -0.22, -0.5, -0.68, 0.15 * grow, 0.36 * grow, 0.15 * grow);
        this.drawLitShape(false, this.mWaist, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0x38bdf8, spikeEmissive, 0.06, 0.32, 0.16 * expand, 1.05, 0.2, -0.25, 0.14 * grow, 0.32 * grow, 0.14 * grow);
        this.drawLitShape(false, this.mWaist, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0xa855f7, spikeEmissive, -0.1, 0.4, -0.18 * expand, -0.88, -0.3, 0.35, 0.16 * grow, 0.4 * grow, 0.16 * grow);
        this.drawLitShape(false, this.mWaist, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0x67e8f9, spikeEmissive, 0.04, 0.8, -0.04, -0.2, 0.6, 0.18, 0.13 * grow, 0.3 * grow, 0.13 * grow);
        this.drawLitShape(false, this.mBody, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0xc084fc, spikeEmissive, -0.16 * expand, 0.52, 0.08, 0.55, 0.3, 0.45, 0.13 * grow, 0.3 * grow, 0.13 * grow);
        this.drawLitShape(false, this.mBody, PrimitiveShape.OCTAHEDRON, this.textures.whiteTex, 0x38bdf8, spikeEmissive, 0.16 * expand, 0.42, -0.06, -0.45, -0.4, -0.4, 0.12 * grow, 0.28 * grow, 0.12 * grow);
      }

      this.currentCrystalFx.set(0, 0, 0, 0);
    }
    this.currentStudioLight = 0;
  }

  private drawBotsShadow(): void {
    const bots = gameEngine.botManager.bots;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      const isCrystalDeath = !bot.alive && bot.deathStyle === BotDeathStyle.DIAMOND;
      if (isCrystalDeath && bot.deathElapsed >= 0.95) continue;

      this.mRoot.makeTranslation(bot.position.x, bot.position.y, bot.position.z);
      this.applyRotateY(this.mRoot, bot.yaw);

      let bodyY = 0;
      let bodyRotX = 0;
      let bodyRotZ = 0;
      if (!bot.alive && !isCrystalDeath) {
        const t = Math.min(1, bot.deathElapsed / 0.44);
        const ease = 1 - Math.pow(1 - t, 2.5);
        bodyRotX = bot.deathDir * 1.48 * ease;
        bodyRotZ = bot.deathSideRoll * ease;
        bodyY = 0.14 * ease;
      } else if (bot.slideTimer > 0) {
        bodyRotX = -0.78;
        bodyY = -0.34;
      } else if (bot.crouchAmount > 0.01) {
        bodyY = -bot.crouchAmount * 0.24;
      }

      this.mBody.copy(this.mRoot);
      this.applyTranslate(this.mBody, 0, bodyY, 0);
      if (!bot.alive && !isCrystalDeath) {
        this.applyEulerXYZ(this.mBody, bodyRotX, 0, bodyRotZ);
      } else if (bot.slideTimer > 0) {
        this.applyRotateX(this.mBody, bodyRotX);
      }

      this.drawShadowShape(this.mBody, PrimitiveShape.TAPERED_LIMB, -0.135, 0.45, 0, 0, 0, 0, 0.18, 0.86, 0.19);
      this.drawShadowShape(this.mBody, PrimitiveShape.TAPERED_LIMB, 0.135, 0.45, 0, 0, 0, 0, 0.18, 0.86, 0.19);
      this.drawShadowShape(this.mBody, PrimitiveShape.ARMOR_PLATE, 0, 1.25, 0, 0, 0, 0, 0.5, 0.56, 0.31);
      this.drawShadowShape(this.mBody, PrimitiveShape.TAC_HEAD, 0, 1.66, 0, 0, 0, 0, 0.28, 0.29, 0.3);
      if (!bot.holdingMelee) {
        this.drawShadowShape(this.mBody, PrimitiveShape.CUBE, 0.19, 1.28, 0.36, 0, 0, 0, 0.08, 0.1, 0.78);
      }
    }
  }

  // ==================== SUPPLY CRATES & LOOT & VFX ====================

  private drawSupplyCratesOpaque(): void {
    const crates = gameEngine.supplyDrops.crates;
    const milTex = this.textures.mapTextures.get(MatTag.MILITARY_GREEN) ?? this.textures.whiteTex;
    const canvasTex = this.textures.mapTextures.get(MatTag.CANVAS_OLIVE) ?? this.textures.whiteTex;
    for (const c of crates) {
      const fadeAlpha =
        c.state === SupplyDropState.OPENED
          ? Math.max(0, 1 - Math.max(0, c.openedTimer - 11) / 3)
          : 1;
      if (fadeAlpha <= 0.05) continue;

      this.mRoot.makeTranslation(c.position.x, c.position.y, c.position.z);
      this.applyEulerXYZ(this.mRoot, c.swayX, 0, c.swayZ);

      this.setPbrUniforms({ metallic: 0.3, roughness: 0.62, envReflect: 0.25, bumpScale: 1 });
      this.drawLitShape(false, this.mRoot, PrimitiveShape.CHAMFER_CUBE, milTex, 0x2f4636, 0, 0, 0.45, 0, 0, 0, 0, 1.18, 0.84, 1.18);
      this.setPbrUniforms({ metallic: 0.85, roughness: 0.28, envReflect: 0.7, bumpScale: 0.5 });
      this.drawLitShape(false, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.brassTex, 0xf5b82e, 0x664400, -0.34, 0.45, 0, 0, 0, 0, 0.12, 0.87, 1.21);
      this.drawLitShape(false, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.brassTex, 0xf5b82e, 0x664400, 0.34, 0.45, 0, 0, 0, 0, 0.12, 0.87, 1.21);
      this.drawLitShape(false, this.mRoot, PrimitiveShape.CUBE, this.textures.whiteTex, 0x0ea5e9, 0x0088cc, 0, 0.56, 0.605, 0, 0, 0, 0.52, 0.11, 0.02);

      this.mSub.copy(this.mRoot);
      this.applyTranslate(this.mSub, 0, 0.87, -0.59);
      this.applyRotateX(this.mSub, -c.openAnim * 1.45);
      this.setPbrUniforms({ metallic: 0.2, roughness: 0.55, envReflect: 0.2, bumpScale: 0.9 });
      this.drawLitShape(false, this.mSub, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x1f2d27, 0, 0, 0.07, 0.59, 0, 0, 0, 1.24, 0.14, 1.24);

      if (c.state === SupplyDropState.FALLING) {
        this.setPbrUniforms({ metallic: 0.02, roughness: 0.88, envReflect: 0.05, bumpScale: 0.4 });
        this.drawLitShape(false, this.mRoot, PrimitiveShape.SPHERE, canvasTex, 0xf8fafc, 0, 0, 4.15, 0, 0, 0, 0, 3.8, 1.9, 3.8);
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CYLINDER, this.textures.whiteTex, 0xe2e8f0, 0, -0.7, 2.35, -0.7, -0.38, 0, 0.32, 0.03, 2.9, 0.03);
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CYLINDER, this.textures.whiteTex, 0xe2e8f0, 0, 0.7, 2.35, -0.7, -0.38, 0, -0.32, 0.03, 2.9, 0.03);
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CYLINDER, this.textures.whiteTex, 0xe2e8f0, 0, -0.7, 2.35, 0.7, 0.38, 0, 0.32, 0.03, 2.9, 0.03);
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CYLINDER, this.textures.whiteTex, 0xe2e8f0, 0, 0.7, 2.35, 0.7, 0.38, 0, -0.32, 0.03, 2.9, 0.03);
      }
    }
  }

  private drawSupplyCratesShadow(): void {
    for (const c of gameEngine.supplyDrops.crates) {
      if (c.state === SupplyDropState.OPENED && c.openedTimer > 13.5) continue;
      this.mRoot.makeTranslation(c.position.x, c.position.y, c.position.z);
      this.applyEulerXYZ(this.mRoot, c.swayX, 0, c.swayZ);
      this.drawShadowShape(this.mRoot, PrimitiveShape.CUBE, 0, 0.48, 0, 0, 0, 0, 1.24, 0.96, 1.24);
      if (c.state === SupplyDropState.FALLING) {
        this.drawShadowShape(this.mRoot, PrimitiveShape.SPHERE, 0, 4.15, 0, 0, 0, 0, 3.8, 1.9, 3.8);
      }
    }
  }

  private drawGroundLootOpaque(): void {
    for (const item of gameEngine.supplyDrops.lootItems) {
      this.mRoot.makeTranslation(
        item.renderPos.x,
        item.renderPos.y + item.hoverOffsetY,
        item.renderPos.z,
      );
      this.applyRotateY(this.mRoot, item.spinYaw);

      if (item.kind === LootKind.MEDKIT) {
        this.applyScale(this.mRoot, 1.35, 1.35, 1.35);
        this.drawModelParts(
          false, this.mRoot, WeaponBlueprintFactory.medkitParts, SkinId.MATTE_BLACK, null,
          0, 0, 0, 0, true,
        );
      } else if (item.kind === LootKind.AMMO) {
        this.setPbrUniforms({ metallic: 0.25, roughness: 0.52, envReflect: 0.25, bumpScale: 0.9 });
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.polymerTex, 0x1e293b, 0, 0, 0, 0, 0, 0, 0, 0.36, 0.22, 0.24);
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CUBE, this.textures.whiteTex, 0x38bdf8, 0x0ea5e9, 0, 0.05, 0, 0, 0, 0, 0.37, 0.05, 0.25);
        this.setPbrUniforms({ metallic: 0.92, roughness: 0.25, envReflect: 0.8, bumpScale: 0.4 });
        this.drawLitShape(false, this.mRoot, PrimitiveShape.CHAMFER_CUBE, this.textures.brassTex, 0xf5b82e, 0x854d0e, 0, 0.115, 0, 0, 0, 0, 0.18, 0.02, 0.14);
      } else {
        const wId = item.weaponId ?? WeaponId.M4A1;
        const sc = wId === WeaponId.AWP ? 0.85 : wId === WeaponId.DEAGLE ? 1.35 : 1.12;
        this.applyScale(this.mRoot, sc, sc, sc);
        const lootRig = wId === WeaponId.AK47 ? this.ak47Lib.acquireWorldRig(this.worldScene) : null;
        if (lootRig) {
          lootRig.setMatrix(this.mRoot);
        } else {
          const mount = WEAPON_MOUNTS[wId];
          const skin = wId === WeaponId.AK47_MYTHIC ? SkinId.MATTE_BLACK : SkinId.GOLD;
          this.drawModelParts(
            false,
            this.mRoot,
            WeaponBlueprintFactory.weaponParts[wId],
            skin,
            mount,
            0,
            0,
            0,
            0,
            true,
          );
        }
      }
    }
  }

  private drawGroundLootShadow(): void {
    for (const item of gameEngine.supplyDrops.lootItems) {
      this.mRoot.makeTranslation(
        item.renderPos.x,
        item.renderPos.y + item.hoverOffsetY,
        item.renderPos.z,
      );
      this.applyRotateY(this.mRoot, item.spinYaw);
      if (item.kind === LootKind.MEDKIT) {
        this.drawShadowShape(this.mRoot, PrimitiveShape.CUBE, 0, 0, 0, 0, 0, 0, 0.28, 0.14, 0.22);
      } else if (item.kind === LootKind.AMMO) {
        this.drawShadowShape(this.mRoot, PrimitiveShape.CUBE, 0, 0, 0, 0, 0, 0, 0.36, 0.22, 0.24);
      } else {
        const wId = item.weaponId ?? WeaponId.M4A1;
        const sc = wId === WeaponId.AWP ? 0.85 : wId === WeaponId.DEAGLE ? 1.35 : 1.12;
        this.applyScale(this.mRoot, sc, sc, sc);
        this.drawShadowModelParts(this.mRoot, WeaponBlueprintFactory.weaponParts[wId]);
      }
    }
  }

  private drawVfxOpaque(): void {
    this.setPbrUniforms({ metallic: 0.95, roughness: 0.2, envReflect: 0.8, bumpScale: 0.2 });
    for (const p of gameEngine.vfx.particles) {
      if (!p.active || p.kind !== ParticleKind.CASING) continue;
      this.mRoot.makeTranslation(p.pos.x, p.pos.y, p.pos.z);
      this.applyEulerXYZ(this.mRoot, p.rot.x, p.rot.y, p.rot.z);
      this.drawLitShape(false, this.mRoot, PrimitiveShape.CYLINDER, this.textures.brassTex, 0xe5c158, 0, 0, 0, 0, 0, 0, 0, 0.009, 0.024, 0.009);
    }
  }

  private drawWorldTranslucentEntities(): void {
    const bots = gameEngine.botManager.bots;
    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      const isCrystalStatue =
        !bot.alive && bot.deathStyle === BotDeathStyle.DIAMOND && bot.deathElapsed < 0.95;
      if (!bot.alive && !isCrystalStatue) continue;
      this.mRoot.makeTranslation(bot.position.x, bot.position.y + 0.03, bot.position.z);
      this.applyRotateX(this.mRoot, -this.halfPi);
      this.applyScale(this.mRoot, 1.15, 1.15, 1);
      this.drawUnlitQuad(false, this.mRoot, this.textures.contactShadowTex, 1, 1, 1, 0.42, false, 25);
    }

    for (let i = 0; i < bots.length; i++) {
      const bot = bots[i];
      if (bot.alive || bot.deathStyle !== BotDeathStyle.DIAMOND || bot.deathElapsed >= 0.95) continue;
      const t = bot.deathElapsed;
      const crackP = t > 0.5 ? Math.min(1, (t - 0.5) / 0.45) : 0;
      const freezeRing = Math.min(1, t / 0.22);

      this.mRoot.makeTranslation(bot.position.x, bot.position.y + 0.045, bot.position.z);
      this.applyRotateX(this.mRoot, -this.halfPi);
      const ringScale = 1.25 * freezeRing + crackP * 0.55;
      this.applyScale(this.mRoot, ringScale, ringScale, 1);
      this.drawUnlitQuad(
        false,
        this.mRoot,
        this.textures.contactShadowTex,
        0.35 + crackP * 0.35,
        0.72,
        1.0,
        0.55 + crackP * 0.42,
        true,
        28,
      );

      if (crackP > 0) {
        const coreY =
          bot.position.y +
          (bot.slideTimer > 0
            ? 0.68
            : bot.crouchAmount > 0.05
              ? 1.08 - bot.crouchAmount * 0.22
              : 1.08);
        const headY = coreY + 0.48;
        const pulse = 0.85 + 0.22 * Math.sin(this.elapsedClock * 34 + i);
        const coreScale = (0.55 + crackP * 1.15) * pulse;

        this.buildBillboardMatrix(
          this.mRoot,
          bot.position.x,
          coreY,
          bot.position.z,
          coreScale,
          coreScale,
          this.elapsedClock * 2.4,
        );
        this.drawUnlitQuad(
          false,
          this.mRoot,
          this.textures.muzzleFlashTex,
          0.55 + crackP * 0.45,
          0.92,
          1.0,
          0.52 + crackP * 0.48,
          true,
          30,
        );

        this.buildBillboardMatrix(
          this.mRoot,
          bot.position.x,
          headY,
          bot.position.z,
          coreScale * 0.62,
          coreScale * 0.62,
          -this.elapsedClock * 3.1,
        );
        this.drawUnlitQuad(
          false,
          this.mRoot,
          this.textures.muzzleFlashTex,
          0.72,
          0.48 + crackP * 0.48,
          1.0,
          0.42 + crackP * 0.52,
          true,
          30,
        );

        const rayCount = 10;
        const rayLenBase = 0.42 + crackP * 1.85;
        const rayWidth = 0.048 + crackP * 0.078;
        for (let r = 0; r < rayCount; r++) {
          const azim = bot.yaw + r * 2.39996 + crackP * 0.35;
          const elev = -0.38 + (r % 5) * 0.24;
          const ce = Math.cos(elev);
          const dx = Math.cos(azim) * ce;
          const dy = Math.sin(elev);
          const dz = Math.sin(azim) * ce;
          const originY = r >= 7 ? headY : coreY + ((r % 3) - 1) * 0.16;
          const rLen = rayLenBase * (0.72 + (r % 3) * 0.24) * pulse;
          const isCyan = r % 2 === 0;
          this.drawBeamBillboard(
            bot.position.x + dx * 0.12,
            originY + dy * 0.12,
            bot.position.z + dz * 0.12,
            bot.position.x + dx * rLen,
            originY + dy * rLen,
            bot.position.z + dz * rLen,
            rayWidth,
            isCyan ? 0.55 + crackP * 0.45 : 0.78 + crackP * 0.22,
            isCyan ? 0.95 : 0.52 + crackP * 0.48,
            1.0,
            0.42 + crackP * 0.55,
          );
        }
      }
    }

    for (const c of gameEngine.supplyDrops.crates) {
      if (c.state === SupplyDropState.OPENED) continue;
      const isLanded = c.state === SupplyDropState.LANDED;
      const pulse = 0.72 + Math.sin(this.elapsedClock * 5.2) * 0.25;
      this.mRoot.makeTranslation(c.position.x, c.targetGroundY + 0.04, c.position.z);
      this.applyRotateX(this.mRoot, -this.halfPi);
      const ringScale = isLanded ? 1.55 + Math.sin(this.elapsedClock * 4) * 0.15 : 1.8;
      this.applyScale(this.mRoot, ringScale, ringScale, 1);
      this.drawUnlitQuad(false, this.mRoot, this.textures.contactShadowTex, 0.98, 0.72, 0.18, 0.65 * pulse, true, 26);

      if (isLanded) {
        this.drawBeamBillboard(
          c.position.x,
          c.position.y + 0.8,
          c.position.z,
          c.position.x,
          c.position.y + 24,
          c.position.z,
          0.22 * c.flareScale,
          0.22,
          0.75,
          0.98,
          0.34 * pulse,
        );
      }
    }

    for (const t of gameEngine.vfx.tracers) {
      if (!t.active) continue;
      const alpha = Math.max(0, 1 - t.age / t.maxAge);
      const width =
        t.style === TracerStyle.MYTHIC ? 0.075 : t.style === TracerStyle.ENEMY ? 0.048 : 0.055;
      const [r, g, b] =
        t.style === TracerStyle.MYTHIC
          ? [0.85, 0.35, 1.0]
          : t.style === TracerStyle.ENEMY
            ? [1.0, 0.38, 0.18]
            : [1.0, 0.9, 0.55];
      this.drawBeamBillboard(t.start.x, t.start.y, t.start.z, t.end.x, t.end.y, t.end.z, width, r, g, b, alpha);
    }

    for (const b of gameEngine.vfx.blasts) {
      if (!b.active) continue;
      this.buildBillboardMatrix(this.mRoot, b.pos.x, b.pos.y, b.pos.z, b.currentScale * 0.45, b.currentScale * 0.45, b.rot.z);
      if (b.isMythic) {
        this.drawUnlitQuad(false, this.mRoot, this.textures.muzzleFlashTex, 0.88, 0.38, 1.0, b.alpha, true, 34);
      } else {
        this.drawUnlitQuad(false, this.mRoot, this.textures.muzzleFlashTex, 1.0, 0.85, 0.45, b.alpha, true, 34);
      }
    }

    for (const bot of bots) {
      if (!bot.alive || bot.flashTimer <= 0 || bot.holdingMelee) continue;
      const bx = -0.08;
      const by = 1.29 - (bot.crouchTimer > 0 ? 0.26 : 0);
      const bz = 0.9;
      const wx = bot.position.x + bx * Math.cos(bot.yaw) + bz * Math.sin(bot.yaw);
      const wy = bot.position.y + by;
      const wz = bot.position.z - bx * Math.sin(bot.yaw) + bz * Math.cos(bot.yaw);
      this.buildBillboardMatrix(this.mRoot, wx, wy, wz, 0.36, 0.36, this.elapsedClock * 17);
      this.drawUnlitQuad(false, this.mRoot, this.textures.muzzleFlashTex, 1.0, 0.8, 0.35, 0.9, true, 34);
    }

    for (const p of gameEngine.vfx.particles) {
      if (!p.active || p.kind === ParticleKind.CASING) continue;
      if (p.kind === ParticleKind.SMOKE) {
        this.buildBillboardMatrix(this.mRoot, p.pos.x, p.pos.y, p.pos.z, p.currentScale * 0.42, p.currentScale * 0.42, p.rot.z);
        this.drawUnlitQuad(false, this.mRoot, this.textures.smokePuffTex, 0.82, 0.86, 0.92, p.alpha, false, 31);
      } else if (p.kind === ParticleKind.BLOOD) {
        this.buildBillboardMatrix(this.mRoot, p.pos.x, p.pos.y, p.pos.z, p.currentScale * 0.06, p.currentScale * 0.06, p.rot.z);
        this.drawUnlitQuad(false, this.mRoot, this.textures.whiteTex, 0.85, 0.08, 0.1, p.alpha, false, 31);
      } else if (p.kind === ParticleKind.SPARK) {
        this.buildBillboardMatrix(this.mRoot, p.pos.x, p.pos.y, p.pos.z, p.currentScale * 0.055, p.currentScale * 0.055, p.rot.z);
        if (p.isMythic) {
          this.drawUnlitQuad(false, this.mRoot, this.textures.muzzleFlashTex, 0.42, 0.92, 1.0, p.alpha, true, 33);
        } else {
          this.drawUnlitQuad(false, this.mRoot, this.textures.muzzleFlashTex, 1.0, 0.78, 0.28, p.alpha, true, 33);
        }
      }
    }

    const octGeom = this.primitives.get(PrimitiveShape.OCTAHEDRON);
    for (const s of gameEngine.vfx.diamondShards) {
      if (!s.active) continue;
      this.mRoot.makeTranslation(s.pos.x, s.pos.y, s.pos.z);
      this.applyEulerXYZ(this.mRoot, s.rot.x, s.rot.y, s.rot.z);
      const sx = s.isSpike ? s.currentScale * 0.07 : s.currentScale * 0.11;
      const sy = s.isSpike ? s.currentScale * 0.24 : s.currentScale * 0.14;
      this.applyScale(this.mRoot, sx, sy, sx);
      const [sr, sg, sb] =
        s.colorVariant === 0
          ? [0.13, 0.83, 0.93]
          : s.colorVariant === 1
            ? [0.66, 0.33, 0.97]
            : [0.96, 0.45, 0.71];
      this.drawUnlitMesh(false, octGeom, this.mRoot, this.textures.whiteTex, sr, sg, sb, s.alpha, true, 34);
    }

    // Bot health & name badges
    for (const bot of bots) {
      if (!bot.alive || !bot.badgeVisible) continue;
      let badge = this.botBadges.get(bot.id);
      if (!badge) {
        badge = { revision: -1, tex: null };
        this.botBadges.set(bot.id, badge);
      }
      if (badge.revision !== bot.badgeRevision || !badge.tex) {
        badge.tex = this.textures.updateBotBadgeTexture(
          badge.tex,
          bot.name,
          (bot.health / bot.maxHealth) * 100,
          bot.team,
        );
        badge.revision = bot.badgeRevision;
      }
      const dropY = bot.slideTimer > 0 ? 0.42 : bot.crouchAmount * 0.25;
      this.buildBillboardMatrix(this.mRoot, bot.position.x, bot.position.y + 2.02 - dropY, bot.position.z, 0.95, 0.24, 0);
      this.drawUnlitQuad(false, this.mRoot, badge.tex, 1, 1, 1, 1, false, 38);
    }

    // Supply crate & ground loot labels
    const camPos = gameEngine.cameraPos;
    for (const c of gameEngine.supplyDrops.crates) {
      if (c.state !== SupplyDropState.LANDED) continue;
      const dx = c.position.x - camPos.x;
      const dy = c.position.y - camPos.y;
      const dz = c.position.z - camPos.z;
      if (dx * dx + dy * dy + dz * dz > 36 * 36) continue;
      const tex = this.getOrCreateLabelTex(`crate_${c.labelText}`, c.labelText, 0xfff5b82e);
      this.buildBillboardMatrix(this.mRoot, c.position.x, c.position.y + c.labelY, c.position.z, 1.65, 0.31, 0);
      this.drawUnlitQuad(false, this.mRoot, tex, 1, 1, 1, 0.96, false, 39);
    }

    for (const item of gameEngine.supplyDrops.lootItems) {
      if (item.hopTimer < 0.35) continue;
      const dx = item.renderPos.x - camPos.x;
      const dy = item.renderPos.y - camPos.y;
      const dz = item.renderPos.z - camPos.z;
      if (dx * dx + dy * dy + dz * dz > 16 * 16) continue;
      const tex = this.getOrCreateLabelTex(
        `loot_${item.labelFa}_${item.borderColorArgb}`,
        item.labelFa,
        item.borderColorArgb,
      );
      this.buildBillboardMatrix(
        this.mRoot,
        item.renderPos.x,
        item.renderPos.y + item.hoverOffsetY + 0.54,
        item.renderPos.z,
        1.38,
        0.26,
        0,
      );
      this.drawUnlitQuad(false, this.mRoot, tex, 1, 1, 1, 0.94, false, 39);
    }
  }

  private getOrCreateLabelTex(key: string, text: string, borderArgb: number): THREE.Texture {
    const existing = this.labelTextures.get(key);
    if (existing) return existing;
    const tex = this.textures.createLabelPillTexture(text, borderArgb);
    this.labelTextures.set(key, tex);
    return tex;
  }

  // ==================== MODEL PARTS RENDERER ====================

  private drawModelParts(
    isOverlay: boolean,
    parentMatrix: THREE.Matrix4,
    parts: ModelPart[],
    skinId: SkinId,
    mount: WeaponMountSpec | null,
    magX: number,
    magY: number,
    magZ: number,
    chargingZ: number,
    magVisible: boolean,
    magRotX = 0,
    magRotY = 0,
    magRotZ = 0,
  ): void {
    const skinTex = this.textures.getSkinTex(skinId);
    for (const p of parts) {
      if (p.group === PartAttachGroup.MAG && !magVisible) continue;

      if (p.group === PartAttachGroup.MAG && mount && (magRotX !== 0 || magRotY !== 0 || magRotZ !== 0)) {
        this.mPartLocal.makeTranslation(magX, magY, magZ);
        this.applyEulerXYZ(this.mPartLocal, magRotX, magRotY, magRotZ);
        this.applyTranslate(this.mPartLocal, p.px, p.py, p.pz);
        this.applyEulerXYZ(this.mPartLocal, p.rx, p.ry, p.rz);
        this.applyScale(this.mPartLocal, p.sx, p.sy, p.sz);
        this.mPart.multiplyMatrices(parentMatrix, this.mPartLocal);
      } else {
        let offX = p.px;
        let offY = p.py;
        let offZ = p.pz;
        if (p.group === PartAttachGroup.MAG && mount) {
          offX += magX;
          offY += magY;
          offZ += magZ;
        } else if (p.group === PartAttachGroup.CHARGING && mount) {
          offZ += chargingZ;
        }
        this.mPartLocal.makeTranslation(offX, offY, offZ);
        this.applyEulerXYZ(this.mPartLocal, p.rx, p.ry, p.rz);
        this.applyScale(this.mPartLocal, p.sx, p.sy, p.sz);
        this.mPart.multiplyMatrices(parentMatrix, this.mPartLocal);
      }

      const app = this.resolvePartAppearance(p.role, skinTex, skinId, p.additive);
      const geom = this.primitives.get(p.shape);
      if (p.additive || p.role === PartMaterialRole.RETICLE) {
        const [tr, tg, tb] = rgbComponents(app.tintHex);
        this.drawUnlitMesh(
          isOverlay,
          geom,
          this.mPart,
          this.textures.whiteTex,
          tr,
          tg,
          tb,
          app.alpha,
          true,
          28,
        );
      } else {
        const [tr, tg, tb] = rgbComponents(app.tintHex);
        const [er, eg, eb] = rgbComponents(app.emissiveHex);
        this.emitLitDraw(
          isOverlay,
          geom,
          this.mPart,
          app.tex,
          tr,
          tg,
          tb,
          app.alpha,
          er * app.emissiveBoost,
          eg * app.emissiveBoost,
          eb * app.emissiveBoost,
          app.pbr,
        );
      }
    }
  }

  private resolvePartAppearance(
    role: PartMaterialRole,
    skinTex: THREE.Texture,
    skinId: SkinId,
    additive = false,
  ): PartVisual {
    const cyanPulse = 1.45 + 0.55 * Math.sin(this.elapsedClock * 4.6);
    const violetPulse = 1.4 + 0.55 * Math.cos(this.elapsedClock * 4.2);
    const auraAlpha = 0.34 + 0.16 * Math.sin(this.elapsedClock * 5.0);

    switch (role) {
      case PartMaterialRole.SKIN: {
        const emissive = skinId === SkinId.CYBER_NEON ? 0x0a3d52 : 0x000000;
        const pbr: PbrParams =
          skinId === SkinId.GOLD
            ? { metallic: 0.95, roughness: 0.22, envReflect: 0.88, bumpScale: 0.5 }
            : skinId === SkinId.CYBER_NEON
              ? { metallic: 0.45, roughness: 0.28, envReflect: 0.65, bumpScale: 0.8 }
              : skinId === SkinId.RED_TIGER
                ? { metallic: 0.32, roughness: 0.36, envReflect: 0.45, bumpScale: 0.8 }
                : { metallic: 0.42, roughness: 0.4, envReflect: 0.4, bumpScale: 0.9 };
        return { tex: skinTex, tintHex: 0xffffff, emissiveHex: emissive, alpha: 1, pbr, emissiveBoost: 1 };
      }
      case PartMaterialRole.DARK_STEEL:
        return { tex: this.textures.gunMetalTex, tintHex: 0x454d57, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.82, roughness: 0.34, envReflect: 0.55, bumpScale: 0.85 }, emissiveBoost: 1 };
      case PartMaterialRole.BRUSHED_STEEL:
        return { tex: this.textures.gunMetalTex, tintHex: 0x9ea8b5, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.92, roughness: 0.24, envReflect: 0.72, bumpScale: 0.75 }, emissiveBoost: 1 };
      case PartMaterialRole.CHROME_STEEL:
        return { tex: this.textures.chromeSteelTex, tintHex: 0xe8eef5, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.98, roughness: 0.14, envReflect: 0.94, bumpScale: 0.35 }, emissiveBoost: 1 };
      case PartMaterialRole.DAMASCUS_STEEL:
        return { tex: this.textures.damascusBladeTex, tintHex: 0xf2f6fa, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.96, roughness: 0.18, envReflect: 0.88, bumpScale: 0.55 }, emissiveBoost: 1 };
      case PartMaterialRole.PARACORD_WRAP:
        return { tex: this.textures.paracordWrapTex, tintHex: 0xdce3eb, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.05, roughness: 0.82, envReflect: 0.08, bumpScale: 1.35 }, emissiveBoost: 1 };
      case PartMaterialRole.CARBON_FIBER:
        return { tex: this.textures.carbonFiberTex, tintHex: 0xcfd6df, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.28, roughness: 0.32, envReflect: 0.45, bumpScale: 1.0 }, emissiveBoost: 1 };
      case PartMaterialRole.OPTIC_COATED:
        return { tex: this.textures.opticLensTex, tintHex: 0xd8f8ff, emissiveHex: 0x063448, alpha: 0.78, pbr: { metallic: 0.2, roughness: 0.08, envReflect: 0.96, bumpScale: 0.05 }, emissiveBoost: 1 };
      case PartMaterialRole.BRASS_ROUND:
        return { tex: this.textures.brassTex, tintHex: 0xf5d26b, emissiveHex: 0x291e04, alpha: 1, pbr: { metallic: 0.96, roughness: 0.19, envReflect: 0.86, bumpScale: 0.45 }, emissiveBoost: 1 };
      case PartMaterialRole.POLYMER:
        return { tex: this.textures.polymerTex, tintHex: 0x4e5561, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.08, roughness: 0.62, envReflect: 0.15, bumpScale: 1.2 }, emissiveBoost: 1 };
      case PartMaterialRole.WALNUT:
        return { tex: this.textures.woodOakTex, tintHex: 0xb57b4c, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.04, roughness: 0.52, envReflect: 0.22, bumpScale: 1.0 }, emissiveBoost: 1 };
      case PartMaterialRole.BRASS:
        return { tex: this.textures.brassTex, tintHex: 0xdfb844, emissiveHex: 0x3b2b08, alpha: 1, pbr: { metallic: 0.92, roughness: 0.22, envReflect: 0.8, bumpScale: 0.5 }, emissiveBoost: 1 };
      case PartMaterialRole.TITANIUM:
        return { tex: this.textures.gunMetalTex, tintHex: 0x525c6e, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.9, roughness: 0.24, envReflect: 0.72, bumpScale: 0.7 }, emissiveBoost: 1 };
      case PartMaterialRole.OBSIDIAN:
        return { tex: this.textures.carbonFiberTex, tintHex: 0x222532, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.45, roughness: 0.28, envReflect: 0.55, bumpScale: 0.9 }, emissiveBoost: 1 };
      case PartMaterialRole.VIOLET_PLASMA:
        return { tex: this.textures.whiteTex, tintHex: 0xb35cff, emissiveHex: 0x9333ea, alpha: additive ? auraAlpha : 1, pbr: { metallic: 0.2, roughness: 0.2, envReflect: 0.5, bumpScale: 0.1 }, emissiveBoost: violetPulse };
      case PartMaterialRole.CYAN_ENERGY:
        return { tex: this.textures.whiteTex, tintHex: 0x38e8ff, emissiveHex: 0x00f0ff, alpha: additive ? auraAlpha : 1, pbr: { metallic: 0.2, roughness: 0.2, envReflect: 0.5, bumpScale: 0.1 }, emissiveBoost: cyanPulse };
      case PartMaterialRole.MAGMA_TIP:
        return { tex: this.textures.whiteTex, tintHex: 0xff7b3b, emissiveHex: 0xff4500, alpha: additive ? auraAlpha * 1.1 : 1, pbr: { metallic: 0.2, roughness: 0.2, envReflect: 0.4, bumpScale: 0.1 }, emissiveBoost: cyanPulse };
      case PartMaterialRole.CRYSTAL_MAG:
        return { tex: this.textures.whiteTex, tintHex: 0xc084fc, emissiveHex: 0x8b5cf6, alpha: 0.9, pbr: { metallic: 0.2, roughness: 0.12, envReflect: 0.85, bumpScale: 0.2 }, emissiveBoost: violetPulse * 0.9 };
      case PartMaterialRole.CRYSTAL_CORE:
        return { tex: this.textures.whiteTex, tintHex: 0x67e8f9, emissiveHex: 0x06b6d4, alpha: 1, pbr: { metallic: 0.2, roughness: 0.12, envReflect: 0.85, bumpScale: 0.2 }, emissiveBoost: cyanPulse * 1.15 };
      case PartMaterialRole.RETICLE:
        return { tex: this.textures.whiteTex, tintHex: 0x22ff66, emissiveHex: 0x22ff66, alpha: 1, pbr: { metallic: 0, roughness: 0.5, envReflect: 0, bumpScale: 0 }, emissiveBoost: 1 };
      case PartMaterialRole.OPTIC_GLASS:
        return { tex: this.textures.opticLensTex, tintHex: 0x254b78, emissiveHex: 0x0c4a6e, alpha: 0.82, pbr: { metallic: 0.2, roughness: 0.08, envReflect: 0.96, bumpScale: 0.05 }, emissiveBoost: 1 };
      case PartMaterialRole.SHELL_RED:
        return { tex: this.textures.polymerTex, tintHex: 0xc82020, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.1, roughness: 0.46, envReflect: 0.28, bumpScale: 0.8 }, emissiveBoost: 1 };
      case PartMaterialRole.AMBER_MAG:
        return { tex: this.textures.polymerTex, tintHex: 0xb45309, emissiveHex: 0x451a03, alpha: 0.84, pbr: { metallic: 0.12, roughness: 0.25, envReflect: 0.65, bumpScale: 0.4 }, emissiveBoost: 1 };
      case PartMaterialRole.MEDKIT_WHITE:
        return { tex: this.textures.whiteTex, tintHex: 0xf1f5f9, emissiveHex: 0, alpha: 1, pbr: { metallic: 0.05, roughness: 0.48, envReflect: 0.25, bumpScale: 0.2 }, emissiveBoost: 1 };
      case PartMaterialRole.MEDKIT_RED:
        return { tex: this.textures.whiteTex, tintHex: 0xdc2626, emissiveHex: 0x7f1d1d, alpha: 1, pbr: { metallic: 0.05, roughness: 0.42, envReflect: 0.3, bumpScale: 0.2 }, emissiveBoost: 1 };
      case PartMaterialRole.MEDKIT_BIO:
        return { tex: this.textures.whiteTex, tintHex: 0x22c55e, emissiveHex: 0x15803d, alpha: 1, pbr: { metallic: 0.05, roughness: 0.35, envReflect: 0.35, bumpScale: 0.2 }, emissiveBoost: 1 };
    }
  }

  // ==================== STATIC MAP BATCHES ====================

  private rebuildMapBatches(map: MapBuildResult | null, _mapCfg: MapConfig): void {
    for (const b of this.mapBatches) {
      this.worldScene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
      if (b.shadowMesh) {
        this.shadowScene.remove(b.shadowMesh);
      }
      b.geometry.dispose();
    }
    this.mapBatches.length = 0;
    if (!map) return;

    const groupedBoxes = new Map<MatTag, typeof map.boxes>();
    const groupedCyls = new Map<MatTag, typeof map.cylinders>();
    const allTags = new Set<MatTag>();

    for (const box of map.boxes) {
      allTags.add(box.mat);
      let list = groupedBoxes.get(box.mat);
      if (!list) {
        list = [];
        groupedBoxes.set(box.mat, list);
      }
      list.push(box);
    }
    for (const cyl of map.cylinders) {
      allTags.add(cyl.mat);
      let list = groupedCyls.get(cyl.mat);
      if (!list) {
        list = [];
        groupedCyls.set(cyl.mat, list);
      }
      list.push(cyl);
    }

    this.textures.ensureMapTexturesFor(allTags);
    const unitCube = buildUnitCubeData();
    const unitWedge = buildUnitWedgeData();
    const unitCyl = buildUnitCylinderData(16);
    const cylVertsPer = unitCyl.length / 8;
    const m = new THREE.Matrix4();

    for (const tag of allTags) {
      const boxes = groupedBoxes.get(tag) ?? [];
      const cyls = groupedCyls.get(tag) ?? [];
      let boxVerts = 0;
      for (const b of boxes) {
        boxVerts += b.shape === MapShape.WEDGE ? 24 : 36;
      }
      const totalFloats = (boxVerts + cyls.length * cylVertsPer) * 8;
      if (totalFloats === 0) continue;

      const data = new Float32Array(totalFloats);
      let outIdx = 0;
      const uvFreq = mapUvFrequency(tag);

      for (const b of boxes) {
        const src = b.shape === MapShape.WEDGE ? unitWedge : unitCube;
        const vertCount = src.length / 8;
        const invW = 1 / Math.max(0.01, b.w);
        const invH = 1 / Math.max(0.01, b.h);
        const invD = 1 / Math.max(0.01, b.d);
        const uFreqW = b.w * uvFreq;
        const uFreqD = b.d * uvFreq;
        const vFreqD = b.d * uvFreq;
        const vFreqH = b.h * uvFreq;

        if (b.rotX === 0 && b.rotY === 0 && b.rotZ === 0) {
          for (let v = 0; v < vertCount; v++) {
            const base = v * 8;
            data[outIdx++] = b.cx + src[base] * b.w;
            data[outIdx++] = b.cy + src[base + 1] * b.h;
            data[outIdx++] = b.cz + src[base + 2] * b.d;

            const nx = src[base + 3];
            const ny = src[base + 4];
            const nz = src[base + 5];
            if (b.shape === MapShape.WEDGE) {
              const lnx = nx * invW;
              const lny = ny * invH;
              const lnz = nz * invD;
              const invLen = 1 / Math.max(1e-5, Math.hypot(lnx, lny, lnz));
              data[outIdx++] = lnx * invLen;
              data[outIdx++] = lny * invLen;
              data[outIdx++] = lnz * invLen;
            } else {
              data[outIdx++] = nx;
              data[outIdx++] = ny;
              data[outIdx++] = nz;
            }

            const rawU = src[base + 6];
            const rawV = src[base + 7];
            if (uvFreq <= 0) {
              data[outIdx++] = rawU;
              data[outIdx++] = rawV;
            } else if (Math.abs(ny) > 0.5) {
              data[outIdx++] = rawU * uFreqW;
              data[outIdx++] = rawV * vFreqD;
            } else if (Math.abs(nx) > 0.5) {
              data[outIdx++] = rawU * uFreqD;
              data[outIdx++] = rawV * vFreqH;
            } else {
              data[outIdx++] = rawU * uFreqW;
              data[outIdx++] = rawV * vFreqH;
            }
          }
        } else {
          m.identity();
          this.applyEulerXYZ(m, b.rotX, b.rotY, b.rotZ);
          const me = m.elements;
          const r00 = me[0], r01 = me[4], r02 = me[8];
          const r10 = me[1], r11 = me[5], r12 = me[9];
          const r20 = me[2], r21 = me[6], r22 = me[10];

          for (let v = 0; v < vertCount; v++) {
            const base = v * 8;
            const lx = src[base] * b.w;
            const ly = src[base + 1] * b.h;
            const lz = src[base + 2] * b.d;
            data[outIdx++] = b.cx + r00 * lx + r01 * ly + r02 * lz;
            data[outIdx++] = b.cy + r10 * lx + r11 * ly + r12 * lz;
            data[outIdx++] = b.cz + r20 * lx + r21 * ly + r22 * lz;

            const nx = src[base + 3];
            const ny = src[base + 4];
            const nz = src[base + 5];
            let lnx = nx * invW;
            let lny = ny * invH;
            let lnz = nz * invD;
            const invLen = 1 / Math.max(1e-5, Math.hypot(lnx, lny, lnz));
            lnx *= invLen;
            lny *= invLen;
            lnz *= invLen;
            data[outIdx++] = r00 * lnx + r01 * lny + r02 * lnz;
            data[outIdx++] = r10 * lnx + r11 * lny + r12 * lnz;
            data[outIdx++] = r20 * lnx + r21 * lny + r22 * lnz;

            const rawU = src[base + 6];
            const rawV = src[base + 7];
            if (uvFreq <= 0) {
              data[outIdx++] = rawU;
              data[outIdx++] = rawV;
            } else if (Math.abs(ny) > 0.5) {
              data[outIdx++] = rawU * uFreqW;
              data[outIdx++] = rawV * vFreqD;
            } else if (Math.abs(nx) > 0.5) {
              data[outIdx++] = rawU * uFreqD;
              data[outIdx++] = rawV * vFreqH;
            } else {
              data[outIdx++] = rawU * uFreqW;
              data[outIdx++] = rawV * vFreqH;
            }
          }
        }
      }

      for (const c of cyls) {
        const diam = c.radius * 2;
        const cylUFreq = uvFreq > 0 ? Math.max(1, Math.round(Math.PI * diam * uvFreq)) : 1;
        const cylVFreq = uvFreq > 0 ? Math.max(1, Math.round(c.height * uvFreq)) : 1;
        if (c.rotX === 0 && c.rotY === 0 && c.rotZ === 0) {
          for (let v = 0; v < cylVertsPer; v++) {
            const base = v * 8;
            data[outIdx++] = c.cx + unitCyl[base] * diam;
            data[outIdx++] = c.cy + unitCyl[base + 1] * c.height;
            data[outIdx++] = c.cz + unitCyl[base + 2] * diam;
            data[outIdx++] = unitCyl[base + 3];
            data[outIdx++] = unitCyl[base + 4];
            data[outIdx++] = unitCyl[base + 5];
            const isCap = Math.abs(unitCyl[base + 4]) > 0.5;
            data[outIdx++] = unitCyl[base + 6] * (isCap ? 1 : cylUFreq);
            data[outIdx++] = unitCyl[base + 7] * (isCap ? 1 : cylVFreq);
          }
        } else {
          m.identity();
          this.applyEulerXYZ(m, c.rotX, c.rotY, c.rotZ);
          const me = m.elements;
          const r00 = me[0], r01 = me[4], r02 = me[8];
          const r10 = me[1], r11 = me[5], r12 = me[9];
          const r20 = me[2], r21 = me[6], r22 = me[10];
          for (let v = 0; v < cylVertsPer; v++) {
            const base = v * 8;
            const lx = unitCyl[base] * diam;
            const ly = unitCyl[base + 1] * c.height;
            const lz = unitCyl[base + 2] * diam;
            data[outIdx++] = c.cx + r00 * lx + r01 * ly + r02 * lz;
            data[outIdx++] = c.cy + r10 * lx + r11 * ly + r12 * lz;
            data[outIdx++] = c.cz + r20 * lx + r21 * ly + r22 * lz;

            const nx = unitCyl[base + 3];
            const ny = unitCyl[base + 4];
            const nz = unitCyl[base + 5];
            data[outIdx++] = r00 * nx + r01 * ny + r02 * nz;
            data[outIdx++] = r10 * nx + r11 * ny + r12 * nz;
            data[outIdx++] = r20 * nx + r21 * ny + r22 * nz;

            const isCap = Math.abs(ny) > 0.5;
            data[outIdx++] = unitCyl[base + 6] * (isCap ? 1 : cylUFreq);
            data[outIdx++] = unitCyl[base + 7] * (isCap ? 1 : cylVFreq);
          }
        }
      }

      const geometry = buildBufferGeometryFromInterleaved(data);
      const isTranslucent = tag === MatTag.WINDOW || tag === MatTag.WATER;
      const isWater = tag === MatTag.WATER;
      const tex = this.textures.mapTextures.get(tag) ?? this.textures.whiteTex;
      const tint = mapMatTint(tag);
      const em = mapMatEmissive(tag);
      const pbr = mapMatPbr(tag);
      const alpha = isTranslucent ? (isWater ? 0.84 : 0.66) : 1;

      const mat = this.createLitMaterial();
      mat.transparent = isTranslucent;
      mat.depthWrite = !isTranslucent;
      mat.uniforms.uNormalMat.value.identity();
      mat.uniforms.uTex.value = tex;
      mat.uniforms.uPbrMap.value = this.textures.getPbrMap(tex);
      mat.uniforms.uTint.value.set(tint[0], tint[1], tint[2], alpha);
      mat.uniforms.uEmissive.value.set(em[0], em[1], em[2]);
      mat.uniforms.uWorldAo.value = 1;
      mat.uniforms.uMatProps.value.set(pbr.metallic, pbr.roughness, pbr.envReflect);
      mat.uniforms.uBumpScale.value = pbr.bumpScale;
      mat.uniforms.uIsWater.value = isWater ? 1 : 0;

      const mesh = new THREE.Mesh(geometry, mat);
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = isTranslucent ? 15 : -10;
      this.worldScene.add(mesh);

      let shadowMesh: THREE.Mesh | null = null;
      if (!isTranslucent) {
        shadowMesh = new THREE.Mesh(geometry, this.shadowDepthMat);
        shadowMesh.matrixAutoUpdate = false;
        shadowMesh.frustumCulled = false;
        this.shadowScene.add(shadowMesh);
      }

      this.mapBatches.push({
        matTag: tag,
        geometry,
        isTranslucent,
        mesh,
        shadowMesh,
      });
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animId);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    for (const b of this.mapBatches) {
      (b.mesh.material as THREE.Material).dispose();
      b.geometry.dispose();
    }
    this.mapBatches.length = 0;

    for (const p of [...this.worldLitPool, ...this.worldUnlitPool, ...this.overlayLitPool, ...this.overlayUnlitPool]) {
      p.mat.dispose();
    }

    if (this.shadowTarget) {
      this.shadowTarget.depthTexture?.dispose();
      this.shadowTarget.dispose();
      this.shadowTarget = null;
    }

    this.disposePostTargets();
    this.bloomExtractMat.dispose();
    this.bloomBlurMat.dispose();
    this.bloomCompositeMat.dispose();

    this.shadowDepthMat.dispose();
    this.skyMat.dispose();
    this.skyGeom.dispose();
    this.ak47Lib.dispose();
    this.envRenderTarget.dispose();
    this.primitives.dispose();
    this.textures.dispose();
    this.renderer.dispose();
  }
}

export const GameViewport3D: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'block h-full w-full touch-none select-none';
    container.appendChild(canvas);

    const renderer = new StrikeZoneThreeRenderer(canvas);
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) {
        renderer.resize(rect.width, rect.height);
      }
    });
    ro.observe(container);

    const onWindowResize = () => {
      renderer.resize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onWindowResize);

    return () => {
      window.removeEventListener('resize', onWindowResize);
      ro.disconnect();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <div ref={containerRef} className="fixed inset-0 z-0 h-full w-full overflow-hidden bg-[#05080d]" />
  );
};
