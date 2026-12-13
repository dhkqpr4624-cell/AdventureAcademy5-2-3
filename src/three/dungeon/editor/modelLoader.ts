import * as THREE from "three";
import type { DungeonEditorAsset, ImportTransform, TextureSlot, Vec3 } from "./dungeonEditorData";

/**
 * Phase 9B · FBX / GLB / GLTF loading for the Dungeon Editor and for the game's per-dungeon editor data.
 *
 * - Loaders: the three r181 FBXLoader / GLTFLoader / TGALoader (dynamically imported, so the normal game chunk
 *   never contains them). One LoadingManager per model; its URL modifier maps every file the model asks for —
 *   relative paths, absolute / Windows paths written into an FBX, .bin buffers — onto the asset's own file list
 *   (exact relative path first, then the same file name; same folder preferred). blob:/data: URLs (FBX embedded
 *   textures) pass through. Files that cannot be matched are reported as missing (never fatal).
 * - Cache: one parse per model source (`key`); every placement is `clone()` of the cached scene, so geometries and
 *   materials are shared (never parsed / uploaded twice for the same model).
 * - Import transform (scale, up axis, rotation correction, ground / centre alignment) is applied by a wrapper group,
 *   so the source proportions are never changed unless the user changes the scale.
 * A failed load rejects only that model (the caller shows the error; the editor / game keep running).
 */
export type ModelFileSource = {
  /** cache key: unique per model source (e.g. "<base url>|<asset id>|<texture config>") */
  key: string;
  format: DungeonEditorAsset["format"];
  /** asset-relative path of the model file (e.g. "models/house/house.fbx") */
  entry: string;
  /** every asset-relative file path */
  files: readonly string[];
  /** asset-relative path → loadable URL (object URL in the editor, base-path URL in the game) */
  urlOf: (path: string) => string;
  textures?: Partial<Record<TextureSlot, string>>;
};
export type ModelStats = { vertices: number; triangles: number; meshes: number; materials: number; maxTexture: number; bytes: number; size: [number, number, number] };
export type LoadedModel = { scene: THREE.Group; stats: ModelStats; warnings: string[]; missing: string[] };

/** 1×1 light grey PNG used for unresolved references (the model still shows; the editor lists the file as missing). */
const MISSING_TEXTURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPYvXs3AATAAmBaHpdLAAAAAElFTkSuQmCC";
const UNSUPPORTED_TEXTURE = /\.(dds|psd|tif|tiff|exr|hdr|ktx|ktx2|basis|bmp)$/i;
export const MODEL_SIZE_WARN_TRIANGLES = 150_000;
export const MODEL_SIZE_WARN_BYTES = 25 * 1024 * 1024;
export const TEXTURE_SIZE_WARN = 4096;

const normalise = (path: string) => decodeURIComponent(path.split(/[?#]/)[0]).replace(/\\/g, "/");
const baseName = (path: string) => normalise(path).split("/").pop()!.toLowerCase();
const dirName = (path: string) => { const parts = normalise(path).split("/"); parts.pop(); return parts.join("/"); };

/** Maps a requested URL / reference onto one of `files` (asset-relative). null = missing. */
export function matchReferencedFile(requested: string, files: readonly string[], entry: string): string | null {
  const wanted = normalise(requested);
  // exact (longest) suffix match: "…/models/x/tex/a.png" or "tex/a.png"
  const bySuffix = files.filter((file) => wanted === file || wanted.endsWith(`/${file}`) || wanted.toLowerCase().endsWith(`/${file.toLowerCase()}`));
  if (bySuffix.length) return bySuffix.sort((a, b) => b.length - a.length)[0];
  // relative to the model's folder ("textures/a.png" asked by models/x/house.gltf)
  const entryDir = dirName(entry);
  const relative = files.find((file) => file.toLowerCase() === `${entryDir}/${wanted}`.toLowerCase());
  if (relative) return relative;
  // same file name (FBX absolute / Windows paths): prefer the model's folder, then the shortest path
  const name = baseName(wanted);
  const sameName = files.filter((file) => baseName(file) === name);
  if (!sameName.length) return null;
  return sameName.sort((a, b) => Number(dirName(b).startsWith(entryDir)) - Number(dirName(a).startsWith(entryDir)) || a.length - b.length)[0];
}

const cache = new Map<string, Promise<LoadedModel>>();
/**
 * Phase 9 Hotfix 1: image sources shared between models of one data source. GLB / GLTF files that reference the same
 * external image (e.g. every Dungeon 8 building's "../../textures/Timber.jpg") get ONE decoded image / GPU texture
 * instead of one per model (key: data source + the image path resolved against the model's folder).
 */
const sharedSources = new Map<string, THREE.Texture["source"]>();
const resolveRelative = (folder: string, ref: string) => {
  const parts = folder ? folder.split("/") : [];
  for (const part of ref.replace(/\\/g, "/").split("/")) {
    if (part === "..") parts.pop(); else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
};
function shareImageSources(scene: THREE.Object3D, source: ModelFileSource) {
  const tag = source.key.split("|")[0];
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => {
      Object.values(material as unknown as Record<string, unknown>).forEach((value) => {
        const texture = value as THREE.Texture;
        if (!texture?.isTexture || !texture.name || /^(data|blob):/.test(texture.name) || /[\\:]/.test(texture.name)) return;
        const key = `${tag}|${resolveRelative(dirName(source.entry), texture.name)}`;
        const shared = sharedSources.get(key);
        if (shared) texture.source = shared; else sharedSources.set(key, texture.source);
      });
    });
  });
}
export function clearModelCache(key?: string) { if (key) cache.delete(key); else { cache.clear(); sharedSources.clear(); } }
export function getModelCacheSize() { return cache.size; }

function collectStats(scene: THREE.Object3D, bytes: number): ModelStats {
  let vertices = 0, triangles = 0, meshes = 0, maxTexture = 0;
  const materials = new Set<THREE.Material>();
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    meshes += 1;
    const position = mesh.geometry.getAttribute("position");
    if (position) vertices += position.count;
    triangles += mesh.geometry.index ? mesh.geometry.index.count / 3 : (position?.count ?? 0) / 3;
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => {
      materials.add(material);
      Object.values(material as unknown as Record<string, unknown>).forEach((value) => {
        const texture = value as THREE.Texture;
        const image = texture?.isTexture ? texture.image as { width?: number; height?: number } | undefined : undefined;
        if (image?.width) maxTexture = Math.max(maxTexture, image.width, image.height ?? 0);
      });
    });
  });
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  const size = box.isEmpty() ? new THREE.Vector3() : box.getSize(new THREE.Vector3());
  const r = (v: number) => Math.round(v * 1000) / 1000;
  return { vertices, triangles: Math.round(triangles), meshes, materials: materials.size, maxTexture, bytes, size: [r(size.x), r(size.y), r(size.z)] };
}

