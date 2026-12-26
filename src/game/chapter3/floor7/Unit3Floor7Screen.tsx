import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ScreenId } from "../../../app/routes";
import { StoryPlayer } from "../../story/StoryPlayer";
import { QuestionScreen } from "../../../screens/QuestionScreen/QuestionScreen";
import { PlayerDefeatedOverlay } from "../../../components/PlayerDefeatedOverlay";
import type { PlayerState } from "../../player/playerState";
import type { Question } from "../../../types/question";
import type { StorySequence } from "../../../types/story";
import { fadeOutBgm, getActiveBgmId, playBgm, setBgmLevel, type BgmTrackId } from "../../audioBgm";
import { playBarrierImpact, playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle, type WarpHandle } from "../../audio/chapter3ProceduralSfx";
import { GridSprite } from "../eventMap/GridSprite";
import { U3EM_IMAGES, U3EM_MEMORY_VFX as M } from "../eventMap/Unit3Floor3EventMap";
import { UNIT3_FLOOR6_HEAL_VFX } from "../eventMap/Unit3Floor6EventMap";
import { EventMapActor, decodeImages, type EventMapActorState } from "../eventMap/eventMapActor";
import { HIDEOUT_IMAGE_URLS, HIDEOUT_RESTING, HIDEOUT_WALK_SPEED } from "../eventMap/provisionalGovernmentHideout";
import { U4_SFX } from "../floor4/Unit3Floor4Screen";
import { Unit3Floor4Caption } from "../floor4/Unit3Floor4Stage";
import { CHAPTER3_ASSETS } from "../../../data/chapter3/chapter3Assets";
import { UNIT3_FLOOR7_PORTRAIT_URLS, UNIT3_FLOOR7_SEGMENTS, UNIT3_FLOOR7_TEXTS, type Unit3Floor7SegmentKey } from "../../../data/chapter3/floor7Stories";
import { drawUnit3Floor7Questions } from "../../../data/chapter3/floor7Questions";
import { getItemDefinition } from "../../inventory/itemDefinitions";
import {
  UNIT3_FLOOR7_ESCORT, applyFloor7Answer, createFloor7Escort, finishFloor7MemoryStory, processFloor7Question, type Floor7EscortState,
} from "../unit3Floor7";
import { ParallaxScene, type ParallaxSceneHandle } from "./ParallaxScene";
import { ESCAPE_MAP, HIDEOUT_PARALLAX_MAP, LIBERATION_MAP, type ParallaxMapConfig } from "./parallaxConfig";
import {
  U3F7_ESCORT, U3F7_FORMATION, U3F7_HIDEOUT, U3F7_ILLUST, U3F7_LEGS, U3F7_LIBERATION, U3F7_LIB_SCALE, U3F7_POSES, U3F7_SUPPORT_APART, U3F7_SUPPORT_HEADS,
  U3F7_SUPPORT_SPLIT, U3F7_VFX, u3f7FigureCameraX, u3f7FollowCamera, u3f7ShieldSpec, type U3F7PoseId,
} from "./unit3Floor7Scene";

/**
 * Phase 8 · Unit 3 Floor 7 — the whole floor in one screen (no 3D dungeon, no monster fights, no minimap, no
 * player standing / weapon / HP / potions; every move is scripted; the questions are the only factor):
 *
 *   A 임시정부 (Floor 6 hideout settings, every layer factor 1.0) → 이상한 흐름 (collapse) → 탈출 준비 (support swap)
 *   → B 무너지는 귀환로 (parallax escort, 10 questions, 아론의 상태) → 3 · 6 · 10 events / failure first
 *   → C 광복을 맞은 거리 (parallax) → 침묵하는 검은 인영 → 광복 이후 illustrations → 전원 귀환 → base camp.
 *
 * NO checkpoints: failure → [7층 처음부터 다시 도전] restarts everything from the hideout (value 100, processed 0,
 * answers, memory, healing, positions, camera, fog, cracks, chains, VFX, audio) or [베이스캠프로 돌아가기].
 * One 「건너뛰기」 (stories only; never the questions or the failure decision):
 *   start story → escort start · 3문항 story → question 4 · 6문항 story → question 7 (memory + healing done)
 *   · post-success story → finished (cleared, rescue) · failure story → failure screen.
 *
 * Rendering: ParallaxScene (opt-in parallax, rAF writes transforms only). The escort party is ONE formation
 * element moved by the same rAF (camera follows only while it moves); people inside it are EventMapActors at
 * fixed offsets (walk animation only while it really moves). React state changes only at cues.
 */
const BASE = import.meta.env.BASE_URL;
const HEAL_SFX_URL = `${BASE}assets/audio/sfx/unit3-f6/heal.mp3`;
const SFX = { rumble: U4_SFX.rumble, crack: U4_SFX.crack, murmur: U4_SFX.murmur, manse: U4_SFX.manse, heal: HEAL_SFX_URL } as const;
/** Hotfix 1: the rumbles a bit louder (0.34 → 0.46); the Floor 4 barrier crack SFX for the wall cracks */
const SFX_LEVEL: Record<keyof typeof SFX, number> = { rumble: 0.46, crack: 0.42, murmur: 0.3, manse: 0.55, heal: 0.55 };
/** BGM (Hotfix 1): entry = the usual Unit 3 dungeon BGM · escape = the supplied Dungeon7_Escape_BGM (from 카이든's
 *  "물러서라!" through the escort until the memory scene) · memory = reminiscence (until the escort succeeds) ·
 *  liberation = the Unit 2 village theme. One at a time; the same track is never restarted. */
export const U3F7_BGM: Record<"start" | "escape" | "memory" | "liberation", BgmTrackId> = {
  start: "unit3-dungeon", escape: "unit3-dungeon7-escape", memory: "reminiscence", liberation: "village",
};
const POTION_ICON = getItemDefinition("potion-small")?.icon ?? "";
const HQ_LAYERS = [CHAPTER3_ASSETS.sky, CHAPTER3_ASSETS.hq.backgroundOutside, CHAPTER3_ASSETS.hq.background, CHAPTER3_ASSETS.hq.foreground, CHAPTER3_ASSETS.hq.ground];
const PORTAL_ILLUST = `${BASE}assets/ending/ending-4-party-enter.png`;

export const U3F7_IMAGE_URLS: string[] = [...new Set([
  ...HIDEOUT_IMAGE_URLS, U3F7_HIDEOUT.emptyBed, ...Object.values(U3F7_POSES).map((p) => p.src),
  ...ESCAPE_MAP.layers.map((l) => l.src), ...LIBERATION_MAP.layers.map((l) => l.src),
  U3F7_VFX.protection.src, U3F7_VFX.intrusion.src, U3F7_VFX.dust.src, U3F7_VFX.crackWall.src, U3F7_VFX.crackWall.last, U3F7_VFX.crackFloor.src, U3F7_VFX.crackFloor.last,
  U3F7_VFX.chainClosed, U3F7_VFX.chainPush.src, U3F7_VFX.chainRelease.src, UNIT3_FLOOR6_HEAL_VFX.start.src, UNIT3_FLOOR6_HEAL_VFX.loop.src,
  U3EM_IMAGES.exclamation, U3EM_IMAGES.fog, U3EM_IMAGES.memoryAwakening, POTION_ICON, ...HQ_LAYERS, PORTAL_ILLUST,
  U3F7_ILLUST.relief, U3F7_ILLUST.classroom, ...UNIT3_FLOOR7_PORTRAIT_URLS,
].filter(Boolean))];

