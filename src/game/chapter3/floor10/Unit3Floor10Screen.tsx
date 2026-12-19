import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ScreenId } from "../../../app/routes";
import { StoryPlayer } from "../../story/StoryPlayer";
import { QuestionScreen } from "../../../screens/QuestionScreen/QuestionScreen";
import { CombatDialoguePanel } from "../../../components/combat/CombatDialoguePanel";
import { PlayerStatusBar } from "../../../components/PlayerStatusBar";
import { ItemIcon } from "../../../components/ItemIcon";
import { PlayerDefeatedOverlay } from "../../../components/PlayerDefeatedOverlay";
import type { PlayerState } from "../../player/playerState";
import type { Question } from "../../../types/question";
import type { StorySequence } from "../../../types/story";
import { fadeOutBgm, getActiveBgmId, playBgm, setBgmLevel, setBgmLoopRegion, type BgmTrackId } from "../../audioBgm";
import { playUnit3SfxFile, preloadUnit3SfxFile, stopAllChapter3Sfx, type Chapter3SfxHandle } from "../../audio/chapter3ProceduralSfx";
import { getItemDefinition } from "../../inventory/itemDefinitions";
import { getPotionHealAmount, type PotionKind } from "../../combat/potionResolver";
import { getSwordDefinitionForEquippedItem } from "../../../three/weapon/SwordViewModel";
import { INDEPENDENCE_RIFLE_HIT_VFX, POWERFUL_IMPACT_VFX, UIBYEONG_HWANDO_SLASH_VFX } from "../../combat/attackVfxDefinitions";
import { drawUnit3Floor10Questions } from "../../../data/chapter3/floor10Questions";
import {
  UNIT3_FLOOR10_FINAL_SUBTITLES, UNIT3_FLOOR10_INTRO_SUBTITLES, UNIT3_FLOOR10_REVIVE_SUBTITLES, UNIT3_FLOOR10_TEXTS, UNIT3_FLOOR10_WHITE_CHOICE,
  unit3Floor10Segment, type Floor10Subtitle, type Unit3Floor10SegmentKey,
} from "../../../data/chapter3/floor10Stories";
import { FLOOR10_CONFIG, FLOOR10_TOTAL_QUESTIONS, type Floor10Phase } from "./floor10Config";
import {
  advanceFinalAttack, applyBossDamage, applyPlayerDamage, checkFloor10Survival, createFloor10Battle, dueFloor10Event, finishFloor10Turn, floor10EndingForHope, healFloor10,
  isPhaseFinished, markFloor10Event, markFloor10GameOver, planFloor10Turn, reviveFloor10, startFloor10Phase,
  type AllyId, type Floor10BattleState, type Floor10Ending, type TurnPlan,
} from "./floor10Battle";
import {
  FLOOR10_MAPS, FLOOR10_SFX, FLOOR10_SCENE_IMAGES, FLOOR10_STANDINGS, FLOOR10_VOICES, SKILL_SFX, partyHitSheet, partyStandingSrc, type Floor10SfxId,
} from "./floor10Assets";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";
import { frame1, type Floor10Sheet } from "./floor10Types";
import { BossFigure, FORMATION_X, FxSprite, MapImg, PartyFormation, Person, stageStanding, type BossLook, type BossPlacement, type Fx, type PartyAction } from "./Floor10Parts";
import { captureFloor10Stage, preloadFloor10Images } from "./screenCapture";
import { runScreenShatter, type ShatterHandle } from "./screenShatter";
import { Floor10WhiteSpace, type WhiteSpaceView, WHITE_SPACE_INITIAL } from "./Floor10WhiteSpace";
import { Floor10Ending as Floor10EndingScene } from "./Floor10Ending";
import "./unit3Floor10.css";

/**
 * Phase 11 · Unit 3 Floor 10 — 최종 결전, the whole floor in one screen (no 3D dungeon, no minimap, no player standing):
 *
 *   encounter (Final event map) → look up at the sky → the giant boss through the fog → Screen Shatter →
 *   boss intro cinematic (subtitles only) → the formation rises → battle P1 (6) → awakening → P2 (7) →
 *   white space → 소망의 빛 → P3 (12) → final attack → ending A–D → credits (→ D: special epilogue) → title.
 *
 * Battle turn (one question): quiz → answer → explanation → [correct: weapon 50 → companion 50 | wrong: hit on the
 * player → boosted companion 100] → boss counter (auto defence) → survival check (revive ≤ 2 / game over) → next.
 * The rules are floor10Battle.ts (pure); this screen plays each step once and applies its damage on the hit frame.
 * Events fire at the configured counts after the turn is fully resolved. Nothing is saved during an attempt:
 * HP / potions / revives are local; a clear reports only the ending (App records it on the pre-attempt state).
 *
 * Every cue runs in a cancellable "section" (timers / stories / waits are rejected on cancel), so a skip never
 * leaves a timer, a loop sound or a VFX behind.
 */
export type Floor10DebugStart = "encounter" | "p1" | "p2" | "white" | "p3" | "final" | "endingA" | "endingB" | "endingC" | "endingD" | "epilogue";

export type Unit3Floor10ScreenProps = {
  playerName: string;
  playerStatus: PlayerState;
  /** potions at the attempt start (attempt-local copies are used) */
  potions: { small: number; medium: number };
  equippedWeaponId: string | null;
  /** the 소망 total snapshotted when this Floor 10 entry started */
  hopeScore: number;
  debugStart?: Floor10DebugStart;
  onNavigate: (screen: ScreenId) => void;
  /** the ending (credits / epilogue included, or skipped) finished: record it, then go to the title */
  onCleared: (ending: Floor10Ending) => void;
  onReturnToCamp: () => void;
};

type Scene = "black" | "encounter" | "intro" | "field" | "white" | "ending";
type Ui = "none" | "command" | "items" | "question" | "gameover" | "final";
type Cam = { zoom: number; x: number; y: number; ms: number };
type View = {
  scene: Scene;
  curtain: number; curtainMs: number; whiteOut: number; whiteMs: number;
  lookUp: boolean; encounterBoss: 0 | 1 | 2;
  bossLook: BossLook; bossShown: boolean; bossOpacity: number;
  armSweep: null | { side: "left" | "right"; key: number };
  formationUp: boolean; formationMs: number;
  hud: boolean; weapon: boolean; bossBar: boolean;
  cam: Cam; introCam: Cam;
  shake: number; burst: number; redEdge: number; recoil: number; swing: number;
  hope: boolean; hopeLevel: number;
  action: PartyAction;
  fx: Fx[];
  subtitle: (Floor10Subtitle & { key: number }) | null;
  defense: null | { result: "block" | "partial" | "direct"; key: number };
  floating: null | { text: string; kind: "dmg" | "heal" | "boss"; key: number };
  white: WhiteSpaceView;
  slice: null | { key: number };
  finalBeam: "none" | "start" | "loop" | "end";
  ending: Floor10Ending | null;
};
const FIELD_CAM: Cam = { zoom: 1, x: 960, y: 540, ms: 0 };
const BOSS_PLACE: BossPlacement = { eyeX: 960, eyeY: 330, scale: 1.6 };
const ENCOUNTER_BOSS: BossPlacement = { eyeX: 960, eyeY: 250, scale: 2.1 };
const initialView = (): View => ({
  scene: "black", curtain: 1, curtainMs: 0, whiteOut: 0, whiteMs: 0,
  lookUp: false, encounterBoss: 0, bossLook: "clawed", bossShown: true, bossOpacity: 1, armSweep: null,
  formationUp: false, formationMs: 0, hud: false, weapon: false, bossBar: false,
  cam: FIELD_CAM, introCam: FIELD_CAM,
  shake: 0, burst: 0, redEdge: 0, recoil: 0, swing: 0, hope: false, hopeLevel: 0,
  action: null, fx: [], subtitle: null, defense: null, floating: null, white: WHITE_SPACE_INITIAL, slice: null, finalBeam: "none", ending: null,
});

