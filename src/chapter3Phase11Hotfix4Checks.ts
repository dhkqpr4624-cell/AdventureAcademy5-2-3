import { readFileSync } from "node:fs";
import { FLOOR_QUESTION_POOLS, UNIT3_LEGACY_INTERIM_QUESTION_IDS } from "./data/floorQuestionPools";
import { UNIT3_QUESTION_BANKS } from "./data/chapter3/unit3QuestionBank.generated";
import { UNIT3_FLOOR10_QUESTIONS, drawUnit3Floor10Questions } from "./data/chapter3/floor10Questions";
import { drawUnit3Floor4Questions } from "./data/chapter3/floor4Questions";
import { drawUnit3Floor7Questions } from "./data/chapter3/floor7Questions";
import { UNIT3_FLOOR10_SEGMENT_STEPS } from "./data/chapter3/floor10Stories";
import { gradeQuestion } from "./game/question/questionGrading";
import { shuffleQuestionOptions } from "./game/question/questionPresentation";
import { allocateDungeonRunQuestions } from "./game/dungeon/dungeonRunQuestionAllocator";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { createSeededRandom } from "./game/dungeon/generation/seededRandom";
import { prepareFloorDungeonMap } from "./screens/DungeonScreen/DungeonScreen";
import { HOPE_MAX_TOTAL, HOPE_TARGET_QUESTIONS } from "./game/hope/hopeSystem";
import { getUnit3DistinctCorrectCount, unit3CorrectFlag } from "./game/chapter3/unit3Achievements";
import { FLOOR10_CONFIG, FLOOR10_TOTAL_QUESTIONS } from "./game/chapter3/floor10/floor10Config";
import { FLOOR10_ENDING_LAYOUT } from "./game/chapter3/floor10/floor10EndingLayout";
import { BGM_LOUDNESS_TRIM, BGM_URLS } from "./game/audioBgm";
import type { FloorId } from "./game/floor/floorTypes";
import type { Question } from "./types/question";

