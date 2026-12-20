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
import { playStaticNoise, playUnit3SfxFile, preloadUnit3SfxFile, startWindLoop, stopAllChapter3Sfx, type Chapter3SfxHandle } from "../../audio/chapter3ProceduralSfx";
import { getItemDefinition } from "../../inventory/itemDefinitions";
import { getPotionHealAmount, type PotionKind } from "../../combat/potionResolver";
import { INDEPENDENCE_RIFLE_HIT_VFX, POWERFUL_IMPACT_VFX, UIBYEONG_HWANDO_SLASH_VFX } from "../../combat/attackVfxDefinitions";
import { drawUnit3Floor10Questions } from "../../../data/chapter3/floor10Questions";
import {
  UNIT3_FLOOR10_SUBTITLES, UNIT3_FLOOR10_TEXTS, UNIT3_FLOOR10_WHITE_CHOICE, unit3Floor10Segment, type Floor10Subtitle, type Unit3Floor10SegmentKey,
} from "../../../data/chapter3/floor10Stories";
import { FLOOR10_CONFIG, FLOOR10_TIMING, FLOOR10_TOTAL_QUESTIONS, type Floor10Phase } from "./floor10Config";
import {
  advanceFinalAttack, applyBossDamage, bossAttacksForPhase, applyPlayerDamage, checkFloor10Survival, createFloor10Battle, dueFloor10Event, finishFloor10Turn, floor10EndingForHope, healFloor10,
  isPhaseFinished, markFloor10Event, markFloor10GameOver, planFloor10Turn, reviveFloor10, startFloor10Phase,
  type AllyId, type DefenseResult, type Floor10BattleState, type Floor10Ending, type TurnPlan,
} from "./floor10Battle";
import {
  FLOOR10_FLASHBACKS, FLOOR10_MAPS, FLOOR10_SCENE_IMAGES, FLOOR10_SFX, FLOOR10_VOICES, SKILL_SFX, partyHitSheet, partyIdleSheet, partySkillSheet, partyStandingSrc, type Floor10SfxId,
} from "./floor10Assets";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";
import { frame1, type Floor10Sheet } from "./floor10Types";
import {
  BossFigure, FogCanvas, FxSprite, MapImg, PartyFormation, Person, WeaponHud, bossIdleSheet, stageStanding,
  type BossLook, type BossPlacement, type Fx, type PartyAction, type WeaponHudHandle,
} from "./Floor10Parts";
import { FLOOR10_BARRIER, FLOOR10_ENCOUNTER, FLOOR10_FIELD, FLOOR10_FORMATION } from "./floor10Layout";
import { captureFloor10Stage, preloadFloor10Images } from "./screenCapture";
import { runScreenShatter, type ShatterHandle } from "./screenShatter";
import { Floor10WhiteSpace, type WhiteSpaceView, WHITE_SPACE_INITIAL } from "./Floor10WhiteSpace";
import { Floor10Ending as Floor10EndingScene } from "./Floor10Ending";
import "./unit3Floor10.css";

/**
 * Phase 11 (+ hotfix 1) · Unit 3 Floor 10 — 최종 결전, the whole floor in one screen:
 *
 *   encounter map → look up → the giant boss through the fog → Screen Shatter (crack → 2 s glow → break) →
 *   boss intro (subtitles) → formation rises → P1 (6, hooded body) → awakening (→ clawed body) → P2 (7) →
 *   white space → field → 소망의 빛 → P3 (12) → final attack (the 소망 gauge empties) → ending A–D (Floor10Ending).
 *
 * Turn (FLOOR10_TIMING): explanation → [correct: weapon (3D dungeon HUD) → 1.5 s → companion | wrong: self hit →
 * boosted companion] → barrier start + loop → 2.5 s → boss attack → block / partial (barrier breaks) / direct →
 * survival check → next. Damage lands on the VFX hit frames, once each (floor10Battle.ts).
 * Every cue runs in a cancellable section: a skip never leaves a timer, a loop sound, a capture or a VFX behind.
 */
export type Floor10DebugStart = "encounter" | "p1" | "p2" | "white" | "p3" | "final" | "endingA" | "endingB" | "endingC" | "endingD" | "epilogue";

export type Unit3Floor10ScreenProps = {
  playerName: string;
  playerStatus: PlayerState;
  potions: { small: number; medium: number };
  equippedWeaponId: string | null;
  /** the 소망 total snapshotted when this Floor 10 entry started (ending + the gauge's starting value) */
  hopeScore: number;
  debugStart?: Floor10DebugStart;
  /** Debug only: forced defence result / companion (never used in normal play) */
  debugForce?: { defense?: DefenseResult; ally?: AllyId; attack?: TurnPlan["counter"]["kind"] };
  onNavigate: (screen: ScreenId) => void;
  onCleared: (ending: Floor10Ending) => void;
  onReturnToCamp: () => void;
};

type Scene = "black" | "encounter" | "intro" | "field" | "white" | "ending";
type Ui = "none" | "command" | "items" | "question" | "gameover" | "final";
type Cam = { zoom: number; x: number; y: number; ms: number };
type Barrier = "none" | "start" | "loop" | "hold" | "break" | "shatter";
type View = {
  scene: Scene;
  curtain: number; curtainMs: number; whiteOut: number; whiteMs: number; dim: number;
  encLook: "level" | "up"; encFog: boolean; encBoss: 0 | 1 | 2; encFacing: "R" | "L" | "mixed"; encCircle: number;
  bossLook: BossLook; bossOpacity: number; bossShake: number; bossVeil: number; bossCrack: boolean; bossInner: null | "souls" | "record" | "light";
  armSweep: null | { side: "left" | "right"; key: number };
  formationUp: boolean; formationMs: number; formationDown: boolean;
  hud: boolean; weapon: boolean; bossBar: boolean;
  cam: Cam; introCam: Cam;
  shake: number; burst: number; redEdge: number;
  hope: boolean; hopeDescend: boolean; flashback: null | { src: string; key: number }; memory: null | { src: string; key: number };
  dark: number;
  action: PartyAction; powerUp: boolean;
  fx: Fx[];
  barrier: Barrier; barrierKey: number;
  subtitle: (Floor10Subtitle & { key: number }) | null;
  defense: null | { result: DefenseResult; key: number };
  floating: null | { text: string; kind: "dmg" | "heal" | "boss"; key: number };
  white: WhiteSpaceView;
  cut: null | { key: number };
  finalBeam: "none" | "start" | "loop" | "end"; finalPulse: number; finalBright: boolean;
  ending: Floor10Ending | null;
};
const FIELD_CAM: Cam = { zoom: 1, x: 960, y: 540, ms: 0 };
const placeFor = (look: BossLook): BossPlacement => (look === "hooded" ? FLOOR10_FIELD.boss.p1 : FLOOR10_FIELD.boss.p2);
const lookForPhase = (phase: Floor10Phase): BossLook => (phase === 1 ? "hooded" : "clawed");
const initialView = (): View => ({
  scene: "black", curtain: 1, curtainMs: 0, whiteOut: 0, whiteMs: 0, dim: 0,
  encLook: "level", encFog: false, encBoss: 0, encFacing: "R", encCircle: 0,
  bossLook: "hooded", bossOpacity: 1, bossShake: 0, bossVeil: 0, bossCrack: false, bossInner: null, armSweep: null,
  formationUp: false, formationMs: 0, formationDown: false, hud: false, weapon: false, bossBar: false,
  cam: FIELD_CAM, introCam: FIELD_CAM, shake: 0, burst: 0, redEdge: 0,
  hope: false, hopeDescend: false, flashback: null, memory: null, dark: 0,
  action: null, powerUp: false, fx: [], barrier: "none", barrierKey: 0, subtitle: null, defense: null, floating: null,
  white: WHITE_SPACE_INITIAL, cut: null, finalBeam: "none", finalPulse: 0, finalBright: false, ending: null,
});

type Section = { cancelled: boolean; timers: Set<number>; reject: Set<(error: Error) => void> };
class Cancelled extends Error {}
const POTION_ITEM: Record<PotionKind, string> = { smallPotion: "potion-small", mediumPotion: "potion-medium" };

/** the equipped weapon's own hit VFX (the same sheets the 3D dungeon uses) */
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
const HEAL_SHEET: Floor10Sheet = { frameW: 128, frameH: 96, frames: 12, fps: 15, loop: false, meta: { pivot: [64, 48] },
  pages: [{ src: `${import.meta.env.BASE_URL}assets/chapter3/floor6/vfx/healing-start-12f.png`, cols: 4, rows: 3, frames: 12 }] };
