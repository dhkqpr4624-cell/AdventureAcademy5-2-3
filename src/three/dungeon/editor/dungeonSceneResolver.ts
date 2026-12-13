import type { DungeonMapDefinition } from "../../../game/dungeon/dungeonTypes";
import { CELL, GROUND_Y, PLAZA_HALF_CELLS, cellOf, computeGyeongseongOpenCells } from "../gyeongseong/gyeongseongLayout";
import {
  corridorKey, type DungeonEditorObject, type DungeonVisualOverride, type RoomPresetId, type RoomSide, type Vec3,
} from "./dungeonEditorData";

/**
 * Phase 9 Hotfix 1 · resolved scene of a DATA street (three-free; the game, Test Play and the editor all use it).
 *
 * From a generated (visual) map and the dungeon's editor data it lists every object placement with a STABLE key:
 *   room objects   `<room id>/<object id>`           (room ids are template slot ids: identical for every seed / layout)
 *   street objects `<room a>|<room b>/<object id>#k`  (k = repeat index along that corridor)
 * Room objects live in the room frame (origin = room centre on the ground, world axes); street objects in the
 * corridor frame (origin = middle of the street, +Z along the street from room a to room b, the frame is rotated
 * by `frame.rotationY`). Per-place overrides (hide / move / replace / extra objects) are applied here.
 * Build-time suppression (deterministic, same everywhere): a placement hidden by its side rule, hidden by an
 * override, a BUILDING whose footprint covers a plaza / street cell ("open-area": it would block the way), or the
 * lower-priority one of two overlapping buildings ("overlap": instance extras > room presets > streets).
 */
export type SceneFrame = { origin: Vec3; rotationY: number };
export type ResolvedRoom = { roomId: string; presetId: RoomPresetId; center: [number, number]; open: Record<RoomSide, boolean> };
export type ResolvedStreet = { key: string; from: string; to: string; center: [number, number]; length: number; rotationY: number; axis: "x" | "z" };
export type SuppressReason = "rule" | "hidden" | "open-area" | "overlap" | "invisible";
export type ResolvedPlacement = {
  key: string;
  scope: "room" | "street";
  /** room id or corridor key */
  scopeKey: string;
  /** room preset id or "street" */
  presetId: RoomPresetId | "street";
  objectId: string;
  origin: "preset" | "instance";
  /** the object with this place's override applied (position = in its frame) */
  object: DungeonEditorObject;
  frame: SceneFrame;
  repeatIndex: number;
  /** tiling depth override (street "stretch" objects): local Z extent before the object's scale */
  tilingDepth?: number;
  suppressed?: SuppressReason;
  /** world-axis footprint used for suppression (buildings with a known size) */
  footprint?: { minX: number; maxX: number; minZ: number; maxZ: number };
};
export type ResolvedScene = { rooms: ResolvedRoom[]; streets: ResolvedStreet[]; placements: ResolvedPlacement[] };
/** world size of an asset reference at object scale 1 (after its import transform); null = unknown */
export type SizeOf = (assetRef: string) => Vec3 | null;

export const roomCenter = (position: { x: number; z: number }): [number, number] => [Math.round(position.x / CELL) * CELL, Math.round(position.z / CELL) * CELL];
const PLAZA_HALF = PLAZA_HALF_CELLS * CELL;

function applyOverride(object: DungeonEditorObject, data: DungeonVisualOverride, placeKey: string): { object: DungeonEditorObject; hidden: boolean } {
  const change = data.instanceOverrides[placeKey]?.objects[object.id];
  if (!change) return { object, hidden: false };
  return {
    object: { ...object, position: change.position ?? object.position, rotation: change.rotation ?? object.rotation, scale: change.scale ?? object.scale, asset: change.asset ?? object.asset },
    hidden: Boolean(change.hidden),
  };
}

