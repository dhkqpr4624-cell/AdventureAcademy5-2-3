import * as THREE from "three";

/**
 * Phase 7 · Global cel / toon shading for every 3D scene (all dungeons, present and future — applied by the shared
 * render loops, not per floor).
 *
 * Method: runtime material conversion. Every LIT surface material (MeshLambert / MeshStandard / MeshPhong /
 * MeshPhysical) on a mesh in the scene is replaced by ONE cached MeshToonMaterial per source material (shared
 * materials stay shared) that keeps the look-defining properties — color, map, vertexColors, alphaMap, opacity,
 * alphaTest, side, emissive (+ map / intensity), lightMap, aoMap, normalMap, fog, flatShading, depth flags — and
 * uses a 3-step gradient (nearest-filtered, no mipmaps, so the steps never blend). Metal / roughness / env
 * reflections are dropped on purpose (no realistic gloss). Models and texture files are untouched.
 *
 * Kept as they are (never converted): unlit MeshBasic materials (monster billboards, the weapon view model,
 * PNG planes, VFX), sprites, points, lines, Shader / RawShader materials (sky, special effects), transparent
 * materials, materials with a custom onBeforeCompile, and anything marked `userData.noToon` (object or material).
 * 2D screens (base camp, event maps, illustrations, UI) are DOM — never touched.
 *
 * Cost: one sweep of the scene graph every few frames (meshes added later — async-loaded buildings — are picked up
 * on the next sweep); a material is created once per source material, never per frame; no post-processing pass,
 * no extra draw calls. `dispose()` frees every toon material and the gradient texture (scene teardown).
 */
export const TOON_TONES = [0.15, 0.6, 1] as const;
const TOONABLE = new Set(["MeshLambertMaterial", "MeshStandardMaterial", "MeshPhongMaterial", "MeshPhysicalMaterial"]);
const DEFAULT_ON_BEFORE_COMPILE = THREE.Material.prototype.onBeforeCompile;

export function createToonGradientTexture(tones: readonly number[] = TOON_TONES): THREE.DataTexture {
  const data = new Uint8Array(tones.length * 4);
  tones.forEach((tone, index) => {
    const value = Math.round(Math.max(0, Math.min(1, tone)) * 255);
    data.set([value, value, value, 255], index * 4);
  });
  const texture = new THREE.DataTexture(data, tones.length, 1, THREE.RGBAFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

type LitMaterial = THREE.MeshLambertMaterial | THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
export function isToonableMaterial(material: THREE.Material): material is LitMaterial {
  return TOONABLE.has(material.type)
    && !material.transparent
    && material.userData.noToon !== true
    && material.onBeforeCompile === DEFAULT_ON_BEFORE_COMPILE;
}

export function toToonMaterial(source: LitMaterial, gradientMap: THREE.Texture): THREE.MeshToonMaterial {
  const s = source as THREE.MeshStandardMaterial & Partial<THREE.MeshLambertMaterial>;
  const toon = new THREE.MeshToonMaterial({
    name: source.name ? `${source.name} (toon)` : "toon",
    color: s.color.clone(),
    map: s.map ?? null,
    alphaMap: s.alphaMap ?? null,
    lightMap: s.lightMap ?? null, lightMapIntensity: s.lightMapIntensity ?? 1,
    aoMap: s.aoMap ?? null, aoMapIntensity: s.aoMapIntensity ?? 1,
    normalMap: s.normalMap ?? null,
    emissive: s.emissive ? s.emissive.clone() : new THREE.Color(0x000000),
    emissiveMap: s.emissiveMap ?? null,
    emissiveIntensity: s.emissiveIntensity ?? 1,
    gradientMap,
    fog: source.fog,
  });
  toon.vertexColors = source.vertexColors;
  toon.opacity = source.opacity;
  toon.alphaTest = source.alphaTest;
  toon.side = source.side;
  toon.depthWrite = source.depthWrite;
  toon.depthTest = source.depthTest;
  toon.colorWrite = source.colorWrite;
  toon.polygonOffset = source.polygonOffset;
  toon.polygonOffsetFactor = source.polygonOffsetFactor;
  toon.polygonOffsetUnits = source.polygonOffsetUnits;
  toon.visible = source.visible;
  if (s.normalMap) { toon.normalMapType = s.normalMapType; toon.normalScale.copy(s.normalScale); }
  toon.userData.toonSource = source.uuid;
  return toon;
}

export type ToonShading = {
  /** Converts every not-yet-converted lit mesh material under `root` (cheap when nothing is new). */
  apply: (root: THREE.Object3D) => void;
  /** Call from a render loop: sweeps every `everyFrames` frames. */
  tick: (root: THREE.Object3D, everyFrames?: number) => void;
  dispose: () => void;
  stats: () => { converted: number; skipped: number };
};

export function createToonShading(tones: readonly number[] = TOON_TONES): ToonShading {
  const gradient = createToonGradientTexture(tones);
  const cache = new WeakMap<THREE.Material, THREE.Material>();
  const owned = new Set<THREE.MeshToonMaterial>();
  let skipped = 0;
  let frame = 0;
  let interval = 12;
  let nextSweep = 1;
  const convert = (material: THREE.Material): THREE.Material => {
    const cached = cache.get(material);
    if (cached) return cached;
    if (!isToonableMaterial(material)) { cache.set(material, material); if (!(material instanceof THREE.MeshToonMaterial)) skipped += 1; return material; }
    const toon = toToonMaterial(material, gradient);
    owned.add(toon);
    cache.set(material, toon);
    cache.set(toon, toon);
    return toon;
  };
  let changed = 0;
  const apply = (root: THREE.Object3D) => {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || object.userData.noToon === true) return;
      if (Array.isArray(mesh.material)) {
        const next = mesh.material.map(convert);
        if (next.some((material, index) => material !== (mesh.material as THREE.Material[])[index])) { mesh.material = next; changed += 1; }
      } else if (mesh.material) {
        const next = convert(mesh.material);
        if (next !== mesh.material) { mesh.material = next; changed += 1; }
      }
    });
  };
  return {
    apply,
    // Phase 10 hotfix (stutter): a full scene traversal every 12 frames was a periodic hitch on the big 3D streets.
    // The sweep interval now backs off (×2, up to 240 frames) while sweeps find nothing new, and drops back to
    // `everyFrames` as soon as one converts something (async-loaded models keep being converted quickly).
    tick: (root, everyFrames = 12) => {
      frame += 1;
      if (everyFrames <= 1) { apply(root); return; }
      if (frame < nextSweep) return;
      changed = 0;
      apply(root);
      interval = changed > 0 ? everyFrames : Math.min(240, Math.max(everyFrames, interval * 2));
      nextSweep = frame + interval;
    },
    dispose: () => { owned.forEach((material) => material.dispose()); owned.clear(); gradient.dispose(); },
    stats: () => ({ converted: owned.size, skipped }),
  };
}