/**
 * Phase 11 hotfix 4: the supplied Unit 3 question banks (import, per-floor isolation, unbiased per-attempt
 * selection, Floor 10 combined pool, grading that ignores spacing / punctuation / symbols, old saves), and the
 * ending polish (ending-map layers, white-space crowd, seamless white-space loop, cadets, office feet, Deneb's
 * smile in epilogue 3, HQ scales / walk-in / farewell in frame).
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase11Hotfix4Checks] ${message}`);
}
const src = (path: string) => readFileSync(`${process.cwd()}/src/${path}`, "utf8");
const FLOORS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const SUPPLIED: Record<number, number> = { 1: 15, 2: 16, 3: 17, 4: 19, 5: 21, 6: 16, 7: 18, 8: 20, 9: 21 };

export function runChapter3Phase11Hotfix4Checks() {
  /* ---------------- 9.1 import */
  const all: Question[] = [];
  for (const n of FLOORS) {
    const floorId = `unit3-floor-${n}`;
    const bank = UNIT3_QUESTION_BANKS[floorId];
    assert(bank.length === SUPPLIED[n], `floor ${n}: all ${SUPPLIED[n]} supplied questions imported`);
    assert((FLOOR_QUESTION_POOLS as Record<string, readonly Question[]>)[floorId] === bank, `floor ${n}: the pool is the floor's own bank`);
    bank.forEach((q, i) => {
      assert(q.id === `u3f${n}-q${String(i + 1).padStart(2, "0")}` && q.lessonId === floorId && q.tags?.includes(floorId), `${q.id}: stable id + floor metadata`);
      assert(q.prompt.trim().length > 0, `${q.id}: prompt`);
      if (q.type === "multipleChoice") assert(q.options.length === 4 && q.options.includes(q.correctAnswer) && new Set(q.options).size === 4, `${q.id}: 4 distinct options, answer among them`);
      if (q.type === "multipleSelect") assert(q.options.length === 4 && q.correctAnswers.length >= 2 && q.correctAnswers.every((a) => q.options.includes(a)), `${q.id}: select-all answers among the options`);
      if (q.type === "trueFalse") assert(q.prompt.startsWith("(OX) "), `${q.id}: OX prompt format`);
      if (q.type === "shortAnswer") assert(q.acceptedAnswers.length >= 1 && q.acceptedAnswers.every((a) => a.trim() && !/정답\s*인정/.test(a)), `${q.id}: accepted answers parsed`);
    });
    all.push(...bank);
  }
  assert(new Set(all.map((q) => q.id)).size === all.length && all.length === 163, "163 questions, unique ids");
  // spot checks against the supplied text
  const byId = new Map(all.map((q) => [q.id, q]));
  const q = (id: string) => byId.get(id)!;
  assert(q("u3f1-q01").type === "multipleChoice" && (q("u3f1-q01") as { correctAnswer: string }).correctAnswer === "을사늑약", "1층 1번 정답 ② 을사늑약");
  assert(q("u3f2-q11").type === "multipleSelect" && (q("u3f2-q11") as { correctAnswers: string[] }).correctAnswers.join("|") === "학교 세우기|국채 보상 운동|신문 펴내기", "2층 11번 정답 ①②④");
  assert(q("u3f4-q19").type === "trueFalse" && (q("u3f4-q19") as { correctAnswer: boolean }).correctAnswer === false, "4층 19번 [O/X] → X");
  assert(JSON.stringify((q("u3f7-q08") as { acceptedAnswers: string[] }).acceptedAnswers) === JSON.stringify(["미, 소련", "미군, 소련군", "미군 소련군", "미 소련"]), "7층 8번 정답 인정 forms");
  assert(q("u3f1-q15").prompt.includes("\nㄱ. 을사늑약이 맺어짐") && (q("u3f1-q15") as { correctAnswer: string }).correctAnswer === "ㄱ-ㄴ-ㄷ-ㄹ", "ordering question keeps its ㄱ–ㄹ lines");

  /* ---------------- grading: spacing / punctuation / symbols never matter */
  const short = (id: string, answer: string) => gradeQuestion(q(id), answer);
  assert(short("u3f7-q11", "건국, 준비 위원회") && short("u3f7-q11", "건국준비위원회") && short("u3f7-q11", "건국·준비.위원회"), "「건국, 준비 위원회」 accepted");
  assert(short("u3f4-q01", "3·1") && short("u3f4-q01", "3ㆍ1") && short("u3f4-q01", "3, 1") && short("u3f4-q01", "31") && short("u3f4-q01", "3·1 운동") && !short("u3f4-q01", "13"), "3·1 forms");
  assert(short("u3f7-q08", "미군 소련군") && short("u3f7-q08", "미,소련") && !short("u3f7-q08", "소련, 미"), "ordered two-blank answer");
  assert(short("u3f4-q07", "1919") && short("u3f4-q07", "1919년") && !short("u3f4-q07", "1920"), "정답 인정 form");
  assert(!short("u3f1-q09", "군") && short("u3f1-q09", " 군대 "), "no partial answers");

  /* ---------------- 9.4 choice order: answer stays mapped by value */
  for (const item of all) {
    if (item.type !== "multipleChoice" && item.type !== "multipleSelect") continue;
    const shown = shuffleQuestionOptions(item, `check-${item.id}`);
    assert(shown.length === item.options.length && item.options.every((o) => shown.includes(o)), `${item.id}: shuffled options keep every option`);
    if (item.type === "multipleChoice") assert(gradeQuestion(item, shown[shown.indexOf(item.correctAnswer)]), `${item.id}: the shown correct option grades correct`);
  }

  /* ---------------- 9.2 per-floor random selection (3D floors) */
  const dungeonFloors = [1, 2, 3, 5, 6, 8, 9];
  for (const n of dungeonFloors) {
    const floorId = `unit3-floor-${n}` as FloorId;
    const bankIds = new Set(UNIT3_QUESTION_BANKS[floorId].map((item) => item.id));
    const signatures = new Set<string>();
    for (let i = 0; i < 12; i += 1) {
      const run = createDungeonRun(floorId, `${floorId}-hf4-check-${i}`);
      const map = prepareFloorDungeonMap(run.map, floorId, run.seed);
      const a1 = allocateDungeonRunQuestions(map, run.seed, floorId);
      const a2 = allocateDungeonRunQuestions(map, run.seed, floorId);
      assert(JSON.stringify(a1) === JSON.stringify(a2), `floor ${n}: the same attempt seed rebuilds the same questions (reload / 이어하기)`);
      const flat = Object.values(a1).flat();
      assert(flat.every((item) => bankIds.has(item.id)), `floor ${n}: only its own bank`);
      const required = map.rooms.filter((room) => room.isRequired && a1[room.id]).flatMap((room) => a1[room.id]);
      assert(new Set(required.map((item) => item.id)).size === required.length, `floor ${n}: required rooms never repeat a question`);
      if (flat.length <= bankIds.size) assert(new Set(flat.map((item) => item.id)).size === flat.length, `floor ${n}: no question twice in one attempt`);
      Object.values(a1).forEach((list) => assert(new Set(list.map((item) => item.id)).size === list.length, `floor ${n}: no question twice in one room`));
      signatures.add(flat.map((item) => item.id).join());
    }
    assert(signatures.size >= 10, `floor ${n}: new attempts draw different selections`);
  }
  // unbiased: every question of a floor gets drawn over many attempts, roughly evenly
  {
    const floorId = "unit3-floor-1" as FloorId;
    const counts = new Map<string, number>();
    for (let i = 0; i < 300; i += 1) {
      const run = createDungeonRun(floorId, `${floorId}-hf4-bias-${i}`);
      const map = prepareFloorDungeonMap(run.map, floorId, run.seed);
      Object.values(allocateDungeonRunQuestions(map, run.seed, floorId)).flat().forEach((item) => counts.set(item.id, (counts.get(item.id) ?? 0) + 1));
    }
    const values = [...counts.values()];
    assert(counts.size === 15 && Math.min(...values) > Math.max(...values) * 0.55, `floor 1: every question drawn, no strong bias (${Math.min(...values)}–${Math.max(...values)})`);
  }
  // special screens keep their counts (Floor 4: 12, Floor 7: 10), from their own banks
  const r = createSeededRandom("hf4-special").next;
  const f4 = drawUnit3Floor4Questions(12, r);
  const f7 = drawUnit3Floor7Questions(10, r);
  assert(f4.length === 12 && new Set(f4.map((x) => x.id)).size === 12 && f4.every((x) => x.id.startsWith("u3f4-")), "floor 4: 12 different floor-4 questions");
  assert(f7.length === 10 && new Set(f7.map((x) => x.id)).size === 10 && f7.every((x) => x.id.startsWith("u3f7-")), "floor 7: 10 different floor-7 questions");

  /* ---------------- 9.3 Floor 10 */
  assert(UNIT3_FLOOR10_QUESTIONS.length === 163 && FLOOR10_TOTAL_QUESTIONS === 25 && FLOOR10_CONFIG.questions.p1 === 6 && FLOOR10_CONFIG.questions.p2 === 7 && FLOOR10_CONFIG.questions.p3 === 12, "floor 10: 163-question pool, 6 / 7 / 12 unchanged");
  const floorHits = new Set<string>();
  for (let i = 0; i < 40; i += 1) {
    const draw = drawUnit3Floor10Questions(FLOOR10_TOTAL_QUESTIONS, createSeededRandom(`hf4-f10-${i}`).next);
    assert(draw.length === 25 && new Set(draw.map((x) => x.id)).size === 25, "floor 10: 25 different questions across the three phases");
    draw.forEach((x) => floorHits.add(x.lessonId));
  }
  assert(floorHits.size === 9, "floor 10: questions of all nine floors appear");
  // final release hotfix: the list may also come back from a Phase 3 checkpoint (same ids) — still state, drawn once
  assert(/useState<Question\[\]>\(\(\) => \(checkpointRef\.current && checkpointQuestions\(checkpointRef\.current\)\) \|\| drawUnit3Floor10Questions\(FLOOR10_TOTAL_QUESTIONS\)\)/.test(src("game/chapter3/floor10/Unit3Floor10Screen.tsx")), "floor 10: drawn once per attempt (state), not per render / phase");

  /* ---------------- 9.5 save / hope */
  assert(HOPE_MAX_TOTAL === 90 && Object.values(HOPE_TARGET_QUESTIONS).every((value) => value === 10 || value === 12), "소망 max 90 and per-floor targets unchanged");
  assert([...UNIT3_LEGACY_INTERIM_QUESTION_IDS].every((id) => !id.startsWith("u3f")), "legacy interim ids are the old pool");
  const legacyId = [...UNIT3_LEGACY_INTERIM_QUESTION_IDS][0];
  const oldSave = { firstObjectiveEventSeen: { [unit3CorrectFlag("unit3-floor-3", legacyId)]: true, [unit3CorrectFlag("unit3-floor-3", "u3f3-q01")]: true, [unit3CorrectFlag("unit3-floor-2", "u3f3-q02")]: true } };
  assert(getUnit3DistinctCorrectCount(oldSave, "unit3-floor-3") === 2, "old correct records keep counting; other floors' ids never do");

  /* ---------------- 1–8 ending polish */
  const ending = src("game/chapter3/floor10/Floor10Ending.tsx");
  const mapPart = ending.slice(ending.indexOf('{part === "map" && ('), ending.indexOf('{part === "credits" && (ending === "A"'));
  const order = ["final.mid", "final.foreground", "final.ground", "souls.slice", "u3f10-teleport"].map((k) => mapPart.indexOf(k));
  assert(order.every((i, k) => i > 0 && (k === 0 || i > order[k - 1])), "ending map: mid · foreground · ground · people");
  const white = src("game/chapter3/floor10/Floor10WhiteSpace.tsx");
  const css = src("game/chapter3/floor10/unit3Floor10.css");
  assert(/key=\{`crowd-\$\{c\.id\}`\}/.test(white) && !/key=\{i\} className="u3f10-white-member is-crowd"/.test(white), "white space: stable crowd keys");
  assert(/\.u3f10-white\.is-unstable \.u3f10-crowd-body \{ animation: u3f10-flicker/.test(css) && !/is-unstable \.u3f10-white-member\.is-crowd/.test(css), "white space: the flicker never replaces the fade-in");
  assert(BGM_URLS["unit3-boss3-white"].endsWith("unit3-boss-phase3-white-loop.wav") && BGM_LOUDNESS_TRIM["unit3-boss3-white"] === BGM_LOUDNESS_TRIM["unit3-boss3"] && FLOOR10_CONFIG.bgm.whiteSpaceTrack === "unit3-boss3-white", "white space: the seamless loop asset, same trim");
  const wav = readFileSync(`${process.cwd()}/public/assets/audio/bgm/unit3-boss-phase3-white-loop.wav`);
  const frames = wav.readUInt32LE(40) / 4;
  assert(wav.readUInt32LE(24) === 48000 && Math.abs(frames / 48000 - 9.2735) < 0.001, "white-space loop: 48 kHz, 9.2735 s");
  const C = FLOOR10_ENDING_LAYOUT.credits.military;
  assert(C.extras.every((e) => !e.flip && e.x < C.lead.x), "military: cadets (left) face 해성 (right)");
  const E = FLOOR10_ENDING_LAYOUT.epilogue;
  assert(E.office.kapp.feetY === 937 && E.office.aron.feetY === 937 && E.office.kapp.h === 233 && E.office.aron.h === 227, "office: feet on the golden edge, sizes unchanged");
  const epi3 = (["epi3a", "epi3b", "epi3c", "epi3d", "epi3e"] as const).flatMap((k) => UNIT3_FLOOR10_SEGMENT_STEPS[k]);
  const denebLines = epi3.filter((step) => step.type === "dialogue" && step.speakerId === "deneb");
  assert(denebLines.length === 12 && denebLines.every((step) => step.type === "dialogue" && step.expression === "smile"), "epilogue 3: every 데네브 line smiles");
  assert(UNIT3_FLOOR10_SEGMENT_STEPS.epi2a.some((step) => step.type === "dialogue" && step.expression === "default"), "other scenes keep their expressions");
  const H = E.hq;
  assert(Math.abs(H.camGate.zoom - 1.92) < 1e-9 && Math.abs(H.camDeneb.zoom - 1.92) < 1e-9, "HQ zoom unchanged");
  const half = 960 / H.camGate.zoom;
  const xs = [...Object.values(H.gate), H.deneb.x, H.kaiden.x].sort((a, b) => a - b);
  assert(xs.every((x) => x - 45 > H.camGate.x - half && x + 45 < H.camGate.x + half), "HQ: the whole group inside the frame");
  assert(xs.slice(1).every((x, i) => x - xs[i] >= 75 && x - xs[i] <= 115), "HQ: one group, even spacing, no big gap");
  assert(Object.values(H.gateFrom).every((x) => x + 40 < H.camDeneb.x - 960 / H.camDeneb.zoom), "HQ: the four start outside the first frame");
  assert(Object.values(H.gateVisibleH).every((h) => h >= 100 && h <= 118), "HQ: the four close to 데네브 118 / 카이든 122");
  const hq = ending.slice(ending.indexOf("const playEpiHq"), ending.indexOf("const playEpiWorld"));
  assert(hq.indexOf('await say("epi3e")') < hq.indexOf('walkFront("deneb", H.exitX') && !/turnX/.test(hq), "HQ: farewell said in place, departure after it");
}
