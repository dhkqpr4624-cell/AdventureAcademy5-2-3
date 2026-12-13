import * as THREE from "three";
import type { DungeonMapDefinition } from "../../../game/dungeon/dungeonTypes";
import type { GyeongseongEnvironment } from "../gyeongseong/GyeongseongEnvironment";
import { loadGyeongseongBuildingAssets } from "../gyeongseong/GyeongseongEnvironment";
import { BUILDING_MODELS, BUILDING_MODEL_IDS, GROUND_Y, type BuildingModelId } from "../gyeongseong/gyeongseongLayout";
import {
  getDungeonEditorTarget, parseDungeonVisualOverride, type DungeonEditorAsset, type DungeonEditorObject, type DungeonEnvironmentSettings,
  type DungeonPresetId, type DungeonVisualOverride, type ModelReplacement,
} from "./dungeonEditorData";
import { instantiateModel, loadModel, type LoadedModel } from "./modelLoader";

/**
 * Phase 9B · applies a dungeon's editor data (dungeon.json) to its Gyeongseong street — used by the game
 * (DungeonScreen, the editable dungeons only: Floor 8) and by the editor viewport / Test Play.
 *
 * - environment: tints THIS environment's own lights / sky / fog objects (every environment owns its copies, so
 *   other floors are never affected);
 * - model replacements: the planner's building LODs of the replaced model get the imported model as their only
 *   level, fitted to the old model's height or footprint (position / rotation / size of every placement kept);
 * - presets: every generated room gets its preset's objects (room-local transforms) under one group per room.
 * Nothing here touches the room graph, cameras, monsters, events or combat. Missing / broken models are skipped
 * (logged), so a bad file can never stop the dungeon.
 */
export type AssetUrl = (asset: DungeonEditorAsset, path: string) => string;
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
      return { data: parsed.data, urlOf: (_asset: DungeonEditorAsset, path: string) => `${base}${path}`, cacheTag: `server:${base}` };
    })
    .catch(() => null);
  serverCache.set(dungeonId, promise);
  return promise;
}

/* ------------------------------------------------------------------ model access */
export function loadAssetModel(source: VisualSource, asset: DungeonEditorAsset): Promise<LoadedModel> {
  const textureKey = JSON.stringify(asset.textures ?? {});
  return loadModel({
    key: `${source.cacheTag}|${asset.id}|${asset.entry}|${textureKey}`,
    format: asset.format, entry: asset.entry, files: asset.files,
    urlOf: (path) => source.urlOf(asset, path), textures: asset.textures,
  }, asset.stats?.bytes ?? 0);
}

const builtinMaterials = new Map<BuildingModelId, THREE.MeshLambertMaterial>();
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
export const isBuiltinRef = (ref: string) => ref.startsWith("builtin:") && (BUILDING_MODEL_IDS as readonly string[]).includes(ref.slice(8));

/** One instance of an object's model (null when it cannot be loaded). */
export async function createObjectModel(source: VisualSource, object: Pick<DungeonEditorObject, "asset">): Promise<THREE.Group | null> {
  try {
    if (isBuiltinRef(object.asset)) return await createBuiltinBuilding(object.asset.slice(8) as BuildingModelId);
    const asset = source.data.assets.find((candidate) => candidate.id === object.asset);
    if (!asset) return null;
    return instantiateModel(await loadAssetModel(source, asset), asset.importTransform);
  } catch (error) {
    console.warn(`[DungeonEditor] model ${object.asset} failed`, error);
    return null;
  }
}

export function applyObjectTransform(target: THREE.Object3D, object: Pick<DungeonEditorObject, "position" | "rotation" | "scale" | "visible">) {
  target.position.set(...object.position);
  target.rotation.set(object.rotation[0], object.rotation[1], object.rotation[2], "XYZ");
  target.scale.set(...object.scale);
  target.visible = object.visible;
}

