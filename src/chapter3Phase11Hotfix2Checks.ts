import { readFileSync } from "node:fs";
import { FLOOR10_CONFIG, FLOOR10_TIMING } from "./game/chapter3/floor10/floor10Config";
import { FLOOR10_BARRIER, FLOOR10_FIELD, FLOOR10_INTRO_SHOTS } from "./game/chapter3/floor10/floor10Layout";
import { FLOOR10_SHEETS } from "./game/chapter3/floor10/floor10Sheets.generated";
import { FLOOR10_ENDING_LAYOUT } from "./game/chapter3/floor10/floor10EndingLayout";
import {
  FLOOR10_ALLIES, applyBossDamage, applyPlayerDamage, createFloor10Battle, finishFloor10Turn, planFloor10Turn, resolveFloor10Defense, seededRandom,
} from "./game/chapter3/floor10/floor10Battle";
import {
  UNIT3_FLOOR10_REVIVE_LINES, UNIT3_FLOOR10_SEGMENT_STEPS, UNIT3_FLOOR10_TEXTS, unit3Floor10SupportCaption,
} from "./data/chapter3/floor10Stories";

/**
 * Phase 11 hotfix 2 checks: quest acceptance stays in the camp, the intro hard cuts, the wind stops at the crack,
 * the boss ×1.5, the barrier behind the ground and covering the screen, idle / skill body size, the support caption,
 * the wrong-answer order, the direction defence (plan fixed before the choice, one application per step), the
 * removed overlays / sounds, the slower white fades, the revive texts (no invented lines), the teleport SFX after the
 * lines, the thank-you screen, the credit layout and the epilogue sizes.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase11Hotfix2Checks] ${message}`);
}
const src = (path: string) => readFileSync(`${process.cwd()}/src/${path}`, "utf8");

export function runChapter3Phase11Hotfix2Checks() {
  const screen = src("game/chapter3/floor10/Unit3Floor10Screen.tsx");
  const ending = src("game/chapter3/floor10/Floor10Ending.tsx");
  const parts = src("game/chapter3/floor10/Floor10Parts.tsx");
  const camp = src("screens/Chapter3BaseCamp/Chapter3BaseCampScreen.tsx");

  // 1 · accepting Floor 10 keeps the player in the camp (entered through the entrance like other floors)
  assert(!/onEnterDungeon\(UNIT3_FLOOR10_ID\)/.test(camp), "accepting the Floor 10 quest does not enter the dungeon");
  // 3 · 4 · 루나's line: its own segment, a pause, the BGM starts with it
  assert(UNIT3_FLOOR10_SEGMENT_STEPS.enc4a.length === 1 && FLOOR10_TIMING.encounter.lunaPauseMs >= 1000 && FLOOR10_TIMING.encounter.lunaPauseMs <= 2000, "pause 1–2 s before 「저게 전부 몸이라고?」");
  assert(/lunaPauseMs\);\s*bgm\("unit3-boss12"[^;]*;\s*await say\("enc4a"\)/.test(screen), "the boss BGM starts with 루나's line");
  // 5 · hard cuts: every shot is applied with ms 0 before its drift
  for (const key of ["right", "left", "center"] as const) assert(FLOOR10_INTRO_SHOTS[key].driftY > 0 && FLOOR10_INTRO_SHOTS[key].driftY < 80, `${key}: a small downward drift`);
  assert((screen.match(/ms: 0 \}, introDrift: false/g) ?? []).length >= 2 && /introCam: \{ zoom: s1\.zoom, x: s1\.x, y: s1\.y, ms: 0 \}/.test(screen), "shots are hard cuts (no transition); shot 1 is framed under the shatter");
  // 8 · the wind stops at the first crack
  assert(/onCrack: \(\) => \{ stopWind\(\);/.test(screen), "the wind loop stops when the crack appears");
  // 9 · boss ×1.5
  assert(Math.abs(FLOOR10_FIELD.boss.p1.scale / 1.55 - 1.5) < 0.02 && Math.abs(FLOOR10_FIELD.boss.p2.scale / 1.6 - 1.5) < 0.02, "boss idle ×1.5 (both phases)");
  // 10 · barrier behind the ground, covering the screen
  const b = FLOOR10_BARRIER; const bw = 480 * b.scale; const bh = 270 * b.scale;
  assert(b.x - bw / 2 <= 0 && b.x + bw / 2 >= 1920 && b.y - bh / 2 <= 0 && b.y + bh / 2 >= 1080, "the barrier covers the whole screen (no empty band)");
  const iBarrier = screen.indexOf("<BarrierVfx state={v.barrier}"); const iGround = screen.indexOf("<MapImg layer={bf.ground}");
  const iParty = screen.indexOf("<PartyFormation action"); const iBeam = screen.indexOf("<FinalBeam state={v.finalBeam}");
  assert(iBarrier > 0 && iBarrier < iGround && iGround < iParty && iParty < iBeam, "layers: barrier → ground → party → final beam");
  // 11 · idle / skill bodies the same size
  for (const ally of FLOOR10_ALLIES) {
    const idle = FLOOR10_SHEETS[`party/${ally}-idle`].meta; const skill = FLOOR10_SHEETS[`party/${ally}-skill`].meta;
    assert(Math.abs(Number(skill.bodyH) * Number(skill.displayScale) - Number(idle.bodyH)) < 1.5, `${ally}: skill body = idle body`);
  }
  assert(!/powerUp \? "power"/.test(parts) && /className=\{`u3f10-abs \$\{acting \? "" : "is-hidden"\}`\}/.test(parts), "exactly one sprite per companion (the skill only while acting)");
  // 12 · support caption, wrong-answer order, no barrier-break SFX
  assert(unit3Floor10SupportCaption("kapp") === "카프가 공격을 지원한다!" && unit3Floor10SupportCaption("kaiden") === "카이든이 공격을 지원한다!" && unit3Floor10SupportCaption("aron") === "아론이 공격을 지원한다!", "support caption (가 / 이)");
  const wrongBranch = screen.slice(screen.indexOf("const hit = resolveFloor10Defense(phase, plan, null);"), screen.indexOf("commitBattle(finishFloor10Turn(battleRef.current, plan));"));
  assert(wrongBranch.indexOf("bossAttack(plan, hit)") > 0 && wrongBranch.indexOf("bossAttack(plan, hit)") < wrongBranch.indexOf("allyAttack(plan)"), "wrong: the boss attacks first, then one companion");
  assert(!/sfx\("barrierBreak"/.test(screen) && !/sfx\("impact"/.test(screen), "no barrier-break / impact SFX on a block");
  // 13 · direction defence: the plan is fixed before the choice; each step applies once
  const s0 = createFloor10Battle({ hp: 70, maxHp: 70 });
  const plan = planFloor10Turn(s0, true, seededRandom(21));
  const frozen = JSON.stringify(plan);
  ["left", "up", "right"].forEach((d) => resolveFloor10Defense(1, plan, d as "left"));
  assert(JSON.stringify(plan) === frozen, "the choice never changes the attack");
  const hit = resolveFloor10Defense(1, plan, plan.attack.direction === "left" ? "right" : "left");
  let st = applyPlayerDamage(s0, `${plan.turnId}:boss`, hit.damage);
  st = applyPlayerDamage(st, `${plan.turnId}:boss`, hit.damage);
  assert(st.hp === 70 - hit.damage, "the boss attack applies once");
  st = applyBossDamage(applyBossDamage(st, `${plan.turnId}:ally`, 50), `${plan.turnId}:ally`, 50);
  const done = finishFloor10Turn(finishFloor10Turn(st, plan), plan);
  assert(done.answeredInPhase === 1 && st.bossHp === FLOOR10_CONFIG.bossHp.p1 - 50, "one question counted once, one companion hit");
  assert(/waitUi<GuardDirection>\("guard"\)/.test(screen) && /guardLock\.current/.test(screen), "the choice waits for 다음 (no timer), confirmed once");
  assert(UNIT3_FLOOR10_TEXTS.guardPrompt === "방어막을 펼쳤다. 어디를 막을까?", "the guard prompt");
  // 14 · 18 · 21 · 23 · 24 · removed overlays / sounds
  assert(!/FLOOR10_FLASHBACKS\.records/.test(screen) && !/memory: \{ src/.test(screen), "no overlay PNG with 「…아파…」 or the P3 memory lines");
  assert(!/sfx\("lullaby"/.test(screen), "no new sound with 「아이가 기다릴 텐데…」");
  assert(!/u3f10-white-dark/.test(src("game/chapter3/floor10/Floor10WhiteSpace.tsx")), "no purple overlay with 「빠져나갈 수가…」");
  assert(!/sfx\("nameRise", \{ level: 0\.4 \}\)/.test(screen) && /setBgmLevel\(FLOOR10_TIMING\.hopeSwell\.level/.test(screen) && FLOOR10_TIMING.hopeSwell.level <= 1, "소망의 빛: the BGM swells (capped), no SFX");
  assert(UNIT3_FLOOR10_SEGMENT_STEPS.p3m9.some((s) => "text" in s && s.text === "당신은 헤어진 가족을 그리워하던 사람들의 모습을 떠올렸다."), "the last memory line");
  // 15 · 16 · 17 · 19 · 22 · white space timings
  const W = FLOOR10_TIMING.white;
  assert(W.p2EndWhiteMs === 3200 && W.mapFadeMs === 2800 && W.trappedLightMs === 3000 && W.partyDelayMs === 2000, "white fades ×2, companions 2 s after the map");
  const many = W.manySouls.zoomMs + W.manySouls.exclaimMs + W.manySouls.silenceMs + W.manySouls.groups * W.manySouls.groupMs + W.manySouls.settleMs + 1800;
  assert(many >= 3 * 6400 * 0.9, `the many-souls reveal ≈ 3 × hotfix 1 (${many} ms)`);
  // 25 · revive texts, no invented lines
  assert(UNIT3_FLOOR10_TEXTS.reviveEyes === "눈이 점점 감긴다..." && UNIT3_FLOOR10_TEXTS.reviveUp === "동료의 도움을 받아, 당신은 다시 일어섰다!", "revive texts");
  // hotfix 3 supplied the six lines (checked in chapter3Phase11Hotfix3Checks); still no voice files for them
  assert(Object.values(UNIT3_FLOOR10_REVIVE_LINES).every((line) => !line.voice), "revive lines carry no invented voice");
  assert(/waitUi<void>\("reviveClick"\)/.test(screen) && /reviveLock\.current/.test(screen), "the revive waits for one click (no double)");
  // 29 · teleport SFX after the lines · 30 · thank-you screen · 31 · world click
  assert(ending.indexOf('await say("hq3");') < ending.indexOf("startWarpCharge("), "the teleport SFX after every line");
  assert(FLOOR10_TIMING.thanks.holdMs === 10000 && (ending.match(/await thanks\(\);/g) ?? []).length === 2 && /thanksShown\.current/.test(ending), "the thank-you screen after A/B/C credits and D's world lines, once");
  assert(/u3f10-world-click/.test(ending) && /clickReadyAt/.test(ending), "the whole screen advances the world lines (debounced)");
  // 32 · 35 · 36 · 37 · credits / epilogue
  const C = FLOOR10_ENDING_LAYOUT.credits;
  assert(C.textW / 1920 >= 0.25 && C.textW / 1920 <= 0.3 && C.box.left >= C.textW && Math.abs(C.box.width / C.box.height - 16 / 9) < 0.02, "credits left 25–30 %, the map box 16:9 on the right");
  assert(C.museum.extras.length > 3 && C.military.extras.every((e) => !e.flip && e.x < C.military.lead.x) /* hotfix 4: the sheet faces right already */ && C.classroom.lead.x > Math.max(...C.classroom.extras.map((e) => e.x)), "more visitors; cadets face 해성; 정훈 right of the students");
  const E = FLOOR10_ENDING_LAYOUT.epilogue;
  assert(Math.abs(E.office.kapp.h / 350 - 2 / 3) < 0.02 && Math.abs(E.office.aron.h / 340 - 2 / 3) < 0.02 && E.office.aron.x < E.office.kapp.x, "office: 2/3 size, 아론 left of 카프");
  assert(Math.abs(E.cinema.h / 300 - 2 / 3) < 0.02 && !/u3f10-ticket/.test(ending), "cinema: 2/3 size, no ticket drawing");
  assert(Math.abs(E.hq.deneb.h / 330 - 1 / 3) < 0.04 && E.hq.kaiden.from < E.hq.deneb.x, "HQ: ≈ 1/3 size, 카이든 from the left");
  assert(/walkFront\("kaiden"/.test(ending), "카이든 walks in with his travel standing");
  // 34 · one skip button
  assert(/u3f10-owns-skip/.test(ending) && /u3f10-owns-skip/.test(screen), "one skip button per scene");
}
