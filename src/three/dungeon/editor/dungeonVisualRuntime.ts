import * as THREE from "three";
import type { DungeonMapDefinition } from "../../../game/dungeon/dungeonTypes";
import type { GyeongseongEnvironment } from "../gyeongseong/GyeongseongEnvironment";
import { GYEONGSEONG_ROAD_TILE_SCALE, loadGyeongseongBuildingAssets, loadGyeongseongTileAssets } from "../gyeongseong/GyeongseongEnvironment";
import { BUILDING_MODELS, BUILDING_MODEL_IDS, CELL, type BuildingModelId, type RoadTileId } from "../gyeongseong/gyeongseongLayout";
import {
  BUILTIN_TILE_IDS, getDungeonEditorTarget, parseDungeonVisualOverride, type DungeonEditorAsset, type DungeonEditorObject, type DungeonEnvironmentSettings,
  type DungeonVisualOverride, type ModelReplacement, type RoomPresetId, type Vec3,
} from "./dungeonEditorData";
import { resolveDungeonScene, type ResolvedPlacement, type ResolvedScene, type SizeOf } from "./dungeonSceneResolver";
import { instantiateModel, loadModel, type LoadedModel } from "./modelLoader";
import { FireSmokeSystem, anchorPoint, applyTextureSky, createDecalMesh } from "./dungeonEffects";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Phase 9B / Hotfix 1 · applies a dungeon's editor data (dungeon.json) to its Gyeongseong street — used by the game
 * (DungeonScreen, the editable dungeons only: Floor 8), by Test Play and by the editor viewport (same code path).
 *
 * - environment: tints THIS environment's own lights / sky / fog / ground objects (every environment owns its copies,
 *   so other floors are never affected); "sunset" swaps this environment's sky dome material for a sunset gradient;
 * - streetMode "procedural": the planner's street is shown; model replacements swap its buildings' LODs; room presets
 *   are added per room (the Phase 9 behaviour);
 * - streetMode "data": the planner's street stays hidden and the WHOLE street is built from the resolved scene
 *   (dungeonSceneResolver: room presets with side rules, corridor presets, per-place overrides, suppression) —
 *   tiled floors as one InstancedMesh per mesh, distant LODs (asset.far) and cull distances for the rest.
 * Nothing here touches the room graph, cameras, monsters, events or combat. Missing / broken models are skipped
 * (logged), so a bad file can never stop the dungeon.
 */
/** `asset` null = a file of the dungeon itself (sky / decal textures) */
export type AssetUrl = (asset: DungeonEditorAsset | null, path: string) => string;
export type VisualSource = { data: DungeonVisualOverride; urlOf: AssetUrl; cacheTag: string };

/* ------------------------------------------------------------------ data source (server file / Test Play) */
let testPlaySource: VisualSource | null = null;
/** Test Play: the editor's in-memory data replaces the deployed file for this dungeon until cleared. */
export function setDungeonTestPlaySource(source: VisualSource | null) { testPlaySource = source; }
export function getDungeonTestPlaySource() { return testPlaySource; }

const serverCache = new Map<string, Promise<VisualSource | null>>();
/** The deployed `public/<folder>/dungeon.json` (null when absent / invalid — the original look stays). */
export function loadDeployedDungeonVisual(dungeonId: string, force = false): Promise<VisualSource | null> {
  const target = getDungeonEditorTarget(dungeonId);
  if (!target) return Promise.resolve(null);
  const cached = serverCache.get(dungeonId);
  if (cached && !force) return cached;
  const base = `${import.meta.env.BASE_URL}${target.folder}/`;
  const promise = fetch(`${base}dungeon.json`, { cache: "no-cache" })
    .then(async (response) => {
      if (!response.ok) return null;
      const parsed = parseDungeonVisualOverride(await response.json(), dungeonId);
      if (!parsed.ok) { console.warn("[DungeonEditor] dungeon.json ignored:", parsed.errors); return null; }
      return { data: parsed.data, urlOf: (asset: DungeonEditorAsset | null, path: string) => `${assetFolderUrl(asset) ?? base}${path}`, cacheTag: `server:${base}` };
    })
    .catch(() => null);
  serverCache.set(dungeonId, promise);
  return promise;
}

