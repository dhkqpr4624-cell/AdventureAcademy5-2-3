import floor8Data from "../public/assets/chapter3/editor/dungeons/unit3-floor-8/dungeon.json";
import {
  UNIT3_FLOOR8_FINAL_STORY, UNIT3_FLOOR8_QUEST_COMPLETE_STORY, UNIT3_FLOOR8_RESCUE_INTRO_STORY, UNIT3_FLOOR8_STORY_ROOM_STORIES,
} from "./data/chapter3/floor8Stories";
import { UNIT3_FLOOR8_STAGE_PHASES } from "./game/chapter3/Unit3Floor8Stage";
import { UNIT3_FLOOR8_ID, prepareUnit3Floor8Map } from "./game/chapter3/unit3Floor8";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { DUNGEON_LAYOUT_PRESETS, isLayoutPresetFloor, layoutSeedSuffix } from "./game/dungeon/generation/dungeonLayoutPresets";
import { runDungeonLayoutPresetChecks } from "./dungeonLayoutPresetChecks";
import { CELL, cellOf, computeGyeongseongOpenCells, planGyeongseongLayout, toGyeongseongVisualMap } from "./three/dungeon/gyeongseong/gyeongseongLayout";
import { getDungeonEditorTarget, parseDungeonVisualOverride, type DungeonVisualOverride } from "./three/dungeon/editor/dungeonEditorData";
import { resolveDungeonScene } from "./three/dungeon/editor/dungeonSceneResolver";
import { createSizeOf } from "./three/dungeon/editor/dungeonVisualRuntime";
import { convertProceduralStreet } from "./editor/dungeon/editorConvert";
import type { FloorId } from "./game/floor/floorTypes";
import type { StorySequence } from "./types/story";

