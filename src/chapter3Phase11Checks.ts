import { createInitialGameSaveState, type GameSaveState } from "./save/saveStateAdapter";
import { completeChapter3Intro } from "./app/chapter3Flow";
import { FLOOR10_CONFIG, FLOOR10_TOTAL_QUESTIONS } from "./game/chapter3/floor10/floor10Config";
import {
  FLOOR10_ALLIES, applyBossDamage, applyPlayerDamage, bossAttacksForPhase, checkFloor10Survival, createFloor10Battle, resolveFloor10Defense, FLOOR10_DIRECTIONS, dueFloor10Event,
  finalAttackSeconds, finishFloor10Turn, floor10EndingForHope, healFloor10, isPhaseFinished, markFloor10Event, planFloor10Turn, reviveFloor10, seededRandom,
  simulateFloor10Balance, startFloor10Phase, type Floor10BattleState, type TurnPlan,
} from "./game/chapter3/floor10/floor10Battle";
import {
  UNIT3_FLOOR10_ACHIEVEMENTS, UNIT3_FLOOR10_FLAGS, UNIT3_FLOOR10_ID, UNIT3_FLOOR10_QUEST_ID, acceptUnit3Floor10Quest, endingsUnlockedBy, getUnit3Floor10EndingsSeen,
  getUnit3Floor10QuestPhase, recordUnit3Floor10Clear,
} from "./game/chapter3/unit3Floor10";
import { UNIT3_FLOOR9_QUEST_ID } from "./game/chapter3/unit3Floor9";
import { HOPE_FLOOR_IDS, HOPE_TARGET_QUESTIONS, getHopeTotal, recordUnit3HopeClear } from "./game/hope/hopeSystem";
import { FLOOR10_SHEETS } from "./game/chapter3/floor10/floor10Sheets.generated";
import { FLOOR10_SFX, FLOOR10_VOICES } from "./game/chapter3/floor10/floor10Assets";
import { BGM_LOOP_REGIONS, BGM_URLS } from "./game/audioBgm";
import { drawUnit3Floor10Questions } from "./data/chapter3/floor10Questions";
import { UNIT3_FLOOR10_DEBUG_PHASES, UNIT3_DEBUG_FLOORS, createUnit3DebugStart } from "./debug/unit3DebugStart";
import { createUnit3Floor10OfferStory, UNIT3_FLOOR10_ENDING_NOTICE, UNIT3_FLOOR10_OFFER_CHOICES, UNIT3_FLOOR10_SEGMENT_STEPS, UNIT3_FLOOR10_SOUL_NAMES } from "./data/chapter3/floor10Stories";
import { voronoiCells } from "./game/chapter3/floor10/screenShatter";

/**
 * Phase 11 checks: the Floor 10 battle rules (phase lengths, equal damage per question, wrong hit + counter, duplicate
 * protection, last-question counter, revives / game over / retry, carried HP / potions), the 소망 snapshot and the
 * ending bands, the final attack (score 0, hold, skip), records / achievements (no duplicates, D unlocks C, old saves),
 * debug isolation, assets (≤ 4096 px pages, BGM loops) and the balance simulation (printed).
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase11Checks] ${message}`);
}

const BASE = 50;
/** one full turn with the real functions (what the screen does, step by step) */
function playTurn(state: Floor10BattleState, correct: boolean, random: () => number): { state: Floor10BattleState; plan: TurnPlan; survival: string[] } {
  const plan = planFloor10Turn(state, correct, random);
  const survival: string[] = [];
  let s = state;
  const survive = () => {
    const check = checkFloor10Survival(s);
    survival.push(check);
    if (check === "revive") s = reviveFloor10(s, random).state;
    if (check === "gameOver") s = { ...s, gameOver: true };
  };
  const chosen = plan.correct ? FLOOR10_DIRECTIONS[Math.floor(random() * 3)] : null;
  const hit = resolveFloor10Defense(s.phase, plan, chosen);
  if (plan.correct) {
    s = applyBossDamage(s, `${plan.turnId}:player`, plan.playerAttack);
    s = applyBossDamage(s, `${plan.turnId}:ally`, plan.allyDamage);
    s = applyPlayerDamage(s, `${plan.turnId}:boss`, hit.damage);
    survive();
  } else {
    s = applyPlayerDamage(s, `${plan.turnId}:boss`, hit.damage);
    survive();
    if (!s.gameOver) s = applyBossDamage(s, `${plan.turnId}:ally`, plan.allyDamage);
  }
  if (!s.gameOver) s = finishFloor10Turn(s, plan);
  return { state: s, plan, survival };
}