/** Phase 10: folder URL of an asset shared from another dungeon (`asset.library`), else null (own folder). */
export function assetFolderUrl(asset: Pick<DungeonEditorAsset, "library"> | null | undefined): string | null {
  if (!asset?.library) return null;
  const library = getDungeonEditorTarget(asset.library);
  return library ? `${import.meta.env.BASE_URL}${library.folder}/` : null;
}

/* ------------------------------------------------------------------ model access */
export function loadAssetModel(source: VisualSource, asset: DungeonEditorAsset, entry = asset.entry): Promise<LoadedModel> {
  const textureKey = JSON.stringify(asset.textures ?? {});
  return loadModel({
    key: `${source.cacheTag}|${asset.id}|${entry}|${textureKey}`,
    format: asset.format, entry, files: asset.files,
    urlOf: (path) => source.urlOf(asset, path), textures: entry === asset.entry ? asset.textures : undefined,
  }, asset.stats?.bytes ?? 0);
}

const builtinMaterials = new Map<string, THREE.Material>();
/** An existing street building (GSM2 mesh + texture, cached by the street) as a placeable object of height 1. */
export async function createBuiltinBuilding(model: BuildingModelId): Promise<THREE.Group> {
  const assets = await loadGyeongseongBuildingAssets(model);
  let material = builtinMaterials.get(model);
  if (!material) { material = new THREE.MeshLambertMaterial({ map: assets.texture }); builtinMaterials.set(model, material); }
  const group = new THREE.Group();
  group.add(new THREE.Mesh(assets.detailed, material));
  group.userData.modelRoot = true;
  return group;
}
/** An original road tile as an object: one tile = one 3 × 3 cell at scale 1 (top surface at y = 0). */
export async function createBuiltinTile(tile: RoadTileId): Promise<THREE.Group> {
  const { geometry } = await loadGyeongseongTileAssets(tile);
  let material = builtinMaterials.get(`tile:${tile}`);
  if (!material) { material = new THREE.MeshLambertMaterial({ vertexColors: true }); builtinMaterials.set(`tile:${tile}`, material); }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.scale.setScalar(GYEONGSEONG_ROAD_TILE_SCALE);
  const group = new THREE.Group();
  group.add(mesh);
  group.userData.modelRoot = true;
  return group;
}
export const isBuiltinRef = (ref: string) => ref.startsWith("builtin:") && (BUILDING_MODEL_IDS as readonly string[]).includes(ref.slice(8));
export const isBuiltinTileRef = (ref: string) => ref.startsWith("builtin:") && (BUILTIN_TILE_IDS as readonly string[]).includes(ref.slice(8));

/** One instance of an object's model (null when it cannot be loaded). `level` "far" = the asset's distant LOD. */
export async function createObjectModel(source: VisualSource, object: Pick<DungeonEditorObject, "asset">, level: "near" | "far" = "near"): Promise<THREE.Group | null> {
  try {
    if (isBuiltinRef(object.asset)) return await createBuiltinBuilding(object.asset.slice(8) as BuildingModelId);
    if (isBuiltinTileRef(object.asset)) return await createBuiltinTile(object.asset.slice(8) as RoadTileId);
    const asset = source.data.assets.find((candidate) => candidate.id === object.asset);
    if (!asset) return null;
    const entry = level === "far" && asset.far ? asset.far.entry : asset.entry;
    return instantiateModel(await loadAssetModel(source, asset, entry), asset.importTransform);
  } catch (error) {
    console.warn(`[DungeonEditor] model ${object.asset} failed`, error);
    return null;
  }
}