type Part = "hideout" | "escape" | "liberation";
type Actor = EventMapActorState & { pose: U3F7PoseId };
type Heal = { n: number; kind: "start" | "loop"; fading: boolean };
type Scene = {
  part: Part;
  /** free people (world x) — hideout and liberation extras */
  free: Record<string, Actor>;
  /** formation members (x relative to the formation) */
  team: Record<string, Actor>;
  formation: boolean;
  resting: "resting" | "empty";
  alarms: Record<string, number>;
  ceiling: boolean;
  entranceFog: boolean;
  pillarGone: boolean;
  collapse: number;
  /** escort: crack / dust behind the party (world x) */
  trail: { n: number; x: number };
  shield: "none" | "room" | "escort";
  shieldShake: number;
  shieldBright: number;
  shieldWide: boolean;
  legsDark: number;
  intrusion: number;
  heal: Heal | null;
  memory: number;
  /** Hotfix 1: the escort's two black fogs, anchored to the screen edges (left = chasing, right = blocking) */
  edgeFog: "off" | "on" | "final";
  fogPush: number;
  fogLunge: number;
  chain: "none" | "closed" | "push" | "release";
  chainN: number;
  drop: number;
  illust: null | "hq" | "portal" | "relief" | "classroom";
  curtain: boolean;
  curtainMs: number;
  quake: number;
  figure: "hidden" | "in" | "out";
  citizens: boolean;
  haze: boolean;
  /** 광복 거리 start: the dungeon's fog that followed them stops at the left and slowly fades */
  libRearFog: boolean;
  libExit: boolean;
};
type UiMode = "none" | "guide" | "title" | "question" | "success" | "gameover";
type Section = { cancelled: boolean; timers: Set<number>; reject: Set<(error: Error) => void> };
class Cancelled extends Error {}

const person = (pose: U3F7PoseId, x: number, facing: "L" | "R", z: number, shown = true): Actor =>
  ({ pose, x, facing, shown, moveMs: 0, fadeMs: 400, z, walking: false, pace: "walk" });
const H = U3F7_HIDEOUT;
/** Hotfix 1: the party starts outside the left of the room view and walks in (see runStart) */
const hideoutFree = (): Record<string, Actor> => ({
  deneb: person("deneb", H.party.deneb - H.entryOffset, "R", 1), kaiden: person("kaiden", H.party.kaiden - H.entryOffset, "R", 2),
  kaf: person("kaf", H.party.kaf - H.entryOffset, "R", 3), luna: person("luna", H.party.luna - H.entryOffset, "R", 4),
  theo: person("theoPeriod", H.theo, "R", 6, false), support: person("support", H.support, "R", 7, false),
});
/** formation members; `k` = the map's standing scale (1, or U3F7_LIB_SCALE on the street) — offsets scale with it */
const team = (k = 1): Record<string, Actor> => ({
  deneb: person("deneb", U3F7_FORMATION.deneb * k, "R", 1), theo: person("theoPeriod", U3F7_FORMATION.theo * k, "R", 2),
  support: person("support", U3F7_FORMATION.support * k, "R", 3), luna: person("luna", U3F7_FORMATION.luna * k, "R", 4),
  kaiden: person("kaiden", U3F7_SUPPORT_SPLIT.kaiden * k, "R", 5, false), aron: person("aronPeriod", U3F7_SUPPORT_SPLIT.aron * k, "R", 3, false),
  kaf: person("kaf", U3F7_SUPPORT_SPLIT.kaf * k, "R", 4, false),
});
const initialScene = (): Scene => ({
  part: "hideout", free: hideoutFree(), team: team(), formation: false, resting: "resting", alarms: {},
  ceiling: false, entranceFog: false, pillarGone: false, collapse: 0, trail: { n: 0, x: 0 },
  shield: "none", shieldShake: 0, shieldBright: 0, shieldWide: false, legsDark: 0, intrusion: 0, heal: null, memory: 0,
  edgeFog: "off", fogPush: 0, fogLunge: 0, chain: "none", chainN: 0, drop: 0,
  illust: null, curtain: true, curtainMs: 0, quake: 0, figure: "hidden", citizens: false, haze: false, libRearFog: false, libExit: false,
});
/** standing scale on the street (Hotfix 1) */
const K = U3F7_LIB_SCALE;
/**
 * The escort fogs' screen geometry (map px of the 1920 × 1080 screen): the black fog sheet (384 × 128, front at
 * x ≈ 350) × 2.6; the left fog's front ends ≈ 150 px into the screen (데네브 starts ≈ 212), the right fog's front
 * ≈ 1450 (루나 ends ≈ 1209); both sheets' cut ends lie ≥ 700 px outside the screen, a fog-coloured fill continues
 * beyond them.
 */
/** 검은 안개 시트의 짙은 몸통은 프레임 x 0~150, 오른쪽은 가는 꼬리. 몸통 끝을 화면 가장자리 안쪽에 두고 잘린 면은 화면 밖에 둔다. */
const EDGE_FOG = { scale: 3.2, leftMass: -30, rightMass: 1950, massW: 150, frameW: 384 } as const;
const MAPS: Record<Part, ParallaxMapConfig> = { hideout: HIDEOUT_PARALLAX_MAP, escape: ESCAPE_MAP, liberation: LIBERATION_MAP };

export type Unit3Floor7ScreenProps = {
  playerName: string;
  playerStatus?: PlayerState;
  /** Debug Mode only: start at the escort ("escort") or right after a successful escort ("liberation"). */
  debugStart?: "escort" | "liberation";
  /** final release hotfix: the hideout story was watched to the end on an earlier attempt → start at the escort */
  startStorySeen?: boolean;
  onStartStorySeen?: () => void;
  onNavigate: (screen: ScreenId) => void;
  /** success + the whole post-escort story (played or skipped): `correctIds` = this attempt's distinct correct answers. */
  onCleared: (correctIds: readonly string[]) => void;
  onReturnToCamp: () => void;
};

