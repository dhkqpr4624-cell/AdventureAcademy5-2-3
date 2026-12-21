import { readFileSync } from "node:fs";
import { FLOOR10_CONFIG, FLOOR10_TIMING } from "./game/chapter3/floor10/floor10Config";
import { FLOOR10_FORMATION, FLOOR10_FORMATION_ORDER, FLOOR10_FIELD } from "./game/chapter3/floor10/floor10Layout";
import { FLOOR10_SHEETS } from "./game/chapter3/floor10/floor10Sheets.generated";
import { FLOOR10_SFX } from "./game/chapter3/floor10/floor10Assets";
import { FLOOR10_ENDING_LAYOUT } from "./game/chapter3/floor10/floor10EndingLayout";
import { FLOOR10_ALLIES, advanceFinalAttack } from "./game/chapter3/floor10/floor10Battle";
import {
  UNIT3_FLOOR10_CREDITS, UNIT3_FLOOR10_CREDIT_MAP_ITEMS, UNIT3_FLOOR10_DEPART_CHECKPOINT, UNIT3_FLOOR10_SEGMENT_STEPS, UNIT3_FLOOR10_SUBTITLES,
  UNIT3_FLOOR10_EXPRESSION_FALLBACKS, createUnit3Floor10OfferStory,
} from "./data/chapter3/floor10Stories";

