import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { DungeonMapDefinition } from "../../game/dungeon/dungeonTypes";
import { createGyeongseongEnvironment, GYEONGSEONG_CAMERA_FAR, type GyeongseongEnvironment } from "../../three/dungeon/gyeongseong/GyeongseongEnvironment";
import { CELL, GROUND_Y, PLAZA_HALF_CELLS, type BuildingModelId } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import { createToonShading } from "../../three/toon/toonShading";
import type { DungeonEditorObject, DungeonEditorTarget, DungeonPresetId, DungeonVisualOverride, Vec3 } from "../../three/dungeon/editor/dungeonEditorData";
import { applyDungeonEnvironment, attachDungeonVisual, createPlacementObject, createSizeOf, type AttachedDungeonVisual, type VisualSource } from "../../three/dungeon/editor/dungeonVisualRuntime";
import { FireSmokeSystem, anchorPoint, createDecalMesh } from "../../three/dungeon/editor/dungeonEffects";
import { placementWorldPosition, resolveDungeonScene, type ResolvedPlacement, type ResolvedScene } from "../../three/dungeon/editor/dungeonSceneResolver";

/**
 * Phase 9B / Hotfix 1 · the Dungeon Editor's 3D viewport (editor only — never mounted by the game).
 *
 * It renders the dungeon exactly like the game: the real Gyeongseong street of a generated preview run (same
 * generator incl. the chosen layout preset, same planner, sky, fog, lights, toon shading) and the SAME resolved
 * scene (dungeonSceneResolver) the game builds from the editor data — every room preset, the corridor preset,
 * per-place overrides and the build-time suppression. Every placed object is selectable; the FOCUS place (one room
 * or one corridor) is the one being edited: preset edits move the linked copies in every other place of that
 * preset live, "this place only" edits move only the focus copy. Suppressed placements of the focus place are shown
 * as outline boxes (red: would block a street / overlaps, grey: hidden by rule or override).
 * Gameplay markers (spawn, monsters, room bounds, triggers, passages, exit) are read-only visual helpers.
 */
export type ViewMode = "persp" | "top" | "front" | "side";
export type GizmoMode = "translate" | "rotate" | "scale";
export type Focus = { kind: "room"; roomId: string } | { kind: "street"; key: string };
export type PickResult =
  | { kind: "object"; id: string; scopeKey: string; scope: "room" | "street" }
  | { kind: "building"; model: BuildingModelId }
  | null;
/** transform in the object's own frame (room / corridor frame, repeat offset removed) */
export type TransformCommit = { id: string; position: Vec3; rotation: Vec3; scale: Vec3 };
export type WorldCollider = { min: THREE.Vector3; max: THREE.Vector3; label: string; roomId?: string; objectId?: string };
export type AccessWarning = { roomId: string; preset: DungeonPresetId; objectId: string; text: string };

/** Phase 10: a clicked surface point on an object, in the object's local frame (decal / emitter placement). */
export type SurfacePick = { objectId: string; scopeKey: string; position: Vec3; normal: Vec3 };
export type SurfaceMode = "decal" | "emitter" | null;
type Callbacks = {
  onPick: (pick: PickResult, additive: boolean) => void;
  onSurfacePick?: (pick: SurfacePick) => void;
  onTransformCommit: (changes: TransformCommit[]) => void;
  onWalkEnd: () => void;
};
type Entry = { placement: ResolvedPlacement; frame: THREE.Group; holder: THREE.Group; signature: string; ghost?: boolean };

const MARKER_COLORS: Record<DungeonPresetId, number> = { start: 0x6fe08a, rescue: 0xffc857, event: 0xffe27a, final: 0xd18cff, combat: 0xff7b6b, elite: 0xff3d3d, empty: 0x9fb4c8, street: 0x5ce1ff };
const toVec3 = (v: THREE.Vector3 | THREE.Euler): Vec3 => [round(v.x), round(v.y), round(v.z)];
const round = (value: number) => Math.round(value * 10000) / 10000;
const scopeKeyOf = (focus: Focus) => focus.kind === "room" ? focus.roomId : focus.key;

function textSprite(text: string, color = "#fff6d8"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgba(20,18,26,0.78)"; ctx.fillRect(0, 8, 256, 48);
  ctx.fillStyle = color; ctx.font = "bold 26px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(text, 128, 33);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, fog: false }));
  sprite.scale.set(8, 2, 1);
  sprite.renderOrder = 20;
  sprite.userData.noToon = true;
  return sprite;
}

export class DungeonEditorViewport {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  private readonly persp = new THREE.PerspectiveCamera(55, 1, 0.1, GYEONGSEONG_CAMERA_FAR);
  private readonly ortho = new THREE.OrthographicCamera(-40, 40, 30, -30, -500, 1000);
  private camera: THREE.PerspectiveCamera | THREE.OrthographicCamera = this.persp;
  private orbit: OrbitControls;
  private readonly tc: TransformControls;
  private readonly tcHelper: THREE.Object3D;
  private readonly grid: THREE.GridHelper;
  private readonly markers = new THREE.Group();
  private readonly selectionHelpers = new THREE.Group();
  private readonly ghosts = new THREE.Group();
  private readonly placed = new THREE.Group();
  private readonly proxy = new THREE.Object3D();
  private readonly toon = createToonShading();
  private env: GyeongseongEnvironment | null = null;
  private attached: AttachedDungeonVisual | null = null;
  private map: DungeonMapDefinition | null = null;
  private target: DungeonEditorTarget | null = null;
  private seed = "";
  private source: VisualSource | null = null;
  private resolved: ResolvedScene | null = null;
  private replacementKey = "";
  private streetModeKey = "";
  private readonly entries = new Map<string, Entry>();
  private readonly pendingLoads = new Map<string, number>();
  private focus: Focus | null = null;
  /** "preset": edits move every linked copy · "instance": only the focus place */
  private editScope: "preset" | "instance" = "preset";
  private selection: string[] = [];
  private lockedIds = new Set<string>();
  private multiStart: Map<string, THREE.Vector3> | null = null;
  private showColliders = true;
  private viewMode: ViewMode = "persp";
  private walk: { yaw: number; pitch: number; keys: Set<string>; height: number; last: number } | null = null;
  private resizeObserver: ResizeObserver;
  private disposed = false;
  private readonly callbacks: Callbacks;
  private readonly container: HTMLElement;
  private readonly raycaster = new THREE.Raycaster();
  private pointerDown: { x: number; y: number } | null = null;

