import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import type { DungeonMapDefinition, DungeonRoomNode } from "../../game/dungeon/dungeonTypes";
import { createGyeongseongEnvironment, GYEONGSEONG_CAMERA_FAR, type GyeongseongEnvironment } from "../../three/dungeon/gyeongseong/GyeongseongEnvironment";
import { CELL, GROUND_Y, PLAZA_HALF_CELLS, type BuildingModelId } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import { createToonShading } from "../../three/toon/toonShading";
import type { DungeonEditorObject, DungeonEditorTarget, DungeonPresetId, DungeonVisualOverride, Vec3 } from "../../three/dungeon/editor/dungeonEditorData";
import { applyDungeonEnvironment, applyObjectTransform, attachDungeonVisual, createObjectModel, type AttachedDungeonVisual, type VisualSource } from "../../three/dungeon/editor/dungeonVisualRuntime";

/**
 * Phase 9B · the Dungeon Editor's 3D viewport (editor only — never mounted by the game).
 *
 * It renders the dungeon exactly like the game: the real Gyeongseong street of a generated preview run (same
 * planner, models, sky, fog, lights, toon shading) with this dungeon's editor data applied. Preset objects are
 * instantiated in EVERY room of their type; only the copies in the focus room are selectable / transformable, the
 * others follow live (linked copies), so preset (room-local) and world coordinates are never mixed up.
 * Gameplay markers (spawn, monsters, room bounds, triggers, passages, exit) are read-only visual helpers.
 * Nothing here runs per-frame React updates: the screen gets callbacks on pick / transform commit only.
 */
export type ViewMode = "persp" | "top" | "front" | "side";
export type GizmoMode = "translate" | "rotate" | "scale";
export type PickResult = { kind: "object"; id: string } | { kind: "building"; model: BuildingModelId } | null;
export type TransformCommit = { id: string; position: Vec3; rotation: Vec3; scale: Vec3 };
export type WorldCollider = { min: THREE.Vector3; max: THREE.Vector3; label: string; roomId?: string; objectId?: string };
export type AccessWarning = { roomId: string; preset: DungeonPresetId; objectId: string; text: string };

type Callbacks = {
  onPick: (pick: PickResult, additive: boolean) => void;
  onTransformCommit: (changes: TransformCommit[]) => void;
  onWalkEnd: () => void;
};