/** Parses one model (cached). `bytes` = total file size for the stats panel. */
export function loadModel(source: ModelFileSource, bytes = 0): Promise<LoadedModel> {
  const cached = cache.get(source.key);
  if (cached) return cached;
  const promise = (async (): Promise<LoadedModel> => {
    const warnings: string[] = [];
    const missing = new Set<string>();
    const manager = new THREE.LoadingManager();
    let pending = 0;
    const settled = new Promise<void>((resolve) => {
      manager.onLoad = () => resolve();
      manager.onStart = () => { pending += 1; };
      window.setTimeout(resolve, 15_000); // never hang on a broken reference
    });
    manager.onError = (url) => { if (!/^(blob|data):/.test(url)) missing.add(baseName(url)); };
    const entryUrl = source.urlOf(source.entry);
    // object-URL entries (editor) get a virtual folder so relative references can still be matched by path
    const virtualBase = `editor-asset://model/${dirName(source.entry)}/`;
    const resourcePath = entryUrl.startsWith("blob:") ? virtualBase : `${dirName(entryUrl)}/`;
    const ownUrls = new Set(source.files.map((file) => source.urlOf(file)));
    manager.setURLModifier((url) => {
      if (url.startsWith("data:") || ownUrls.has(url)) return url;
      // blob URLs the loaders made themselves (FBX embedded textures, GLB images) end in a UUID
      if (url.startsWith("blob:") && /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(url)) return url;
      const match = matchReferencedFile(url, source.files, source.entry);
      if (match) return source.urlOf(match);
      missing.add(baseName(url));
      if (UNSUPPORTED_TEXTURE.test(url)) warnings.push(`지원하지 않는 텍스처 형식: ${baseName(url)}`);
      // never request a path that cannot exist (absolute / foreign paths): a neutral 1×1 placeholder instead
      return MISSING_TEXTURE;
    });
    const { TGALoader } = await import("three/examples/jsm/loaders/TGALoader.js");
    manager.addHandler(/\.tga$/i, new TGALoader(manager));
    let scene: THREE.Group;
    if (source.format === "fbx") {
      const { FBXLoader } = await import("three/examples/jsm/loaders/FBXLoader.js");
      const loader = new FBXLoader(manager);
      loader.setResourcePath(resourcePath);
      scene = await loader.loadAsync(entryUrl);
      if ((scene.animations?.length ?? 0) > 0) warnings.push("애니메이션은 지원하지 않습니다 (첫 자세로 표시).");
    } else {
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      const loader = new GLTFLoader(manager);
      loader.setResourcePath(resourcePath);
      const gltf = await loader.loadAsync(entryUrl);
      scene = gltf.scene;
      if (gltf.animations.length) warnings.push("애니메이션은 지원하지 않습니다 (첫 자세로 표시).");
    }
    scene.traverse((object) => {
      if ((object as THREE.SkinnedMesh).isSkinnedMesh) warnings.push(`스킨(뼈대) 메시 ${object.name || ""}: 정지 상태로만 표시됩니다.`);
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => {
        if (!material) return;
        const kind = material.type;
        if (!["MeshStandardMaterial", "MeshPhysicalMaterial", "MeshPhongMaterial", "MeshLambertMaterial", "MeshBasicMaterial", "MeshToonMaterial"].includes(kind)) {
          warnings.push(`재질 ${material.name || kind}: 지원하지 않는 재질 종류(${kind}) — 기본 재질로 표시될 수 있습니다.`);
        }
      });
    });
    shareImageSources(scene, source);
    // manual texture links (Inspector / Material): applied to every material of the model
    if (source.textures && Object.keys(source.textures).length) {
      const textureLoader = new THREE.TextureLoader(manager);
      const loaded = await Promise.all(Object.entries(source.textures).map(async ([slot, path]) => {
        if (!path) return null;
        try {
          const texture = await textureLoader.loadAsync(source.urlOf(path));
          texture.colorSpace = slot === "map" || slot === "emissiveMap" ? THREE.SRGBColorSpace : THREE.NoColorSpace;
          texture.flipY = source.format === "fbx";
          return [slot, texture] as const;
        } catch { missing.add(baseName(path)); return null; }
      }));
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => {
          const target = material as unknown as Record<string, unknown>;
          for (const entry of loaded) {
            if (!entry) continue;
            const [slot, texture] = entry;
            if (!(slot in target)) { warnings.push(`재질 ${material.name || material.type}: ${slot} 슬롯을 지원하지 않습니다.`); continue; }
            target[slot] = texture;
            if (slot === "emissiveMap" && "emissive" in target) (target.emissive as THREE.Color).set(0xffffff);
            material.needsUpdate = true;
          }
        });
      });
    }
    await settled;
    void pending;
    if (missing.size) warnings.push(`찾지 못한 참조 파일: ${[...missing].join(", ")}`);
    const stats = collectStats(scene, bytes);
    if (stats.triangles > MODEL_SIZE_WARN_TRIANGLES) warnings.push(`삼각형이 많습니다 (${stats.triangles.toLocaleString()}개) — 학교 PC에서 느려질 수 있습니다.`);
    if (stats.maxTexture > TEXTURE_SIZE_WARN) warnings.push(`텍스처가 큽니다 (${stats.maxTexture}px).`);
    const largest = Math.max(...stats.size);
    if (largest > 80) warnings.push(`원본 크기가 ${Math.round(largest)} 단위입니다 — cm 단위 FBX일 수 있습니다 (Import scale 0.01 = cm→m). 자동으로 바꾸지 않습니다.`);
    else if (largest > 0 && largest < 0.05) warnings.push(`원본 크기가 매우 작습니다 (${largest}) — Import scale을 키워야 할 수 있습니다.`);
    if (bytes > MODEL_SIZE_WARN_BYTES) warnings.push(`파일이 큽니다 (${(bytes / 1048576).toFixed(1)} MB).`);
    return { scene, stats, warnings: [...new Set(warnings)], missing: [...missing] };
  })();
  cache.set(source.key, promise);
  promise.catch(() => { if (cache.get(source.key) === promise) cache.delete(source.key); });
  return promise;
}