type Section = { cancelled: boolean; timers: Set<number>; reject: Set<(error: Error) => void> };
class Cancelled extends Error {}
const POTION_ITEM: Record<PotionKind, string> = { smallPotion: "potion-small", mediumPotion: "potion-medium" };

/** the equipped weapon's own hit VFX (the same sheets the 3D dungeon uses) as a one-row sheet */
function weaponHitSheet(weaponId: string | null): Floor10Sheet {
  const vfxId = (weaponId ? getItemDefinition(weaponId)?.attackVfxId : null) ?? "fire-attack";
  const base = `${import.meta.env.BASE_URL}assets/combat/vfx/`;
  const known = [UIBYEONG_HWANDO_SLASH_VFX, INDEPENDENCE_RIFLE_HIT_VFX, POWERFUL_IMPACT_VFX].find((v) => v.id === vfxId);
  const spec = known ? { file: known.assetFile, w: known.frameWidth, h: known.frameHeight, n: known.frameCount }
    : vfxId === "ink-brush-attack" ? { file: "ink-brush-attack.png", w: 100, h: 100, n: 9 }
      : vfxId === "water-thunderbolt" ? { file: "water-blade-slash.png", w: 100, h: 100, n: 9 }
        : { file: "fire-attack.png", w: 100, h: 100, n: 8 };
  return { frameW: spec.w, frameH: spec.h, frames: spec.n, fps: 12, loop: false, pages: [{ src: `${base}${spec.file}`, cols: spec.n, rows: 1, frames: spec.n }], meta: {} };
}