/** World size (object scale 1) of an asset reference, for the scene resolver's footprints. */
export function createSizeOf(data: DungeonVisualOverride): SizeOf {
  return (ref) => {
    if (isBuiltinRef(ref)) { const spec = BUILDING_MODELS[ref.slice(8) as BuildingModelId]; return [spec.width, 1, spec.depth]; }
    if (isBuiltinTileRef(ref)) return [CELL, 0.3, CELL];
    const asset = data.assets.find((candidate) => candidate.id === ref);
    const size = asset?.stats?.size;
    if (!asset || !size) return null;
    const t = asset.importTransform;
    const [x, y, z] = t.upAxis === "z" ? [size[0], size[2], size[1]] : size;
    const quarter = Math.round(((t.rotation[1] % 180) + 180) % 180 / 90) === 1;
    return [(quarter ? z : x) * t.scale, y * t.scale, (quarter ? x : z) * t.scale];
  };
}

export function applyObjectTransform(target: THREE.Object3D, object: Pick<DungeonEditorObject, "position" | "rotation" | "scale" | "visible">) {
  target.position.set(...object.position);
  target.rotation.set(object.rotation[0], object.rotation[1], object.rotation[2], "XYZ");
  target.scale.set(...object.scale);
  target.visible = object.visible;
}