/* ------------------------------------------------------------------ environment */
export function applyDungeonEnvironment(env: Pick<GyeongseongEnvironment, "lights" | "fog" | "background" | "root">, settings: DungeonEnvironmentSettings) {
  const { hemisphere, sun, sky } = env.lights;
  hemisphere.color.set(settings.ambientColor);
  hemisphere.groundColor.set(settings.ambientGroundColor);
  hemisphere.intensity = settings.ambientIntensity;
  sun.color.set(settings.sunColor);
  sun.intensity = settings.sunIntensity;
  (sky.uniforms.top.value as THREE.Color).set(settings.skyTop);
  (sky.uniforms.horizon.value as THREE.Color).set(settings.skyHorizon);
  sky.visible = settings.sky !== "none";
  env.fog.color.set(settings.fogColor);
  env.fog.near = settings.fogNear;
  env.fog.far = settings.fogFar;
  env.background.set(settings.skyHorizon);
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

/* ------------------------------------------------------------------ attach */
export type AttachedDungeonVisual = {
  /** room id → its preset group (world position = room centre on the ground) */
  roomGroups: Map<string, THREE.Group>;
  ready: Promise<void>;
  dispose: () => void;
};

/**
 * Applies `source` to a created Gyeongseong environment of `map` (the VISUAL map the environment was built from).
 * `presetOfRoom` maps room ids to presets (DungeonEditorTarget.presetOfRoom). Returns a handle whose dispose()
 * removes everything it added and frees this renderer's copies of the shared geometries / materials.
 */
export function attachDungeonVisual(
  env: GyeongseongEnvironment, map: DungeonMapDefinition, source: VisualSource,
  presetOfRoom: (map: DungeonMapDefinition, roomId: string) => DungeonPresetId,
  options: { skipPresets?: boolean; onObject?: (roomId: string, object: DungeonEditorObject, instance: THREE.Object3D) => void } = {},
): AttachedDungeonVisual {
  let disposed = false;
  const added: THREE.Object3D[] = [];
  const roomGroups = new Map<string, THREE.Group>();
  applyDungeonEnvironment(env, source.data.environment);

  const replacementsReady = env.ready.catch(() => undefined).then(async () => {
    for (const [model, replacement] of Object.entries(source.data.modelReplacements) as [BuildingModelId, ModelReplacement][]) {
      const asset = source.data.assets.find((candidate) => candidate.id === replacement.asset);
      if (!asset) continue;
      let loaded: LoadedModel;
      try { loaded = await loadAssetModel(source, asset); } catch (error) { console.warn(`[DungeonEditor] replacement ${asset.id} failed`, error); continue; }
      if (disposed) return;
      env.root.children.forEach((child) => {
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
    const jobs: Promise<void>[] = [];
    for (const room of map.rooms) {
      const objects = source.data.presets[presetOfRoom(map, room.id)] ?? [];
      const group = new THREE.Group();
      group.name = `editor-preset:${room.id}`;
      group.position.set(room.position.x, GROUND_Y, room.position.z);
      env.root.add(group);
      added.push(group);
      roomGroups.set(room.id, group);
      for (const object of objects) {
        if (!object.visible) continue;
        jobs.push(createObjectModel(source, object).then((instance) => {
          if (!instance || disposed) return;
          applyObjectTransform(instance, object);
          instance.name = `editor-object:${object.id}`;
          instance.userData.editorObjectId = object.id;
          group.add(instance);
          options.onObject?.(room.id, object, instance);
        }));
      }
    }
    await Promise.all(jobs);
  })();

  return {
    roomGroups,
    ready: Promise.all([replacementsReady, presetsReady]).then(() => undefined),
    dispose: () => {
      disposed = true;
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const collect = (root: THREE.Object3D) => root.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        geometries.add(mesh.geometry);
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => materials.add(material));
      });
      added.forEach((object) => { collect(object); object.removeFromParent(); });
      env.root.children.forEach((child) => { if (child.userData.replacedBy) collect(child); });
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
  if (!source) return null;
  return attachDungeonVisual(env, map, source, target.presetOfRoom);
}
