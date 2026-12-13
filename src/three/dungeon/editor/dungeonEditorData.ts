import type { DungeonMapDefinition } from "../../../game/dungeon/dungeonTypes";
import { findCartRoomId } from "../../../game/chapter3/unit3Floor1";
import { UNIT3_FLOOR8_ID, UNIT3_FLOOR8_STORY_ROOM_IDS } from "../../../game/chapter3/unit3Floor8";
import { BUILDING_MODEL_IDS, type BuildingModelId } from "../gyeongseong/gyeongseongLayout";

/**
 * Phase 9B · Reusable 3D Dungeon Editor — data model (three-free, shared by the game and the editor).
 *
 * The Unit 3 dungeons are PROCEDURAL: every run generates a new room graph (seeded) and the Gyeongseong layout
 * planner places the buildings / road tiles from it. So the editor does not freeze a map. It edits, per dungeon:
 *   - room-type visual PRESETS: objects placed in a room's LOCAL frame (origin = room centre on the ground,
 *     axes = world axes, 1 unit = 1 world unit; a room plaza is 24 × 24). Every generated room of that type gets
 *     the preset's objects, so the generator, room graph, events and combat stay untouched;
 *   - MODEL REPLACEMENTS of the generated street buildings (e.g. every "gs-hanok" of this dungeon → an imported
 *     model), this dungeon only — the shared model files are never changed;
 *   - ENVIRONMENT (sky / light / fog) of this dungeon only.
 * Room ids, connections, required fights, event order, quest flags, the final-room gate and every combat / reward
 * rule are not part of the data (read-only in the editor).
 *
 * Saved as `dungeon.json` (schema 1) under the dungeon's folder in `public/` together with its imported model
 * files; the game loads it at dungeon entry (missing file = the original look). Paths in the file are relative to
 * that folder (never object URLs), so the Vite base path / GitHub Pages sub-path is applied at load time.
 */
export const DUNGEON_EDITOR_SCHEMA_VERSION = 1 as const;

export type Vec3 = [number, number, number];
export type EditorCategory = "building" | "ground" | "road" | "prop" | "environment";
export const EDITOR_CATEGORIES: readonly EditorCategory[] = ["building", "ground", "road", "prop", "environment"];
export type ModelFormat = "glb" | "gltf" | "fbx";
export type UpAxis = "y" | "z";

export type ImportTransform = {
  /** uniform import scale (source units → world units) */
  scale: number;
  /** rotation correction in DEGREES (applied after the up-axis fix) */
  rotation: Vec3;
  /** Blender-style Z-up sources are rotated −90° about X */
  upAxis: UpAxis;
  /** move the model so its lowest point sits on y = 0 */
  groundAlign: boolean;
  /** move the model so its bounding-box centre is on x = z = 0 */
  center: boolean;
};
export const DEFAULT_IMPORT_TRANSFORM: ImportTransform = { scale: 1, rotation: [0, 0, 0], upAxis: "y", groundAlign: true, center: false };

export type TextureSlot = "map" | "normalMap" | "roughnessMap" | "metalnessMap" | "emissiveMap" | "aoMap";
export const TEXTURE_SLOTS: readonly TextureSlot[] = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap"];

export type DungeonEditorAsset = {
  id: string;
  name: string;
  category: EditorCategory;
  format: ModelFormat;
  /** model file, relative to the dungeon folder: "models/<id>/<path inside the import>" */
  entry: string;
  /** every file of the model (model, .bin, textures), relative to the dungeon folder */
  files: string[];
  importTransform: ImportTransform;
  /** manual texture links (relative file paths), applied to every material of the model */
  textures?: Partial<Record<TextureSlot, string>>;
  stats?: { vertices: number; triangles: number; bytes: number; maxTexture: number; size: Vec3 };
};

