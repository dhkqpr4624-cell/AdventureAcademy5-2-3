import type { MapTemplate, MapTemplateConnectionCandidate, MapTemplateRoomSlot } from "./dungeonGenerationTypes";
import { FLOOR1_MAP_TEMPLATES } from "./mapTemplates";
import { createSeededRandom } from "./seededRandom";

/**
 * Phase 9 Hotfix 1 · shared 3D dungeon LAYOUT PRESETS (Unit 3 · Dungeon 1, 2, 3, 5, 6, 8; ready for Dungeon 9).
 *
 * Only the GEOMETRY of the generated room graph changes. Every preset uses exactly the room slots of the original
 * templates (`start`, three dead-end story rooms `story-*`, `final` and six flexible rooms; the 10-room variant drops
 * one flexible leaf like the original "branch-b" template), so the existing generator (room types from the floor's
 * question count, question sets, validation) and every floor's `prepareMap` (rescue room = the start room's only
 * neighbour, story rooms by id, elite / combat rules, final-room gate) run unchanged:
 *   - room count 10 or 11 (same 50 / 50 split as before), normal / elite / event rooms from the question plan,
 *   - the start room has exactly ONE exit (the floor's required mid event / rescue fight is always on the main route),
 *   - the three story rooms are leaves on three different side branches, never on the main route,
 *   - the final room is the end of the main route (a dead end).
 * A new run picks a compatible preset from its seed (never the same as the previous run of that floor when
 * possible), then a seeded variant: mirror / 90° rotation (only orientations whose first move and final room are
 * not behind the player — the camera always starts facing north and walking "back" is the reverse move), side
 * branches flipped to the other side of their parent, and longer street spacing (16 → 20 logical units). Every
 * candidate is checked (graph + geometry); after a limited number of tries the unvaried preset, and finally the
 * original templates, are used. A run's seed carries the preset id (`::layout-v2:pNN`), so a reload / "이어하기"
 * rebuilds exactly the same map; seeds without that marker (saves from before this change) keep the old generation.
 */
export const LAYOUT_VERSION_MARKER = "::layout-v2:";
export const LAYOUT_PRESET_FLOORS = ["unit3-floor-1", "unit3-floor-2", "unit3-floor-3", "unit3-floor-5", "unit3-floor-6", "unit3-floor-8", "unit3-floor-9"] as const;
/** grid unit (logical) and the longer street variant; ×3 in the Gyeongseong visual map (48 / 60 world units) */
export const LAYOUT_GRID = 16;
export const LAYOUT_LONG_GAP = 20;
const MAX_VARIANT_TRIES = 8;

type SlotId = "start" | "final" | "story-hand-axe" | "story-tanged-point" | "story-pottery" | "junction-a" | "west-a" | "east-a" | "junction-b" | "west-b" | "east-b";
type GridRoom = { slot: SlotId; x: number; z: number };
export type LayoutPreset = {
  id: string;
  label: string;
  rooms: GridRoom[];
  /** undirected edges (grid neighbours on one axis; may span 2 cells when the middle cell is empty) */
  edges: [SlotId, SlotId][];
  /** flexible leaf dropped by the 10-room variant */
  optional: SlotId;
};

const r = (slot: SlotId, x: number, z: number): GridRoom => ({ slot, x, z });
const S = "start", F = "final", H = "story-hand-axe", T = "story-tanged-point", P = "story-pottery";
const A = "junction-a", B = "junction-b", C = "west-a", D = "east-a", E = "west-b", G = "east-b";