export function Unit3Floor10Screen({ playerName, playerStatus, potions: startPotions, equippedWeaponId, hopeScore, debugStart, onNavigate, onCleared, onReturnToCamp }: Unit3Floor10ScreenProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ w: 1280, h: 720 });
  const [view, setView] = useState<View>(initialView);
  const viewRef = useRef(view);
  viewRef.current = view;
  const [story, setStory] = useState<{ key: string; sequence: StorySequence } | null>(null);
  const [ui, setUi] = useState<Ui>("none");
  const [skippable, setSkippable] = useState(false);
  const [attempt, setAttempt] = useState(1);
  const [battle, setBattle] = useState<Floor10BattleState>(() => createFloor10Battle({ hp: playerStatus.currentHp, maxHp: playerStatus.maxHp }));
  const battleRef = useRef(battle);
  battleRef.current = battle;
  const [potions, setPotions] = useState(startPotions);
  const potionsRef = useRef(potions);
  potionsRef.current = potions;
  const [questions, setQuestions] = useState<Question[]>(() => drawUnit3Floor10Questions(FLOOR10_TOTAL_QUESTIONS));
  const [questionKey, setQuestionKey] = useState(0);
  const [finalProgress, setFinalProgress] = useState(0);
  const sectionRef = useRef<Section | null>(null);
  const storyDone = useRef<(() => void) | null>(null);
  const uiDone = useRef<((value?: unknown) => void) | null>(null);
  const skipRef = useRef<(() => void) | null>(null);
  const unmounted = useRef(false);
  const sounds = useRef(new Set<Chapter3SfxHandle>());
  const shatter = useRef<ShatterHandle | null>(null);
  const bossClock = useRef(performance.now());
  const fxId = useRef(1);
  const keyRef = useRef(1);
  const bgmToken = useRef(0);
  const answerLock = useRef(false);
  const finalInput = useRef({ holding: false, taps: 0, progress: 0, started: 0 });
  const attemptStart = useRef({ hp: playerStatus.currentHp, potions: startPotions });
  const callbacks = useRef({ onCleared, onReturnToCamp });
  callbacks.current = { onCleared, onReturnToCamp };
  const ending = useMemo(() => floor10EndingForHope(hopeScore), [hopeScore]);
  const weaponSheet = useMemo(() => weaponHitSheet(equippedWeaponId), [equippedWeaponId]);
  const weaponTexture = useMemo(() => getSwordDefinitionForEquippedItem(equippedWeaponId).textureUrl, [equippedWeaponId]);
  const nextKey = () => (keyRef.current += 1);

  /* ------------------------------------------------------------ 16:9 viewport */
  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => setFrame({ w: element.clientWidth || 1280, h: element.clientHeight || 720 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const vw = Math.min(frame.w, (frame.h * 16) / 9);
  const viewScale = ((vw * 9) / 16) / 1080;

  /* ------------------------------------------------------------ audio */
  const sfx = useCallback((id: Floor10SfxId, options: { loop?: boolean; fadeInMs?: number; level?: number } = {}) => {
    const spec = FLOOR10_SFX[id];
    const handle = playUnit3SfxFile(spec.url, { level: options.level ?? spec.level, loop: options.loop, fadeInMs: options.fadeInMs });
    sounds.current.add(handle);
    void handle.ended.then(() => sounds.current.delete(handle));
    return handle;
  }, []);
  const stopSounds = useCallback((fadeMs = 200) => {
    sounds.current.forEach((handle) => handle.stop(fadeMs));
    sounds.current.clear();
  }, []);
  /** one BGM at a time; the same track is never restarted */
  const bgm = useCallback((id: BgmTrackId | null, fadeMs = 900, options: { level?: number; startAt?: number; loopRegion?: readonly [number, number]; fadeInMs?: number } = {}) => {
    if (id && getActiveBgmId() === id) { bgmToken.current += 1; setBgmLevel(options.level ?? 1, 600, id); return; }
    const token = (bgmToken.current += 1);
    void fadeOutBgm(fadeMs).then(() => {
      if (unmounted.current || token !== bgmToken.current || !id) return;
      playBgm(id, undefined, { loop: true, volume: 0.42, fadeInMs: options.fadeInMs ?? 1200, startAt: options.startAt, loopRegion: options.loopRegion });
      if (options.level !== undefined) setBgmLevel(options.level, 10, id);
    });
  }, []);
  useEffect(() => {
    Object.values(FLOOR10_SFX).forEach((spec) => void preloadUnit3SfxFile(spec.url));
    return () => {
      unmounted.current = true;
      sectionRef.current && (sectionRef.current.cancelled = true);
      sectionRef.current?.timers.forEach((id) => window.clearTimeout(id));
      shatter.current?.cancel();
      stopAllChapter3Sfx(150);
    };
  }, []);

  /* ------------------------------------------------------------ view helpers */
  const set = (update: (current: View) => View) => { if (!unmounted.current) setView(update); };
  const patch = (value: Partial<View>) => set((current) => ({ ...current, ...value }));
  const curtain = (value: number, ms: number) => patch({ curtain: value, curtainMs: ms });
  const bump = (key: "shake" | "burst" | "redEdge" | "recoil" | "swing") => set((current) => ({ ...current, [key]: current[key] + 1 }));
  const removeFx = (id: number) => set((current) => ({ ...current, fx: current.fx.filter((f) => f.id !== id) }));

  /* ------------------------------------------------------------ sections (skip / cancel) */
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    const id = window.setTimeout(() => { section.timers.delete(id); section.reject.delete(reject); if (section.cancelled) reject(new Cancelled()); else resolve(); }, ms);
    section.timers.add(id); section.reject.add(reject);
  });
  /** a promise that is rejected when the section is cancelled */
  const guard = <T,>(promise: Promise<T>) => new Promise<T>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    section.reject.add(reject);
    promise.then((value) => { section.reject.delete(reject); if (section.cancelled) reject(new Cancelled()); else resolve(value); }, reject);
  });
  const cancelSection = () => {
    const section = sectionRef.current;
    sectionRef.current = null;
    if (section) {
      section.cancelled = true;
      section.timers.forEach((id) => window.clearTimeout(id));
      section.reject.forEach((reject) => reject(new Cancelled()));
    }
    storyDone.current = null; uiDone.current = null; skipRef.current = null;
    shatter.current?.cancel(); shatter.current = null;
    setStory(null); setSkippable(false);
    set((current) => ({ ...current, fx: [], subtitle: null, action: null, armSweep: null, defense: null, floating: null, slice: null }));
  };
  const section = (body: () => Promise<void>, skip?: () => void) => {
    cancelSection();
    const current: Section = { cancelled: false, timers: new Set(), reject: new Set() };
    sectionRef.current = current;
    if (skip) {
      setSkippable(true);
      skipRef.current = () => { if (sectionRef.current !== current) return; cancelSection(); stopSounds(150); skip(); };
    }
    return body().then(() => { if (sectionRef.current === current) { sectionRef.current = null; setSkippable(false); skipRef.current = null; } },
      (error) => { if (!(error instanceof Cancelled)) console.error(error); });
  };
  /** a script segment; an empty one (script not loaded) is skipped */
  const say = (key: Unit3Floor10SegmentKey) => new Promise<void>((resolve, reject) => {
    const sequence = unit3Floor10Segment(key);
    const current = sectionRef.current;
    if (!current || current.cancelled) { reject(new Cancelled()); return; }
    if (!sequence) { resolve(); return; }
    current.reject.add(reject);
    storyDone.current = () => { storyDone.current = null; current.reject.delete(reject); setStory(null); if (current.cancelled) reject(new Cancelled()); else resolve(); };
    setStory({ key: `${key}-${attempt}`, sequence });
  });
  const waitUi = <T,>(mode: Ui) => new Promise<T>((resolve, reject) => {
    const current = sectionRef.current;
    if (!current || current.cancelled) { reject(new Cancelled()); return; }
    setUi(mode);
    current.reject.add(reject);
    uiDone.current = (value) => { uiDone.current = null; current.reject.delete(reject); setUi("none"); resolve(value as T); };
  });
  /** a subtitle line (no dialogue box / portrait); with a voice file it lasts the real voice length */
  const subtitle = async (line: Floor10Subtitle | undefined, minMs = 0) => {
    if (!line) return;
    set((current) => ({ ...current, subtitle: { ...line, key: nextKey() } }));
    const url = line.voice ? FLOOR10_VOICES[line.voice] : null;
    if (url) {
      const handle = playUnit3SfxFile(url, { level: 0.8 });
      sounds.current.add(handle);
      await guard(handle.ended);
      await wait(Math.max(0, minMs - 0) + 250);
    } else await wait(Math.max(minMs, 1600 + line.text.length * 70));
    set((current) => ({ ...current, subtitle: null }));
  };
  /** one-shot VFX; resolves at its end. `hit` (0-based frame) calls onHit once. */
  const playFx = (spec: Omit<Fx, "id" | "onEnd" | "onFrame"> & { hitFrame?: number; onHit?: () => void }) => new Promise<void>((resolve) => {
    const id = (fxId.current += 1);
    let hitDone = false;
    const fx: Fx = {
      ...spec, id,
      onFrame: (index) => { if (!hitDone && spec.hitFrame !== undefined && index >= spec.hitFrame) { hitDone = true; spec.onHit?.(); } },
      onEnd: () => { if (!hitDone && spec.hitFrame !== undefined) { hitDone = true; spec.onHit?.(); } removeFx(id); resolve(); },
    };
    set((current) => ({ ...current, fx: [...current.fx, fx] }));
  });
  const floating = (text: string, kind: "dmg" | "heal" | "boss") => set((current) => ({ ...current, floating: { text, kind, key: nextKey() } }));

  /* ------------------------------------------------------------ battle state */
  const commitBattle = (next: Floor10BattleState) => { battleRef.current = next; setBattle(next); };
  const resetAttempt = (phase: Floor10Phase = 1) => {
    const fresh = createFloor10Battle({ hp: attemptStart.current.hp, maxHp: playerStatus.maxHp, phase });
    commitBattle(fresh);
    setPotions(attemptStart.current.potions); potionsRef.current = attemptStart.current.potions;
    setQuestions(drawUnit3Floor10Questions(FLOOR10_TOTAL_QUESTIONS));
    setAttempt((value) => value + 1);
    bossClock.current = performance.now();
    setUi("none");
    set(() => ({ ...initialView() }));
  };
  const questionIndex = (state: Floor10BattleState) =>
    (state.phase === 1 ? 0 : state.phase === 2 ? FLOOR10_CONFIG.questions.p1 : FLOOR10_CONFIG.questions.p1 + FLOOR10_CONFIG.questions.p2) + state.answeredInPhase;

  /* ------------------------------------------------------------ scene: encounter → shatter → intro → formation */
  const runEncounter = () => section(async () => {
    patch({ scene: "encounter", curtain: 1, curtainMs: 0, lookUp: false, encounterBoss: 0 });
    void fadeOutBgm(1200);
    await guard(preloadFloor10Images([...FLOOR10_SCENE_IMAGES.encounter, ...FLOOR10_SCENE_IMAGES.bossfield, ...FLOOR10_SHEETS["boss/clawed-idle"].pages.map((p) => p.src)]));
    sfx("rumble", { level: 0.22, fadeInMs: 1800 });
    curtain(0, 1400);
    await wait(1500);
    await say("encounter");
    // look up: only the ground / foreground / people move down and shrink from the bottom
    patch({ lookUp: true });
    await wait(1900);
    await say("encounterLook");
    // the giant boss through the fog (already giant: in front of the far layer, behind the fog)
    patch({ encounterBoss: 1 });
    sfx("rumble", { level: 0.4 });
    await wait(2200);
    patch({ encounterBoss: 2 });
    await wait(900);
    await say("encounterBoss");
    await runShatter();
    await runIntro();
  }, () => { stopSounds(100); void startBattleFromIntroSkip(); });

  const runShatter = async () => {
    const stage = stageRef.current;
    if (!stage) return;
    // the boss field is prepared under the canvas (P1 boss, battle framing, formation still below)
    const capture = captureFloor10Stage(stage, { exclude: ".u3f10-hud, .u3f10-subtitle" });
    patch({ scene: "intro", introCam: FIELD_CAM, formationUp: false, formationMs: 0, hud: false, weapon: false, bossBar: false, bossLook: "clawed", bossShown: true, bossOpacity: 1 });
    await wait(30);
    const handle = runScreenShatter(stage, capture, { impact: { x: 0.5, y: 0.3 }, pieces: 58, onCrack: () => sfx("screenCrack"), onShatter: () => sfx("screenShatter") });
    shatter.current = handle;
    await guard(handle.done);
    shatter.current = null;
  };

  /** right claw → 아론 / 테오, left claw → 데네브, fast zoom-out (boss line), full boss, scream, shake, burst. */
  const runIntro = async () => {
    patch({ scene: "intro" });
    bgm("unit3-boss12", 300, { fadeInMs: 2500 });
    const lines = UNIT3_FLOOR10_INTRO_SUBTITLES;
    // the boss's right claw is on the image's right side (eye at 960 / 330, claws ≈ ±420 px, ≈ −130 px)
    patch({ introCam: { zoom: 2.3, x: 1395, y: 210, ms: 1400 } });
    await wait(1500);
    await subtitle(lines[0]); await subtitle(lines[1]);
    patch({ introCam: { zoom: 2.3, x: 525, y: 210, ms: 1400 } });
    await wait(1500);
    await subtitle(lines[2]); await subtitle(lines[3]);
    patch({ introCam: { zoom: 1.15, x: 960, y: 420, ms: 650 } });
    void subtitle(lines[4]).catch(() => undefined);
    await wait(900);
    patch({ introCam: { zoom: 1, x: 960, y: 540, ms: 900 } });
    await wait(500);
    sfx("bossScream");
    bump("shake"); bump("burst");
    await wait(2200);
    set((current) => ({ ...current, subtitle: null }));
    await raiseFormation();
  };

  /** Ground + the six back sprites rise from below as one group; then weapon, HP, boss HP, items, quiz. */
  const raiseFormation = async () => {
    patch({ scene: "field", cam: FIELD_CAM, formationUp: true, formationMs: 1300 });
    await wait(1400);
    patch({ weapon: true });
    await wait(350);
    patch({ hud: true, bossBar: true });
    await wait(400);
    bgm("unit3-boss12", 300);
    void startPhase(1, true);
  };

  /** skip of the encounter / intro: straight to the battle framing, BGM started once, nothing left behind */
  const startBattleFromIntroSkip = async () => {
    bgm("unit3-boss12", 200, { fadeInMs: 800 });
    patch({ scene: "field", curtain: 0, curtainMs: 0, cam: FIELD_CAM, introCam: FIELD_CAM, formationUp: true, formationMs: 0, weapon: true, hud: true, bossBar: true, bossLook: "clawed", lookUp: false, encounterBoss: 0 });
    void startPhase(1, true);
  };

  /* ------------------------------------------------------------ battle loop */
  const startPhase = (phase: Floor10Phase, fresh = false) => section(async () => {
    if (!fresh || battleRef.current.phase !== phase) commitBattle(startFloor10Phase(battleRef.current, phase));
    patch({ scene: "field", hud: true, weapon: true, bossBar: true, formationUp: true, hope: phase === 3, bossLook: "clawed" });
    await preloadFloor10Images(["boss/clawed-idle", "boss/clawed-idle-no-armL", "boss/clawed-idle-no-armR", "boss/armsweep-back", "boss/armsweep-front"].flatMap((k) => FLOOR10_SHEETS[k as keyof typeof FLOOR10_SHEETS].pages.map((p) => p.src)), 6000);
    await runDueEvent();
    await battleLoop();
  });

  const battleLoop = async () => {
    for (;;) {
      const state = battleRef.current;
      if (state.gameOver) return;
      if (isPhaseFinished(state)) { await afterPhase(state.phase); return; }
      // command → (items) → question
      const choice = await waitUi<"attack" | "item">("command");
      if (choice === "item") { await waitUi<void>("items"); continue; }
      answerLock.current = false;
      setQuestionKey((value) => value + 1);
      const correct = await waitUi<boolean>("question");
      await runTurn(correct);
      if (battleRef.current.gameOver) return;
      await runDueEvent();
    }
  };

  const runTurn = async (correct: boolean) => {
    const plan = planFloor10Turn(battleRef.current, correct);
    if (plan.correct) await playerAttack(plan);
    else {
      await wrongHit(plan);
      await survival();
    }
    await allyAttack(plan);
    await bossCounter(plan);
    await survival();
    commitBattle(finishFloor10Turn(battleRef.current, plan));
  };

  const hitBoss = (stepId: string, amount: number) => {
    const before = battleRef.current;
    const next = applyBossDamage(before, stepId, amount);
    if (next === before) return;
    commitBattle(next);
    floating(`-${amount}`, "boss");
    set((current) => ({ ...current, burst: current.burst }));
  };
  const hitPlayer = (stepId: string, amount: number) => {
    const before = battleRef.current;
    const next = applyPlayerDamage(before, stepId, amount);
    if (next === before) return;
    commitBattle(next);
    sfx("hit");
    bump("redEdge"); bump("recoil"); bump("shake");
    floating(`-${amount}`, "dmg");
  };

  const playerAttack = async (plan: TurnPlan) => {
    bump("swing");
    await wait(220);
    const sheet = weaponSheet;
    const scale = 560 / Math.max(sheet.frameW, sheet.frameH);
    await playFx({ sheet, x: BOSS_PLACE.eyeX, y: BOSS_PLACE.eyeY + 120, scale, layer: "field", className: "is-weapon-hit", hitFrame: Math.floor(sheet.frames / 3), onHit: () => { sfx("hit", { level: 0.35 }); hitBoss(`${plan.turnId}:player`, plan.playerAttack); } });
  };

  const wrongHit = async (plan: TurnPlan) => {
    await wait(150);
    hitPlayer(`${plan.turnId}:wrong`, plan.wrongHit);
    await wait(650);
  };

  const allyAttack = async (plan: TurnPlan) => {
    const ally = plan.ally;
    const key = nextKey();
    const hope = battleRef.current.phase === 3;
    let skillDone: () => void = () => undefined;
    const skillEnded = new Promise<void>((resolve) => { skillDone = resolve; });
    // the hit VFX starts at ~55 % of the companion's skill animation
    let hitStarted = false;
    const hitSheet = partyHitSheet(ally);
    const startHit = () => {
      if (hitStarted) return;
      hitStarted = true;
      const jitter = { x: (Math.random() - 0.5) * 260, y: 60 + (Math.random() - 0.5) * 160 };
      const scale = (ally === "aron" ? 640 : 380) / hitSheet.frameW * (plan.boosted ? 1.35 : 1);
      const sfxFrame = Number(hitSheet.meta.sfxFrame ?? (hitSheet.meta.sfxFrames as number[] | undefined)?.[0] ?? 1);
      void playFx({ sheet: hitSheet, x: BOSS_PLACE.eyeX + jitter.x, y: BOSS_PLACE.eyeY + jitter.y, scale, layer: "field", className: `is-ally-hit${hope ? " is-hope" : ""}`,
        hitFrame: frame1(sfxFrame), onHit: () => { sfx(SKILL_SFX[ally]); hitBoss(`${plan.turnId}:ally`, plan.allyDamage); } });
    };
    if (ally === "deneb") {
      const cast = FLOOR10_SHEETS["vfx/deneb-cast"];
      sfx("denebCast");
      void playFx({ sheet: cast, x: FORMATION_X.deneb, y: 760, scale: 2.2, layer: "field", className: hope ? "is-hope" : "" });
    }
    set((current) => ({ ...current, action: { ally, key, boosted: plan.boosted } }));
    const skillSheet = FLOOR10_SHEETS[`party/${ally}-skill`];
    const onFrame = (index: number) => { if (index >= Math.floor(skillSheet.frames * 0.55)) startHit(); };
    pendingSkill.current = { ally, onFrame, onEnd: () => { startHit(); skillDone(); } };
    await guard(skillEnded);
    pendingSkill.current = null;
    set((current) => ({ ...current, action: null }));
    // wait for the boss damage to land (the hit VFX applies it on its hit frame)
    for (let i = 0; i < 40 && !battleRef.current.applied.includes(`${plan.turnId}:ally`); i += 1) await wait(50);
    if (!battleRef.current.applied.includes(`${plan.turnId}:ally`)) hitBoss(`${plan.turnId}:ally`, plan.allyDamage);
    await wait(250);
  };
  const pendingSkill = useRef<{ ally: AllyId; onFrame: (index: number) => void; onEnd: () => void } | null>(null);

  const showDefense = (plan: TurnPlan) => {
    set((current) => ({ ...current, defense: { result: plan.counter.defense, key: nextKey() } }));
    if (plan.counter.damage > 0) hitPlayer(`${plan.turnId}:counter`, plan.counter.damage);
    else { sfx("impact", { level: 0.25 }); }
  };

  const bossCounter = async (plan: TurnPlan) => {
    if (battleRef.current.enemyDamageOver) return;
    await wait(250);
    const kind = plan.counter.kind;
    if (kind === "claw") {
      // the arm sweeps (body layers) and the screen-space claw (hand + trail) — mirrored on alternate turns
      const flip = plan.counter.side === "left";
      sfx("clawSweep");
      const done = new Promise<void>((resolve) => { armEnd.current = resolve; });
      set((current) => ({ ...current, armSweep: { side: plan.counter.side, key: nextKey() } }));
      const claw = FLOOR10_SHEETS["vfx/claw-hand"];
      void playFx({ sheet: FLOOR10_SHEETS["vfx/claw-trail"], x: 0, y: 0, anchor: [0, 0], scale: 4, flip, layer: "screen" });
      await playFx({ sheet: claw, x: 0, y: 0, anchor: [0, 0], scale: 4, flip, layer: "screen", hitFrame: frame1(8), onHit: () => showDefense(plan) });
      await guard(Promise.race([done, new Promise<void>((resolve) => window.setTimeout(resolve, 1500))]));
      set((current) => ({ ...current, armSweep: null }));
    } else if (kind === "debris") {
      sfx("rumble", { level: 0.35 });
      const layers = ["vfx/debris-circleback", "vfx/debris-debris", "vfx/debris-circlefront", "vfx/debris-ground"] as const;
      const promises = layers.map((k) => playFx({ sheet: FLOOR10_SHEETS[k], x: 0, y: 0, anchor: [0, 0], scale: 4, layer: "screen",
        ...(k === "vfx/debris-debris" ? { hitFrame: frame1(35), onHit: () => { sfx("impact"); showDefense(plan); } } : {}) }));
      await Promise.all(promises);
    } else {
      // eye beam: charge on the eye (hold), sweep + cut + bursts; the screen is cut along the line and comes back
      sfx("eyeCharge");
      const charge = FLOOR10_SHEETS["vfx/eye-charge"];
      await playFx({ sheet: charge, x: BOSS_PLACE.eyeX, y: BOSS_PLACE.eyeY, scale: BOSS_PLACE.scale, layer: "boss" });
      sfx("beamSweep");
      const sweep = FLOOR10_SHEETS["vfx/eye-sweep"];
      const eye = (sweep.meta.eye as number[]) ?? [480, 135];
      // marker "trace" (frame 14): the beam is off and the cut line stays — the screen splits along it
      await playFx({ sheet: sweep, x: BOSS_PLACE.eyeX, y: BOSS_PLACE.eyeY, anchor: [eye[0], eye[1]], scale: 2, layer: "screen", hitFrame: frame1(14), onHit: cutScreen });
      sfx("burstChain");
      showDefense(plan);
      await wait(400);
    }
    await wait(350);
    set((current) => ({ ...current, defense: null }));
  };
  const armEnd = useRef<(() => void) | null>(null);
  const cutScreen = () => set((current) => ({ ...current, slice: { key: nextKey() } }));

  /** survival check after every damaging step: revive (≤ 2) or the game over */
  const survival = async () => {
    const check = checkFloor10Survival(battleRef.current);
    if (check === "alive") return;
    if (check === "gameOver") {
      commitBattle(markFloor10GameOver(battleRef.current));
      setStory(null);
      patch({ hud: false });
      const choice = await waitUi<"retry" | "camp">("gameover");
      if (choice === "retry") retry();
      else { stopSounds(100); void fadeOutBgm(700); callbacks.current.onReturnToCamp(); }
      throw new Cancelled();
    }
    // revive: pause, fade to black, a companion's line, heal VFX + SFX, 50 % HP, fade back, resume
    curtain(1, 450);
    await wait(500);
    const { state, ally } = reviveFloor10(battleRef.current);
    await subtitle(UNIT3_FLOOR10_REVIVE_SUBTITLES[ally], 1400);
    sfx("heal");
    commitBattle(state);
    floating(`+${state.hp}`, "heal");
    set((current) => ({ ...current, burst: current.burst }));
    patch({ curtain: 0, curtainMs: 600 });
    await playFx({ sheet: healSheet, x: 960, y: 760, scale: 7, layer: "screen", className: "is-revive-heal" });
  };
  // the existing Floor 6 healing start sheet (128 × 96 cells, 4 × 3, 15 fps)
  const healSheet: Floor10Sheet = useMemo(() => ({ frameW: 128, frameH: 96, frames: 12, fps: 15, loop: false, meta: { pivot: [64, 48] },
    pages: [{ src: `${import.meta.env.BASE_URL}assets/chapter3/floor6/vfx/healing-start-12f.png`, cols: 4, rows: 3, frames: 12 }] }), []);

  const retry = () => {
    cancelSection();
    stopSounds(100);
    resetAttempt(1);
    void startBattleFromIntroSkip();
  };

  /* ------------------------------------------------------------ events (exact counts) */
  const EVENT_SEGMENTS: Record<string, Unit3Floor10SegmentKey> = {
    "p1-0": "p1Start", "p1-3": "p1After3", "p1-6": "p1After6",
    "p2-3": "p2After3", "p2-5": "p2After5", "p2-7": "p2After7",
    "p3-0": "p3Start", "p3-3": "p3After3", "p3-6": "p3After6", "p3-9": "p3After9", "p3-12": "p3After12",
  };
  const runDueEvent = async () => {
    const key = dueFloor10Event(battleRef.current);
    if (!key) return;
    commitBattle(markFloor10Event(battleRef.current, key));
    // boss-speech focus: save the framing, HUD and weapon; restore them exactly afterwards
    const saved = { cam: viewRef.current.cam, hud: viewRef.current.hud, weapon: viewRef.current.weapon, bossBar: viewRef.current.bossBar, formationUp: viewRef.current.formationUp };
    const segment = EVENT_SEGMENTS[key];
    if (unit3Floor10Segment(segment)) {
      patch({ hud: false, weapon: false, bossBar: false, cam: { zoom: 1.25, x: 960, y: 420, ms: 700 } });
      await wait(700);
    }
    if (key === "p1-6") await awaken();
    await say(segment);
    patch({ ...saved, cam: { ...saved.cam, ms: 600 } });
    await wait(saved.cam === viewRef.current.cam ? 0 : 600);
  };
  /** P1 → P2 appearance change (once). Only one boss body was supplied for the battle: see the report. */
  const awaken = async () => {
    sfx("bossScream");
    bump("shake"); bump("burst");
    await wait(1200);
  };

  const afterPhase = async (phase: Floor10Phase) => {
    if (phase === 1) { void startPhase(2); return; }
    if (phase === 2) { void runWhiteSpace(); return; }
    void runFinalAttack();
  };

  /* ------------------------------------------------------------ white space → 소망의 빛 → P3 */
  const runWhiteSpace = () => section(async () => {
    patch({ hud: false, weapon: false, bossBar: false });
    patch({ whiteOut: 1, whiteMs: 1400 });
    void fadeOutBgm(1400);
    await wait(1500);
    patch({ scene: "white", white: { ...WHITE_SPACE_INITIAL, shown: true } });
    patch({ whiteOut: 0, whiteMs: 1200 });
    await wait(1300);
    await say("white1");
    set((c) => ({ ...c, white: { ...c.white, souls: 3 } }));
    await wait(900);
    await say("whiteSouls");
    set((c) => ({ ...c, white: { ...c.white, choice: true } }));
    await waitUi<void>("none" as Ui).catch(() => undefined);
  }, () => { void runHopeLight(); });

  const answerWhiteChoice = () => {
    set((c) => ({ ...c, white: { ...c.white, choice: false } }));
    void section(async () => {
      await say("whiteAfterChoice");
      sfx("soulSwallow");
      set((c) => ({ ...c, white: { ...c.white, swallowed: true } }));
      await wait(1700);
      await say("whiteSwallow");
      // "수없이 많은 사람들": the phase-3 theme, its first 13 s looping very quietly
      bgm("unit3-boss3", 0, { loopRegion: FLOOR10_CONFIG.bgm.whiteSpaceLoop, level: FLOOR10_CONFIG.bgm.whiteSpaceLevel, fadeInMs: 4000 });
      set((c) => ({ ...c, white: { ...c.white, many: true } }));
      await wait(1500);
      await say("whiteMany");
      sfx("silhouetteFlash");
      set((c) => ({ ...c, white: { ...c.white, flash: c.white.flash + 1 } }));
      await wait(1300);
      await say("whiteFlash");
      await runHopeLightBody();
    }, () => { void runHopeLight(); });
  };

  const runHopeLight = () => section(runHopeLightBody);
  const runHopeLightBody = async () => {
    // 소망의 빛: the theme breathes out, jumps to 50 s and comes back fast; then the full loop
    void fadeOutBgm(500);
    await wait(550);
    playBgm("unit3-boss3", undefined, { loop: true, volume: 0.42, fadeInMs: 900, startAt: FLOOR10_CONFIG.bgm.phase3StartAt, loopRegion: FLOOR10_CONFIG.bgm.phase3Loop });
    setBgmLoopRegion("unit3-boss3", FLOOR10_CONFIG.bgm.phase3Loop);
    set((c) => ({ ...c, white: { ...c.white, hopeLight: true } }));
    await wait(600);
    await say("hopeLight");
    patch({ whiteOut: 1, whiteMs: 900 });
    await wait(950);
    // back to the field: the P2 look, HP and potions as they were, blue 소망 effects from now on
    patch({ scene: "field", white: WHITE_SPACE_INITIAL, hope: true, hopeLevel: 1, bossLook: "clawed", formationUp: true, formationMs: 0, cam: FIELD_CAM });
    patch({ whiteOut: 0, whiteMs: 1100 });
    await wait(1100);
    void startPhase(3);
  };

  /* ------------------------------------------------------------ final attack */
  const runFinalAttack = () => section(async () => {
    patch({ hud: false, bossBar: false, weapon: false, cam: FIELD_CAM });
    await wait(900);
    await say("finalAttackStart");
    finalInput.current = { holding: false, taps: 0, progress: 0, started: performance.now() };
    setFinalProgress(0);
    sfx("blueBeamStart");
    patch({ finalBeam: "start" });
    const loopSound = sfx("blueBeamLoop", { loop: true, fadeInMs: 400 });
    setUi("final");
    let saidKaiden = false; let saidLuna = false;
    // progress: input-driven, never faster than minSeconds; slow idle fill so it can never stall (no failure)
    for (;;) {
      await wait(50);
      const inp = finalInput.current;
      const elapsed = (performance.now() - inp.started) / 1000;
      inp.progress = advanceFinalAttack(inp.progress, elapsed, 0.05, { holding: inp.holding, taps: inp.taps });
      inp.taps = 0;
      setFinalProgress(inp.progress);
      if (inp.progress > 0.3 && !saidKaiden) { saidKaiden = true; void subtitle(UNIT3_FLOOR10_FINAL_SUBTITLES.kaiden).catch(() => undefined); }
      if (inp.progress > 0.62 && !saidLuna) { saidLuna = true; void subtitle(UNIT3_FLOOR10_FINAL_SUBTITLES.luna).catch(() => undefined); }
      if (inp.progress >= 1) break;
    }
    setUi("none");
    await finishFinalAttack(loopSound);
  }, () => { finishFinalAttackSkip(); });

  const finishFinalAttack = async (loopSound: Chapter3SfxHandle) => {
    // the companions' power joins the beam, 데네브's line, the big blue hit, the scream, white
    set((c) => ({ ...c, action: null, hopeLevel: 2 }));
    await wait(900);
    await subtitle(UNIT3_FLOOR10_FINAL_SUBTITLES.deneb, 1200);
    loopSound.stop(400);
    patch({ finalBeam: "end" });
    sfx("blueBeamEnd");
    sfx("finalBurst");
    sfx("bossScream", { level: 0.45 });
    bump("burst"); bump("shake");
    await wait(700);
    patch({ whiteOut: 1, whiteMs: 1200 });
    await wait(1300);
    patch({ finalBeam: "none" });
    void runEnding(ending);
  };
  const finishFinalAttackSkip = () => {
    setUi("none");
    patch({ finalBeam: "none", whiteOut: 1, whiteMs: 300 });
    void runEnding(ending);
  };
  const onFinalInput = (kind: "down" | "up" | "tap") => {
    const inp = finalInput.current;
    if (kind === "down") { inp.holding = true; inp.taps += 1; sfx("bluePulse"); bump("burst"); }
    else if (kind === "up") inp.holding = false;
    else { inp.taps += 1; sfx("bluePulse"); bump("burst"); }
  };
  useEffect(() => {
    if (ui !== "final") return;
    const down = (event: KeyboardEvent) => { if (event.code === "Space" || event.key === " ") { event.preventDefault(); if (!event.repeat) onFinalInput("down"); } };
    const up = (event: KeyboardEvent) => { if (event.code === "Space" || event.key === " ") onFinalInput("up"); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); finalInput.current.holding = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui]);

  /* ------------------------------------------------------------ ending → credits → (D) epilogue → title */
  const runEnding = (which: Floor10Ending) => section(async () => {
    setUi("none");
    patch({ scene: "ending", ending: which, whiteOut: 1, whiteMs: 0, curtain: 0, curtainMs: 0, hud: false, weapon: false, bossBar: false, finalBeam: "none" });
    stopSounds(300);
    await wait(120);
    // the white of the final burst clears over the ending scene (the ending runs its own parts from here)
    patch({ whiteOut: 0, whiteMs: 1800 });
  });
  const finishEnding = () => {
    cancelSection();
    stopSounds(200);
    void fadeOutBgm(1200);
    callbacks.current.onCleared(viewRef.current.ending ?? ending);
  };

  /* ------------------------------------------------------------ debug-only hook (Debug starts only; never in normal play) */
  useEffect(() => {
    if (!debugStart) return;
    const hook = { setHp: (hp: number) => commitBattle({ ...battleRef.current, hp: Math.max(1, Math.min(battleRef.current.maxHp, hp)) }) };
    (window as unknown as { __aaF10Debug?: typeof hook }).__aaF10Debug = hook;
    return () => { delete (window as unknown as { __aaF10Debug?: typeof hook }).__aaF10Debug; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------ start */
  useEffect(() => {
    bossClock.current = performance.now();
    const start = debugStart ?? "encounter";
    if (start === "encounter") { void runEncounter(); return; }
    if (start === "p1") { void startBattleFromIntroSkip(); return; }
    if (start === "p2") { commitBattle(startFloor10Phase(battleRef.current, 2)); patch({ scene: "field", curtain: 0, formationUp: true, weapon: true, hud: true, bossBar: true }); bgm("unit3-boss12", 200); void startPhase(2, true); return; }
    if (start === "white") { patch({ curtain: 0, scene: "field" }); commitBattle(startFloor10Phase(battleRef.current, 2)); void runWhiteSpace(); return; }
    if (start === "p3" || start === "final") {
      let s = startFloor10Phase(battleRef.current, 3);
      if (start === "final") s = { ...s, answeredInPhase: FLOOR10_CONFIG.questions.p3, enemyDamageOver: true, firedEvents: ["p3-0", "p3-3", "p3-6", "p3-9", "p3-12"], bossHp: FLOOR10_CONFIG.p3MinRemainingHp };
      commitBattle(s);
      patch({ scene: "field", curtain: 0, formationUp: true, hope: true, hopeLevel: 1 });
      playBgm("unit3-boss3", undefined, { loop: true, volume: 0.42, fadeInMs: 900, startAt: FLOOR10_CONFIG.bgm.phase3StartAt, loopRegion: FLOOR10_CONFIG.bgm.phase3Loop });
      if (start === "final") void runFinalAttack(); else void startPhase(3, true);
      return;
    }
    if (start === "epilogue") { void runEnding("D"); return; }
    void runEnding(start.slice(-1) as Floor10Ending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------ question handling (one answer per question) */
  const currentQuestion = questions[questionIndex(battle) % Math.max(1, questions.length)];
  const onQuestionResult = (isCorrect: boolean) => {
    if (answerLock.current) return;
    answerLock.current = true;
    uiDone.current?.(isCorrect);
  };
  const usePotion = (kind: PotionKind) => {
    const counts = potionsRef.current;
    const have = kind === "smallPotion" ? counts.small : counts.medium;
    const state = battleRef.current;
    if (have <= 0 || state.hp >= state.maxHp || ui !== "items") return;
    const next = kind === "smallPotion" ? { ...counts, small: counts.small - 1 } : { ...counts, medium: counts.medium - 1 };
    potionsRef.current = next; setPotions(next);
    const healed = healFloor10(state, getPotionHealAmount(kind));
    commitBattle(healed);
    sfx("heal");
    floating(`+${healed.hp - state.hp}`, "heal");
    uiDone.current?.();
  };

  /* ------------------------------------------------------------ render */
  const v = view;
  const field = v.scene === "field" || v.scene === "intro";
  const cam = v.scene === "intro" ? v.introCam : v.cam;
  const camTransform = `translate(${960 - cam.x * cam.zoom}px, ${540 - cam.y * cam.zoom}px) scale(${cam.zoom})`;
  const bossHpShown = v.bossBar && !(battle.phase === 3 && battle.answeredInPhase >= FLOOR10_CONFIG.questions.p3);
  const final = FLOOR10_MAPS.final;
  const bf = FLOOR10_MAPS.bossfield;

  return (
    <div className="u3f10-root" ref={frameRef} data-testid="u3f10" data-scene={v.scene} data-phase={battle.phase} data-answered={battle.answeredInPhase}
      data-hp={battle.hp} data-boss-hp={battle.bossHp} data-revives={battle.revivesUsed} data-ending={v.ending ?? ""} data-ui={ui}>
      <div className="u3f10-viewport" style={{ width: vw, height: (vw * 9) / 16 }}>
        <div className={`u3f10-stage ${v.hope ? "is-hope" : ""}`} ref={stageRef} style={{ transform: `scale(${viewScale})` }}>
          <div className={`u3f10-shake ${v.shake ? `is-shake-${v.shake % 2}` : ""}`} data-shake={v.shake}>
            {/* ---------------- encounter: Final event map */}
            {v.scene === "encounter" && (
              <div className="u3f10-encounter" data-look={v.lookUp ? "up" : "level"}>
                <MapImg layer={final.sky} />
                <MapImg layer={final.far} />
                <div className={`u3f10-encounter-boss is-${v.encounterBoss}`}>
                  <BossFigure look="clawed" place={ENCOUNTER_BOSS} clock={bossClock.current} armSweep={null} />
                </div>
                <div className="u3f10-fog is-back" />
                <div className="u3f10-mid"><MapImg layer={final.mid} /><div className="u3f10-fog is-low" /></div>
                <div className="u3f10-near" style={{ transitionDuration: "1800ms" }}>
                  <MapImg layer={final.ground} />
                  <MapImg layer={final.foreground} />
                  {(["deneb", "kaiden", "kapp", "luna", "aron", "theo"] as AllyId[]).map((ally, i) => {
                    const st = partyStandingSrc(ally, "R");
                    return <Person key={ally} standing={stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head)} flip={st.flip}
                      x={1180 - i * 150} feetY={final.feetY} visibleH={ally === "deneb" ? 250 : 236} testId={`u3f10-encounter-${ally}`} />;
                  })}
                </div>
                <div className="u3f10-fog is-front" />
              </div>
            )}
            {/* ---------------- boss field (intro + battle) */}
            {field && (
              <div className="u3f10-field">
                <div className="u3f10-cam" style={{ transform: camTransform, transitionDuration: `${cam.ms}ms` }}>
                  <MapImg layer={bf.sky} />
                  <MapImg layer={bf.far} />
                  {v.fx.filter((f) => f.layer === "behindBoss").map((f) => <FxSprite key={f.id} fx={f} />)}
                  {v.bossShown && <BossFigure look={v.bossLook} place={BOSS_PLACE} clock={bossClock.current} armSweep={v.armSweep} opacity={v.bossOpacity}
                    onArmEnd={() => { armEnd.current?.(); armEnd.current = null; }} />}
                  {v.fx.filter((f) => f.layer === "boss").map((f) => <FxSprite key={f.id} fx={f} />)}
                  {v.scene === "field" && <MapImg layer={bf.mid} />}
                  {v.scene === "field" && (
                    <div className={`u3f10-formation ${v.formationUp ? "is-up" : ""}`} style={{ transitionDuration: `${v.formationMs}ms` }}>
                      <MapImg layer={bf.ground} />
                      {v.finalBeam !== "none" && <FinalBeam state={v.finalBeam} onStartEnd={() => patch({ finalBeam: "loop" })} />}
                      <PartyFormation feetY={1075} action={v.action} hopeGlow={v.hope}
                        onSkillFrame={(ally, index) => { if (pendingSkill.current?.ally === ally) pendingSkill.current.onFrame(index); }}
                        onSkillEnd={(ally) => { if (pendingSkill.current?.ally === ally) pendingSkill.current.onEnd(); }} />
                    </div>
                  )}
                  {v.fx.filter((f) => f.layer === "field").map((f) => <FxSprite key={f.id} fx={f} />)}
                </div>
                {v.fx.filter((f) => f.layer === "screen").map((f) => <FxSprite key={f.id} fx={f} />)}
                {v.burst > 0 && <div className="u3f10-burst" key={`burst-${v.burst}`} />}
              </div>
            )}
            {v.scene === "white" && <Floor10WhiteSpace view={v.white} choiceText={UNIT3_FLOOR10_WHITE_CHOICE} onChoice={answerWhiteChoice} />}
          </div>
          {v.slice && <BeamSlice key={v.slice.key} stage={stageRef} onDone={() => patch({ slice: null })} />}
          {v.weapon && field && <div className={`u3f10-weapon ${v.swing ? "is-swing" : ""}`} key={`w-${v.swing}-${v.recoil}`} data-recoil={v.recoil}
            style={{ backgroundImage: `url(${weaponTexture})` }} />}
        </div>
        {v.scene === "ending" && v.ending && <Floor10EndingScene ending={v.ending} playerName={playerName} viewScale={viewScale} sfx={sfx} bgm={bgm} onDone={finishEnding} />}
        {/* ---------------- screen overlays (not scaled) */}
        {v.redEdge > 0 && <div className="u3f10-red-edge" key={`red-${v.redEdge}`} />}
        {v.defense && <div className={`u3f10-defense is-${v.defense.result}`} key={v.defense.key}>{v.defense.result === "block" ? "방어!" : v.defense.result === "partial" ? "일부 방어" : "직격!"}</div>}
        {v.floating && <strong className={`u3f10-float is-${v.floating.kind}`} key={v.floating.key}>{v.floating.text}</strong>}
        {v.hud && field && (
          <div className="u3f10-hud">
            {bossHpShown && (
              <div className="u3f10-boss-bar" data-testid="u3f10-boss-bar">
                <span>{UNIT3_FLOOR10_TEXTS.bossName}</span>
                <div className="u3f10-boss-track"><div className="u3f10-boss-fill" style={{ width: `${(battle.bossHp / battle.bossMaxHp) * 100}%` }} /></div>
              </div>
            )}
          </div>
        )}
        {v.subtitle && <div className="u3f10-subtitle" key={v.subtitle.key} role="status"><b>{v.subtitle.speaker}</b><span>{v.subtitle.text}</span></div>}
        <div className="u3f10-curtain" style={{ opacity: v.curtain, transitionDuration: `${v.curtainMs}ms` }} />
        <div className="u3f10-whiteout" style={{ opacity: v.whiteOut, transitionDuration: `${v.whiteMs}ms` }} />
        {(ui === "command" || ui === "items" || ui === "question") && field && (
          <div className="u3f10-panel">
            <CombatDialoguePanel mode={ui === "question" ? "question" : "command"} statusBar={<PlayerStatusBar name={playerName} currentHp={battle.hp} maxHp={battle.maxHp} gold={playerStatus.gold} />}>
              {ui === "command" && (
                <div className="combat-message-layout">
                  <p className="combat-message" role="status">{UNIT3_FLOOR10_TEXTS.command}</p>
                  <div className="combat-command-buttons">
                    <button type="button" data-testid="u3f10-attack" onClick={() => uiDone.current?.("attack")}>{UNIT3_FLOOR10_TEXTS.attack}</button>
                    <button type="button" data-testid="u3f10-item" disabled={battle.hp >= battle.maxHp || (potions.small <= 0 && potions.medium <= 0)} onClick={() => uiDone.current?.("item")}>{UNIT3_FLOOR10_TEXTS.item}</button>
                  </div>
                </div>
              )}
              {ui === "items" && (
                <div className="combat-item-panel" aria-label="아이템 선택">
                  {(["smallPotion", "mediumPotion"] as const).map((kind) => {
                    const count = kind === "smallPotion" ? potions.small : potions.medium;
                    return (
                      <button key={kind} type="button" data-testid={`u3f10-${kind}`} disabled={count <= 0 || battle.hp >= battle.maxHp} onClick={() => usePotion(kind)}>
                        <ItemIcon item={getItemDefinition(POTION_ITEM[kind])!} />
                        <strong>{getItemDefinition(POTION_ITEM[kind])?.name}</strong>
                        <span>HP +{getPotionHealAmount(kind)}</span>
                        <small>보유 {count}개</small>
                      </button>
                    );
                  })}
                  <button type="button" onClick={() => uiDone.current?.()}>뒤로</button>
                </div>
              )}
              {ui === "question" && currentQuestion && (
                <QuestionScreen key={`${attempt}-${questionKey}`} embedded eyebrow="BOSS"
                  questions={[currentQuestion]} instanceSeed={`u3f10-${attempt}-${questionKey}`} onNavigate={() => undefined}
                  onResult={(result) => onQuestionResult(result.isCorrect)} />
              )}
            </CombatDialoguePanel>
          </div>
        )}
        {ui === "final" && (
          <div className="u3f10-final-input" data-testid="u3f10-final" role="button" tabIndex={0}
            onPointerDown={(e) => { e.preventDefault(); onFinalInput("down"); }} onPointerUp={() => onFinalInput("up")} onPointerLeave={() => onFinalInput("up")} onPointerCancel={() => onFinalInput("up")}>
            <div className={`u3f10-hope-gauge ${hopeScore === 0 ? "is-empty" : ""}`} data-testid="u3f10-hope-gauge">
              <b>{UNIT3_FLOOR10_TEXTS.hopeLabel}</b>
              <div className="u3f10-hope-track"><div className="u3f10-hope-fill" style={{ height: `${(hopeScore / 90) * 100}%` }} /><div className="u3f10-hope-progress" style={{ height: `${finalProgress * 100}%` }} /></div>
              <strong>{hopeScore} / 90</strong>
            </div>
            <p className="u3f10-final-hint">{UNIT3_FLOOR10_TEXTS.finalHint}</p>
          </div>
        )}
        {ui === "gameover" && (
          <PlayerDefeatedOverlay busy={false} className="u4-gameover u3f10-gameover" eyebrow="FINAL BATTLE"
            retryLabel={UNIT3_FLOOR10_TEXTS.retry} returnLabel={UNIT3_FLOOR10_TEXTS.toCamp}
            onRetry={() => uiDone.current?.("retry")} onReturnToBaseCamp={() => uiDone.current?.("camp")} />
        )}
        {story && (
          <div className="u3em-dialogue u4-dialogue is-top u3f10-story" data-segment={story.key}>
            <StoryPlayer key={story.key} sequence={story.sequence} playerName={playerName} playerStatus={{ ...playerStatus, currentHp: battle.hp, maxHp: battle.maxHp }}
              presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => storyDone.current?.()} />
          </div>
        )}
        {skippable && <button type="button" className="story-dialogue-skip-button u3f10-skip" data-testid="u3f10-skip" onClick={() => skipRef.current?.()}>건너뛰기</button>}
      </div>
    </div>
  );
}

/** Blue_White_Beam Start (once) → Loop (repeats) → End; the hit point (960, 540) is the boss's eye in the final framing. */
function FinalBeam({ state, onStartEnd }: { state: "start" | "loop" | "end"; onStartEnd: () => void }) {
  const sheet = state === "start" ? FLOOR10_SHEETS["vfx/blue-beam-start"] : state === "loop" ? FLOOR10_SHEETS["vfx/blue-beam-loop"] : FLOOR10_SHEETS["vfx/blue-beam-end"];
  // the sheet's hit point (240, 135) goes on the boss's eye (× 5: the muzzle at the bottom edge ends at y ≈ 1005,
  // behind the six companions — the beam rises from the party, over the ground)
  const hit = 5;
  return <div className="u3f10-final-beam" data-beam={state}>
    <FxSprite key={state} fx={{ id: 0, sheet, x: BOSS_PLACE.eyeX, y: BOSS_PLACE.eyeY, anchor: [240, 135], scale: hit, layer: "screen", loop: state === "loop", onEnd: state === "start" ? onStartEnd : undefined }} />
  </div>;
}

/** The eye beam's cut: the captured screen splits along the cut line, slides apart and comes back (≈ 0.5 s). */
function BeamSlice({ stage, onDone }: { stage: React.RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    const root = stage.current;
    if (!host || !root) { onDone(); return; }
    const capture = captureFloor10Stage(root, { exclude: ".u3f10-hud" });
    const url = capture.toDataURL("image/jpeg", 0.85);
    capture.width = 0; capture.height = 0;
    host.style.setProperty("--slice-url", `url(${url})`);
    const timer = window.setTimeout(onDone, 620);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // cut line of Violet_Eye_Beam_Sweep_Burst in screen space: (0, 324)→(959, 216) on 960×540, ×2, shifted to the eye
  return <div className="u3f10-slice" ref={ref} aria-hidden="true"><div className="is-top" /><div className="is-bottom" /></div>;
}

export { FLOOR10_STANDINGS };