export function Unit3Floor7Screen({ playerName, playerStatus, debugStart, onNavigate, onCleared, onReturnToCamp, startStorySeen = false, onStartStorySeen }: Unit3Floor7ScreenProps) {
  const storySeenRef = useRef(startStorySeen);
  const onStartStorySeenRef = useRef(onStartStorySeen);
  onStartStorySeenRef.current = onStartStorySeen;
  const frameRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const sceneHandle = useRef<ParallaxSceneHandle>(null);
  const formationRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState({ w: 1280, h: 720 });
  const [scene, setScene] = useState<Scene>(initialScene);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const [story, setStory] = useState<{ key: Unit3Floor7SegmentKey; sequence: StorySequence; inner?: boolean } | null>(null);
  const [caption, setCaption] = useState<string | null>(null);
  const [ui, setUi] = useState<UiMode>("none");
  const [skippable, setSkippable] = useState(false);
  const [escort, setEscort] = useState<Floor7EscortState>(createFloor7Escort);
  const escortRef = useRef(escort);
  escortRef.current = escort;
  const [questions, setQuestions] = useState<Question[]>(() => drawUnit3Floor7Questions());
  const [attempt, setAttempt] = useState(1);
  const [vignette, setVignette] = useState(0);
  const lastCorrect = useRef(false);
  const sectionRef = useRef<Section | null>(null);
  const storyDone = useRef<(() => void) | null>(null);
  const uiDone = useRef<(() => void) | null>(null);
  const skipRef = useRef<(() => void) | null>(null);
  const unmounted = useRef(false);
  const sounds = useRef(new Set<Chapter3SfxHandle>());
  const warp = useRef<WarpHandle | null>(null);
  const bgmToken = useRef(0);
  const callbacks = useRef({ onCleared, onReturnToCamp });
  callbacks.current = { onCleared, onReturnToCamp };
  /** formation (party) position and move, camera — read by the rAF loop */
  const party = useRef<{ x: number; from: number; to: number; start: number; ms: number; moving: boolean }>({ x: U3F7_ESCORT.start, from: U3F7_ESCORT.start, to: U3F7_ESCORT.start, start: 0, ms: 0, moving: false });
  const camera = useRef({ x: H.camera - 960, mode: "fixed" as "fixed" | "follow" | "pan", from: 0, to: 0, start: 0, ms: 0 });
  const mapRef = useRef<ParallaxMapConfig>(HIDEOUT_PARALLAX_MAP);
  mapRef.current = MAPS[scene.part];

  /* ------------------------------------------------------------ 16:9 viewport (full map height; letterboxed) */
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
  const vh = (vw * 9) / 16;
  const viewScale = vh / 1080;

  /* ------------------------------------------------------------ the one rAF loop: party move, camera, layers */
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      const p = party.current;
      if (p.moving) {
        const k = Math.min(1, (now - p.start) / Math.max(1, p.ms));
        p.x = p.from + (p.to - p.from) * k;
        if (k >= 1) p.moving = false;
      }
      if (formationRef.current) formationRef.current.style.transform = `translate3d(${p.x}px,0,0)`;
      const c = camera.current;
      const map = mapRef.current;
      if (c.mode === "pan") {
        const k = Math.min(1, (now - c.start) / Math.max(1, c.ms));
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        c.x = c.from + (c.to - c.from) * e;
        if (k >= 1) c.mode = "fixed";
      } else if (c.mode === "follow") {
        const target = u3f7FollowCamera(p.x, map.width);
        c.x += (target - c.x) * (1 - Math.exp(-dt / 260));
        if (!p.moving && Math.abs(target - c.x) < 0.5) { c.x = target; c.mode = "fixed"; }
      }
      c.x = Math.max(0, Math.min(map.width - 1920, c.x));
      sceneHandle.current?.update(c.x, now);
      if (rootRef.current) rootRef.current.dataset.cameraX = String(Math.round(c.x));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  /* ------------------------------------------------------------ audio */
  const sfx = useCallback((key: keyof typeof SFX, options: { loop?: boolean; fadeInMs?: number; level?: number } = {}) => {
    const handle = playUnit3SfxFile(SFX[key], { level: options.level ?? SFX_LEVEL[key], loop: options.loop, fadeInMs: options.fadeInMs });
    sounds.current.add(handle);
    void handle.ended.then(() => sounds.current.delete(handle));
    return handle;
  }, []);
  const stopSounds = useCallback((fadeMs = 200) => {
    sounds.current.forEach((handle) => handle.stop(fadeMs));
    sounds.current.clear();
    warp.current?.stop(fadeMs); warp.current = null;
  }, []);
  /** one BGM at a time: the current one fades, then the next starts (unless something newer was asked meanwhile) */
  const bgm = useCallback((id: BgmTrackId | null, fadeMs = 900, level = 1) => {
    if (id && getActiveBgmId() === id) { bgmToken.current += 1; setBgmLevel(level, 600, id); return; } // keep it playing
    const token = (bgmToken.current += 1);
    void fadeOutBgm(fadeMs).then(() => {
      if (unmounted.current || token !== bgmToken.current || !id) return;
      playBgm(id, undefined, { loop: true, volume: 0.42, fadeInMs: 1200 });
      setBgmLevel(level, 600, id);
    });
  }, []);

  /* ------------------------------------------------------------ scene helpers */
  const set = (update: (current: Scene) => Scene) => { if (!unmounted.current) setScene(update); };
  const patchFree = (id: string, value: Partial<Actor>) => set((current) => ({ ...current, free: { ...current.free, [id]: { ...current.free[id], ...value } } }));
  const patchTeam = (id: string, value: Partial<Actor>) => set((current) => ({ ...current, team: { ...current.team, [id]: { ...current.team[id], ...value } } }));
  const teamWalking = (walking: boolean) => set((current) => ({
    ...current, team: Object.fromEntries(Object.entries(current.team).map(([id, a]) => [id, { ...a, walking: walking && a.shown && a.pose !== "supportDown", ...(walking ? { facing: "R" as const } : {}) }])),
  }));

  /* ------------------------------------------------------------ sections (skip / cancel) */
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    const id = window.setTimeout(() => { section.timers.delete(id); section.reject.delete(reject); if (section.cancelled) reject(new Cancelled()); else resolve(); }, ms);
    section.timers.add(id); section.reject.add(reject);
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
    setStory(null); setSkippable(false); setCaption(null);
  };
  /** Runs `body` as a cancellable section; with `skip`, the 「건너뛰기」 button cancels it and runs `skip()`. */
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
  const say = (key: Unit3Floor7SegmentKey, inner = false) => new Promise<void>((resolve, reject) => {
    const current = sectionRef.current;
    if (!current || current.cancelled) { reject(new Cancelled()); return; }
    current.reject.add(reject);
    storyDone.current = () => { storyDone.current = null; current.reject.delete(reject); setStory(null); if (current.cancelled) reject(new Cancelled()); else resolve(); };
    setStory({ key, sequence: UNIT3_FLOOR7_SEGMENTS[key], inner });
  });
  const showUi = (mode: UiMode, ms?: number) => new Promise<void>((resolve, reject) => {
    const current = sectionRef.current;
    if (!current || current.cancelled) { reject(new Cancelled()); return; }
    setUi(mode);
    if (ms !== undefined) { void wait(ms).then(() => { setUi("none"); resolve(); }, reject); return; }
    current.reject.add(reject);
    uiDone.current = () => { uiDone.current = null; current.reject.delete(reject); setUi("none"); resolve(); };
  });
  const curtain = (closed: boolean, ms: number) => set((current) => ({ ...current, curtain: closed, curtainMs: ms }));
  const cameraPan = (to: number, ms: number) => { const c = camera.current; c.mode = "pan"; c.from = c.x; c.to = to; c.start = performance.now(); c.ms = ms; };
  const cameraFix = (x: number) => { const c = camera.current; c.mode = "fixed"; c.x = x; };
  const placeParty = (x: number) => { const p = party.current; p.moving = false; p.x = x; p.from = x; p.to = x; };
  /** the whole formation walks to x (real move; the walk animation only while it moves; the camera follows) */
  const moveParty = async (x: number, speed: number = U3F7_ESCORT.speed) => {
    const p = party.current;
    const distance = Math.abs(x - p.x);
    if (distance < 1) return;
    const ms = Math.round((distance / speed) * 1000);
    p.from = p.x; p.to = x; p.start = performance.now(); p.ms = ms; p.moving = true;
    camera.current.mode = "follow";
    teamWalking(true);
    try { await wait(ms + 40); } finally { teamWalking(false); }
  };
  /** a free person (hideout / liberation extras) walks to x */
  const walkFree = async (id: string, x: number, speed = HIDEOUT_WALK_SPEED) => {
    const from = sceneRef.current.free[id]?.x ?? x;
    const ms = Math.round((Math.abs(x - from) / speed) * 1000);
    patchFree(id, { facing: x >= from ? "R" : "L" });
    await wait(160);
    patchFree(id, { x, moveMs: ms, walking: true });
    try { await wait(ms); } finally { patchFree(id, { walking: false, moveMs: 0 }); }
  };
  const walkTeam = async (id: string, x: number, speed = HIDEOUT_WALK_SPEED) => {
    const from = sceneRef.current.team[id]?.x ?? x;
    const ms = Math.round((Math.abs(x - from) / speed) * 1000);
    patchTeam(id, { facing: x >= from ? "R" : "L" });
    await wait(160);
    patchTeam(id, { x, moveMs: ms, walking: true });
    try { await wait(ms); } finally { patchTeam(id, { walking: false, moveMs: 0 }); }
  };
  const alarm = (ids: string[]) => set((current) => ({ ...current, alarms: { ...current.alarms, ...Object.fromEntries(ids.map((id) => [id, (current.alarms[id] ?? 0) + 1])) } }));
  const quake = () => set((current) => ({ ...current, quake: current.quake + 1 }));
  const shortRumble = (ms = 1600) => { const handle = sfx("rumble"); void wait(ms).then(() => handle.stop(500), () => handle.stop(200)); };

  /* ------------------------------------------------------------ attempt state (reset = a new attempt) */
  const resetAttempt = () => {
    const fresh = createFloor7Escort();
    escortRef.current = fresh;
    setEscort(fresh);
    setQuestions(drawUnit3Floor7Questions());
    setAttempt((value) => value + 1);
    setUi("none");
    setVignette(0);
    placeParty(U3F7_ESCORT.start);
    cameraFix(H.camera - 960);
    set(() => initialScene());
  };

  /* ------------------------------------------------------------ A · start → 이상한 흐름 → 탈출 준비 */
  const runStart = () => section(async () => {
    bgm(U3F7_BGM.start, 600, 1);
    await decodeImages(U3F7_IMAGE_URLS.slice(0, 40), 4000);
    cameraFix(H.camera - 960);
    await wait(300);
    curtain(false, 900);
    await wait(700);
    // the four walk in from the left (same pace, same distance: spacing kept) and stop at their places
    await Promise.all((["deneb", "kaiden", "kaf", "luna"] as const).map((id) => walkFree(id, H.party[id])));
    await wait(300);
    await say("greet");
    await wait(1100); // 잠시 정적
    await say("who");
    await wait(1100); // 잠시 정적
    await say("forgot");
    await wait(400); // 테오 turns to 아론 (he is drawn in the resting PNG: a short beat)
    await say("suspicious");
    // 이상한 흐름: the first (louder) rumble with a short shake; the dungeon BGM stops
    shortRumble(1400);
    quake();
    void fadeOutBgm(350);
    await wait(250);
    alarm(["deneb", "kaiden", "luna", "kaf", "restTheo", "restAron"]);
    set((current) => ({ ...current, ceiling: true }));
    await wait(1900);
    await say("sound");
    patchFree("luna", { facing: "L" });
    await wait(500);
    await say("door");
    set((current) => ({ ...current, entranceFog: true, pillarGone: true }));
    await wait(1800);
    await say("back");
    // right after "물러서라!": the escape BGM (kept through the escort), the big rumble, the wall cracks (+ crack SFX)
    bgm(U3F7_BGM.escape, 0, 1);
    shortRumble(2200);
    sfx("crack");
    set((current) => ({ ...current, collapse: current.collapse + 1 }));
    quake();
    await wait(1100);
    await say("wall");
    await wait(600);
    await say("collapse");
    // 탈출 준비 (dialogue hidden): 카이든 · 카프 to 아론's sides → the support composite; 테오 stands up
    patchFree("luna", { facing: "R" });
    await Promise.all([walkFree("kaiden", H.supportSides.kaiden), walkFree("kaf", H.supportSides.kaf, HIDEOUT_WALK_SPEED * 0.9)]);
    await wait(300);
    set((current) => ({
      ...current, resting: "empty",
      free: { ...current.free, kaiden: { ...current.free.kaiden, shown: false, fadeMs: 350 }, kaf: { ...current.free.kaf, shown: false, fadeMs: 350 },
        support: { ...current.free.support, shown: true, fadeMs: 350 }, theo: { ...current.free.theo, shown: true, fadeMs: 350 } },
    }));
    await wait(700);
    await say("prepare");
    curtain(true, 900);
    await wait(1000);
    // final release hotfix: the hideout story was watched to the end (a skip does not count) → later attempts start
    // at the escort (its questions, events and failure rules are untouched)
    if (!debugStart && !storySeenRef.current) { storySeenRef.current = true; onStartStorySeenRef.current?.(); }
    toEscortStart();
    await runEscortIntro();
  }, () => { toEscortStart(); void runEscortIntro(); });

  /* ------------------------------------------------------------ B · escort */
  /** the escort map at its start (same state whether the start story was played or skipped) */
  const toEscortStart = () => {
    placeParty(U3F7_ESCORT.start);
    cameraFix(u3f7FollowCamera(U3F7_ESCORT.start, ESCAPE_MAP.width));
    set((current) => ({
      ...initialScene(), part: "escape", formation: true, curtain: true, curtainMs: 0, shield: "escort",
      legsDark: legsDarkFor(escortRef.current.value), team: team(), edgeFog: "on",
      chain: "closed", chainN: current.chainN,
    }));
  };
  const runEscortIntro = () => section(async () => {
    bgm(U3F7_BGM.escape, 700, 1);
    await wait(300);
    curtain(false, 900);
    await wait(1000);
    await showUi("guide");
    await showUi("title", 1900);
    nextQuestion();
  });
  const legsDarkFor = (value: number) => Math.min(0.85, ((UNIT3_FLOOR7_ESCORT.initial - value) / UNIT3_FLOOR7_ESCORT.initial) * 1.1);
  const nextQuestion = () => {
    cancelSection();
    const state = escortRef.current;
    if (state.processed >= UNIT3_FLOOR7_ESCORT.total || state.failed) return;
    setUi("question");
  };
  const sectionEnd = (processed: number) => U3F7_ESCORT.sectionEnds[processed <= 3 ? 0 : processed <= 6 ? 1 : 2];

  const questionIndex = escort.processed;
  const handleReview = (questionId: string, correct: boolean) => {
    const before = escortRef.current;
    const next = applyFloor7Answer(before, questionIndex, correct, questionId);
    if (next === before) return; // double submit / already answered
    escortRef.current = next;
    setEscort(next);
    lastCorrect.current = correct;
    if (correct) {
      // the protection brightens, the fog (and in 7–10 the chains) is pushed back
      set((current) => ({ ...current, shieldBright: current.shieldBright + 1, fogPush: current.fogPush + 1,
        chain: next.processed >= 6 && current.chain !== "none" ? "push" : current.chain, chainN: current.chainN + 1 }));
    } else {
      set((current) => ({ ...current, shieldShake: current.shieldShake + 1, intrusion: current.intrusion + 1, fogLunge: current.fogLunge + 1, legsDark: legsDarkFor(next.value) }));
      setVignette((value) => value + 1);
      playBarrierImpact(0.16);
    }
  };
  const handleProcessed = () => {
    const { state, event } = processFloor7Question(escortRef.current, questionIndex);
    if (state === escortRef.current) return;
    escortRef.current = state;
    setEscort(state);
    setUi("none");
    if (event === "fail") { void runFail(); return; }
    const correct = lastCorrect.current;
    void section(async () => {
      const end = sectionEnd(state.processed);
      if (correct) {
        // the threat is held off: a short real move forward (never past the section's story position)
        const target = Math.min(end, party.current.x + U3F7_ESCORT.step);
        set((current) => ({ ...current, trail: { n: current.trail.n + 1, x: party.current.x + U3F7_FORMATION.deneb - 520 } }));
        await moveParty(target);
      } else {
        await wait(500); // the party stays where it is
      }
      if (event === "talk3" || event === "memory6" || event === "success") {
        // the section is survived: a short scripted walk to its story position (no damage / reward)
        if (party.current.x < end - 1) await moveParty(end);
      }
      if (event === "talk3") await runTalk3Body();
      else if (event === "memory6") await runMemoryBody();
      else if (event === "success") { await runSuccessBody(); return; }
      nextQuestion();
    }, event === "talk3" ? () => { toSectionEnd(3); nextQuestion(); }
      : event === "memory6" ? () => { toMemoryDone(); nextQuestion(); }
      : event === "success" ? () => finishRun()
      : undefined);
  };
  /** skip: the party at the section's story position, everything of the skipped story settled */
  const toSectionEnd = (processed: number) => {
    placeParty(sectionEnd(processed));
    cameraFix(u3f7FollowCamera(party.current.x, ESCAPE_MAP.width));
    set((current) => ({ ...current, team: team(), heal: null, memory: 0, drop: 0, illust: null, curtain: false, curtainMs: 0 }));
  };
  const toMemoryDone = () => {
    const next = finishFloor7MemoryStory(escortRef.current);
    escortRef.current = next;
    setEscort(next);
    toSectionEnd(6);
    set((current) => ({ ...current, legsDark: 0.15, team: team() }));
    bgm(U3F7_BGM.memory, 600, 0.9); // the memory BGM stays until the escort succeeds
  };

  const runTalk3Body = async () => {
    await wait(300);
    await say("talk3");
  };
  const runMemoryBody = async () => {
    // 테오 checks the bandage
    await walkTeam("theo", U3F7_FORMATION.theo + 40);
    await say("bandage");
    // 루나's bag: a small potion falls (light thud) and is picked up automatically
    set((current) => ({ ...current, drop: current.drop + 1 }));
    await wait(520);
    playBarrierImpact(0.07);
    await wait(900);
    await say("dropped");
    // (dialogue hidden) "!" over 데네브 · 카이든 · 카프 · 루나 at once (카이든 / 카프 at their heads in the composite);
    // the escape BGM ends and the memory BGM begins; a short silence
    alarm(["deneb", "supportKaiden", "supportKaf", "luna"]);
    bgm(U3F7_BGM.memory, 700, 0.9);
    await wait(2000);
    await say("name");
    // 함께 돌아오는 기억: HQ still → portal entry (dissolves, no flashing, no portal SFX)
    set((current) => ({ ...current, illust: "hq" }));
    await wait(1200);
    await say("hq");
    await wait(600);
    set((current) => ({ ...current, illust: "portal" }));
    await wait(1300);
    await say("academy");
    set((current) => ({ ...current, illust: null }));
    await wait(1000);
    // both memories at once: the dark aura shakes, blue particles
    set((current) => ({ ...current, memory: current.memory + 1, shieldShake: current.shieldShake + 1 }));
    await wait(1800);
    const restored = { ...escortRef.current, memoryRestored: true };
    escortRef.current = restored;
    setEscort(restored);
    await say("remembered");
    // 치유를 가로막는 힘: the dark aura on the legs fades, 데네브 (standing) heals
    set((current) => ({ ...current, legsDark: 0.15 }));
    await wait(700);
    await say("healStart");
    sfx("heal");
    set((current) => ({ ...current, heal: { n: (current.heal?.n ?? 0) + 1, kind: "start", fading: false } }));
    await wait(Math.round((12 / 15) * 1000) + 900);
    await say("healed");
    // (dialogue hidden) the rumble (a bit louder) with a short shake; 카이든 speaks after it settled. The memory BGM goes on.
    await wait(250);
    shortRumble(1500);
    quake();
    await wait(1300);
    await say("moveOn");
    set((current) => current.heal ? { ...current, heal: { ...current.heal, fading: true } } : current);
    await wait(700);
    set((current) => ({ ...current, heal: null }));
    const done = finishFloor7MemoryStory(escortRef.current);
    escortRef.current = done;
    setEscort(done);
    await walkTeam("theo", U3F7_FORMATION.theo);
    patchTeam("theo", { facing: "R" }); // back in line, facing the way they go
    // 7~10 (the memory BGM continues): the two fogs close in a little
    set((current) => ({ ...current, fogLunge: current.fogLunge + 1 }));
    await wait(900);
    await say("finalStretch");
  };

  /* ------------------------------------------------------------ success → 광복 거리 → 인영 → 광복 이후 → 귀환 */
  const runSuccessBody = async () => {
    // the value is fixed from here: no more damage or failure checks
    await showUi("success", 2300);
    // the last chain goes; the fog ahead grows, the fog behind slowly closes in; they walk into the fog ahead and
    // the screen dissolves into it (story only: nothing can fail any more)
    set((current) => ({ ...current, chain: "release", chainN: current.chainN + 1, edgeFog: "final" }));
    await wait(400);
    const walk = moveParty(U3F7_ESCORT.walkOut);
    await wait(Math.max(0, Math.round(((U3F7_ESCORT.walkOut - party.current.x) / U3F7_ESCORT.speed) * 1000) - 1300));
    void fadeOutBgm(1800);
    curtain(true, 1300);
    await walk;
    await wait(300);
    await runLiberationBody();
  };
  const toLiberationStart = () => {
    placeParty(U3F7_LIBERATION.start);
    cameraFix(0);
    // the citizens stand in the street from the start (off the first screen): the camera reveals them
    set(() => ({ ...initialScene(), part: "liberation", formation: true, curtain: true, curtainMs: 0, haze: true, libRearFog: true, team: team(K), legsDark: 0.15, citizens: true }));
  };
  const runLiberationBody = async () => {
    stopSounds(600);
    toLiberationStart();
    // the heavy rumble / fog sound dies away as they step into the bright street
    const rumble = sfx("rumble", { loop: true, level: 0.26 });
    await wait(400);
    curtain(false, 1100);
    rumble.stop(3200);
    await wait(1300);
    set((current) => ({ ...current, libRearFog: false }));
    await say("quiet");
    await wait(1400); // 잠시 정적
    const murmur = sfx("murmur", { loop: true, fadeInMs: 1500, level: 0.16 });
    await wait(1200);
    await say("voices");
    // 만세 grows clearer, the fog ahead clears, everyone walks forward
    murmur.stop(1500);
    const manse = sfx("manse", { level: 0.3, fadeInMs: 1500 });
    bgm(U3F7_BGM.liberation, 400, 0.55);
    set((current) => ({ ...current, haze: false }));
    await moveParty(U3F7_LIBERATION.stop, U3F7_ESCORT.speed);
    setCaption(UNIT3_FLOOR7_TEXTS.liberationCaption);
    await wait(2600);
    await say("liberationNews");
    manse.stop(300);
    sfx("manse", { level: SFX_LEVEL.manse });
    await wait(1200);
    await say("liberationManse");
    setCaption(null);
    setBgmLevel(0.35, 1500);
    await wait(900);
    // 침묵하는 검은 인영
    await say("strange");
    // 카이든 checks ahead; 카프 · 테오 stay with 아론: the composite splits into its three people exactly where it drew
    // them (instant swap, no jump), 카이든 walks forward, 아론 and 카프 step apart so nobody covers anybody
    set((current) => ({ ...current, team: { ...current.team,
      support: { ...current.team.support, shown: false, fadeMs: 0 },
      kaiden: { ...current.team.kaiden, shown: true, fadeMs: 0 }, aron: { ...current.team.aron, shown: true, fadeMs: 0 }, kaf: { ...current.team.kaf, shown: true, fadeMs: 0 } } }));
    await wait(200);
    await Promise.all([
      walkTeam("kaiden", U3F7_LIBERATION.kaidenForward - U3F7_LIBERATION.stop),
      walkTeam("aron", U3F7_SUPPORT_APART.aron * K, 120).then(() => patchTeam("aron", { facing: "R" })),
      walkTeam("kaf", U3F7_SUPPORT_APART.kaf * K, 120),
    ]);
    // the camera turns to the back, 데네브 looks back (left); only then the figure slowly appears, then her "!"
    cameraPan(u3f7FigureCameraX(), 1800);
    await wait(600);
    patchTeam("deneb", { facing: "L" });
    await wait(1400);
    set((current) => ({ ...current, figure: "in" }));
    await wait(2700);
    alarm(["deneb"]);
    await wait(1900);
    await say("figureSilence");
    sfx("manse", { level: 0.12 }); // a small 만세 once more, far away
    await wait(2000);
    set((current) => ({ ...current, figure: "out" }));
    await wait(2300);
    await say("figureThought", true);
    cameraPan(u3f7FollowCamera(U3F7_LIBERATION.stop, LIBERATION_MAP.width), 1500);
    await wait(1600);
    await say("notice");
    patchTeam("deneb", { facing: "R" });
    await wait(400);
    await say("nothing");
    // 카이든 comes back, 카이든 · 카프 support 아론 again: everyone walks to the composite's slots, then the swap (no jump)
    await Promise.all([
      walkTeam("kaiden", U3F7_SUPPORT_SPLIT.kaiden * K).then(() => patchTeam("kaiden", { facing: "R" })),
      walkTeam("aron", U3F7_SUPPORT_SPLIT.aron * K, 120),
      walkTeam("kaf", U3F7_SUPPORT_SPLIT.kaf * K, 120).then(() => patchTeam("kaf", { facing: "R" })),
    ]);
    set((current) => ({ ...current, team: { ...current.team,
      support: { ...current.team.support, shown: true, fadeMs: 0 },
      kaiden: { ...current.team.kaiden, shown: false, fadeMs: 0 }, aron: { ...current.team.aron, shown: false, fadeMs: 0 }, kaf: { ...current.team.kaf, shown: false, fadeMs: 0 } } }));
    await wait(300);
    // 광복 이후
    set((current) => ({ ...current, illust: "relief" }));
    await wait(1100);
    setCaption(UNIT3_FLOOR7_TEXTS.afterCaption);
    await wait(1400);
    await say("relief");
    set((current) => ({ ...current, illust: "classroom" }));
    setCaption(null);
    await wait(1100);
    await say("classroom");
    // 전원 귀환: in front of the exit (light fog), 카이든 · 카프 support 아론 again (behind the illustration)
    set((current) => ({ ...current, figure: "hidden", libExit: true, team: team(K) }));
    cameraFix(u3f7FollowCamera(U3F7_LIBERATION.stop, LIBERATION_MAP.width));
    await wait(300);
    set((current) => ({ ...current, illust: null }));
    await wait(1100);
    await say("return");
    await moveParty(U3F7_LIBERATION.walkOut, U3F7_ESCORT.speed);
    curtain(true, 1000);
    void fadeOutBgm(1200);
    await wait(1100);
    finishRun();
  };
  const finishRun = () => {
    cancelSection();
    stopSounds(300);
    void fadeOutBgm(800);
    curtain(true, 300);
    callbacks.current.onCleared(escortRef.current.correctIds);
  };

  /* ------------------------------------------------------------ failure */
  const runFail = () => section(async () => {
    const remembered = escortRef.current.memoryRestored;
    party.current.moving = false;
    teamWalking(false);
    set((current) => ({ ...current, team: { ...current.team, support: { ...current.team.support, pose: "supportDown" } }, heal: null }));
    await wait(700);
    await say(remembered ? "failRemembered" : "fail");
    set((current) => ({ ...current, shieldBright: current.shieldBright + 1 })); // the protection (already round everyone) holds
    await wait(900);
    await say("failHold");
    void fadeOutBgm(1200);
    curtain(true, 1000);
    await wait(1100);
    setUi("gameover");
  }, () => { void fadeOutBgm(500); curtain(true, 300); setUi("gameover"); });

  /** [7층 처음부터 다시 도전]: a brand new attempt from the hideout story (nothing of the failed one is kept). */
  const retryFromStart = () => {
    cancelSection();
    stopSounds(100);
    resetAttempt();
    if (storySeenRef.current) { toEscortStart(); void runEscortIntro(); }
    else void runStart();
  };
  const returnToCamp = () => {
    cancelSection();
    stopSounds(100);
    void fadeOutBgm(800);
    callbacks.current.onReturnToCamp();
  };

  /* ------------------------------------------------------------ lifecycle */
  useEffect(() => {
    unmounted.current = false;
    Object.values(SFX).forEach((url) => void preloadUnit3SfxFile(url));
    if (debugStart === "escort") { toEscortStart(); void runEscortIntro(); }
    else if (debugStart === "liberation") {
      const done = finishFloor7MemoryStory({ ...createFloor7Escort(), processed: UNIT3_FLOOR7_ESCORT.total, answeredIndex: UNIT3_FLOOR7_ESCORT.total - 1, firedEvents: ["talk3", "memory6", "success"] });
      escortRef.current = done; setEscort(done);
      void section(runLiberationBody, () => finishRun());
    } else if (!debugStart && storySeenRef.current) {
      void decodeImages(U3F7_IMAGE_URLS, 4000).then(() => { if (!unmounted.current) { toEscortStart(); void runEscortIntro(); } });
    }
    else void runStart();
    return () => {
      unmounted.current = true;
      cancelSection();
      stopSounds(150);
      bgmToken.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------ render */
  const map = MAPS[scene.part];
  const feetY = map.feetY;
  // Hotfix 1: on the street every standing is drawn at one smaller scale (aspect and feet kept)
  const k = scene.part === "liberation" ? K : 1;
  const P = useMemo(() => k === 1 ? U3F7_POSES
    : Object.fromEntries(Object.entries(U3F7_POSES).map(([id, pose]) => [id, { ...pose, visibleH: pose.visibleH * k }])) as typeof U3F7_POSES, [k]);
  const actorsOf = (record: Record<string, Actor>) => Object.entries(record);
  const free = useMemo(() => actorsOf(scene.free), [scene.free]);
  const members = useMemo(() => actorsOf(scene.team), [scene.team]);
  // the panel stays until the answer / explanation is confirmed — also after the answer that ends the attempt
  const showQuestion = ui === "question" && questionIndex < UNIT3_FLOOR7_ESCORT.total;
  const supportPose = scene.team.support.pose;
  const legs0 = supportPose === "supportDown" ? U3F7_LEGS.supportDown : U3F7_LEGS.support;
  const legs = { dx: legs0.dx * k, dy: legs0.dy * k };
  const PV = U3F7_VFX.protection;

  const exclamation = (key: string, x: number, top: number) => scene.alarms[key] ? (
    <GridSprite key={`${key}-${scene.alarms[key]}`} className="u3f7-alarm" src={U3EM_IMAGES.exclamation} cols={12} rows={1} frames={12} fps={7}
      frameW={60} frameH={60} scale={1.5} loop={false} style={{ left: x - 45, top }}
      onEnd={() => setScene((current) => ({ ...current, alarms: { ...current.alarms, [key]: 0 } }))} />
  ) : null;
  const fogSprite = (key: string, x: number, flip: boolean, className = "", scale = 2.6) => (
    <div key={key} className={`u3f7-fog ${className}`} style={{ left: x, top: feetY - 119 * scale, transform: flip ? "scaleX(-1)" : undefined, width: 384 * scale, height: 128 * scale }}>
      <GridSprite src={U3EM_IMAGES.fog} cols={4} rows={4} frames={16} fps={10} frameW={384} frameH={128} scale={scale} loop paused={ui === "question"} />
    </div>
  );

  const hideoutWorld = scene.part === "hideout" && (() => {
    const R = H.rest;
    return (
      <>
        <img className={`u3f7-resting ${scene.resting === "resting" ? "is-on" : ""}`} src={HIDEOUT_RESTING.src} alt="" draggable={false} data-testid="u3f7-resting"
          style={{ left: R.left, top: R.top, width: R.width, height: R.height }} />
        <img className={`u3f7-resting ${scene.resting === "empty" ? "is-on" : ""}`} src={H.emptyBed} alt="" draggable={false} data-testid="u3f7-empty-bed"
          style={{ left: R.left, top: R.top, width: R.width, height: R.height }} />
        {free.map(([id, a]) => <EventMapActor key={id} id={id} actor={a} pose={P[a.pose]} groundY={feetY} phaseMs={(a.z * 137) % 560} />)}
        <div className={`u3f7-ceiling ${scene.ceiling ? "is-on" : ""}`} style={{ left: 3700, width: 2060 }} />
        {scene.entranceFog && fogSprite("entrance", H.entranceX - 384 * 2.2 * 0.55, false, "is-entrance", 2.2)}
      </>
    );
  })();

  const collapseVfx = scene.part === "hideout" && scene.collapse > 0 && (
    <>
      {H.cracks.map((c, i) => (
        <GridSprite key={`crack-${scene.collapse}-${i}`} className="u3f7-vfx" src={U3F7_VFX.crackWall.src} cols={6} rows={2} frames={12} fps={16} frameW={88} frameH={126} scale={3} loop={false}
          style={{ left: c.x - 5 * 3, top: c.y - 5 * 3 }} />
      ))}
      <GridSprite key={`floor-${scene.collapse}`} className="u3f7-vfx" src={U3F7_VFX.crackFloor.src} cols={3} rows={4} frames={12} fps={16} frameW={200} frameH={28} scale={3} loop={false}
        style={{ left: H.floorCrack.x - 6 * 3, top: H.floorCrack.y - 8 * 3 }} />
      {H.dust.map((c, i) => (
        <div key={`dust-${scene.collapse}-${i}`} className="u3f7-vfx-slot" style={{ left: c.x - 16 * 3, top: c.y - 2 * 3, animationDelay: `${i * 190}ms` }}>
          <GridSprite className="u3f7-vfx" src={U3F7_VFX.dust.src} cols={8} rows={2} frames={16} fps={16} frameW={32} frameH={96} scale={3} loop={false} />
        </div>
      ))}
    </>
  );

  // Hotfix 1: the v2 dome round everyone (데네브 … 루나) from their visible bounds; it moves with the formation
  const SH = u3f7ShieldSpec();
  const shieldScale = SH.scale;
  const shield = (x: number) => scene.shield === "escort" && (
    <div key={`shake-${scene.shieldShake}`} className={`u3f7-shield ${scene.shieldShake ? "is-shaking" : ""}`}
      style={{ left: x - PV.ax * shieldScale, top: feetY - PV.ay * shieldScale, width: PV.w * shieldScale, height: PV.h * shieldScale }} data-testid="u3f7-shield">
      <div key={`bright-${scene.shieldBright}`} className={`u3f7-shield-glow ${scene.shieldBright ? "is-bright" : ""}`}>
        <GridSprite src={PV.src} cols={PV.cols} rows={PV.rows} frames={PV.frames} fps={PV.fps} frameW={PV.w} frameH={PV.h} scale={shieldScale} loop />
      </div>
    </div>
  );

  const formation = scene.formation && (
    <div ref={formationRef} className="u3f7-formation" data-testid="u3f7-formation" style={{ transform: `translate3d(${party.current.x}px,0,0)` }}>
      {/* the dark aura on 아론's legs (wrong answers), under the people */}
      <div className={`u3f7-legs-dark ${scene.memory ? "is-shaking" : ""}`} key={`legs-${scene.memory}`}
        style={{ left: legs.dx - 70, top: feetY - legs.dy - 40, opacity: scene.team.support.shown ? scene.legsDark : 0 }} />
      {members.map(([id, a]) => <EventMapActor key={id} id={id} actor={a} pose={P[a.pose]} groundY={feetY} phaseMs={(a.z * 137 + id.length * 53) % 560} />)}
      {shield(SH.x)}
      {/* "!" over the heads (formation coordinates); 카이든 / 카프 inside the composite at their own heads */}
      {exclamation("deneb", scene.team.deneb.x, feetY - P.deneb.visibleH - 96)}
      {exclamation("luna", scene.team.luna.x, feetY - P.luna.visibleH - 96)}
      {exclamation("supportKaiden", U3F7_SUPPORT_HEADS.kaiden.dx * k, feetY - U3F7_SUPPORT_HEADS.kaiden.h * k - 96)}
      {exclamation("supportKaf", U3F7_SUPPORT_HEADS.kaf.dx * k, feetY - U3F7_SUPPORT_HEADS.kaf.h * k - 96)}
      {scene.intrusion > 0 && (
        <GridSprite key={`intrusion-${scene.intrusion}`} className="u3f7-vfx u3f7-intrusion" src={U3F7_VFX.intrusion.src} cols={4} rows={3} frames={12} fps={16} frameW={40} frameH={32} scale={3} loop={false}
          style={{ left: legs.dx - 20 * 3, top: feetY - legs.dy - 18 * 3 }} />
      )}
      {scene.heal && (
        <div className={`u3f7-heal ${scene.heal.fading ? "is-fading" : ""}`} data-heal-kind={scene.heal.kind}>
          {(() => {
            const HV = UNIT3_FLOOR6_HEAL_VFX;
            const sheet = HV[scene.heal.kind];
            const n = scene.heal.n;
            return (
              <GridSprite key={`heal-${n}-${scene.heal.kind}`} className="u3f6em-heal" src={sheet.src} cols={sheet.cols} rows={sheet.rows} frames={sheet.frames} fps={sheet.fps}
                frameW={HV.frameW} frameH={HV.frameH} scale={HV.scale} loop={scene.heal.kind === "loop"}
                onEnd={scene.heal.kind === "start" ? () => setScene((current) => current.heal && current.heal.n === n && current.heal.kind === "start" ? { ...current, heal: { ...current.heal, kind: "loop" } } : current) : undefined}
                style={{ left: legs.dx - HV.anchorX * HV.scale, top: feetY - legs.dy - HV.anchorY * HV.scale }} />
            );
          })()}
        </div>
      )}
      {scene.memory > 0 && [U3F7_FORMATION.theo, U3F7_SUPPORT_SPLIT.aron].map((x, i) => (
        <GridSprite key={`memory-${scene.memory}-${i}`} className="u3f7-vfx u3f7-memory" src={U3EM_IMAGES.memoryAwakening} cols={M.cols} rows={M.rows} frames={M.frames} fps={M.fps} frameW={M.frameW} frameH={M.frameH} scale={M.scale} loop={false}
          style={{ left: x - M.pivotX * M.scale, top: feetY - M.pivotY * M.scale }} />
      ))}
      {scene.drop > 0 && (
        <img key={`drop-${scene.drop}`} className="u3f7-drop" src={POTION_ICON} alt="" draggable={false}
          style={{ left: U3F7_FORMATION.luna - 40, top: feetY - 150 }} />
      )}
    </div>
  );

  const escapeWorld = scene.part === "escape" && (
    <>
      {scene.trail.n > 0 && (
        <>
          <GridSprite key={`trail-floor-${scene.trail.n}`} className="u3f7-vfx" src={U3F7_VFX.crackFloor.src} cols={3} rows={4} frames={12} fps={16} frameW={200} frameH={28} scale={3} loop={false}
            style={{ left: scene.trail.x - 6 * 3, top: feetY - 3 - 8 * 3 }} />
          <GridSprite key={`trail-dust-${scene.trail.n}`} className="u3f7-vfx" src={U3F7_VFX.dust.src} cols={8} rows={2} frames={16} fps={16} frameW={32} frameH={96} scale={3} loop={false}
            style={{ left: scene.trail.x + 140 - 16 * 3, top: 380 }} />
        </>
      )}
      {scene.chain !== "none" && (() => {
        const C = U3F7_VFX.chain;
        const style = { left: U3F7_ESCORT.exitX - C.ax * C.scale, top: feetY - 180 - C.ay * C.scale };
        if (scene.chain === "closed") return <img className="u3f7-chain" src={U3F7_VFX.chainClosed} alt="" draggable={false} style={{ ...style, width: C.w * C.scale, height: C.h * C.scale }} data-testid="u3f7-chain" data-chain="closed" />;
        const spec = scene.chain === "push" ? U3F7_VFX.chainPush : U3F7_VFX.chainRelease;
        return <GridSprite key={`chain-${scene.chainN}`} className="u3f7-chain" src={spec.src} cols={spec.cols} rows={2} frames={spec.frames} fps={spec.fps} frameW={C.w} frameH={C.h} scale={C.scale} loop={false}
          onEnd={() => setScene((current) => current.chain === "push" ? { ...current, chain: "closed" } : current.chain === "release" ? { ...current, chain: "none" } : current)} style={style} />;
      })()}
    </>
  );

  const liberationWorld = scene.part === "liberation" && (
    <>
      {/* the citizens are simply there (no fade): the camera brings them into view; the party walks in front of them */}
      <EventMapActor id="citizens" actor={{ ...person("citizens", U3F7_LIBERATION.citizens, "R", 0, scene.citizens), fadeMs: 0 }} pose={P.citizens} groundY={feetY - 6} phaseMs={0} />
      <EventMapActor id="figure" actor={{ ...person("figure", U3F7_LIBERATION.figure, "R", 0, scene.figure === "in"), fadeMs: scene.figure === "in" ? 2600 : 2200 }} pose={P.figure} groundY={feetY - 12} phaseMs={0} />
      <div className={`u3f7-lib-rear ${scene.libRearFog ? "is-on" : ""}`}>{fogSprite("lib-rear", -560, false, "", 2.4)}</div>
      {scene.libExit && <div className="u3f7-light-exit" style={{ left: U3F7_LIBERATION.exitX - 160, top: feetY - 380 }} />}
    </>
  );

  return (
    <div ref={frameRef} className="u4-frame u3f7-frame">
      <div ref={rootRef} className="u3em-root is-entered u4-root u3f7-root" data-testid="u3f7-screen" data-ui={ui} data-part={scene.part}
        data-value={escort.value} data-processed={escort.processed} data-memory={escort.memoryRestored ? "1" : "0"} data-healed={escort.healed ? "1" : "0"}
        data-story={story?.key ?? ""} data-attempt={attempt} data-figure={scene.figure}
        style={{ left: (frame.w - vw) / 2, top: (frame.h - vh) / 2, width: vw, height: vh, background: map.underColor }}>
        <div className={`u3f7-shake ${scene.quake ? `is-quaking-${scene.quake % 2}` : ""} ${scene.pillarGone ? "is-pillar-gone" : ""}`}>
          <ParallaxScene key={scene.part} ref={sceneHandle} map={map} viewScale={viewScale}
            overlay={<>
              {collapseVfx}
              {scene.part === "hideout" && shield(H.shield.x)}
              {scene.part === "hideout" && <>
                {(["deneb", "kaiden", "kaf", "luna"] as const).map((id) => exclamation(id, scene.free[id].x, feetY - P[scene.free[id].pose].visibleH - 96))}
                {exclamation("restTheo", H.heads.theo.x, H.heads.theo.y - 96)}
                {exclamation("restAron", H.heads.aron.x, H.heads.aron.y - 96)}
              </>}
            </>}>
            {hideoutWorld}
            {liberationWorld}
            {escapeWorld}
            {formation}
          </ParallaxScene>
          {/* Hotfix 1 · the escort's two black fogs, fixed to the screen edges (map px × viewScale, no camera lag); their
              cut outer ends and a solid fog-coloured fill stay outside the screen (overscan) */}
          {scene.part === "escape" && scene.edgeFog !== "off" && (
            <div className={`u3f7-edge-fogs is-${scene.edgeFog}`} style={{ transform: `scale(${viewScale})` }} data-testid="u3f7-edge-fogs">
              <div className="u3f7-edge-fog is-left" style={{ left: EDGE_FOG.leftMass - EDGE_FOG.massW * EDGE_FOG.scale }}>
                <div key={`l-${scene.fogLunge}`} className={`u3f7-edge-fog-move ${scene.fogLunge ? "is-lunge" : ""}`}>
                  <div className="u3f7-edge-fill" />
                  <GridSprite src={U3EM_IMAGES.fog} cols={4} rows={4} frames={16} fps={10} frameW={384} frameH={128} scale={EDGE_FOG.scale} loop paused={ui === "question"} />
                </div>
              </div>
              <div className="u3f7-edge-fog is-right" style={{ left: EDGE_FOG.rightMass - (EDGE_FOG.frameW - EDGE_FOG.massW) * EDGE_FOG.scale }}>
                <div key={`r-${scene.fogPush}`} className={`u3f7-edge-fog-move ${scene.fogPush ? "is-pushed" : ""}`}>
                  <div className="u3f7-edge-flip">
                    <div className="u3f7-edge-fill" />
                    <GridSprite src={U3EM_IMAGES.fog} cols={4} rows={4} frames={16} fps={10} frameW={384} frameH={128} scale={EDGE_FOG.scale} loop paused={ui === "question"} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        {/* 함께 돌아오는 기억 (HQ still / portal entry) and 광복 이후 illustrations: centred, dissolving */}
        <div className={`u3f6em-overlay u3f7-illust ${scene.illust ? "is-on" : ""}`} aria-hidden={!scene.illust} data-illust={scene.illust ?? ""}>
          <div className="u3f1-stage-frame">
            <div className={`u3f7-hq u3f1-stage-illust ${scene.illust === "hq" ? "is-current" : ""}`}>{HQ_LAYERS.map((src) => <img key={src} src={src} alt="" draggable={false} />)}</div>
            <img className={`u3f1-stage-illust ${scene.illust === "portal" ? "is-current" : ""}`} src={PORTAL_ILLUST} alt="" draggable={false} />
            <img className={`u3f1-stage-illust ${scene.illust === "relief" ? "is-current" : ""}`} src={U3F7_ILLUST.relief} alt="" draggable={false} />
            <img className={`u3f1-stage-illust ${scene.illust === "classroom" ? "is-current" : ""}`} src={U3F7_ILLUST.classroom} alt="" draggable={false} />
          </div>
        </div>
        <div className={`u3f7-haze ${scene.haze ? "is-on" : ""}`} aria-hidden="true" />
        <div className={`u3em-curtain ${scene.curtain ? "is-closed" : ""}`} style={{ transitionDuration: `${scene.curtainMs}ms` }} />
        <Unit3Floor4Caption text={caption} holdMs={0} />
        {vignette > 0 && <div key={`vignette-${vignette}`} className="u4-vignette" aria-hidden="true" />}

        {scene.part === "escape" && (ui === "question" || (ui === "none" && !story && escort.processed > 0 && escort.processed < UNIT3_FLOOR7_ESCORT.total && !escort.failed)) && (
          <div className="u4-hud u3f7-hud" role="status" aria-label={UNIT3_FLOOR7_TEXTS.gaugeLabel} data-testid="u3f7-hud">
            <span className="u4-hud-label">{UNIT3_FLOOR7_TEXTS.gaugeLabel}</span>
            <span className="u4-hud-gauge u3f7-gauge" aria-hidden="true"><span style={{ width: `${escort.value}%` }} /></span>
            <strong>{escort.value} / {UNIT3_FLOOR7_ESCORT.max}</strong>
            <span className="u4-hud-count">처리 문항 {escort.processed} / {UNIT3_FLOOR7_ESCORT.total}</span>
          </div>
        )}
        {showQuestion && questions[questionIndex] && (
          <section className="dungeon-room-event-panel is-question u4-question-panel" aria-label="호위 문제">
            <QuestionScreen key={`${attempt}-${questionIndex}`} embedded eyebrow={`QUESTION ${questionIndex + 1} / ${UNIT3_FLOOR7_ESCORT.total}`}
              questions={[questions[questionIndex]]} instanceSeed={`u3f7-${attempt}-${questionIndex}`} onNavigate={() => undefined}
              onReviewChange={(result) => handleReview(result.questionId, result.isCorrect)}
              onResult={(result) => { handleReview(result.questionId, result.isCorrect); handleProcessed(); }} />
          </section>
        )}
        {ui === "guide" && (
          <div className="pixel-popup-backdrop u4-guide">
            <section className="pixel-rpg-popup" role="dialog" aria-modal="true" aria-labelledby="u3f7-guide-title">
              <header><p className="eyebrow">던전 7층 · 호위</p><h2 id="u3f7-guide-title">{UNIT3_FLOOR7_TEXTS.title}</h2></header>
              <p className="u4-guide-text u3f7-guide-text">{UNIT3_FLOOR7_TEXTS.guide}</p>
              <div className="quest-reward-actions"><button type="button" onClick={() => uiDone.current?.()}>확인</button></div>
            </section>
          </div>
        )}
        {ui === "title" && <div className="u4-title" aria-live="polite">{UNIT3_FLOOR7_TEXTS.title}</div>}
        {ui === "success" && <div className="u4-banner" role="status">{UNIT3_FLOOR7_TEXTS.success}</div>}
        {ui === "gameover" && (
          <PlayerDefeatedOverlay busy={false} className="u4-gameover u3f7-gameover" eyebrow="RESCUE FAILED" title={UNIT3_FLOOR7_TEXTS.failTitle}
            message={<span className="u3f7-fail-text">{UNIT3_FLOOR7_TEXTS.failMessage}</span>}
            retryLabel={UNIT3_FLOOR7_TEXTS.retry} returnLabel={UNIT3_FLOOR7_TEXTS.toCamp} onRetry={retryFromStart} onReturnToBaseCamp={returnToCamp} />
        )}

        {story && (
          <div className={`u3em-dialogue u4-dialogue ${scene.illust ? "" : "is-top"} ${story.inner ? "is-inner" : ""}`} data-segment={story.key}>
            <StoryPlayer key={`${attempt}-${story.key}`} sequence={story.sequence} playerName={playerName} playerStatus={playerStatus}
              presentationMode="baseCampOverlay" onNavigate={onNavigate} onComplete={() => storyDone.current?.()} />
          </div>
        )}
        {skippable && <button type="button" className="story-dialogue-skip-button u3em-skip" onClick={() => skipRef.current?.()}>건너뛰기</button>}
      </div>
    </div>
  );
}