/** north = −z (the dungeon camera faces north). */
export const DUNGEON_LAYOUT_PRESETS: readonly LayoutPreset[] = [
  { id: "p01", label: "01 직선 분기형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(B, 0, -2), r(G, 0, -3), r(F, 0, -4), r(C, -1, -1), r(H, -2, -1), r(D, 1, -2), r(T, 2, -2), r(P, -1, -3), r(E, 1, -3)],
    edges: [[S, A], [A, B], [B, G], [G, F], [A, C], [C, H], [B, D], [D, T], [G, P], [G, E]] },
  { id: "p02", label: "02 지그재그형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(C, 1, -1), r(B, 1, -2), r(D, 0, -2), r(G, 0, -3), r(F, 1, -3), r(H, -1, -1), r(T, 2, -1), r(P, -1, -2), r(E, -1, -3)],
    edges: [[S, A], [A, C], [C, B], [B, D], [D, G], [G, F], [A, H], [C, T], [D, P], [G, E]] },
  { id: "p03", label: "03 U자형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(B, 0, -2), r(C, 1, -2), r(D, 2, -2), r(G, 2, -1), r(F, 2, 0), r(H, -1, -1), r(T, 0, -3), r(P, 2, -3), r(E, 1, -3)],
    edges: [[S, A], [A, B], [B, C], [C, D], [D, G], [G, F], [A, H], [B, T], [D, P], [C, E]] },
  { id: "p04", label: "04 S자형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(C, -1, -1), r(B, -1, -2), r(D, -1, -3), r(G, 0, -3), r(F, 1, -3), r(H, 1, -1), r(T, -2, -2), r(P, 0, -4), r(E, -2, -3)],
    edges: [[S, A], [A, C], [C, B], [B, D], [D, G], [G, F], [A, H], [B, T], [G, P], [D, E]] },
  { id: "p05", label: "05 계단형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(C, 1, -1), r(B, 1, -2), r(D, 2, -2), r(G, 2, -3), r(F, 3, -3), r(H, -1, -1), r(T, 0, -2), r(P, 1, -3), r(E, 3, -2)],
    edges: [[S, A], [A, C], [C, B], [B, D], [D, G], [G, F], [A, H], [B, T], [G, P], [D, E]] },
  { id: "p06", label: "06 긴 골목형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -2), r(B, 0, -3), r(G, 0, -5), r(F, 0, -6), r(C, -1, -2), r(H, -2, -2), r(D, 1, -3), r(T, 2, -3), r(P, 1, -5), r(E, -1, -5)],
    edges: [[S, A], [A, B], [B, G], [G, F], [A, C], [C, H], [B, D], [D, T], [G, P], [G, E]] },
  { id: "p07", label: "07 ㄱ자 분기형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(B, 0, -2), r(C, -1, -2), r(D, -2, -2), r(F, -2, -3), r(H, 1, -1), r(T, 0, -3), r(P, -1, -3), r(G, -1, -1), r(E, -3, -2)],
    edges: [[S, A], [A, B], [B, C], [C, D], [D, F], [A, H], [B, T], [C, P], [A, G], [D, E]] },
  { id: "p08", label: "08 ㄹ자 골목형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(C, -1, -1), r(B, -2, -1), r(D, -2, -2), r(G, -1, -2), r(F, 0, -2), r(H, -1, 0), r(T, -3, -1), r(P, -3, -2), r(E, -1, -3)],
    edges: [[S, A], [A, C], [C, B], [B, D], [D, G], [G, F], [C, H], [B, T], [D, P], [G, E]] },
  { id: "p09", label: "09 중앙 교차형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(B, 0, -2), r(C, -1, -2), r(H, -2, -2), r(D, 1, -2), r(T, 2, -2), r(G, 0, -3), r(F, 0, -4), r(P, 1, -3), r(E, -1, -3)],
    edges: [[S, A], [A, B], [B, C], [C, H], [B, D], [D, T], [B, G], [G, F], [G, P], [C, E]] },
  { id: "p10", label: "10 외곽 우회형", optional: E,
    rooms: [r(S, 0, 0), r(A, 0, -1), r(C, -1, -1), r(B, -2, -1), r(D, -2, -2), r(G, -2, -3), r(F, -1, -3), r(H, 1, -1), r(T, -2, 0), r(P, -3, -2), r(E, -3, -3)],
    edges: [[S, A], [A, C], [C, B], [B, D], [D, G], [G, F], [A, H], [B, T], [D, P], [G, E]] },
];

/* ------------------------------------------------------------------ seeds */
export const isLayoutPresetFloor = (floorId: string) => (LAYOUT_PRESET_FLOORS as readonly string[]).includes(floorId);
export function parseLayoutSeed(seed: string): { presetIndex: number } | null {
  const match = new RegExp(`${LAYOUT_VERSION_MARKER.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}p(\\d{2})`).exec(seed);
  if (!match) return null;
  const presetIndex = Number(match[1]) - 1;
  return presetIndex >= 0 && presetIndex < DUNGEON_LAYOUT_PRESETS.length ? { presetIndex } : null;
}
export const layoutSeedSuffix = (presetIndex: number) => `${LAYOUT_VERSION_MARKER}p${String(presetIndex + 1).padStart(2, "0")}`;