/**
 * Phase 9 Hotfix 1 checks: Dungeon 8 script changes, the editor data (schema 2, data street, overrides, scene
 * resolver, conversion of the generated street) and the layout presets.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase9Hotfix1Checks] ${message}`);
}
type Step = { type: string; speakerId?: string; text?: string; phase?: string };
const steps = (sequence: StorySequence) => sequence.scenes.flatMap((scene) => scene.steps) as unknown as Step[];
const lines = (sequence: StorySequence) => steps(sequence).filter((step) => step.type === "dialogue").map((step) => `${step.speakerId}:${step.text}`);

export function runChapter3Phase9Hotfix1Checks(): void {
  /* ---------------- A · script */
  assert(lines(UNIT3_FLOOR8_RESCUE_INTRO_STORY).includes("theo:큭, 확실히 던전의 기운이 강해졌군요...! 엄청난 기운입니다! 던전 속 주민이 위험합니다!"), "A1: 테오's new line");
  assert(!lines(UNIT3_FLOOR8_RESCUE_INTRO_STORY).some((line) => line.includes("던전의 기운이 강해진 탓입니다")), "A1: old line removed");
  const allSteps = [UNIT3_FLOOR8_FINAL_STORY, ...UNIT3_FLOOR8_STORY_ROOM_STORIES].flatMap(steps);
  assert(!allSteps.some((step) => String(step.phase ?? "").includes("notice")) && !JSON.stringify(UNIT3_FLOOR8_STAGE_PHASES).includes("notice"), "A2: no creative-line notice phase");
  assert(!JSON.stringify(UNIT3_FLOOR8_STORY_ROOM_STORIES).includes("창작 대사"), "A2: no creative-line notice text");
  assert(lines(UNIT3_FLOOR8_STORY_ROOM_STORIES[1]).some((line) => line.startsWith("rhee:")) && lines(UNIT3_FLOOR8_STORY_ROOM_STORIES[1]).some((line) => line.startsWith("kimGu:")), "A2: 이승만 · 김구 lines kept");
  const finalLines = lines(UNIT3_FLOOR8_FINAL_STORY);
  const from = finalLines.indexOf("kaf:…저기, 사람이 있어요.");
  const SCRIPT = [
    "kaf:…저기, 사람이 있어요.", "luna:누구야? 우리 말 들려?", "deneb:…", "kaiden:데네브님...?", "deneb:...",
    "luna:자, 잠깐 잠깐!", "theo:사라지고 있습니다…!", "aron:...!", "aron:카이든 경, 아무래도 수상합니다.", "aron:추격할까요?",
    "kaiden:....", "kaiden:따라가지 마라. 흔적부터 확인해.", "kaf:…흔적은...", "kaf:다음 층으로 이어지네요.",
    "theo:...", "theo:대장, 방금 보았던 그 인영은 아무래도 이 던전과 관련이 큰 것 같습니다.", "theo:바로 추격하면, 어쩌면 따라잡을 수 있을지도 모릅니다.",
    "kaiden:...", "kaiden:아니, 우선 베이스캠프로 돌아간다.", "kaiden:저 형체가 무엇일지, 우리는 아직 아무것도 몰라. 베이스캠프로 돌아가서 준비를 다시 갖추고 오는 것이 좋다.",
    "kaf:같은 생각이에요.", "theo:...알겠습니다.", "theo:모두 베이스캠프로 이동하죠.",
  ];
  assert(from >= 0 && JSON.stringify(finalLines.slice(from)) === JSON.stringify(SCRIPT), `A3: black figure scene follows the script exactly (${finalLines.slice(from).length} lines)`);
  const finalSteps = steps(UNIT3_FLOOR8_FINAL_STORY);
  const phaseOrder = finalSteps.filter((step) => step.type === "setStagePhase").map((step) => step.phase);
  assert(["alley", "alley-figure", "alley-distort", "alley-wisp", "alley-trace", "none"].every((phase) => phaseOrder.includes(phase)), "A3: illustration / figure / VFX / fade phases kept");
  assert(!finalLines.some((line) => /잠식되었을 때|슬픈 감정|공격하는 것만이|공격하려는 기운/.test(line)), "A3: invented 데네브 lines removed");
  assert(lines(UNIT3_FLOOR8_QUEST_COMPLETE_STORY).every((line) => line.startsWith("theo:")), "A4: report still spoken by 테오");

  /* ---------------- B / C · editor data (schema 2) */
  const parsed = parseDungeonVisualOverride(floor8Data, UNIT3_FLOOR8_ID);
  assert(parsed.ok, `dungeon.json parses: ${parsed.ok ? "" : parsed.errors.join("; ")}`);
  const data = parsed.data;
  assert(data.streetMode === "data" && data.environment.sky === "sunset" && data.environment.sunElevation! < 30, "C: data street + sunset environment for Dungeon 8");
  assert(data.assets.length >= 20 && data.assets.every((asset) => asset.format === "glb" && asset.files.includes(asset.entry) && (asset.stats?.size.length === 3)), "C: converted assets with sizes");
  assert(data.assets.filter((asset) => asset.far).every((asset) => asset.files.includes(asset.far!.entry)), "C: distant LOD files listed");
  const buildingAssets = new Set(data.assets.filter((asset) => asset.category === "building").map((asset) => asset.id));
  assert(buildingAssets.size === 8, "C: 8 new buildings");
  // every room preset uses several different buildings and the corridor preset has floors / curbs / lamps / buildings
  const target = getDungeonEditorTarget(UNIT3_FLOOR8_ID)!;
  for (const [presetId, objects] of Object.entries(data.presets)) {
    if (presetId === "street") continue;
    const used = new Set(objects.filter((object) => object.category === "building").map((object) => object.asset));
    assert(used.size >= 4, `C: ${presetId} mixes ${used.size} building models`);
    assert(objects.some((object) => object.tiling), `C: ${presetId} has a floor`);
  }
  assert(["street-floor", "street-curb-r", "street-lamp-r", "street-building-r"].every((id) => data.presets.street.some((object) => object.id === id)), "C: corridor preset");
  const tripo = Object.values(data.presets).flat().filter((object) => object.asset.startsWith("builtin:gs-"));
  assert(tripo.length >= 3, "B: existing Tripo buildings remain editable objects in the data");

  const sizeOf = createSizeOf(data);
  const resolveFor = (seed: string, source: DungeonVisualOverride = data) => {
    const run = createDungeonRun(UNIT3_FLOOR8_ID as FloorId, seed);
    const map = toGyeongseongVisualMap(prepareUnit3Floor8Map(run.map, run.seed));
    return { map, scene: resolveDungeonScene(map, source, target.presetOfRoom, sizeOf) };
  };
  const stableKeys = new Set<string>();
  for (let presetIndex = 0; presetIndex < DUNGEON_LAYOUT_PRESETS.length; presetIndex += 1) {
    for (const seed of ["h1-a", "h1-b"]) {
      const { map, scene } = resolveFor(`${seed}${layoutSeedSuffix(presetIndex)}`);
      const open = computeGyeongseongOpenCells(map);
      const shown = scene.placements.filter((placement) => !placement.suppressed);
      const buildings = shown.filter((placement) => placement.object.category === "building" && placement.footprint);
      assert(buildings.length >= map.rooms.length * 3, `C: p${presetIndex + 1} ${seed}: enough buildings (${buildings.length})`);
      for (const placement of buildings) {
        const f = placement.footprint!;
        for (let x = f.minX + 0.6; x <= f.maxX - 0.6; x += CELL / 2) for (let z = f.minZ + 0.6; z <= f.maxZ - 0.6; z += CELL / 2) {
          assert(!open.has(`${cellOf(x)},${cellOf(z)}`), `C/D4: ${placement.key} covers a street / room cell`);
        }
      }
      for (const room of map.rooms) assert(shown.some((placement) => placement.scopeKey === room.id && placement.object.tiling), `C: ${room.id} has a floor`);
      for (const street of scene.streets) assert(shown.some((placement) => placement.scopeKey === street.key && placement.object.id === "street-floor"), `C: ${street.key} has a floor`);
      const again = resolveFor(`${seed}${layoutSeedSuffix(presetIndex)}`).scene;
      assert(JSON.stringify(again.placements.map((p) => [p.key, p.suppressed])) === JSON.stringify(scene.placements.map((p) => [p.key, p.suppressed])), "same seed → same scene");
      scene.placements.filter((placement) => placement.scope === "room").forEach((placement) => stableKeys.add(placement.key));
    }
  }
  assert([...stableKeys].every((key) => /^room-[a-z-]+\/[a-z0-9-]+$/.test(key)), "B3: room placement keys are room id / object id (no generated UUIDs)");

  /* overrides: hide / move / replace / extra at one room only (no duplicate model, other rooms unchanged) */
  const base = resolveFor(`h1-o${layoutSeedSuffix(0)}`);
  const roomId = "room-start";
  const presetOfStart = target.presetOfRoom(base.map, roomId);
  const lamp = `${presetOfStart}-lamp-ne`;
  const sample = data.presets[presetOfStart].find((object) => object.category === "building")!;
  const edited: DungeonVisualOverride = structuredClone(data);
  edited.instanceOverrides[roomId] = {
    objects: { [lamp]: { hidden: true }, [sample.id]: { asset: "gs8-building-05", position: [sample.position[0] + 1, 0, sample.position[2]] } },
    extra: [{ ...structuredClone(sample), id: "extra-crate", name: "상자", asset: "gs8-crate", category: "prop", position: [5, 0, 5], when: undefined, side: undefined }],
  };
  const reparsed = parseDungeonVisualOverride(JSON.parse(JSON.stringify(edited)), UNIT3_FLOOR8_ID);
  assert(reparsed.ok, `overrides parse: ${reparsed.ok ? "" : reparsed.errors.join("; ")}`);
  const after = resolveDungeonScene(base.map, reparsed.data, target.presetOfRoom, createSizeOf(reparsed.data));
  const at = (scene: typeof after, key: string) => scene.placements.filter((placement) => placement.key === key);
  assert(at(after, `${roomId}/${lamp}`)[0]?.suppressed === "hidden", "B: deleted at one room = hidden override (not removed from the preset)");
  assert(after.placements.filter((placement) => placement.objectId === lamp && placement.scopeKey !== roomId).every((placement) => placement.suppressed !== "hidden"), "B: other rooms keep the object");
  const replaced = at(after, `${roomId}/${sample.id}`);
  assert(replaced.length === 1 && replaced[0].object.asset === "gs8-building-05", "B: replaced model appears once (old model not kept)");
  assert(at(after, `${roomId}/extra-crate`).length === 1 && !at(after, `${roomId}/extra-crate`)[0].suppressed, "B: place-only object added");
  const otherRoom = base.map.rooms.find((room) => room.id !== roomId && target.presetOfRoom(base.map, room.id) === presetOfStart);
  if (otherRoom) assert(at(after, `${otherRoom.id}/${sample.id}`)[0]?.object.asset === sample.asset, "B: other rooms keep the preset model");

  /* schema 1 → 2 migration */
  const legacy = { schemaVersion: 1, dungeonId: UNIT3_FLOOR8_ID, assets: [], presets: { start: [], rescue: [], event: [], final: [], combat: [], elite: [], empty: [] }, modelReplacements: {}, environment: { ...data.environment, sky: "gyeongseong" } };
  const migrated = parseDungeonVisualOverride(legacy, UNIT3_FLOOR8_ID);
  assert(migrated.ok && migrated.data.streetMode === "procedural" && migrated.data.schemaVersion === 2 && Object.keys(migrated.data.instanceOverrides).length === 0, "schema 1 files load as procedural streets");

  /* conversion of the generated street (existing Tripo buildings → objects) */
  const run = createDungeonRun(UNIT3_FLOOR8_ID as FloorId, `h1-convert${layoutSeedSuffix(2)}`);
  const visual = toGyeongseongVisualMap(prepareUnit3Floor8Map(run.map, run.seed));
  const layout = planGyeongseongLayout(visual, `${UNIT3_FLOOR8_ID}:${run.seed}`);
  const converted = convertProceduralStreet(migrated.ok ? migrated.data : data, visual, layout);
  assert(converted.buildings === layout.buildings.length && converted.data.streetMode === "data", "B: every generated building converted");
  const convertedParsed = parseDungeonVisualOverride(JSON.parse(JSON.stringify(converted.data)), UNIT3_FLOOR8_ID);
  assert(convertedParsed.ok, "B: converted data is valid");
  const convertedScene = resolveDungeonScene(visual, convertedParsed.data, target.presetOfRoom, createSizeOf(convertedParsed.data));
  const tripoShown = convertedScene.placements.filter((placement) => placement.object.asset.startsWith("builtin:gs-") && !placement.suppressed).length;
  assert(tripoShown >= layout.buildings.length * 0.9, `B: converted buildings are placed at their original spots (${tripoShown}/${layout.buildings.length})`);

  /* ---------------- D · layouts */
  assert(!isLayoutPresetFloor("unit3-floor-4") && !isLayoutPresetFloor("unit3-floor-7"), "D: Dungeon 4 / 7 not affected");
  runDungeonLayoutPresetChecks();
}
