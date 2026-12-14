import floor8Data from "../public/assets/chapter3/editor/dungeons/unit3-floor-8/dungeon.json";
import floor9Data from "../public/assets/chapter3/editor/dungeons/unit3-floor-9/dungeon.json";
import { createInitialGameSaveState, type GameSaveState } from "./save/saveStateAdapter";
import { completeChapter3Intro } from "./app/chapter3Flow";
import {
  UNIT3_FLOOR9_ELITE_ROOM_ID, UNIT3_FLOOR9_FLAGS, UNIT3_FLOOR9_ID, UNIT3_FLOOR9_MONSTER_IDS, UNIT3_FLOOR9_REWARD, UNIT3_FLOOR9_SPECIAL_REWARD,
  UNIT3_FLOOR9_STORY_ROOM_IDS, acceptUnit3Floor9Quest, completeUnit3Floor9Quest, finishUnit3Floor9Run, getUnit3Floor9NextStoryIndex, getUnit3Floor9QuestPhase,
  getUnit3Floor9RoomGate, getUnit3Floor9StoryGate, prepareUnit3Floor9Map,
} from "./game/chapter3/unit3Floor9";
import { UNIT3_FLOOR8_QUEST_ID, prepareUnit3Floor8Map } from "./game/chapter3/unit3Floor8";
import { findCartRoomId } from "./game/chapter3/unit3Floor1";
import { getUnit3StoryFloor } from "./game/chapter3/unit3StoryFloors";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { DUNGEON_LAYOUT_PRESETS, layoutSeedSuffix } from "./game/dungeon/generation/dungeonLayoutPresets";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { getArmorMaxHpBonusForFloor, getFloorRewardKind } from "./game/balance/floorBalance";
import { HOPE_MAX_TOTAL, HOPE_TARGET_QUESTIONS } from "./game/hope/hopeSystem";
import { FLOOR_DEFINITIONS } from "./game/floor/floorDefinitions";
import { FLOOR_QUESTION_POOLS } from "./data/floorQuestionPools";
import { MONSTER_VISUAL_DEFINITIONS } from "./game/monster/monsterDefinitions";
import * as floor9Stories from "./data/chapter3/floor9Stories";
import { UNIT3_FLOOR9_CENTER_TEXTS, UNIT3_FLOOR9_STAGE_PHASES } from "./game/chapter3/Unit3Floor9Stage";
import { BGM_URLS } from "./game/audioBgm";
import { UNIT3_FLOOR9_SFX } from "./game/chapter3/floor9Sfx";
import { FIRE_SMOKE_LIMITS } from "./three/dungeon/editor/dungeonEffects";
import { DUNGEON_EDITOR_TARGETS, ownDataFiles, parseDungeonVisualOverride } from "./three/dungeon/editor/dungeonEditorData";
import { resolveDungeonScene } from "./three/dungeon/editor/dungeonSceneResolver";
import { createSizeOf } from "./three/dungeon/editor/dungeonVisualRuntime";
import { toGyeongseongVisualMap } from "./three/dungeon/gyeongseong/gyeongseongLayout";
import type { FloorId } from "./game/floor/floorTypes";
import type { StorySequence } from "./types/story";