  constructor(container: HTMLElement, callbacks: Callbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.classList.add("dungeon-editor-canvas");
    this.scene.add(this.persp, this.ortho, this.markers, this.selectionHelpers, this.proxy, this.ghosts, this.placed);
    this.persp.position.set(30, 30, 40);
    this.grid = new THREE.GridHelper(48, 48, 0x8ab4ff, 0x4a5568);
    (this.grid.material as THREE.Material).transparent = true;
    (this.grid.material as THREE.Material).opacity = 0.45;
    this.grid.userData.noToon = true;
    this.scene.add(this.grid);
    this.orbit = new OrbitControls(this.persp, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.tc = new TransformControls(this.persp, this.renderer.domElement);
    this.tcHelper = this.tc.getHelper();
    this.tcHelper.userData.noToon = true;
    this.scene.add(this.tcHelper);
    this.tc.addEventListener("dragging-changed", (event) => {
      this.orbit.enabled = !(event as unknown as { value: boolean }).value;
      if (!(event as unknown as { value: boolean }).value) this.commitTransform();
      else this.beginMulti();
    });
    this.tc.addEventListener("objectChange", () => this.onLiveTransform());
    const canvas = this.renderer.domElement;
    canvas.addEventListener("pointerdown", (event) => { this.pointerDown = { x: event.clientX, y: event.clientY }; });
    canvas.addEventListener("pointerup", (event) => this.onPointerUp(event));
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.resize();
    this.renderer.setAnimationLoop((time: number) => this.frame(time));
  }

  /* ------------------------------------------------------------------ map / data */
  setMap(map: DungeonMapDefinition, seed: string, target: DungeonEditorTarget, source: VisualSource) {
    this.map = map; this.seed = seed; this.target = target; this.source = source;
    this.entries.forEach((entry) => entry.frame.removeFromParent());
    this.entries.clear();
    this.rebuildEnvironment();
    this.buildMarkers();
    this.syncObjects(source);
    const focusValid = this.focus && (this.focus.kind === "room" ? map.rooms.some((room) => room.id === (this.focus as { roomId: string }).roomId) : this.resolved?.streets.some((street) => street.key === (this.focus as { key: string }).key));
    if (!focusValid) this.setFocus({ kind: "room", roomId: map.startRoomId });
  }

  private rebuildEnvironment() {
    if (!this.map || !this.target || !this.source) return;
    this.attached?.dispose(); this.attached = null;
    if (this.env) { this.env.dispose(); this.env = null; }
    const env = createGyeongseongEnvironment(this.map, this.seed, "floor1", { streetHidden: this.source.data.streetMode === "data" });
    this.env = env;
    this.scene.add(env.root);
    this.scene.fog = this.fogPreview && this.viewMode === "persp" ? env.fog : null;
    this.scene.background = env.background;
    // environment + replacements of the planner's buildings (procedural streets); objects are built here (pickable)
    this.attached = attachDungeonVisual(env, this.map, this.source, this.target.presetOfRoom, { skipPresets: true });
    this.replacementKey = this.replacementSignature(this.source);
    this.streetModeKey = this.source.data.streetMode;
  }

  private replacementSignature(source: VisualSource) {
    const used = Object.values(source.data.modelReplacements).map((replacement) => source.data.assets.find((asset) => asset.id === replacement?.asset));
    return JSON.stringify([source.data.modelReplacements, used.map((asset) => asset && [asset.importTransform, asset.textures])]);
  }
  private assetSignature(ref: string) {
    const asset = this.source?.data.assets.find((candidate) => candidate.id === ref);
    return asset ? JSON.stringify([asset.entry, asset.importTransform, asset.textures, asset.far]) : ref;
  }

  /** Applies data changes: environment at once, replacements / street mode by rebuilding the street, placements by diff. */
  syncObjects(source: VisualSource) {
    this.source = source;
    if (!this.map || !this.target) return;
    if (this.replacementSignature(source) !== this.replacementKey || source.data.streetMode !== this.streetModeKey) this.rebuildEnvironment();
    else if (this.env) applyDungeonEnvironment(this.env, source.data.environment, (path) => source.urlOf(null, path));
    this.resolved = resolveDungeonScene(this.map, source.data, this.target.presetOfRoom, createSizeOf(source.data));
    this.lockedIds = new Set(Object.values(source.data.presets).flat().concat(Object.values(source.data.instanceOverrides).flatMap((o) => o.extra)).filter((object) => object.locked).map((object) => object.id));
    const alive = new Set<string>();
    for (const placement of this.resolved.placements) {
      if (placement.suppressed) continue;
      alive.add(placement.key);
      const signature = JSON.stringify([placement.object.asset, this.assetSignature(placement.object.asset), placement.object.tiling, placement.tilingDepth, placement.frame]);
      const existing = this.entries.get(placement.key);
      if (existing && existing.signature === signature) {
        existing.placement = placement;
        this.applyHolder(existing.holder, placement);
        this.updateColliderHelper(existing.holder, placement.object);
        continue;
      }
      this.load(placement, signature);
    }
    for (const [key, entry] of this.entries) {
      if (alive.has(key)) continue;
      entry.frame.removeFromParent();
      this.entries.delete(key);
      this.pendingLoads.delete(key);
    }
    this.buildGhosts();
    this.scheduleEffects();
    this.setSelection(this.selection.filter((id) => this.focusEntries(id).length > 0 || this.allEntries(id).length > 0));
  }

  private applyHolder(holder: THREE.Object3D, placement: ResolvedPlacement) {
    holder.position.set(...placement.object.position);
    holder.rotation.set(placement.object.rotation[0], placement.object.rotation[1], placement.object.rotation[2], "XYZ");
    holder.scale.set(...placement.object.scale);
    holder.userData.zOffset = placement.object.position[2] - (this.objectData(placement)?.position[2] ?? placement.object.position[2]);
  }

  /** the data object (preset or instance extra) a placement comes from, with this place's override applied */
  private objectData(placement: ResolvedPlacement): DungeonEditorObject | null {
    if (!this.source) return null;
    const data = this.source.data;
    const list = placement.origin === "instance" ? data.instanceOverrides[placement.scopeKey]?.extra ?? [] : data.presets[placement.presetId] ?? [];
    const object = list.find((candidate) => candidate.id === placement.objectId);
    if (!object) return null;
    const change = placement.origin === "preset" ? data.instanceOverrides[placement.scopeKey]?.objects[object.id] : undefined;
    return change ? { ...object, position: change.position ?? object.position, rotation: change.rotation ?? object.rotation, scale: change.scale ?? object.scale } : object;
  }

  private load(placement: ResolvedPlacement, signature: string) {
    const token = (this.pendingLoads.get(placement.key) ?? 0) + 1;
    this.pendingLoads.set(placement.key, token);
    const source = this.source!;
    void createPlacementObject(source, placement).then((frame) => {
      if (this.disposed || this.pendingLoads.get(placement.key) !== token) return;
      const holder = frame.userData.holder as THREE.Group;
      if (!holder.children.length) holder.add(this.placeholder());
      const current = this.resolved?.placements.find((candidate) => candidate.key === placement.key) ?? placement;
      this.applyHolder(holder, current);
      this.entries.get(placement.key)?.frame.removeFromParent();
      this.entries.set(placement.key, { placement: current, frame, holder, signature });
      this.placed.add(frame);
      this.updateColliderHelper(holder, current.object);
      this.scheduleEffects();
      if (this.selection.includes(placement.objectId)) this.setSelection(this.selection);
    });
  }

  private placeholder() {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true }));
    mesh.position.y = 1;
    const group = new THREE.Group(); group.add(mesh);
    return group;
  }

  private updateColliderHelper(holder: THREE.Object3D, object: DungeonEditorObject) {
    let helper = holder.children.find((child) => child.userData.colliderHelper) as THREE.LineSegments | undefined;
    if (!object.collider.enabled || object.tiling) { helper?.removeFromParent(); return; }
    if (!helper) {
      helper = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x38f0a0, depthTest: false, transparent: true, opacity: 0.9, fog: false }));
      helper.userData.colliderHelper = true;
      helper.userData.noToon = true;
      helper.renderOrder = 10;
      holder.add(helper);
    }
    helper.position.set(...object.collider.center);
    helper.scale.set(...object.collider.size);
    helper.visible = this.showColliders;
  }

  /** Outline boxes for the focus place's suppressed placements (not built in the game either). */
  private buildGhosts() {
    this.ghosts.clear();
    if (!this.resolved || !this.focus) return;
    const scopeKey = scopeKeyOf(this.focus);
    for (const placement of this.resolved.placements) {
      if (placement.scopeKey !== scopeKey || !placement.suppressed || placement.suppressed === "invisible") continue;
      const f = placement.footprint;
      const [x, y, z] = placementWorldPosition(placement);
      const size = f ? [f.maxX - f.minX, 6, f.maxZ - f.minZ] : [3, 3, 3];
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size[0], size[1], size[2])),
        new THREE.LineDashedMaterial({ color: placement.suppressed === "open-area" || placement.suppressed === "overlap" ? 0xff5a5a : 0x8a8f9a, dashSize: 0.8, gapSize: 0.5, fog: false, transparent: true, opacity: 0.85 }));
      box.computeLineDistances();
      box.position.set(f ? (f.minX + f.maxX) / 2 : x, y + size[1] / 2, f ? (f.minZ + f.maxZ) / 2 : z);
      box.userData = { noToon: true, ghostOf: placement.objectId, reason: placement.suppressed };
      this.ghosts.add(box);
    }
  }

  /* ------------------------------------------------------------------ focus / markers */
  setFocus(focus: Focus) {
    if (!this.map) return;
    this.focus = focus;
    const center = this.focusCenter();
    if (!center) return;
    this.grid.position.set(center.x, GROUND_Y + 0.02, center.z);
    this.frameAt(center);
    this.buildGhosts();
    this.setSelection(this.selection);
  }
  /** Phase 9 compatibility: focus a room. */
  setFocusRoom(roomId: string) { this.setFocus({ kind: "room", roomId }); }
  getFocus() { return this.focus; }
  getFocusRoomId() { return this.focus?.kind === "room" ? this.focus.roomId : ""; }
  setEditScope(scope: "preset" | "instance") { this.editScope = scope; }
  getResolvedScene() { return this.resolved; }

  private focusCenter(): THREE.Vector3 | null {
    if (!this.focus || !this.map) return null;
    if (this.focus.kind === "room") {
      const room = this.map.rooms.find((candidate) => candidate.id === (this.focus as { roomId: string }).roomId);
      return room ? new THREE.Vector3(Math.round(room.position.x / CELL) * CELL, GROUND_Y, Math.round(room.position.z / CELL) * CELL) : null;
    }
    const street = this.resolved?.streets.find((candidate) => candidate.key === (this.focus as { key: string }).key);
    return street ? new THREE.Vector3(street.center[0], GROUND_Y, street.center[1]) : null;
  }

  private frameAt(center: THREE.Vector3) {
    if (this.viewMode === "persp") {
      this.persp.position.copy(center).add(new THREE.Vector3(26, 26, 32));
      this.orbit.target.copy(center);
    } else this.placeOrtho(center, 34);
    this.orbit.update();
  }

  private buildMarkers() {
    this.markers.clear();
    if (!this.map || !this.target) return;
    const half = PLAZA_HALF_CELLS * CELL;
    const map = this.map;
    for (const room of map.rooms) {
      const preset = this.target.presetOfRoom(map, room.id);
      const color = MARKER_COLORS[preset];
      const cx = Math.round(room.position.x / CELL) * CELL, cz = Math.round(room.position.z / CELL) * CELL;
      const bounds = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx - half, GROUND_Y + 0.08, cz - half), new THREE.Vector3(cx + half, GROUND_Y + 0.08, cz - half),
        new THREE.Vector3(cx + half, GROUND_Y + 0.08, cz + half), new THREE.Vector3(cx - half, GROUND_Y + 0.08, cz + half),
      ]), new THREE.LineBasicMaterial({ color, fog: false }));
      bounds.userData = { roomId: room.id, marker: "Room Boundary", noToon: true };
      this.markers.add(bounds);
      const label = textSprite(`${room.id.replace(/^room-/, "")} · ${preset}`);
      label.position.set(cx, GROUND_Y + 14, cz);
      label.userData = { roomId: room.id, marker: "label", noToon: true };
      this.markers.add(label);
      if (room.id === map.startRoomId) {
        const spawn = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2, 12), new THREE.MeshBasicMaterial({ color: 0x6fe08a, fog: false }));
        const [x, y, z] = room.explorationCameraPose.position;
        spawn.position.set(x, y, z);
        const [lx, , lz] = room.explorationCameraPose.lookAt;
        spawn.rotation.x = Math.PI / 2; spawn.rotation.z = -Math.atan2(lx - x, lz - z) + Math.PI;
        spawn.userData = { roomId: room.id, marker: "Player Spawn", noToon: true };
        this.markers.add(spawn);
      }
      const monster = room.combatConfig?.monsterPosition ?? room.eliteConfig?.monsterPosition;
      if (monster) {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 3, 12), new THREE.MeshBasicMaterial({ color: room.eliteConfig ? 0xff3d3d : 0xff8a6b, wireframe: true, fog: false }));
        mesh.position.set(monster[0], GROUND_Y + 1.5, monster[2]);
        mesh.userData = { roomId: room.id, marker: "Monster Spawn", noToon: true };
        this.markers.add(mesh);
      }
      if (preset === "event" || preset === "rescue" || preset === "final" || preset === "start") {
        const ring = new THREE.Mesh(new THREE.RingGeometry(half - 1.2, half - 0.6, 48), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.5, fog: false }));
        ring.rotation.x = -Math.PI / 2; ring.position.set(cx, GROUND_Y + 0.06, cz);
        ring.userData = { roomId: room.id, marker: "Event Trigger", noToon: true };
        this.markers.add(ring);
      }
      if (room.isFinalQuestRoom) {
        const exit = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.3, 8, 24), new THREE.MeshBasicMaterial({ color: 0xd18cff, fog: false }));
        exit.position.set(cx, GROUND_Y + 3, cz);
        exit.userData = { roomId: room.id, marker: "Dungeon Exit", noToon: true };
        this.markers.add(exit);
      }
    }
    for (const connection of map.connections) {
      const from = map.rooms.find((room) => room.id === connection.fromRoomId)!;
      const to = map.rooms.find((room) => room.id === connection.toRoomId)!;
      const points = [from.explorationCameraPose.position, ...connection.cameraPath.map((point) => point.position), to.explorationCameraPose.position]
        .map(([x, , z]) => new THREE.Vector3(x, GROUND_Y + 0.15, z));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: 0x5ce1ff, dashSize: 1.2, gapSize: 0.8, fog: false }));
      line.computeLineDistances();
      line.userData = { marker: "Door / Passage", noToon: true };
      this.markers.add(line);
    }
  }
  setShowMarkers(show: boolean) { this.markers.visible = show; }
  /** Editor-only: hide the fog while placing objects far from the camera (the data / game keep their fog). */
  setFogPreview(show: boolean) { this.fogPreview = show; this.scene.fog = show && this.viewMode === "persp" ? this.env?.fog ?? null : null; }
  private fogPreview = true;
  setShowColliders(show: boolean) {
    this.showColliders = show;
    this.entries.forEach((entry) => entry.holder.children.forEach((child) => { if (child.userData.colliderHelper) child.visible = show; }));
    this.footprintHelpers.visible = show;
    if (show) this.buildFootprintHelpers();
  }
  private readonly footprintHelpers = (() => { const group = new THREE.Group(); group.visible = false; this.scene.add(group); return group; })();
  private buildFootprintHelpers() {
    this.footprintHelpers.clear();
    for (const collider of this.buildingColliders()) {
      const size = collider.max.clone().sub(collider.min);
      const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z)), new THREE.LineBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.55, fog: false }));
      box.position.copy(collider.min).add(size.multiplyScalar(0.5));
      box.userData.noToon = true;
      this.footprintHelpers.add(box);
    }
  }

  /* ------------------------------------------------------------------ selection / gizmo */
  /** placements of an object in the focus place */
  private focusEntries(id: string): Entry[] {
    if (!this.focus) return [];
    const scopeKey = scopeKeyOf(this.focus);
    return [...this.entries.values()].filter((entry) => entry.placement.objectId === id && entry.placement.scopeKey === scopeKey)
      .sort((a, b) => Math.abs(a.placement.repeatIndex) - Math.abs(b.placement.repeatIndex));
  }
  private allEntries(id: string): Entry[] { return [...this.entries.values()].filter((entry) => entry.placement.objectId === id); }
  /** the copies that follow a live edit: every place (preset scope, unless that place overrides it) or the focus place only */
  private linkedEntries(id: string): Entry[] {
    if (!this.focus) return [];
    const scopeKey = scopeKeyOf(this.focus);
    const overrides = this.source?.data.instanceOverrides ?? {};
    return this.allEntries(id).filter((entry) => entry.placement.scopeKey === scopeKey
      || (this.editScope === "preset" && entry.placement.origin === "preset" && !overrides[entry.placement.scopeKey]?.objects[id]?.position && !overrides[entry.placement.scopeKey]?.objects[id]?.rotation && !overrides[entry.placement.scopeKey]?.objects[id]?.scale));
  }
  private primary(id: string): Entry | undefined { return this.focusEntries(id)[0]; }

  setSelection(ids: string[]) {
    this.selection = ids;
    this.selectionHelpers.clear();
    const focus = ids.map((id) => this.primary(id)?.holder).filter((value): value is THREE.Group => Boolean(value));
    focus.forEach((object) => {
      const helper = new THREE.BoxHelper(object, 0xffe066);
      helper.userData.noToon = true;
      (helper.material as THREE.LineBasicMaterial).depthTest = false;
      helper.renderOrder = 11;
      this.selectionHelpers.add(helper);
    });
    const editable = ids.filter((id) => !this.lockedIds.has(id) && this.primary(id));
    const editableObjects = editable.map((id) => this.primary(id)!.holder);
    if (editableObjects.length === 1) this.tc.attach(editableObjects[0]);
    else if (editableObjects.length > 1) {
      const center = new THREE.Vector3();
      editableObjects.forEach((object) => center.add(object.getWorldPosition(new THREE.Vector3())));
      center.multiplyScalar(1 / editableObjects.length);
      this.proxy.position.copy(center); this.proxy.rotation.set(0, 0, 0); this.proxy.scale.set(1, 1, 1);
      this.proxy.userData.multi = editable;
      this.tc.setMode("translate"); // batch editing moves only
      this.tc.attach(this.proxy);
    } else this.tc.detach();
  }
  setGizmoMode(mode: GizmoMode) { if (this.tc.object !== this.proxy) this.tc.setMode(mode); }
  setSnap(grid: number | null, rotationDegrees: number | null) {
    this.tc.setTranslationSnap(grid);
    this.tc.setRotationSnap(rotationDegrees ? THREE.MathUtils.degToRad(rotationDegrees) : null);
    this.tc.setScaleSnap(grid ? 0.05 : null);
    const divisions = grid ? Math.round(48 / grid) : 48;
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.GridHelper(48, Math.min(192, divisions), 0x8ab4ff, 0x4a5568).geometry;
  }

  private beginMulti() {
    if (this.tc.object !== this.proxy) { this.multiStart = null; return; }
    const start = new Map<string, THREE.Vector3>();
    (this.proxy.userData.multi as string[]).forEach((id) => { const entry = this.primary(id); if (entry) start.set(id, entry.holder.getWorldPosition(new THREE.Vector3())); });
    start.set("__proxy", this.proxy.position.clone());
    this.multiStart = start;
  }

  private onLiveTransform() {
    const object = this.tc.object;
    if (!object) return;
    if (object === this.proxy && this.multiStart) {
      const delta = this.proxy.position.clone().sub(this.multiStart.get("__proxy")!);
      this.multiStart.forEach((start, id) => {
        if (id === "__proxy") return;
        const primary = this.primary(id);
        if (!primary) return;
        const local = primary.frame.worldToLocal(start.clone().add(delta));
        const shift = local.clone().sub(primary.holder.position);
        this.linkedEntries(id).forEach((entry) => entry.holder.position.add(shift));
      });
    } else {
      const id = object.userData.editorObjectId as string;
      const primary = this.primary(id);
      if (!primary) return;
      const baseZ = primary.holder.position.z - (primary.holder.userData.zOffset ?? 0);
      this.linkedEntries(id).forEach((entry) => {
        if (entry === primary) return;
        entry.holder.position.set(object.position.x, object.position.y, baseZ + (entry.holder.userData.zOffset ?? 0));
        entry.holder.quaternion.copy(object.quaternion); entry.holder.scale.copy(object.scale);
      });
    }
    this.selectionHelpers.children.forEach((helper) => (helper as THREE.BoxHelper).update());
  }

  private commitTransform() {
    const object = this.tc.object;
    if (!object) return;
    const ids = object === this.proxy ? (this.proxy.userData.multi as string[]) : [object.userData.editorObjectId as string];
    const changes = ids.flatMap((id) => {
      const entry = this.primary(id);
      if (!entry) return [];
      const position = entry.holder.position.clone();
      position.z -= entry.holder.userData.zOffset ?? 0;
      return [{ id, position: toVec3(position), rotation: toVec3(entry.holder.rotation), scale: toVec3(entry.holder.scale) }];
    });
    this.multiStart = null;
    if (changes.length) this.callbacks.onTransformCommit(changes);
  }

  private onPointerUp(event: PointerEvent) {
    if (this.walk || !this.pointerDown) return;
    const moved = Math.hypot(event.clientX - this.pointerDown.x, event.clientY - this.pointerDown.y);
    this.pointerDown = null;
    if (moved > 4 || event.button !== 0 || this.tc.dragging) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pointer = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    if (this.surfaceMode) { this.pickSurface(pointer); return; }
    this.pick(pointer, event.shiftKey || event.ctrlKey);
  }
  /** Raycast at a normalised device point: data objects first (focus place preferred), then the planner's buildings. */
  pick(pointer: THREE.Vector2, additive = false) {
    this.raycaster.setFromCamera(pointer, this.camera);
    const hits = this.raycaster.intersectObject(this.placed, true).filter((hit) => !hit.object.userData.colliderHelper && hit.object.visible);
    const scopeKey = this.focus ? scopeKeyOf(this.focus) : "";
    const found = hits.map((hit) => {
      for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) if (node.userData.placementKey && node.userData.holder) return this.entries.get(node.userData.placementKey as string);
      return undefined;
    }).filter((entry): entry is Entry => Boolean(entry));
    const entry = found.find((candidate) => candidate.placement.scopeKey === scopeKey && !candidate.placement.object.tiling) ?? found.find((candidate) => !candidate.placement.object.tiling) ?? found[0];
    if (entry) { this.callbacks.onPick({ kind: "object", id: entry.placement.objectId, scopeKey: entry.placement.scopeKey, scope: entry.placement.scope }, additive); return; }
    if (this.env && this.env.street.visible) {
      const buildings = this.env.street.children.filter((child) => child.name.startsWith("building:") && child.visible);
      const buildingHit = this.raycaster.intersectObjects(buildings, true)[0];
      if (buildingHit) {
        for (let node: THREE.Object3D | null = buildingHit.object; node; node = node.parent) {
          if (node.name.startsWith("building:")) { this.callbacks.onPick({ kind: "building", model: node.name.slice(9) as BuildingModelId }, false); return; }
        }
      }
    }
    this.callbacks.onPick(null, additive);
  }

  /* ------------------------------------------------------------------ Phase 10: decals / emitters */
  private surfaceMode: SurfaceMode = null;
  private effectsTimer: number | null = null;
  private readonly decalMaterials = new Map<string, THREE.Material>();
  private readonly decalMeshes: THREE.Mesh[] = [];
  private readonly effectMarkers = new THREE.Group();
  private fireSmoke: FireSmokeSystem | null = null;
  private effectSelection: { kind: "decal" | "emitter"; id: string } | null = null;
  /** decal ids whose recorded surface point no longer meets the model (replaced model): shown in the inspector */
  unsnappedDecals: string[] = [];
  setSurfaceMode(mode: SurfaceMode) { this.surfaceMode = mode; this.renderer.domElement.style.cursor = mode ? "crosshair" : ""; }
  setEffectSelection(selection: { kind: "decal" | "emitter"; id: string } | null) { this.effectSelection = selection; this.buildEffectMarkers(); }
  /** surface click → object-local point + normal (data objects only; tiles included) */
  pickSurface(pointer: THREE.Vector2): SurfacePick | null {
    this.raycaster.setFromCamera(pointer, this.camera);
    const hit = this.raycaster.intersectObject(this.placed, true).find((candidate) => !candidate.object.userData.colliderHelper && !candidate.object.userData.decal && candidate.object.visible);
    if (!hit) return null;
    let entry: Entry | undefined;
    for (let node: THREE.Object3D | null = hit.object; node && !entry; node = node.parent) if (node.userData.placementKey && node.userData.holder) entry = this.entries.get(node.userData.placementKey as string);
    if (!entry) return null;
    const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    if (normal.dot(this.raycaster.ray.direction) > 0) normal.negate(); // the side the camera sees
    entry.holder.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(entry.holder.matrixWorld).invert();
    const local = hit.point.clone().applyMatrix4(inverse);
    // normals transform with the inverse transpose: local = Wᵀ·n (the runtime applies the holder's normal matrix back)
    const localNormal = normal.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(entry.holder.matrixWorld).transpose()).normalize();
    const pick: SurfacePick = { objectId: entry.placement.objectId, scopeKey: entry.placement.scopeKey, position: toVec3(local), normal: toVec3(localNormal) };
    this.callbacks.onSurfacePick?.(pick);
    return pick;
  }
  /** Automation / data building: the first object surface along a world ray (object-local point + normal), no callback. */
  surfaceAlong(origin: Vec3, direction: Vec3, far = 80): SurfacePick | null {
    this.raycaster.set(new THREE.Vector3(...origin), new THREE.Vector3(...direction).normalize());
    this.raycaster.far = far;
    const hit = this.raycaster.intersectObject(this.placed, true).find((candidate) => !candidate.object.userData.colliderHelper && !candidate.object.userData.decal && candidate.object.visible);
    this.raycaster.far = Infinity;
    if (!hit) return null;
    let entry: Entry | undefined;
    for (let node: THREE.Object3D | null = hit.object; node && !entry; node = node.parent) if (node.userData.placementKey && node.userData.holder) entry = this.entries.get(node.userData.placementKey as string);
    if (!entry) return null;
    const normal = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    if (normal.dot(this.raycaster.ray.direction) > 0) normal.negate();
    entry.holder.updateMatrixWorld(true);
    const local = hit.point.clone().applyMatrix4(new THREE.Matrix4().copy(entry.holder.matrixWorld).invert());
    const localNormal = normal.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(entry.holder.matrixWorld).transpose()).normalize();
    return { objectId: entry.placement.objectId, scopeKey: entry.placement.scopeKey, position: toVec3(local), normal: toVec3(localNormal), world: toVec3(hit.point), category: entry.placement.object.category } as SurfacePick & { world: Vec3; category: string };
  }
  /** Automation: surface pick at a CSS pixel of the canvas (no callback). */
  surfaceAt(x: number, y: number): SurfacePick | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const mode = this.surfaceMode; const callback = this.callbacks.onSurfacePick;
    this.callbacks.onSurfacePick = undefined;
    const pick = this.pickSurface(new THREE.Vector2((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1));
    this.callbacks.onSurfacePick = callback; this.surfaceMode = mode;
    return pick;
  }
  private scheduleEffects() {
    if (this.effectsTimer !== null) window.clearTimeout(this.effectsTimer);
    this.effectsTimer = window.setTimeout(() => { this.effectsTimer = null; this.rebuildEffects(); }, 120);
  }
  /** Re-creates every decal / emitter from the data on the loaded placements (the game builds the same). */
  private rebuildEffects() {
    if (this.disposed || !this.source) return;
    this.decalMeshes.forEach((mesh) => mesh.removeFromParent());
    this.decalMeshes.length = 0;
    this.fireSmoke?.dispose(); this.fireSmoke = null;
    const data = this.source.data;
    const fileUrl = (path: string) => this.source!.urlOf(null, path);
    const unsnapped = new Set<string>();
    for (const decal of data.decals ?? []) {
      for (const entry of this.entries.values()) {
        if (entry.placement.objectId !== decal.objectId || (decal.place && entry.placement.scopeKey !== decal.place)) continue;
        const { mesh } = createDecalMesh(decal, { frame: entry.frame, holder: entry.holder }, fileUrl, this.decalMaterials);
        if (mesh.userData.decalSnapped === false) unsnapped.add(decal.id);
        this.decalMeshes.push(mesh);
      }
    }
    this.unsnappedDecals = [...unsnapped];
    const emitters = (data.emitters ?? []).filter((emitter) => emitter.enabled);
    if (emitters.length) {
      const system = new FireSmokeSystem();
      this.scene.add(system.object);
      for (const emitter of emitters) {
        for (const entry of this.entries.values()) {
          if (entry.placement.objectId !== emitter.objectId || (emitter.place && entry.placement.scopeKey !== emitter.place)) continue;
          entry.frame.updateMatrixWorld(true);
          system.emitters.push({ emitter, position: anchorPoint(entry.holder, emitter.position).applyMatrix4(entry.frame.matrixWorld), fireCarry: 0, smokeCarry: 0 });
        }
      }
      this.fireSmoke = system;
    }
    this.buildEffectMarkers();
  }
  /** markers: every emitter of the focus place (small flame-coloured diamond), the selected decal / emitter outlined */
  private buildEffectMarkers() {
    this.effectMarkers.clear();
    if (!this.effectMarkers.parent) this.scene.add(this.effectMarkers);
    if (!this.source || !this.focus) return;
    const scopeKey = scopeKeyOf(this.focus);
    for (const emitter of this.source.data.emitters ?? []) {
      const entry = [...this.entries.values()].find((candidate) => candidate.placement.objectId === emitter.objectId && candidate.placement.scopeKey === scopeKey && (!emitter.place || emitter.place === scopeKey));
      if (!entry) continue;
      const selected = this.effectSelection?.kind === "emitter" && this.effectSelection.id === emitter.id;
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(selected ? 0.7 : 0.45), new THREE.MeshBasicMaterial({ color: selected ? 0xffe066 : emitter.enabled ? 0xff7a2a : 0x777777, wireframe: !selected, depthTest: false, transparent: true, opacity: 0.9, fog: false }));
      entry.frame.updateMatrixWorld(true);
      marker.position.copy(anchorPoint(entry.holder, emitter.position).applyMatrix4(entry.frame.matrixWorld));
      marker.renderOrder = 12; marker.userData.noToon = true; marker.userData.emitterMarker = emitter.id;
      this.effectMarkers.add(marker);
    }
    if (this.effectSelection?.kind === "decal") {
      const id = this.effectSelection.id;
      for (const mesh of this.decalMeshes) {
        if (mesh.userData.decal !== id) continue;
        const helper = new THREE.BoxHelper(mesh, 0xffe066);
        (helper.material as THREE.LineBasicMaterial).depthTest = false;
        helper.renderOrder = 12; helper.userData.noToon = true;
        this.effectMarkers.add(helper);
      }
    }
  }
  /** Automation / checks: what the viewport built. */
  effectsState() {
    return { decals: this.decalMeshes.length, emitters: this.fireSmoke?.emitters.length ?? 0, particles: this.fireSmoke?.liveCount ?? 0, unsnapped: [...this.unsnappedDecals], surfaceMode: this.surfaceMode };
  }

  /* ------------------------------------------------------------------ views */
  setView(mode: ViewMode) {
    this.viewMode = mode;
    const target = this.orbit.target.clone();
    this.orbit.dispose();
    if (mode === "persp") {
      this.camera = this.persp;
      this.orbit = new OrbitControls(this.persp, this.renderer.domElement);
      this.orbit.enableDamping = true;
      this.orbit.target.copy(target);
    } else {
      this.camera = this.ortho;
      this.orbit = new OrbitControls(this.ortho, this.renderer.domElement);
      this.orbit.enableRotate = false;
      this.orbit.target.copy(target);
      this.placeOrtho(target, 34);
    }
    this.orbit.update();
    this.tc.camera = this.camera;
    // fog is a perspective effect: orthographic views (top / front / side, layout overview) show the plan without it
    this.scene.fog = this.fogPreview && mode === "persp" ? this.env?.fog ?? null : null;
    this.resize();
  }
  /** Whole-dungeon overview (top view framing every room) — layout preview. */
  frameAll() {
    if (!this.map) return;
    const box = new THREE.Box3();
    this.map.rooms.forEach((room) => box.expandByPoint(new THREE.Vector3(room.position.x, GROUND_Y, room.position.z)));
    box.expandByScalar(30);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    if (this.viewMode !== "top") this.setView("top");
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.placeOrtho(center, Math.max(size.z / 2, size.x / 2 / aspect));
  }
  private placeOrtho(center: THREE.Vector3, halfHeight: number) {
    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    Object.assign(this.ortho, { left: -halfHeight * aspect, right: halfHeight * aspect, top: halfHeight, bottom: -halfHeight });
    this.ortho.zoom = 1;
    const offset = this.viewMode === "top" ? new THREE.Vector3(0, 200, 0.001) : this.viewMode === "front" ? new THREE.Vector3(0, 8, 200) : new THREE.Vector3(200, 8, 0);
    this.ortho.position.copy(center).add(offset);
    this.ortho.up.set(0, this.viewMode === "top" ? 0 : 1, this.viewMode === "top" ? -1 : 0);
    this.ortho.lookAt(center);
    this.ortho.updateProjectionMatrix();
    this.orbit.target.copy(center);
  }
  frameSelected() {
    const object = this.selection.map((id) => this.primary(id)?.holder).find(Boolean);
    if (!object) { const center = this.focusCenter(); if (center) this.frameAt(center); return; }
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(2, box.getSize(new THREE.Vector3()).length() / 2);
    if (this.viewMode === "persp") {
      const direction = this.persp.position.clone().sub(this.orbit.target).normalize();
      this.persp.position.copy(center).addScaledVector(direction, radius * 2.6);
      this.orbit.target.copy(center);
    } else this.placeOrtho(center, radius * 1.6);
    this.orbit.update();
  }
  /** Places the perspective camera (automation / screenshots). */
  lookFrom(position: Vec3, target: Vec3) {
    if (this.viewMode !== "persp") this.setView("persp");
    this.persp.position.set(...position); this.orbit.target.set(...target); this.orbit.update();
  }

  /** Ground point in front of the camera inside the focus place → that place's frame (for new objects). */
  getDropPoint(): Vec3 {
    const center = this.focusCenter();
    if (!center || !this.focus) return [0, 0, 0];
    const target = this.orbit.target.clone();
    if (this.focus.kind === "room") {
      const half = PLAZA_HALF_CELLS * CELL - 1;
      return [round(THREE.MathUtils.clamp(target.x - center.x, -half, half)), 0, round(THREE.MathUtils.clamp(target.z - center.z, -half, half))];
    }
    const street = this.resolved?.streets.find((candidate) => candidate.key === (this.focus as { key: string }).key);
    if (!street) return [0, 0, 0];
    const dx = target.x - center.x, dz = target.z - center.z, c = Math.cos(street.rotationY), s = Math.sin(street.rotationY);
    return [round(THREE.MathUtils.clamp(dx * c - dz * s, -8, 8)), 0, round(THREE.MathUtils.clamp(dx * s + dz * c, -street.length / 2, street.length / 2))];
  }

  /** Bounding box of an object's model in its own local frame (for automatic colliders). */
  measureLocal(id: string): { center: Vec3; size: Vec3 } | null {
    const entry = this.primary(id) ?? this.allEntries(id)[0];
    if (!entry) return null;
    const clone = new THREE.Group();
    entry.holder.children.filter((child) => !child.userData.colliderHelper).forEach((child) => clone.add(child.clone()));
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    if (box.isEmpty()) return null;
    return { center: toVec3(box.getCenter(new THREE.Vector3())), size: toVec3(box.getSize(new THREE.Vector3())) };
  }
  /** World-size of an object in the focus place (inspector "Bounding Box"). */
  measureWorld(id: string): Vec3 | null {
    const entry = this.primary(id);
    if (!entry) return null;
    const hidden = entry.holder.children.filter((child) => child.userData.colliderHelper);
    hidden.forEach((child) => child.removeFromParent());
    const size = new THREE.Box3().setFromObject(entry.holder).getSize(new THREE.Vector3());
    hidden.forEach((child) => entry.holder.add(child));
    return toVec3(size);
  }
  /** World position of an object's copy in the focus place. */
  worldPositionOf(id: string): Vec3 | null { const entry = this.primary(id); return entry ? toVec3(entry.holder.getWorldPosition(new THREE.Vector3())) : null; }

  /* ------------------------------------------------------------------ colliders / access warnings */
  private buildingColliders(): WorldCollider[] {
    if (!this.env || !this.source || !this.env.street.visible) return [];
    const out: WorldCollider[] = [];
    for (const child of this.env.street.children) {
      if (!child.name.startsWith("building:")) continue;
      const footprint = child.userData.footprint as { minX: number; maxX: number; minZ: number; maxZ: number; height: number } | undefined;
      const replacement = this.source.data.modelReplacements[child.name.slice(9) as BuildingModelId];
      if (child.userData.replacedBy && replacement?.collider === "regenerate") {
        const box = new THREE.Box3().setFromObject(child);
        out.push({ min: box.min, max: box.max, label: child.name });
      } else if (footprint) {
        out.push({ min: new THREE.Vector3(footprint.minX, GROUND_Y, footprint.minZ), max: new THREE.Vector3(footprint.maxX, GROUND_Y + footprint.height, footprint.maxZ), label: child.name });
      }
    }
    return out;
  }
  /** Every enabled box collider in world space (rotated boxes → their world AABB). */
  getWorldColliders(): WorldCollider[] {
    const out = this.buildingColliders();
    const corner = new THREE.Vector3();
    this.entries.forEach((entry) => {
      const object = entry.placement.object;
      if (!object.collider.enabled || object.tiling) return;
      entry.holder.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const [cx, cy, cz] = object.collider.center, [sx, sy, sz] = object.collider.size;
      for (const dx of [-0.5, 0.5]) for (const dy of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) {
        box.expandByPoint(corner.set(cx + dx * sx, cy + dy * sy, cz + dz * sz).applyMatrix4(entry.holder.matrixWorld));
      }
      out.push({ min: box.min, max: box.max, label: object.name, roomId: entry.placement.scopeKey, objectId: object.id });
    });
    return out;
  }
  /**
   * Reachability warnings (no path-finding): an object collider that covers a room's camera stop, its monster or a
   * passage camera path, and every building the scene resolver left out because it would cover a street / room.
   */
  getAccessWarnings(): AccessWarning[] {
    if (!this.map || !this.target) return [];
    const map = this.map;
    const warnings: AccessWarning[] = [];
    const presetOf = (scopeKey: string): DungeonPresetId => scopeKey.includes("|") ? "street" : this.target!.presetOfRoom(map, scopeKey);
    for (const placement of this.resolved?.placements ?? []) {
      if (placement.suppressed === "open-area") warnings.push({ roomId: placement.scopeKey, preset: presetOf(placement.scopeKey), objectId: placement.objectId, text: `${placement.object.name}: 길·방을 가려서 이 배치에서는 표시하지 않습니다 (빨간 점선).` });
    }
    const segDist = (p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => {
      const ab = b.clone().sub(a); const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-9), 0, 1);
      return p.distanceTo(a.clone().addScaledVector(ab, t));
    };
    const boxDist = (collider: WorldCollider, point: THREE.Vector2) => {
      const dx = Math.max(collider.min.x - point.x, 0, point.x - collider.max.x), dz = Math.max(collider.min.z - point.y, 0, point.y - collider.max.z);
      return Math.hypot(dx, dz);
    };
    const pathOf = (connection: DungeonMapDefinition["connections"][number]) => {
      const from = map.rooms.find((candidate) => candidate.id === connection.fromRoomId)!.explorationCameraPose.position;
      const to = map.rooms.find((candidate) => candidate.id === connection.toRoomId)!.explorationCameraPose.position;
      return [from, ...connection.cameraPath.map((point) => point.position), to].map(([x, , z]) => new THREE.Vector2(x, z));
    };
    for (const collider of this.getWorldColliders()) {
      if (!collider.roomId || !collider.objectId) continue;
      if (collider.max.y < GROUND_Y + 0.3 || collider.min.y > GROUND_Y + 2.5) continue; // walk-over / overhead
      const preset = presetOf(collider.roomId);
      const room = map.rooms.find((candidate) => candidate.id === collider.roomId);
      if (room) {
        const camera = new THREE.Vector2(room.explorationCameraPose.position[0], room.explorationCameraPose.position[2]);
        if (boxDist(collider, camera) < 1.5) warnings.push({ roomId: room.id, preset, objectId: collider.objectId, text: `${collider.label}: 방의 카메라 정지 위치를 막습니다.` });
        const monster = room.combatConfig?.monsterPosition ?? room.eliteConfig?.monsterPosition;
        if (monster && boxDist(collider, new THREE.Vector2(monster[0], monster[2])) < 1.5) warnings.push({ roomId: room.id, preset, objectId: collider.objectId, text: `${collider.label}: 몬스터 위치와 겹칩니다.` });
      }
      for (const connection of map.connections) {
        const key = [connection.fromRoomId, connection.toRoomId].sort().join("|");
        if (connection.fromRoomId !== collider.roomId && connection.toRoomId !== collider.roomId && key !== collider.roomId) continue;
        const points = pathOf(connection);
        const center = new THREE.Vector2((collider.min.x + collider.max.x) / 2, (collider.min.z + collider.max.z) / 2);
        const halfDiag = Math.hypot(collider.max.x - collider.min.x, collider.max.z - collider.min.z) / 2;
        let blocked = false;
        for (let index = 1; index < points.length && !blocked; index += 1) {
          for (let t = 0; t <= 1; t += 0.05) {
            const p = points[index - 1].clone().lerp(points[index], t);
            if (boxDist(collider, p) < 1.2) { blocked = true; break; }
          }
          if (!blocked && segDist(center, points[index - 1], points[index]) < halfDiag * 0.2) blocked = true;
        }
        if (blocked) warnings.push({ roomId: collider.roomId, preset, objectId: collider.objectId, text: `${collider.label}: 통로(${connection.fromRoomId} ↔ ${connection.toRoomId})의 이동 경로를 막습니다.` });
      }
    }
    return warnings;
  }

  /* ------------------------------------------------------------------ walk (in-editor test of colliders) */
  startWalk() {
    if (!this.map) return;
    const room = this.map.rooms.find((candidate) => candidate.id === this.getFocusRoomId()) ?? this.map.rooms.find((candidate) => candidate.id === this.map!.startRoomId) ?? this.map.rooms[0];
    const [x, y, z] = room.explorationCameraPose.position;
    const [lx, , lz] = room.explorationCameraPose.lookAt;
    this.setView("persp");
    this.persp.fov = 64; // the game's dungeon camera
    this.persp.updateProjectionMatrix();
    this.persp.position.set(x, y, z);
    this.walk = { yaw: Math.atan2(-(lx - x), -(lz - z)), pitch: 0, keys: new Set(), height: y, last: performance.now() };
    this.orbit.enabled = false;
    this.tc.detach();
    this.walkColliders = this.getWorldColliders();
    void this.renderer.domElement.requestPointerLock?.();
    document.addEventListener("keydown", this.onWalkKey);
    document.addEventListener("keyup", this.onWalkKey);
    document.addEventListener("mousemove", this.onWalkMouse);
    document.addEventListener("pointerlockchange", this.onLockChange);
  }
  private walkColliders: WorldCollider[] = [];
  stopWalk() {
    if (!this.walk) return;
    this.walk = null;
    document.removeEventListener("keydown", this.onWalkKey);
    document.removeEventListener("keyup", this.onWalkKey);
    document.removeEventListener("mousemove", this.onWalkMouse);
    document.removeEventListener("pointerlockchange", this.onLockChange);
    if (document.pointerLockElement === this.renderer.domElement) document.exitPointerLock();
    this.persp.fov = 55; this.persp.updateProjectionMatrix();
    this.orbit.enabled = true;
    const center = this.focusCenter();
    if (center) this.frameAt(center);
    this.setSelection(this.selection);
    this.callbacks.onWalkEnd();
  }
  isWalking() { return Boolean(this.walk); }
  private onLockChange = () => { if (document.pointerLockElement !== this.renderer.domElement && this.walk) this.stopWalk(); };
  private onWalkKey = (event: KeyboardEvent) => {
    if (!this.walk) return;
    if (event.type === "keydown" && event.key === "Escape") { this.stopWalk(); return; }
    const key = event.key.toLowerCase();
    if (event.type === "keydown") this.walk.keys.add(key); else this.walk.keys.delete(key);
  };
  private onWalkMouse = (event: MouseEvent) => {
    if (!this.walk || document.pointerLockElement !== this.renderer.domElement) return;
    this.walk.yaw -= event.movementX * 0.0025;
    this.walk.pitch = THREE.MathUtils.clamp(this.walk.pitch - event.movementY * 0.0025, -1.2, 1.2);
  };
  /** Test helper (no pointer lock in automation): moves the walker forward / sideways by distance units. */
  walkStep(forward: number, side = 0) {
    if (!this.walk) return;
    this.moveWalker(forward, side);
  }
  getWalkPosition(): Vec3 | null { return this.walk ? toVec3(this.persp.position) : null; }
  private moveWalker(forward: number, side: number) {
    const w = this.walk!;
    const dir = new THREE.Vector3(-Math.sin(w.yaw), 0, -Math.cos(w.yaw));
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const step = dir.multiplyScalar(forward).add(right.multiplyScalar(side));
    const radius = 0.6;
    const inside = (collider: WorldCollider, x: number, z: number) => collider.max.y > w.height - 2.6 && collider.min.y < w.height + 0.4 &&
      x > collider.min.x - radius && x < collider.max.x + radius && z > collider.min.z - radius && z < collider.max.z + radius;
    const position = this.persp.position;
    // a collider the walker already stands in (e.g. placed over the spawn) never traps it
    const active = this.walkColliders.filter((collider) => !inside(collider, position.x, position.z));
    const blocked = (x: number, z: number) => active.some((collider) => inside(collider, x, z));
    // axis-separated sliding
    if (!blocked(position.x + step.x, position.z)) position.x += step.x;
    if (!blocked(position.x, position.z + step.z)) position.z += step.z;
    position.y = w.height;
  }

  /* ------------------------------------------------------------------ thumbnails / frame / resize */
  renderThumbnail(object: THREE.Object3D, size = 96): string {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x232733);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(3, 5, 4); scene.add(sun);
    const holder = object.clone(true);
    scene.add(holder);
    const box = new THREE.Box3().setFromObject(holder);
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(0.01, box.getSize(new THREE.Vector3()).length() / 2);
    const camera = new THREE.PerspectiveCamera(35, 1, radius / 100, radius * 20);
    camera.position.copy(center).add(new THREE.Vector3(1, 0.7, 1.2).normalize().multiplyScalar(radius * 3));
    camera.lookAt(center);
    const target = new THREE.WebGLRenderTarget(size, size, { colorSpace: THREE.SRGBColorSpace });
    this.renderer.setRenderTarget(target);
    this.renderer.render(scene, camera);
    const pixels = new Uint8Array(size * size * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
    this.renderer.setRenderTarget(null);
    target.dispose();
    const canvas = document.createElement("canvas");
    canvas.width = size; canvas.height = size;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) image.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL("image/png");
  }

  private frame(time: number) {
    if (this.disposed) return;
    if (this.walk) {
      const dt = Math.min(0.05, (time - this.walk.last) / 1000);
      this.walk.last = time;
      const keys = this.walk.keys;
      const speed = (keys.has("shift") ? 16 : 8) * dt;
      const forward = (keys.has("w") || keys.has("arrowup") ? 1 : 0) - (keys.has("s") || keys.has("arrowdown") ? 1 : 0);
      const side = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      if (forward || side) this.moveWalker(forward * speed, side * speed);
      this.persp.rotation.set(this.walk.pitch, this.walk.yaw, 0, "YXZ");
    } else this.orbit.update();
    this.env?.update(this.camera);
    this.fireSmoke?.update(this.camera, time);
    this.toon.tick(this.scene);
    this.renderer.render(this.scene, this.camera);
  }
  private resize() {
    const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.persp.aspect = width / height;
    this.persp.updateProjectionMatrix();
    if (this.camera === this.ortho) this.placeOrtho(this.orbit.target.clone(), (this.ortho.top - this.ortho.bottom) / 2 / this.ortho.zoom);
  }

  dispose() {
    this.disposed = true;
    this.stopWalk();
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.tc.detach(); this.tc.dispose(); this.orbit.dispose();
    if (this.effectsTimer !== null) window.clearTimeout(this.effectsTimer);
    this.fireSmoke?.dispose();
    this.attached?.dispose();
    this.env?.dispose();
    const geometries = new Set<THREE.BufferGeometry>(); const materials = new Set<THREE.Material>();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((material) => materials.add(material));
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    this.toon.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  /** Re-creates every placement of an asset (its import transform / textures changed) and the street when it replaces a building. */
  refreshAsset(assetId: string) {
    for (const [key, entry] of this.entries) {
      if (entry.placement.object.asset !== assetId) continue;
      entry.frame.removeFromParent();
      this.entries.delete(key);
    }
    if (this.source && Object.values(this.source.data.modelReplacements).some((replacement) => replacement?.asset === assetId)) this.replacementKey = "";
    if (this.source) this.syncObjects(this.source);
  }
  /** Size ratio of a replaced building to the original footprint (≈1 = same; the inspector warns outside 0.8–1.25). */
  getReplacementRatio(model: BuildingModelId): number | null {
    const lod = this.env?.street.children.find((child) => child.name === `building:${model}` && child.userData.replacedBy);
    const footprint = lod?.userData.footprint as { minX: number; maxX: number; minZ: number; maxZ: number } | undefined;
    if (!lod || !footprint) return null;
    const box = new THREE.Box3().setFromObject(lod);
    const size = box.getSize(new THREE.Vector3());
    return Math.max(size.x / Math.max(0.01, footprint.maxX - footprint.minX), size.z / Math.max(0.01, footprint.maxZ - footprint.minZ));
  }
  /** The planner's buildings / tiles of the preview run (for "기존 자동 배치를 편집 데이터로 변환"). */
  getProceduralLayout() { return this.env?.layout ?? null; }
  /** Renderer load of the current view (performance panel). */
  getRenderInfo() { const info = this.renderer.info; return { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures }; }

  /** The focus room's game camera stop (world): position + look-at. */
  getFocusRoomCamera() { const room = this.map?.rooms.find((candidate) => candidate.id === this.getFocusRoomId()); return room ? { position: room.explorationCameraPose.position, lookAt: room.explorationCameraPose.lookAt, center: [Math.round(room.position.x / CELL) * CELL, GROUND_Y, Math.round(room.position.z / CELL) * CELL] } : null; }
  /** Automation: CSS pixel position (relative to the canvas) of an object's origin in the focus place. */
  projectToScreen(id: string): { x: number; y: number } | null {
    const entry = this.primary(id);
    if (!entry) return null;
    const box = new THREE.Box3().setFromObject(entry.holder);
    const point = (box.isEmpty() ? entry.holder.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3())).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: (point.x + 1) / 2 * rect.width, y: (1 - point.y) / 2 * rect.height };
  }
  /** Debug / automation: counts for verification. */
  debugState() {
    const replaced = this.env?.street.children.filter((child) => child.userData.replacedBy).length ?? 0;
    const suppressed: Record<string, number> = {};
    this.resolved?.placements.forEach((placement) => { if (placement.suppressed) suppressed[placement.suppressed] = (suppressed[placement.suppressed] ?? 0) + 1; });
    return {
      focus: this.focus, selection: [...this.selection], instances: this.entries.size, replaced, view: this.viewMode, gizmo: this.tc.mode, walking: Boolean(this.walk),
      attached: Boolean(this.tc.object), streetVisible: this.env?.street.visible ?? null, placements: this.resolved?.placements.length ?? 0, suppressed,
      placementKeys: [...this.entries.keys()],
    };
  }
  /** Automation: world placements of an object (key → world position). */
  placementsOf(id: string): Record<string, Vec3> {
    return Object.fromEntries(this.allEntries(id).map((entry) => [entry.placement.key, toVec3(entry.holder.getWorldPosition(new THREE.Vector3()))]));
  }
  getVisualSource() { return this.source; }
  getData(): DungeonVisualOverride | null { return this.source?.data ?? null; }
}