const LAST_PRESET_KEY = "adventure-academy:last-layout-preset:";
const readLast = (floorId: string): number | null => {
  try { const value = globalThis.localStorage?.getItem(LAST_PRESET_KEY + floorId); return value === null || value === undefined ? null : Number(value); } catch { return null; }
};
const writeLast = (floorId: string, index: number) => { try { globalThis.localStorage?.setItem(LAST_PRESET_KEY + floorId, String(index)); } catch { /* storage unavailable */ } };
/**
 * Seed of a NEW run on a layout floor: picks a preset (avoiding the previous run's preset of the floor, remembered in
 * localStorage — a display preference, not save data) and writes it into the seed.
 */
export function createLayoutRunSeed(floorId: string, base: string): string {
  const random = createSeededRandom(`${base}::layout-pick`);
  const last = readLast(floorId);
  const choices = DUNGEON_LAYOUT_PRESETS.map((_, index) => index).filter((index) => index !== last);
  const presetIndex = choices[Math.floor(random.next() * choices.length)];
  writeLast(floorId, presetIndex);
  return `${base}${layoutSeedSuffix(presetIndex)}`;
}

/* ------------------------------------------------------------------ variants */
type Transform = { swap: boolean; flipX: boolean; flipZ: boolean };
/** the 8 axis-aligned symmetries (identity, mirrors, 90° rotations, transposes) */
const TRANSFORMS: Transform[] = [false, true].flatMap((swap) => [false, true].flatMap((flipX) => [false, true].map((flipZ) => ({ swap, flipX, flipZ }))));
const applyTransform = (room: GridRoom, t: Transform): GridRoom => {
  let x = t.swap ? room.z : room.x;
  let z = t.swap ? room.x : room.z;
  if (t.flipX) x = -x;
  if (t.flipZ) z = -z;
  return { ...room, x, z };
};
const adjacency = (preset: Pick<LayoutPreset, "edges">) => {
  const out = new Map<SlotId, SlotId[]>();
  preset.edges.forEach(([a, b]) => { out.set(a, [...(out.get(a) ?? []), b]); out.set(b, [...(out.get(b) ?? []), a]); });
  return out;
};

export type LayoutValidation = { ok: boolean; errors: string[] };
/** shortest path start → final (slot ids) */
export function mainRoute(preset: Pick<LayoutPreset, "edges">): SlotId[] {
  const adj = adjacency(preset);
  const previous = new Map<SlotId, SlotId>();
  const queue: SlotId[] = [S];
  const seen = new Set<SlotId>(queue);
  for (let i = 0; i < queue.length; i += 1) for (const next of adj.get(queue[i]) ?? []) if (!seen.has(next)) { seen.add(next); previous.set(next, queue[i]); queue.push(next); }
  const route: SlotId[] = [];
  for (let current: SlotId | undefined = F; current; current = previous.get(current)) { route.unshift(current); if (current === S) break; }
  return route[0] === S ? route : [];
}

/**
 * Graph + geometry check of one layout (grid units). Rules: unique cells, unit-axis edges (or a 2-cell edge over an
 * empty cell), every room reachable from the start, no cycle, start has one exit, story rooms are leaves off the
 * main route on different branches, final is the main route's dead end ≥ 3 steps away, no corridor through another
 * room, no crossing / touching corridors, no two exits of a room in the same direction.
 */