/** the Floor 3 barrier impact (128 × 256 cells, 5 × 2): the 「방어 성공」 flash where the attack meets the barrier */
const BARRIER_IMPACT_SHEET: Floor10Sheet = { frameW: 128, frameH: 256, frames: 10, fps: 16, loop: false, meta: { pivot: [64, 128] },
  pages: [{ src: `${import.meta.env.BASE_URL}assets/chapter3/floor3/vfx/barrier-impact-10f.png`, cols: 5, rows: 2, frames: 10 }] };

export function Unit3Floor10Screen({ playerName, playerStatus, potions: startPotions, equippedWeaponId, hopeScore, debugStart, debugForce, onNavigate, onCleared, onReturnToCamp }: Unit3Floor10ScreenProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const weaponRef = useRef<WeaponHudHandle>(null);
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
  /** the final attack: 0 → 1 progress; the gauge shows the 소망 score × (1 − progress) — display only */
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
  const busy = useRef(false);
  const finalInput = useRef({ holding: false, taps: 0, progress: 0, started: 0, lastPulse: 0 });
  const attemptStart = useRef({ hp: playerStatus.currentHp, potions: startPotions });
  const callbacks = useRef({ onCleared, onReturnToCamp });
  callbacks.current = { onCleared, onReturnToCamp };
  const pendingSkill = useRef<{ ally: AllyId; onFrame: (index: number) => void; onEnd: () => void } | null>(null);
  const armEnd = useRef<(() => void) | null>(null);
  const cutDone = useRef<(() => void) | null>(null);
  const ending = useMemo(() => floor10EndingForHope(hopeScore), [hopeScore]);
  const weaponSheet = useMemo(() => weaponHitSheet(equippedWeaponId), [equippedWeaponId]);
  const nextKey = () => (keyRef.current += 1);
  const finalLocked = useRef(false);
  const debugForceRef = useRef<{ defense?: DefenseResult; ally?: AllyId; attack?: TurnPlan["counter"]["kind"] } | undefined>(undefined);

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
  /** any sound handle of this screen: stopped by skips / cancels (file sounds remove themselves when they end) */
  const track = <H extends Chapter3SfxHandle>(handle: H): H => {
    sounds.current.add(handle);
    const ended = (handle as Chapter3SfxHandle & { ended?: Promise<void> }).ended;
    if (ended) void ended.then(() => sounds.current.delete(handle));
    return handle;
  };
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
      if (sectionRef.current) sectionRef.current.cancelled = true;
      sectionRef.current?.timers.forEach((id) => window.clearTimeout(id));
      shatter.current?.cancel();
      stopAllChapter3Sfx(150);
    };
  }, []);

  /* ------------------------------------------------------------ view helpers */
  const set = (update: (current: View) => View) => { if (!unmounted.current) setView(update); };
  const patch = (value: Partial<View>) => set((current) => ({ ...current, ...value }));
  const curtain = (value: number, ms: number) => patch({ curtain: value, curtainMs: ms });
  const bump = (key: "shake" | "burst" | "redEdge" | "bossShake") => set((current) => ({ ...current, [key]: current[key] + 1 }));
  const removeFx = (id: number) => set((current) => ({ ...current, fx: current.fx.filter((f) => f.id !== id) }));

  /* ------------------------------------------------------------ sections (skip / cancel) */
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    const id = window.setTimeout(() => { section.timers.delete(id); section.reject.delete(reject); if (section.cancelled) reject(new Cancelled()); else resolve(); }, ms);
    section.timers.add(id); section.reject.add(reject);
  });
  const guard = <T,>(promise: Promise<T>) => new Promise<T>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    section.reject.add(reject);
    promise.then((value) => { section.reject.delete(reject); if (section.cancelled) reject(new Cancelled()); else resolve(value); }, reject);
  });
  /** everything temporary of the scene: VFX, captures, cut, barrier, subtitles, camera offsets */
  const clearTransient = () => {
    shatter.current?.cancel(); shatter.current = null;
    pendingSkill.current = null; armEnd.current = null; cutDone.current = null;
    set((current) => ({ ...current, fx: [], subtitle: null, action: null, powerUp: false, armSweep: null, defense: null, floating: null, cut: null,
      barrier: "none", flashback: null, memory: null, bossInner: null, bossVeil: 0, formationDown: false, finalBright: false }));
  };
  const cancelSection = () => {
    const section = sectionRef.current;
    sectionRef.current = null;
    if (section) {
      section.cancelled = true;
      section.timers.forEach((id) => window.clearTimeout(id));
      section.reject.forEach((reject) => reject(new Cancelled()));
    }
    storyDone.current = null; uiDone.current = null; skipRef.current = null; busy.current = false;
    setStory(null); setSkippable(false);
    clearTransient();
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
  const say = (key: Unit3Floor10SegmentKey) => new Promise<void>((resolve, reject) => {
    const sequence = unit3Floor10Segment(key);
    const current = sectionRef.current;
    if (!current || current.cancelled) { reject(new Cancelled()); return; }
    if (!sequence) { resolve(); return; }
    current.reject.add(reject);
    storyDone.current = () => { storyDone.current = null; current.reject.delete(reject); setStory(null); if (current.cancelled) reject(new Cancelled()); else resolve(); };
    setStory({ key: `${key}-${attempt}-${nextKey()}`, sequence });
  });
  const waitUi = <T,>(mode: Ui) => new Promise<T>((resolve, reject) => {
    const current = sectionRef.current;
    if (!current || current.cancelled) { reject(new Cancelled()); return; }
    setUi(mode);
    current.reject.add(reject);
    uiDone.current = (value) => { uiDone.current = null; current.reject.delete(reject); setUi("none"); resolve(value as T); };
  });
  const nameIn = (text: string) => text.replaceAll("(플레이어 이름)", playerName.trim() || "플레이어");
  /** subtitle lines (no dialogue box / portrait); with a voice file a line lasts the real voice length */
  const subtitles = async (lines: readonly Floor10Subtitle[], opts: { keep?: boolean } = {}) => {
    for (const line of lines) {
      set((current) => ({ ...current, subtitle: { ...line, text: nameIn(line.text), key: nextKey() } }));
      const url = line.voice ? FLOOR10_VOICES[line.voice] : null;
      if (url) {
        const handle = track(playUnit3SfxFile(url, { level: 0.8 }));
        await guard(handle.ended);
        await wait(250);
      } else await wait(FLOOR10_TIMING.subtitle.baseMs + line.text.length * FLOOR10_TIMING.subtitle.perCharMs);
    }
    if (!opts.keep) set((current) => ({ ...current, subtitle: null }));
  };
  /** one-shot VFX; resolves at its end. `hitFrame` (0-based) calls onHit once. */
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
  const resetAttempt = () => {
    commitBattle(createFloor10Battle({ hp: attemptStart.current.hp, maxHp: playerStatus.maxHp }));
    setPotions(attemptStart.current.potions); potionsRef.current = attemptStart.current.potions;
    setQuestions(drawUnit3Floor10Questions(FLOOR10_TOTAL_QUESTIONS));
    setAttempt((value) => value + 1);
    bossClock.current = performance.now();
    setUi("none");
    set(() => ({ ...initialView() }));
  };
  const questionIndex = (state: Floor10BattleState) =>
    (state.phase === 1 ? 0 : state.phase === 2 ? FLOOR10_CONFIG.questions.p1 : FLOOR10_CONFIG.questions.p1 + FLOOR10_CONFIG.questions.p2) + state.answeredInPhase;
  /** every image of the battle, decoded before it starts (Idle AND Skill of all six → no first-use load) */
  const battleImages = () => [
    ...FLOOR10_SCENE_IMAGES.bossfield,
    ...(["boss/hooded-idle", "boss/clawed-idle", "boss/clawed-idle-no-armL", "boss/clawed-idle-no-armR", "boss/armsweep-back", "boss/armsweep-front",
      "vfx/barrier-start", "vfx/barrier-loop", "vfx/barrier-break", "vfx/claw-hand", "vfx/claw-trail", "vfx/eye-charge", "vfx/eye-sweep",
      "vfx/debris-circleback", "vfx/debris-debris", "vfx/debris-circlefront", "vfx/debris-ground", "vfx/deneb-cast"] as const).flatMap((k) => FLOOR10_SHEETS[k].pages.map((p) => p.src)),
    ...(["aron", "kaiden", "luna", "kapp", "theo", "deneb"] as AllyId[]).flatMap((a) => [...partyIdleSheet(a).pages, ...partySkillSheet(a).pages, ...partyHitSheet(a).pages].map((p) => p.src)),
    ...weaponSheet.pages.map((p) => p.src), HEAL_SHEET.pages[0].src, BARRIER_IMPACT_SHEET.pages[0].src,
  ];

  /* ============================================================ encounter → shatter → intro → formation */
  const runEncounter = () => section(async () => {
    patch({ scene: "encounter", curtain: 1, curtainMs: 0, encLook: "level", encBoss: 0, encFacing: "R", bossLook: "hooded" });
    void fadeOutBgm(1200);
    await guard(preloadFloor10Images([...FLOOR10_SCENE_IMAGES.encounter, ...FLOOR10_SHEETS["boss/hooded-idle"].pages.map((p) => p.src), FLOOR10_SHEETS["vfx/deneb-cast"].pages[0].src]));
    void preloadFloor10Images(battleImages(), 20000);
    track(startWindLoop(0.18, 1800));
    curtain(0, 1400);
    await wait(1500);
    await say("enc1");
    // looking around (facing changes), no free movement
    patch({ encFacing: "L" }); await wait(700); patch({ encFacing: "mixed" }); await wait(700); patch({ encFacing: "R" }); await wait(400);
    await say("enc2");
    await wait(1200);
    sfx("rumble", { level: 0.3 });
    patch({ encFog: true });
    await wait(1400);
    await say("enc3");
    // look up (≈ 2 s): ground · mid · foreground · people as one group, shrunk from the bottom and moved down
    patch({ encLook: "up" });
    sfx("rumble", { level: 0.42 });
    await wait(FLOOR10_ENCOUNTER.lookUp.ms + 200);
    // the giant boss behind the fog: outline first, then the fog clears (≈ 3 s)
    patch({ encBoss: 1 });
    await wait(1500);
    patch({ encBoss: 2 });
    await wait(1700);
    await say("enc4");
    // the blue defence circle in front of the party (데네브's Magic_Circle_Cast)
    sfx("denebCast");
    set((c) => ({ ...c, encCircle: c.encCircle + 1 }));
    await wait(900);
    await say("enc5");
    await runShatter();
    await runIntro();
  }, () => { stopSounds(100); void startBattleFromSkip(); });

  /** Screen Shatter: the real last frame of the event map cracks, its glow rises for 2 s, then it breaks. */
  const runShatter = async () => {
    const stage = stageRef.current;
    if (!stage) return;
    setStory(null);
    await wait(60);
    const capture = captureFloor10Stage(stage, { exclude: ".u3f10-subtitle, .u3f10-story" });
    // the boss field is prepared under the capture (P1 boss, intro framing; the formation is still below)
    patch({ scene: "intro", introCam: FIELD_CAM, formationUp: false, formationMs: 0, hud: false, weapon: false, bossBar: false, bossLook: "hooded", bossOpacity: 1 });
    await wait(30);
    const handle = runScreenShatter(stage, capture, {
      impact: { x: 0.5, y: 0.34 }, pieces: 58, timing: FLOOR10_TIMING.shatter,
      onCrack: () => sfx("screenCrack"), onShatter: () => sfx("screenShatter"),
    });
    shatter.current = handle;
    await guard(handle.done);
    shatter.current = null;
  };

  /** Boss intro (sky, far, P1 boss only): right side → 아론 / 테오, left side → 데네브, zoom out, scream. */
  const runIntro = async () => {
    patch({ scene: "intro", bossLook: "hooded" });
    bgm("unit3-boss12", 300, { fadeInMs: 2500 });
    const p = FLOOR10_FIELD.boss.p1;
    patch({ introCam: { zoom: 2.2, x: p.eyeX + 300, y: p.eyeY + 200, ms: 1400 } });
    await wait(1500);
    await subtitles(UNIT3_FLOOR10_SUBTITLES.introRight);
    patch({ introCam: { zoom: 2.2, x: p.eyeX - 300, y: p.eyeY + 220, ms: 1400 } });
    await wait(1500);
    await subtitles(UNIT3_FLOOR10_SUBTITLES.introLeft);
    // slow zoom out, then fast halfway through 데네브's last line
    patch({ introCam: { zoom: 1.7, x: 960, y: 480, ms: 1800 } });
    const line = subtitles(UNIT3_FLOOR10_SUBTITLES.introFull).catch(() => undefined);
    await wait(1300);
    patch({ introCam: { zoom: 1, x: 960, y: 540, ms: 500 } });
    await line;
    sfx("bossScream");
    bump("shake"); bump("burst"); bump("bossShake");
    await wait(2000);
    await raiseFormation();
  };

  /** Ground + the six back sprites rise from below as one group; then weapon, HP, boss HP, items, quiz. */
  const raiseFormation = async () => {
    await preloadFloor10Images(battleImages(), 12000);
    patch({ scene: "field", cam: FIELD_CAM, formationUp: true, formationMs: 1300 });
    await wait(1400);
    patch({ weapon: true });
    await wait(350);
    patch({ hud: true, bossBar: true });
    await wait(400);
    void startPhase(1, true);
  };

  /** skip of the encounter / intro: the formed P1 battle; BGM started once, nothing left behind */
  const startBattleFromSkip = async () => {
    bgm("unit3-boss12", 200, { fadeInMs: 800 });
    patch({ scene: "field", curtain: 0, curtainMs: 0, cam: FIELD_CAM, introCam: FIELD_CAM, formationUp: true, formationMs: 0, weapon: true, hud: true, bossBar: true,
      bossLook: "hooded", encLook: "level", encBoss: 0, dark: 0, hope: false });
    void startPhase(1, true);
  };

  /* ============================================================ battle loop */
  const startPhase = (phase: Floor10Phase, fresh = false) => section(async () => {
    if (!fresh || battleRef.current.phase !== phase) commitBattle(startFloor10Phase(battleRef.current, phase));
    patch({ scene: "field", hud: true, weapon: true, bossBar: true, formationUp: true, hope: phase === 3, bossLook: lookForPhase(phase), dark: 0 });
    await preloadFloor10Images(battleImages(), 12000);
    await runDueEvent();
    await battleLoop();
  });

  const battleLoop = async () => {
    for (;;) {
      const state = battleRef.current;
      if (state.gameOver) return;
      if (isPhaseFinished(state)) { await afterPhase(state.phase); return; }
      const choice = await waitUi<"attack" | "item">("command");
      if (choice === "item") { await waitUi<void>("items"); continue; }
      answerLock.current = false;
      setQuestionKey((value) => value + 1);
      const correct = await waitUi<boolean>("question");
      busy.current = true;
      await runTurn(correct);
      busy.current = false;
      if (battleRef.current.gameOver) return;
      await runDueEvent();
    }
  };

  const runTurn = async (correct: boolean) => {
    const plan = planFloor10Turn(battleRef.current, correct);
    // Debug starts only: a forced defence result / companion (window.__aaF10Debug.force); normal play never reads it
    const force = debugForce ?? (debugStart ? debugForceRef.current : undefined);
    if (force?.defense) plan.counter = { ...plan.counter, defense: force.defense, damage: debugCounterDamage(plan, force.defense) };
    if (force?.ally) plan.ally = force.ally;
    if (force?.attack && bossAttacksForPhase(battleRef.current.phase).includes(force.attack)) plan.counter = { ...plan.counter, kind: force.attack };
    const T = FLOOR10_TIMING.turn;
    await wait(T.beforePlayerAttack);
    if (plan.correct) {
      await playerAttack(plan);
      await wait(T.playerToAlly);
    } else {
      await wrongHit(plan);
      await survival();
    }
    await allyAttack(plan);
    await bossCounter(plan);
    await survival();
    commitBattle(finishFloor10Turn(battleRef.current, plan));
  };
  /** Debug only: the damage of a forced defence result (same formula) */
  const debugCounterDamage = (_plan: TurnPlan, defense: DefenseResult) => {
    const direct = Math.max(1, Math.round(battleRef.current.baseMaxHp * FLOOR10_CONFIG.counterPct[`p${battleRef.current.phase}`]));
    return defense === "block" ? 0 : defense === "direct" ? direct : Math.max(1, Math.round(direct * FLOOR10_CONFIG.defense.partialShare));
  };

  const hitBoss = (stepId: string, amount: number) => {
    const before = battleRef.current;
    const next = applyBossDamage(before, stepId, amount);
    if (next === before) return;
    commitBattle(next);
    floating(`-${amount}`, "boss");
    bump("bossShake");
  };
  const hitPlayer = (stepId: string, amount: number) => {
    const before = battleRef.current;
    const next = applyPlayerDamage(before, stepId, amount);
    if (next === before) return;
    commitBattle(next);
    sfx("hit");
    bump("redEdge"); bump("shake");
    weaponRef.current?.recoil();
    floating(`-${amount}`, "dmg");
  };

  const playerAttack = async (plan: TurnPlan) => {
    const place = placeFor(viewRef.current.bossLook);
    const sheet = weaponSheet;
    const scale = 560 / Math.max(sheet.frameW, sheet.frameH);
    let vfx: Promise<void> = Promise.resolve();
    // the dungeon weapon swing; its hit moment starts the weapon's hit VFX, which applies the damage on its hit frame
    await weaponRef.current?.attack(() => {
      vfx = playFx({ sheet, x: place.eyeX, y: place.eyeY + 140, scale, layer: "field", className: `is-weapon-hit${battleRef.current.phase === 3 ? " is-hope" : ""}`,
        hitFrame: Math.floor(sheet.frames / 3), onHit: () => { sfx("hit", { level: 0.35 }); hitBoss(`${plan.turnId}:player`, plan.playerAttack); } });
    });
    await vfx;
    if (!battleRef.current.applied.includes(`${plan.turnId}:player`)) hitBoss(`${plan.turnId}:player`, plan.playerAttack);
  };

  const wrongHit = async (plan: TurnPlan) => {
    hitPlayer(`${plan.turnId}:wrong`, plan.wrongHit);
    await wait(FLOOR10_TIMING.turn.afterWrongHit);
  };

  const allyAttack = async (plan: TurnPlan) => {
    const ally = plan.ally;
    const key = nextKey();
    const hope = battleRef.current.phase === 3;
    const place = placeFor(viewRef.current.bossLook);
    let skillDone: () => void = () => undefined;
    const skillEnded = new Promise<void>((resolve) => { skillDone = resolve; });
    let hitStarted = false;
    let hitDone: () => void = () => undefined;
    const hitEnded = new Promise<void>((resolve) => { hitDone = resolve; });
    const hitSheet = partyHitSheet(ally);
    const startHit = () => {
      if (hitStarted) return;
      hitStarted = true;
      const jitter = { x: (Math.random() - 0.5) * 240, y: 120 + (Math.random() - 0.5) * 140 };
      const scale = (ally === "aron" ? 640 : 380) / hitSheet.frameW * (plan.boosted ? 1.35 : 1);
      const sfxFrame = Number(hitSheet.meta.sfxFrame ?? (hitSheet.meta.sfxFrames as number[] | undefined)?.[0] ?? 1);
      sfx(SKILL_SFX[ally]);
      void playFx({ sheet: hitSheet, x: place.eyeX + jitter.x, y: place.eyeY + jitter.y, scale, layer: "field", className: `is-ally-hit${hope ? " is-hope" : ""}`,
        hitFrame: frame1(sfxFrame), onHit: () => hitBoss(`${plan.turnId}:ally`, plan.allyDamage) }).then(hitDone);
    };
    if (ally === "deneb") {
      sfx("denebCast");
      const slot = FLOOR10_FORMATION.deneb;
      void playFx({ sheet: FLOOR10_SHEETS["vfx/deneb-cast"], x: slot.x, y: slot.feetY - 120, scale: 2.0, layer: "field", className: hope ? "is-hope" : "" });
    }
    const skillSheet = partySkillSheet(ally);
    pendingSkill.current = { ally, onFrame: (index) => { if (index >= Math.floor(skillSheet.frames * 0.55)) startHit(); }, onEnd: () => { startHit(); skillDone(); } };
    set((current) => ({ ...current, action: { ally, key, boosted: plan.boosted } }));
    await guard(skillEnded);
    pendingSkill.current = null;
    set((current) => ({ ...current, action: null }));
    await guard(Promise.race([hitEnded, new Promise<void>((resolve) => window.setTimeout(resolve, 2500))]));
    if (!battleRef.current.applied.includes(`${plan.turnId}:ally`)) hitBoss(`${plan.turnId}:ally`, plan.allyDamage);
  };

  /** barrier (Giant_Barrier) start → loop → hold; the impact decides: block (holds) / partial (breaks) / direct */
  const raiseBarrier = async () => {
    set((c) => ({ ...c, barrier: "start", barrierKey: c.barrierKey + 1 }));
    sfx("barrierStart");
    await wait(Math.round((FLOOR10_SHEETS["vfx/barrier-start"].frames / FLOOR10_SHEETS["vfx/barrier-start"].fps) * 1000));
    patch({ barrier: "loop" });
    await wait(FLOOR10_TIMING.turn.barrierHold);
  };
  /** the impact on the barrier (no break SFX on Floor 10 — hotfix 1: removed) */
  const barrierImpact = (plan: TurnPlan, at: { x: number; y: number }) => {
    const result = plan.counter.defense;
    set((current) => ({ ...current, defense: { result, key: nextKey() } }));
    if (result === "block") {
      void playFx({ sheet: BARRIER_IMPACT_SHEET, x: at.x, y: at.y, scale: 2.4, layer: "screen", className: "is-barrier-impact" });
      sfx("impact", { level: 0.25 });
    } else {
      patch({ barrier: result === "partial" ? "break" : "shatter" });
      if (plan.counter.damage > 0) hitPlayer(`${plan.turnId}:counter`, plan.counter.damage);
    }
  };
  const lowerBarrier = async () => {
    const b = viewRef.current.barrier;
    if (b === "loop" || b === "start" || b === "hold") { patch({ barrier: "hold" }); await wait(450); }
    else await wait(b === "break" ? 1300 : 750);
    patch({ barrier: "none" });
  };

  const bossCounter = async (plan: TurnPlan) => {
    if (battleRef.current.enemyDamageOver) return;
    await wait(FLOOR10_TIMING.turn.allyToBarrier);
    await raiseBarrier();
    const kind = plan.counter.kind;
    const look = viewRef.current.bossLook;
    const place = placeFor(look);
    if (kind === "claw") {
      // the screen claw (hand + trail), mirrored on alternate turns; the clawed body also sweeps its own arm
      const flip = plan.counter.side === "left";
      sfx("claw");
      const armDone = look === "clawed" ? new Promise<void>((resolve) => { armEnd.current = resolve; }) : Promise.resolve();
      if (look === "clawed") set((current) => ({ ...current, armSweep: { side: plan.counter.side, key: nextKey() } }));
      void playFx({ sheet: FLOOR10_SHEETS["vfx/claw-trail"], x: 0, y: 0, anchor: [0, 0], scale: 4, flip, layer: "screen" });
      await playFx({ sheet: FLOOR10_SHEETS["vfx/claw-hand"], x: 0, y: 0, anchor: [0, 0], scale: 4, flip, layer: "screen", hitFrame: frame1(8),
        onHit: () => barrierImpact(plan, { x: flip ? 1300 : 620, y: 560 }) });
      await guard(Promise.race([armDone, new Promise<void>((resolve) => window.setTimeout(resolve, 1500))]));
      set((current) => ({ ...current, armSweep: null }));
    } else if (kind === "debris") {
      sfx("rumble", { level: 0.35 });
      const layers = ["vfx/debris-circleback", "vfx/debris-debris", "vfx/debris-circlefront", "vfx/debris-ground"] as const;
      await Promise.all(layers.map((k) => playFx({ sheet: FLOOR10_SHEETS[k], x: 0, y: 0, anchor: [0, 0], scale: 4, layer: "screen",
        ...(k === "vfx/debris-debris" ? { hitFrame: frame1(35), onHit: () => { sfx("debrisImpact"); barrierImpact(plan, { x: 960, y: 640 }); } } : {}) })));
    } else {
      // eye beam: charge on the eye → the sweep (beam + trace + bursts, over everything but the UI) → the cut
      sfx("eyeCharge");
      await playFx({ sheet: FLOOR10_SHEETS["vfx/eye-charge"], x: place.eyeX, y: place.eyeY, scale: place.scale * 1.6, layer: "screen", className: "is-eye-charge" });
      sfx("beamSweep");
      const sweep = FLOOR10_SHEETS["vfx/eye-sweep"];
      const eye = (sweep.meta.eye as number[]) ?? [480, 135];
      const markers = (sweep.meta.markers as Record<string, number>) ?? {};
      const cut = new Promise<void>((resolve) => { cutDone.current = resolve; });
      await playFx({ sheet: sweep, x: place.eyeX, y: place.eyeY, anchor: [eye[0], eye[1]], scale: 2, layer: "screen", className: "is-eye-beam",
        hitFrame: frame1(markers.traceStart ?? 14),
        onHit: () => { barrierImpact(plan, { x: 960, y: 600 }); set((c) => ({ ...c, cut: { key: nextKey() } })); sfx("beamBurst"); } });
      await guard(cut);
    }
    await lowerBarrier();
    await wait(FLOOR10_TIMING.turn.afterImpact - 450);
    set((current) => ({ ...current, defense: null }));
  };

  /** survival check after every damaging step: revive (≤ 2) or the game over */
  const survival = async () => {
    const check = checkFloor10Survival(battleRef.current);
    if (check === "alive") return;
    if (check === "gameOver") {
      commitBattle(markFloor10GameOver(battleRef.current));
      setStory(null);
      clearTransient();
      patch({ hud: false });
      const choice = await waitUi<"retry" | "camp">("gameover");
      if (choice === "retry") retry();
      else { stopSounds(100); void fadeOutBgm(700); callbacks.current.onReturnToCamp(); }
      throw new Cancelled();
    }
    // revive: pause, fade to black, heal VFX + SFX, 50 % HP, fade back, resume the interrupted turn
    curtain(1, 450);
    await wait(650);
    const { state } = reviveFloor10(battleRef.current);
    sfx("heal");
    commitBattle(state);
    floating(`+${state.hp}`, "heal");
    patch({ curtain: 0, curtainMs: 600 });
    await playFx({ sheet: HEAL_SHEET, x: 960, y: 760, scale: 7, layer: "screen", className: "is-revive-heal" });
  };

  const retry = () => {
    cancelSection();
    stopSounds(100);
    resetAttempt();
    void startBattleFromSkip();
  };

  /* ============================================================ events (exact counts) */
  /** boss-speech focus: framing, HUD, weapon, group offset saved and restored exactly */
  const focusBoss = async () => {
    const saved = { cam: viewRef.current.cam, hud: viewRef.current.hud, weapon: viewRef.current.weapon, bossBar: viewRef.current.bossBar };
    const place = placeFor(viewRef.current.bossLook);
    patch({ hud: false, weapon: false, bossBar: false, formationDown: true, cam: { zoom: 1.35, x: place.eyeX, y: place.eyeY + 140, ms: 700 } });
    await wait(750);
    return async () => {
      patch({ ...saved, formationDown: false, cam: { ...saved.cam, ms: 650 } });
      await wait(700);
    };
  };
  const runDueEvent = async () => {
    const key = dueFloor10Event(battleRef.current);
    if (!key) return;
    commitBattle(markFloor10Event(battleRef.current, key));
    const S = UNIT3_FLOOR10_SUBTITLES;
    switch (key) {
      case "p1-0": await subtitles(S.p1Start); break;
      case "p1-3": {
        const restore = await focusBoss();
        set((c) => ({ ...c, bossInner: "light" }));
        await subtitles(S.p1After3);
        set((c) => ({ ...c, bossInner: null }));
        await restore();
        break;
      }
      case "p1-6": await awaken(); break;
      case "p2-3": {
        track(playStaticNoise(0.14, 600));
        await subtitles(S.p2After3a);
        bump("bossShake");
        const restore = await focusBoss();
        await subtitles(S.p2After3b);
        await restore();
        await subtitles(S.p2After3c);
        break;
      }
      case "p2-5": {
        set((c) => ({ ...c, memory: { src: FLOOR10_FLASHBACKS.records, key: nextKey() } }));
        await subtitles(S.p2After5);
        set((c) => ({ ...c, memory: null }));
        break;
      }
      case "p2-7": break; // → the white space (afterPhase)
      case "p3-0": break; // played by the 3rd phase start
      case "p3-3": await memoryEvent("p3m3", FLOOR10_FLASHBACKS.sharing, true); break;
      case "p3-6": {
        await memoryEvent("p3m6", FLOOR10_FLASHBACKS.classroom, false);
        patch({ barrier: "loop" }); bump("shake");
        await subtitles(S.p3After6);
        patch({ barrier: "none" });
        break;
      }
      case "p3-9": {
        await memoryEvent("p3m9", FLOOR10_FLASHBACKS.familyName, false);
        set((c) => ({ ...c, bossInner: "souls" }));
        await subtitles(S.p3After9);
        set((c) => ({ ...c, bossInner: null }));
        break;
      }
      case "p3-12": break; // → the final attack (afterPhase)
    }
  };
  const memoryEvent = async (segment: Unit3Floor10SegmentKey, src: string, duck: boolean) => {
    patch({ hud: false, weapon: false });
    if (duck) setBgmLevel(0.45, 700, "unit3-boss3");
    set((c) => ({ ...c, memory: { src, key: nextKey() } }));
    await wait(900);
    await say(segment);
    set((c) => ({ ...c, memory: null }));
    await wait(500);
    if (duck) setBgmLevel(1, 900, "unit3-boss3");
    patch({ hud: true, weapon: true });
  };

  /** P1 → P2 (once): crack and light, focus, the boss speaks, veil, the body changes, the new boss spreads. */
  const awaken = async () => {
    patch({ hud: false, weapon: false, bossBar: false, bossCrack: true });
    await wait(1200);
    const restore = await focusBoss();
    await subtitles(UNIT3_FLOOR10_SUBTITLES.awaken1);
    sfx("rumble", { level: 0.4 });
    patch({ bossVeil: 1 });
    await wait(1300);
    patch({ bossLook: "clawed", bossCrack: false });
    bossClock.current = performance.now();
    await wait(300);
    patch({ bossVeil: 0 });
    sfx("bossScream", { level: 0.45 }); bump("burst"); bump("bossShake");
    await wait(1300);
    await subtitles(UNIT3_FLOOR10_SUBTITLES.awaken2);
    await restore();
  };

  const afterPhase = async (phase: Floor10Phase) => {
    if (phase === 1) { void startPhase(2); return; }
    if (phase === 2) { void runPhase2End(); return; }
    void runFinalAttack();
  };

  /* ============================================================ P2 end → white space → field → 소망의 빛 → P3 */
  const runPhase2End = () => section(async () => {
    sfx("bossScream");
    bump("bossShake"); bump("shake");
    patch({ hud: false, weapon: false, bossBar: false });
    await wait(1200);
    set((c) => ({ ...c, bossInner: "light" }));
    void fadeOutBgm(3500);
    await subtitles(UNIT3_FLOOR10_SUBTITLES.p2After7);
    patch({ whiteOut: 1, whiteMs: 1600 });
    await wait(1700);
    await runWhiteSpace();
  }, () => { void skipToPhase3(); });

  const W = (v: Partial<WhiteSpaceView>) => set((c) => ({ ...c, white: { ...c.white, ...v } }));
  const runWhiteSpace = async () => {
    clearTransient();
    patch({ scene: "white", white: { ...WHITE_SPACE_INITIAL, shown: true } });
    patch({ whiteOut: 0, whiteMs: 1400 });
    await wait(1500);
    await say("white1");
    W({ souls: 1 }); await wait(1300);
    await say("white2");
    W({ speaking: 0 });
    await say("soul1a");
    sfx("lullaby");
    await say("soul1b");
    await say("soul1c");
    W({ speaking: null, camX: 1 }); await wait(1600);
    W({ souls: 2, speaking: 1 }); await wait(1300);
    await say("soul2a");
    W({ speaking: null, camX: 2 }); await wait(1600);
    W({ souls: 3, speaking: 2 }); await wait(1300);
    await say("soul3a");
    await say("soul3b");
    // 수없이 많은 사람들: dialogue hidden, slow zoom out over the souls; the phase-3 theme's first 13 s, very quiet
    W({ speaking: null });
    bgm("unit3-boss3", 0, { loopRegion: FLOOR10_CONFIG.bgm.whiteSpaceLoop, level: FLOOR10_CONFIG.bgm.whiteSpaceLevel, fadeInMs: 6000 });
    W({ many: true, camX: 3 });
    await wait(4600);
    W({ camX: 4 });
    await wait(1800);
    await say("truth1");
    W({ speaking: 0 }); await say("truth2");
    W({ speaking: 2 }); await say("truth3");
    W({ speaking: 1 }); await say("truth4");
    W({ speaking: null });
    sfx("silhouetteFlash");
    set((c) => ({ ...c, white: { ...c.white, flash: c.white.flash + 1 } }));
    await wait(1300);
    await say("truth5");
    W({ choice: true });
    await waitUi<void>("none");
    W({ choice: false, speaking: 0 }); await say("answer1");
    W({ speaking: 1 }); await say("answer2");
    W({ speaking: 2 }); await say("answer3");
    W({ speaking: null });
    await say("trapped1");
    W({ unstable: true });
    sfx("soulSwallow");
    await wait(1200);
    await say("trapped2");
    W({ reach: true });
    await wait(900);
    patch({ whiteOut: 1, whiteMs: 1500 });
    await wait(1600);
    // back to the field (the P2 look), HP / potions as they were; no HUD, weapon, quiz or damage yet
    patch({ scene: "field", white: WHITE_SPACE_INITIAL, bossLook: "clawed", formationUp: true, formationMs: 0, cam: FIELD_CAM, hud: false, weapon: false, bossBar: false });
    patch({ whiteOut: 0, whiteMs: 2400 });
    await wait(2400);
    await say("rescue1");
    set((c) => ({ ...c, bossInner: "souls" }));
    await wait(1200);
    await say("rescue2");
    set((c) => ({ ...c, bossInner: null }));
    await runHopeLight();
  };
  const answerWhiteChoice = () => { uiDone.current?.(); };

  /** 소망의 빛: dark layer, blue light descends (bloom on the light only), flashbacks, the light reaches the boss */
  const runHopeLight = async () => {
    patch({ dark: 1 });
    await wait(1400);
    patch({ hopeDescend: true });
    sfx("nameRise", { level: 0.4 });
    await wait(2200);
    await say("hope1");
    for (const src of [FLOOR10_FLASHBACKS.sharing, FLOOR10_FLASHBACKS.classroom, FLOOR10_FLASHBACKS.familyName]) {
      set((c) => ({ ...c, flashback: { src, key: nextKey() } }));
      await wait(1900);
    }
    set((c) => ({ ...c, flashback: null }));
    await say("hope2");
    await wait(900);
    await say("hope3");
    patch({ hope: true });
    set((c) => ({ ...c, bossInner: "light" }));
    sfx("bossScream"); bump("bossShake");
    await wait(1600);
    set((c) => ({ ...c, bossInner: null }));
    await say("hope4");
    await startPhase3Intro();
  };

  /** 3페이즈 시작: the theme stops briefly and comes back fast from 50 s (then the whole 0–2:00 loop) */
  const startPhase3Intro = async () => {
    void fadeOutBgm(500);
    await wait(650);
    playBgm("unit3-boss3", undefined, { loop: true, volume: 0.42, fadeInMs: 700, startAt: FLOOR10_CONFIG.bgm.phase3StartAt, loopRegion: FLOOR10_CONFIG.bgm.phase3Loop });
    setBgmLoopRegion("unit3-boss3", FLOOR10_CONFIG.bgm.phase3Loop);
    const restore = await focusBoss();
    void playFx({ sheet: FLOOR10_SHEETS["vfx/eye-charge"], x: placeFor("clawed").eyeX, y: placeFor("clawed").eyeY, scale: 2.4, layer: "boss" });
    await subtitles(UNIT3_FLOOR10_SUBTITLES.p3Boss);
    await restore();
    await subtitles(UNIT3_FLOOR10_SUBTITLES.p3Kaiden);
    patch({ dark: 0, hopeDescend: false, hope: true });
    await wait(900);
    commitBattle(markFloor10Event(startFloor10Phase(battleRef.current, 3), "p3-0"));
    void startPhase(3, true);
  };

  /** skip of the P2 end / white space / 소망의 빛: P3 ready (HP · potions unchanged) */
  const skipToPhase3 = async () => {
    setUi("none");
    patch({ scene: "field", white: WHITE_SPACE_INITIAL, whiteOut: 0, whiteMs: 300, dark: 0, hopeDescend: false, hope: true, bossLook: "clawed", formationUp: true, formationMs: 0, cam: FIELD_CAM });
    playBgm("unit3-boss3", undefined, { loop: true, volume: 0.42, fadeInMs: 700, startAt: FLOOR10_CONFIG.bgm.phase3StartAt, loopRegion: FLOOR10_CONFIG.bgm.phase3Loop });
    setBgmLoopRegion("unit3-boss3", FLOOR10_CONFIG.bgm.phase3Loop);
    commitBattle(markFloor10Event(startFloor10Phase(battleRef.current, 3), "p3-0"));
    void startPhase(3, true);
  };

  /* ============================================================ final attack (the 소망 gauge empties) */
  const runFinalAttack = () => section(async () => {
    bump("bossShake");
    patch({ weapon: true });
    await wait(900);
    // the HP bar is shown at the pre-final state, then hidden with the quiz and items
    await wait(900);
    patch({ hud: false, bossBar: false });
    await subtitles(UNIT3_FLOOR10_SUBTITLES.p3After12a);
    set((c) => ({ ...c, bossInner: "souls" }));
    await subtitles(UNIT3_FLOOR10_SUBTITLES.p3After12b);
    finalInput.current = { holding: false, taps: 0, progress: 0, started: performance.now(), lastPulse: 0 };
    finalLocked.current = false;
    setFinalProgress(0);
    setUi("final");
    // the beam starts at the first input
    let started = false; let saidKaiden = false; let saidLuna = false;
    let loopSound: Chapter3SfxHandle | null = null;
    for (;;) {
      await wait(50);
      const inp = finalInput.current;
      if (!started) {
        if (inp.taps === 0 && !inp.holding) continue;
        started = true;
        inp.started = performance.now();
        sfx("hopeBeamStart");
        patch({ finalBeam: "start" });
        loopSound = sfx("blueBeamLoop", { loop: true, fadeInMs: 900 });
      }
      const elapsed = (performance.now() - inp.started) / 1000;
      inp.progress = advanceFinalAttack(inp.progress, elapsed, 0.05, { holding: inp.holding, taps: inp.taps });
      inp.taps = 0;
      setFinalProgress(inp.progress);
      if (inp.progress > 0.25 && !saidKaiden) { saidKaiden = true; void subtitles(UNIT3_FLOOR10_SUBTITLES.finalKaiden).catch(() => undefined); }
      if (inp.progress > 0.6 && !saidLuna) { saidLuna = true; void subtitles(UNIT3_FLOOR10_SUBTITLES.finalLuna).catch(() => undefined); }
      if (inp.progress >= 1) break;
    }
    // input off; the empty gauge (0 / 90) stays a moment while the hint fades
    finalLocked.current = true;
    setFinalProgress(1);
    await wait(1100);
    setUi("none");
    await finishFinalAttack(loopSound);
  }, () => { finishFinalAttackSkip(); });

  const finishFinalAttack = async (loopSound: Chapter3SfxHandle | null) => {
    // the companions gather their power; it joins the beam
    patch({ powerUp: true });
    await wait(1400);
    await subtitles(UNIT3_FLOOR10_SUBTITLES.finalDeneb);
    patch({ finalBright: true });
    await wait(500);
    loopSound?.stop(400);
    patch({ finalBeam: "end", powerUp: false });
    sfx("blueBeamEnd"); sfx("finalBurst");
    void playFx({ sheet: FLOOR10_SHEETS["vfx/skill-deneb"], x: placeFor("clawed").eyeX, y: placeFor("clawed").eyeY + 60, scale: 6, layer: "screen", className: "is-final-burst" });
    await wait(400);
    sfx("bossScream", { level: 0.45 });
    bump("burst"); bump("shake"); bump("bossShake");
    await wait(800);
    patch({ whiteOut: 1, whiteMs: 1400 });
    void fadeOutBgm(2200);
    await wait(1600);
    patch({ finalBeam: "none" });
    await wait(900);
    void runEnding(ending);
  };
  const finishFinalAttackSkip = () => {
    setUi("none");
    setFinalProgress(1);
    void fadeOutBgm(800);
    patch({ finalBeam: "none", whiteOut: 1, whiteMs: 300 });
    void runEnding(ending);
  };
  const onFinalInput = (kind: "down" | "up" | "tap") => {
    const inp = finalInput.current;
    if (finalLocked.current) { inp.holding = false; return; }
    if (kind === "up") { inp.holding = false; return; }
    if (kind === "down") inp.holding = true;
    inp.taps += 1;
    // pulse / particles / boss hit per input, the click SFX at most every 110 ms
    const now = performance.now();
    if (now - inp.lastPulse > 110) { inp.lastPulse = now; sfx("bluePulse"); }
    set((c) => ({ ...c, finalPulse: c.finalPulse + 1, bossShake: c.bossShake + 1 }));
  };
  useEffect(() => {
    if (ui !== "final") return;
    let repeat = 0;
    const down = (event: KeyboardEvent) => { if (event.code === "Space" || event.key === " ") { event.preventDefault(); if (!event.repeat) onFinalInput("down"); } };
    const up = (event: KeyboardEvent) => { if (event.code === "Space" || event.key === " ") onFinalInput("up"); };
    // holding repeats the reaction automatically
    repeat = window.setInterval(() => { if (finalInput.current.holding) set((c) => ({ ...c, finalPulse: c.finalPulse + 1 })); }, 160);
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.clearInterval(repeat); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); finalInput.current.holding = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui]);

  /* ============================================================ ending → (Floor10Ending) → title */
  const runEnding = (which: Floor10Ending) => section(async () => {
    setUi("none");
    patch({ scene: "ending", ending: which, whiteOut: 1, whiteMs: 0, curtain: 0, curtainMs: 0, hud: false, weapon: false, bossBar: false, finalBeam: "none", dark: 0 });
    stopSounds(300);
    await wait(120);
    patch({ whiteOut: 0, whiteMs: 1800 });
  });
  const finishEnding = () => {
    cancelSection();
    stopSounds(200);
    void fadeOutBgm(1200);
    callbacks.current.onCleared(viewRef.current.ending ?? ending);
  };

  /* ------------------------------------------------------------ debug-only hook (Debug starts only) */
  useEffect(() => {
    if (!debugStart) return;
    const hook = {
      setHp: (hp: number) => commitBattle({ ...battleRef.current, hp: Math.max(1, Math.min(battleRef.current.maxHp, hp)) }),
      /** force the next turns' defence result / companion (debug only; `{}` = random again) */
      force: (value: { defense?: DefenseResult; ally?: AllyId; attack?: TurnPlan["counter"]["kind"] }) => { debugForceRef.current = value; },
    };
    (window as unknown as { __aaF10Debug?: typeof hook }).__aaF10Debug = hook;
    return () => { delete (window as unknown as { __aaF10Debug?: typeof hook }).__aaF10Debug; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------ start */
  useEffect(() => {
    bossClock.current = performance.now();
    const start = debugStart ?? "encounter";
    if (start === "encounter") { void runEncounter(); return; }
    if (start === "p1") { void startBattleFromSkip(); return; }
    if (start === "p2") {
      commitBattle(startFloor10Phase(battleRef.current, 2));
      patch({ scene: "field", curtain: 0, formationUp: true, weapon: true, hud: true, bossBar: true, bossLook: "clawed" });
      bgm("unit3-boss12", 200); void startPhase(2, true); return;
    }
    if (start === "white") {
      commitBattle(startFloor10Phase(battleRef.current, 2));
      patch({ curtain: 0, scene: "field", bossLook: "clawed", formationUp: true });
      void section(async () => { await runWhiteSpace(); }, () => { void skipToPhase3(); });
      return;
    }
    if (start === "p3" || start === "final") {
      let s = startFloor10Phase(battleRef.current, 3);
      if (start === "final") s = { ...s, answeredInPhase: FLOOR10_CONFIG.questions.p3, enemyDamageOver: true, firedEvents: ["p3-0", "p3-3", "p3-6", "p3-9", "p3-12"], bossHp: FLOOR10_CONFIG.p3MinRemainingHp };
      else s = markFloor10Event(s, "p3-0");
      commitBattle(s);
      patch({ scene: "field", curtain: 0, formationUp: true, hope: true, bossLook: "clawed" });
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
    if (answerLock.current || busy.current) return;
    answerLock.current = true;
    uiDone.current?.(isCorrect);
  };
  const usePotion = (kind: PotionKind) => {
    const counts = potionsRef.current;
    const have = kind === "smallPotion" ? counts.small : counts.medium;
    const state = battleRef.current;
    if (busy.current || have <= 0 || state.hp >= state.maxHp || ui !== "items") return;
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
  const bossPlace = placeFor(v.bossLook);
  const gaugeValue = Math.max(0, Math.round(hopeScore * (1 - finalProgress)));
  const facingFor = (i: number): "L" | "R" => (v.encFacing === "mixed" ? (i % 2 ? "L" : "R") : v.encFacing);

  return (
    <div className="u3f10-root" ref={frameRef} data-testid="u3f10" data-scene={v.scene} data-phase={battle.phase} data-answered={battle.answeredInPhase}
      data-hp={battle.hp} data-boss-hp={battle.bossHp} data-revives={battle.revivesUsed} data-ending={v.ending ?? ""} data-ui={ui} data-boss-look={v.bossLook}
      data-barrier={v.barrier} data-gauge={gaugeValue}>
      <div className="u3f10-viewport" style={{ width: vw, height: (vw * 9) / 16 }}>
        <div className={`u3f10-stage ${v.hope ? "is-hope" : ""}`} ref={stageRef} style={{ transform: `scale(${viewScale})` }}>
          <div className={`u3f10-shake ${v.shake ? `is-shake-${v.shake % 2}` : ""}`} data-shake={v.shake}>
            {/* ---------------- encounter: the Final event map */}
            {v.scene === "encounter" && (
              <div className={`u3f10-encounter ${v.encFog ? "is-fog-up" : ""}`} data-look={v.encLook}>
                <MapImg layer={final.sky} />
                <MapImg layer={final.far} />
                <div className={`u3f10-encounter-boss is-${v.encBoss}`}>
                  <BossFigure look="hooded" place={FLOOR10_ENCOUNTER.boss} clock={bossClock.current} armSweep={null} />
                </div>
                <FogCanvas kind="back" className={`u3f10-fog-drift ${v.encBoss === 2 ? "is-cleared" : ""}`} />
                {/* mid · ground · foreground · people move together: the mid's lower edge stays on the ground */}
                <div className="u3f10-near" style={{ transitionDuration: `${FLOOR10_ENCOUNTER.lookUp.ms}ms` }}>
                  <MapImg layer={final.mid} />
                  <MapImg layer={final.ground} />
                  <MapImg layer={final.foreground} />
                  {(["deneb", "kaiden", "kapp", "luna", "aron", "theo"] as AllyId[]).map((ally, i) => {
                    const st = partyStandingSrc(ally, facingFor(i));
                    return <Person key={ally} standing={stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head)} flip={st.flip}
                      x={FLOOR10_ENCOUNTER.partyX[i]} feetY={final.feetY} visibleH={ally === "deneb" ? 250 : FLOOR10_ENCOUNTER.visibleH} testId={`u3f10-encounter-${ally}`} />;
                  })}
                  {v.encCircle > 0 && <FxSprite key={`circle-${v.encCircle}`} fx={{ id: -1, sheet: FLOOR10_SHEETS["vfx/deneb-cast"], x: 900, y: final.feetY - 40, scale: 3.2, layer: "screen", className: "is-encounter-circle" }} />}
                </div>
                <FogCanvas kind="front" />
              </div>
            )}
            {/* ---------------- boss field (intro + battle) */}
            {field && (
              <div className="u3f10-field">
                <div className="u3f10-cam" style={{ transform: camTransform, transitionDuration: `${cam.ms}ms` }}>
                  <MapImg layer={bf.sky} />
                  <MapImg layer={bf.far} />
                  {v.fx.filter((f) => f.layer === "behindBoss").map((f) => <FxSprite key={f.id} fx={f} />)}
                  <div className={`u3f10-boss-wrap ${v.bossShake ? `is-shake-${v.bossShake % 2}` : ""} ${v.bossCrack ? "is-cracking" : ""}`}>
                    <BossFigure look={v.bossLook} place={bossPlace} clock={bossClock.current} armSweep={v.armSweep} opacity={v.bossOpacity}
                      onArmEnd={() => { armEnd.current?.(); armEnd.current = null; }} />
                    {v.bossInner && <div className={`u3f10-boss-inner is-${v.bossInner}`} style={{ left: bossPlace.eyeX, top: bossPlace.eyeY + 170 }} />}
                    <div className="u3f10-boss-veil" style={{ opacity: v.bossVeil, left: bossPlace.eyeX, top: bossPlace.eyeY + 120 }} />
                  </div>
                  {v.fx.filter((f) => f.layer === "boss").map((f) => <FxSprite key={f.id} fx={f} />)}
                  {v.scene === "field" && <MapImg layer={bf.mid} />}
                  {v.scene === "field" && (
                    <div className={`u3f10-formation ${v.formationUp ? "is-up" : ""} ${v.formationDown ? "is-lowered" : ""}`} style={{ transitionDuration: `${v.formationMs || 650}ms` }}>
                      <MapImg layer={bf.ground} fit={FLOOR10_FIELD.ground.scale} />
                      {v.barrier !== "none" && <BarrierVfx state={v.barrier} k={v.barrierKey} />}
                      {v.finalBeam !== "none" && <FinalBeam state={v.finalBeam} pulse={v.finalPulse} bright={v.finalBright} onStartEnd={() => patch({ finalBeam: "loop" })} />}
                      <PartyFormation action={v.action} hopeGlow={v.hope} powerUp={v.powerUp}
                        onSkillFrame={(ally, index) => { if (pendingSkill.current?.ally === ally) pendingSkill.current.onFrame(index); }}
                        onSkillEnd={(ally) => { if (pendingSkill.current?.ally === ally) pendingSkill.current.onEnd(); }} />
                    </div>
                  )}
                  {v.fx.filter((f) => f.layer === "field").map((f) => <FxSprite key={f.id} fx={f} />)}
                </div>
                {v.dark > 0 && <div className="u3f10-dark" style={{ opacity: v.dark * 0.55 }} />}
                {v.hopeDescend && <div className="u3f10-hope-descend"><div className="u3f10-shafts" /><div className="u3f10-motes" /></div>}
                {v.flashback && <img key={v.flashback.key} className="u3f10-flashback" src={v.flashback.src} alt="" />}
                {v.memory && <img key={v.memory.key} className="u3f10-memory" src={v.memory.src} alt="" />}
                {v.fx.filter((f) => f.layer === "screen").map((f) => <FxSprite key={f.id} fx={f} />)}
                {v.burst > 0 && <div className="u3f10-burst" key={`burst-${v.burst}`} />}
              </div>
            )}
            {v.scene === "white" && <Floor10WhiteSpace view={v.white} choiceText={UNIT3_FLOOR10_WHITE_CHOICE} onChoice={answerWhiteChoice} />}
          </div>
          {v.cut && <BeamCut key={v.cut.key} stage={stageRef} onDone={() => { patch({ cut: null }); cutDone.current?.(); cutDone.current = null; }} />}
        </div>
        <WeaponHud ref={weaponRef} weaponId={equippedWeaponId} visible={v.weapon && field} />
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
            <div className={`u3f10-hope-gauge ${hopeScore === 0 ? "is-empty" : ""} ${v.finalPulse ? `is-pulse-${v.finalPulse % 2}` : ""}`} data-testid="u3f10-hope-gauge">
              <b>{UNIT3_FLOOR10_TEXTS.hopeLabel}</b>
              <div className="u3f10-hope-track">
                <div className="u3f10-hope-fill" style={{ height: `${(gaugeValue / 90) * 100}%` }} />
                {v.finalPulse > 0 && <span className="u3f10-hope-spark" key={v.finalPulse} />}
              </div>
              <strong>{gaugeValue} / 90</strong>
            </div>
            <p className={`u3f10-final-hint ${finalProgress >= 1 ? "is-done" : ""}`}>{UNIT3_FLOOR10_TEXTS.finalHint}</p>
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

/** Giant_Barrier: Start (once) → Loop; partial = Break (crack → shatter); direct = Break from its shatter frames. */
function BarrierVfx({ state, k }: { state: Barrier; k: number }) {
  const { x, y, scale } = FLOOR10_BARRIER;
  if (state === "start") return <FxSprite key={`bs-${k}`} fx={{ id: -2, sheet: FLOOR10_SHEETS["vfx/barrier-start"], x, y, scale, layer: "screen", className: "u3f10-barrier" }} />;
  if (state === "loop" || state === "hold") return <div className={`u3f10-barrier-hold ${state === "hold" ? "is-fading" : ""}`}><FxSprite key={`bl-${k}`} fx={{ id: -3, sheet: FLOOR10_SHEETS["vfx/barrier-loop"], x, y, scale, layer: "screen", loop: true, className: "u3f10-barrier" }} /></div>;
  if (state === "break") return <FxSprite key={`bb-${k}`} fx={{ id: -4, sheet: FLOOR10_SHEETS["vfx/barrier-break"], x, y, scale, layer: "screen", className: "u3f10-barrier" }} />;
  return <FxSprite key={`bx-${k}`} fx={{ id: -5, sheet: FLOOR10_SHEETS["vfx/barrier-break"], x, y, scale, layer: "screen", range: [19, 35], className: "u3f10-barrier" }} />;
}

/** Blue_White_Beam Start (once) → Loop → End; the hit point (240, 135) on the boss's eye, rising from the party. */
function FinalBeam({ state, pulse, bright, onStartEnd }: { state: "start" | "loop" | "end"; pulse: number; bright: boolean; onStartEnd: () => void }) {
  const sheet = state === "start" ? FLOOR10_SHEETS["vfx/blue-beam-start"] : state === "loop" ? FLOOR10_SHEETS["vfx/blue-beam-loop"] : FLOOR10_SHEETS["vfx/blue-beam-end"];
  const eye = FLOOR10_FIELD.boss.p2;
  return <div className={`u3f10-final-beam ${bright ? "is-bright" : ""} ${pulse ? `is-pulse-${pulse % 2}` : ""}`} data-beam={state}>
    <FxSprite key={state} fx={{ id: 0, sheet, x: eye.eyeX, y: eye.eyeY, anchor: [240, 135], scale: 5, layer: "screen", loop: state === "loop", onEnd: state === "start" ? onStartEnd : undefined }} />
    {pulse > 0 && <span className="u3f10-final-hit" key={pulse} style={{ left: eye.eyeX, top: eye.eyeY + 40 }} />}
  </div>;
}

/**
 * The eye beam's cut: the captured screen splits into bands along the beam line (Violet_Eye_Beam_Sweep_Burst cut,
 * (0, 324) → (959, 216) on 960 × 540, ×2, placed on the eye), slides apart (0.15 s), HOLDS still (1.5 s), comes back
 * (0.4 s). Rendering only (no JS pause); the canvas pieces are released at the end.
 */
function BeamCut({ stage, onDone }: { stage: React.RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current;
    const root = stage.current;
    if (!host || !root) { onDone(); return; }
    const capture = captureFloor10Stage(root, { exclude: ".u3f10-cutting" });
    const T = FLOOR10_TIMING.beamCut;
    // the line in stage px: eye (960, 300) ↔ sheet eye (480, 135) ×2 → offset (0, 30)
    const p0 = { x: 0, y: 324 * 2 + 30 }; const p1 = { x: 1920, y: 216 * 2 + 30 };
    const offsets = [-150, -50, 50, 150];
    const shifts = [-26, 18, -14, 24, -20];
    const W = capture.width; const H = capture.height; const k = W / 1920;
    const canvases: HTMLCanvasElement[] = [];
    for (let i = 0; i <= offsets.length; i += 1) {
      const top = i === 0 ? null : offsets[i - 1]; const bottom = i === offsets.length ? null : offsets[i];
      const c = document.createElement("canvas");
      c.width = W; c.height = H; c.className = "u3f10-cut-band";
      const ctx = c.getContext("2d")!;
      ctx.beginPath();
      const yA = (o: number | null, x: number) => (o === null ? (x === 0 ? (top === null ? -10 : H + 10) : 0) : 0);
      void yA;
      const line = (o: number) => [{ x: 0, y: (p0.y + o) * k }, { x: W, y: (p1.y + o) * k }];
      const up = top === null ? [{ x: 0, y: -10 }, { x: W, y: -10 }] : line(top);
      const down = bottom === null ? [{ x: 0, y: H + 10 }, { x: W, y: H + 10 }] : line(bottom);
      ctx.moveTo(up[0].x, up[0].y); ctx.lineTo(up[1].x, up[1].y); ctx.lineTo(down[1].x, down[1].y); ctx.lineTo(down[0].x, down[0].y); ctx.closePath();
      ctx.clip();
      ctx.drawImage(capture, 0, 0);
      // a thin bright edge on the cut
      ctx.strokeStyle = "rgba(230,190,255,0.8)"; ctx.lineWidth = 2 * k; ctx.stroke();
      const dx = shifts[i]; const len = Math.hypot(1920, p1.y - p0.y);
      const ux = 1920 / len; const uy = (p1.y - p0.y) / len;
      c.style.setProperty("--dx", `${dx * ux}px`); c.style.setProperty("--dy", `${dx * uy}px`);
      c.style.animationDuration = `${(T.out + T.hold + T.back) * 1000}ms`;
      host.appendChild(c);
      canvases.push(c);
    }
    capture.width = 0; capture.height = 0;
    const timer = window.setTimeout(onDone, (T.out + T.hold + T.back) * 1000);
    return () => { window.clearTimeout(timer); canvases.forEach((c) => { c.remove(); c.width = 0; c.height = 0; }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div className="u3f10-cut u3f10-cutting" ref={ref} aria-hidden="true" />;
}

export { bossIdleSheet };