/**
 * Phase 11 hotfix 1 checks: the turn / shatter / beam-cut timings live in one config, the formation has two depth
 * rows, P1 uses its own idle, the offer's ② accepts nothing, no barrier-break SFX on Floor 10, the supplied SFX are
 * mapped (unprocessed), the 소망 gauge empties from the real score, Theo's skill is not enlarged, no stage
 * direction text reaches the dialogue, the credits keep their order and per-map assignment.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase11Hotfix1Checks] ${message}`);
}
const src = (path: string) => readFileSync(`${process.cwd()}/src/${path}`, "utf8");

export function runChapter3Phase11Hotfix1Checks() {
  const T = FLOOR10_TIMING;
  // turn timeline (one config)
  assert(T.turn.playerToAlly === 1500 && T.turn.barrierHold === 2500, "player → companion 1.5 s, barrier tension 2.5 s");
  // shatter: crack → 2 s glow → break
  assert(T.shatter.glow === 2 && T.shatter.crackGrow > 0 && T.shatter.breakDuration > 0, "shatter: the glow rises 2 s between the crack and the break");
  // beam cut: out 0.15 / hold 1.5 / back 0.3–0.5
  assert(T.beamCut.out === 0.15 && T.beamCut.hold === 1.5 && T.beamCut.back >= 0.3 && T.beamCut.back <= 0.5, "beam cut 0.15 / 1.5 / 0.3–0.5 s");

  // formation: two rows, different heights, order kept, perspective scale
  const rows = FLOOR10_FORMATION_ORDER.map((ally) => FLOOR10_FORMATION[ally]);
  const back = rows.filter((r) => r.row === "back"); const front = rows.filter((r) => r.row === "front");
  assert(back.length === 3 && front.length === 3, "three in the back row, three in the front row");
  assert(Math.max(...back.map((r) => r.feetY)) < Math.min(...front.map((r) => r.feetY)), "the back row stands higher on the ground");
  assert(Math.max(...back.map((r) => r.scale)) < Math.min(...front.map((r) => r.scale)), "the back row is smaller (perspective)");
  const xs = (["theo", "aron", "kapp", "deneb", "kaiden", "luna"] as const).map((a) => FLOOR10_FORMATION[a].x);
  assert(xs.every((x, i) => i === 0 || x > xs[i - 1]), "left-to-right order kept: 테오 · 아론 · 카프 · 데네브 · 카이든 · 루나");
  assert(Math.max(...rows.map((r) => r.feetY)) <= 1030, "feet on the ground, heads in view (not pushed to the screen bottom)");
  assert(FLOOR10_FIELD.ground.scale > 1, "the new ground covers the full width (no side gaps)");

  // P1 idle is its own sheet; P2 / P3 share the clawed idle
  assert(FLOOR10_SHEETS["boss/hooded-idle"] && FLOOR10_SHEETS["boss/hooded-idle"].pages.every((p) => p.src.includes("hooded")), "P1 has its own idle sheet");
  const screen = src("game/chapter3/floor10/Unit3Floor10Screen.tsx");
  assert(/lookForPhase = \(phase: Floor10Phase\): BossLook => \(phase === 1 \? "hooded" : "clawed"\)/.test(screen), "P1 → hooded, P2 / P3 → clawed");

  // no barrier-break SFX on Floor 10 (file kept)
  assert(!/sfx\("barrierBreak"/.test(screen), "Floor 10 never plays the barrier-break SFX");
  assert(FLOOR10_SFX.barrierBreak.url.endsWith("barrier-break.mp3"), "the barrier-break file itself is kept");
  // barrier wired: start → loop → impact
  assert(/barrier: "start"/.test(screen) && /patch\(\{ barrier: "loop" \}\)/.test(screen) && /barrierImpact\(/.test(screen), "barrier start → loop → impact wired");

  // supplied SFX mapped (unprocessed files)
  const mapped: [keyof typeof FLOOR10_SFX, string][] = [["claw", "boss-claw.wav"], ["debrisImpact", "boss-debris-impact.wav"], ["beamSweep", "boss-beam-sweep.mp3"], ["beamBurst", "boss-beam-burst.wav"], ["hopeBeamStart", "hope-beam-start.mp3"]];
  for (const [id, file] of mapped) {
    assert(FLOOR10_SFX[id].url.endsWith(file), `${id} → ${file}`);
    assert(new RegExp(`sfx\\("${id}"`).test(screen), `${id} is played`);
  }
  for (const old of ["clawSweep", "burstChain", "blueBeamStart"]) assert(!(old in FLOOR10_SFX), `${old} replaced (no duplicate)`);

  // final gauge: shows the real score falling to 0
  assert(/gaugeValue = Math\.max\(0, Math\.round\(hopeScore \* \(1 - finalProgress\)\)\)/.test(screen), "gauge = 소망 × (1 − progress): starts at the score, ends at 0");
  let p = 0; let t = 0;
  while (p < 1 && t < 30) { t += 0.05; p = advanceFinalAttack(p, t, 0.05, { holding: true, taps: 0 }); }
  assert(t >= FLOOR10_CONFIG.finalAttack.minSeconds && t <= FLOOR10_CONFIG.finalAttack.maxSeconds, `holding empties the gauge in 6–8 s (${t.toFixed(2)})`);

  // Theo's skill: same pixel density as the idle (no enlargement)
  // (hotfix 2 supersedes: the skill sheet is scaled to the idle body — see chapter3Phase11Hotfix2Checks)
  void FLOOR10_ALLIES;
  const parts = src("game/chapter3/floor10/Floor10Parts.tsx");
  assert(/playKey=/.test(parts) && !/key=\{`?\$\{?action/.test(parts), "Idle / Skill sprites stay mounted (no remount → no flicker)");

  // offer ② accepts nothing; ① accepts and departs
  const offer = JSON.stringify(createUnit3Floor10OfferStory(40));
  assert(offer.includes(UNIT3_FLOOR10_DEPART_CHECKPOINT) && !offer.includes("quest-accepted"), "only ① reaches a checkpoint (accept + depart)");
  const camp = src("screens/Chapter3BaseCamp/Chapter3BaseCampScreen.tsx");
  assert(!camp.includes("UNIT3_FLOOR10_QUEST_ACCEPTED_CHECKPOINT"), "② no longer accepts the quest");

  // dialogue: no stage directions, known expressions only
  const steps = Object.values(UNIT3_FLOOR10_SEGMENT_STEPS).flat();
  for (const step of steps) {
    const text = (step as { text?: string }).text ?? "";
    assert(!/(효과음|SFX|VFX|BGM|연출|카메라|\[|\])/.test(text), `no stage direction in a line: ${text}`);
  }
  assert(Object.keys(UNIT3_FLOOR10_EXPRESSION_FALLBACKS).length >= 5, "expressions without an image fall back explicitly");
  // subtitles: the script's lines only
  assert(UNIT3_FLOOR10_SUBTITLES.introRight.length === 2 && UNIT3_FLOOR10_SUBTITLES.introLeft.length === 2 && UNIT3_FLOOR10_SUBTITLES.introFull.length === 1, "intro subtitles 2 + 2 + 1");

  // credits: order + per-map assignment + per-item hold
  assert(UNIT3_FLOOR10_CREDITS.map((c) => c.id).join() === Object.values(UNIT3_FLOOR10_CREDIT_MAP_ITEMS).flat().join(), "credit order = museum → classroom → military assignment");
  assert(UNIT3_FLOOR10_CREDITS.every((c) => c.holdMs >= 3000 && c.holdMs <= 6000), "each credit holds 3–6 s");
  const C = FLOOR10_ENDING_LAYOUT.credits;
  assert(C.fadeIn === 800 && C.fadeOut === 800 && C.gap === 300 && C.titleMs === 4000 && C.protagonistMs === 5000, "credit fade 0.8 / gap 0.3, title 4 s, 주인공 5 s");
  assert(C.classroom.extras.length >= 3 && C.classroom.extras.length <= 4 && C.military.extras.length >= 3 && C.military.extras.length <= 4, "3–4 students, 3–4 cadets");
}