const MARKER_COLORS: Record<DungeonPresetId, number> = { start: 0x6fe08a, rescue: 0xffc857, event: 0xffe27a, final: 0xd18cff, combat: 0xff7b6b, elite: 0xff3d3d, empty: 0x9fb4c8 };
const toVec3 = (v: THREE.Vector3 | THREE.Euler): Vec3 => [round(v.x), round(v.y), round(v.z)];
const round = (value: number) => Math.round(value * 10000) / 10000;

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
  private readonly proxy = new THREE.Object3D();
  private readonly toon = createToonShading();
  private env: GyeongseongEnvironment | null = null;
  private attached: AttachedDungeonVisual | null = null;
  private map: DungeonMapDefinition | null = null;
  private target: DungeonEditorTarget | null = null;
  private seed = "";
  private source: VisualSource | null = null;
  private replacementKey = "";
  private readonly roomGroups = new Map<string, THREE.Group>();
  /** object id → room id → instance */
  private readonly instances = new Map<string, Map<string, THREE.Object3D>>();
  private readonly instanceAsset = new Map<string, string>();
  private readonly pendingLoads = new Map<string, number>();
  private focusRoomId = "";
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
    this.scene.add(this.persp, this.ortho, this.markers, this.selectionHelpers, this.proxy);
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
    this.rebuildEnvironment();
    this.buildMarkers();
    this.syncObjects(source);
    if (!this.focusRoomId || !map.rooms.some((room) => room.id === this.focusRoomId)) this.setFocusRoom(map.startRoomId);
  }

  private rebuildEnvironment() {
    if (!this.map || !this.target || !this.source) return;
    this.attached?.dispose(); this.attached = null;
    if (this.env) { this.env.dispose(); this.env = null; }
    const env = createGyeongseongEnvironment(this.map, this.seed, "floor1");
    this.env = env;
    this.scene.add(env.root);
    this.scene.fog = this.fogPreview ? env.fog : null;
    this.scene.background = env.background;
    this.attached = attachDungeonVisual(env, this.map, this.source, this.target.presetOfRoom, { skipPresets: true });
    this.replacementKey = this.replacementSignature(this.source);
    // preset room groups live outside the environment root so a rebuild keeps them
    for (const room of this.map.rooms) {
      if (this.roomGroups.has(room.id)) continue;
      const group = new THREE.Group();
      group.name = `editor-room:${room.id}`;
      group.position.set(room.position.x, GROUND_Y, room.position.z);
      this.scene.add(group);
      this.roomGroups.set(room.id, group);
    }
  }

  private replacementSignature(source: VisualSource) {
    const used = Object.values(source.data.modelReplacements).map((replacement) => source.data.assets.find((asset) => asset.id === replacement?.asset));
    return JSON.stringify([source.data.modelReplacements, used.map((asset) => asset && [asset.importTransform, asset.textures])]);
  }

  /** Applies data changes: environment at once, replacements by rebuilding the street, objects by diff. */
  syncObjects(source: VisualSource) {
    this.source = source;
    if (!this.map || !this.target) return;
    if (this.env) applyDungeonEnvironment(this.env, source.data.environment);
    if (this.replacementSignature(source) !== this.replacementKey) this.rebuildEnvironment();
    const alive = new Set<string>();
    this.lockedIds = new Set();
    for (const room of this.map.rooms) {
      const preset = this.target.presetOfRoom(this.map, room.id);
      for (const object of source.data.presets[preset] ?? []) {
        alive.add(object.id);
        if (object.locked) this.lockedIds.add(object.id);
        this.ensureInstance(room.id, object);
      }
    }
    for (const [id, rooms] of this.instances) {
      if (alive.has(id)) continue;
      rooms.forEach((instance) => instance.removeFromParent());
      this.instances.delete(id); this.instanceAsset.delete(id);
    }
    this.setSelection(this.selection.filter((id) => alive.has(id)));
  }

  private ensureInstance(roomId: string, object: DungeonEditorObject) {
    const rooms = this.instances.get(object.id) ?? new Map<string, THREE.Object3D>();
    this.instances.set(object.id, rooms);
    const existing = rooms.get(roomId);
    const loadKey = `${object.id}|${roomId}`;
    if (existing && this.instanceAsset.get(object.id) === object.asset && existing.userData.asset === object.asset) {
      applyObjectTransform(existing, object);
      this.updateColliderHelper(existing, object);
      return;
    }
    const token = (this.pendingLoads.get(loadKey) ?? 0) + 1;
    this.pendingLoads.set(loadKey, token);
    this.instanceAsset.set(object.id, object.asset);
    const source = this.source!;
    void createObjectModel(source, object).then((instance) => {
      if (this.disposed || this.pendingLoads.get(loadKey) !== token) return;
      const current = this.currentObject(object.id);
      if (!current) return;
      const model = instance ?? this.placeholder();
      model.userData.editorObjectId = object.id;
      model.userData.asset = current.asset;
      applyObjectTransform(model, current);
      rooms.get(roomId)?.removeFromParent();
      rooms.set(roomId, model);
      this.roomGroups.get(roomId)?.add(model);
      this.updateColliderHelper(model, current);
      if (this.selection.includes(object.id)) this.setSelection(this.selection);
    });
  }

  private placeholder() {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true }));
    mesh.position.y = 1;
    const group = new THREE.Group(); group.add(mesh);
    return group;
  }

  private currentObject(id: string): DungeonEditorObject | null {
    if (!this.source) return null;
    for (const objects of Object.values(this.source.data.presets)) {
      const found = objects.find((object) => object.id === id);
      if (found) return found;
    }
    return null;
  }

  private updateColliderHelper(instance: THREE.Object3D, object: DungeonEditorObject) {
    let helper = instance.children.find((child) => child.userData.colliderHelper) as THREE.LineSegments | undefined;
    if (!object.collider.enabled) { helper?.removeFromParent(); return; }
    if (!helper) {
      helper = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x38f0a0, depthTest: false, transparent: true, opacity: 0.9, fog: false }));
      helper.userData.colliderHelper = true;
      helper.userData.noToon = true;
      helper.renderOrder = 10;
      instance.add(helper);
    }
    helper.position.set(...object.collider.center);
    helper.scale.set(...object.collider.size);
    helper.visible = this.showColliders;
  }

  /* ------------------------------------------------------------------ focus room / markers */
  setFocusRoom(roomId: string) {
    if (!this.map) return;
    const room = this.map.rooms.find((candidate) => candidate.id === roomId);
    if (!room) return;
    this.focusRoomId = roomId;
    this.grid.position.set(Math.round(room.position.x / CELL) * CELL, GROUND_Y + 0.02, Math.round(room.position.z / CELL) * CELL);
    this.markers.children.forEach((child) => { if (child.userData.roomId) (child as THREE.Object3D).userData.focus = child.userData.roomId === roomId; });
    this.frameRoom(room);
    this.setSelection(this.selection);
  }
  getFocusRoomId() { return this.focusRoomId; }

  private frameRoom(room: DungeonRoomNode) {
    const center = new THREE.Vector3(room.position.x, GROUND_Y, room.position.z);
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
  setFogPreview(show: boolean) { this.fogPreview = show; this.scene.fog = show ? this.env?.fog ?? null : null; }
  private fogPreview = true;
  setShowColliders(show: boolean) {
    this.showColliders = show;
    this.instances.forEach((rooms) => rooms.forEach((instance) => instance.children.forEach((child) => { if (child.userData.colliderHelper) child.visible = show; })));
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
  setSelection(ids: string[]) {
    this.selection = ids;
    this.selectionHelpers.clear();
    const focus = ids.map((id) => this.instances.get(id)?.get(this.focusRoomId)).filter((value): value is THREE.Object3D => Boolean(value));
    focus.forEach((object) => {
      const helper = new THREE.BoxHelper(object, 0xffe066);
      helper.userData.noToon = true;
      (helper.material as THREE.LineBasicMaterial).depthTest = false;
      helper.renderOrder = 11;
      this.selectionHelpers.add(helper);
    });
    const editable = ids.filter((id) => !this.lockedIds.has(id));
    const editableObjects = editable.map((id) => this.instances.get(id)?.get(this.focusRoomId)).filter((value): value is THREE.Object3D => Boolean(value));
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
    (this.proxy.userData.multi as string[]).forEach((id) => { const object = this.instances.get(id)?.get(this.focusRoomId); if (object) start.set(id, object.position.clone()); });
    start.set("__proxy", this.proxy.position.clone());
    this.multiStart = start;
  }

  private onLiveTransform() {
    const object = this.tc.object;
    if (!object) return;
    if (object === this.proxy && this.multiStart) {
      const delta = this.proxy.position.clone().sub(this.multiStart.get("__proxy")!);
      this.multiStart.forEach((start, id) => { if (id === "__proxy") return; this.mirror(id, (target) => target.position.copy(start).add(delta)); });
    } else {
      const id = object.userData.editorObjectId as string;
      this.mirror(id, (target) => { target.position.copy(object.position); target.quaternion.copy(object.quaternion); target.scale.copy(object.scale); });
    }
    this.selectionHelpers.children.forEach((helper) => (helper as THREE.BoxHelper).update());
  }
  /** Applies a live change to every room copy of the object. */
  private mirror(id: string, apply: (target: THREE.Object3D) => void) {
    this.instances.get(id)?.forEach((instance) => apply(instance));
  }

  private commitTransform() {
    const object = this.tc.object;
    if (!object) return;
    const ids = object === this.proxy ? (this.proxy.userData.multi as string[]) : [object.userData.editorObjectId as string];
    const changes = ids.flatMap((id) => {
      const instance = this.instances.get(id)?.get(this.focusRoomId);
      return instance ? [{ id, position: toVec3(instance.position), rotation: toVec3(instance.rotation), scale: toVec3(instance.scale) }] : [];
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
    this.raycaster.setFromCamera(pointer, this.camera);
    const focusGroup = this.roomGroups.get(this.focusRoomId);
    const hits = focusGroup ? this.raycaster.intersectObject(focusGroup, true).filter((hit) => !hit.object.userData.colliderHelper) : [];
    for (const hit of hits) {
      for (let node: THREE.Object3D | null = hit.object; node; node = node.parent) {
        if (node.userData.editorObjectId) { this.callbacks.onPick({ kind: "object", id: node.userData.editorObjectId }, event.shiftKey || event.ctrlKey); return; }
      }
    }
    if (this.env) {
      const buildings = this.env.root.children.filter((child) => child.name.startsWith("building:") && child.visible);
      const buildingHit = this.raycaster.intersectObjects(buildings, true)[0];
      if (buildingHit) {
        for (let node: THREE.Object3D | null = buildingHit.object; node; node = node.parent) {
          if (node.name.startsWith("building:")) { this.callbacks.onPick({ kind: "building", model: node.name.slice(9) as BuildingModelId }, false); return; }
        }
      }
    }
    this.callbacks.onPick(null, event.shiftKey);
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
    this.resize();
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
    const object = this.selection.map((id) => this.instances.get(id)?.get(this.focusRoomId)).find(Boolean);
    if (!object) { const room = this.map?.rooms.find((candidate) => candidate.id === this.focusRoomId); if (room) this.frameRoom(room); return; }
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

  /** World point on the ground in front of the camera inside the focus room → room-local (for new objects). */
  getDropPoint(): Vec3 {
    const group = this.roomGroups.get(this.focusRoomId);
    if (!group) return [0, 0, 0];
    const local = group.worldToLocal(this.orbit.target.clone());
    const half = PLAZA_HALF_CELLS * CELL - 1;
    return [round(THREE.MathUtils.clamp(local.x, -half, half)), 0, round(THREE.MathUtils.clamp(local.z, -half, half))];
  }

  /** Bounding box of an object's model in its own local frame (for automatic colliders). */
  measureLocal(id: string): { center: Vec3; size: Vec3 } | null {
    const instance = this.instances.get(id)?.get(this.focusRoomId);
    if (!instance) return null;
    const clone = new THREE.Group();
    instance.children.filter((child) => !child.userData.colliderHelper).forEach((child) => clone.add(child.clone()));
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    if (box.isEmpty()) return null;
    return { center: toVec3(box.getCenter(new THREE.Vector3())), size: toVec3(box.getSize(new THREE.Vector3())) };
  }
  /** World-size of an object in the focus room (inspector "Bounding Box"). */
  measureWorld(id: string): Vec3 | null {
    const instance = this.instances.get(id)?.get(this.focusRoomId);
    if (!instance) return null;
    const hidden = instance.children.filter((child) => child.userData.colliderHelper);
    hidden.forEach((child) => child.removeFromParent());
    const size = new THREE.Box3().setFromObject(instance).getSize(new THREE.Vector3());
    hidden.forEach((child) => instance.add(child));
    return toVec3(size);
  }

  /* ------------------------------------------------------------------ colliders / access warnings */
  private buildingColliders(): WorldCollider[] {
    if (!this.env || !this.source) return [];
    const out: WorldCollider[] = [];
    for (const child of this.env.root.children) {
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
    this.instances.forEach((rooms, id) => rooms.forEach((instance, roomId) => {
      const object = this.currentObject(id);
      if (!object?.collider.enabled || !object.visible) return;
      instance.updateMatrixWorld(true);
      const box = new THREE.Box3();
      const [cx, cy, cz] = object.collider.center, [sx, sy, sz] = object.collider.size;
      for (const dx of [-0.5, 0.5]) for (const dy of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) {
        box.expandByPoint(corner.set(cx + dx * sx, cy + dy * sy, cz + dz * sz).applyMatrix4(instance.matrixWorld));
      }
      out.push({ min: box.min, max: box.max, label: object.name, roomId, objectId: id });
    }));
    return out;
  }
  /**
   * Basic reachability warnings (no path-finding): a preset collider that covers a room's camera stop, its monster,
   * or a passage camera path of that room is reported (per room copy).
   */
  getAccessWarnings(): AccessWarning[] {
    if (!this.map || !this.target) return [];
    const map = this.map;
    const warnings: AccessWarning[] = [];
    const segDist = (p: THREE.Vector2, a: THREE.Vector2, b: THREE.Vector2) => {
      const ab = b.clone().sub(a); const t = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(ab.lengthSq(), 1e-9), 0, 1);
      return p.distanceTo(a.clone().addScaledVector(ab, t));
    };
    const boxDist = (collider: WorldCollider, point: THREE.Vector2) => {
      const dx = Math.max(collider.min.x - point.x, 0, point.x - collider.max.x), dz = Math.max(collider.min.z - point.y, 0, point.y - collider.max.z);
      return Math.hypot(dx, dz);
    };
    for (const collider of this.getWorldColliders()) {
      if (!collider.roomId || !collider.objectId) continue;
      if (collider.max.y < GROUND_Y + 0.3 || collider.min.y > GROUND_Y + 2.5) continue; // walk-over / overhead
      const room = map.rooms.find((candidate) => candidate.id === collider.roomId)!;
      const preset = this.target.presetOfRoom(map, room.id);
      const camera = new THREE.Vector2(room.explorationCameraPose.position[0], room.explorationCameraPose.position[2]);
      if (boxDist(collider, camera) < 1.5) warnings.push({ roomId: room.id, preset, objectId: collider.objectId, text: `${collider.label}: 방의 카메라 정지 위치를 막습니다.` });
      const monster = room.combatConfig?.monsterPosition ?? room.eliteConfig?.monsterPosition;
      if (monster && boxDist(collider, new THREE.Vector2(monster[0], monster[2])) < 1.5) warnings.push({ roomId: room.id, preset, objectId: collider.objectId, text: `${collider.label}: 몬스터 위치와 겹칩니다.` });
      for (const connection of map.connections) {
        if (connection.fromRoomId !== room.id && connection.toRoomId !== room.id) continue;
        const from = map.rooms.find((candidate) => candidate.id === connection.fromRoomId)!.explorationCameraPose.position;
        const to = map.rooms.find((candidate) => candidate.id === connection.toRoomId)!.explorationCameraPose.position;
        const points = [from, ...connection.cameraPath.map((point) => point.position), to].map(([x, , z]) => new THREE.Vector2(x, z));
        const center = new THREE.Vector2((collider.min.x + collider.max.x) / 2, (collider.min.z + collider.max.z) / 2);
        const halfDiag = Math.hypot(collider.max.x - collider.min.x, collider.max.z - collider.min.z) / 2;
        let blocked = false;
        for (let index = 1; index < points.length && !blocked; index += 1) {
          // sample the segment: any sample inside the (inflated) box blocks the passage
          for (let t = 0; t <= 1; t += 0.05) {
            const p = points[index - 1].clone().lerp(points[index], t);
            if (boxDist(collider, p) < 1.2) { blocked = true; break; }
          }
          if (!blocked && segDist(center, points[index - 1], points[index]) < halfDiag * 0.2) blocked = true;
        }
        if (blocked) warnings.push({ roomId: room.id, preset, objectId: collider.objectId, text: `${collider.label}: 통로(${connection.fromRoomId} ↔ ${connection.toRoomId})의 이동 경로를 막습니다.` });
      }
    }
    return warnings;
  }

  /* ------------------------------------------------------------------ walk (in-editor test of colliders) */
  startWalk() {
    if (!this.map) return;
    const room = this.map.rooms.find((candidate) => candidate.id === this.focusRoomId) ?? this.map.rooms[0];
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
    const room = this.map?.rooms.find((candidate) => candidate.id === this.focusRoomId);
    if (room) this.frameRoom(room);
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

  /** Re-creates every instance of an asset (its import transform / textures changed) and the street when it replaces a building. */
  refreshAsset(assetId: string) {
    for (const [id, rooms] of this.instances) {
      if (this.instanceAsset.get(id) !== assetId) continue;
      rooms.forEach((instance) => instance.removeFromParent());
      this.instances.delete(id); this.instanceAsset.delete(id);
    }
    if (this.source && Object.values(this.source.data.modelReplacements).some((replacement) => replacement?.asset === assetId)) this.replacementKey = "";
    if (this.source) this.syncObjects(this.source);
  }
  /** Size ratio of a replaced building to the original footprint (≈1 = same; the inspector warns outside 0.8–1.25). */
  getReplacementRatio(model: BuildingModelId): number | null {
    const lod = this.env?.root.children.find((child) => child.name === `building:${model}` && child.userData.replacedBy);
    const footprint = lod?.userData.footprint as { minX: number; maxX: number; minZ: number; maxZ: number } | undefined;
    if (!lod || !footprint) return null;
    const box = new THREE.Box3().setFromObject(lod);
    const size = box.getSize(new THREE.Vector3());
    return Math.max(size.x / Math.max(0.01, footprint.maxX - footprint.minX), size.z / Math.max(0.01, footprint.maxZ - footprint.minZ));
  }
  /** Renderer load of the current view (performance panel). */
  getRenderInfo() { const info = this.renderer.info; return { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures }; }

  /** The focus room's game camera stop (world): position + look-at. */
  getFocusRoomCamera() { const room = this.map?.rooms.find((candidate) => candidate.id === this.focusRoomId); return room ? { position: room.explorationCameraPose.position, lookAt: room.explorationCameraPose.lookAt, center: [Math.round(room.position.x / CELL) * CELL, GROUND_Y, Math.round(room.position.z / CELL) * CELL] } : null; }
  /** Automation: CSS pixel position (relative to the canvas) of an object's origin in the focus room. */
  projectToScreen(id: string): { x: number; y: number } | null {
    const instance = this.instances.get(id)?.get(this.focusRoomId);
    if (!instance) return null;
    const point = instance.getWorldPosition(new THREE.Vector3()).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: (point.x + 1) / 2 * rect.width, y: (1 - point.y) / 2 * rect.height };
  }
  /** Debug / automation: counts for verification. */
  debugState() {
    const replaced = this.env?.root.children.filter((child) => child.userData.replacedBy).length ?? 0;
    let instances = 0; this.instances.forEach((rooms) => { instances += rooms.size; });
    return { focusRoomId: this.focusRoomId, selection: [...this.selection], instances, replaced, view: this.viewMode, gizmo: this.tc.mode, walking: Boolean(this.walk), attached: Boolean(this.tc.object) };
  }
  getVisualSource() { return this.source; }
  getData(): DungeonVisualOverride | null { return this.source?.data ?? null; }
}
