import type { DungeonMapDefinition } from "../../../game/dungeon/dungeonTypes";
import { findCartRoomId } from "../../../game/chapter3/unit3Floor1";
import { UNIT3_FLOOR8_ID, UNIT3_FLOOR8_STORY_ROOM_IDS } from "../../../game/chapter3/unit3Floor8";
import { UNIT3_FLOOR9_ID, UNIT3_FLOOR9_STORY_ROOM_IDS } from "../../../game/chapter3/unit3Floor9";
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
export const DUNGEON_EDITOR_SCHEMA_VERSION = 2 as const;
/**
 * Phase 9 Hotfix 1 (schema 2):
 * - `streetMode`: "procedural" = the original street (planner buildings + road tiles, optional model replacements);
 *   "data" = the WHOLE street is editor data: room presets + the "street" preset (every corridor) — the planner's
 *   buildings / tiles are not used, so every visible object (buildings, floors, curbs, lamps, props) is selectable,
 *   movable, replaceable and deletable, and the same data is rendered by the editor, Test Play and the game;
 * - side rules: room-preset objects can belong to one side of the room (shown when that side is closed / open) or a
 *   corner (shown when both of its sides are closed), so one preset fits every layout preset / rotation;
 * - street preset: objects in the corridor's own frame (+Z along the street, 0 = its middle), optionally repeated
 *   every N units or stretched (floor tiling) over the corridor length;
 * - tiling: an object can be a grid of its model (floors, pavement, curbs);
 * - instance overrides: per room id ("room-…", stable across seeds and layouts) or per corridor ("a|b"), hide / move /
 *   replace preset objects or add objects to that one place only;
 * - automatic suppression at build time (same in editor and game): a building whose footprint would cover a street
 *   or a room of the generated layout is not placed, and of two overlapping buildings only one is kept.
 * Schema 1 files are migrated on load (streetMode "procedural", nothing else changes).
 */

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
  /** optional distant level of detail (a simplified model file of the same asset, in `files`) */
  far?: { entry: string; distance: number };
  /** not drawn beyond this distance (world units); absent = always */
  cull?: number;
  /**
   * Phase 10: the asset's files live in ANOTHER editable dungeon's folder (its dungeon id) — shared by reference,
   * never copied (Dungeon 9 uses the Dungeon 8 models this way). Export never includes those files.
   */
  library?: string;
};

export type ColliderSettings = { enabled: boolean; center: Vec3; size: Vec3 };
export type RoomSide = "n" | "e" | "s" | "w";
export type RoomCorner = "ne" | "nw" | "se" | "sw";
export const ROOM_SIDES: readonly RoomSide[] = ["n", "e", "s", "w"];
export const ROOM_CORNERS: readonly RoomCorner[] = ["ne", "nw", "se", "sw"];
/** when a room-preset object is shown: always / its side is closed (façade) / its side is open (street entrance) / both sides of its corner closed */
export type PlacementRule = "always" | "closed" | "open" | "corner";
export type TilingSettings = { size: [number, number]; step: [number, number] };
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
  /** room presets: placement rule (default "always") with its side / corner */
  when?: PlacementRule;
  side?: RoomSide;
  corner?: RoomCorner;
  /** street preset: repeat every N units along the street (0 / absent = once) */
  repeat?: number;
  /** street preset: tiling depth follows the street length (floors / curbs) */
  stretch?: boolean;
  /** grid of the model (floors / pavement): area in the object's local X × Z (before its scale) and the step */
  tiling?: TilingSettings;
};
/** per-place changes of preset objects (one room id / one corridor) */
export type ObjectOverride = { hidden?: boolean; position?: Vec3; rotation?: Vec3; scale?: Vec3; asset?: string };
export type InstanceOverride = { objects: Record<string, ObjectOverride>; extra: DungeonEditorObject[] };
export type StreetMode = "procedural" | "data";