const footprintOf = (placement: Pick<ResolvedPlacement, "object" | "frame">, sizeOf: SizeOf) => {
  const size = sizeOf(placement.object.asset);
  if (!size) return undefined;
  const { object, frame } = placement;
  const hx = Math.abs(size[0] * object.scale[0]) / 2, hz = Math.abs(size[2] * object.scale[2]) / 2;
  const yaw = frame.rotationY + object.rotation[1];
  const c = Math.cos(frame.rotationY), s = Math.sin(frame.rotationY);
  // object origin in world (frame rotation about Y: x' = x cos + z sin, z' = −x sin + z cos)
  const [px, , pz] = object.position;
  const wx = frame.origin[0] + px * c + pz * s, wz = frame.origin[2] - px * s + pz * c;
  const ex = Math.abs(hx * Math.cos(yaw)) + Math.abs(hz * Math.sin(yaw));
  const ez = Math.abs(hx * Math.sin(yaw)) + Math.abs(hz * Math.cos(yaw));
  return { minX: wx - ex, maxX: wx + ex, minZ: wz - ez, maxZ: wz + ez };
};

/** `map` is the VISUAL map (toGyeongseongVisualMap). */
export function resolveDungeonScene(
  map: DungeonMapDefinition, data: DungeonVisualOverride,
  presetOfRoom: (map: DungeonMapDefinition, roomId: string) => RoomPresetId, sizeOf: SizeOf,
): ResolvedScene {
  // procedural streets (the planner's buildings stay): room presets only, no corridor objects / building suppression
  const dataStreet = data.streetMode === "data";
  const byId = new Map(map.rooms.map((room) => [room.id, room]));
  const rooms: ResolvedRoom[] = map.rooms.map((room) => {
    const open: Record<RoomSide, boolean> = { n: false, e: false, s: false, w: false };
    for (const connection of map.connections) {
      const otherId = connection.fromRoomId === room.id ? connection.toRoomId : connection.toRoomId === room.id ? connection.fromRoomId : null;
      const other = otherId ? byId.get(otherId) : null;
      if (!other) continue;
      const dx = other.position.x - room.position.x, dz = other.position.z - room.position.z;
      if (Math.abs(dx) > Math.abs(dz)) open[dx > 0 ? "e" : "w"] = true; else open[dz > 0 ? "s" : "n"] = true;
    }
    return { roomId: room.id, presetId: presetOfRoom(map, room.id), center: roomCenter(room.position), open };
  });
  const streets: ResolvedStreet[] = map.connections.map((connection) => {
    const [fromId, toId] = [connection.fromRoomId, connection.toRoomId].sort();
    const a = roomCenter(byId.get(fromId)!.position), b = roomCenter(byId.get(toId)!.position);
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const distance = Math.hypot(dx, dz);
    return {
      key: corridorKey(fromId, toId), from: fromId, to: toId,
      center: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], length: Math.max(0, distance - 2 * PLAZA_HALF),
      rotationY: Math.atan2(dx, dz), axis: Math.abs(dx) > Math.abs(dz) ? "x" : "z",
    };
  });

  const placements: ResolvedPlacement[] = [];
  for (const room of rooms) {
    const frame: SceneFrame = { origin: [room.center[0], GROUND_Y, room.center[1]], rotationY: 0 };
    const list: [DungeonEditorObject, "preset" | "instance"][] = [
      ...(data.presets[room.presetId] ?? []).map((object) => [object, "preset"] as [DungeonEditorObject, "preset"]),
      ...(data.instanceOverrides[room.roomId]?.extra ?? []).map((object) => [object, "instance"] as [DungeonEditorObject, "instance"]),
    ];
    for (const [raw, origin] of list) {
      const { object, hidden } = origin === "preset" ? applyOverride(raw, data, room.roomId) : { object: raw, hidden: false };
      const rule = object.when ?? "always";
      const shown = rule === "always" ? true
        : rule === "closed" ? !room.open[object.side ?? "n"]
        : rule === "open" ? room.open[object.side ?? "n"]
        : !room.open[(object.corner ?? "ne")[0] as RoomSide] && !room.open[(object.corner ?? "ne")[1] as RoomSide];
      placements.push({
        key: `${room.roomId}/${object.id}`, scope: "room", scopeKey: room.roomId, presetId: room.presetId, objectId: object.id, origin, object, frame, repeatIndex: 0,
        suppressed: !object.visible ? "invisible" : hidden ? "hidden" : !shown ? "rule" : undefined,
      });
    }
  }
  for (const street of dataStreet ? streets : []) {
    const frame: SceneFrame = { origin: [street.center[0], GROUND_Y, street.center[1]], rotationY: street.rotationY };
    const list: [DungeonEditorObject, "preset" | "instance"][] = [
      ...data.presets.street.map((object) => [object, "preset"] as [DungeonEditorObject, "preset"]),
      ...(data.instanceOverrides[street.key]?.extra ?? []).map((object) => [object, "instance"] as [DungeonEditorObject, "instance"]),
    ];
    const half = street.length / 2;
    for (const [raw, origin] of list) {
      const { object, hidden } = origin === "preset" ? applyOverride(raw, data, street.key) : { object: raw, hidden: false };
      const base = { scope: "street" as const, scopeKey: street.key, presetId: "street" as const, objectId: object.id, origin, frame };
      const suppressed: SuppressReason | undefined = !object.visible ? "invisible" : hidden ? "hidden" : undefined;
      if (street.length <= 0.01) continue;
      if (object.stretch) {
        placements.push({ ...base, key: `${street.key}/${object.id}#0`, object: { ...object, position: [object.position[0], object.position[1], 0] }, repeatIndex: 0, tilingDepth: street.length / Math.max(1e-6, Math.abs(object.scale[2])), suppressed });
        continue;
      }
      const z0 = object.position[2];
      const step = object.repeat ?? 0;
      const indices = step > 0 ? Array.from({ length: 2 * Math.ceil(half / step) + 3 }, (_, i) => i - Math.ceil(half / step) - 1) : [0];
      for (const k of indices) {
        const z = z0 + k * step;
        if (Math.abs(z) > half + 1e-6) continue;
        placements.push({ ...base, key: `${street.key}/${object.id}#${k}`, object: { ...object, position: [object.position[0], object.position[1], z] }, repeatIndex: k, suppressed });
      }
    }
  }

  if (!dataStreet) return { rooms, streets, placements };
  // suppression: buildings on open cells, then overlapping buildings
  const open = computeGyeongseongOpenCells(map);
  const isOpen = (x: number, z: number) => open.has(`${cellOf(x)},${cellOf(z)}`);
  const buildings: ResolvedPlacement[] = [];
  for (const placement of placements) {
    if (placement.suppressed || placement.object.category !== "building" || placement.object.tiling) continue;
    const footprint = footprintOf(placement, sizeOf);
    if (!footprint) continue;
    placement.footprint = footprint;
    const inset = 0.6;
    let blocked = false;
    for (let x = footprint.minX + inset; x <= footprint.maxX - inset + 1e-6 && !blocked; x += 1.5) {
      for (let z = footprint.minZ + inset; z <= footprint.maxZ - inset + 1e-6 && !blocked; z += 1.5) blocked = isOpen(x, z);
    }
    if (!blocked) for (const [x, z] of [[footprint.maxX - inset, footprint.maxZ - inset], [footprint.minX + inset, footprint.maxZ - inset], [footprint.maxX - inset, footprint.minZ + inset]]) blocked ||= isOpen(x, z);
    if (blocked) placement.suppressed = "open-area";
    else buildings.push(placement);
  }
  const rank = (placement: ResolvedPlacement) => placement.origin === "instance" ? 0 : placement.scope === "room" ? 1 : 2;
  buildings.sort((a, b) => rank(a) - rank(b) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const kept: ResolvedPlacement[] = [];
  for (const placement of buildings) {
    const f = placement.footprint!;
    const area = (f.maxX - f.minX) * (f.maxZ - f.minZ);
    const clash = kept.some((other) => {
      const g = other.footprint!;
      const ox = Math.min(f.maxX, g.maxX) - Math.max(f.minX, g.minX), oz = Math.min(f.maxZ, g.maxZ) - Math.max(f.minZ, g.minZ);
      if (ox <= 0 || oz <= 0) return false;
      return ox * oz > 0.25 * Math.min(area, (g.maxX - g.minX) * (g.maxZ - g.minZ));
    });
    if (clash) placement.suppressed = "overlap"; else kept.push(placement);
  }
  return { rooms, streets, placements };
}

/** World position of a placement's object origin. */
export function placementWorldPosition(placement: Pick<ResolvedPlacement, "object" | "frame">): Vec3 {
  const { frame, object } = placement;
  const c = Math.cos(frame.rotationY), s = Math.sin(frame.rotationY);
  const [px, py, pz] = object.position;
  return [frame.origin[0] + px * c + pz * s, frame.origin[1] + py, frame.origin[2] - px * s + pz * c];
}
