import { createInitialGameSaveState, type GameSaveState } from "./save/saveStateAdapter";
import { completeChapter3Intro } from "./app/chapter3Flow";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { findCartRoomId, markUnit3Flag } from "./game/chapter3/unit3Floor1";
import { UNIT3_FLOOR7_QUEST_ID } from "./game/chapter3/unit3Floor7";
import {
  UNIT3_FLOOR8_ACHIEVEMENT, UNIT3_FLOOR8_EVENT_ROOM_FLAGS, UNIT3_FLOOR8_FLAGS, UNIT3_FLOOR8_ID, UNIT3_FLOOR8_MONSTER_IDS, UNIT3_FLOOR8_QUEST_ID, UNIT3_FLOOR8_REWARD,
  UNIT3_FLOOR8_SPECIAL_REWARD, UNIT3_FLOOR8_STORY_FLAGS, UNIT3_FLOOR8_STORY_ROOM_IDS, acceptUnit3Floor8Quest, applyUnit3Floor8Progress, completeUnit3Floor8Quest,
  finishUnit3Floor8Run, getUnit3Floor8NextStoryIndex, getUnit3Floor8QuestPhase, getUnit3Floor8StoryGate, isUnit3Floor8EventRoomDone, isUnit3Floor9Available, prepareUnit3Floor8Map,
} from "./game/chapter3/unit3Floor8";
import {
  UNIT3_FLOOR8_FINAL_STORY, UNIT3_FLOOR8_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR8_QUEST_COMPLETE_STORY, UNIT3_FLOOR8_QUEST_OFFER_STORY, UNIT3_FLOOR8_RESCUE_AFTER_STORY,
  UNIT3_FLOOR8_START_STORY, UNIT3_FLOOR8_STORY_ROOM_STORIES,
} from "./data/chapter3/floor8Stories";
import { UNIT3_FLOOR8_STAGE_PHASES, UNIT3_FLOOR8_MAP_LAYOUT } from "./game/chapter3/Unit3Floor8Stage";
import { getUnit3StoryFloor, getUnit3StoryIndexForRoom, isUnit3StoryRoomDone } from "./game/chapter3/unit3StoryFloors";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { completeUnit3QuestWithSpecialReward, getUnit3FloorAchievement, getUnit3SpecialRewardStatus, recordUnit3CorrectAnswer } from "./game/chapter3/unit3Achievements";
import { getHopeFloorBestCorrect, getHopeTotal, recordUnit3HopeClear } from "./game/hope/hopeSystem";
import { UNIT3_FLOOR8_QUESTIONS, UNIT3_FLOOR8_QUESTIONS_ARE_INTERIM } from "./data/chapter3/floor8Questions";
import { getMonsterVisualDefinition } from "./game/monster/monsterDefinitions";
import { createUnit3DebugStart, createUnit3EditorTestPlayStart, UNIT3_DEBUG_FLOORS } from "./debug/unit3DebugStart";
import {
  DUNGEON_EDITOR_TARGETS, createDefaultOverride, getDungeonEditorTarget, isSafeRelativePath, parseDungeonVisualOverride, serializeDungeonVisualOverride,
  type DungeonVisualOverride,
} from "./three/dungeon/editor/dungeonEditorData";
import { matchReferencedFile } from "./three/dungeon/editor/modelLoader";
import { buildExportZip, createAssetsFromImport, readExportedProject, readZip, stripCommonRoot } from "./editor/dungeon/editorFiles";
import { toGyeongseongVisualMap } from "./three/dungeon/gyeongseong/gyeongseongLayout";
import { GYEONGSEONG_DEFAULT_ENVIRONMENT } from "./three/dungeon/gyeongseong/GyeongseongEnvironment";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase9Checks] ${message}`);
}
type Step = { id: string; type: string; speakerId?: string; text?: string; phase?: string; stageId?: string; checkpointId?: string; options?: { nextStepId: string }[]; nextStepId?: string };
const steps = (sequence: { scenes: { steps: unknown[] }[] }) => sequence.scenes.flatMap((scene) => scene.steps) as Step[];
const texts = (sequence: { scenes: { steps: unknown[] }[] }) => steps(sequence).map((step) => step.text ?? "").join("\n");
const base = (): GameSaveState => completeChapter3Intro({ ...createInitialGameSaveState(), playerState: { ...createInitialGameSaveState().playerState, name: "별" } });
const withFloor7Done = (state: GameSaveState): GameSaveState => ({ ...state, questState: { ...state.questState, [UNIT3_FLOOR7_QUEST_ID]: "completed" } });

export async function runChapter3Phase9Checks(): Promise<void> {
  /* ---------------- quest / unlock */
  const s0 = base();
  assert(getUnit3Floor8QuestPhase(s0) === "locked" && acceptUnit3Floor8Quest(s0) === s0, "floor 8 locked before floor 7 is completed");
  const s1 = acceptUnit3Floor8Quest(withFloor7Done(s0));
  assert(getUnit3Floor8QuestPhase(s1) === "active" && s1.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR8_ID), "accept unlocks floor 8");
  assert(acceptUnit3Floor8Quest(s1) === s1, "accept is idempotent");
  assert(!isUnit3Floor9Available(s1), "floor 9 waits for the floor 8 quest");

  /* ---------------- map preparation */
  const run = createDungeonRun(UNIT3_FLOOR8_ID, "phase9-check");
  const map = prepareUnit3Floor8Map(run.map, run.seed);
  const rescue = map.rooms.find((room) => room.id === findCartRoomId(map))!;
  assert(rescue.type === "combat" && rescue.isRequired && rescue.combatConfig?.monsterId === UNIT3_FLOOR8_MONSTER_IDS.hand, "rescue room = required 신탁통치의 손길 fight");
  for (const roomId of UNIT3_FLOOR8_STORY_ROOM_IDS) {
    const room = map.rooms.find((candidate) => candidate.id === roomId)!;
    assert(room && room.type === "empty" && room.isRequired && !room.combatConfig && !room.eliteConfig, `${roomId}: dialogue-only event room`);
  }
  const final = map.rooms.find((room) => room.isFinalQuestRoom)!;
  assert(final && !final.combatConfig && !final.eliteConfig, "final room has no fight");
  assert(map.rooms.some((room) => room.type === "elite" && room.eliteConfig?.monsterId === UNIT3_FLOOR8_MONSTER_IDS.parallel), "at least one 38도선 elite");
  assert(map.rooms.filter((room) => room.type === "combat").every((room) => room.combatConfig?.monsterId === UNIT3_FLOOR8_MONSTER_IDS.hand), "normal fights = 신탁통치의 손길");
  assert(getMonsterVisualDefinition(UNIT3_FLOOR8_MONSTER_IDS.hand).name === "신탁통치의 손길" && getMonsterVisualDefinition(UNIT3_FLOOR8_MONSTER_IDS.parallel).name === "38도선", "monster visuals");

  /* ---------------- event rooms: physical room ≠ story number, revisit never plays the next event */
  const floor = getUnit3StoryFloor(UNIT3_FLOOR8_ID)!;
  let flags: Record<string, boolean> = {};
  assert(getUnit3Floor8StoryGate(0, flags) !== null, "events wait for the rescue / newspaper");
  flags = { ...flags, [UNIT3_FLOOR8_FLAGS.newspaperSearch]: true };
  assert(getUnit3Floor8StoryGate(0, flags) === null, "events open after the rescue");
  // visit order: room 3 → room 1 → room 2 plays events 1 → 2 → 3
  const order = [2, 0, 1];
  order.forEach((roomIndex, visit) => {
    assert(!isUnit3StoryRoomDone(floor, flags, roomIndex), `room ${roomIndex} new`);
    const story = getUnit3StoryIndexForRoom(floor, flags, roomIndex);
    assert(story === visit, `visit ${visit + 1} plays event ${visit + 1} (room ${roomIndex} → ${story})`);
    flags = { ...flags, ...Object.fromEntries(floor.storyRooms!.completionFlags(flags, roomIndex).map((flag) => [flag, true])), [UNIT3_FLOOR8_STORY_FLAGS[story]]: true };
    assert(isUnit3StoryRoomDone(floor, flags, roomIndex), `room ${roomIndex} done after its event`);
    if (visit < 2) assert(getUnit3Floor8NextStoryIndex(flags) === visit + 1, "next event advances only by a new room");
  });
  assert(isUnit3Floor8EventRoomDone(flags, 2) && getUnit3Floor8NextStoryIndex(flags) === -1, "all three events done");
  const progress = applyUnit3Floor8Progress(map, {}, flags);
  assert(UNIT3_FLOOR8_STORY_ROOM_IDS.every((roomId) => progress[roomId]?.eventCompleted), "event rooms resolved by their room flags");
  assert(floor.flags.postEventTalk === UNIT3_FLOOR8_FLAGS.story3, "no post-event talk (post flag = event 3)");

  /* ---------------- stories */
  const offer = steps(UNIT3_FLOOR8_QUEST_OFFER_STORY);
  assert(offer[0].speakerId === "aron" && offer.some((step) => step.checkpointId === UNIT3_FLOOR8_QUEST_ACCEPTED_CHECKPOINT), "offer: 아론 + accept checkpoint");
  assert(offer.filter((step) => step.type === "setStagePhase").map((step) => step.phase).join(",") === "record,record-voice,record,none", "offer: short Floor 5 flashback");
  const offerChoice = offer.find((step) => step.type === "choice")!;
  const later = offer.find((step) => step.id === offerChoice.options![1].nextStepId)!;
  assert(later.nextStepId === "u3f8-offer-end", "offer: 준비하기 ends without accepting");
  assert(texts(UNIT3_FLOOR8_START_STORY).includes("남쪽에는 미군, 북쪽에는 소련군") && steps(UNIT3_FLOOR8_START_STORY).some((step) => step.phase === "map-us"), "start: map with the 38th parallel and troops");
  assert(texts(UNIT3_FLOOR8_RESCUE_AFTER_STORY).includes("신문이 찢어져 있잖아"), "rescue after: torn newspaper");
  const [e1, e2, e3] = UNIT3_FLOOR8_STORY_ROOM_STORIES;
  assert(texts(e1).includes("미소 공동 위원회를 열었습니다") && texts(e1).includes("서로 의견이 달라 합의하지 못했지"), "event 1: 미소 공동 위원회 lines added");
  assert(texts(e2).includes("남북 협상에 참여했어요") && texts(e2).includes("하나의 정부를 세우지는 못했군요"), "event 2: 남북 협상 lines added");
  const e2Steps = steps(e2);
  const jejuAt = e2Steps.findIndex((step) => step.phase === "jeju");
  assert(jejuAt > 0 && e2Steps.slice(jejuAt).every((step) => step.type !== "checkpoint"), "제주 4·3: no sound / reward / battle cue");
  assert(!e2Steps.some((step) => String(step.phase).includes("notice")) && !JSON.stringify(UNIT3_FLOOR8_STAGE_PHASES).includes("notice"), "no creative-line notice for 이승만 · 김구");
  const e3Steps = steps(e3);
  const choice = e3Steps.find((step) => step.type === "choice")!;
  assert(choice.options!.every((option) => e3Steps.find((step) => step.id === option.nextStepId)?.nextStepId === "u3f8-constitution-merge"), "constitution choice branches merge");
  const finalText = texts(UNIT3_FLOOR8_FINAL_STORY);
  for (const line of ["…슬퍼…", "따라가지 마라. 흔적부터 확인해."]) {
    assert(finalText.includes(line), `final: ${line}`);
  }
  const finalPhases = steps(UNIT3_FLOOR8_FINAL_STORY).filter((step) => step.type === "setStagePhase").map((step) => step.phase);
  assert(["fog", "alley", "alley-figure", "alley-distort", "alley-wisp", "alley-trace", "none"].every((phase) => finalPhases.includes(phase)), "final: fog → alley → figure → distort → wisp → trace → out");
  assert(finalPhases.indexOf("alley-distort") < finalPhases.indexOf("alley-wisp") && finalPhases.indexOf("alley-wisp") < finalPhases.indexOf("alley-trace"), "final: figure order");
  assert(steps(UNIT3_FLOOR8_QUEST_COMPLETE_STORY).every((step) => step.type !== "dialogue" || step.speakerId === "theo"), "report spoken by 테오");
  assert(UNIT3_FLOOR8_MAP_LAYOUT.parallel38Y > 45 && UNIT3_FLOOR8_MAP_LAYOUT.parallel38Y < 56, "38th parallel near the middle of the map");

  /* ---------------- finish / report / rewards / 소망 */
  let s2 = { ...s1, firstObjectiveEventSeen: { ...s1.firstObjectiveEventSeen, ...flags } } as GameSaveState;
  assert(getUnit3Floor8QuestPhase(s2) === "active", "active until the final story");
  s2 = finishUnit3Floor8Run(recordUnit3HopeClear(s2, UNIT3_FLOOR8_ID, 8));
  assert(getUnit3Floor8QuestPhase(s2) === "readyToComplete" && s2.clearedFloorIds.includes(UNIT3_FLOOR8_ID), "final story → ready to report");
  assert(getHopeFloorBestCorrect(s2, UNIT3_FLOOR8_ID) === 8, "소망: best 8");
  assert(recordUnit3HopeClear(s2, UNIT3_FLOOR8_ID, 8) === s2 && recordUnit3HopeClear(s2, UNIT3_FLOOR8_ID, 5) === s2, "소망: equal / lower clears add nothing");
  const total = getHopeTotal(s2);
  assert(getHopeTotal(recordUnit3HopeClear(s2, UNIT3_FLOOR8_ID, 10)) === total + 2, "소망: only the increase is added");
  const gold = s2.playerState.gold;
  const s3 = completeUnit3QuestWithSpecialReward(s2, UNIT3_FLOOR8_ID, completeUnit3Floor8Quest);
  assert(s3.playerState.gold === gold + UNIT3_FLOOR8_REWARD.gold && s3.achievementReceived[UNIT3_FLOOR8_ACHIEVEMENT.id] && s3.questState[UNIT3_FLOOR8_QUEST_ID] === "completed", "report: 10 gold + achievement");
  assert(completeUnit3Floor8Quest(s3) === s3, "report never pays twice");
  assert(isUnit3Floor9Available(s3), "floor 9 unlock condition after the report");
  const gavel = getItemDefinition(UNIT3_FLOOR8_SPECIAL_REWARD.itemId);
  assert(gavel?.type === "weaponSkin" && gavel.name === "제헌헌법 법봉" && gavel.description === "나라의 기본 원칙을 세우던 순간을 기념하는 법봉." && gavel.attackVfxId === "uibyeong-hwando-slash", "weapon skin definition (existing attack VFX)");
  const spec = getUnit3FloorAchievement(UNIT3_FLOOR8_ID)!;
  assert(spec.requiredCorrect === 7 && !getUnit3SpecialRewardStatus(s3, spec).claimed, "gavel needs 7 distinct correct answers (not met here)");
  let s4 = s3;
  for (const question of UNIT3_FLOOR8_QUESTIONS.slice(0, 7)) s4 = recordUnit3CorrectAnswer(s4, UNIT3_FLOOR8_ID, question.id);
  assert(getUnit3SpecialRewardStatus(s4, spec).canClaim, "gavel claimable later after a retry (7 correct)");
  assert(!UNIT3_FLOOR8_QUESTIONS_ARE_INTERIM && UNIT3_FLOOR8_QUESTIONS.length >= 10, "supplied question bank (hotfix 4)");

  /* ---------------- debug starts (session state only) */
  assert(UNIT3_DEBUG_FLOORS.some((entry) => entry.floorId === UNIT3_FLOOR8_ID), "debug: floor 8 listed");
  const early = createUnit3DebugStart(UNIT3_FLOOR8_ID, "early");
  assert(early.state.questState[UNIT3_FLOOR7_QUEST_ID] === "completed" && getUnit3Floor8QuestPhase(early.state) === "notAccepted" && !early.floorRun, "debug early: floors 1–7 done, before 아론's offer");
  const late = createUnit3DebugStart(UNIT3_FLOOR8_ID, "late");
  assert(late.floorRun && [UNIT3_FLOOR8_FLAGS.newspaperSearch, ...UNIT3_FLOOR8_STORY_FLAGS, ...UNIT3_FLOOR8_EVENT_ROOM_FLAGS].every((flag) => late.state.firstObjectiveEventSeen[flag]) && !late.state.firstObjectiveEventSeen[UNIT3_FLOOR8_FLAGS.finalStory], "debug late: rescue + 3 events done, final ahead");
  const testPlay = createUnit3EditorTestPlayStart(UNIT3_FLOOR8_ID);
  assert(testPlay.floorRun.currentRoomId === "room-start" && Object.values(testPlay.floorRun.roomProgress).every((room) => room.eventCompleted), "editor test play: everything resolved, start room");
  void markUnit3Flag;

  /* ---------------- 9B editor data */
  const target = getDungeonEditorTarget(UNIT3_FLOOR8_ID)!;
  assert(target && DUNGEON_EDITOR_TARGETS.length === 2 && target.folder === "assets/chapter3/editor/dungeons/unit3-floor-8" && DUNGEON_EDITOR_TARGETS[1].dungeonId === "unit3-floor-9", "editor targets: Floor 8, Floor 9 (Phase 10)");
  const visual = toGyeongseongVisualMap(map);
  const presets = new Map(visual.rooms.map((room) => [room.id, target.presetOfRoom(visual, room.id)]));
  assert(presets.get(visual.startRoomId) === "start" && presets.get(findCartRoomId(visual)) === "rescue" && presets.get(final.id) === "final", "presets: start / rescue / final");
  assert(UNIT3_FLOOR8_STORY_ROOM_IDS.every((roomId) => presets.get(roomId) === "event"), "presets: event rooms");
  const { skyTop, skyHorizon, ambientColor, ambientGroundColor, ambientIntensity, sunColor, sunIntensity, fogColor, fogNear, fogFar } = GYEONGSEONG_DEFAULT_ENVIRONMENT;
  const empty = createDefaultOverride(UNIT3_FLOOR8_ID, { skyTop, skyHorizon, ambientColor, ambientGroundColor, ambientIntensity, sunColor, sunIntensity, fogColor, fogNear, fogFar });
  const round = parseDungeonVisualOverride(JSON.parse(serializeDungeonVisualOverride(empty)), UNIT3_FLOOR8_ID);
  assert(round.ok && JSON.stringify(round.data) === JSON.stringify(empty), "default data round-trips");
  assert(!parseDungeonVisualOverride(JSON.parse(serializeDungeonVisualOverride(empty)), "unit3-floor-9").ok, "other dungeon's data rejected");
  for (const bad of ["blob:http://x/1", "/abs/a.fbx", "../a.fbx", "C:\\a\\b.fbx", "a//b.fbx", "https://x/a.glb"]) assert(!isSafeRelativePath(bad), `unsafe path rejected: ${bad}`);
  assert(isSafeRelativePath("models/import-a/tex/a.png"), "relative path accepted");
  const files = ["models/i/house.fbx", "models/i/textures/Color.jpg", "models/i/tex.png", "models/j/tex.png"];
  assert(matchReferencedFile("C:\\Users\\me\\Temp\\x.fbm\\Color.jpg", files, files[0]) === "models/i/textures/Color.jpg", "Windows absolute texture path → same file name");
  assert(matchReferencedFile("http://h/base/models/i/tex.png", files, files[0]) === "models/i/tex.png", "relative reference by path suffix");
  assert(matchReferencedFile("tex.png", files, files[0]) === "models/i/tex.png", "duplicate names: the model's own folder first");
  assert(matchReferencedFile("missing.jpg", files, files[0]) === null, "missing reference reported");

  /* ---------------- import → export ZIP → re-import (repository paths, no object URLs) */
  const staged = stripCommonRoot([
    { path: "pack/house.gltf", blob: new Blob(["{}"]) }, { path: "pack/house.bin", blob: new Blob([new Uint8Array([1, 2, 3, 4])]) },
    { path: "pack/textures/wall.png", blob: new Blob([new Uint8Array([9, 9])]) }, { path: "pack/crate.glb", blob: new Blob([new Uint8Array([7])]) },
  ]);
  const imported = createAssetsFromImport(staged, ["house.gltf", "crate.glb"], new Set(), "building");
  assert(imported.assets.length === 2 && imported.assets[0].files.length === 4 && imported.assets[0].entry === "models/import-house/house.gltf", "GLTF import keeps every file in one import folder");
  const data: DungeonVisualOverride = { ...empty, assets: imported.assets, presets: { ...empty.presets, start: [{ id: "o1", name: "house", category: "building", asset: imported.assets[0].id, position: [1, 0, 2], rotation: [0, 0.5, 0], scale: [1, 1, 1], visible: true, locked: false, collider: { enabled: true, center: [0, 1, 0], size: [2, 2, 2] } }] }, modelReplacements: { "gs-hanok": { asset: imported.assets[1].id, fit: "height", collider: "keep" } } };
  assert(parseDungeonVisualOverride(JSON.parse(serializeDungeonVisualOverride(data)), UNIT3_FLOOR8_ID).ok, "edited data valid");
  const bytes = new Map(await Promise.all([...imported.files].map(async ([path, blob]) => [path, { bytes: new Uint8Array(await blob.arrayBuffer()), origin: path.endsWith(".glb") ? "server" as const : "imported" as const }] as const)));
  const exported = buildExportZip(target, data, bytes, false);
  assert(exported.paths[0] === "public/assets/chapter3/editor/dungeons/unit3-floor-8/dungeon.json" && exported.paths.every((path) => path.startsWith("public/assets/chapter3/editor/dungeons/unit3-floor-8/")), "export: repository paths of this dungeon only");
  assert(exported.skipped.length === 1 && exported.skipped[0].endsWith("crate.glb"), "export: unchanged deployed files are left out");
  const reread = await readExportedProject(await readZip(exported.blob), target);
  const normalised = parseDungeonVisualOverride(data, UNIT3_FLOOR8_ID);
  assert(normalised.ok && reread && !("error" in reread) && JSON.stringify(reread.data) === JSON.stringify(normalised.data) && reread.files.has("models/import-house/house.bin"), "export ZIP re-imports into the editor");
  assert(!serializeDungeonVisualOverride(data).includes("blob:"), "no object URL in the data");
}