export function runChapter3Phase11Checks(): void {
  const C = FLOOR10_CONFIG;
  const random = seededRandom(1101);

  /* ---------------- phase lengths: 6 / 7 / 12, a phase ends after its count whatever the answers */
  assert(C.questions.p1 === 6 && C.questions.p2 === 7 && C.questions.p3 === 12 && FLOOR10_TOTAL_QUESTIONS === 25, "6 / 7 / 12 = 25 questions");
  for (const pattern of [[true], [false], [true, false]]) {
    let s = createFloor10Battle({ hp: 500, maxHp: 500 });
    for (const phase of [1, 2, 3] as const) {
      if (phase !== 1) s = startFloor10Phase(s, phase);
      let n = 0;
      while (!isPhaseFinished(s)) { s = playTurn(s, pattern[n % pattern.length], random).state; n += 1; }
      assert(n === C.questions[`p${phase}`], `phase ${phase} lasts exactly ${C.questions[`p${phase}`]} questions (answers ${pattern})`);
      // every question = 100 boss damage (correct 50 + 50, wrong 100): P1 / P2 reach 0, P3 keeps the final-attack minimum
      if (phase < 3) assert(s.bossHp === 0, `phase ${phase} boss HP spent exactly (${s.bossHp})`);
      else assert(s.bossHp === C.p3MinRemainingHp, `phase 3 leaves ${C.p3MinRemainingHp} HP for the final attack (${s.bossHp})`);
    }
    assert(s.enemyDamageOver, "after P3's last question there is no enemy damage any more");
    assert(applyPlayerDamage(s, "after", 10).hp === s.hp, "no damage after the last question");
  }

  /* ---------------- equal total damage per question (correct vs wrong) */
  const s0 = createFloor10Battle({ hp: BASE, maxHp: BASE });
  const pc = planFloor10Turn(s0, true, seededRandom(3));
  const pw = planFloor10Turn(s0, false, seededRandom(3));
  assert(pc.playerAttack === 50 && pc.allyDamage === 50 && !pc.boosted, "correct = weapon 50 + companion 50");
  assert(pw.playerAttack === 0 && pw.allyDamage === 100 && pw.boosted, "wrong = no weapon attack, boosted companion 100");
  assert(pc.playerAttack + pc.allyDamage === pw.playerAttack + pw.allyDamage, "the same boss damage per question either way");
  // hotfix 2: one boss attack per turn, applied once
  let w = applyPlayerDamage(s0, `${pw.turnId}:boss`, 21);
  w = applyPlayerDamage(w, `${pw.turnId}:boss`, 21);
  assert(w.hp === BASE - 21, "the boss attack lands once");

  /* ---------------- hotfix 2: direction defence */
  for (const phase of [1, 2, 3] as const) {
    const d = C.damage[`p${phase}`];
    const normal = { ...pc, attack: { ...pc.attack, direction: "up" as const, heavy: false } };
    const heavy = { ...pc, attack: { ...pc.attack, direction: "left" as const, heavy: true } };
    assert(resolveFloor10Defense(phase, normal, "up").result === "block" && resolveFloor10Defense(phase, normal, "up").damage === 0, "normal attack guessed → block, 0");
    assert(resolveFloor10Defense(phase, heavy, "left").result === "partial" && resolveFloor10Defense(phase, heavy, "left").damage === Math.round(d.heavy * C.defense.partialShare), "heavy guessed → partial");
    assert(resolveFloor10Defense(phase, normal, "left").damage === d.normal && resolveFloor10Defense(phase, heavy, "right").damage === d.heavy, "wrong direction → full damage");
    assert(resolveFloor10Defense(phase, pw, null).result === "unguarded" && d.wrong > d.heavy, "wrong answer → unguarded, more than any guarded hit");
    if (phase > 1) { const p = C.damage[`p${phase - 1}` as "p1" | "p2"]; assert(d.wrong >= p.wrong && d.heavy >= p.heavy, "damage rises with the phase"); }
  }
  assert(bossAttacksForPhase(1).join() === "claw" && bossAttacksForPhase(2).join() === "claw,debris" && bossAttacksForPhase(3).join() === "claw,debris,beam", "attacks per phase");
  const dirs = { left: 0, up: 0, right: 0 }; let heavies = 0;
  const rr = seededRandom(77);
  for (let i = 0; i < 20000; i += 1) { const plan = planFloor10Turn({ ...s0, phase: 3 }, true, rr); dirs[plan.attack.direction] += 1; if (plan.attack.heavy) heavies += 1; }
  assert(Object.values(dirs).every((n) => Math.abs(n / 20000 - 1 / 3) < 0.02), `directions uniform (${JSON.stringify(dirs)})`);
  assert(Math.abs(heavies / 20000 - C.heavyChance.p3) < 0.02, "heavy chance as configured");
  // the plan never depends on the choice: resolving with every direction leaves it unchanged
  const fixed = planFloor10Turn(s0, true, seededRandom(4));
  const frozen = JSON.stringify(fixed);
  FLOOR10_DIRECTIONS.forEach((dir) => resolveFloor10Defense(1, fixed, dir));
  assert(JSON.stringify(fixed) === frozen, "the attack is fixed before the choice");

  /* ---------------- duplicate answer / hit protection */
  let d = applyBossDamage(s0, "p1-q1:player", 50);
  d = applyBossDamage(d, "p1-q1:player", 50);
  assert(d.bossHp === 550, "the same hit step applies once");
  const t1 = playTurn(s0, true, seededRandom(9));
  const again = finishFloor10Turn(t1.state, t1.plan);
  assert(again === t1.state && again.answeredInPhase === 1, "a turn is counted once");

  /* ---------------- the last question still has its counter and survival check */
  let last = startFloor10Phase(createFloor10Battle({ hp: 500, maxHp: 500 }), 3);
  last = { ...last, answeredInPhase: C.questions.p3 - 1 };
  const lastTurn = planFloor10Turn(last, true, seededRandom(2));
  assert(!last.enemyDamageOver && applyPlayerDamage(last, `${lastTurn.turnId}:boss`, 6).hp === 494, "P3's last question: the boss attack still hits");
  const lastDone = playTurn(last, true, seededRandom(2));
  assert(lastDone.survival.length >= 1 && lastDone.state.enemyDamageOver, "P3's last question: survival checked, then enemy damage ends");

  /* ---------------- revives: max 2, the 3rd fall is the game over; 50 % of the equipped max HP */
  let r = createFloor10Battle({ hp: 1, maxHp: 70 });
  r = applyPlayerDamage(r, "a", 5);
  assert(checkFloor10Survival(r) === "revive", "1st fall → revive");
  const rev1 = reviveFloor10(r, seededRandom(1));
  assert(rev1.state.hp === 35 && rev1.state.revivesUsed === 1, "revive → 50 % of the equipped max HP");
  let r2 = applyPlayerDamage(rev1.state, "b", 99);
  const rev2 = reviveFloor10(r2, seededRandom(1));
  assert(rev2.ally !== rev1.ally, "never the same revive voice twice in a row");
  r2 = applyPlayerDamage(rev2.state, "c", 99);
  assert(checkFloor10Survival(r2) === "gameOver", "3rd fall → game over");
  let threw = false;
  try { reviveFloor10(r2); } catch { threw = true; }
  assert(threw, "no 3rd revive");
  assert(startFloor10Phase(rev2.state, 2).revivesUsed === 2, "revives are per attempt (not reset by a phase)");

  /* ---------------- HP / potions carried across phases; retry = a fresh attempt */
  const carried = startFloor10Phase({ ...s0, hp: 23 }, 2);
  assert(carried.hp === 23 && carried.bossHp === C.bossHp.p2, "HP carried into the next phase, boss bar full again");
  assert(healFloor10({ ...s0, hp: 40 }, 20).hp === BASE, "a potion is capped at the equipped max HP");
  const retry = createFloor10Battle({ hp: 44, maxHp: BASE });
  assert(retry.phase === 1 && retry.revivesUsed === 0 && retry.hp === 44 && retry.firedEvents.length === 0 && retry.applied.length === 0, "retry: P1, attempt-start HP, no revives / events");

  /* ---------------- events at the exact counts (once each) */
  let e = createFloor10Battle({ hp: 500, maxHp: 500 });
  const fired: string[] = [];
  for (const phase of [1, 2, 3] as const) {
    if (phase !== 1) e = startFloor10Phase(e, phase);
    for (;;) {
      const due = dueFloor10Event(e);
      if (due) { fired.push(due); e = markFloor10Event(e, due); assert(dueFloor10Event(e) === null, "an event fires once"); }
      if (isPhaseFinished(e)) break;
      e = playTurn(e, true, random).state;
    }
  }
  assert(fired.join() === "p1-0,p1-3,p1-6,p2-3,p2-5,p2-7,p3-0,p3-3,p3-6,p3-9,p3-12", `events ${fired.join()}`);

  /* ---------------- 소망: snapshot, Floor 10 adds nothing, ending bands */
  assert(!HOPE_FLOOR_IDS.includes(UNIT3_FLOOR10_ID) && HOPE_TARGET_QUESTIONS[UNIT3_FLOOR10_ID] === undefined, "Floor 10 never adds 소망");
  const hopeState = createInitialGameSaveState();
  assert(recordUnit3HopeClear(hopeState, UNIT3_FLOOR10_ID, 25) === hopeState, "a Floor 10 clear changes no 소망");
  const bands: [number, string][] = [[0, "A"], [44, "A"], [45, "B"], [71, "B"], [72, "C"], [89, "C"], [90, "D"]];
  for (const [score, ending] of bands) assert(floor10EndingForHope(score) === ending, `소망 ${score} → ending ${ending}`);

  /* ---------------- final attack: score-independent, hold / taps / nothing all finish (no failure) */
  const hold = finalAttackSeconds(() => ({ holding: true, taps: 0 }));
  assert(hold >= C.finalAttack.minSeconds && hold <= C.finalAttack.maxSeconds, `hold finishes in 6–8 s (${hold.toFixed(2)})`);
  const taps = finalAttackSeconds((t) => ({ holding: false, taps: Math.floor(t * 4) !== Math.floor((t - 0.05) * 4) ? 1 : 0 }));
  assert(taps >= C.finalAttack.minSeconds && taps <= C.finalAttack.maxSeconds, `taps finish in 6–8 s (${taps.toFixed(2)})`);
  const none = finalAttackSeconds(() => ({ holding: false, taps: 0 }));
  assert(Number.isFinite(none) && none < 30, `no input still finishes (no failure): ${none.toFixed(1)} s`);
  // the score only picks the ending; 0 is a valid score (the gauge shows an empty, pulsing border)
  assert(floor10EndingForHope(0) === "A", "score 0 → final attack → ending A");

  /* ---------------- records / achievements */
  let g = completeChapter3Intro(createInitialGameSaveState());
  assert(getUnit3Floor10QuestPhase(g) === "locked", "locked before Floor 9 is completed");
  g = { ...g, questState: { ...g.questState, [UNIT3_FLOOR9_QUEST_ID]: "completed" } };
  assert(getUnit3Floor10QuestPhase(g) === "notAccepted", "offered after Floor 9");
  g = acceptUnit3Floor10Quest(g);
  assert(getUnit3Floor10QuestPhase(g) === "active" && g.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR10_ID), "accepted + unlocked");
  const beforeClear = { hp: g.playerState.currentHp, gold: g.playerState.gold, items: JSON.stringify(g.inventoryState) };
  const b = recordUnit3Floor10Clear(g, "B");
  assert(b.questState[UNIT3_FLOOR10_QUEST_ID] === "completed" && b.firstObjectiveEventSeen[UNIT3_FLOOR10_FLAGS.bossCleared], "clear recorded");
  assert(b.playerState.currentHp === beforeClear.hp && b.playerState.gold === beforeClear.gold && JSON.stringify(b.inventoryState) === beforeClear.items, "no gold / potions / equipment reward; HP untouched");
  assert(b.achievementReceived[UNIT3_FLOOR10_ACHIEVEMENTS.clear.id] && b.achievementReceived[UNIT3_FLOOR10_ACHIEVEMENTS.B.id], "clear + ending achievements");
  assert(recordUnit3Floor10Clear(b, "B") === b, "the same ending again records nothing new (no duplicates)");
  const dd = recordUnit3Floor10Clear(b, "D");
  assert(getUnit3Floor10EndingsSeen(dd.firstObjectiveEventSeen).join() === "B,C,D" && dd.achievementReceived[UNIT3_FLOOR10_ACHIEVEMENTS.C.id], "D also unlocks C");
  const lower = recordUnit3Floor10Clear(dd, "A");
  assert(getUnit3Floor10EndingsSeen(lower.firstObjectiveEventSeen).join() === "A,B,C,D", "a lower ending never removes a higher one");
  assert(endingsUnlockedBy("C").join() === "C" && endingsUnlockedBy("D").join() === "C,D", "unlock rule");
  assert(getUnit3Floor10QuestPhase(lower) === "completed" && acceptUnit3Floor10Quest(lower).questState[UNIT3_FLOOR10_QUEST_ID] === "completed", "replayable after a clear (stays completed)");
  // old saves (no Floor 10 keys) keep every other value
  const old = { ...g, firstObjectiveEventSeen: { ...g.firstObjectiveEventSeen, "unit3-floor-9:final-story": true }, floorBestCorrect: { "hope:unit3-floor-1": 7 } } as GameSaveState;
  const oldCleared = recordUnit3Floor10Clear(old, "A");
  assert(oldCleared.firstObjectiveEventSeen["unit3-floor-9:final-story"] && oldCleared.floorBestCorrect["hope:unit3-floor-1"] === 7 && getHopeTotal(oldCleared) === getHopeTotal(old), "old save data preserved");

  /* ---------------- offer: the explicit ending notice + live score; choices */
  const offer = createUnit3Floor10OfferStory(63);
  const offerText = JSON.stringify(offer);
  assert(offerText.includes(UNIT3_FLOOR10_ENDING_NOTICE) && offerText.includes("소망: 63 / 90"), "offer shows the ending notice and 소망 N / 90");
  assert(offerText.includes(UNIT3_FLOOR10_OFFER_CHOICES.depart) && offerText.includes(UNIT3_FLOOR10_OFFER_CHOICES.later), "offer choices");
  assert(UNIT3_FLOOR10_SOUL_NAMES.join() === "화연,정훈,해성", "soul names 화연 · 정훈 · 해성");
  const allText = JSON.stringify(UNIT3_FLOOR10_SEGMENT_STEPS);
  assert(!/애란|병철|상우/.test(allText + offerText), "old soul names never used");

  /* ---------------- debug isolation (session-only starts; fixed 소망 per ending) */
  const f10 = UNIT3_DEBUG_FLOORS.find((floor) => floor.floorId === UNIT3_FLOOR10_ID);
  assert(f10 && f10.extraPhases?.length === UNIT3_FLOOR10_DEBUG_PHASES.length, "Floor 10 debug entries listed");
  assert(UNIT3_FLOOR10_DEBUG_PHASES.map((p) => p.label).join() === "10층 조우 이벤트,1페이즈,2페이즈,흰 공간,3페이즈,마지막 공격,엔딩 A,엔딩 B,엔딩 C,엔딩 D,특별 에필로그 확인", "debug entries");
  for (const entry of UNIT3_FLOOR10_DEBUG_PHASES) {
    const start = createUnit3DebugStart(UNIT3_FLOOR10_ID, entry.id);
    assert(start.enterDungeon && start.floor10Start?.start === entry.id && start.state.playerState.name === "DEBUG", `debug ${entry.label}: a fresh DEBUG state`);
    if (entry.id.startsWith("ending")) assert(floor10EndingForHope(start.floor10Start!.hope!) === entry.id.slice(-1), `debug ${entry.label} uses a score in its band`);
  }

  /* ---------------- questions, assets, audio */
  const qs = drawUnit3Floor10Questions(25, seededRandom(4));
  assert(qs.length === 25 && qs.every((q, i) => i === 0 || q.id !== qs[i - 1].id), "25 questions, never the same twice in a row");
  assert(new Set(qs.slice(0, 20).map((q) => q.id)).size === 20, "the whole pool once before any repeat");
  for (const [id, sheet] of Object.entries(FLOOR10_SHEETS)) {
    let frames = 0;
    for (const page of sheet.pages) {
      assert(page.cols * sheet.frameW <= 4096 && page.rows * sheet.frameH <= 4096, `${id}: page ≤ 4096 px`);
      frames += page.frames;
    }
    assert(frames === sheet.frames, `${id}: page frames sum to the sheet`);
  }
  assert(FLOOR10_SHEETS["boss/clawed-idle"].frames === 48 && FLOOR10_SHEETS["boss/clawed-idle-no-armL"].frames === 48 && FLOOR10_SHEETS["boss/clawed-idle-no-armR"].frames === 48, "idle + arm-less variants: 48 frames each (shared clock)");
  assert(FLOOR10_SHEETS["party/theo-skill"].frameW === 362 && Math.abs(Number(FLOOR10_SHEETS["party/theo-skill"].meta.displayScale) * Number(FLOOR10_SHEETS["party/theo-skill"].meta.bodyH) - Number(FLOOR10_SHEETS["party/theo-idle"].meta.bodyH)) < 1.5, "Theo's skill body is scaled to the idle body (hotfix 2)");
  for (const ally of FLOOR10_ALLIES) assert(FLOOR10_SHEETS[`party/${ally}-idle`] && FLOOR10_SHEETS[`party/${ally}-skill`] && FLOOR10_SHEETS[`vfx/skill-${ally}`], `${ally}: idle / skill / hit sheets`);
  for (const id of ["unit3-boss12", "unit3-boss3", "unit3-ending-credit", "unit3-epilogue"] as const) assert(BGM_URLS[id] && BGM_LOOP_REGIONS[id], `${id} registered with a loop region`);
  assert(C.bgm.whiteSpaceLoop[1] === 13 && C.bgm.phase3StartAt === 50, "white space 0–13 s loop, 소망의 빛 from 50 s");
  assert(FLOOR10_SFX.blueBeamLoop.url.endsWith(".wav") && FLOOR10_SFX.barrierHum.url.endsWith(".wav"), "looping SFX are WAV (no MP3 gap)");
  assert(Object.values(FLOOR10_VOICES).every((url) => url === null), "no voice substituted (missing voices → subtitles only)");
  const cells = voronoiCells(1920, 1080, 56, { x: 960, y: 320 });
  assert(cells.length >= 40 && cells.length <= 70, `shatter: 40–70 pieces (${cells.length})`);

  /* ---------------- balance simulation (printed; hotfix 2 targets) */
  const rows: string[] = [];
  for (const accuracy of [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]) {
    const kits: [number, number][] = accuracy <= 0.5 ? [[3, 2], [5, 3]] : [[3, 2]];
    for (const [small, medium] of kits) {
      const r = simulateFloor10Balance({ accuracy, maxHp: 70, small, medium, runs: 2000, seed: 11 });
      rows.push(`    ${Math.round(accuracy * 100)}% · potions ${small}/${medium}: clear ${Math.round(r.clearRate * 100)}% · no-revive clear ${Math.round(r.noReviveClearRate * 100)}% · revives ${r.avgRevives.toFixed(2)} · small ${r.avgSmallUsed.toFixed(1)} · medium ${r.avgMediumUsed.toFixed(1)} · damage P1/P2/P3 ${r.avgPhaseDamage.map((v) => Math.round(v)).join("/")}`);
    }
  }
  const high = simulateFloor10Balance({ accuracy: 0.9, maxHp: 70, small: 3, medium: 2, runs: 2000, seed: 3 });
  assert(high.clearRate > 0.97 && high.noReviveClearRate > 0.75, "90 % accuracy clears, mostly without a revive");
  const low = simulateFloor10Balance({ accuracy: 0.4, maxHp: 70, small: 5, medium: 3, runs: 2000, seed: 3 });
  assert(low.clearRate < 0.3, "40 % accuracy usually falls even with 5 small + 3 medium potions");
  const mid = simulateFloor10Balance({ accuracy: 0.7, maxHp: 70, small: 3, medium: 2, runs: 2000, seed: 3 });
  assert(mid.clearRate > 0.55 && mid.avgRevives > 0.8, "70 % accuracy clears with about one revive or more");
  console.log(`  floor 10 balance (hotfix 2 · max HP 70 = floor-9 armour, potion below 28 HP, random guard guess):\n${rows.join("\n")}`);
}