export type ColliderSettings = { enabled: boolean; center: Vec3; size: Vec3 };
export type DungeonEditorObject = {
  id: string;
  name: string;
  category: EditorCategory;
  /** imported asset id, or `builtin:<gs model id>` for the existing street buildings */
  asset: string;
  /** preset-local position (room centre on the ground = 0,0,0) */
  position: Vec3;
  /** radians (the engine's rule; the inspector shows degrees) */
  rotation: Vec3;
  scale: Vec3;
  visible: boolean;
  locked: boolean;
  /** box collider in the object's local frame (before its scale); null → none */
  collider: ColliderSettings;
};

export type DungeonPresetId = "start" | "rescue" | "event" | "final" | "combat" | "elite" | "empty";
export const DUNGEON_PRESET_IDS: readonly DungeonPresetId[] = ["start", "rescue", "event", "final", "combat", "elite", "empty"];
export const DUNGEON_PRESET_LABELS: Record<DungeonPresetId, string> = {
  start: "시작방", rescue: "필수 중간 이벤트 방", event: "스토리 이벤트 방 (3개)", final: "마지막 방",
  combat: "일반 전투 방", elite: "정예 전투 방", empty: "빈 방",
};
export type ModelReplacement = {
  asset: string;
  /** "height": scale the new model to the old model's height; "footprint": fit it inside the old footprint */
  fit: "height" | "footprint";
  /** collider of the generated building: keep the planner's footprint or regenerate it from the new model */
  collider: "keep" | "regenerate";
};
export type DungeonEnvironmentSettings = {
  skyTop: string; skyHorizon: string;
  ambientColor: string; ambientGroundColor: string; ambientIntensity: number;
  sunColor: string; sunIntensity: number;
  fogColor: string; fogNear: number; fogFar: number;
  /** existing sky: the procedural Gyeongseong gradient sky, or none (background colour only) */
  sky: "gyeongseong" | "none";
};

export type DungeonVisualOverride = {
  schemaVersion: typeof DUNGEON_EDITOR_SCHEMA_VERSION;
  dungeonId: string;
  assets: DungeonEditorAsset[];
  presets: Record<DungeonPresetId, DungeonEditorObject[]>;
  modelReplacements: Partial<Record<BuildingModelId, ModelReplacement>>;
  environment: DungeonEnvironmentSettings;
};

/* ------------------------------------------------------------------ editable dungeons (registry) */
export type DungeonEditorTarget = {
  dungeonId: string;
  floorId: string;
  label: string;
  /** folder under public/ (no leading slash) */
  folder: string;
  /** room id → preset of a PREPARED (logical) map of this dungeon */
  presetOfRoom: (map: DungeonMapDefinition, roomId: string) => DungeonPresetId;
};
export const DUNGEON_EDITOR_FOLDER_ROOT = "assets/chapter3/editor/dungeons";
const floor8Preset = (map: DungeonMapDefinition, roomId: string): DungeonPresetId => {
  const room = map.rooms.find((candidate) => candidate.id === roomId);
  if (!room) return "empty";
  if (room.id === map.startRoomId) return "start";
  if (room.isFinalQuestRoom) return "final";
  if (room.id === findCartRoomId(map)) return "rescue";
  if ((UNIT3_FLOOR8_STORY_ROOM_IDS as readonly string[]).includes(room.id)) return "event";
  if (room.type === "elite") return "elite";
  if (room.type === "combat") return "combat";
  return "empty";
};
/** Floor 8 first; later dungeons (Floor 9, …) are one entry each — Floors 1–7 are not editable in this phase. */
export const DUNGEON_EDITOR_TARGETS: readonly DungeonEditorTarget[] = [
  { dungeonId: UNIT3_FLOOR8_ID, floorId: UNIT3_FLOOR8_ID, label: "던전 8층 · 대한민국 정부 수립 과정", folder: `${DUNGEON_EDITOR_FOLDER_ROOT}/${UNIT3_FLOOR8_ID}`, presetOfRoom: floor8Preset },
];
export const getDungeonEditorTarget = (dungeonId: string) => DUNGEON_EDITOR_TARGETS.find((target) => target.dungeonId === dungeonId) ?? null;
/** Path of the data file inside the repository (`public/…`). */
export const dungeonDataRepoPath = (target: DungeonEditorTarget) => `public/${target.folder}/dungeon.json`;

