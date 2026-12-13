import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from "react";
import { createDungeonRun } from "../../game/dungeon/generation/floor1DungeonRuntime";
import type { FloorId } from "../../game/floor/floorTypes";
import { getUnit3StoryFloor } from "../../game/chapter3/unit3StoryFloors";
import { toGyeongseongVisualMap, BUILDING_MODELS, BUILDING_MODEL_IDS, CELL, type BuildingModelId } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import { GYEONGSEONG_DEFAULT_ENVIRONMENT } from "../../three/dungeon/gyeongseong/GyeongseongEnvironment";
import {
  DUNGEON_EDITOR_TARGETS, DUNGEON_PRESET_IDS, DUNGEON_PRESET_LABELS, EDITOR_CATEGORIES, TEXTURE_SLOTS, createDefaultOverride, toDegrees, toRadians,
  type DungeonEditorAsset, type DungeonEditorObject, type DungeonEditorTarget, type DungeonPresetId, type DungeonVisualOverride, type EditorCategory, type Vec3,
} from "../../three/dungeon/editor/dungeonEditorData";
import { createBuiltinBuilding, loadAssetModel, loadDeployedDungeonVisual, type VisualSource } from "../../three/dungeon/editor/dungeonVisualRuntime";
import { clearModelCache, instantiateModel } from "../../three/dungeon/editor/modelLoader";
import { IMAGE_EXTENSIONS, MODEL_EXTENSIONS, buildExportZip, createAssetsFromImport, readExportedProject, readZip, stageFiles, stripCommonRoot, type StagedFile } from "./editorFiles";
import { loadEditorProject, saveEditorProject } from "./editorStorage";
import { DungeonEditorViewport, type AccessWarning, type GizmoMode, type PickResult, type TransformCommit, type ViewMode } from "./editorViewport";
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
  | { kind: "marker"; name: string }
  | { kind: "asset"; id: string }
  | null;
type AssetInfo = { thumbnail?: string; warnings: string[]; error?: string; loading?: boolean; size?: Vec3 };
type ImportDialog = { staged: StagedFile[]; models: string[]; selected: Set<string>; category: EditorCategory };

const CATEGORY_LABELS: Record<EditorCategory, string> = { building: "Buildings", ground: "Ground", road: "Roads", prop: "Props", environment: "Environment" };
const BUILTIN_NAMES: Record<BuildingModelId, string> = { "gs-timber-shop": "목조 상점", "gs-brick-corner": "벽돌 모퉁이 상점", "gs-hanok": "한옥", "gs-station": "역사(驛舍)", "gs-mansion": "양관" };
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