export type DungeonPresetId = "start" | "rescue" | "event" | "final" | "combat" | "elite" | "empty" | "street";
export type RoomPresetId = Exclude<DungeonPresetId, "street">;
export const DUNGEON_PRESET_IDS: readonly DungeonPresetId[] = ["start", "rescue", "event", "final", "combat", "elite", "empty", "street"];
export const ROOM_PRESET_IDS: readonly RoomPresetId[] = ["start", "rescue", "event", "final", "combat", "elite", "empty"];
export const DUNGEON_PRESET_LABELS: Record<DungeonPresetId, string> = {
  start: "시작방", rescue: "필수 중간 이벤트 방", event: "스토리 이벤트 방", final: "마지막 방",
  combat: "일반 전투 방", elite: "정예 전투 방", empty: "빈 방", street: "통로 · 교차로 (모든 길)",
};
export type ModelReplacement = {
  asset: string;
  /** "height": scale the new model to the old model's height; "footprint": fit it inside the old footprint */
  fit: "height" | "footprint";
  /** collider of the generated building: keep the planner's footprint or regenerate it from the new model */
  collider: "keep" | "regenerate";
};
/**
 * Phase 10 · crack decal on an object (stable: the object's id + this local transform). `position` / `normal` are
 * in the object's own local frame (the frame its position / rotation / scale define), so the decal follows the
 * object in every place it is shown (every room of its preset / every repeat of a street object) and is removed
 * with it. `place` (a room id or corridor key) limits it to one place. Size is in world units.
 */
export type DungeonDecal = {
  id: string;
  /** texture file relative to the dungeon folder */
  texture: string;
  objectId: string;
  place?: string;
  position: Vec3;
  normal: Vec3;
  /** degrees, around the normal */
  rotation: number;
  size: [number, number];
  opacity: number;
  /** 0 = none … 1: faint purple self-light */
  glow?: number;
};
/** Phase 10 · fire / black smoke emitter on an object (same anchoring rule as decals). */
export type DungeonEmitter = {
  id: string;
  objectId: string;
  place?: string;
  position: Vec3;
  fire: boolean;
  smoke: boolean;
  /** world units */
  fireSize: number;
  smokeSize: number;
  /** particles per second (fire; smoke uses half) */
  rate: number;
  /** world units / s */
  riseSpeed: number;
  enabled: boolean;
};

export type DungeonEnvironmentSettings = {
  skyTop: string; skyHorizon: string;
  ambientColor: string; ambientGroundColor: string; ambientIntensity: number;
  sunColor: string; sunIntensity: number;
  fogColor: string; fogNear: number; fogFar: number;
  /** "gyeongseong": the original gradient sky · "sunset": three-band gradient with a sun glow · "none": background colour */
  sky: "gyeongseong" | "sunset" | "none" | "texture";
  /** Phase 10 · "texture" sky: panorama file (relative to the dungeon folder), its horizon row (0 = top … 1 = bottom),
   *  yaw (degrees), mirror and brightness */
  skyTexture?: string;
  skyHorizonV?: number;
  skyYaw?: number;
  skyMirror?: boolean;
  skyBrightness?: number;
  /** sunset sky: middle band and sun glow colour */
  skyMid?: string;
  sunGlow?: string;
  /** degrees; when set the directional light (and the sunset glow) come from this direction (azimuth 0 = north, 90 = east) */
  sunAzimuth?: number;
  sunElevation?: number;
  /** colour of the ground plane under the street (data streets show it between pavement tiles) */
  groundColor?: string;
};

export type DungeonVisualOverride = {
  schemaVersion: typeof DUNGEON_EDITOR_SCHEMA_VERSION;
  dungeonId: string;
  streetMode: StreetMode;
  assets: DungeonEditorAsset[];
  presets: Record<DungeonPresetId, DungeonEditorObject[]>;
  /** key: room id ("room-start", …) or corridor key ("room-a|room-b", sorted) */
  instanceOverrides: Record<string, InstanceOverride>;
  modelReplacements: Partial<Record<BuildingModelId, ModelReplacement>>;
  environment: DungeonEnvironmentSettings;
  /** Phase 10 (optional — absent in older files) */
  decals?: DungeonDecal[];
  emitters?: DungeonEmitter[];
};