/**
 * One placement of a loaded model: `clone()` of the cached scene (shared geometry / materials) inside a wrapper
 * that applies the import transform. The wrapper's origin is the model's pivot (or its ground centre when aligned).
 */
export function instantiateModel(model: LoadedModel, transform: ImportTransform): THREE.Group {
  const wrapper = new THREE.Group();
  const inner = model.scene.clone(true);
  const corrector = new THREE.Group();
  if (transform.upAxis === "z") corrector.rotation.x = -Math.PI / 2;
  const rotation = new THREE.Group();
  rotation.rotation.set(...(transform.rotation.map((deg) => THREE.MathUtils.degToRad(deg)) as Vec3));
  rotation.scale.setScalar(transform.scale);
  corrector.add(inner);
  rotation.add(corrector);
  wrapper.add(rotation);
  if (transform.groundAlign || transform.center) {
    wrapper.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rotation);
    if (!box.isEmpty()) {
      if (transform.groundAlign) rotation.position.y -= box.min.y;
      if (transform.center) { rotation.position.x -= (box.min.x + box.max.x) / 2; rotation.position.z -= (box.min.z + box.max.z) / 2; }
    }
  }
  wrapper.userData.modelRoot = true;
  return wrapper;
}

/** World-axis size of an instance (for the inspector, collider generation and replacement fitting). */
export function measureObject(object: THREE.Object3D): { size: THREE.Vector3; center: THREE.Vector3; box: THREE.Box3 } {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  return { box, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()) };
}