export type DungeonEditorTestPlay = (source: VisualSource) => void;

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
  const preview = useMemo(() => {
    const floor = getUnit3StoryFloor(target.floorId);
    const run = createDungeonRun(target.floorId as FloorId, "dungeon-editor-preview");
    const logical = floor ? floor.prepareMap(run.map, run.seed) : run.map;
    const map = toGyeongseongVisualMap(logical);
    return { map, seed: `${target.floorId}:${run.seed}` };
  }, [target]);
  const presetRooms = useMemo(() => preview.map.rooms.filter((room) => target.presetOfRoom(preview.map, room.id) === presetId), [preview, target, presetId]);
  const focusRoom = presetRooms[Math.min(focusIndex, Math.max(0, presetRooms.length - 1))] ?? null;

  /* ------------------------------------------------------------------ files / source */
  const urlOf = useCallback((_asset: DungeonEditorAsset | null, path: string) => {
    const entry = filesRef.current.get(path);
    if (entry?.blob) {
      let url = urlsRef.current.get(path);
      if (!url) { url = URL.createObjectURL(entry.blob); urlsRef.current.set(path, url); }
      return url;
    }
    return `${import.meta.env.BASE_URL}${target.folder}/${path}`;
  }, [target]);
  const source = useMemo<VisualSource>(() => ({ data, urlOf: (asset, path) => urlOf(asset, path), cacheTag: sessionRef.current }), [data, urlOf]);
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
          const entries = new Map<string, FileEntry>(deployed.data.assets.flatMap((asset) => asset.files).map((path) => [path, { blob: null, origin: "server" as const }]));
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
        setSelection((current) => {
          if (additive && current?.kind === "objects") {
            const ids = current.ids.includes(pick.id) ? current.ids.filter((id) => id !== pick.id) : [...current.ids, pick.id];
            return { kind: "objects", ids };
          }
          return { kind: "objects", ids: [pick.id] };
        });
      },
      onTransformCommit: (changes: TransformCommit[]) => {
        mutateRef.current((draft) => {
          for (const change of changes) {
            const object = Object.values(draft.presets).flat().find((candidate) => candidate.id === change.id);
            if (object) { object.position = change.position; object.rotation = change.rotation; object.scale = change.scale; }
          }
        });
      },
      onWalkEnd: () => setWalking(false),
    });
    viewportRef.current = viewport;
    (window as unknown as { __dungeonEditor?: unknown }).__dungeonEditor = {
      viewport, getData: () => dataRef.current, getSelection: () => selectionRef.current, getFiles: () => [...filesRef.current.keys()],
    };
    return () => { viewport.dispose(); viewportRef.current = null; };
  }, []);
  const mutateRef = useRef(mutate);
  mutateRef.current = mutate;

  useEffect(() => { viewportRef.current?.setMap(preview.map, preview.seed, target, sourceRef.current); }, [preview, target, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { viewportRef.current?.syncObjects(source); }, [source]);
  useEffect(() => { if (focusRoom) viewportRef.current?.setFocusRoom(focusRoom.id); }, [focusRoom, revision]);
  useEffect(() => { viewportRef.current?.setSelection(selection?.kind === "objects" ? selection.ids : []); }, [selection, data]);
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
      for (const model of BUILDING_MODEL_IDS) {
        try {
          const group = await createBuiltinBuilding(model);
          if (cancelled) return;
          const thumb = viewportRef.current?.renderThumbnail(group);
          if (thumb) setBuiltinThumbs((current) => ({ ...current, [model]: thumb }));
        } catch { /* offline: no thumbnail */ }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  /* ------------------------------------------------------------------ object commands */
  const objects = data.presets[presetId];
  const selectedObjects = selection?.kind === "objects" ? objects.filter((object) => selection.ids.includes(object.id)) : [];
  const assetName = (ref: string) => ref.startsWith("builtin:") ? `기존: ${BUILTIN_NAMES[ref.slice(8) as BuildingModelId] ?? ref}` : data.assets.find((asset) => asset.id === ref)?.name ?? ref;

  const autoCollider = useCallback((id: string, attempts = 30) => {
    const measured = viewportRef.current?.measureLocal(id);
    if (!measured) { if (attempts > 0) window.setTimeout(() => autoCollider(id, attempts - 1), 200); return; }
    // merged into the current state (part of the placement step, not a separate undo)
    setData((current) => {
      const next = clone(current);
      const object = Object.values(next.presets).flat().find((candidate) => candidate.id === id);
      if (object) object.collider = { ...object.collider, center: measured.center, size: measured.size.map((v) => Math.max(0.05, v)) as Vec3 };
      dataRef.current = next;
      return next;
    });
  }, []);

  const placeAsset = (ref: string) => {
    const builtin = ref.startsWith("builtin:");
    const asset = builtin ? null : data.assets.find((candidate) => candidate.id === ref);
    const category: EditorCategory = builtin ? "building" : asset?.category ?? "prop";
    const height = builtin ? BUILDING_MODELS[ref.slice(8) as BuildingModelId].height * 0.6 : 1;
    const id = newId(builtin ? ref.slice(8) : asset?.id ?? "object");
    const object: DungeonEditorObject = {
      id, name: `${builtin ? BUILTIN_NAMES[ref.slice(8) as BuildingModelId] : asset?.name ?? "object"}`, category, asset: ref,
      position: viewportRef.current?.getDropPoint() ?? [0, 0, 0], rotation: [0, 0, 0], scale: [height, height, height], visible: true, locked: false,
      collider: { enabled: category === "building" || category === "prop", center: [0, 0.5, 0], size: [1, 1, 1] },
    };
    mutate((draft) => { draft.presets[presetId].push(object); }, `배치: ${object.name} → ${DUNGEON_PRESET_LABELS[presetId]}`);
    setSelection({ kind: "objects", ids: [id] });
    autoCollider(id);
  };
  const duplicateSelected = () => {
    if (!selectedObjects.length) return;
    const copies = selectedObjects.map((object) => ({ ...clone(object), id: newId(object.name), name: `${object.name} 복제`, position: [object.position[0] + grid * 2 || object.position[0] + 1, object.position[1], object.position[2] + (grid * 2 || 1)] as Vec3, locked: false }));
    mutate((draft) => { draft.presets[presetId].push(...copies); }, `복제 ${copies.length}개`);
    setSelection({ kind: "objects", ids: copies.map((copy) => copy.id) });
  };
  const deleteSelected = () => {
    if (!selectedObjects.length) return;
    const ids = new Set(selectedObjects.filter((object) => !object.locked).map((object) => object.id));
    if (!ids.size) { say("잠긴 오브젝트는 삭제할 수 없습니다."); return; }
    mutate((draft) => { draft.presets[presetId] = draft.presets[presetId].filter((object) => !ids.has(object.id)); }, `삭제 ${ids.size}개`);
    setSelection(null);
  };
  const updateObject = (id: string, patch: Partial<DungeonEditorObject>, label?: string) =>
    mutate((draft) => { const object = draft.presets[presetId].find((candidate) => candidate.id === id); if (object) Object.assign(object, patch); }, label);

  /* ------------------------------------------------------------------ keyboard */
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || viewportRef.current?.isWalking() || importDialog) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if ((event.ctrlKey || event.metaKey) && key === "y") { event.preventDefault(); redo(); return; }
      if ((event.ctrlKey || event.metaKey) && key === "d") { event.preventDefault(); duplicateSelected(); return; }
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
    loadProjectData(deployed.data, new Map(deployed.data.assets.flatMap((asset) => asset.files).map((path) => [path, { blob: null, origin: "server" as const }])), `배포된 ${target.label} 데이터를 불러왔습니다.`);
  };
  const exportZip = async () => {
    const includeUnchanged = [...filesRef.current.values()].some((file) => file.origin === "server")
      && window.confirm("이미 배포된(변경되지 않은) 모델 파일도 ZIP에 포함할까요?\n(취소 = 새로 가져온 파일만 포함)");
    setBusy("Export ZIP 만드는 중…");
    try {
      const bytes = new Map<string, { bytes: Uint8Array | null; origin: "imported" | "server" }>();
      for (const path of new Set(dataRef.current.assets.flatMap((asset) => asset.files))) {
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
    onTestPlay({ data: clone(dataRef.current), urlOf: (asset, path) => urlOf(asset, path), cacheTag: sessionRef.current });
  };
  const startWalk = () => { setSelection(null); setWalking(true); viewportRef.current?.startWalk(); };

  /* ------------------------------------------------------------------ hierarchy */
  const hierarchy = EDITOR_CATEGORIES.map((category) => ({ category, items: objects.filter((object) => object.category === category) }));
  const selectObject = (id: string, additive: boolean) => setSelection((current) => {
    if (additive && current?.kind === "objects") return { kind: "objects", ids: current.ids.includes(id) ? current.ids.filter((other) => other !== id) : [...current.ids, id] };
    return { kind: "objects", ids: [id] };
  });

  const assetsShown = data.assets.filter((asset) => (libraryCategory === "all" || asset.category === libraryCategory) && asset.name.toLowerCase().includes(search.toLowerCase()));
  const builtinShown = BUILDING_MODEL_IDS.filter((id) => (libraryCategory === "all" || libraryCategory === "building") && BUILTIN_NAMES[id].includes(search));

  /* ------------------------------------------------------------------ inspector */
  const single = selectedObjects.length === 1 ? selectedObjects[0] : null;
  const worldOf = (local: Vec3): Vec3 => focusRoom ? [local[0] + Math.round(focusRoom.position.x / CELL) * CELL, local[1] - 3, local[2] + Math.round(focusRoom.position.z / CELL) * CELL] : local;
  const worldSize = single ? viewportRef.current?.measureWorld(single.id) ?? null : null;
  const replacementRatio = selection?.kind === "building" ? viewportRef.current?.getReplacementRatio(selection.model) ?? null : null;

  const inspector = (() => {
    if (!selection) return <p className="de-hint">오브젝트, 생성 건물, 에셋 또는 Environment를 선택하세요.</p>;
    if (selection.kind === "environment") {
      const env = data.environment;
      const setEnv = (patch: Partial<typeof env>) => mutate((draft) => { Object.assign(draft.environment, patch); }, "Environment 변경");
      const color = (key: "skyTop" | "skyHorizon" | "ambientColor" | "ambientGroundColor" | "sunColor" | "fogColor", label: string) => (
        <label className="de-color"><span>{label}</span><input type="color" value={env[key]} onChange={(event) => setEnv({ [key]: event.target.value })} /></label>
      );
      return (
        <Section title={`Environment · ${target.label}`}>
          <p className="de-hint">이 던전에만 적용됩니다 (다른 층의 조명·안개는 그대로).</p>
          <label className="de-row"><span>하늘</span><select value={env.sky} onChange={(event) => setEnv({ sky: event.target.value as "gyeongseong" | "none" })}><option value="gyeongseong">기존 경성 하늘 (그라데이션)</option><option value="none">하늘 없음 (배경색)</option></select></label>
          {color("skyTop", "하늘 위")}{color("skyHorizon", "하늘 지평선 / 배경")}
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
          <div className="de-buttons"><button type="button" onClick={() => placeAsset(asset.id)}>현재 프리셋에 배치</button>
            <button type="button" className="is-danger" onClick={() => {
              const used = Object.values(data.presets).flat().some((object) => object.asset === asset.id) || Object.values(data.modelReplacements).some((replacement) => replacement?.asset === asset.id);
              if (used) { say("사용 중인 에셋은 삭제할 수 없습니다 (배치·교체를 먼저 해제)."); return; }
              mutate((draft) => { draft.assets = draft.assets.filter((candidate) => candidate.id !== asset.id); }, `에셋 삭제: ${asset.name}`);
              setSelection(null);
            }}>에셋 삭제</button></div>
        </Section>
      );
    }
    if (!selectedObjects.length) return <p className="de-hint">선택한 오브젝트가 이 프리셋에 없습니다.</p>;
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
          <dt>World (현재 방)</dt><dd>{worldOf(o.position).map(fmt).join(", ")}</dd>
          {worldSize && <><dt>Bounding Box</dt><dd>{worldSize.map(fmt).join(" × ")}</dd></>}</dl>
        {o.locked && <p className="de-hint">🔒 잠김 — 수정하려면 잠금을 해제하세요.</p>}
        <Vec3Field label="Position (프리셋 좌표)" value={o.position} step={grid || 0.1} disabled={o.locked} onCommit={(value) => updateObject(o.id, { position: value }, "위치 변경")} />
        <Vec3Field label="Rotation (°)" value={o.rotation.map(toDegrees) as Vec3} step={rotationSnap || 1} disabled={o.locked} onCommit={(value) => updateObject(o.id, { rotation: value.map(toRadians) as Vec3 }, "회전 변경")} />
        <Vec3Field label="Scale" value={o.scale} step={0.05} disabled={o.locked} onCommit={(value) => updateObject(o.id, { scale: value.map((v) => v === 0 ? 0.001 : v) as Vec3 }, "크기 변경")} />
        <NumberField label="Uniform scale" value={uniform ? o.scale[0] : o.scale[1]} step={0.05} disabled={o.locked} onCommit={(value) => value !== 0 && updateObject(o.id, { scale: [value, value, value] }, "균일 크기")} />
        <label className="de-check"><input type="checkbox" checked={o.visible} onChange={(event) => updateObject(o.id, { visible: event.target.checked }, "표시 변경")} /> Visible</label>
        <label className="de-check"><input type="checkbox" checked={o.locked} onChange={(event) => updateObject(o.id, { locked: event.target.checked }, "잠금 변경")} /> Locked</label>
        <h4>Collision</h4>
        <label className="de-check"><input type="checkbox" checked={o.collider.enabled} onChange={(event) => updateObject(o.id, { collider: { ...o.collider, enabled: event.target.checked } }, "Collision 변경")} /> Collision enabled (Box)</label>
        {o.collider.enabled && <>
          <Vec3Field label="Collider center (로컬)" value={o.collider.center} step={0.1} onCommit={(value) => updateObject(o.id, { collider: { ...o.collider, center: value } }, "Collider center")} />
          <Vec3Field label="Collider size (로컬)" value={o.collider.size} step={0.1} onCommit={(value) => updateObject(o.id, { collider: { ...o.collider, size: value.map((v) => Math.max(0.01, Math.abs(v))) as Vec3 } }, "Collider size")} />
          <button type="button" onClick={() => { const m = viewportRef.current?.measureLocal(o.id); if (m) updateObject(o.id, { collider: { ...o.collider, center: m.center, size: m.size } }, "Collider 자동 생성 (Bounding Box)"); }}>Bounding Box로 자동 생성</button>
        </>}
        <h4>Replace Model</h4>
        <label className="de-row"><span>새 모델</span><select value={replaceTarget.asset} onChange={(event) => setReplaceTarget((current) => ({ ...current, asset: event.target.value }))}>
          <option value="">선택…</option>{BUILDING_MODEL_IDS.map((id) => <option key={id} value={`builtin:${id}`}>기존: {BUILTIN_NAMES[id]}</option>)}{data.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.name}</option>)}</select></label>
        <label className="de-check"><input type="checkbox" checked={replaceTarget.all} onChange={(event) => setReplaceTarget((current) => ({ ...current, all: event.target.checked }))} /> 같은 모델을 쓰는 오브젝트 모두 (이 던전 전체 프리셋)</label>
        <label className="de-row"><span>Collider</span><select value={replaceTarget.collider} onChange={(event) => setReplaceTarget((current) => ({ ...current, collider: event.target.value as "keep" | "regenerate" }))}><option value="keep">기존 유지</option><option value="regenerate">새 모델에 맞게 재생성</option></select></label>
        <button type="button" disabled={!replaceTarget.asset || replaceTarget.asset === o.asset} onClick={() => {
          const from = o.asset, to = replaceTarget.asset;
          const before = viewportRef.current?.measureWorld(o.id);
          const changed: string[] = [];
          mutate((draft) => {
            for (const object of Object.values(draft.presets).flat()) {
              if (object.id === o.id || (replaceTarget.all && object.asset === from)) { object.asset = to; changed.push(object.id); }
            }
          }, `모델 교체: ${assetName(from)} → ${assetName(to)} (${replaceTarget.all ? "전체" : "1개"}, ID·위치·회전·크기 유지)`);
          window.setTimeout(() => {
            const after = viewportRef.current?.measureWorld(o.id);
            if (before && after) {
              const ratio = Math.max(...after.map((v, i) => v / Math.max(0.01, before[i])));
              if (ratio > 1.25 || ratio < 0.8) say(`⚠ 교체 후 크기가 ${Math.round(ratio * 100)}% 입니다 — Scale을 수동으로 조정하세요.`);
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
          {presetRooms.map((room, index) => <option key={room.id} value={index}>미리보기 방 {index + 1}/{presetRooms.length}</option>)}
        </select>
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
        {hierarchy.map(({ category, items }) => (
          <div key={category} className="de-group">
            <h3>{CATEGORY_LABELS[category]} <small>{items.length}</small></h3>
            {category === "building" && BUILDING_MODEL_IDS.map((model) => (
              <button key={model} type="button" className={`de-item is-generated ${selection?.kind === "building" && selection.model === model ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "building", model })}>
                🏠 생성: {BUILTIN_NAMES[model]}{data.modelReplacements[model] ? ` → ${assetName(data.modelReplacements[model]!.asset)}` : ""}
              </button>
            ))}
            {category === "environment" && <button type="button" className={`de-item ${selection?.kind === "environment" ? "is-selected" : ""}`} onClick={() => setSelection({ kind: "environment" })}>☀ Sky · Light · Fog</button>}
            {items.map((object) => (
              <div key={object.id} className={`de-item ${selection?.kind === "objects" && selection.ids.includes(object.id) ? "is-selected" : ""} ${object.visible ? "" : "is-hidden"}`}>
                <button type="button" className="de-icon" title="표시/숨김" onClick={() => updateObject(object.id, { visible: !object.visible }, "표시 변경")}>{object.visible ? "👁" : "◌"}</button>
                <button type="button" className="de-icon" title="잠금" onClick={() => updateObject(object.id, { locked: !object.locked }, "잠금 변경")}>{object.locked ? "🔒" : "🔓"}</button>
                {renaming === object.id
                  ? <input autoFocus defaultValue={object.name} onBlur={(event) => { updateObject(object.id, { name: event.target.value || object.name }, "이름 변경"); setRenaming(null); }} onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} />
                  : <button type="button" className="de-name" onClick={(event) => selectObject(object.id, event.shiftKey || event.ctrlKey)} onDoubleClick={() => setRenaming(object.id)}>{object.name}</button>}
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
          {focusRoom ? `${DUNGEON_PRESET_LABELS[presetId]} · ${focusRoom.id} · 방 중심(월드) ${fmt(Math.round(focusRoom.position.x / CELL) * CELL)}, ${fmt(Math.round(focusRoom.position.z / CELL) * CELL)}` : "이 프리셋의 방이 미리보기 회차에 없습니다"}
          {renderInfo && <span> · draw {renderInfo.calls} · tri {renderInfo.triangles.toLocaleString()}</span>}
          <span> · 프리셋 좌표는 방 중심 기준 (같은 유형의 모든 방에 적용)</span>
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