export function validateLayout(preset: Pick<LayoutPreset, "rooms" | "edges">): LayoutValidation {
  const errors: string[] = [];
  const at = new Map(preset.rooms.map((room) => [room.slot, room]));
  const cells = new Set<string>();
  for (const room of preset.rooms) {
    const key = `${room.x},${room.z}`;
    if (cells.has(key)) errors.push(`duplicate cell ${key}`);
    cells.add(key);
  }
  const pairs = new Set<string>();
  const segments: { a: GridRoom; b: GridRoom }[] = [];
  for (const [p, q] of preset.edges) {
    const a = at.get(p), b = at.get(q);
    if (!a || !b) { errors.push(`edge to missing room ${p}-${q}`); continue; }
    const pair = [p, q].sort().join("|");
    if (pairs.has(pair)) errors.push(`duplicate edge ${pair}`);
    pairs.add(pair);
    const dx = Math.abs(a.x - b.x), dz = Math.abs(a.z - b.z);
    if ((dx && dz) || dx + dz === 0 || dx + dz > 2) { errors.push(`edge ${pair} is not a 1–2 cell axis edge`); continue; }
    if (dx + dz === 2 && cells.has(`${(a.x + b.x) / 2},${(a.z + b.z) / 2}`)) errors.push(`edge ${pair} runs through a room`);
    segments.push({ a, b });
  }
  // corridors: no crossing / overlapping (shared room endpoints allowed)
  for (let i = 0; i < segments.length; i += 1) {
    for (let j = i + 1; j < segments.length; j += 1) {
      const s = segments[i], t = segments[j];
      const shared = [s.a, s.b].some((u) => [t.a, t.b].some((v) => u.slot === v.slot));
      const sx = [Math.min(s.a.x, s.b.x), Math.max(s.a.x, s.b.x)], sz = [Math.min(s.a.z, s.b.z), Math.max(s.a.z, s.b.z)];
      const tx = [Math.min(t.a.x, t.b.x), Math.max(t.a.x, t.b.x)], tz = [Math.min(t.a.z, t.b.z), Math.max(t.a.z, t.b.z)];
      if (shared) continue; // two exits of one room: only same-direction overlap, checked below
      if (Math.min(sx[1], tx[1]) >= Math.max(sx[0], tx[0]) && Math.min(sz[1], tz[1]) >= Math.max(sz[0], tz[0])) {
        errors.push(`corridors cross: ${s.a.slot}-${s.b.slot} × ${t.a.slot}-${t.b.slot}`);
      }
    }
  }
  const adj = adjacency(preset);
  // unique world direction per exit
  for (const room of preset.rooms) {
    const dirs = (adj.get(room.slot) ?? []).map((other) => { const o = at.get(other)!; return `${Math.sign(o.x - room.x)},${Math.sign(o.z - room.z)}`; });
    if (new Set(dirs).size !== dirs.length) errors.push(`${room.slot}: two exits in one direction`);
  }
  // reachability, cycles
  const seen = new Set<SlotId>([S]);
  const queue: SlotId[] = [S];
  for (let i = 0; i < queue.length; i += 1) for (const next of adj.get(queue[i]) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
  if (seen.size !== preset.rooms.length) errors.push("isolated room");
  if (preset.edges.length !== preset.rooms.length - 1) errors.push("not a tree (cycle or missing edge)");
  if ((adj.get(S) ?? []).length !== 1) errors.push("start must have exactly one exit");
  const route = mainRoute(preset);
  if (route.length < 4) errors.push("final room closer than 3 steps");
  if ((adj.get(F) ?? []).length !== 1) errors.push("final room must be a dead end");
  const onRoute = new Set(route);
  const parentOf = new Map<SlotId, SlotId>();
  {
    const q: SlotId[] = [S]; const visited = new Set<SlotId>(q);
    for (let i = 0; i < q.length; i += 1) for (const next of adj.get(q[i]) ?? []) if (!visited.has(next)) { visited.add(next); parentOf.set(next, q[i]); q.push(next); }
  }
  /** the main-route room where a side branch leaves the route, and the first room of that branch */
  const branchRoot = (slot: SlotId) => {
    let child = slot; let parent = parentOf.get(slot);
    while (parent && !onRoute.has(parent)) { child = parent; parent = parentOf.get(parent); }
    return { root: parent, next: child };
  };
  const branches = new Set<string>();
  for (const story of [H, T, P] as SlotId[]) {
    if ((adj.get(story) ?? []).length !== 1) errors.push(`${story} must be a dead end`);
    if (onRoute.has(story)) errors.push(`${story} is on the main route`);
    const { root, next } = branchRoot(story);
    branches.add(`${root}>${next}`);
  }
  if (branches.size !== 3) errors.push("story rooms must be on three different branches");
  return { ok: errors.length === 0, errors };
}

/** Builds the MapTemplate (logical units) of a preset variant. */
function toTemplate(preset: LayoutPreset, rooms: GridRoom[], edges: [SlotId, SlotId][], gapsX: Map<number, number>, gapsZ: Map<number, number>, label: string): MapTemplate {
  const coord = (value: number, gaps: Map<number, number>) => {
    // sum of the gaps between grid line 0 and `value` (each gap 16 or 20)
    let out = 0;
    for (let i = 0; i < Math.abs(value); i += 1) out += gaps.get(value > 0 ? i : -i - 1) ?? LAYOUT_GRID;
    return value >= 0 ? out : -out;
  };
  const original = new Map(FLOOR1_MAP_TEMPLATES[0].slots.map((slot) => [slot.id, slot]));
  const slots: MapTemplateRoomSlot[] = rooms.map((room) => {
    const base = original.get(room.slot)!;
    return { ...base, position: { x: coord(room.x, gapsX), y: 0, z: coord(room.z, gapsZ) } };
  });
  const at = new Map(rooms.map((room) => [room.slot, room]));
  const directionOf = (from: GridRoom, to: GridRoom) => (to.z < from.z ? "forward" : to.z > from.z ? "back" : to.x > from.x ? "right" : "left") as MapTemplateConnectionCandidate["directionFrom"];
  const connectionCandidates: MapTemplateConnectionCandidate[] = edges.map(([p, q], index) => {
    const a = at.get(p)!, b = at.get(q)!;
    return { id: `${preset.id}-${index + 1}-${p}-${q}`, fromSlotId: p, toSlotId: q, directionFrom: directionOf(a, b), directionTo: directionOf(b, a), required: true, cameraPathTemplateId: "straight" };
  });
  return {
    id: `layout-${preset.id}${label}`, floorId: "floor-1", slots, connectionCandidates,
    constraints: { minRoomCount: rooms.length, maxRoomCount: rooms.length, maxDeadEnds: 7, maxCycleCount: 1 },
  };
}

export type ResolvedLayout = { template: MapTemplate; presetId: string; presetIndex: number; variant: string; fallback: "none" | "preset" };

/**
 * Seeded variant of a preset → MapTemplate, or null when even the unvaried preset fails (caller falls back to the
 * original templates). `forceRoomCount` is for checks (10 / 11).
 */
export function resolveLayoutTemplate(seed: string, presetIndex: number, options: { forceRoomCount?: 10 | 11 } = {}): ResolvedLayout | null {
  const preset = DUNGEON_LAYOUT_PRESETS[presetIndex];
  if (!preset) return null;
  const random = createSeededRandom(`${seed}::layout-variant`);
  const eleven = options.forceRoomCount ? options.forceRoomCount === 11 : random.next() < 0.5;
  const baseRooms = eleven ? preset.rooms : preset.rooms.filter((room) => room.slot !== preset.optional);
  const baseEdges = eleven ? preset.edges : preset.edges.filter(([a, b]) => a !== preset.optional && b !== preset.optional);
  const compatible = TRANSFORMS.filter((t) => {
    const rooms = baseRooms.map((room) => applyTransform(room, t));
    const start = rooms.find((room) => room.slot === S)!, final = rooms.find((room) => room.slot === F)!;
    const first = rooms.find((room) => room.slot === baseEdges.find(([a, b]) => a === S || b === S)!.find((slot) => slot !== S))!;
    // camera faces north: the first move and the final room must not lie behind the player
    return first.z <= start.z && final.z <= start.z && !(final.z === start.z && first.z === start.z);
  });
  for (let attempt = 0; attempt < MAX_VARIANT_TRIES; attempt += 1) {
    const t = compatible[Math.floor(random.next() * compatible.length)] ?? TRANSFORMS[0];
    let rooms = baseRooms.map((room) => applyTransform(room, t));
    const edges = baseEdges;
    // branch position: flip a side leaf to the other side of its parent
    const adj = adjacency({ edges });
    for (const leaf of rooms.filter((room) => (adj.get(room.slot) ?? []).length === 1 && room.slot !== S && room.slot !== F)) {
      if (random.next() >= 0.3) continue;
      const parent = rooms.find((room) => room.slot === adj.get(leaf.slot)![0])!;
      const flipped = { ...leaf, x: parent.x - (leaf.x - parent.x), z: parent.z - (leaf.z - parent.z) };
      if (rooms.some((room) => room.x === flipped.x && room.z === flipped.z)) continue;
      const next = rooms.map((room) => room.slot === leaf.slot ? flipped : room);
      if (validateLayout({ rooms: next, edges }).ok) rooms = next;
    }
    // street length: some grid gaps become 20 instead of 16
    const gapsX = new Map<number, number>(), gapsZ = new Map<number, number>();
    for (let i = -6; i < 6; i += 1) {
      if (random.next() < 0.3) gapsX.set(i, LAYOUT_LONG_GAP);
      if (random.next() < 0.3) gapsZ.set(i, LAYOUT_LONG_GAP);
    }
    if (!validateLayout({ rooms, edges }).ok) continue;
    const variant = `${t.swap ? "T" : ""}${t.flipX ? "X" : ""}${t.flipZ ? "Z" : ""}|${eleven ? 11 : 10}|a${attempt}`;
    return { template: toTemplate(preset, rooms, edges, gapsX, gapsZ, `-${variant}`), presetId: preset.id, presetIndex, variant, fallback: "none" };
  }
  if (!validateLayout({ rooms: baseRooms, edges: baseEdges }).ok) return null;
  return { template: toTemplate(preset, baseRooms, baseEdges, new Map(), new Map(), "-base"), presetId: preset.id, presetIndex, variant: `base|${eleven ? 11 : 10}`, fallback: "preset" };
}