/* ------------------------------------------------------------------ environment */
const SUNSET_FRAGMENT = `uniform vec3 top;
uniform vec3 mid;
uniform vec3 horizon;
uniform vec3 glow;
uniform vec3 sunDir;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.22, y));
  col = mix(col, top, smoothstep(0.18, 0.75, y));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += glow * (pow(s, 6.0) * 0.55 + pow(s, 64.0) * 0.9);
  col = mix(col, horizon * 0.92, smoothstep(0.0, -0.25, y));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
const sunVector = (settings: Pick<DungeonEnvironmentSettings, "sunAzimuth" | "sunElevation">) => {
  const az = THREE.MathUtils.degToRad(settings.sunAzimuth ?? 250), el = THREE.MathUtils.degToRad(settings.sunElevation ?? 60);
  // azimuth 0 = north (−Z), 90 = east (+X)
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
};

export function applyDungeonEnvironment(env: Pick<GyeongseongEnvironment, "lights" | "fog" | "background" | "root"> & Partial<Pick<GyeongseongEnvironment, "skyMesh" | "ground">>, settings: DungeonEnvironmentSettings, fileUrl?: (path: string) => string) {
  const { hemisphere, sun, sky } = env.lights;
  hemisphere.color.set(settings.ambientColor);
  hemisphere.groundColor.set(settings.ambientGroundColor);
  hemisphere.intensity = settings.ambientIntensity;
  sun.color.set(settings.sunColor);
  sun.intensity = settings.sunIntensity;
  if (settings.sunAzimuth !== undefined || settings.sunElevation !== undefined) sun.position.copy(sunVector(settings).multiplyScalar(100));
  (sky.uniforms.top.value as THREE.Color).set(settings.skyTop);
  (sky.uniforms.horizon.value as THREE.Color).set(settings.skyHorizon);
  const skyMesh = env.skyMesh;
  if (skyMesh) {
    let sunset = skyMesh.userData.sunsetMaterial as THREE.ShaderMaterial | undefined;
    if (settings.sky === "sunset") {
      if (!sunset) {
        sunset = new THREE.ShaderMaterial({
          side: THREE.BackSide, depthWrite: false, fog: false,
          uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() } },
          vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader: SUNSET_FRAGMENT,
        });
        sunset.userData.noToon = true;
        skyMesh.userData.sunsetMaterial = sunset;
        skyMesh.userData.originalMaterial = skyMesh.material;
      }
      (sunset.uniforms.top.value as THREE.Color).set(settings.skyTop);
      (sunset.uniforms.mid.value as THREE.Color).set(settings.skyMid ?? settings.skyTop);
      (sunset.uniforms.horizon.value as THREE.Color).set(settings.skyHorizon);
      (sunset.uniforms.glow.value as THREE.Color).set(settings.sunGlow ?? "#000000");
      (sunset.uniforms.sunDir.value as THREE.Vector3).copy(sunVector(settings));
      skyMesh.material = sunset;
    } else if (settings.sky === "texture" && fileUrl && applyTextureSky(skyMesh, settings, fileUrl)) {
      // Phase 10: panorama sky (Dungeon 9)
    } else if (skyMesh.userData.originalMaterial) skyMesh.material = skyMesh.userData.originalMaterial as THREE.Material;
    skyMesh.visible = settings.sky !== "none";
  } else sky.visible = settings.sky !== "none";
  if (env.ground && settings.groundColor) env.ground.material.color.set(settings.groundColor);
  env.fog.color.set(settings.fogColor);
  env.fog.near = settings.fogNear;
  env.fog.far = settings.fogFar;
  env.background.set(settings.sky === "sunset" || settings.sky === "texture" ? settings.fogColor : settings.skyHorizon);
}

/** Fits a replacement model into a planner building slot (normalised: height 1 / the old footprint at height 1). */
export function fitReplacement(instance: THREE.Group, model: BuildingModelId, fit: ModelReplacement["fit"]): { group: THREE.Group; ratio: number } {
  instance.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(instance);
  const size = box.getSize(new THREE.Vector3());
  const spec = BUILDING_MODELS[model];
  const scale = fit === "footprint"
    ? Math.min(spec.width / Math.max(size.x, 1e-6), spec.depth / Math.max(size.z, 1e-6))
    : 1 / Math.max(size.y, 1e-6);
  const group = new THREE.Group();
  instance.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  group.add(instance);
  group.scale.setScalar(scale);
  // how far the fitted footprint is from the old one (1 = same); > 1.25 / < 0.8 → the editor warns
  const ratio = Math.max((size.x * scale) / spec.width, (size.z * scale) / spec.depth);
  return { group, ratio };
}

/* ------------------------------------------------------------------ data street: one placement */
/** Tiling: one InstancedMesh per mesh of the model, covering size × step in the object's local XZ. */
function tileModel(model: THREE.Group, tiling: { size: [number, number]; step: [number, number] }, depthOverride?: number): THREE.Group {
  const [w, d0] = tiling.size; const d = depthOverride ?? d0;
  const [sx, sz] = tiling.step;
  const nx = Math.max(1, Math.round(w / sx)), nz = Math.max(1, Math.round(d / sz));
  const out = new THREE.Group();
  model.updateMatrixWorld(true);
  const offsets: THREE.Matrix4[] = [];
  for (let i = 0; i < nx; i += 1) for (let k = 0; k < nz; k += 1) offsets.push(new THREE.Matrix4().makeTranslation(-w / 2 + (i + 0.5) * (w / nx), 0, -d / 2 + (k + 0.5) * (d / nz)));
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    const instanced = new THREE.InstancedMesh(mesh.geometry, mesh.material, offsets.length);
    offsets.forEach((offset, index) => instanced.setMatrixAt(index, offset.clone().multiply(mesh.matrixWorld)));
    instanced.instanceMatrix.needsUpdate = true;
    instanced.computeBoundingSphere();
    instanced.userData.tiled = true;
    out.add(instanced);
  });
  out.userData.modelRoot = true;
  return out;
}

/**
 * Builds the THREE object of one resolved placement (frame group → object transform → model / LOD / tiling).
 * Returned group is positioned in world space; `userData.placementKey` / `editorObjectId` identify it.
 */
export async function createPlacementObject(source: VisualSource, placement: ResolvedPlacement): Promise<THREE.Group> {
  const { object } = placement;
  const frame = new THREE.Group();
  frame.position.set(...placement.frame.origin);
  frame.rotation.y = placement.frame.rotationY;
  frame.userData.placementKey = placement.key;
  frame.userData.editorObjectId = object.id;
  const asset = source.data.assets.find((candidate) => candidate.id === object.asset);
  let model: THREE.Object3D | null = null;
  if (object.tiling) {
    const near = await createObjectModel(source, object);
    if (near) model = tileModel(near, object.tiling, placement.tilingDepth);
  } else if (asset?.far) {
    const [near, far] = await Promise.all([createObjectModel(source, object), createObjectModel(source, object, "far")]);
    if (near) {
      const lod = new THREE.LOD();
      lod.addLevel(near, 0);
      // LOD distances are in world units against the object's world scale (the LOD sits inside the object transform)
      if (far) lod.addLevel(far, asset.far.distance);
      lod.userData.modelRoot = true;
      model = lod;
    }
  } else model = await createObjectModel(source, object);
  const holder = new THREE.Group();
  applyObjectTransform(holder, object);
  holder.visible = true;
  holder.userData.editorObjectId = object.id;
  holder.userData.placementKey = placement.key;
  if (asset?.cull) holder.userData.cull = asset.cull;
  if (model) holder.add(model);
  frame.add(holder);
  frame.userData.holder = holder;
  return frame;
}

/* ------------------------------------------------------------------ attach */
export type AttachedDungeonVisual = {
  /** room ids that received objects (diagnostics) */
  roomGroups: Map<string, THREE.Group>;
  /** data streets: the resolved scene and the created objects (key → frame group) */
  scene: ResolvedScene | null;
  objects: Map<string, THREE.Group>;
  ready: Promise<void>;
  /** Phase 10: decal / emitter diagnostics (ids of decals with no surface found: re-placement needed) */
  effects: { decals: number; emitters: number; unsnapped: string[]; system: FireSmokeSystem | null; batches: number };
  update: (camera: THREE.Camera) => void;
  dispose: () => void;
};

/**
 * Applies `source` to a created Gyeongseong environment of `map` (the VISUAL map the environment was built from).
 * `presetOfRoom` maps room ids to presets (DungeonEditorTarget.presetOfRoom). Returns a handle whose dispose()
 * removes everything it added and frees this renderer's copies of the shared geometries / materials.
 */
export function attachDungeonVisual(
  env: GyeongseongEnvironment, map: DungeonMapDefinition, source: VisualSource,
  presetOfRoom: (map: DungeonMapDefinition, roomId: string) => RoomPresetId,
  options: { skipPresets?: boolean } = {},
): AttachedDungeonVisual {
  let disposed = false;
  const added: THREE.Object3D[] = [];
  const roomGroups = new Map<string, THREE.Group>();
  const objects = new Map<string, THREE.Group>();
  applyDungeonEnvironment(env, source.data.environment, (path) => source.urlOf(null, path));
  const dataStreet = source.data.streetMode === "data";
  env.street.visible = !dataStreet;
  let scene: ResolvedScene | null = null;
  const culled: THREE.Object3D[] = [];

  const replacementsReady = dataStreet ? Promise.resolve() : env.ready.catch(() => undefined).then(async () => {
    for (const [model, replacement] of Object.entries(source.data.modelReplacements) as [BuildingModelId, ModelReplacement][]) {
      const asset = source.data.assets.find((candidate) => candidate.id === replacement.asset);
      if (!asset) continue;
      let loaded: LoadedModel;
      try { loaded = await loadAssetModel(source, asset); } catch (error) { console.warn(`[DungeonEditor] replacement ${asset.id} failed`, error); continue; }
      if (disposed) return;
      env.street.children.forEach((child) => {
        if (child.name !== `building:${model}` || !(child instanceof THREE.LOD)) return;
        const { group } = fitReplacement(instantiateModel(loaded, asset.importTransform), model, replacement.fit);
        if (child.scale.x < 0) group.scale.x *= -1; // the planner mirrors some façades: keep the import unmirrored
        group.userData.replacement = asset.id;
        child.levels.forEach((level) => child.remove(level.object));
        child.levels.length = 0;
        child.addLevel(group, 0);
        child.userData.replacedBy = asset.id;
      });
    }
  });

  const presetsReady = options.skipPresets ? Promise.resolve() : (async () => {
    scene = resolveDungeonScene(map, source.data, presetOfRoom, createSizeOf(source.data));
    const group = new THREE.Group();
    group.name = "editor-data-street";
    env.root.add(group);
    added.push(group);
    await Promise.all(scene.placements.filter((placement) => !placement.suppressed).map(async (placement) => {
      const object = await createPlacementObject(source, placement);
      if (disposed) return;
      group.add(object);
      objects.set(placement.key, object);
      if (placement.scope === "room") roomGroups.set(placement.scopeKey, roomGroups.get(placement.scopeKey) ?? group);
      if (object.userData.holder?.userData.cull) culled.push(object);
    }));
  })();

  // Phase 10: crack decals + fire / smoke emitters on the placed objects (data streets)
  const effects: AttachedDungeonVisual["effects"] = { decals: 0, emitters: 0, unsnapped: [], system: null, batches: 0 };
  const decalMaterials = new Map<string, THREE.Material>();
  const decalMeshes: THREE.Mesh[] = [];
  const effectsReady = presetsReady.then(() => {
    if (disposed || !scene) return;
    const decals = source.data.decals ?? [];
    const emitters = source.data.emitters ?? [];
    if (!decals.length && !emitters.length) return;
    const placementsOf = (objectId: string, place?: string) => scene!.placements.filter((placement) => !placement.suppressed && placement.object.id === objectId && (!place || placement.scopeKey === place));
    for (const decal of decals) {
      for (const placement of placementsOf(decal.objectId, decal.place)) {
        const frame = objects.get(placement.key);
        const holder = frame?.userData.holder as THREE.Object3D | undefined;
        if (!frame || !holder) continue;
        const created = createDecalMesh(decal, { frame, holder }, (path) => source.urlOf(null, path), decalMaterials);
        decalMeshes.push(created.mesh);
        effects.decals += 1;
        if (!created.mesh.userData.decalSnapped && !effects.unsnapped.includes(decal.id)) effects.unsnapped.push(decal.id);
      }
    }
    if (emitters.some((emitter) => emitter.enabled)) {
      const system = new FireSmokeSystem();
      env.root.add(system.object);
      added.push(system.object);
      for (const emitter of emitters) {
        for (const placement of placementsOf(emitter.objectId, emitter.place)) {
          const frame = objects.get(placement.key);
          const holder = frame?.userData.holder as THREE.Object3D | undefined;
          if (!frame || !holder) continue;
          frame.updateMatrixWorld(true);
          system.emitters.push({ emitter, position: anchorPoint(holder, emitter.position).applyMatrix4(frame.matrixWorld), fireCarry: 0, smokeCarry: 0 });
          effects.emitters += 1;
        }
      }
      effects.system = system;
    }
    // Phase 10 hotfix (stutter): the game never moves placed objects, so the decals are baked into ONE mesh per
    // material (texture / opacity / glow): ~90 decal draw calls → a handful. Unsnapped decals stay hidden (left out).
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const mesh of decalMeshes) {
      mesh.updateMatrixWorld(true);
      if (mesh.userData.decalSnapped !== false) {
        const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        const list = groups.get(mesh.material as THREE.Material) ?? [];
        list.push(geometry);
        groups.set(mesh.material as THREE.Material, list);
      }
      mesh.removeFromParent();
    }
    decalMeshes.length = 0;
    for (const [material, geometries] of groups) {
      const merged = mergeGeometries(geometries, false);
      geometries.forEach((geometry) => geometry.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, material);
      mesh.renderOrder = 2;
      mesh.userData.noToon = true;
      mesh.userData.decalBatch = true;
      env.root.add(mesh);
      added.push(mesh);
      effects.batches += 1;
    }
    if (effects.unsnapped.length) console.warn("[DungeonEditor] decals without a surface (model replaced?) — re-place them:", effects.unsnapped);
  });

  // Phase 10 hotfix (stutter): distance culling of the (static) objects every 6th frame from cached positions
  const culledPositions = new Map<THREE.Object3D, THREE.Vector3>();
  let cullFrame = 0;
  return {
    roomGroups,
    get scene() { return scene; },
    objects,
    effects,
    ready: Promise.all([replacementsReady, presetsReady, effectsReady]).then(() => undefined),
    update: (camera) => {
      cullFrame += 1;
      if (cullFrame % 6 === 1) {
        for (const object of culled) {
          let at = culledPositions.get(object);
          if (!at) { at = object.getWorldPosition(new THREE.Vector3()); culledPositions.set(object, at); }
          object.visible = at.distanceTo(camera.position) < (object.userData.holder.userData.cull as number);
        }
      }
      effects.system?.update(camera, performance.now());
    },
    dispose: () => {
      disposed = true;
      effects.system?.dispose();
      effects.system = null;
      decalMaterials.forEach((material) => material.dispose());
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const collect = (root: THREE.Object3D) => root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) (mesh as unknown as THREE.InstancedMesh).dispose();
        if (!mesh.isMesh) return;
        geometries.add(mesh.geometry);
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => materials.add(material));
      });
      added.forEach((object) => { collect(object); object.removeFromParent(); });
      env.street.children.forEach((child) => { if (child.userData.replacedBy) collect(child); });
      // GPU copies of this renderer only (the parsed CPU data stays cached for the next entry)
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
    },
  };
}

/** Game entry point: the deployed data (or the editor's Test Play data) of an editable dungeon. */
export async function attachDeployedDungeonVisual(env: GyeongseongEnvironment, map: DungeonMapDefinition, dungeonId: string): Promise<AttachedDungeonVisual | null> {
  const target = getDungeonEditorTarget(dungeonId);
  if (!target) return null;
  const test = testPlaySource?.data.dungeonId === dungeonId ? testPlaySource : null;
  const source = test ?? await loadDeployedDungeonVisual(dungeonId);
  if (!source) { env.street.visible = true; return null; }
  const attached = attachDungeonVisual(env, map, source, target.presetOfRoom);
  // automation / support hook (read-only summary of what this entry built; no player data)
  void attached.ready.then(() => {
    (globalThis as { __aaDungeonVisual?: unknown }).__aaDungeonVisual = {
      dungeonId, streetMode: source.data.streetMode, test: Boolean(test), keys: [...attached.objects.keys()],
      assetsOf: Object.fromEntries([...attached.objects].map(([key, object]) => [key, object.userData.holder?.children.filter((child: THREE.Object3D) => !child.userData.colliderHelper).length ?? 0])),
      positions: Object.fromEntries([...attached.objects].map(([key, object]) => [key, object.userData.holder ? object.userData.holder.getWorldPosition(new THREE.Vector3()).toArray().map((v: number) => Math.round(v * 100) / 100) : null])),
      suppressed: attached.scene?.placements.filter((placement) => placement.suppressed).map((placement) => `${placement.key}:${placement.suppressed}`) ?? [],
      objectAssets: Object.fromEntries((attached.scene?.placements ?? []).filter((placement) => !placement.suppressed).map((placement) => [placement.key, placement.object.asset])),
      streetVisible: env.street.visible,
      decals: attached.effects.decals, emitters: attached.effects.emitters, unsnappedDecals: attached.effects.unsnapped,
      sky: source.data.environment.sky,
    };
  });
  return attached;
}

export type { Vec3 };
