import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { DUNGEON_LAYOUT_PRESETS, LAYOUT_PRESET_FLOORS, layoutSeedSuffix, mainRoute, resolveLayoutTemplate, validateLayout } from "./game/dungeon/generation/dungeonLayoutPresets";
import { getUnit3StoryFloor } from "./game/chapter3/unit3StoryFloors";
import { findCartRoomId } from "./game/chapter3/unit3Floor1";
import { UNIT3_FLOOR1_STORY_ROOM_IDS } from "./game/chapter3/unit3Floor1";
import { toGyeongseongVisualMap, planGyeongseongLayout } from "./three/dungeon/gyeongseong/gyeongseongLayout";
import type { DungeonMapDefinition } from "./game/dungeon/dungeonTypes";
import type { FloorId } from "./game/floor/floorTypes";
import { worldDirectionBetween } from "./game/dungeon/navigation/relativeDirectionResolver";

/**
 * Phase 9 Hotfix 1 · layout preset checks (pure, no browser): all 10 presets × layout floors × representative seeds.
 * Room / fight counts are compared with the original generator on the same floors (the set of combinations the
 * original templates produce must contain every layout result), plus graph / geometry / story-room invariants.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[dungeonLayoutPresetChecks] ${message}`);
}

const SEEDS = ["a", "b", "c", "d", "e", "f"];
const signature = (map: DungeonMapDefinition) => {
  const count = (type: string) => map.rooms.filter((room) => room.type === type).length;
  return `${map.rooms.length}|c${count("combat")}|e${count("elite")}|t${count("treasure") + count("trap")}|q${count("quest")}|req${map.rooms.filter((room) => room.isRequired).length}`;
};
const adjacencyOf = (map: DungeonMapDefinition) => {
  const adj = new Map<string, string[]>();
  map.connections.forEach((c) => { adj.set(c.fromRoomId, [...(adj.get(c.fromRoomId) ?? []), c.toRoomId]); adj.set(c.toRoomId, [...(adj.get(c.toRoomId) ?? []), c.fromRoomId]); });
  return adj;
};

export function runDungeonLayoutPresetChecks(): void {
  assert(DUNGEON_LAYOUT_PRESETS.length === 10, "10 layout presets");
  // every preset is valid as authored, with and without the optional room, and main routes differ in shape
  const shapes = new Set<string>();
  for (const preset of DUNGEON_LAYOUT_PRESETS) {
    const v11 = validateLayout(preset);
    assert(v11.ok, `${preset.id} (11 rooms): ${v11.errors.join("; ")}`);
    const v10 = validateLayout({ rooms: preset.rooms.filter((room) => room.slot !== preset.optional), edges: preset.edges.filter(([a, b]) => a !== preset.optional && b !== preset.optional) });
    assert(v10.ok, `${preset.id} (10 rooms): ${v10.errors.join("; ")}`);
    // canonical main-route turn sequence (rotation / mirror invariant): L/R/S per step
    const at = new Map(preset.rooms.map((room) => [room.slot, room]));
    const route = mainRoute(preset).map((slot) => at.get(slot)!);
    const turns: string[] = [];
    for (let i = 2; i < route.length; i += 1) {
      const d1 = [route[i - 1].x - route[i - 2].x, route[i - 1].z - route[i - 2].z], d2 = [route[i].x - route[i - 1].x, route[i].z - route[i - 1].z];
      const cross = d1[0] * d2[1] - d1[1] * d2[0];
      turns.push(cross === 0 ? "S" : "T");
    }
    const branchSides = preset.rooms.filter((room) => !route.some((step) => step.slot === room.slot)).length;
    shapes.add(`${turns.join("")}#${route.length}#${preset.edges.filter(([a, b]) => Math.abs(at.get(a)!.x - at.get(b)!.x) + Math.abs(at.get(a)!.z - at.get(b)!.z) === 2).length}#${branchSides}`);
  }
  assert(shapes.size >= 8, `main routes are not just rotations / mirrors of each other (${shapes.size} distinct turn patterns)`);

  // the original generator's combinations per floor (reference)
  for (const floorId of LAYOUT_PRESET_FLOORS) {
    const floor = getUnit3StoryFloor(floorId)!;
    const reference = new Set<string>();
    for (let i = 0; i < 40; i += 1) {
      const run = createDungeonRun(floorId as FloorId, `legacy-${floorId}-${i}`);
      assert(!run.layout, "seeds without the layout marker keep the original generation");
      reference.add(signature(floor.prepareMap(run.map, run.seed)));
    }
    for (let presetIndex = 0; presetIndex < DUNGEON_LAYOUT_PRESETS.length; presetIndex += 1) {
      for (const seedBase of SEEDS) {
        const seed = `check-${floorId}-${seedBase}${layoutSeedSuffix(presetIndex)}`;
        const run = createDungeonRun(floorId as FloorId, seed);
        const again = createDungeonRun(floorId as FloorId, seed);
        assert(JSON.stringify(run.map) === JSON.stringify(again.map), `${seed}: same seed → same map`);
        assert(run.layout && run.layout.presetId === DUNGEON_LAYOUT_PRESETS[presetIndex].id, `${seed}: preset used (${run.layout?.presetId} / ${run.layout?.fallback})`);
        assert(run.source === "generated", `${seed}: generated`);
        const map = floor.prepareMap(run.map, run.seed);
        const sig = signature(map);
        assert(reference.has(sig), `${seed}: room / fight counts ${sig} not produced by the original generator (${[...reference].join(", ")})`);
        // graph invariants on the prepared map
        const adj = adjacencyOf(map);
        const coords = new Set(map.rooms.map((room) => `${room.position.x},${room.position.z}`));
        assert(coords.size === map.rooms.length, `${seed}: duplicate room coordinates`);
        const seen = new Set([map.startRoomId]); const queue = [map.startRoomId];
        for (let i = 0; i < queue.length; i += 1) for (const next of adj.get(queue[i]) ?? []) if (!seen.has(next)) { seen.add(next); queue.push(next); }
        assert(seen.size === map.rooms.length, `${seed}: every room reachable`);
        assert((adj.get(map.startRoomId) ?? []).length === 1, `${seed}: start has one exit`);
        const rescue = findCartRoomId(map);
        // the required mid room cannot be bypassed: removing it disconnects the start from everything else
        const seen2 = new Set([map.startRoomId]); const q2 = [map.startRoomId];
        for (let i = 0; i < q2.length; i += 1) for (const next of adj.get(q2[i]) ?? []) if (next !== rescue && !seen2.has(next)) { seen2.add(next); q2.push(next); }
        assert(seen2.size === 1, `${seed}: mid event room on every path`);
        const final = map.rooms.find((room) => room.isFinalQuestRoom)!;
        assert((adj.get(final.id) ?? []).length === 1, `${seed}: final room is a dead end`);
        for (const storyId of UNIT3_FLOOR1_STORY_ROOM_IDS) {
          if (!map.rooms.some((room) => room.id === storyId)) continue;
          assert((adj.get(storyId) ?? []).length === 1, `${seed}: ${storyId} is a dead end`);
        }
        for (const room of map.rooms) {
          const dirs = (adj.get(room.id) ?? []).map((other) => worldDirectionBetween(room, map.rooms.find((candidate) => candidate.id === other)!));
          assert(new Set(dirs).size === dirs.length, `${seed}: ${room.id} unique exit directions (navigation labels)`);
        }
        // the visual street planner accepts the layout (open cells for every room and street)
        const visual = toGyeongseongVisualMap(map);
        const plan = planGyeongseongLayout(visual, seed);
        assert(plan.open.size > visual.rooms.length * 60, `${seed}: street layout built`);
      }
    }
  }
  // deterministic variants and fallback behaviour
  const a = resolveLayoutTemplate("x", 3), b = resolveLayoutTemplate("x", 3);
  assert(a && b && JSON.stringify(a.template) === JSON.stringify(b.template), "variant is deterministic per seed");
  assert(resolveLayoutTemplate("x", 99) === null, "unknown preset → null (caller falls back to the original templates)");
  for (const count of [10, 11] as const) {
    for (let presetIndex = 0; presetIndex < 10; presetIndex += 1) {
      const resolved = resolveLayoutTemplate(`count-${count}`, presetIndex, { forceRoomCount: count });
      assert(resolved && resolved.template.slots.length === count, `p${presetIndex + 1}: ${count}-room variant`);
    }
  }
}
