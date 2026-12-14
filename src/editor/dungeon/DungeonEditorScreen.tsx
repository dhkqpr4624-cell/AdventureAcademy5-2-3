import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { createDungeonRun } from "../../game/dungeon/generation/floor1DungeonRuntime";
import type { FloorId } from "../../game/floor/floorTypes";
import { getUnit3StoryFloor } from "../../game/chapter3/unit3StoryFloors";
import { toGyeongseongVisualMap, BUILDING_MODELS, BUILDING_MODEL_IDS, CELL, type BuildingModelId } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import { DUNGEON_LAYOUT_PRESETS, isLayoutPresetFloor, layoutSeedSuffix } from "../../game/dungeon/generation/dungeonLayoutPresets";
import { createSeededRandom } from "../../game/dungeon/generation/seededRandom";
import { GYEONGSEONG_DEFAULT_ENVIRONMENT } from "../../three/dungeon/gyeongseong/GyeongseongEnvironment";
import {
  BUILTIN_TILE_IDS, DUNGEON_EDITOR_TARGETS, DUNGEON_PRESET_IDS, DUNGEON_PRESET_LABELS, EDITOR_CATEGORIES, ROOM_CORNERS, ROOM_SIDES, TEXTURE_SLOTS, corridorKey, createDefaultOverride, getDungeonEditorTarget, ownDataFiles, toDegrees, toRadians,
  type BuiltinTileId, type DungeonEditorAsset, type DungeonEditorObject, type DungeonEditorTarget, type DungeonPresetId, type DungeonVisualOverride, type EditorCategory,
  type DungeonDecal, type DungeonEmitter, type ObjectOverride, type PlacementRule, type RoomCorner, type RoomSide, type Vec3,
} from "../../three/dungeon/editor/dungeonEditorData";
import { assetFolderUrl, createBuiltinBuilding, createBuiltinTile, createSizeOf, loadAssetModel, loadDeployedDungeonVisual, type VisualSource } from "../../three/dungeon/editor/dungeonVisualRuntime";
import { clearModelCache, instantiateModel } from "../../three/dungeon/editor/modelLoader";
import { IMAGE_EXTENSIONS, MODEL_EXTENSIONS, buildExportZip, createAssetsFromImport, readExportedProject, readZip, stageFiles, stripCommonRoot, type StagedFile } from "./editorFiles";
import { loadEditorProject, saveEditorProject } from "./editorStorage";
import { DungeonEditorViewport, type AccessWarning, type GizmoMode, type PickResult, type SurfacePick, type TransformCommit, type ViewMode } from "./editorViewport";
import { convertProceduralStreet } from "./editorConvert";
import "./dungeonEditor.css";

/**
 * Phase 9B · 3D Dungeon Editor (Debug menu / #dungeon-editor; lazy chunk — never part of the student's game UI).
 * See DUNGEON_EDITOR_GUIDE.md. Edits the selected dungeon's editor data (dungeon.json) only: presets per room type,
 * replacements of the generated street buildings, environment. Room graph / events / combat stay read-only.
 */
type FileEntry = { blob: Blob | null; origin: "imported" | "server" };
type Selection =
  | { kind: "objects"; ids: string[] }
  | { kind: "building"; model: BuildingModelId }
  | { kind: "environment" }
  | { kind: "layout" }
  | { kind: "marker"; name: string }
  | { kind: "asset"; id: string }
  /** Phase 10: crack decals / fire-smoke emitters */
  | { kind: "effects" }
  | { kind: "decal"; id: string }
  | { kind: "emitter"; id: string }
  | null;
/** Phase 10: the next viewport surface click adds / re-places a decal or an emitter */
type SurfaceAction = { mode: "add-decal" } | { mode: "move-decal"; id: string } | { mode: "add-emitter" } | { mode: "move-emitter"; id: string } | null;
/** decal textures offered for new decals: the dungeon folder's decals/ files (Dungeon 9 ships four) */
const DECAL_TEXTURE_CHOICES = ["decals/crack-01.png", "decals/crack-02.png", "decals/crack-03.png", "decals/crack-04.png"] as const;
type AssetInfo = { thumbnail?: string; warnings: string[]; error?: string; loading?: boolean; size?: Vec3 };
type ImportDialog = { staged: StagedFile[]; models: string[]; selected: Set<string>; category: EditorCategory };

const CATEGORY_LABELS: Record<EditorCategory, string> = { building: "Buildings", ground: "Ground", road: "Roads", prop: "Props", environment: "Environment" };
const BUILTIN_NAMES: Record<BuildingModelId | BuiltinTileId, string> = { "gs-timber-shop": "목조 상점", "gs-brick-corner": "벽돌 모퉁이 상점", "gs-hanok": "한옥", "gs-station": "역사(驛舍)", "gs-mansion": "양관", "road-paving": "기존 포석 타일", "road-tram": "기존 전차 선로 타일", "road-curb": "기존 연석 타일" };
const SIDE_LABELS: Record<RoomSide, string> = { n: "북(앞)", e: "동(오른쪽)", s: "남(뒤)", w: "서(왼쪽)" };
const RULE_LABELS: Record<PlacementRule, string> = { always: "항상", closed: "이 변이 막혀 있을 때 (건물 정면)", open: "이 변에 길이 있을 때 (입구 소품)", corner: "모서리 양쪽 변이 모두 막혀 있을 때" };
const GRID_OPTIONS = [0, 0.25, 0.5, 1, 3] as const;
const ROTATION_OPTIONS = [0, 15, 45, 90] as const;
const newId = (base: string) => `${base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "object"}-${Math.random().toString(36).slice(2, 7)}`;
const clone = <T,>(value: T): T => structuredClone(value);
const fmt = (value: number) => Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : "0";
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

function defaultData(target: DungeonEditorTarget): DungeonVisualOverride {
  const { skyTop, skyHorizon, ambientColor, ambientGroundColor, ambientIntensity, sunColor, sunIntensity, fogColor, fogNear, fogFar } = GYEONGSEONG_DEFAULT_ENVIRONMENT;
  return createDefaultOverride(target.dungeonId, { skyTop, skyHorizon, ambientColor, ambientGroundColor, ambientIntensity, sunColor, sunIntensity, fogColor, fogNear, fogFar });
}