/** Existing street models usable as objects: the 5 Tripo buildings and the 3 road tiles (one tile = one 3 × 3 cell). */
export const BUILTIN_TILE_IDS = ["road-paving", "road-tram", "road-curb"] as const;
export type BuiltinTileId = typeof BUILTIN_TILE_IDS[number];
export const isBuiltinAssetRef = (ref: string) => ref.startsWith("builtin:") && ((BUILDING_MODEL_IDS as readonly string[]).includes(ref.slice(8)) || (BUILTIN_TILE_IDS as readonly string[]).includes(ref.slice(8)));

/* ------------------------------------------------------------------ editable dungeons (registry) */
export type DungeonEditorTarget = {
  dungeonId: string;
  floorId: string;
  label: string;
  /** folder under public/ (no leading slash) */
  folder: string;
  /** room id → preset of a PREPARED (logical) map of this dungeon */
  presetOfRoom: (map: DungeonMapDefinition, roomId: string) => RoomPresetId;
};
export const DUNGEON_EDITOR_FOLDER_ROOT = "assets/chapter3/editor/dungeons";
const floor8Preset = (map: DungeonMapDefinition, roomId: string): RoomPresetId => {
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
/** Phase 10 · Floor 9: two story rooms ("event"), the elite in the third story dead end ("elite"). */
const floor9Preset = (map: DungeonMapDefinition, roomId: string): RoomPresetId => {
  const room = map.rooms.find((candidate) => candidate.id === roomId);
  if (!room) return "empty";
  if (room.id === map.startRoomId) return "start";
  if (room.isFinalQuestRoom) return "final";
  if (room.id === findCartRoomId(map)) return "rescue";
  if ((UNIT3_FLOOR9_STORY_ROOM_IDS as readonly string[]).includes(room.id)) return "event";
  if (room.type === "elite") return "elite";
  if (room.type === "combat") return "combat";
  return "empty";
};
/** One entry per editable dungeon — Floors 1–7 are not editable. */
export const DUNGEON_EDITOR_TARGETS: readonly DungeonEditorTarget[] = [
  { dungeonId: UNIT3_FLOOR8_ID, floorId: UNIT3_FLOOR8_ID, label: "던전 8층 · 대한민국 정부 수립 과정", folder: `${DUNGEON_EDITOR_FOLDER_ROOT}/${UNIT3_FLOOR8_ID}`, presetOfRoom: floor8Preset },
  { dungeonId: UNIT3_FLOOR9_ID, floorId: UNIT3_FLOOR9_ID, label: "던전 9층 · 6·25 전쟁과 남겨진 사람들", folder: `${DUNGEON_EDITOR_FOLDER_ROOT}/${UNIT3_FLOOR9_ID}`, presetOfRoom: floor9Preset },
];
export const getDungeonEditorTarget = (dungeonId: string) => DUNGEON_EDITOR_TARGETS.find((target) => target.dungeonId === dungeonId) ?? null;
/** Path of the data file inside the repository (`public/…`). */
export const dungeonDataRepoPath = (target: DungeonEditorTarget) => `public/${target.folder}/dungeon.json`;

/* ------------------------------------------------------------------ defaults / validation */
export function createEmptyPresets(): Record<DungeonPresetId, DungeonEditorObject[]> {
  return Object.fromEntries(DUNGEON_PRESET_IDS.map((id) => [id, []])) as unknown as Record<DungeonPresetId, DungeonEditorObject[]>;
}
export function createDefaultOverride(dungeonId: string, environment: Omit<DungeonEnvironmentSettings, "sky">): DungeonVisualOverride {
  return { schemaVersion: DUNGEON_EDITOR_SCHEMA_VERSION, dungeonId, streetMode: "procedural", assets: [], presets: createEmptyPresets(), instanceOverrides: {}, modelReplacements: {}, environment: { ...environment, sky: "gyeongseong" } };
}
/**
 * Phase 10: files that belong to THIS dungeon's folder — its own assets' files (not `library` ones, which live in the
 * other dungeon's folder) plus the sky panorama and the decal textures.
 */
export function ownDataFiles(data: DungeonVisualOverride): string[] {
  return [...new Set([
    ...data.assets.filter((asset) => !asset.library).flatMap((asset) => asset.files),
    ...(data.environment.skyTexture ? [data.environment.skyTexture] : []),
    ...(data.decals ?? []).map((decal) => decal.texture),
  ])];
}
export const corridorKey = (a: string, b: string) => [a, b].sort().join("|");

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
  const schema = (obj as { schemaVersion?: number }).schemaVersion;
  if (schema !== 1 && schema !== DUNGEON_EDITOR_SCHEMA_VERSION) errors.push(`지원하지 않는 schemaVersion: ${String(schema)}`);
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
      ...(asset.far && isSafeRelativePath(asset.far.entry) && asset.files.includes(asset.far.entry) ? { far: { entry: asset.far.entry, distance: Number.isFinite(asset.far.distance) && asset.far.distance > 0 ? asset.far.distance : 60 } } : {}),
      ...(Number.isFinite(asset.cull) && (asset.cull as number) > 0 ? { cull: asset.cull } : {}),
      ...(typeof asset.library === "string" && /^[a-z0-9-]{1,40}$/.test(asset.library) && asset.library !== obj.dungeonId ? { library: asset.library } : {}),
    });
  }
  const assetIds = new Set(assets.map((asset) => asset.id));
  const validAssetRef = (ref: unknown) => typeof ref === "string" && (assetIds.has(ref) || isBuiltinAssetRef(ref));
  const presets = createEmptyPresets();
  const seenIds = new Set<string>();
  const parseObject = (object: DungeonEditorObject, where: string, roomPreset: boolean): DungeonEditorObject | null => {
    if (!object || typeof object.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(object.id) || seenIds.has(object.id)) { errors.push(`${where}: 오브젝트 id가 없거나 중복됩니다.`); return null; }
    if (!validAssetRef(object.asset)) { errors.push(`${object.id}: 모델 참조 ${String(object.asset)}를 찾을 수 없습니다.`); return null; }
    if (!isVec3(object.position) || !isVec3(object.rotation) || !isVec3(object.scale)) { errors.push(`${object.id}: 위치 / 회전 / 크기 값이 올바르지 않습니다.`); return null; }
    seenIds.add(object.id);
    const collider = object.collider ?? { enabled: false, center: [0, 0, 0], size: [1, 1, 1] };
    const out: DungeonEditorObject = {
      id: object.id, name: String(object.name ?? object.id), category: EDITOR_CATEGORIES.includes(object.category) ? object.category : "prop", asset: object.asset,
      position: object.position, rotation: object.rotation, scale: object.scale, visible: object.visible !== false, locked: Boolean(object.locked),
      collider: { enabled: Boolean(collider.enabled), center: isVec3(collider.center) ? collider.center : [0, 0, 0], size: isVec3(collider.size) ? collider.size.map((v) => Math.max(0.01, Math.abs(v))) as Vec3 : [1, 1, 1] },
    };
    if (roomPreset && object.when && object.when !== "always") {
      if ((object.when === "closed" || object.when === "open") && ROOM_SIDES.includes(object.side as RoomSide)) { out.when = object.when; out.side = object.side; }
      else if (object.when === "corner" && ROOM_CORNERS.includes(object.corner as RoomCorner)) { out.when = "corner"; out.corner = object.corner; }
    }
    if (!roomPreset && Number.isFinite(object.repeat) && (object.repeat as number) > 0.5) out.repeat = object.repeat;
    if (!roomPreset && object.stretch) out.stretch = true;
    const tiling = object.tiling;
    if (tiling && Array.isArray(tiling.size) && Array.isArray(tiling.step) && [...tiling.size, ...tiling.step].every((v) => Number.isFinite(v) && v > 0)) {
      const cells = Math.ceil(tiling.size[0] / tiling.step[0]) * Math.ceil(tiling.size[1] / tiling.step[1]);
      if (cells <= 20000) out.tiling = { size: [tiling.size[0], tiling.size[1]], step: [tiling.step[0], tiling.step[1]] };
      else errors.push(`${object.id}: 타일 개수가 너무 많습니다 (${cells}).`);
    }
    return out;
  };
  for (const presetId of DUNGEON_PRESET_IDS) {
    for (const object of (obj.presets?.[presetId] ?? []) as DungeonEditorObject[]) {
      const parsed = parseObject(object, presetId, presetId !== "street");
      if (parsed) presets[presetId].push(parsed);
    }
  }
  const presetObjectIds = new Set(Object.values(presets).flat().map((object) => object.id));
  const instanceOverrides: Record<string, InstanceOverride> = {};
  for (const [key, value] of Object.entries((obj as Partial<DungeonVisualOverride>).instanceOverrides ?? {})) {
    if (!/^[A-Za-z0-9_.|-]{1,160}$/.test(key) || !value || typeof value !== "object") { errors.push(`인스턴스 키가 올바르지 않습니다: ${key}`); continue; }
    const objects: Record<string, ObjectOverride> = {};
    for (const [objectId, change] of Object.entries(value.objects ?? {})) {
      if (!presetObjectIds.has(objectId) || !change) continue; // a removed preset object: its override is dropped
      const next: ObjectOverride = {};
      if (change.hidden) next.hidden = true;
      if (isVec3(change.position)) next.position = change.position;
      if (isVec3(change.rotation)) next.rotation = change.rotation;
      if (isVec3(change.scale)) next.scale = change.scale;
      if (change.asset !== undefined) { if (validAssetRef(change.asset)) next.asset = change.asset; else errors.push(`${key}/${objectId}: 모델 참조 ${String(change.asset)}를 찾을 수 없습니다.`); }
      if (Object.keys(next).length) objects[objectId] = next;
    }
    const extra = (Array.isArray(value.extra) ? value.extra : []).map((object) => parseObject(object, key, !key.includes("|"))).filter((object): object is DungeonEditorObject => Boolean(object));
    if (Object.keys(objects).length || extra.length) instanceOverrides[key] = { objects, extra };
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
    fogColor: env!.fogColor!, fogNear: num(env!.fogNear, 55, 0, 1000), fogFar: num(env!.fogFar, 190, 1, 2000),
    sky: env!.sky === "none" ? "none" : env!.sky === "sunset" ? "sunset" : env!.sky === "texture" && isSafeRelativePath(env!.skyTexture) ? "texture" : "gyeongseong",
    ...(isSafeRelativePath(env!.skyTexture) ? { skyTexture: env!.skyTexture } : {}),
    ...(typeof env!.skyHorizonV === "number" ? { skyHorizonV: num(env!.skyHorizonV, 0.86, 0.3, 1) } : {}),
    ...(typeof env!.skyYaw === "number" ? { skyYaw: num(env!.skyYaw, 0, -360, 360) } : {}),
    ...(env!.skyMirror ? { skyMirror: true } : {}),
    ...(typeof env!.skyBrightness === "number" ? { skyBrightness: num(env!.skyBrightness, 1, 0, 3) } : {}),
    ...(isColor(env!.skyMid) ? { skyMid: env!.skyMid } : {}),
    ...(isColor(env!.sunGlow) ? { sunGlow: env!.sunGlow } : {}),
    ...(isColor(env!.groundColor) ? { groundColor: env!.groundColor } : {}),
    ...(typeof env!.sunAzimuth === "number" && Number.isFinite(env!.sunAzimuth) ? { sunAzimuth: ((env!.sunAzimuth % 360) + 360) % 360 } : {}),
    ...(typeof env!.sunElevation === "number" && Number.isFinite(env!.sunElevation) ? { sunElevation: Math.min(89, Math.max(1, env!.sunElevation)) } : {}),
  };
  if (environment.fogFar <= environment.fogNear) environment.fogFar = environment.fogNear + 1;
  const allObjectIds = new Set([...presetObjectIds, ...Object.values(instanceOverrides).flatMap((value) => value.extra.map((object) => object.id))]);
  const decals: DungeonDecal[] = [];
  const decalIds = new Set<string>();
  for (const decal of Array.isArray(obj.decals) ? obj.decals : []) {
    if (!decal || typeof decal.id !== "string" || !/^[A-Za-z0-9_.-]{1,80}$/.test(decal.id) || decalIds.has(decal.id)) { errors.push("데칼 id가 없거나 중복됩니다."); continue; }
    if (!isSafeRelativePath(decal.texture) || !isVec3(decal.position) || !isVec3(decal.normal)) { errors.push(`${decal.id}: 데칼 값이 올바르지 않습니다.`); continue; }
    if (!allObjectIds.has(decal.objectId)) { console.warn(`[DungeonEditor] decal ${decal.id}: object ${String(decal.objectId)} is gone — dropped`); continue; }
    decalIds.add(decal.id);
    const size = Array.isArray(decal.size) && decal.size.length === 2 ? decal.size : [1, 1];
    decals.push({
      id: decal.id, texture: decal.texture, objectId: decal.objectId, ...(typeof decal.place === "string" && decal.place ? { place: decal.place } : {}),
      position: decal.position, normal: decal.normal, rotation: num(decal.rotation, 0, -3600, 3600),
      size: [num(size[0], 1, 0.05, 40), num(size[1], 1, 0.05, 40)], opacity: num(decal.opacity, 0.9, 0, 1), ...(decal.glow ? { glow: num(decal.glow, 0, 0, 1) } : {}),
    });
  }
  const emitters: DungeonEmitter[] = [];
  const emitterIds = new Set<string>();
  for (const emitter of Array.isArray(obj.emitters) ? obj.emitters : []) {
    if (!emitter || typeof emitter.id !== "string" || !/^[A-Za-z0-9_.-]{1,80}$/.test(emitter.id) || emitterIds.has(emitter.id) || !isVec3(emitter.position)) { errors.push("이미터 값이 올바르지 않습니다."); continue; }
    if (!allObjectIds.has(emitter.objectId)) { console.warn(`[DungeonEditor] emitter ${emitter.id}: object ${String(emitter.objectId)} is gone — dropped`); continue; }
    emitterIds.add(emitter.id);
    emitters.push({
      id: emitter.id, objectId: emitter.objectId, ...(typeof emitter.place === "string" && emitter.place ? { place: emitter.place } : {}),
      position: emitter.position, fire: emitter.fire !== false, smoke: emitter.smoke !== false,
      fireSize: num(emitter.fireSize, 1.6, 0.1, 20), smokeSize: num(emitter.smokeSize, 3, 0.1, 40), rate: num(emitter.rate, 10, 0.5, 60),
      riseSpeed: num(emitter.riseSpeed, 1.6, 0.1, 20), enabled: emitter.enabled !== false,
    });
  }
  if (errors.length) return { ok: false, errors };
  const streetMode: StreetMode = schema === 1 ? "procedural" : (obj as Partial<DungeonVisualOverride>).streetMode === "data" ? "data" : "procedural";
  return { ok: true, data: { schemaVersion: DUNGEON_EDITOR_SCHEMA_VERSION, dungeonId: obj.dungeonId!, streetMode, assets, presets, instanceOverrides, modelReplacements, environment, ...(decals.length ? { decals } : {}), ...(emitters.length ? { emitters } : {}) } };
}

/** Stable JSON text (2-space, sorted object order as built) for export. */
export function serializeDungeonVisualOverride(data: DungeonVisualOverride): string {
  return `${JSON.stringify(data, null, 2)}\n`;
}

/** Degrees ↔ radians for the inspector (data keeps radians, the engine's rule). */
export const toDegrees = (radians: number) => Math.round((radians * 180) / Math.PI * 1000) / 1000;
export const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
