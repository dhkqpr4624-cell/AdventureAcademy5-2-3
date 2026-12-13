import type { DungeonMapDefinition } from "../../game/dungeon/dungeonTypes";
import { BUILDING_MODELS, type GyeongseongLayout } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import type { DungeonEditorObject, DungeonVisualOverride, RoomPresetId } from "../../three/dungeon/editor/dungeonEditorData";
import { ROOM_PRESET_IDS } from "../../three/dungeon/editor/dungeonEditorData";
import { roomCenter } from "../../three/dungeon/editor/dungeonSceneResolver";

/**
 * Phase 9 Hotfix 1 · "기존 자동 배치를 편집 데이터로 변환".
 *
 * Root cause of "existing Tripo buildings cannot be edited": the planner (planGyeongseongLayout) places them from the
 * run seed at every entry — they were never editor data (no id, not in the hierarchy, not pickable as objects); the
 * editor could only swap their MODEL for the whole dungeon. This converts the street of the preview run into data:
 *   - every planner building → an object of the nearest room's own place data (`instanceOverrides[room id].extra`,
 *     room ids are stable for every seed / layout), the same model (builtin:gs-…), position / rotation / size / mirror;
 *   - the road surface → floor objects (original road tiles, tiled) in every room preset and the corridor preset;
 *   - streetMode "data": the planner's street is no longer generated for this dungeon.
 * From then on every building is a normal object (select / move / delete / replace / undo / save / export) and the
 * game builds exactly that data (buildings that would cover the street of another layout are left out there).
 */
export function convertProceduralStreet(data: DungeonVisualOverride, map: DungeonMapDefinition, layout: GyeongseongLayout): { data: DungeonVisualOverride; buildings: number; floors: number } {
  const next: DungeonVisualOverride = structuredClone(data);
  const centers = map.rooms.map((room) => ({ id: room.id, center: roomCenter(room.position) }));
  let index = 0;
  for (const building of layout.buildings) {
    let nearest = { id: "", center: [0, 0] as [number, number], d: Infinity };
    for (const room of centers) {
      const d = Math.hypot(room.center[0] - building.x, room.center[1] - building.z);
      if (d < nearest.d) nearest = { id: room.id, center: room.center, d };
    }
    if (!nearest.id) continue;
    const spec = BUILDING_MODELS[building.model];
    index += 1;
    const object: DungeonEditorObject = {
      id: `tripo-${String(index).padStart(3, "0")}-${building.model.slice(3)}`, name: `기존 ${building.model} ${index}`, category: "building", asset: `builtin:${building.model}`,
      position: [round(building.x - nearest.center[0]), 0, round(building.z - nearest.center[1])], rotation: [0, round(building.rotationY), 0],
      scale: [round(building.mirrored ? -building.scale : building.scale), round(building.scale), round(building.scale)],
      visible: true, locked: false,
      collider: { enabled: true, center: [0, 0.5, 0], size: [spec.width, 1, spec.depth] },
    };
    (next.instanceOverrides[nearest.id] ??= { objects: {}, extra: [] }).extra.push(object);
  }
  const floor = (id: string, size: [number, number], extra: Partial<DungeonEditorObject> = {}): DungeonEditorObject => ({
    id, name: "바닥 (기존 포석 타일)", category: "ground", asset: "builtin:road-paving", position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1],
    visible: true, locked: false, collider: { enabled: false, center: [0, 0, 0], size: [1, 1, 1] }, tiling: { size, step: [3, 3] }, ...extra,
  });
  let floors = 0;
  for (const preset of ROOM_PRESET_IDS as readonly RoomPresetId[]) {
    if (next.presets[preset].some((object) => object.id === `floor-${preset}`)) continue;
    next.presets[preset].push(floor(`floor-${preset}`, [24, 24]), floor(`pavement-${preset}`, [48, 48], { name: "보도 (기존 포석 타일)", position: [0, -0.06, 0] }));
    floors += 2;
  }
  if (!next.presets.street.some((object) => object.id === "floor-street")) {
    next.presets.street.push(floor("floor-street", [18, 1], { stretch: true }), floor("pavement-street", [48, 1], { stretch: true, name: "보도 (기존 포석 타일)", position: [0, -0.06, 0] }));
    floors += 2;
  }
  next.streetMode = "data";
  return { data: next, buildings: index, floors };
}

const round = (value: number) => Math.round(value * 1000) / 1000;
