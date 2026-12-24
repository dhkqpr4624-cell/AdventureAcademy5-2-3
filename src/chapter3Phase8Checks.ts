import { createInitialGameSaveState, createSaveDataFromGameState, applySaveDataToGameState, type GameSaveState } from "./save/saveStateAdapter";
import { completeChapter3Intro } from "./app/chapter3Flow";
import {
  UNIT3_FLOOR7_ACHIEVEMENT, UNIT3_FLOOR7_ESCORT, UNIT3_FLOOR7_FLAGS, UNIT3_FLOOR7_ID, UNIT3_FLOOR7_QUEST_ID, UNIT3_FLOOR7_REWARD, UNIT3_FLOOR7_SPECIAL_REWARD,
  UNIT3_FLOOR7_TITLE, UNIT3_FLOOR7_QUEST_TITLE, acceptUnit3Floor7Quest, applyFloor7Answer, completeUnit3Floor7Quest, createFloor7Escort, finishFloor7MemoryStory,
  finishUnit3Floor7Run, getUnit3Floor7QuestPhase, isAronTheoAtBaseCamp, processFloor7Question, type Floor7EscortState,
} from "./game/chapter3/unit3Floor7";
import { UNIT3_FLOOR6_QUEST_ID } from "./game/chapter3/unit3Floor6";
import { UNIT3_FLOOR7_ALL_SEQUENCES, UNIT3_FLOOR7_QUEST_COMPLETE_STORY, UNIT3_FLOOR7_QUEST_OFFER_STORY, UNIT3_FLOOR7_SEGMENTS, UNIT3_FLOOR7_TEXTS } from "./data/chapter3/floor7Stories";
import { UNIT3_FLOOR7_QUESTIONS, UNIT3_FLOOR7_QUESTIONS_ARE_INTERIM, drawUnit3Floor7Questions } from "./data/chapter3/floor7Questions";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { getArmorMaxHpBonusForFloor } from "./game/balance/floorBalance";
import { completeUnit3QuestWithSpecialReward, getUnit3FloorAchievement, getUnit3SpecialRewardStatus, recordUnit3CorrectAnswer } from "./game/chapter3/unit3Achievements";
import { getHopeFloorBestCorrect, getHopeTotal, recordUnit3HopeClear } from "./game/hope/hopeSystem";
import {
  ESCAPE_MAP, HIDEOUT_PARALLAX_MAP, LIBERATION_MAP, PARALLAX_FACTORS, clampCamera, layerCoversCameraRange, layerScreenX, layerTileWidth, visibleTileRange,
} from "./game/chapter3/floor7/parallaxConfig";
import {
  U3F7_ESCORT, U3F7_FORMATION, U3F7_HIDEOUT, U3F7_LIBERATION, U3F7_LIB_SCALE, U3F7_POSES, U3F7_SUPPORT_APART, KAIDEN_RATIO, PARTY_RATIO, u3f7FigureCameraX, u3f7ShieldSpec, u3f7Width,
} from "./game/chapter3/floor7/unit3Floor7Scene";
import { HIDEOUT_LAYOUT, HIDEOUT_MAP, HIDEOUT_PILLAR_SHIFT_X, HIDEOUT_PILLAR_SPAN, HIDEOUT_POSES, HIDEOUT_RESTING } from "./game/chapter3/eventMap/provisionalGovernmentHideout";
import { createChapter3BaseCampHitboxes, createChapter3BaseCampNpcs } from "./data/chapter3/chapter3BaseCamp";
import { createUnit3DebugStart, UNIT3_DEBUG_FLOORS } from "./debug/unit3DebugStart";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase8Checks] ${message}`);
}
type Step = { type: string; speakerId?: string; text?: string; expression?: string };
const steps = (sequence: { scenes: { steps: unknown[] }[] }) => sequence.scenes.flatMap((scene) => scene.steps) as Step[];
const base = (): GameSaveState => completeChapter3Intro({ ...createInitialGameSaveState(), playerState: { ...createInitialGameSaveState().playerState, name: "별" } });
const withFloor6Done = (): GameSaveState => ({ ...base(), questState: { ...base().questState, [UNIT3_FLOOR6_QUEST_ID]: "completed" } });

/** answer + confirm one question; returns the event */
const step = (state: Floor7EscortState, correct: boolean, id = `q${state.processed}`) => {
  const answered = applyFloor7Answer(state, state.processed, correct, id);
  return processFloor7Question(answered, state.processed);
};

function escortRules() {
  const E = UNIT3_FLOOR7_ESCORT;
  assert(E.total === 10 && E.initial === 100 && E.max === 100 && E.wrong === -25 && E.correct === 0, "escort numbers");
  // correct keeps, wrong −25 once (double answers ignored)
  let s = createFloor7Escort();
  const a = applyFloor7Answer(s, 0, false, "x");
  assert(a.value === 75 && applyFloor7Answer(a, 0, false, "x") === a && applyFloor7Answer(a, 0, true, "x") === a, "wrong −25 once, repeats ignored");
  assert(applyFloor7Answer(s, 0, true, "x").value === 100, "correct keeps the value");
  assert(processFloor7Question(s, 0).state === s, "no processing before an answer");
  // events: 3 → talk3, 6 → memory6, 10 → success
  const events: (string | null)[] = [];
  for (let i = 0; i < 10; i += 1) { const r = step(s, true); s = r.state; events.push(r.event); }
  assert(events[2] === "talk3" && events[5] === "memory6" && events[9] === "success" && events.filter(Boolean).length === 3 && s.value === 100, "3 · 6 · 10 events");
  assert(s.correctIds.length === 10, "attempt-local distinct correct answers");
  // the 4th wrong answer fails at once, before the 3 / 6 / 10 events
  const fail = (wrongAt: number[]) => {
    let t = createFloor7Escort(); const ev: (string | null)[] = [];
    for (let i = 0; i < 10 && !ev.includes("fail"); i += 1) { const r = step(t, !wrongAt.includes(i)); t = r.state; ev.push(r.event); }
    return { t, ev };
  };
  const f1 = fail([0, 1, 2]);
  assert(f1.ev[2] === "talk3" && f1.t.value === 25, "three wrong: still going (25)");
  const f2 = fail([0, 1, 2, 3]);
  assert(f2.ev[3] === "fail" && f2.t.failed && f2.t.value === 0 && f2.t.processed === 4, "4th wrong → failure");
  const f3 = fail([3, 4, 5, 6]); // 4th wrong lands on question 7 — no event 3 skip, fail first
  assert(f3.ev.at(-1) === "fail" && !f3.ev.includes("success"), "failure before later events");
  const f4 = fail([0, 1, 2, 5]); // the 4th wrong is question 6 → fail beats memory6
  assert(f4.ev[5] === "fail" && !f4.ev.includes("memory6"), "failure beats the 6-question event");
  const f5 = fail([0, 1, 2, 9]); // the 4th wrong is question 10 → fail beats success
  assert(f5.ev[9] === "fail" && !f5.ev.includes("success"), "failure beats the 10-question success");
  // no further questions after a failure
  assert(applyFloor7Answer(f2.t, f2.t.processed, true, "y") === f2.t, "no answers after failure");
  // memory / healing: story only, the value never changes
  let m = createFloor7Escort();
  for (let i = 0; i < 6; i += 1) m = step(m, i !== 1).state;
  const healed = finishFloor7MemoryStory(m);
  assert(healed.memoryRestored && healed.healed && healed.value === m.value && healed.value === 75, "memory + healing keep the value");
  // a fresh attempt (retry from the beginning) has nothing of the failed one
  const fresh = createFloor7Escort();
  assert(fresh.value === 100 && fresh.processed === 0 && fresh.correctIds.length === 0 && !fresh.memoryRestored && !fresh.healed && fresh.firedEvents.length === 0, "retry = everything reset");
  // questions: 10 distinct per attempt; interim pool flagged
  const draw = drawUnit3Floor7Questions();
  assert(draw.length === 10 && new Set(draw.map((q) => q.id)).size === 10 && !UNIT3_FLOOR7_QUESTIONS_ARE_INTERIM && UNIT3_FLOOR7_QUESTIONS.length >= 10, "10 distinct questions (supplied bank, hotfix 4)");
}

function questAndRewards() {
  assert(UNIT3_FLOOR7_TITLE === "8·15 광복과 달라진 생활" && UNIT3_FLOOR7_QUEST_TITLE === "함께 돌아갈 곳", "titles");
  assert(getUnit3Floor7QuestPhase(base()) === "locked" && getUnit3Floor7QuestPhase(withFloor6Done()) === "notAccepted", "offered after Floor 6");
  const accepted = acceptUnit3Floor7Quest(withFloor6Done());
  assert(accepted.questState[UNIT3_FLOOR7_QUEST_ID] === "active" && accepted.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR7_ID), "accept opens Floor 7");
  assert(!isAronTheoAtBaseCamp(accepted) && getUnit3Floor7QuestPhase(accepted) === "active", "not rescued before success");
  // a failed attempt saves nothing: the screen only calls finish on success — state unchanged here
  const correct = Array.from({ length: 8 }, (_, i) => UNIT3_FLOOR7_QUESTIONS[i].id);
  const cleared = finishUnit3Floor7Run(recordUnit3HopeClear(correct.reduce((s, id) => recordUnit3CorrectAnswer(s, UNIT3_FLOOR7_ID, id), accepted), UNIT3_FLOOR7_ID, correct.length));
  assert(isAronTheoAtBaseCamp(cleared) && cleared.clearedFloorIds.includes(UNIT3_FLOOR7_ID) && getUnit3Floor7QuestPhase(cleared) === "readyToComplete", "success → rescued + cleared");
  assert(getHopeFloorBestCorrect(cleared, UNIT3_FLOOR7_ID) === 8 && getHopeTotal(cleared) - getHopeTotal(accepted) === 8, "소망: successful attempt only, difference");
  const again = recordUnit3HopeClear(cleared, UNIT3_FLOOR7_ID, 6);
  assert(again === cleared, "lower replay → no change");
  // camp NPCs: 아론 · 테오 only after the rescue; the others unchanged
  const ids = (state: GameSaveState) => createChapter3BaseCampNpcs({ kaf: true, luna: true, aronTheo: isAronTheoAtBaseCamp(state) }).map((n) => n.id).join(",");
  assert(ids(accepted) === "kaf,deneb,kaiden,luna,supply" && ids(cleared) === "aron,theo,kaf,deneb,kaiden,luna,supply", "camp NPCs after the rescue");
  // Hotfix 1: two clickable standings, clear of each other and of 카프 (visible boxes = hitboxes)
  const hit = createChapter3BaseCampHitboxes(createChapter3BaseCampNpcs({ kaf: true, luna: true, aronTheo: true }));
  assert(hit.aron && hit.theo && hit.kaf && hit.aron.x + hit.aron.width < hit.theo.x && hit.theo.x + hit.theo.width < hit.kaf.x && hit.aron.x >= 0, "아론 · 테오 hitboxes apart, left of 카프");
  // report: gold + potions + achievement + armor (condition met) once
  const done = completeUnit3QuestWithSpecialReward(cleared, UNIT3_FLOOR7_ID, completeUnit3Floor7Quest);
  assert(done.playerState.gold === cleared.playerState.gold + 10 && (done.inventoryState.items["potion-small"] ?? 0) === (cleared.inventoryState.items["potion-small"] ?? 0) + 2
    && done.achievementReceived[UNIT3_FLOOR7_ACHIEVEMENT.id] && (done.inventoryState.items[UNIT3_FLOOR7_REWARD.weaponItemId] ?? 0) === 1, "reward once");
  const twice = completeUnit3QuestWithSpecialReward(done, UNIT3_FLOOR7_ID, completeUnit3Floor7Quest);
  assert(twice === done && getUnit3SpecialRewardStatus(done, getUnit3FloorAchievement(UNIT3_FLOOR7_ID)!).claimed, "no duplicate reward");
  const cape = getItemDefinition(UNIT3_FLOOR7_REWARD.weaponItemId)!;
  assert(cape.name === "광복 태극기 망토" && cape.type === "armor" && cape.equipmentStats?.maxHpBonus === getArmorMaxHpBonusForFloor(7) && getArmorMaxHpBonusForFloor(7) === 15 && cape.description.startsWith("대한 독립 만세"), "armor +15");
  assert(UNIT3_FLOOR7_SPECIAL_REWARD.requiredCorrect === 7 && UNIT3_FLOOR7_ACHIEVEMENT.description === "무너지는 던전에서 아론과 테오를 지켜 내고 원정대 전원과 함께 귀환했다.", "achievement + rule");
  // save round trip keeps the rescue / clear / reward
  const loaded = applySaveDataToGameState(createSaveDataFromGameState(done));
  assert(isAronTheoAtBaseCamp(loaded) && loaded.questState[UNIT3_FLOOR7_QUEST_ID] === "completed" && loaded.rewardClaimed[UNIT3_FLOOR7_QUEST_ID] && getHopeFloorBestCorrect(loaded, UNIT3_FLOOR7_ID) === 8, "save round trip");
  assert(!Object.keys(done.firstObjectiveEventSeen).some((key) => key.startsWith("unit3-floor-7:") && /checkpoint|section|attempt/.test(key)), "no checkpoint / attempt state saved");
  // debug
  assert(UNIT3_DEBUG_FLOORS.some((f) => f.floorId === UNIT3_FLOOR7_ID && f.extraPhase?.id === "escort"), "debug: Floor 7 + 호위 시작");
  const early = createUnit3DebugStart(UNIT3_FLOOR7_ID, "early");
  assert(getUnit3Floor7QuestPhase(early.state) === "notAccepted" && !early.enterDungeon, "debug 초반: before the offer");
  const late = createUnit3DebugStart(UNIT3_FLOOR7_ID, "late");
  assert(late.floor7Start === "liberation" && late.enterDungeon && getUnit3Floor7QuestPhase(late.state) === "active" && !isAronTheoAtBaseCamp(late.state), "debug 후반: not rescued yet");
  assert(createUnit3DebugStart(UNIT3_FLOOR7_ID, "escort").floor7Start === "escort", "debug 호위");
  void UNIT3_FLOOR7_FLAGS;
}

function scriptChecks() {
  const offer = steps(UNIT3_FLOOR7_QUEST_OFFER_STORY);
  const choice = offer.find((s) => s.type === "choice") as unknown as { options: { label: string }[] };
  assert(choice.options.map((o) => o.label).join("|") === "두 사람에게 돌아가겠습니다.|잠시 준비하겠습니다.", "offer choices");
  const all = UNIT3_FLOOR7_ALL_SEQUENCES.flatMap(steps).filter((s) => s.type === "dialogue" || s.type === "narration");
  const texts = all.map((s) => s.text ?? "");
  // a few verbatim anchors from every part of the script
  for (const line of ["약속대로 왔어! 잘 쉬었어?", "…방금 무슨 소리입니까?", "제가 뒤에서 검은 기운을 막겠어요. 루나는 앞길을 확인해 주세요.", "동료니까요. 두 분이 기억하지 못해도, 저희에게는 소중한 동료예요.",
    "루나, 가방에서 물건이 또 떨어지지 않았습니까. 출발하기 전에 잘 챙기라고 그렇게 말씀드렸는데.", "…어드벤처 아카데미.", "…따뜻하군요. 어제와 다릅니다.", "…더는 다리에 힘이…",
    "일본이 항복했소! 우리나라가 해방되었소!", "…설마…", "학교에서는 우리말로 수업할 준비를 했다. 아이들은 공책에 자기 이름을 적었다.", "좋아. 이번에는 한 명도 빠지지 않는 거야!", "걱정해 줄 때의 카프 얼굴... 무서워..."]) {
    assert(texts.includes(line), `script line: ${line}`);
  }
  // memory: period portraits before, academy after; completion uses offensiveSmile / scared
  const ids = (key: keyof typeof UNIT3_FLOOR7_SEGMENTS) => steps(UNIT3_FLOOR7_SEGMENTS[key]).map((s) => s.speakerId);
  assert(ids("talk3").includes("aron") && !ids("talk3").includes("aronAcademy") && ids("remembered").includes("aronAcademy") && ids("remembered").includes("theoAcademy"), "portraits switch at the memory");
  assert(ids("fail").includes("aron") && ids("failRemembered").includes("aronAcademy"), "failure lines in both portrait sets");
  const complete = steps(UNIT3_FLOOR7_QUEST_COMPLETE_STORY);
  assert(complete.some((s) => s.speakerId === "kaf" && s.expression === "offensiveSmile") && complete.some((s) => s.speakerId === "luna" && s.expression === "scared"), "completion expressions");
  assert(UNIT3_FLOOR7_TEXTS.retry === "7층 처음부터 다시 도전" && UNIT3_FLOOR7_TEXTS.toCamp === "베이스캠프로 돌아가기" && UNIT3_FLOOR7_TEXTS.liberationCaption === "1945년 8월 15일 이후, 광복을 맞은 거리", "screen texts");
  assert(!texts.some((t) => /체크포인트|구간부터/.test(t)), "no checkpoint wording");
}

function parallaxChecks() {
  // formula and factors (one config place)
  assert(layerScreenX(100, 1000, 0.3) === 100 - 300 && layerScreenX(0, 500, 0, 7) === 7, "screenX = worldX − cameraX × factor + ambient");
  const factor = (map: typeof ESCAPE_MAP, id: string) => map.layers.find((l) => l.id === id)!.factor;
  assert(factor(ESCAPE_MAP, "sky") === 0 && factor(ESCAPE_MAP, "cloud") === 0.12 && factor(ESCAPE_MAP, "far") === 0.3 && factor(ESCAPE_MAP, "mid") === 0.6
    && factor(ESCAPE_MAP, "ground") === 1 && factor(ESCAPE_MAP, "foreground") === 1 && factor(ESCAPE_MAP, "foregroundNear") === PARALLAX_FACTORS.foregroundNear, "escape factors");
  assert(factor(LIBERATION_MAP, "ground") === 1 && factor(LIBERATION_MAP, "foreground") === 1 && HIDEOUT_PARALLAX_MAP.layers.every((l) => l.factor === 1), "contact layers 1.0; hideout = no parallax");
  assert(HIDEOUT_PARALLAX_MAP.layers.find((l) => l.id === "pillar")!.front && HIDEOUT_PARALLAX_MAP.layers.find((l) => l.id === "pillar")!.x === HIDEOUT_PILLAR_SHIFT_X, "pillar in front, same shift");
  // tiles: no gap, negative offsets, only the needed tiles
  for (const sx of [0, -1, -1919.5, 37.25, -5000, 4321]) {
    const { first, count } = visibleTileRange(sx, 1919, 1920);
    assert(sx + first * 1919 <= 0 && sx + (first + count) * 1919 >= 1920 && count <= 3, `tile cover at ${sx}`);
  }
  // non-tiled layers cover the screen over the whole camera range; the street is not repeated
  for (const map of [ESCAPE_MAP, LIBERATION_MAP, HIDEOUT_PARALLAX_MAP]) for (const l of map.layers.filter((layer) => layer.id !== "pillar")) assert(layerCoversCameraRange(l, map.width), `${map.id}/${l.id} covers the screen`); // the pillar is one object
  assert(!LIBERATION_MAP.layers.find((l) => l.id === "foreground")!.tile && Math.abs(LIBERATION_MAP.width - layerTileWidth(LIBERATION_MAP.layers.find((l) => l.id === "foreground")!)) < 1, "unique street not tiled = map width");
  // camera clamp
  assert(clampCamera(-500, ESCAPE_MAP.width) === 0 && clampCamera(99999, ESCAPE_MAP.width) === ESCAPE_MAP.width - 1920, "camera never outside the map");
}

function layoutChecks() {
  const w = u3f7Width;
  // body scale: composites at 카이든's ratio, period standings at the party ratio (as the Floor 6 resting PNG)
  assert(Math.abs(U3F7_POSES.support.visibleH / (U3F7_POSES.support.bottom - U3F7_POSES.support.top) - KAIDEN_RATIO) < 1e-9 && Math.abs(KAIDEN_RATIO - HIDEOUT_POSES.kaiden.visibleH / 648) < 1e-9, "composite body scale = 카이든");
  assert(Math.abs(PARTY_RATIO - HIDEOUT_RESTING.scale) < 1e-9 && Math.abs(U3F7_POSES.theoPeriod.visibleH / (666 - 99) - PARTY_RATIO) < 1e-9, "period standings at the party ratio");
  // hideout start: right of the pillar, left of the bed, no overlaps; swap spots clear
  const bedLeft = U3F7_HIDEOUT.rest.left + 59 * HIDEOUT_RESTING.scale;
  const P = U3F7_HIDEOUT.party;
  const spans = [["deneb", P.deneb], ["kaiden", P.kaiden], ["kaf", P.kaf], ["luna", P.luna]] as const;
  spans.forEach(([id, x], i) => {
    assert(x - w(id) / 2 > HIDEOUT_PILLAR_SPAN.right && x + w(id) / 2 < bedLeft, `${id} between pillar and bed`);
    if (i > 0) assert(spans[i - 1][1] + w(spans[i - 1][0]) / 2 < x - w(id) / 2, `${id} no overlap`);
  });
  assert(U3F7_HIDEOUT.theo + w("theoPeriod") / 2 < U3F7_HIDEOUT.support - w("support") / 2 && U3F7_HIDEOUT.support + w("support") / 2 <= HIDEOUT_MAP.width
    && P.luna + w("luna") / 2 < U3F7_HIDEOUT.theo - w("theoPeriod") / 2, "support swap: 테오 / composite / 루나 apart");
  assert(HIDEOUT_LAYOUT.roomCamera === U3F7_HIDEOUT.camera, "the Floor 6 room camera");
  // escort formation: order and gaps (moving right)
  const F = U3F7_FORMATION;
  assert(F.deneb + w("deneb") / 2 < F.theo - w("theoPeriod") / 2 && F.theo + w("theoPeriod") / 2 < F.support - w("support") / 2 && F.support + w("support") / 2 < F.luna - w("luna") / 2, "formation order / gaps");
  assert(U3F7_ESCORT.sectionEnds.every((end, i) => end - (i === 0 ? U3F7_ESCORT.start : U3F7_ESCORT.sectionEnds[i - 1]) === U3F7_ESCORT.step * (i === 2 ? 4 : 3)), "sections = steps (positions never drift)");
  assert(U3F7_ESCORT.sectionEnds[2] + F.luna + w("luna") / 2 < U3F7_ESCORT.exitX - 64 * 2 && U3F7_ESCORT.walkOut + F.deneb > U3F7_ESCORT.exitX, "exit chains ahead, walk-out passes them");
  assert(ESCAPE_MAP.width - 1920 >= U3F7_ESCORT.sectionEnds[2] + U3F7_ESCORT.lead - 960, "camera follows to the last section");
  // Hotfix 1 · liberation (all standings × one scale): start at the far left (camera 0), citizens off the first screen,
  // party stops left of them; figure shot = 데네브 + figure only; 아론 / 카프 apart after the split
  const k = U3F7_LIB_SCALE;
  const L = U3F7_LIBERATION;
  const lw = (id: Parameters<typeof w>[0]) => w(id) * k;
  assert(L.start + F.deneb * k - lw("deneb") / 2 >= 0 && L.start + F.luna * k + lw("luna") / 2 < 1920, "street start: everyone at the far left, on the first screen");
  assert(L.citizens - lw("citizens") / 2 > 1920, "citizens not on the first screen");
  assert(L.stop + F.luna * k + lw("luna") / 2 < L.citizens - lw("citizens") / 2, "the party stops left of the citizens");
  const cam = u3f7FigureCameraX();
  assert(cam >= 0 && L.figure - lw("figure") / 2 > cam && L.stop + F.deneb * k + lw("deneb") / 2 <= cam + 1920 && L.stop + F.theo * k - lw("theoPeriod") / 2 > cam + 1920, "figure camera: 데네브 + figure only");
  assert(L.kaidenForward - lw("kaiden") / 2 > L.stop + F.luna * k + lw("luna") / 2 && L.walkOut + F.deneb * k - lw("deneb") / 2 > LIBERATION_MAP.width, "카이든 ahead of 루나; everyone walks out");
  const A = U3F7_SUPPORT_APART;
  assert(A.aron + w("aronPeriod") / 2 < A.kaf - w("kaf") / 2 && F.theo + w("theoPeriod") / 2 < A.aron - w("aronPeriod") / 2 && A.kaf + w("kaf") / 2 < F.luna - w("luna") / 2, "split: 아론 / 카프 apart, clear of 테오 / 루나");
  // Hotfix 1 · the v2 protection dome round everyone (visible bounds + margin), the sheet's ratio
  const sh = u3f7ShieldSpec();
  assert(sh.x - 88 * sh.scale < sh.left && sh.x + 88 * sh.scale > sh.right && Math.abs(sh.left - (F.deneb - w("deneb") / 2)) < 1e-9, "shield covers 데네브 … 루나");
  assert(U3F7_HIDEOUT.entryOffset > 0 && (["deneb", "kaiden", "kaf", "luna"] as const).every((id) => U3F7_HIDEOUT.party[id] - U3F7_HIDEOUT.entryOffset + w(id) / 2 < U3F7_HIDEOUT.camera - 960), "entry: all start outside the room view");
}

export function runChapter3Phase8Checks() {
  escortRules();
  questAndRewards();
  scriptChecks();
  parallaxChecks();
  layoutChecks();
}