/**
 * Phase 10 checks: Dungeon 9 logic (route, fights, gates, visit order), quest / reward / 소망, the Dungeon 9 editor
 * data (shared Dungeon 8 models, texture sky, decals / emitters on stable object ids in every layout), Dungeon 8
 * untouched, story structure (captions, center texts, choice). Script lines still to paste are COUNTED and printed.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase10Checks] ${message}`);
}
const base = (): GameSaveState => completeChapter3Intro({ ...createInitialGameSaveState(), playerState: { ...createInitialGameSaveState().playerState, name: "별" } });
const fights = (map: { rooms: { type: string }[] }) => map.rooms.filter((room) => room.type === "combat" || room.type === "elite").length;

export function runChapter3Phase10Checks(): void {
  /* ---------------- A/B · layout, fights, gates (every layout preset + legacy seeds) */
  const floor9 = getUnit3StoryFloor(UNIT3_FLOOR9_ID)!;
  assert(floor9 && floor9.visualOverrideId === UNIT3_FLOOR9_ID && floor9.roomGate, "registry entry with editor visuals and the room gate");
  const seeds = [...DUNGEON_LAYOUT_PRESETS.map((_, index) => `p10-check${layoutSeedSuffix(index)}`), "p10-legacy-a", "p10-legacy-b"];
  for (const seed of seeds) {
    const run = createDungeonRun(UNIT3_FLOOR9_ID as FloorId, seed);
    const map = prepareUnit3Floor9Map(run.map, run.seed);
    const map8 = prepareUnit3Floor8Map(createDungeonRun("unit3-floor-8" as FloorId, seed).map, seed);
    assert(fights(map) === fights(map8), `${seed}: fight count = Dungeon 8 rule (${fights(map)} / ${fights(map8)})`);
    const elites = map.rooms.filter((room) => room.type === "elite");
    assert(elites.length === 1 && elites[0].id === UNIT3_FLOOR9_ELITE_ROOM_ID && elites[0].eliteConfig?.monsterId === UNIT3_FLOOR9_MONSTER_IDS.shellfire, `${seed}: one elite 포화의 그림자 in the third dead end`);
    const rescue = map.rooms.find((room) => room.id === findCartRoomId(map))!;
    assert(rescue.type === "combat" && rescue.isRequired && rescue.combatConfig?.monsterId === UNIT3_FLOOR9_MONSTER_IDS.armed, `${seed}: mandatory 총을 든 검은 형체 fight on the main route`);
    for (const id of UNIT3_FLOOR9_STORY_ROOM_IDS) { const room = map.rooms.find((candidate) => candidate.id === id)!; assert(room.type === "empty" && room.isRequired, `${seed}: story room ${id} is a required dialogue room`); }
    assert(map.rooms.filter((room) => room.type === "combat").every((room) => room.combatConfig?.monsterId === UNIT3_FLOOR9_MONSTER_IDS.armed), `${seed}: normal fights are 총을 든 검은 형체`);
    const final = map.rooms.find((room) => room.isFinalQuestRoom)!;
    assert(final.type !== "combat" && final.type !== "elite", `${seed}: no fight in the final room`);
    assert(JSON.stringify(prepareUnit3Floor9Map(createDungeonRun(UNIT3_FLOOR9_ID as FloorId, seed).map, seed)) === JSON.stringify(map), `${seed}: reload rebuilds the same map`);
  }
  // visit order: first new story room = event 1, second = event 2, revisit plays nothing; gates
  let flags: Record<string, boolean> = {};
  assert(getUnit3Floor9StoryGate(0, flags) !== null, "story rooms wait for the rescue");
  flags = { [UNIT3_FLOOR9_FLAGS.rescue]: true };
  assert(getUnit3Floor9StoryGate(0, flags) === null && getUnit3Floor9NextStoryIndex(flags) === 0, "after the rescue: event 1 next");
  assert(getUnit3Floor9RoomGate(UNIT3_FLOOR9_ELITE_ROOM_ID, flags) !== null, "elite dead end closed before event 2");
  flags = { ...flags, [UNIT3_FLOOR9_FLAGS.story1]: true, "unit3-floor-9:event-room-2": true };
  assert(getUnit3Floor9NextStoryIndex(flags) === 1 && floor9.storyRooms!.isDone(flags, 1) && !floor9.storyRooms!.isDone(flags, 0), "the second physical room visited first played event 1 (done); the other plays event 2");
  flags = { ...flags, [UNIT3_FLOOR9_FLAGS.story2]: true, "unit3-floor-9:event-room-1": true };
  assert(getUnit3Floor9NextStoryIndex(flags) === -1, "both events done: a revisit plays nothing");
  assert(getUnit3Floor9RoomGate(UNIT3_FLOOR9_ELITE_ROOM_ID, flags) === null && getUnit3Floor9RoomGate("room-final", {}) === null, "elite opens after event 2; other rooms never gated here");

  /* ---------------- C1 / G2 · quest, rewards once, Dungeon 10-ready, armor rule */
  let state = base();
  assert(getUnit3Floor9QuestPhase(state) === "locked" && acceptUnit3Floor9Quest(state) === state, "locked before Dungeon 8 is completed");
  state = { ...state, questState: { ...state.questState, [UNIT3_FLOOR8_QUEST_ID]: "completed" } };
  assert(getUnit3Floor9QuestPhase(state) === "notAccepted", "offered after Dungeon 8");
  state = acceptUnit3Floor9Quest(state);
  assert(getUnit3Floor9QuestPhase(state) === "active" && state.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR9_ID), "① accepts and opens Dungeon 9");
  assert(completeUnit3Floor9Quest(state) === state, "no reward before the final room");
  state = finishUnit3Floor9Run(state);
  assert(getUnit3Floor9QuestPhase(state) === "readyToComplete" && state.clearedFloorIds.includes(UNIT3_FLOOR9_ID), "final room → ready to report");
  const gold = state.playerState.gold;
  state = completeUnit3Floor9Quest(state);
  const again = completeUnit3Floor9Quest(state);
  assert(state.playerState.gold === gold + UNIT3_FLOOR9_REWARD.gold && again === state, "10 gold exactly once");
  assert(state.firstObjectiveEventSeen[UNIT3_FLOOR9_FLAGS.dungeon10Ready] === true && state.achievementReceived["achievement-unit3-remembering-home"], "achievement + Dungeon 10-ready flag");
  assert(!(state.floorUnlockState.unlockedFloorIds as readonly string[]).includes("unit3-floor-10"), "Dungeon 10 is not opened (not implemented)");
  const vest = getItemDefinition(UNIT3_FLOOR9_SPECIAL_REWARD.itemId);
  assert(getFloorRewardKind(9) === "armor" && vest?.type === "armor" && vest.name === "6·25 방탄복" && vest.equipmentStats?.maxHpBonus === getArmorMaxHpBonusForFloor(9) && getArmorMaxHpBonusForFloor(9) === 20, "armor 6·25 방탄복 by the existing rule (+20)");
  assert(vest.description.startsWith("다시 집으로 돌아가고 싶은 마음을 담은 방탄복."), "armor description");
  assert(UNIT3_FLOOR9_SPECIAL_REWARD.requiredCorrect === 7, "special reward rule: 7 distinct correct answers");

  /* ---------------- H · 소망 */
  assert(HOPE_TARGET_QUESTIONS[UNIT3_FLOOR9_ID] === 10 && HOPE_MAX_TOTAL === 90, "소망: Floor 9 target 10, total 90");
  const def = FLOOR_DEFINITIONS.find((floor) => floor.id === UNIT3_FLOOR9_ID);
  assert(def?.questionCount === 10 && (FLOOR_QUESTION_POOLS as unknown as Record<string, readonly unknown[]>)[UNIT3_FLOOR9_ID]?.length >= 10, "question count 10 (interim pool)");

  /* ---------------- monsters / audio */
  for (const id of Object.values(UNIT3_FLOOR9_MONSTER_IDS)) assert(MONSTER_VISUAL_DEFINITIONS[id]?.image.includes("floor9/monsters/"), `monster ${id}`);
  assert(MONSTER_VISUAL_DEFINITIONS[UNIT3_FLOOR9_MONSTER_IDS.armed].name === "총을 든 검은 형체" && MONSTER_VISUAL_DEFINITIONS[UNIT3_FLOOR9_MONSTER_IDS.shellfire].name === "포화의 그림자", "monster names");
  assert(BGM_URLS["unit3-dungeon9"].endsWith("bgm/unit3-dungeon9.wav"), "Dungeon9_BGM track");

  /* ---------------- Phase 10 hotfix: sounds, sky look, limits */
  assert(UNIT3_FLOOR9_SFX.scream.endsWith("unit3-f9/boss-scream.mp3") && UNIT3_FLOOR9_SFX.magicClash.endsWith("unit3-f9/magic-clash.mp3") && !("impact" in UNIT3_FLOOR9_SFX), "supplied scream / 마법 상충 SFX, no shield-break impact");
  assert(floor9Stories.UNIT3_FLOOR9_SKY_LOOK_HOLD_MS >= 2000 && floor9Stories.UNIT3_FLOOR9_SKY_LOOK_HOLD_MS <= 3000 && floor9Stories.UNIT3_FLOOR9_SKY_LOOK_RAMP_MS > 700, "sky look: slower ramps, 2–3 s hold");
  assert(FIRE_SMOKE_LIMITS.maxParticles <= 600, "particle cap");

  /* ---------------- C/D · story structure (lines still to paste are counted, never hidden) */
  const sequences = Object.values(floor9Stories).filter((value): value is StorySequence => Boolean(value && typeof value === "object" && "scenes" in (value as object)));
  const all = [...sequences, ...floor9Stories.UNIT3_FLOOR9_STORY_ROOM_STORIES];
  const steps = all.flatMap((sequence) => sequence.scenes.flatMap((scene) => scene.steps)) as unknown as { type: string; phase?: string; text?: string; options?: { label: string }[] }[];
  for (const step of steps) if (step.type === "setStagePhase" && step.phase) assert(step.phase in UNIT3_FLOOR9_STAGE_PHASES, `stage phase ${step.phase} exists`);
  const offer = floor9Stories.UNIT3_FLOOR9_QUEST_OFFER_STORY.scenes[0].steps as unknown as { type: string; options?: { label: string }[] }[];
  assert(JSON.stringify(offer.find((step) => step.type === "choice")?.options?.map((option) => option.label)) === JSON.stringify(["함께 확인하겠습니다.", "잠시 준비하겠습니다."]), "quest offer choices");
  assert(UNIT3_FLOOR9_STAGE_PHASES["war-opening-caption"].caption === "1950년 6월 25일, 6·25 전쟁 발발" && UNIT3_FLOOR9_STAGE_PHASES["armistice-caption"].caption === "1953년 7월 27일, 정전 협정", "captions");
  const centers: string[] = Object.values(UNIT3_FLOOR9_CENTER_TEXTS).map((text) => text.text);
  assert(UNIT3_FLOOR9_STAGE_PHASES["figure-stop"].faintVoice === "그만...", "그만... uses the Floor 5 아파 effect");
  for (const text of ["그만...", "■...■■...■..!", "……!", "…전부 잊어야 해.", "모든 걸 잊어야 편안한 거야!", "기억이 남아 있으면… 계속…", "앞에서 기다리겠다.", "막을 테면 막아 봐라."]) assert(centers.includes(text), `center text ${text}`);
  const final = floor9Stories.UNIT3_FLOOR9_FINAL_STORY.scenes[0].steps as unknown as { phase?: string }[];
  const order = ["fog", "fog-alley", "fog-figure", "fog-alert", "prepare-attack", "prepare-attack-calm", "resonance", "resonance-purple", "resonance-reach", "resonance-link", "resonance-voice-1", "resonance-voice-2", "resonance-unstable", "resonance-voice-3", "resonance-gather", "impact", "kaiden-catch", "fog-figure-fade", "fog-empty", "deneb-tells", "final-wait", "final-stop", "blackout"];
  const at = order.map((phase) => final.findIndex((step) => step.phase === phase));
  assert(at.every((index, i) => index >= 0 && (i === 0 || index > at[i - 1])), `final cutscene order ${JSON.stringify(at)}`);
  assert(!steps.some((step) => String(step.text ?? "").includes("〔대본〕")), "no placeholder line left");
  // every dialogue expression exists for its actor (no silent fallback to another face)
  const missing = new Set<string>();
  for (const sequence of all) for (const step of sequence.scenes.flatMap((scene) => scene.steps) as unknown as { type: string; speakerId?: string; expression?: string }[]) {
    if (step.type !== "dialogue") continue;
    const actor = sequence.actors[step.speakerId!];
    if (!actor) missing.add(`actor ${step.speakerId}`);
    else if (Object.keys(actor.portraits).length && !actor.portraits[step.expression!]) missing.add(`${step.speakerId}/${step.expression}`);
  }
  assert(!missing.size, `portrait expressions: ${[...missing].join(", ")}`);
  const dialogueCount = steps.filter((step) => step.type === "dialogue" || step.type === "narration").length;
  console.log(`  floor 9 script: ${dialogueCount} lines (dialogue + narration)`);

  /* ---------------- E/F · Dungeon 9 editor data */
  const parsed9 = parseDungeonVisualOverride(floor9Data, UNIT3_FLOOR9_ID);
  assert(parsed9.ok, `Dungeon 9 dungeon.json parses: ${parsed9.ok ? "" : parsed9.errors.join(", ")}`);
  const data9 = parsed9.data;
  assert(data9.assets.length > 0 && data9.assets.every((asset) => asset.library === "unit3-floor-8"), "every model shared from Dungeon 8 (library), none copied");
  assert(ownDataFiles(data9).every((path) => path.startsWith("sky/") || path.startsWith("decals/")), "Dungeon 9's own files: sky + decals only");
  assert(data9.environment.sky === "texture" && data9.environment.skyTexture === "sky/skysphere.png", "texture sky");
  assert((data9.decals?.length ?? 0) >= 20 && (data9.emitters?.length ?? 0) >= 8, `decals ${data9.decals?.length} / emitters ${data9.emitters?.length}`);
  assert(new Set(data9.decals!.map((decal) => decal.texture)).size === 4 && new Set(data9.decals!.map((decal) => decal.rotation)).size > 10, "varied decal textures / rotations");
  const parsed8 = parseDungeonVisualOverride(floor8Data, "unit3-floor-8");
  assert(parsed8.ok && !parsed8.data.decals && !parsed8.data.emitters && parsed8.data.assets.every((asset) => !asset.library) && parsed8.data.environment.sky === "sunset", "Dungeon 8 data unchanged (no decals / emitters / library, sunset sky)");
  // decals / emitters resolve to placements in every layout (stable object ids), on preset objects
  const target9 = DUNGEON_EDITOR_TARGETS.find((target) => target.dungeonId === UNIT3_FLOOR9_ID)!;
  for (const seed of seeds.slice(0, 6)) {
    const run = createDungeonRun(UNIT3_FLOOR9_ID as FloorId, seed);
    const map = toGyeongseongVisualMap(prepareUnit3Floor9Map(run.map, run.seed));
    const scene = resolveDungeonScene(map, data9, target9.presetOfRoom, createSizeOf(data9));
    const alive = new Set(scene.placements.filter((placement) => !placement.suppressed).map((placement) => placement.object.id));
    const decalsShown = data9.decals!.filter((decal) => alive.has(decal.objectId)).length;
    const emittersShown = data9.emitters!.filter((emitter) => alive.has(emitter.objectId)).length;
    assert(decalsShown >= data9.decals!.length * 0.6 && emittersShown >= 1, `${seed}: decals ${decalsShown} / emitters ${emittersShown} shown`);
    const start = scene.placements.filter((placement) => placement.scopeKey === map.startRoomId && !placement.suppressed).map((placement) => placement.object.id);
    assert(data9.decals!.some((decal) => start.includes(decal.objectId)) && data9.emitters!.some((emitter) => start.includes(emitter.objectId)), `${seed}: the start room shows cracks and fire (sky-look scene)`);
  }
  // round trip
  const round = parseDungeonVisualOverride(JSON.parse(JSON.stringify(data9)), UNIT3_FLOOR9_ID);
  assert(round.ok && JSON.stringify(round.data) === JSON.stringify(data9), "save / load round trip keeps decals / emitters");
  // a decal on a removed object is dropped on load (removed with it)
  const orphan = JSON.parse(JSON.stringify(data9));
  orphan.decals.push({ ...orphan.decals[0], id: "orphan", objectId: "no-such-object" });
  const orphanParsed = parseDungeonVisualOverride(orphan, UNIT3_FLOOR9_ID);
  assert(orphanParsed.ok && !orphanParsed.data.decals!.some((decal) => decal.id === "orphan"), "decal of a removed object is removed");
}