/* ------------------------------------------------------------------ defaults / validation */
export function createEmptyPresets(): Record<DungeonPresetId, DungeonEditorObject[]> {
  return Object.fromEntries(DUNGEON_PRESET_IDS.map((id) => [id, []])) as unknown as Record<DungeonPresetId, DungeonEditorObject[]>;
}
export function createDefaultOverride(dungeonId: string, environment: Omit<DungeonEnvironmentSettings, "sky">): DungeonVisualOverride {
  return { schemaVersion: DUNGEON_EDITOR_SCHEMA_VERSION, dungeonId, assets: [], presets: createEmptyPresets(), modelReplacements: {}, environment: { ...environment, sky: "gyeongseong" } };
}

const isVec3 = (value: unknown): value is Vec3 => Array.isArray(value) && value.length === 3 && value.every((v) => typeof v === "number" && Number.isFinite(v));
const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
/** Safe relative path: no scheme, no absolute / parent segments, no object URLs. */
export function isSafeRelativePath(path: unknown): path is string {
  return typeof path === "string" && path.length > 0 && path.length < 400 && !/^[a-z][a-z0-9+.-]*:/i.test(path) && !path.startsWith("/")
    && !path.split("/").some((part) => part === ".." || part === "" || part === ".") && !/[\\<>|"?*]/.test(path);
}

/**
 * Parses / checks a dungeon.json (from the server, a backup ZIP or IndexedDB). Returns the data with unknown
 * fields dropped, or the list of problems. Unsafe paths (object URLs, absolute paths) are rejected.
 */
export function parseDungeonVisualOverride(raw: unknown, expectedDungeonId?: string): { ok: true; data: DungeonVisualOverride } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const obj = raw as Partial<DungeonVisualOverride> | null;
  if (!obj || typeof obj !== "object") return { ok: false, errors: ["JSON 객체가 아닙니다."] };
  if (obj.schemaVersion !== DUNGEON_EDITOR_SCHEMA_VERSION) errors.push(`지원하지 않는 schemaVersion: ${String(obj.schemaVersion)}`);
  if (typeof obj.dungeonId !== "string") errors.push("dungeonId가 없습니다.");
  else if (expectedDungeonId && obj.dungeonId !== expectedDungeonId) errors.push(`다른 던전의 데이터입니다 (${obj.dungeonId}).`);
  const assets: DungeonEditorAsset[] = [];
  for (const asset of Array.isArray(obj.assets) ? obj.assets : []) {
    if (!asset || typeof asset.id !== "string" || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(asset.id)) { errors.push(`잘못된 에셋 id: ${String(asset?.id)}`); continue; }
    if (!isSafeRelativePath(asset.entry) || !Array.isArray(asset.files) || !asset.files.every(isSafeRelativePath)) { errors.push(`${asset.id}: 파일 경로가 올바르지 않습니다.`); continue; }
    if (!["glb", "gltf", "fbx"].includes(asset.format)) { errors.push(`${asset.id}: 지원하지 않는 형식 ${asset.format}`); continue; }
    const t = asset.importTransform ?? DEFAULT_IMPORT_TRANSFORM;
    const textures = Object.fromEntries(Object.entries(asset.textures ?? {}).filter(([slot, path]) => (TEXTURE_SLOTS as readonly string[]).includes(slot) && isSafeRelativePath(path)));
    assets.push({
      id: asset.id, name: String(asset.name ?? asset.id), category: EDITOR_CATEGORIES.includes(asset.category) ? asset.category : "prop", format: asset.format,
      entry: asset.entry, files: [...asset.files],
      importTransform: {
        scale: Number.isFinite(t.scale) && t.scale > 0 ? t.scale : 1, rotation: isVec3(t.rotation) ? t.rotation : [0, 0, 0],
        upAxis: t.upAxis === "z" ? "z" : "y", groundAlign: t.groundAlign !== false, center: Boolean(t.center),
      },
      textures, stats: asset.stats,
    });
  }
  const assetIds = new Set(assets.map((asset) => asset.id));
  const validAssetRef = (ref: unknown) => typeof ref === "string" && (assetIds.has(ref) || (ref.startsWith("builtin:") && (BUILDING_MODEL_IDS as readonly string[]).includes(ref.slice(8))));
  const presets = createEmptyPresets();
  const seenIds = new Set<string>();
  for (const presetId of DUNGEON_PRESET_IDS) {
    for (const object of (obj.presets?.[presetId] ?? []) as DungeonEditorObject[]) {
      if (!object || typeof object.id !== "string" || seenIds.has(object.id)) { errors.push(`${presetId}: 오브젝트 id가 없거나 중복됩니다.`); continue; }
      if (!validAssetRef(object.asset)) { errors.push(`${object.id}: 모델 참조 ${String(object.asset)}를 찾을 수 없습니다.`); continue; }
      if (!isVec3(object.position) || !isVec3(object.rotation) || !isVec3(object.scale)) { errors.push(`${object.id}: 위치 / 회전 / 크기 값이 올바르지 않습니다.`); continue; }
      seenIds.add(object.id);
      const collider = object.collider ?? { enabled: false, center: [0, 0, 0], size: [1, 1, 1] };
      presets[presetId].push({
        id: object.id, name: String(object.name ?? object.id), category: EDITOR_CATEGORIES.includes(object.category) ? object.category : "prop", asset: object.asset,
        position: object.position, rotation: object.rotation, scale: object.scale, visible: object.visible !== false, locked: Boolean(object.locked),
        collider: { enabled: Boolean(collider.enabled), center: isVec3(collider.center) ? collider.center : [0, 0, 0], size: isVec3(collider.size) ? collider.size.map((v) => Math.max(0.01, Math.abs(v))) as Vec3 : [1, 1, 1] },
      });
    }
  }
  const modelReplacements: DungeonVisualOverride["modelReplacements"] = {};
  for (const [model, replacement] of Object.entries(obj.modelReplacements ?? {})) {
    if (!(BUILDING_MODEL_IDS as readonly string[]).includes(model) || !replacement || !assetIds.has(replacement.asset)) { errors.push(`교체 모델 ${model}: 참조가 올바르지 않습니다.`); continue; }
    modelReplacements[model as BuildingModelId] = { asset: replacement.asset, fit: replacement.fit === "footprint" ? "footprint" : "height", collider: replacement.collider === "regenerate" ? "regenerate" : "keep" };
  }
  const env = obj.environment as Partial<DungeonEnvironmentSettings> | undefined;
  const num = (value: unknown, fallback: number, min: number, max: number) => typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  if (!env || ![env.skyTop, env.skyHorizon, env.ambientColor, env.ambientGroundColor, env.sunColor, env.fogColor].every(isColor)) errors.push("environment 색상 값이 올바르지 않습니다.");
  if (errors.length) return { ok: false, errors };
  const environment: DungeonEnvironmentSettings = {
    skyTop: env!.skyTop!, skyHorizon: env!.skyHorizon!, ambientColor: env!.ambientColor!, ambientGroundColor: env!.ambientGroundColor!,
    ambientIntensity: num(env!.ambientIntensity, 2.1, 0, 10), sunColor: env!.sunColor!, sunIntensity: num(env!.sunIntensity, 1.6, 0, 10),
    fogColor: env!.fogColor!, fogNear: num(env!.fogNear, 55, 0, 1000), fogFar: num(env!.fogFar, 190, 1, 2000), sky: env!.sky === "none" ? "none" : "gyeongseong",
  };
  if (environment.fogFar <= environment.fogNear) environment.fogFar = environment.fogNear + 1;
  return { ok: true, data: { schemaVersion: DUNGEON_EDITOR_SCHEMA_VERSION, dungeonId: obj.dungeonId!, assets, presets, modelReplacements, environment } };
}

/** Stable JSON text (2-space, sorted object order as built) for export. */
export function serializeDungeonVisualOverride(data: DungeonVisualOverride): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** Degrees ↔ radians for the inspector (data keeps radians, the engine's rule). */
export const toDegrees = (radians: number) => Math.round((radians * 180) / Math.PI * 1000) / 1000;
export const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