function NumberField({ label, value, onCommit, step = 0.1, disabled }: { label: string; value: number; onCommit: (value: number) => void; step?: number; disabled?: boolean }) {
  const [text, setText] = useState(fmt(value));
  useEffect(() => setText(fmt(value)), [value]);
  const commit = () => { const next = Number(text); if (Number.isFinite(next) && next !== value) onCommit(next); else setText(fmt(value)); };
  return (
    <label className="de-num"><span>{label}</span>
      <input type="number" step={step} value={text} disabled={disabled} onChange={(event) => setText(event.target.value)} onBlur={commit}
        onKeyDown={(event) => { if (event.key === "Enter") { commit(); (event.target as HTMLInputElement).blur(); } }} />
    </label>
  );
}
function Vec3Field({ label, value, onCommit, step, disabled }: { label: string; value: Vec3; onCommit: (value: Vec3) => void; step?: number; disabled?: boolean }) {
  return (
    <div className="de-vec"><strong>{label}</strong>
      {(["X", "Y", "Z"] as const).map((axis, index) => (
        <NumberField key={axis} label={axis} value={value[index]} step={step} disabled={disabled}
          onCommit={(next) => { const out = [...value] as Vec3; out[index] = next; onCommit(out); }} />
      ))}
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="de-section"><h3>{title}</h3>{children}</section>;
}

export type DungeonEditorTestPlay = (source: VisualSource, seed: string) => void;

export function DungeonEditorScreen({ onExit, onTestPlay }: { onExit: () => void; onTestPlay: DungeonEditorTestPlay }) {
  const [target, setTarget] = useState<DungeonEditorTarget>(DUNGEON_EDITOR_TARGETS[0]);
  const [data, setData] = useState<DungeonVisualOverride>(() => defaultData(DUNGEON_EDITOR_TARGETS[0]));
  // undo / redo stacks (refs: one data snapshot per step, max 100); the counter only re-renders the buttons
  const pastRef = useRef<DungeonVisualOverride[]>([]);
  const futureRef = useRef<DungeonVisualOverride[]>([]);
  const [, setHistoryTick] = useState(0);
  const past = pastRef.current, future = futureRef.current;
  const [dirty, setDirty] = useState(false);
  const [presetId, setPresetId] = useState<DungeonPresetId>("start");
  const [focusIndex, setFocusIndex] = useState(0);
  /** Phase 9 Hotfix 1: "preset" = edit every place of the preset · "instance" = only this room / corridor */
  const [editScope, setEditScope] = useState<"preset" | "instance">("preset");
  /** preview run: layout preset (−1 = from the seed, −2 = original templates) and seed text */
  const [layoutChoice, setLayoutChoice] = useState<number>(0);
  const [seedText, setSeedText] = useState("preview");
  const [selection, setSelection] = useState<Selection>(null);
  const [gizmo, setGizmo] = useState<GizmoMode>("translate");
  const [grid, setGrid] = useState<number>(0.5);
  const [rotationSnap, setRotationSnap] = useState<number>(15);
  const [view, setView] = useState<ViewMode>("persp");
  const [showColliders, setShowColliders] = useState(true);
  const [showMarkers, setShowMarkers] = useState(true);
  const [fogPreview, setFogPreview] = useState(true);
  const [walking, setWalking] = useState(false);
  const [assetInfo, setAssetInfo] = useState<Record<string, AssetInfo>>({});
  const [builtinThumbs, setBuiltinThumbs] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [libraryCategory, setLibraryCategory] = useState<EditorCategory | "all">("all");
  const [log, setLog] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<AccessWarning[]>([]);
  const [importDialog, setImportDialog] = useState<ImportDialog | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<{ asset: string; all: boolean; collider: "keep" | "regenerate" }>({ asset: "", all: false, collider: "keep" });
  const [busy, setBusy] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const viewportHost = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<DungeonEditorViewport | null>(null);
  const filesRef = useRef(new Map<string, FileEntry>());
  const urlsRef = useRef(new Map<string, string>());
  const sessionRef = useRef(`editor:${Date.now()}`);
  const dataRef = useRef(data);
  dataRef.current = data;
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  const say = useCallback((line: string) => setLog((current) => [`${new Date().toLocaleTimeString("ko-KR")}  ${line}`, ...current].slice(0, 80)), []);

  /* ------------------------------------------------------------------ preview map (a fixed generated run) */
  // the SAME generator as the game (layout presets included): the run seed carries the chosen preset
  const preview = useMemo(() => {
    const floor = getUnit3StoryFloor(target.floorId);
    const base = `dungeon-editor-${seedText || "preview"}`;
    const presetIndex = layoutChoice >= 0 ? layoutChoice : Math.floor(createSeededRandom(`${base}::editor-pick`).next() * DUNGEON_LAYOUT_PRESETS.length);
    const runSeed = layoutChoice === -2 || !isLayoutPresetFloor(target.floorId) ? base : `${base}${layoutSeedSuffix(presetIndex)}`;
    const run = createDungeonRun(target.floorId as FloorId, runSeed);
    const logical = floor ? floor.prepareMap(run.map, run.seed) : run.map;
    const map = toGyeongseongVisualMap(logical);
    return { map, seed: `${target.floorId}:${run.seed}`, runSeed: run.seed, layout: run.layout ?? null };
  }, [target, layoutChoice, seedText]);
  const presetRooms = useMemo(() => presetId === "street" ? [] : preview.map.rooms.filter((room) => target.presetOfRoom(preview.map, room.id) === presetId), [preview, target, presetId]);
  const streetKeys = useMemo(() => preview.map.connections.map((connection) => corridorKey(connection.fromRoomId, connection.toRoomId)), [preview]);
  const focusRoom = presetId === "street" ? null : presetRooms[Math.min(focusIndex, Math.max(0, presetRooms.length - 1))] ?? null;
  const focusStreet = presetId === "street" ? streetKeys[Math.min(focusIndex, Math.max(0, streetKeys.length - 1))] ?? null : null;
  /** the place being edited: a room id or a corridor key */
  const focusKey = focusRoom?.id ?? focusStreet ?? "";

  /* ------------------------------------------------------------------ files / source */
  const urlOf = useCallback((asset: DungeonEditorAsset | null, path: string, dungeonId = dataRef.current.dungeonId) => {
    // Phase 10: models shared from another dungeon's folder (asset.library) are always that dungeon's server files
    const library = assetFolderUrl(asset);
    if (library) return `${library}${path}`;
    const entry = filesRef.current.get(path);
    if (entry?.blob) {
      let url = urlsRef.current.get(path);
      if (!url) { url = URL.createObjectURL(entry.blob); urlsRef.current.set(path, url); }
      return url;
    }
    // the folder of the dungeon the data belongs to (while switching dungeons the previous data can still be in use)
    const folder = getDungeonEditorTarget(dungeonId)?.folder ?? target.folder;
    return `${import.meta.env.BASE_URL}${folder}/${path}`;
  }, [target]);
  const source = useMemo<VisualSource>(() => ({ data, urlOf: (asset, path) => urlOf(asset, path, data.dungeonId), cacheTag: sessionRef.current }), [data, urlOf]);
  const sourceRef = useRef(source);
  sourceRef.current = source;

  const resetFiles = (entries: Map<string, FileEntry>) => {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current.clear();
    filesRef.current = entries;
    sessionRef.current = `editor:${Date.now()}`;
    clearModelCache();
    setAssetInfo({});
  };

  /** Commits a new data state as one undoable step. */
  const commit = useCallback((next: DungeonVisualOverride, label?: string) => {
    pastRef.current = [...pastRef.current.slice(-99), dataRef.current];
    futureRef.current = [];
    setHistoryTick((tick) => tick + 1);
    dataRef.current = next;
    setData(next);
    setDirty(true);
    if (label) say(label);
  }, [say]);
  const mutate = useCallback((recipe: (draft: DungeonVisualOverride) => void, label?: string) => {
    const draft = clone(dataRef.current);
    recipe(draft);
    commit(draft, label);
  }, [commit]);
  const applyHistory = (next: DungeonVisualOverride) => { dataRef.current = next; setData(next); setDirty(true); setHistoryTick((tick) => tick + 1); };
  const undo = useCallback(() => {
    const previous = pastRef.current.pop();
    if (!previous) return;
    futureRef.current = [dataRef.current, ...futureRef.current];
    applyHistory(previous);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const redo = useCallback(() => {
    const [next, ...rest] = futureRef.current;
    if (!next) return;
    futureRef.current = rest;
    pastRef.current = [...pastRef.current, dataRef.current];
    applyHistory(next);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadProjectData = useCallback((next: DungeonVisualOverride, entries: Map<string, FileEntry>, label: string) => {
    resetFiles(entries);
    dataRef.current = next;
    pastRef.current = []; futureRef.current = [];
    setData(next); setDirty(false); setSelection(null);
    setRevision((r) => r + 1);
    say(label);
  }, [say]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------------------------ open: saved project → deployed file → default */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setBusy("프로젝트를 불러오는 중…");
      try {
        const saved = await loadEditorProject(target.dungeonId).catch(() => null);
        if (cancelled) return;
        if (saved) {
          const entries = new Map<string, FileEntry>(saved.record.files.map((meta) => [meta.path, { blob: saved.files.get(meta.path) ?? null, origin: meta.origin }]));
          loadProjectData(saved.record.data, entries, `저장된 프로젝트를 불러왔습니다 (${new Date(saved.record.savedAt).toLocaleString("ko-KR")}).`);
          return;
        }
        const deployed = await loadDeployedDungeonVisual(target.dungeonId, true);
        if (cancelled) return;
        if (deployed) {
          const entries = new Map<string, FileEntry>(ownDataFiles(deployed.data).map((path) => [path, { blob: null, origin: "server" as const }]));
          loadProjectData(deployed.data, entries, `배포된 ${target.label} 데이터를 불러왔습니다.`);
        } else loadProjectData(defaultData(target), new Map(), "새 프로젝트 (배포된 데이터 없음 — 원래 모습).");
      } finally { if (!cancelled) setBusy(""); }
    })();
    return () => { cancelled = true; };
  }, [target]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------------------------ viewport */
  useEffect(() => {
    const host = viewportHost.current;
    if (!host) return;
    const viewport = new DungeonEditorViewport(host, {
      onPick: (pick: PickResult, additive: boolean) => {
        if (!pick) { if (!additive) setSelection(null); return; }
        if (pick.kind === "building") { setSelection({ kind: "building", model: pick.model }); return; }
        if (pick.scopeKey !== focusKeyRef.current) { focusPlaceRef.current(pick.scopeKey); setSelection({ kind: "objects", ids: [pick.id] }); return; }
        setSelection((current) => {
          if (additive && current?.kind === "objects") {
            const ids = current.ids.includes(pick.id) ? current.ids.filter((id) => id !== pick.id) : [...current.ids, pick.id];
            return { kind: "objects", ids };
          }
          return { kind: "objects", ids: [pick.id] };
        });
      },
      onTransformCommit: (changes: TransformCommit[]) => {
        editObjectsRef.current(changes.map((change) => [change.id, { position: change.position, rotation: change.rotation, scale: change.scale }]), "이동 / 회전 / 크기");
      },
      onWalkEnd: () => setWalking(false),
      onSurfacePick: (pick: SurfacePick) => surfacePickRef.current(pick),
    });
    viewportRef.current = viewport;
    (window as unknown as { __dungeonEditor?: unknown }).__dungeonEditor = {
      viewport, getData: () => dataRef.current, getSelection: () => selectionRef.current, getFiles: () => [...filesRef.current.keys()],
      focusPlace: (key: string) => focusPlaceRef.current(key), getPreview: () => previewRef.current,
    };
    return () => { viewport.dispose(); viewportRef.current = null; };
  }, []);
  const [surfaceAction, setSurfaceAction] = useState<SurfaceAction>(null);
  const [decalTexture, setDecalTexture] = useState<string>(DECAL_TEXTURE_CHOICES[0]);
  const surfacePickRef = useRef((pick: SurfacePick) => { void pick; });
  const mutateRef = useRef(mutate);
  mutateRef.current = mutate;
  const previewRef = useRef(preview);
  previewRef.current = preview;
  const focusKeyRef = useRef(focusKey);
  focusKeyRef.current = focusKey;
  /** focuses a room id / corridor key of the preview (viewport clicks on another place) */
  const focusPlaceRef = useRef((key: string) => {
    void key;
  });
  focusPlaceRef.current = (key: string) => {
    if (key.includes("|")) { const index = streetKeys.indexOf(key); if (index >= 0) { setPresetId("street"); setFocusIndex(index); } return; }
    const preset = target.presetOfRoom(preview.map, key);
    const rooms = preview.map.rooms.filter((room) => target.presetOfRoom(preview.map, room.id) === preset);
    setPresetId(preset); setFocusIndex(Math.max(0, rooms.findIndex((room) => room.id === key)));
  };

  useEffect(() => { viewportRef.current?.setMap(preview.map, preview.seed, target, sourceRef.current); }, [preview, target, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { viewportRef.current?.syncObjects(source); }, [source]);
  useEffect(() => {
    if (focusRoom) viewportRef.current?.setFocus({ kind: "room", roomId: focusRoom.id });
    else if (focusStreet) viewportRef.current?.setFocus({ kind: "street", key: focusStreet });
  }, [focusRoom, focusStreet, revision, preview]);
  useEffect(() => { viewportRef.current?.setEditScope(editScope); }, [editScope]);
  useEffect(() => { viewportRef.current?.setSelection(selection?.kind === "objects" ? selection.ids : []); }, [selection, data]);
  useEffect(() => { viewportRef.current?.setEffectSelection(selection?.kind === "decal" || selection?.kind === "emitter" ? { kind: selection.kind, id: selection.id } : null); }, [selection, data]);
  useEffect(() => { viewportRef.current?.setSurfaceMode(surfaceAction ? (surfaceAction.mode.endsWith("decal") ? "decal" : "emitter") : null); }, [surfaceAction]);
  useEffect(() => { viewportRef.current?.setGizmoMode(gizmo); }, [gizmo, selection]);
  useEffect(() => { viewportRef.current?.setSnap(grid || null, rotationSnap || null); }, [grid, rotationSnap]);
  useEffect(() => { viewportRef.current?.setView(view); }, [view]);
  useEffect(() => { viewportRef.current?.setShowColliders(showColliders); }, [showColliders, data]);
  useEffect(() => { viewportRef.current?.setShowMarkers(showMarkers); }, [showMarkers]);
  useEffect(() => { viewportRef.current?.setFogPreview(fogPreview); }, [fogPreview, revision]);
  // access warnings after the models of a change had time to load
  useEffect(() => {
    const timer = window.setTimeout(() => setWarnings(viewportRef.current?.getAccessWarnings() ?? []), 1200);
    return () => window.clearTimeout(timer);
  }, [data, revision]);

  /* ------------------------------------------------------------------ asset info (stats, warnings, thumbnail) */
  useEffect(() => {
    for (const asset of data.assets) {
      if (assetInfo[asset.id]) continue;
      setAssetInfo((current) => ({ ...current, [asset.id]: { warnings: [], loading: true } }));
      void loadAssetModel(source, asset).then((model) => {
        const instance = instantiateModel(model, asset.importTransform);
        const thumbnail = viewportRef.current?.renderThumbnail(instance);
        setAssetInfo((current) => ({ ...current, [asset.id]: { thumbnail, warnings: model.warnings } }));
        const stats = { ...model.stats, bytes: asset.files.reduce((sum, path) => sum + (filesRef.current.get(path)?.blob?.size ?? 0), 0) };
        if (!asset.stats || asset.stats.triangles !== stats.triangles || asset.stats.size?.join() !== stats.size.join()) {
          // stats are data (shown after reload too) but not an undo step
          setData((current) => ({ ...current, assets: current.assets.map((candidate) => candidate.id === asset.id ? { ...candidate, stats: { vertices: stats.vertices, triangles: stats.triangles, bytes: stats.bytes, maxTexture: stats.maxTexture, size: stats.size } } : candidate) }));
        }
        model.warnings.forEach((warning) => say(`[${asset.name}] ${warning}`));
      }).catch((error: unknown) => {
        setAssetInfo((current) => ({ ...current, [asset.id]: { warnings: [], error: String((error as Error)?.message ?? error) } }));
        say(`[${asset.name}] 불러오기 실패: ${String((error as Error)?.message ?? error)}`);
      });
    }
  }, [data.assets, source]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      for (const model of [...BUILDING_MODEL_IDS, ...BUILTIN_TILE_IDS]) {
        try {
          const group = (BUILTIN_TILE_IDS as readonly string[]).includes(model) ? await createBuiltinTile(model as BuiltinTileId) : await createBuiltinBuilding(model as BuildingModelId);
          if (cancelled) return;
          const thumb = viewportRef.current?.renderThumbnail(group);
          if (thumb) setBuiltinThumbs((current) => ({ ...current, [model]: thumb }));
        } catch { /* offline: no thumbnail */ }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  /* ------------------------------------------------------------------ object commands (scope-aware) */
  const presetObjects = data.presets[presetId];
  const extras = focusKey ? data.instanceOverrides[focusKey]?.extra ?? [] : [];
  const overrideOf = (id: string): ObjectOverride | undefined => focusKey ? data.instanceOverrides[focusKey]?.objects[id] : undefined;
  /** the object as shown in the focus place (preset object + this place's override, or a place-only object) */
  const effective = (object: DungeonEditorObject): DungeonEditorObject => {
    const change = overrideOf(object.id);
    return change ? { ...object, position: change.position ?? object.position, rotation: change.rotation ?? object.rotation, scale: change.scale ?? object.scale, asset: change.asset ?? object.asset, visible: object.visible && !change.hidden } : object;
  };
  const objects = [...presetObjects, ...extras];
  const isExtra = (id: string) => extras.some((object) => object.id === id);
  const selectedObjects = selection?.kind === "objects" ? objects.filter((object) => selection.ids.includes(object.id)).map(effective) : [];
  const assetName = (ref: string) => ref.startsWith("builtin:") ? `기존: ${BUILTIN_NAMES[ref.slice(8) as BuildingModelId] ?? ref}` : data.assets.find((asset) => asset.id === ref)?.name ?? ref;

  /** finds an object of the current preset / focus place inside a draft (preset list or the place's extras) */
  const draftObject = (draft: DungeonVisualOverride, id: string, key = focusKeyRef.current): { object: DungeonEditorObject; extra: boolean } | null => {
    const extra = draft.instanceOverrides[key]?.extra.find((candidate) => candidate.id === id);
    if (extra) return { object: extra, extra: true };
    const object = Object.values(draft.presets).flat().find((candidate) => candidate.id === id);
    return object ? { object, extra: false } : null;
  };
  const ensureOverride = (draft: DungeonVisualOverride, key: string) => (draft.instanceOverrides[key] ??= { objects: {}, extra: [] });
  const TRANSFORM_KEYS = ["position", "rotation", "scale", "asset"] as const;
  /**
   * Edits objects of the focus place. Place-only objects change directly. Preset objects: in "이 곳만" scope the
   * transform / model / visibility go to this place's override (other fields to the preset); in preset scope the
   * preset changes — except transform fields this place already overrides (those stay this place's override).
   */
  const editObjects = useCallback((changes: [string, Partial<DungeonEditorObject>][], label?: string) => {
    mutate((draft) => {
      const key = focusKeyRef.current;
      for (const [id, patch] of changes) {
        const found = draftObject(draft, id, key);
        if (!found) continue;
        if (found.extra || !key) { Object.assign(found.object, patch); continue; }
        const existing = draft.instanceOverrides[key]?.objects[id];
        const rest: Partial<DungeonEditorObject> = { ...patch };
        for (const field of TRANSFORM_KEYS) {
          if (!(field in patch)) continue;
          if (editScopeRef.current === "instance" || existing?.[field] !== undefined) {
            (ensureOverride(draft, key).objects[id] ??= {})[field] = patch[field] as never;
            delete rest[field];
          }
        }
        if ("visible" in patch && editScopeRef.current === "instance") {
          const override = (ensureOverride(draft, key).objects[id] ??= {});
          if (patch.visible) delete override.hidden; else override.hidden = true;
          delete rest.visible;
        }
        Object.assign(found.object, rest);
      }
      // drop empty overrides
      for (const [placeKey, place] of Object.entries(draft.instanceOverrides)) {
        for (const [objectId, change] of Object.entries(place.objects)) if (!Object.keys(change).length) delete place.objects[objectId];
        if (!Object.keys(place.objects).length && !place.extra.length) delete draft.instanceOverrides[placeKey];
      }
    }, label);
  }, [mutate]); // eslint-disable-line react-hooks/exhaustive-deps
  const editScopeRef = useRef(editScope);
  editScopeRef.current = editScope;
  const editObjectsRef = useRef(editObjects);
  editObjectsRef.current = editObjects;
  const updateObject = (id: string, patch: Partial<DungeonEditorObject>, label?: string) => editObjects([[id, patch]], label);
  const resetOverride = (id: string) => mutate((draft) => {
    const place = draft.instanceOverrides[focusKey];
    if (!place) return;
    delete place.objects[id];
    if (!Object.keys(place.objects).length && !place.extra.length) delete draft.instanceOverrides[focusKey];
  }, "이 곳의 변경을 되돌림 (프리셋 값 사용)");

  const autoCollider = useCallback((id: string, attempts = 30) => {
    const measured = viewportRef.current?.measureLocal(id);
    if (!measured) { if (attempts > 0) window.setTimeout(() => autoCollider(id, attempts - 1), 200); return; }
    // merged into the current state (part of the placement step, not a separate undo)
    setData((current) => {
      const next = clone(current);
      const found = draftObject(next, id);
      if (found) found.object.collider = { ...found.object.collider, center: measured.center, size: measured.size.map((v) => Math.max(0.05, v)) as Vec3 };
      dataRef.current = next;
      return next;
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** adds objects to the preset (preset scope) or to this place only ("이 곳만") */
  const addObjects = (added: DungeonEditorObject[], label: string) => mutate((draft) => {
    if (editScope === "instance" && focusKey) ensureOverride(draft, focusKey).extra.push(...added);
    else draft.presets[presetId].push(...added);
  }, `${label} → ${editScope === "instance" && focusKey ? `${focusKey} 전용` : DUNGEON_PRESET_LABELS[presetId]}`);
  const placeAsset = (ref: string) => {
    const builtin = ref.startsWith("builtin:");
    const tile = builtin && (BUILTIN_TILE_IDS as readonly string[]).includes(ref.slice(8));
    const asset = builtin ? null : data.assets.find((candidate) => candidate.id === ref);
    const category: EditorCategory = tile ? "road" : builtin ? "building" : asset?.category ?? "prop";
    const height = builtin && !tile ? BUILDING_MODELS[ref.slice(8) as BuildingModelId].height * 0.6 : 1;
    const id = newId(builtin ? ref.slice(8) : asset?.id ?? "object");
    const object: DungeonEditorObject = {
      id, name: `${builtin ? BUILTIN_NAMES[ref.slice(8) as BuildingModelId] : asset?.name ?? "object"}`, category, asset: ref,
      position: viewportRef.current?.getDropPoint() ?? [0, 0, 0], rotation: [0, 0, 0], scale: [height, height, height], visible: true, locked: false,
      collider: { enabled: category === "building" || category === "prop", center: [0, 0.5, 0], size: [1, 1, 1] },
    };
    addObjects([object], `배치: ${object.name}`);
    setSelection({ kind: "objects", ids: [id] });
    autoCollider(id);
  };
  const duplicateSelected = () => {
    if (!selectedObjects.length) return;
    const copies = selectedObjects.map((object) => ({ ...clone(object), id: newId(object.name), name: `${object.name} 복제`, position: [object.position[0] + grid * 2 || object.position[0] + 1, object.position[1], object.position[2] + (grid * 2 || 1)] as Vec3, locked: false, visible: true }));
    addObjects(copies, `복제 ${copies.length}개`);
    setSelection({ kind: "objects", ids: copies.map((copy) => copy.id) });
  };
  /**
   * Delete: a place-only object is removed; a preset object is removed from the preset (every place) in preset
   * scope, or only HIDDEN at this place ("이 곳만": a suppression override — the model file and the other places stay).
   */
  const deleteSelected = () => {
    if (!selectedObjects.length) return;
    const ids = new Set(selectedObjects.filter((object) => !object.locked).map((object) => object.id));
    if (!ids.size) { say("잠긴 오브젝트는 삭제할 수 없습니다."); return; }
    mutate((draft) => {
      const place = focusKey ? draft.instanceOverrides[focusKey] : undefined;
      for (const id of ids) {
        if (place?.extra.some((object) => object.id === id)) { place.extra = place.extra.filter((object) => object.id !== id); continue; }
        if (editScope === "instance" && focusKey) { (ensureOverride(draft, focusKey).objects[id] ??= {}).hidden = true; continue; }
        draft.presets[presetId] = draft.presets[presetId].filter((object) => object.id !== id);
        for (const other of Object.values(draft.instanceOverrides)) delete other.objects[id];
      }
      for (const [placeKey, other] of Object.entries(draft.instanceOverrides)) if (!Object.keys(other.objects).length && !other.extra.length) delete draft.instanceOverrides[placeKey];
      pruneEffects(draft);
    }, editScope === "instance" ? `이 곳에서 숨김/삭제 ${ids.size}개 (${focusKey})` : `삭제 ${ids.size}개`);
    setSelection(null);
  };

  /* ------------------------------------------------------------------ Phase 10: decals / emitters */
  surfacePickRef.current = (pick: SurfacePick) => {
    const action = surfaceAction;
    if (!action) return;
    const lift = (position: Vec3, normal: Vec3, by: number): Vec3 => [position[0] + normal[0] * by, position[1] + normal[1] * by, position[2] + normal[2] * by];
    if (action.mode === "add-decal") {
      const id = newId("crack");
      const ground = pick.normal[1] > 0.7;
      mutate((draft) => { (draft.decals ??= []).push({ id, texture: decalTexture, objectId: pick.objectId, position: pick.position, normal: pick.normal, rotation: Math.round(Math.random() * 360), size: ground ? [3, 3] : [2.4, 2.4], opacity: 0.9 }); }, `데칼 추가: ${pick.objectId}`);
      setSelection({ kind: "decal", id });
    } else if (action.mode === "move-decal") {
      mutate((draft) => { const decal = draft.decals?.find((candidate) => candidate.id === action.id); if (decal) Object.assign(decal, { objectId: pick.objectId, position: pick.position, normal: pick.normal }); }, "데칼 다시 찍기");
    } else if (action.mode === "add-emitter") {
      const id = newId("fire");
      mutate((draft) => { (draft.emitters ??= []).push({ id, objectId: pick.objectId, position: lift(pick.position, pick.normal, 0.3), fire: true, smoke: true, fireSize: 1.6, smokeSize: 3, rate: 10, riseSpeed: 1.6, enabled: true }); }, `불·연기 추가: ${pick.objectId}`);
      setSelection({ kind: "emitter", id });
    } else if (action.mode === "move-emitter") {
      mutate((draft) => { const emitter = draft.emitters?.find((candidate) => candidate.id === action.id); if (emitter) Object.assign(emitter, { objectId: pick.objectId, position: lift(pick.position, pick.normal, 0.3) }); }, "불·연기 다시 찍기");
    }
    setSurfaceAction(null);
  };
  const editDecal = (id: string, patch: Partial<DungeonDecal>, label: string) => mutate((draft) => { const decal = draft.decals?.find((candidate) => candidate.id === id); if (decal) Object.assign(decal, patch); }, label);
  const editEmitter = (id: string, patch: Partial<DungeonEmitter>, label: string) => mutate((draft) => { const emitter = draft.emitters?.find((candidate) => candidate.id === id); if (emitter) Object.assign(emitter, patch); }, label);
  const duplicateEffect = (kind: "decal" | "emitter", id: string) => {
    const copyId = newId(kind === "decal" ? "crack" : "fire");
    mutate((draft) => {
      if (kind === "decal") { const decal = draft.decals?.find((candidate) => candidate.id === id); if (decal) draft.decals!.push({ ...clone(decal), id: copyId, rotation: (decal.rotation + 47) % 360 }); }
      else { const emitter = draft.emitters?.find((candidate) => candidate.id === id); if (emitter) draft.emitters!.push({ ...clone(emitter), id: copyId, position: [emitter.position[0] + 1, emitter.position[1], emitter.position[2]] }); }
    }, kind === "decal" ? "데칼 복제" : "불·연기 복제");
    setSelection({ kind, id: copyId });
  };
  const deleteEffect = (kind: "decal" | "emitter", id: string) => {
    mutate((draft) => {
      if (kind === "decal") draft.decals = (draft.decals ?? []).filter((candidate) => candidate.id !== id);
      else draft.emitters = (draft.emitters ?? []).filter((candidate) => candidate.id !== id);
    }, kind === "decal" ? "데칼 삭제" : "불·연기 삭제");
    setSelection({ kind: "effects" });
  };
  /** decals / emitters of objects that no longer exist go with them */
  const pruneEffects = (draft: DungeonVisualOverride) => {
    const alive = new Set([...Object.values(draft.presets).flat(), ...Object.values(draft.instanceOverrides).flatMap((place) => place.extra)].map((object) => object.id));
    if (draft.decals) draft.decals = draft.decals.filter((decal) => alive.has(decal.objectId));
    if (draft.emitters) draft.emitters = draft.emitters.filter((emitter) => alive.has(emitter.objectId));
  };

  /** Converts the planner's street of the preview run into editable data (once; Undo restores). */
  const convertStreet = () => {
    const layout = viewportRef.current?.getProceduralLayout();
    if (!layout) { say("미리보기 거리가 아직 준비되지 않았습니다."); return; }
    if (!window.confirm("기존 자동 배치(Tripo 건물·도로)를 이 던전의 편집 데이터로 변환할까요?\n변환 후에는 모든 건물을 선택·이동·삭제·교체할 수 있습니다. (Undo로 되돌릴 수 있음)")) return;
    const result = convertProceduralStreet(dataRef.current, preview.map, layout);
    commit(result.data, `기존 자동 배치 변환: 건물 ${result.buildings}개 → 방별 배치, 바닥 프리셋 ${result.floors}개 (streetMode = data)`);
  };

  /* ------------------------------------------------------------------ keyboard */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || viewportRef.current?.isWalking() || importDialog) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if ((event.ctrlKey || event.metaKey) && key === "y") { event.preventDefault(); redo(); return; }
      const effect = selectionRef.current;
      if ((event.ctrlKey || event.metaKey) && key === "d") { event.preventDefault(); if (effect?.kind === "decal" || effect?.kind === "emitter") duplicateEffect(effect.kind, effect.id); else duplicateSelected(); return; }
      if ((effect?.kind === "decal" || effect?.kind === "emitter") && (key === "delete" || key === "backspace") && !event.ctrlKey && !event.metaKey) { event.preventDefault(); deleteEffect(effect.kind, effect.id); return; }
      if (key === "escape" && surfaceAction) { setSurfaceAction(null); return; }
      if ((event.ctrlKey || event.metaKey) && key === "s") { event.preventDefault(); void saveProject(); return; }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (key === "w") setGizmo("translate");
      else if (key === "e") setGizmo("rotate");
      else if (key === "r") setGizmo("scale");
      else if (key === "f") viewportRef.current?.frameSelected();
      else if (key === "delete" || key === "backspace") { event.preventDefault(); deleteSelected(); }
      else if (key === "escape") setSelection(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ------------------------------------------------------------------ import */
  const registerImport = useCallback((staged: StagedFile[], modelPaths: string[], category: EditorCategory) => {
    const ids = new Set(dataRef.current.assets.map((asset) => asset.id));
    const { assets, files } = createAssetsFromImport(staged, modelPaths, ids, category);
    files.forEach((blob, path) => filesRef.current.set(path, { blob, origin: "imported" }));
    const missingRefs = assets.filter((asset) => asset.format === "gltf").length ? " (GLTF: .bin / 텍스처도 함께 선택해야 합니다)" : "";
    mutate((draft) => { draft.assets.push(...assets); }, `Import: ${assets.map((asset) => asset.name).join(", ")}${missingRefs}`);
    if (assets[0]) setSelection({ kind: "asset", id: assets[0].id });
  }, [mutate]);

  const handleStaged = useCallback(async (raw: StagedFile[]) => {
    let staged: StagedFile[] = [];
    for (const file of raw) {
      if (/\.zip$/i.test(file.path)) {
        try { staged.push(...(await readZip(file.blob)).map((entry) => ({ ...entry, path: entry.path }))); }
        catch (error) { say(`ZIP을 읽지 못했습니다: ${String((error as Error)?.message ?? error)}`); }
      } else staged.push(file);
    }
    const exported = await readExportedProject(staged, target);
    if (exported && "error" in exported) { say(`Export ZIP 오류: ${exported.error}`); return; }
    if (exported) {
      if (dirty && !window.confirm("저장하지 않은 변경 사항이 있습니다. ZIP의 프로젝트로 바꿀까요?")) return;
      loadProjectData(exported.data, new Map([...exported.files].map(([path, blob]) => [path, { blob, origin: "imported" as const }])), `Export ZIP에서 프로젝트를 복원했습니다 (파일 ${exported.files.size}개).`);
      setDirty(true);
      return;
    }
    staged = stripCommonRoot(staged);
    const models = staged.filter((file) => MODEL_EXTENSIONS.test(file.path)).map((file) => file.path);
    if (!models.length) { say("모델 파일(.fbx / .glb / .gltf)이 없습니다."); return; }
    if (models.length === 1) registerImport(staged, models, "building");
    else setImportDialog({ staged, models, selected: new Set(models), category: "building" });
  }, [dirty, loadProjectData, registerImport, say, target]);

  const onPickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length) void handleStaged(stageFiles(files));
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    const files = [...event.dataTransfer.files];
    if (files.length) void handleStaged(stageFiles(files));
  };

  /* ------------------------------------------------------------------ save / load / export / test play */
  const saveProject = useCallback(async () => {
    setBusy("저장 중…");
    try {
      const record = await saveEditorProject(target.dungeonId, dataRef.current, filesRef.current);
      setDirty(false);
      say(`프로젝트 저장 완료 (IndexedDB · 파일 ${record.files.length}개).`);
    } catch (error) { say(`저장 실패: ${String((error as Error)?.message ?? error)}`); }
    finally { setBusy(""); }
  }, [say, target]);
  const loadProject = async () => {
    if (dirty && !window.confirm("저장하지 않은 변경 사항이 있습니다. 저장된 프로젝트를 불러올까요?")) return;
    const saved = await loadEditorProject(target.dungeonId).catch(() => null);
    if (!saved) { say("저장된 프로젝트가 없습니다."); return; }
    loadProjectData(saved.record.data, new Map(saved.record.files.map((meta) => [meta.path, { blob: saved.files.get(meta.path) ?? null, origin: meta.origin }])), "저장된 프로젝트를 불러왔습니다.");
  };
  const loadDeployed = async () => {
    if (dirty && !window.confirm("저장하지 않은 변경 사항이 있습니다. 배포된 데이터를 불러올까요?")) return;
    const deployed = await loadDeployedDungeonVisual(target.dungeonId, true);
    if (!deployed) { loadProjectData(defaultData(target), new Map(), "배포된 데이터가 없습니다 — 기본값으로 시작합니다."); return; }
    loadProjectData(deployed.data, new Map(ownDataFiles(deployed.data).map((path) => [path, { blob: null, origin: "server" as const }])), `배포된 ${target.label} 데이터를 불러왔습니다.`);
  };
  const exportZip = async () => {
    const includeUnchanged = [...filesRef.current.values()].some((file) => file.origin === "server")
      && window.confirm("이미 배포된(변경되지 않은) 모델 파일도 ZIP에 포함할까요?\n(취소 = 새로 가져온 파일만 포함)");
    setBusy("Export ZIP 만드는 중…");
    try {
      const bytes = new Map<string, { bytes: Uint8Array | null; origin: "imported" | "server" }>();
      for (const path of ownDataFiles(dataRef.current)) {
        const entry = filesRef.current.get(path);
        let blob = entry?.blob ?? null;
        if (!blob && includeUnchanged) blob = await fetch(urlOf(null, path)).then((response) => response.ok ? response.blob() : null).catch(() => null);
        bytes.set(path, { bytes: blob ? new Uint8Array(await blob.arrayBuffer()) : null, origin: entry?.origin ?? "server" });
      }
      const result = buildExportZip(target, dataRef.current, bytes, includeUnchanged);
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url; link.download = `${target.dungeonId}-dungeon-editor-export.zip`;
      document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      (window as unknown as { __dungeonEditorLastExport?: unknown }).__dungeonEditorLastExport = { paths: result.paths, skipped: result.skipped, size: result.blob.size };
      say(`Export ZIP: ${result.paths.length}개 파일${result.skipped.length ? `, 기존 파일 ${result.skipped.length}개 제외` : ""}.`);
    } catch (error) { say(`Export 실패: ${String((error as Error)?.message ?? error)}`); }
    finally { setBusy(""); }
  };
  const testPlayGame = () => {
    const testData = clone(dataRef.current);
    onTestPlay({ data: testData, urlOf: (asset, path) => urlOf(asset, path, testData.dungeonId), cacheTag: sessionRef.current }, preview.runSeed);
  };
  const startWalk = () => { setSelection(null); setWalking(true); viewportRef.current?.startWalk(); };

  /* ------------------------------------------------------------------ hierarchy */
  const hierarchy = EDITOR_CATEGORIES.map((category) => ({ category, items: objects.filter((object) => object.category === category).map(effective) }));
  const selectObject = (id: string, additive: boolean) => setSelection((current) => {
    if (additive && current?.kind === "objects") return { kind: "objects", ids: current.ids.includes(id) ? current.ids.filter((other) => other !== id) : [...current.ids, id] };
    return { kind: "objects", ids: [id] };
  });

  const assetsShown = data.assets.filter((asset) => (libraryCategory === "all" || asset.category === libraryCategory) && asset.name.toLowerCase().includes(search.toLowerCase()));
  const builtinShown = BUILDING_MODEL_IDS.filter((id) => (libraryCategory === "all" || libraryCategory === "building") && BUILTIN_NAMES[id].includes(search));
  const builtinTilesShown = BUILTIN_TILE_IDS.filter((id) => (libraryCategory === "all" || libraryCategory === "road" || libraryCategory === "ground") && BUILTIN_NAMES[id].includes(search));

  /* ------------------------------------------------------------------ inspector */
  const single = selectedObjects.length === 1 ? selectedObjects[0] : null;
  const worldOf = (local: Vec3): Vec3 => focusRoom ? [local[0] + Math.round(focusRoom.position.x / CELL) * CELL, local[1] - 3, local[2] + Math.round(focusRoom.position.z / CELL) * CELL] : local;
  const worldSize = single ? viewportRef.current?.measureWorld(single.id) ?? null : null;
  const replacementRatio = selection?.kind === "building" ? viewportRef.current?.getReplacementRatio(selection.model) ?? null : null;

  const effectsInspector = (() => {
    if (!selection || (selection.kind !== "effects" && selection.kind !== "decal" && selection.kind !== "emitter")) return null;
    const decals = data.decals ?? [], emitters = data.emitters ?? [];
    const objectName = (id: string) => Object.values(data.presets).flat().concat(Object.values(data.instanceOverrides).flatMap((place) => place.extra)).find((object) => object.id === id)?.name ?? id;
    const unsnapped = viewportRef.current?.unsnappedDecals ?? [];
    const placeToggle = (current: string | undefined, onChange: (place: string | undefined) => void) => (
      <label className="de-row"><span>적용 범위</span><select value={current ? "place" : "all"} onChange={(event) => onChange(event.target.value === "place" ? focusKey || undefined : undefined)}>
        <option value="all">이 오브젝트가 있는 모든 곳 (레이아웃 공통)</option><option value="place" disabled={!focusKey}>이 곳만 ({current ?? focusKey})</option></select></label>
    );
    const armed = (mode: NonNullable<SurfaceAction>["mode"]) => surfaceAction?.mode === mode;
    if (selection.kind === "decal") {
      const decal = decals.find((candidate) => candidate.id === selection.id);
      if (!decal) return <p className="de-hint">삭제된 데칼입니다.</p>;
      return (
        <Section title={`균열 데칼 · ${decal.id}`}>
          <p className="de-hint">대상: {objectName(decal.objectId)} ({decal.objectId}) — 오브젝트의 로컬 좌표에 붙어 함께 움직이고, 오브젝트를 지우면 함께 지워집니다.</p>
          {unsnapped.includes(decal.id) && <p className="de-warn">⚠ 모델 표면을 찾지 못해 숨겨졌습니다 (모델 교체?). [다시 찍기]로 표면에 다시 붙이세요.</p>}
          <label className="de-row"><span>텍스처</span><select value={decal.texture} onChange={(event) => editDecal(decal.id, { texture: event.target.value }, "데칼 텍스처")} data-testid="de-decal-texture">
            {[...new Set([...DECAL_TEXTURE_CHOICES, decal.texture])].map((path) => <option key={path} value={path}>{path}</option>)}</select></label>
          {placeToggle(decal.place, (place) => editDecal(decal.id, { place }, "데칼 적용 범위"))}
          <Vec3Field label="위치 (오브젝트 로컬)" value={decal.position} step={0.05} onCommit={(position) => editDecal(decal.id, { position }, "데칼 이동")} />
          <NumberField label="회전 (°)" value={decal.rotation} step={5} onCommit={(rotation) => editDecal(decal.id, { rotation }, "데칼 회전")} />
          <NumberField label="가로 (m)" value={decal.size[0]} step={0.1} onCommit={(value) => editDecal(decal.id, { size: [Math.max(0.05, value), decal.size[1]] }, "데칼 크기")} />
          <NumberField label="세로 (m)" value={decal.size[1]} step={0.1} onCommit={(value) => editDecal(decal.id, { size: [decal.size[0], Math.max(0.05, value)] }, "데칼 크기")} />
          <NumberField label="투명도 (0~1)" value={decal.opacity} step={0.05} onCommit={(value) => editDecal(decal.id, { opacity: Math.min(1, Math.max(0, value)) }, "데칼 투명도")} />
          <NumberField label="보라빛 (0~1)" value={decal.glow ?? 0} step={0.1} onCommit={(value) => editDecal(decal.id, { glow: Math.min(1, Math.max(0, value)) || undefined }, "데칼 보라빛")} />
          <div className="de-buttons">
            <button type="button" className={armed("move-decal") ? "is-on" : ""} onClick={() => setSurfaceAction(armed("move-decal") ? null : { mode: "move-decal", id: decal.id })} data-testid="de-decal-move">다시 찍기 (표면 클릭)</button>
            <button type="button" onClick={() => duplicateEffect("decal", decal.id)} data-testid="de-decal-duplicate">복제</button>
            <button type="button" className="is-danger" onClick={() => deleteEffect("decal", decal.id)} data-testid="de-decal-delete">삭제</button>
            <button type="button" onClick={() => setSelection({ kind: "effects" })}>목록</button>
          </div>
        </Section>
      );
    }
    if (selection.kind === "emitter") {
      const emitter = emitters.find((candidate) => candidate.id === selection.id);
      if (!emitter) return <p className="de-hint">삭제된 이미터입니다.</p>;
      return (
        <Section title={`불 · 검은 연기 · ${emitter.id}`}>
          <p className="de-hint">대상 건물: {objectName(emitter.objectId)} ({emitter.objectId}) — 건물과 함께 움직이고 함께 지워집니다.</p>
          <label className="de-check"><input type="checkbox" checked={emitter.enabled} onChange={(event) => editEmitter(emitter.id, { enabled: event.target.checked }, "이미터 사용")} data-testid="de-emitter-enabled" />사용</label>
          <label className="de-check"><input type="checkbox" checked={emitter.fire} onChange={(event) => editEmitter(emitter.id, { fire: event.target.checked }, "불")} />불</label>
          <label className="de-check"><input type="checkbox" checked={emitter.smoke} onChange={(event) => editEmitter(emitter.id, { smoke: event.target.checked }, "연기")} />검은 연기</label>
          {placeToggle(emitter.place, (place) => editEmitter(emitter.id, { place }, "이미터 적용 범위"))}
          <Vec3Field label="위치 (건물 로컬)" value={emitter.position} step={0.1} onCommit={(position) => editEmitter(emitter.id, { position }, "이미터 이동")} />
          <NumberField label="불 크기 (m)" value={emitter.fireSize} step={0.1} onCommit={(fireSize) => editEmitter(emitter.id, { fireSize: Math.max(0.1, fireSize) }, "불 크기")} />
          <NumberField label="연기 크기 (m)" value={emitter.smokeSize} step={0.2} onCommit={(smokeSize) => editEmitter(emitter.id, { smokeSize: Math.max(0.1, smokeSize) }, "연기 크기")} />
          <NumberField label="생성량 (/초)" value={emitter.rate} step={1} onCommit={(rate) => editEmitter(emitter.id, { rate: Math.min(60, Math.max(0.5, rate)) }, "생성량")} />
          <NumberField label="상승 속도 (m/초)" value={emitter.riseSpeed} step={0.1} onCommit={(riseSpeed) => editEmitter(emitter.id, { riseSpeed: Math.max(0.1, riseSpeed) }, "상승 속도")} />
          <div className="de-buttons">
            <button type="button" className={armed("move-emitter") ? "is-on" : ""} onClick={() => setSurfaceAction(armed("move-emitter") ? null : { mode: "move-emitter", id: emitter.id })}>다시 찍기 (표면 클릭)</button>
            <button type="button" onClick={() => duplicateEffect("emitter", emitter.id)} data-testid="de-emitter-duplicate">복제</button>
            <button type="button" className="is-danger" onClick={() => deleteEffect("emitter", emitter.id)} data-testid="de-emitter-delete">삭제</button>
            <button type="button" onClick={() => setSelection({ kind: "effects" })}>목록</button>
          </div>
        </Section>
      );
    }
    const here = (place: string | undefined, objectId: string) => (!place || place === focusKey) && objects.some((object) => object.id === objectId);
    return (
      <Section title="균열 데칼 · 불/연기">
        <p className="de-hint">오브젝트 표면을 클릭해 찍습니다. 프리셋 오브젝트에 찍으면 그 오브젝트가 나오는 모든 방·통로(모든 레이아웃)에 함께 나옵니다.</p>
        <label className="de-row"><span>새 데칼 텍스처</span><select value={decalTexture} onChange={(event) => setDecalTexture(event.target.value)} data-testid="de-decal-new-texture">{DECAL_TEXTURE_CHOICES.map((path) => <option key={path} value={path}>{path}</option>)}</select></label>
        <div className="de-buttons">
          <button type="button" className={armed("add-decal") ? "is-on" : ""} onClick={() => setSurfaceAction(armed("add-decal") ? null : { mode: "add-decal" })} data-testid="de-decal-add">＋ 데칼 찍기</button>
          <button type="button" className={armed("add-emitter") ? "is-on" : ""} onClick={() => setSurfaceAction(armed("add-emitter") ? null : { mode: "add-emitter" })} data-testid="de-emitter-add">＋ 불·연기 찍기</button>
        </div>
        {surfaceAction && <p className="de-hint">뷰포트에서 표면을 클릭하세요 (Esc 취소).</p>}
        <h4>이 곳의 데칼 ({decals.filter((decal) => here(decal.place, decal.objectId)).length} / 전체 {decals.length})</h4>
        {decals.filter((decal) => here(decal.place, decal.objectId)).map((decal) => (
          <button key={decal.id} type="button" className="de-item" onClick={() => setSelection({ kind: "decal", id: decal.id })} data-decal-id={decal.id}>
            ▨ {decal.texture.replace("decals/", "")} · {objectName(decal.objectId)}{unsnapped.includes(decal.id) ? " ⚠" : ""}</button>
        ))}
        <h4>이 곳의 불·연기 ({emitters.filter((emitter) => here(emitter.place, emitter.objectId)).length} / 전체 {emitters.length})</h4>
        {emitters.filter((emitter) => here(emitter.place, emitter.objectId)).map((emitter) => (
          <button key={emitter.id} type="button" className="de-item" onClick={() => setSelection({ kind: "emitter", id: emitter.id })} data-emitter-id={emitter.id}>
            🔥 {objectName(emitter.objectId)}{emitter.enabled ? "" : " (꺼짐)"}</button>
        ))}
      </Section>
    );
  })();

  const inspector = effectsInspector ?? (() => {
    if (!selection) return <p className="de-hint">오브젝트, 생성 건물, 에셋 또는 Environment를 선택하세요.</p>;
    if (selection.kind === "environment") {
      const env = data.environment;
      const setEnv = (patch: Partial<typeof env>) => mutate((draft) => { Object.assign(draft.environment, patch); }, "Environment 변경");
      const color = (key: "skyTop" | "skyHorizon" | "ambientColor" | "ambientGroundColor" | "sunColor" | "fogColor", label: string) => (
        <label className="de-color"><span>{label}</span><input type="color" value={env[key]} onChange={(event) => setEnv({ [key]: event.target.value })} /></label>
      );
      return (
        <Section title={`Environment · ${target.label}`}>
          <p className="de-hint">Editor · Test Play · 실제 던전이 같은 값을 씁니다.</p>
          <p className="de-hint">이 던전에만 적용됩니다 (다른 층의 조명·안개는 그대로).</p>
          <label className="de-row"><span>하늘</span><select value={env.sky} onChange={(event) => setEnv({ sky: event.target.value as "gyeongseong" | "sunset" | "none" | "texture", ...(event.target.value === "texture" && !env.skyTexture ? { skyTexture: "sky/skysphere.png" } : {}) })} data-testid="de-sky"><option value="gyeongseong">기존 경성 하늘 (그라데이션)</option><option value="sunset">노을 하늘 (3단 그라데이션 + 해)</option><option value="texture">이미지 하늘 (SkySphere)</option><option value="none">하늘 없음 (배경색)</option></select></label>
          {env.sky === "texture" && <>
            <label className="de-row"><span>하늘 이미지</span><input type="text" value={env.skyTexture ?? ""} onChange={(event) => setEnv({ skyTexture: event.target.value })} data-testid="de-sky-texture" /></label>
            <NumberField label="지평선 위치 (0=위 1=아래)" value={env.skyHorizonV ?? 0.86} step={0.01} onCommit={(value) => setEnv({ skyHorizonV: Math.min(1, Math.max(0.3, value)) })} />
            <NumberField label="하늘 회전 (°)" value={env.skyYaw ?? 0} step={5} onCommit={(value) => setEnv({ skyYaw: value })} />
            <NumberField label="하늘 밝기" value={env.skyBrightness ?? 1} step={0.05} onCommit={(value) => setEnv({ skyBrightness: Math.max(0, value) })} />
            <label className="de-check"><input type="checkbox" checked={Boolean(env.skyMirror)} onChange={(event) => setEnv({ skyMirror: event.target.checked || undefined })} />좌우 반전</label>
          </>}
          {color("skyTop", "하늘 위")}
          {env.sky === "sunset" && <label className="de-color"><span>하늘 중간 (노을)</span><input type="color" value={env.skyMid ?? env.skyTop} onChange={(event) => setEnv({ skyMid: event.target.value })} /></label>}
          {color("skyHorizon", "하늘 지평선")}
          {env.sky === "sunset" && <label className="de-color"><span>해 빛무리</span><input type="color" value={env.sunGlow ?? "#ffd38a"} onChange={(event) => setEnv({ sunGlow: event.target.value })} /></label>}
          <NumberField label="해 방위각 (°, 0=북 90=동)" value={env.sunAzimuth ?? 250} step={5} onCommit={(value) => setEnv({ sunAzimuth: value })} />
          <NumberField label="해 높이 (°)" value={env.sunElevation ?? 60} step={2} onCommit={(value) => setEnv({ sunElevation: value })} />
          <label className="de-color"><span>바닥면 색</span><input type="color" value={env.groundColor ?? "#5d5560"} onChange={(event) => setEnv({ groundColor: event.target.value })} /></label>
          {color("ambientColor", "Ambient 색")}{color("ambientGroundColor", "Ambient 지면색")}
          <NumberField label="Ambient 세기" value={env.ambientIntensity} step={0.1} onCommit={(value) => setEnv({ ambientIntensity: value })} />
          {color("sunColor", "Directional 색")}
          <NumberField label="Directional 세기" value={env.sunIntensity} step={0.1} onCommit={(value) => setEnv({ sunIntensity: value })} />
          {color("fogColor", "안개 색")}
          <NumberField label="안개 near" value={env.fogNear} step={5} onCommit={(value) => setEnv({ fogNear: value })} />
          <NumberField label="안개 far" value={env.fogFar} step={5} onCommit={(value) => setEnv({ fogFar: value })} />
          <button type="button" onClick={() => mutate((draft) => { draft.environment = defaultData(target).environment; }, "Environment 기본값")}>기본값으로</button>
        </Section>
      );
    }
    if (selection.kind === "layout") {
      const scene = viewportRef.current?.getResolvedScene();
      const suppressed = scene?.placements.filter((placement) => placement.suppressed === "open-area" || placement.suppressed === "overlap").length ?? 0;
      return (
        <Section title="Street · Layout">
          <label className="de-row"><span>거리 구성</span><select value={data.streetMode} onChange={(event) => mutate((draft) => { draft.streetMode = event.target.value as "procedural" | "data"; }, `거리 구성: ${event.target.value}`)} data-testid="de-street-mode">
            <option value="procedural">기존 자동 배치 (생성기 건물·도로)</option><option value="data">편집 데이터 (프리셋으로 전부 구성)</option></select></label>
          <p className="de-hint">편집 데이터: 방 프리셋 + 통로 프리셋 + 방/통로별 변경이 거리 전체를 만듭니다. 시드·레이아웃이 바뀌어도 같은 프리셋이 적용되고, 길·방을 가리는 건물은 그 배치에서만 자동으로 빠집니다 (빨간 점선).</p>
          {data.streetMode === "procedural" && <button type="button" onClick={convertStreet} data-testid="de-convert">기존 자동 배치를 편집 데이터로 변환</button>}
          <dl className="de-dl"><dt>미리보기 시드</dt><dd>{preview.runSeed}</dd><dt>Layout</dt><dd>{preview.layout ? `${preview.layout.presetId} · ${preview.layout.variant}${preview.layout.fallback !== "none" ? ` · fallback ${preview.layout.fallback}` : ""}` : "기존 템플릿"}</dd>
            <dt>방 / 통로</dt><dd>{preview.map.rooms.length} / {streetKeys.length}</dd><dt>배치 / 제외</dt><dd>{scene ? `${scene.placements.length} / ${suppressed}` : "-"}</dd></dl>
          <p className="de-hint">🔒 방 연결·전투·이벤트·마지막 방 조건은 생성기가 정합니다 (레이아웃은 모양만 바꿉니다).</p>
        </Section>
      );
    }
    if (selection.kind === "marker") {
      return (
        <Section title={`Gameplay Marker · ${selection.name}`}>
          <p className="de-hint">🔒 읽기 전용 — 방 ID·연결, 필수 전투, 이벤트 순서, 퀘스트 플래그, 마지막 방 해금 조건, 전투·보상 규칙은 생성기와 스토리 데이터가 정합니다. 이 위치들은 매 회차 생성되므로 에디터에서 고정하지 않습니다.</p>
          {focusRoom && <dl className="de-dl"><dt>현재 방</dt><dd>{focusRoom.id}</dd><dt>방 중심 (월드)</dt><dd>{fmt(focusRoom.position.x)}, {fmt(focusRoom.position.z)}</dd>
            <dt>카메라 정지 위치</dt><dd>{focusRoom.explorationCameraPose.position.map(fmt).join(", ")}</dd>
            {(focusRoom.combatConfig ?? focusRoom.eliteConfig) && <><dt>몬스터 위치</dt><dd>{(focusRoom.combatConfig ?? focusRoom.eliteConfig)!.monsterPosition.map(fmt).join(", ")}</dd></>}</dl>}
        </Section>
      );
    }
    if (selection.kind === "building") {
      const model = selection.model;
      const replacement = data.modelReplacements[model];
      return (
        <Section title={`생성 건물 · ${BUILTIN_NAMES[model]} (${model})`}>
          <p className="de-hint">거리 생성기가 배치하는 기존 건물입니다. 위치는 매 회차 생성되며, 이 던전에서만 모델을 일괄 교체할 수 있습니다 (원본 파일·다른 층 영향 없음).</p>
          <label className="de-row"><span>교체 모델</span>
            <select value={replacement?.asset ?? ""} onChange={(event) => mutate((draft) => {
              if (!event.target.value) delete draft.modelReplacements[model];
              else draft.modelReplacements[model] = { asset: event.target.value, fit: replacement?.fit ?? "height", collider: replacement?.collider ?? "keep" };
            }, event.target.value ? `${BUILTIN_NAMES[model]} → ${assetName(event.target.value)} 일괄 교체` : `${BUILTIN_NAMES[model]} 원래 모델로`)}>
              <option value="">(원래 모델)</option>
              {data.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}
            </select></label>
          {replacement && <>
            <label className="de-row"><span>맞춤</span><select value={replacement.fit} onChange={(event) => mutate((draft) => { draft.modelReplacements[model]!.fit = event.target.value as "height" | "footprint"; }, "교체 맞춤 변경")}>
              <option value="height">원래 높이에 맞춤</option><option value="footprint">원래 바닥 면적 안에 맞춤</option></select></label>
            <label className="de-row"><span>Collider</span><select value={replacement.collider} onChange={(event) => mutate((draft) => { draft.modelReplacements[model]!.collider = event.target.value as "keep" | "regenerate"; }, "교체 콜라이더 변경")}>
              <option value="keep">기존 유지 (생성기 바닥 면적)</option><option value="regenerate">새 모델에 맞게 재생성</option></select></label>
            {replacementRatio !== null && (replacementRatio > 1.25 || replacementRatio < 0.8) && <p className="de-warn">⚠ 교체 모델 크기가 원래 바닥 면적의 {Math.round(replacementRatio * 100)}% 입니다. 길을 막거나 틈이 생길 수 있습니다 — 맞춤 방식이나 Import 설정(회전·축)을 조정하세요.</p>}
          </>}
        </Section>
      );
    }
    if (selection.kind === "asset") {
      const asset = data.assets.find((candidate) => candidate.id === selection.id);
      if (!asset) return null;
      const info = assetInfo[asset.id];
      const images = asset.files.filter((path) => IMAGE_EXTENSIONS.test(path));
      const setAsset = (patch: Partial<DungeonEditorAsset>, label: string, refresh = true) => {
        mutate((draft) => { const found = draft.assets.find((candidate) => candidate.id === asset.id); if (found) Object.assign(found, patch); }, label);
        if (refresh) window.setTimeout(() => { viewportRef.current?.refreshAsset(asset.id); setAssetInfo((current) => { const next = { ...current }; delete next[asset.id]; return next; }); }, 0);
      };
      const t = asset.importTransform;
      return (
        <Section title={`Asset · ${asset.name}`}>
          {info?.thumbnail && <img className="de-asset-preview" src={info.thumbnail} alt="" />}
          <label className="de-row"><span>이름</span><input value={asset.name} onChange={(event) => setAsset({ name: event.target.value }, "에셋 이름 변경", false)} /></label>
          <label className="de-row"><span>분류</span><select value={asset.category} onChange={(event) => setAsset({ category: event.target.value as EditorCategory }, "에셋 분류 변경", false)}>{EDITOR_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>)}</select></label>
          <dl className="de-dl"><dt>형식</dt><dd>{asset.format.toUpperCase()} · {asset.entry}</dd>
            {asset.stats && <><dt>정점 / 삼각형</dt><dd>{asset.stats.vertices.toLocaleString()} / {asset.stats.triangles.toLocaleString()}</dd><dt>텍스처 최대</dt><dd>{asset.stats.maxTexture}px</dd><dt>파일 크기</dt><dd>{(asset.stats.bytes / 1048576).toFixed(2)} MB</dd>
              <dt>원본 크기</dt><dd>{asset.stats.size.map(fmt).join(" × ")} → ×{t.scale} = {asset.stats.size.map((v) => fmt(v * t.scale)).join(" × ")}</dd></>}
          </dl>
          <h4>Import 보정</h4>
          <NumberField label="Import scale" value={t.scale} step={0.01} onCommit={(value) => value > 0 && setAsset({ importTransform: { ...t, scale: value } }, "Import scale")} />
          <div className="de-buttons"><button type="button" onClick={() => setAsset({ importTransform: { ...t, scale: 0.01 } }, "Import scale 0.01 (cm→m)")}>×0.01 (cm→m)</button><button type="button" onClick={() => setAsset({ importTransform: { ...t, scale: 1 } }, "Import scale 1")}>×1</button></div>
          <label className="de-row"><span>Up axis</span><select value={t.upAxis} onChange={(event) => setAsset({ importTransform: { ...t, upAxis: event.target.value as "y" | "z" } }, "Up axis 보정")}><option value="y">Y-up (기본, glTF)</option><option value="z">Z-up (Blender 등) → −90° X</option></select></label>
          <Vec3Field label="회전 보정 (°)" value={t.rotation} step={15} onCommit={(value) => setAsset({ importTransform: { ...t, rotation: value } }, "회전 보정")} />
          <label className="de-check"><input type="checkbox" checked={t.groundAlign} onChange={(event) => setAsset({ importTransform: { ...t, groundAlign: event.target.checked } }, "바닥 정렬")} /> 바닥 높이 정렬 (가장 낮은 점 = 0)</label>
          <label className="de-check"><input type="checkbox" checked={t.center} onChange={(event) => setAsset({ importTransform: { ...t, center: event.target.checked } }, "중심 정렬")} /> 가로·세로 중심 정렬</label>
          <AutoSize asset={asset} onApply={(scale) => setAsset({ importTransform: { ...t, scale } }, "자동 크기 보정")} measure={async () => {
            const model = await loadAssetModel(source, asset); const instance = instantiateModel(model, { ...t, scale: 1 });
            const THREE = await import("three"); const size = new THREE.Box3().setFromObject(instance).getSize(new THREE.Vector3()); return size.y;
          }} />
          <h4>재질 텍스처 (수동 연결)</h4>
          {images.length === 0 && <p className="de-hint">이 에셋에 함께 가져온 이미지가 없습니다 (내장 텍스처는 자동 연결).</p>}
          {images.length > 0 && TEXTURE_SLOTS.map((slot) => (
            <label key={slot} className="de-row"><span>{slot}</span><select value={asset.textures?.[slot] ?? ""} onChange={(event) => {
              const textures = { ...(asset.textures ?? {}) }; if (event.target.value) textures[slot] = event.target.value; else delete textures[slot];
              setAsset({ textures }, `텍스처 ${slot} 연결`);
            }}><option value="">(자동)</option>{images.map((path) => <option key={path} value={path}>{path.split("/").slice(2).join("/")}</option>)}</select></label>
          ))}
          {info?.error && <p className="de-warn">❌ 불러오기 실패: {info.error}</p>}
          {info?.warnings.map((warning) => <p key={warning} className="de-warn">⚠ {warning}</p>)}
          <div className="de-buttons"><button type="button" onClick={() => placeAsset(asset.id)}>{editScope === "instance" ? "이 곳에 배치" : "현재 프리셋에 배치"}</button>
            <button type="button" className="is-danger" onClick={() => {
              const used = Object.values(data.presets).flat().some((object) => object.asset === asset.id) || Object.values(data.modelReplacements).some((replacement) => replacement?.asset === asset.id)
                || Object.values(data.instanceOverrides).some((place) => place.extra.some((object) => object.asset === asset.id) || Object.values(place.objects).some((change) => change.asset === asset.id));
              if (used) { say("사용 중인 에셋은 삭제할 수 없습니다 (배치·교체를 먼저 해제)."); return; }
              mutate((draft) => { draft.assets = draft.assets.filter((candidate) => candidate.id !== asset.id); }, `에셋 삭제: ${asset.name}`);
              setSelection(null);
            }}>에셋 삭제</button></div>
        </Section>
      );
    }
    if (!selectedObjects.length) return <p className="de-hint">선택한 오브젝트가 이 프리셋 / 이 곳에 없습니다.</p>;
    if (!single) {
      return (
        <Section title={`${selectedObjects.length}개 선택`}>
          <p className="de-hint">여러 오브젝트는 함께 이동만 할 수 있습니다 (W). 회전·크기는 하나씩 조정하세요.</p>
          <div className="de-buttons"><button type="button" onClick={duplicateSelected}>복제 (Ctrl+D)</button><button type="button" className="is-danger" onClick={deleteSelected}>삭제 (Del)</button></div>
        </Section>
      );
    }
    const o = single;
    const uniform = o.scale[0] === o.scale[1] && o.scale[1] === o.scale[2];
    return (
      <Section title={`Object · ${o.name}`}>
        <label className="de-row"><span>Name</span><input value={o.name} onChange={(event) => updateObject(o.id, { name: event.target.value })} /></label>
        <label className="de-row"><span>분류</span><select value={o.category} onChange={(event) => updateObject(o.id, { category: event.target.value as EditorCategory }, "분류 변경")}>{EDITOR_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>)}</select></label>
        <dl className="de-dl"><dt>Model</dt><dd>{assetName(o.asset)}</dd><dt>ID</dt><dd>{o.id}</dd>
          <dt>World (이 곳)</dt><dd>{(viewportRef.current?.worldPositionOf(o.id) ?? worldOf(o.position)).map(fmt).join(", ")}</dd>
          {worldSize && <><dt>Bounding Box</dt><dd>{worldSize.map(fmt).join(" × ")}</dd></>}</dl>
        {o.locked && <p className="de-hint">🔒 잠김 — 수정하려면 잠금을 해제하세요.</p>}
        <p className={`de-scope-note ${isExtra(o.id) ? "is-extra" : editScope === "instance" ? "is-instance" : ""}`}>
          {isExtra(o.id) ? `◆ ${focusKey} 전용 오브젝트 (이 곳에만 있음)` : editScope === "instance" ? `이 곳만 편집: 위치·회전·크기·모델·표시가 ${focusKey}에만 적용됩니다.` : `프리셋 편집: ${DUNGEON_PRESET_LABELS[presetId]}의 모든 곳에 적용됩니다.`}
          {!isExtra(o.id) && overrideOf(o.id) && <> · ✎ 이 곳에서 바뀐 값: {Object.keys(overrideOf(o.id)!).join(", ")} <button type="button" onClick={() => resetOverride(o.id)}>이 곳 변경 되돌리기</button></>}
        </p>
        <Vec3Field label={presetId === "street" ? "Position (통로 좌표)" : "Position (방 좌표)"} value={o.position} step={grid || 0.1} disabled={o.locked} onCommit={(value) => updateObject(o.id, { position: value }, "위치 변경")} />
        <Vec3Field label="Rotation (°)" value={o.rotation.map(toDegrees) as Vec3} step={rotationSnap || 1} disabled={o.locked} onCommit={(value) => updateObject(o.id, { rotation: value.map(toRadians) as Vec3 }, "회전 변경")} />
        <Vec3Field label="Scale" value={o.scale} step={0.05} disabled={o.locked} onCommit={(value) => updateObject(o.id, { scale: value.map((v) => v === 0 ? 0.001 : v) as Vec3 }, "크기 변경")} />
        <NumberField label="Uniform scale" value={uniform ? o.scale[0] : o.scale[1]} step={0.05} disabled={o.locked} onCommit={(value) => value !== 0 && updateObject(o.id, { scale: [value, value, value] }, "균일 크기")} />
        <label className="de-check"><input type="checkbox" checked={o.visible} onChange={(event) => updateObject(o.id, { visible: event.target.checked }, "표시 변경")} /> Visible{editScope === "instance" && !isExtra(o.id) ? " (이 곳만)" : ""}</label>
        <label className="de-check"><input type="checkbox" checked={o.locked} onChange={(event) => updateObject(o.id, { locked: event.target.checked }, "잠금 변경")} /> Locked</label>
        {presetId !== "street" && !isExtra(o.id) && <>
          <h4>표시 조건 (방 프리셋)</h4>
          <label className="de-row"><span>조건</span><select value={o.when ?? "always"} onChange={(event) => { const when = event.target.value as PlacementRule; updateObject(o.id, { when, side: when === "closed" || when === "open" ? o.side ?? "n" : undefined, corner: when === "corner" ? o.corner ?? "ne" : undefined }, "표시 조건"); }}>
            {(Object.keys(RULE_LABELS) as PlacementRule[]).map((rule) => <option key={rule} value={rule}>{RULE_LABELS[rule]}</option>)}</select></label>
          {(o.when === "closed" || o.when === "open") && <label className="de-row"><span>변</span><select value={o.side ?? "n"} onChange={(event) => updateObject(o.id, { side: event.target.value as RoomSide }, "표시 조건 변")}>{ROOM_SIDES.map((side) => <option key={side} value={side}>{SIDE_LABELS[side]}</option>)}</select></label>}
          {o.when === "corner" && <label className="de-row"><span>모서리</span><select value={o.corner ?? "ne"} onChange={(event) => updateObject(o.id, { corner: event.target.value as RoomCorner }, "표시 조건 모서리")}>{ROOM_CORNERS.map((corner) => <option key={corner} value={corner}>{corner.toUpperCase()}</option>)}</select></label>}
        </>}
        {presetId === "street" && !isExtra(o.id) && <>
          <h4>통로 배치</h4>
          <NumberField label="반복 간격 (0 = 한 번)" value={o.repeat ?? 0} step={1} onCommit={(value) => updateObject(o.id, { repeat: value > 0.5 ? value : undefined }, "반복 간격")} />
          <label className="de-check"><input type="checkbox" checked={Boolean(o.stretch)} onChange={(event) => updateObject(o.id, { stretch: event.target.checked || undefined }, "통로 길이에 맞춤")} /> 통로 길이에 맞춰 늘이기 (바닥 타일)</label>
        </>}
        <h4>타일 (바닥 · 보도)</h4>
        <label className="de-check"><input type="checkbox" checked={Boolean(o.tiling)} onChange={(event) => updateObject(o.id, { tiling: event.target.checked ? { size: [12, 12], step: [3, 3] } : undefined }, "타일 배치")} /> 모델을 격자로 깔기</label>
        {o.tiling && <div className="de-vec"><strong>영역 / 간격</strong>
          <NumberField label="W" value={o.tiling.size[0]} step={1} onCommit={(value) => value > 0 && updateObject(o.id, { tiling: { ...o.tiling!, size: [value, o.tiling!.size[1]] } }, "타일 영역")} />
          <NumberField label="D" value={o.tiling.size[1]} step={1} onCommit={(value) => value > 0 && updateObject(o.id, { tiling: { ...o.tiling!, size: [o.tiling!.size[0], value] } }, "타일 영역")} />
          <NumberField label="step" value={o.tiling.step[0]} step={0.5} onCommit={(value) => value > 0 && updateObject(o.id, { tiling: { ...o.tiling!, step: [value, value] } }, "타일 간격")} />
        </div>}
        <h4>Collision</h4>
        <label className="de-check"><input type="checkbox" checked={o.collider.enabled} onChange={(event) => updateObject(o.id, { collider: { ...o.collider, enabled: event.target.checked } }, "Collision 변경")} /> Collision enabled (Box)</label>
        {o.collider.enabled && <>
          <Vec3Field label="Collider center (로컬)" value={o.collider.center} step={0.1} onCommit={(value) => updateObject(o.id, { collider: { ...o.collider, center: value } }, "Collider center")} />
          <Vec3Field label="Collider size (로컬)" value={o.collider.size} step={0.1} onCommit={(value) => updateObject(o.id, { collider: { ...o.collider, size: value.map((v) => Math.max(0.01, Math.abs(v))) as Vec3 } }, "Collider size")} />
          <button type="button" onClick={() => { const m = viewportRef.current?.measureLocal(o.id); if (m) updateObject(o.id, { collider: { ...o.collider, center: m.center, size: m.size } }, "Collider 자동 생성 (Bounding Box)"); }}>Bounding Box로 자동 생성</button>
        </>}
        <h4>Replace Model</h4>
        <label className="de-row"><span>새 모델</span><select value={replaceTarget.asset} onChange={(event) => setReplaceTarget((current) => ({ ...current, asset: event.target.value }))}>
          <option value="">선택…</option>{[...BUILDING_MODEL_IDS, ...BUILTIN_TILE_IDS].map((id) => <option key={id} value={`builtin:${id}`}>기존: {BUILTIN_NAMES[id]}</option>)}{data.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label>
        <label className="de-check"><input type="checkbox" checked={replaceTarget.all} onChange={(event) => setReplaceTarget((current) => ({ ...current, all: event.target.checked }))} /> 같은 모델을 쓰는 오브젝트 모두 (이 던전 전체 — 프리셋·방별 배치 포함)</label>
        <label className="de-row"><span>Collider</span><select value={replaceTarget.collider} onChange={(event) => setReplaceTarget((current) => ({ ...current, collider: event.target.value as "keep" | "regenerate" }))}><option value="keep">기존 유지</option><option value="regenerate">새 모델에 맞게 재생성</option></select></label>
        <button type="button" disabled={!replaceTarget.asset || replaceTarget.asset === o.asset} onClick={() => {
          const from = o.asset, to = replaceTarget.asset;
          const before = viewportRef.current?.measureWorld(o.id);
          const changed: string[] = [];
          // keep the placed size: the new model's scale is fitted to the old model's world height (builtin Tripo
          // buildings are height-1 models scaled up, the new assets are in metres)
          const sizeOf = createSizeOf(data);
          const fitScale = (scale: Vec3): Vec3 => {
            const a = sizeOf(from), b = sizeOf(to);
            if (!a || !b || b[1] <= 0) return scale;
            const k = a[1] / b[1];
            return scale.map((v) => Math.round(v * k * 10000) / 10000) as Vec3;
          };
          if (replaceTarget.all) {
            mutate((draft) => {
              for (const object of [...Object.values(draft.presets).flat(), ...Object.values(draft.instanceOverrides).flatMap((place) => place.extra)]) {
                if (object.id === o.id || object.asset === from) { object.asset = to; object.scale = fitScale(object.scale); changed.push(object.id); }
              }
              for (const place of Object.values(draft.instanceOverrides)) for (const change of Object.values(place.objects)) if (change.asset === from) { change.asset = to; if (change.scale) change.scale = fitScale(change.scale); }
            }, `모델 교체: ${assetName(from)} → ${assetName(to)} (전체, ID·위치·회전 유지, 높이 맞춤)`);
          } else {
            // one object: preset (every place) or this place only, by the edit scope; the old model is never left behind
            updateObject(o.id, { asset: to, scale: fitScale(o.scale) }, `모델 교체: ${assetName(from)} → ${assetName(to)} (${editScope === "instance" && !isExtra(o.id) ? `${focusKey}만` : "1개"}, ID·위치·회전 유지, 높이 맞춤)`);
            changed.push(o.id);
          }
          window.setTimeout(() => {
            const after = viewportRef.current?.measureWorld(o.id);
            if (before && after) {
              const ratio = Math.max(...after.map((v, i) => v / Math.max(0.01, before[i])));
              if (ratio > 1.25 || ratio < 0.8) say(`⚠ 교체 후 가로·세로 크기가 ${Math.round(ratio * 100)}% 입니다 (높이는 맞춤) — 길을 가리면 그 배치에서 자동으로 빠집니다. 필요하면 Scale을 조정하세요.`);
            }
            if (replaceTarget.collider === "regenerate") changed.forEach((id) => autoCollider(id));
          }, 1500);
        }}>교체</button>
        <div className="de-buttons"><button type="button" onClick={() => viewportRef.current?.frameSelected()}>Frame (F)</button><button type="button" onClick={duplicateSelected}>복제</button><button type="button" className="is-danger" onClick={deleteSelected}>삭제</button></div>
      </Section>
    );
  })();

  const renderInfo = viewportRef.current?.getRenderInfo();
  return (
    <main className="dungeon-editor" data-testid="dungeon-editor" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
      <header className="de-toolbar">
        <strong className="de-title">3D Dungeon Editor</strong>
        <select aria-label="Dungeon" value={target.dungeonId} onChange={(event) => { const next = DUNGEON_EDITOR_TARGETS.find((t) => t.dungeonId === event.target.value); if (next) setTarget(next); }}>
          {DUNGEON_EDITOR_TARGETS.map((t) => <option key={t.dungeonId} value={t.dungeonId}>{t.label}</option>)}
        </select>
        <select aria-label="Preset" value={presetId} onChange={(event) => { setPresetId(event.target.value as DungeonPresetId); setFocusIndex(0); setSelection(null); }}>
          {DUNGEON_PRESET_IDS.map((id) => <option key={id} value={id}>{DUNGEON_PRESET_LABELS[id]} ({data.presets[id].length})</option>)}
        </select>
        <select aria-label="미리보기 방" value={focusIndex} onChange={(event) => setFocusIndex(Number(event.target.value))}>
          {presetId === "street"
            ? streetKeys.map((key, index) => <option key={key} value={index}>통로 {index + 1}/{streetKeys.length} · {key.replace(/room-/g, "")}</option>)
            : presetRooms.map((room, index) => <option key={room.id} value={index}>방 {index + 1}/{presetRooms.length} · {room.id.replace(/^room-/, "")}</option>)}
        </select>
        <div className="de-scope" role="radiogroup" aria-label="편집 범위">
          <button type="button" className={editScope === "preset" ? "is-on" : ""} onClick={() => setEditScope("preset")} title="같은 유형의 모든 방 / 모든 통로에 적용" data-testid="de-scope-preset">프리셋 전체</button>
          <button type="button" className={editScope === "instance" ? "is-on" : ""} onClick={() => setEditScope("instance")} title="지금 보고 있는 방(방 ID) 또는 통로 하나에만 적용" data-testid="de-scope-instance">이 곳만</button>
        </div>
        <span className="de-sep" />
        <select aria-label="Layout Preset" value={layoutChoice} onChange={(event) => { setLayoutChoice(Number(event.target.value)); setFocusIndex(0); }} data-testid="de-layout">
          <option value={-1}>Layout: 시드로 선택</option>
          {DUNGEON_LAYOUT_PRESETS.map((preset, index) => <option key={preset.id} value={index}>Layout {preset.label}</option>)}
          <option value={-2}>Layout: 기존 템플릿</option>
        </select>
        <input className="de-seed" aria-label="Seed" value={seedText} onChange={(event) => setSeedText(event.target.value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24))} data-testid="de-seed" />
        <button type="button" onClick={() => setSeedText(Math.random().toString(36).slice(2, 8))} data-testid="de-random-seed">Random Seed</button>
        <button type="button" onClick={() => viewportRef.current?.frameAll()} data-testid="de-frame-all">전체 경로 보기</button>
        <span className="de-sep" />
        <label className="de-file">Import Model<input type="file" multiple accept=".fbx,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.tga" onChange={onPickFiles} data-testid="de-import-model" /></label>
        <label className="de-file">폴더<input type="file" multiple onChange={onPickFiles} {...{ webkitdirectory: "" }} /></label>
        <label className="de-file">Import ZIP<input type="file" accept=".zip" onChange={onPickFiles} data-testid="de-import-zip" /></label>
        <span className="de-sep" />
        <button type="button" onClick={() => void saveProject()} data-testid="de-save">Save Project{dirty ? " *" : ""}</button>
        <button type="button" onClick={() => void loadProject()} data-testid="de-load">Load Project</button>
        <button type="button" onClick={() => void loadDeployed()}>배포 데이터 불러오기</button>
        <span className="de-sep" />
        <button type="button" onClick={undo} disabled={!past.length} title="Ctrl+Z">Undo</button>
        <button type="button" onClick={redo} disabled={!future.length} title="Ctrl+Y / Ctrl+Shift+Z">Redo</button>
        <span className="de-sep" />
        {(["translate", "rotate", "scale"] as const).map((mode, index) => <button key={mode} type="button" className={gizmo === mode ? "is-on" : ""} onClick={() => setGizmo(mode)} title={"WER"[index]}>{["이동 W", "회전 E", "크기 R"][index]}</button>)}
        <select aria-label="Grid Snap" value={grid} onChange={(event) => setGrid(Number(event.target.value))}>{GRID_OPTIONS.map((value) => <option key={value} value={value}>{value ? `Grid ${value}` : "Grid 끔"}</option>)}</select>
        <select aria-label="Rotation Snap" value={rotationSnap} onChange={(event) => setRotationSnap(Number(event.target.value))}>{ROTATION_OPTIONS.map((value) => <option key={value} value={value}>{value ? `회전 ${value}°` : "회전 스냅 끔"}</option>)}</select>
        <select aria-label="View" value={view} onChange={(event) => setView(event.target.value as ViewMode)}><option value="persp">Perspective</option><option value="top">Top</option><option value="front">Front</option><option value="side">Side</option></select>
        <label className="de-check"><input type="checkbox" checked={showColliders} onChange={(event) => setShowColliders(event.target.checked)} />Collider</label>
        <label className="de-check"><input type="checkbox" checked={showMarkers} onChange={(event) => setShowMarkers(event.target.checked)} />Markers</label>
        <label className="de-check" title="편집 화면에서만 안개를 끕니다 (데이터·게임에는 영향 없음)"><input type="checkbox" checked={fogPreview} onChange={(event) => setFogPreview(event.target.checked)} />안개</label>
        <span className="de-sep" />
        <button type="button" onClick={startWalk} data-testid="de-walk">Walk 테스트</button>
        <button type="button" onClick={testPlayGame} data-testid="de-testplay">Test Play</button>
        <button type="button" onClick={() => void exportZip()} data-testid="de-export">Export Dungeon ZIP</button>
        <button type="button" className="de-exit" onClick={() => { if (!dirty || window.confirm("저장하지 않은 변경 사항이 있습니다. 나갈까요?")) onExit(); }}>나가기</button>
      </header>

      <aside className="de-hierarchy">
        <h2>Hierarchy · {DUNGEON_PRESET_LABELS[presetId]}</h2>
        <p className="de-hint">◆ = {focusKey || "이 곳"} 전용 오브젝트 · ✎ = 이 곳에서만 바뀐 프리셋 오브젝트</p>
        {hierarchy.map(({ category, items }) => (
          <div key={category} className="de-group">
            <h3>{CATEGORY_LABELS[category]} <small>{items.length}</small></h3>
            {category === "building" && data.streetMode === "procedural" && BUILDING_MODEL_IDS.map((model) => (
              <button key={model} type="button" className={`de-item is-generated ${selection?.kind === "building" && selection.model === model ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "building", model })}>
                🏠 생성: {BUILTIN_NAMES[model]}{data.modelReplacements[model] ? ` → ${assetName(data.modelReplacements[model]!.asset)}` : ""}
              </button>
            ))}
            {category === "environment" && <button type="button" className={`de-item ${selection?.kind === "environment" ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "environment" })} data-testid="de-environment">☀ Sky · Light · Fog</button>}
            {category === "environment" && <button type="button" className={`de-item ${selection?.kind === "effects" || selection?.kind === "decal" || selection?.kind === "emitter" ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "effects" })} data-testid="de-effects">🔥 균열 데칼 · 불/연기 ({data.decals?.length ?? 0} / {data.emitters?.length ?? 0})</button>}
            {category === "environment" && <button type="button" className={`de-item ${selection?.kind === "layout" ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "layout" })} data-testid="de-layout-panel">🗺 Street · Layout ({data.streetMode === "data" ? "편집 데이터" : "기존 자동 배치"})</button>}
            {items.map((object) => (
              <div key={object.id} className={`de-item ${selection?.kind === "objects" && selection.ids.includes(object.id) ? "is-selected" : ""} ${object.visible ? "" : "is-hidden"}`} data-object-id={object.id}>
                <button type="button" className="de-icon" title="표시/숨김" onClick={() => updateObject(object.id, { visible: !object.visible }, "표시 변경")}>{object.visible ? "👁" : "◌"}</button>
                <button type="button" className="de-icon" title="잠금" onClick={() => updateObject(object.id, { locked: !object.locked }, "잠금 변경")}>{object.locked ? "🔒" : "🔓"}</button>
                {renaming === object.id
                  ? <input autoFocus defaultValue={object.name} onBlur={(event) => { updateObject(object.id, { name: event.target.value || object.name }, "이름 변경"); setRenaming(null); }} onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} />
                  : <button type="button" className="de-name" onClick={(event) => selectObject(object.id, event.shiftKey || event.ctrlKey)} onDoubleClick={() => setRenaming(object.id)}>
                      {object.name}{isExtra(object.id) ? " ◆" : overrideOf(object.id) ? " ✎" : ""}{object.when && object.when !== "always" ? ` · ${object.when === "corner" ? object.corner : `${object.when}:${object.side}`}` : ""}
                    </button>}
              </div>
            ))}
          </div>
        ))}
        <div className="de-group">
          <h3>Gameplay Markers 🔒</h3>
          {["Player Spawn", "Monster Spawn", "Room Boundary", "Event Trigger", "Door / Passage", "Dungeon Exit"].map((name) => (
            <button key={name} type="button" className={`de-item is-marker ${selection?.kind === "marker" && selection.name === name ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "marker", name })}>{name}</button>
          ))}
        </div>
        <div className="de-buttons"><button type="button" disabled={!selectedObjects.length} onClick={duplicateSelected}>복제</button><button type="button" disabled={!selectedObjects.length} className="is-danger" onClick={deleteSelected}>삭제</button></div>
      </aside>

      <section className="de-viewport" ref={viewportHost} data-testid="de-viewport">
        <div className="de-viewport-status">
          {focusRoom ? `${DUNGEON_PRESET_LABELS[presetId]} · ${focusRoom.id} · 방 중심(월드) ${fmt(Math.round(focusRoom.position.x / CELL) * CELL)}, ${fmt(Math.round(focusRoom.position.z / CELL) * CELL)}` : focusStreet ? `통로 ${focusStreet}` : "이 프리셋의 방이 미리보기 회차에 없습니다"}
          <span> · Layout {preview.layout ? `${preview.layout.presetId}${preview.layout.fallback !== "none" ? ` (${preview.layout.fallback})` : ""}` : "기존 템플릿"} · 방 {preview.map.rooms.length}</span>
          <span className={editScope === "instance" ? "de-scope-badge is-instance" : "de-scope-badge"}> · 편집 범위: {editScope === "instance" ? `이 곳만 (${focusKey})` : "프리셋 전체"}</span>
          {renderInfo && <span> · draw {renderInfo.calls} · tri {renderInfo.triangles.toLocaleString()}</span>}
          <span> · 좌표: 방 = 방 중심 기준 · 통로 = 통로 중앙 기준(+Z = 통로 방향)</span>
        </div>
        {walking && <div className="de-walk-hint">Walk 테스트 — WASD 이동 · Shift 빠르게 · 마우스 시점 · Esc 종료 (게임 카메라 높이·시야각 64°, 콜라이더 충돌)</div>}
        {busy && <div className="de-busy">{busy}</div>}
      </section>

      <aside className="de-inspector">
        <h2>Inspector</h2>
        {inspector}
        {warnings.length > 0 && (
          <Section title={`접근성 경고 (${warnings.length})`}>
            {warnings.slice(0, 12).map((warning, index) => <p key={index} className="de-warn">⚠ [{DUNGEON_PRESET_LABELS[warning.preset]} · {warning.roomId}] {warning.text}</p>)}
          </Section>
        )}
      </aside>

      <footer className="de-library">
        <div className="de-library-bar">
          <h2>Asset Library</h2>
          <input type="search" placeholder="검색" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select value={libraryCategory} onChange={(event) => setLibraryCategory(event.target.value as EditorCategory | "all")}><option value="all">전체</option>{EDITOR_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>)}</select>
          <span className="de-hint">클릭: 설정 · 더블클릭: 현재 프리셋에 배치 (같은 모델은 한 번만 읽고 공유)</span>
        </div>
        <div className="de-library-items">
          {builtinShown.map((id) => (
            <button key={id} type="button" className="de-card is-builtin" onDoubleClick={() => placeAsset(`builtin:${id}`)} onClick={() => setSelection({ kind: "building", model: id })} title="기존 경성 건물">
              {builtinThumbs[id] ? <img src={builtinThumbs[id]} alt="" /> : <span className="de-thumb">🏠</span>}
              <strong>{BUILTIN_NAMES[id]}</strong><small>기존 · Buildings</small>
            </button>
          ))}
          {builtinTilesShown.map((id) => (
            <button key={id} type="button" className="de-card is-builtin" onDoubleClick={() => placeAsset(`builtin:${id}`)} title="기존 도로 타일 (3 × 3 칸)">
              {builtinThumbs[id] ? <img src={builtinThumbs[id]} alt="" /> : <span className="de-thumb">▦</span>}
              <strong>{BUILTIN_NAMES[id]}</strong><small>기존 · Roads</small>
            </button>
          ))}
          {assetsShown.map((asset) => {
            const info = assetInfo[asset.id];
            return (
              <button key={asset.id} type="button" data-testid={`de-asset-${asset.id}`} className={`de-card ${selection?.kind === "asset" && selection.id === asset.id ? "is-selected" : ""} ${info?.error ? "is-error" : ""}`}
                onClick={() => setSelection({ kind: "asset", id: asset.id })} onDoubleClick={() => placeAsset(asset.id)}>
                {info?.thumbnail ? <img src={info.thumbnail} alt="" /> : <span className="de-thumb">{info?.loading ? "…" : info?.error ? "✖" : "▣"}</span>}
                <strong>{asset.name}</strong>
                <small>{asset.format.toUpperCase()} · {CATEGORY_LABELS[asset.category]}{asset.stats ? ` · ${asset.stats.triangles.toLocaleString()} tri` : ""}{info?.warnings.length ? ` · ⚠${info.warnings.length}` : ""}</small>
              </button>
            );
          })}
          <label className="de-card is-drop">＋ 모델 / ZIP<br />끌어다 놓기<input type="file" multiple accept=".fbx,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.tga,.zip" onChange={onPickFiles} /></label>
        </div>
        <ol className="de-log" aria-live="polite">{log.slice(0, 6).map((line, index) => <li key={index}>{line}</li>)}</ol>
      </footer>

      {importDialog && (
        <div className="de-dialog-backdrop" role="dialog" aria-modal="true">
          <div className="de-dialog">
            <h2>ZIP / 폴더 안의 모델 {importDialog.models.length}개</h2>
            <p className="de-hint">등록할 모델을 고르세요. 텍스처·.bin 파일은 상대 경로 그대로 함께 저장됩니다.</p>
            <ul>{importDialog.models.map((path) => (
              <li key={path}><label className="de-check"><input type="checkbox" checked={importDialog.selected.has(path)} onChange={(event) => {
                const selected = new Set(importDialog.selected); if (event.target.checked) selected.add(path); else selected.delete(path);
                setImportDialog({ ...importDialog, selected });
              }} /> {path}</label></li>
            ))}</ul>
            <label className="de-row"><span>분류</span><select value={importDialog.category} onChange={(event) => setImportDialog({ ...importDialog, category: event.target.value as EditorCategory })}>{EDITOR_CATEGORIES.map((category) => <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>)}</select></label>
            <div className="de-buttons">
              <button type="button" disabled={!importDialog.selected.size} onClick={() => { registerImport(importDialog.staged, [...importDialog.selected], importDialog.category); setImportDialog(null); }}>등록 ({importDialog.selected.size})</button>
              <button type="button" onClick={() => setImportDialog(null)}>취소</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function AutoSize({ asset, onApply, measure }: { asset: DungeonEditorAsset; onApply: (scale: number) => void; measure: () => Promise<number> }) {
  const [height, setHeight] = useState("6");
  return (
    <div className="de-row is-autosize">
      <span>자동 크기 (선택)</span>
      <input type="number" value={height} step={0.5} onChange={(event) => setHeight(event.target.value)} aria-label="목표 높이" />
      <button type="button" onClick={() => void measure().then((current) => { const target = Number(height); if (current > 0 && target > 0) onApply(Math.round((target / current) * 10000) / 10000); })}>높이에 맞춤</button>
      <small>원본 비율 유지 · {asset.importTransform.scale}배</small>
    </div>
  );
}

export default DungeonEditorScreen;
