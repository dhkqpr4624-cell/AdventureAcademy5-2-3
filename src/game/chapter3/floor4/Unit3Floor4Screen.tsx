import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ScreenId } from "../../../app/routes";
import { StoryPlayer } from "../../story/StoryPlayer";
import { QuestionScreen } from "../../../screens/QuestionScreen/QuestionScreen";
import { PlayerDefeatedOverlay } from "../../../components/PlayerDefeatedOverlay";
import type { PlayerState } from "../../player/playerState";
import type { Question } from "../../../types/question";
import type { StorySequence } from "../../../types/story";
import { fadeOutBgm, getBgmDebugState, playBgm, setBgmLevel } from "../../audioBgm";
import { playBarrierImpact, playBarrierSpawn, playRifleShot, playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../../audio/chapter3ProceduralSfx";
import { GridSprite } from "../eventMap/GridSprite";
import { U3EM_IMAGES, U3EM_POSES, U3EM_SCENE } from "../eventMap/Unit3Floor3EventMap";
import { EventMapActor, decodeImages, type EventMapActorState, type EventMapPose } from "../eventMap/eventMapActor";
import { UNIT3_FLOOR4_SEGMENTS, UNIT3_FLOOR4_SHANGHAI_STORY, UNIT3_FLOOR4_STAGE_ID, UNIT3_FLOOR4_TAPGOL_STORY, UNIT3_FLOOR4_PORTRAIT_URLS, type Unit3Floor4SegmentKey } from "../../../data/chapter3/floor4Stories";
import { drawUnit3Floor4Questions } from "../../../data/chapter3/floor4Questions";
import { UNIT3_FLOOR4_DEFENSE, applyFloor4Answer, createFloor4Defense, processFloor4Question, type Floor4DefenseState } from "../unit3Floor4";
import { Unit3Floor4Caption, Unit3Floor4Stage, UNIT3_FLOOR4_STAGE_IMAGE_URLS } from "./Unit3Floor4Stage";

/**
 * Phase 5 · Unit 3 Floor 4 — the whole floor in one dedicated screen (no 3D dungeon, no monster fights, no
 * player standing / weapon / HP / potion UI):
 *
 *   탑골공원 (illustration stage) → 아우내 장터 event map (entrance, 루나 발견, 헌병 등장, 포위, 보호막 생성)
 *   → 12-question shield defense (rules: unit3Floor4.ts) → fail: collapse + game over (retry / camp)
 *   → success: scripted collapse, 체포, 안전한 골목, 기록의 문, 대한민국 임시정부, 루나의 선택 → base camp.
 *
 * Phase 5 hotfix:
 * - Camera: a 16:9 game viewport (letterboxed on other screens) that always shows the map's full height; the
 *   2172×724 map is wider than 16:9 (1287 units at that height), the rest stays outside the camera, which is
 *   fixed on the market centre so both 헌병 lines, both shields, the four and the crowd are all in view.
 * - People render at 75 % of their Phase 5 size (same ratios between them, PNGs untouched); a larger crowd from
 *   the supplied resident PNGs; 헌병 경찰 on both sides (scripted only: walk in, offense pose + muzzle flash +
 *   shot, back to standing; never a hit on a resident).
 * - Feedback: correct → a blue orb flies from the answer to the gauge (the visible gauge rises when it lands)
 *   and a short line from one of the four; wrong → one red edge vignette and a line. The old light-flow beams
 *   are no longer played (the sheet and its definition stay).
 * - New shield sheets (방어_작음 / 일반 / 큼 loops, 균열 → 균열 loop → 깨짐), all on the Floor 3 barrier anchor.
 *
 * One bottom-right 「건너뛰기」: story before the defense → the defense start; the defense itself → no skip;
 * stories between questions → the next question; after the success → finished (루나 joins); failure → game over.
 * BGM: the single Strong track, started after the 만세 recording ends and only ramped (setBgmLevel).
 */

const BASE = import.meta.env.BASE_URL;
const F4 = `${BASE}assets/chapter3/floor4/`;
const SFX = `${BASE}assets/audio/sfx/unit3-f4/`;
export const U4_SFX = {
  murmur: `${SFX}crowd-murmur.mp3`, manse: `${SFX}crowd-manse.mp3`,
  // final release hotfix: 정재용's two voice recordings (declaration-01 / -02) removed — his lines stay as text
  command1: `${SFX}command-japanese-01.mp3`, command2: `${SFX}command-japanese-02.mp3`,
  whistle: `${SFX}military-whistle.wav`, footsteps: `${SFX}military-footsteps.wav`,
  rumble: `${SFX}heavy-rumble.wav`, impact: `${SFX}heavy-impact.wav`,
  // Phase 5 hotfix 2: supplied Crack SFX — the 방어_균열 start only (heavy-impact.wav is the Break, 방어_깨짐 only)
  crack: `${SFX}shield-crack.wav`,
} as const;
/** Levels from each file's loudness (ffmpeg ebur128), so the recordings sit together under the Unit 3 SFX bus. */
const SFX_LEVEL = { murmur: 0.3, manse: 0.62, command1: 0.3, command2: 0.3, whistle: 0.14, footsteps: 0.7, rumble: 0.42, impact: 0.3, crack: 0.42 } as const;
/** BGM levels relative to the track's scene volume: story ≈ 40 %, defense 100 %, talk between questions 70 %. */
export const U4_BGM = { id: "unit3-dungeon4" as const, story: 0.4, defense: 1, talk: 0.7, rampMs: 1500 };

const SHIELD_DIR = `${F4}vfx/shield/`;
export const U4_IMAGES = {
  background: `${F4}eventmap/background.png`, wall: `${F4}eventmap/foreground.png`, ground: `${F4}eventmap/ground.png`,
  recordDoor: `${F4}vfx/record-door.png`, rift: `${F4}vfx/dungeon-rift.png`,
  // Phase 5 hotfix: supplied shield sheets (all 128×256 cells on the Floor 3 barrier anchor; 큼 is 256 wide to
  // the right, 깨짐 is 256 wide with the barrier 64 px in).
  shieldSpawn: `${SHIELD_DIR}spawn-16f.png`, shieldSmall: `${SHIELD_DIR}hold-small-16f.png`, shieldNormal: `${SHIELD_DIR}hold-normal-16f.png`,
  shieldLarge: `${SHIELD_DIR}hold-large-16f.png`, shieldCracking: `${SHIELD_DIR}cracking-16f.png`, shieldCrackedLoop: `${SHIELD_DIR}cracked-loop-16f.png`,
  shieldShatter: `${SHIELD_DIR}shatter-20f.png`,
} as const;
/** Phase 5 PixelFX sheets kept for reuse but no longer played on Floor 4 (light flow replaced by the orb, the
 *  rest by the supplied shield sheets and the 헌병 shots). Not preloaded. */
export const U4_RETIRED_VFX = {
  lightFlow: `${F4}vfx/light-flow.png`, attack: `${F4}vfx/incoming-attack.png`, shockwave: `${F4}vfx/giant-shockwave.png`, crack: `${F4}vfx/shield-crack.png`,
} as const;

/** Phase 5 hotfix: every event-map person at 75 % of the Phase 5 size (ratios between people unchanged). */
export const U4_PEOPLE_SCALE = 0.75;
const pose = (src: string, w: number, h: number, box: [number, number, number, number], visibleH: number, natural: "L" | "R" = "R"): EventMapPose =>
  ({ src, w, h, left: box[0], top: box[1], right: box[2], bottom: box[3], natural, visibleH });
const scaled = (p: EventMapPose): EventMapPose => ({ ...p, visibleH: p.visibleH * U4_PEOPLE_SCALE });
/** 헌병 standing: visible 260 px tall. */
const POLICE_H = 171 / U4_PEOPLE_SCALE;
/**
 * Phase 5 hotfix 2: the offense PNG is drawn at a smaller pixel density. Matched on the body, not the canvas:
 * the cap is 97 px wide on the standing PNG and 44 px on the offense PNG (×2.205), so the offense visible box
 * (117 px tall) shows at 117 × 2.205 / 260 of the standing height (the aiming pose is about as tall). Its box is
 * centred on the head (offense head centre x 34 → the same −20 standing-px offset from the box centre as the
 * standing PNG) so the body does not jump back when the rifle comes up; feet stay on the bottom alpha row.
 */
const POLICE_BODY_RATIO = 97 / 44;
/** Phase 5 hotfix 2: lying / helped residents were small next to the standing ones — matched on head and body
 *  size (the two-person helping PNG on its two bodies). */
export const U4_DOWN_SCALE = { crouch: 1.5, fallenFemale: 1.5, fallenMale: 1.75 } as const;
/** Supplied Floor 4 people (alpha > 128 boxes measured from the PNGs), before U4_PEOPLE_SCALE. */
const BASE_POSES: Record<string, EventMapPose> = {
  deneb: U3EM_POSES.deneb, denebDefense: U3EM_POSES.denebDefense,
  // No 카이든 defense pose was supplied: his standing (natural facing left) is used while he defends.
  kaiden: U3EM_POSES.kaiden, kafAcademy: U3EM_POSES.kafAcademy, kafDefense: U3EM_POSES.kafDefense,
  luna: pose(`${F4}standing/luna-period.png`, 1160, 1355, [127, 55, 968, 1327], 226),
  lunaDefense: pose(`${F4}standing/luna-period-defense-R.png`, 1160, 1355, [141, 71, 1056, 1314], 232),
  elder: pose(`${F4}standing/protester-elder.png`, 1160, 1355, [205, 48, 1070, 1342], 208),
  female: pose(`${F4}standing/protester-female.png`, 1160, 1355, [140, 56, 1098, 1332], 218),
  male: pose(`${F4}standing/protester-male.png`, 1160, 1355, [243, 24, 1067, 1335], 228),
  student: pose(`${F4}standing/protester-student.png`, 1160, 1355, [232, 27, 1002, 1332], 216),
  crouch: pose(`${F4}standing/resident-crouch.png`, 262, 239, [22, 6, 245, 238], 150 * U4_DOWN_SCALE.crouch),
  fallenFemale: pose(`${F4}standing/resident-fallen-female.png`, 511, 341, [9, 50, 500, 325], 86 * U4_DOWN_SCALE.fallenFemale),
  fallenMale: pose(`${F4}standing/resident-fallen-male.png`, 306, 204, [18, 36, 289, 192], 74 * U4_DOWN_SCALE.fallenMale),
  police: pose(`${F4}standing/military-police.png`, 231, 270, [58, 7, 199, 267], POLICE_H),
  policeShoot: pose(`${F4}standing/military-police-offense.png`, 106, 124, [-6, 4, 92, 121], POLICE_H * (117 * POLICE_BODY_RATIO) / 260),
};
export const U4_POSES: Record<string, EventMapPose> = Object.fromEntries(Object.entries(BASE_POSES).map(([id, p]) => [id, scaled(p)]));
export const U4_IMAGE_URLS: string[] = [...new Set([
  ...Object.values(U4_IMAGES), ...Object.values(U4_POSES).map((p) => p.src), U3EM_IMAGES.barrierImpact, U3EM_IMAGES.exclamation,
])];
export const U4_ALL_PRELOAD_URLS: string[] = [...U4_IMAGE_URLS, ...UNIT3_FLOOR4_STAGE_IMAGE_URLS, ...UNIT3_FLOOR4_PORTRAIT_URLS];

/* ------------------------------------------------------------------ camera, layout */
const G = U3EM_SCENE.groundY;
/** 16:9 at the map's full height: 724 × 16 / 9 ≈ 1287 scene units wide, centred on the market. */
export const U4_CAMERA = { aspect: 16 / 9, width: (U3EM_SCENE.height * 16) / 9, centerX: 1086 } as const;
export const U4_CAMERA_X = U4_CAMERA.centerX - U4_CAMERA.width / 2;
type Facing = "L" | "R";
type CrowdMember = { id: string; pose: string; x: number; facing: Facing; back?: boolean; z: number };
/** Residents (front row + a back row 16 units up). 유관순 front and centre. Roles: see EVAC6 / EVAC_SUCCESS / ARRESTED. */
export const U4_CROWD: CrowdMember[] = [
  { id: "liaison", pose: "male", x: 935, facing: "L", back: true, z: 2 },
  { id: "e1", pose: "male", x: 1012, facing: "R", back: true, z: 2 },
  { id: "e2", pose: "female", x: 1085, facing: "L", back: true, z: 2 },
  { id: "e3", pose: "elder", x: 1155, facing: "R", back: true, z: 2 },
  { id: "e4", pose: "student", x: 1222, facing: "R", back: true, z: 2 },
  { id: "e5", pose: "female", x: 1290, facing: "L", back: true, z: 2 },
  { id: "elder", pose: "elder", x: 975, facing: "L", z: 4 },
  { id: "male", pose: "male", x: 1048, facing: "R", z: 4 },
  { id: "yu", pose: "female", x: 1118, facing: "R", z: 5 },
  { id: "female2", pose: "female", x: 1188, facing: "L", z: 4 },
  { id: "student", pose: "student", x: 1252, facing: "L", z: 4 },
];
const EVAC6 = ["elder", "student", "liaison", "e3", "e4"] as const;
const EVAC_SUCCESS = ["female2", "e1", "e2", "e5"] as const;
const POLICE_L = [{ id: "pL1", x: 470, back: true }, { id: "pL2", x: 515 }, { id: "pL3", x: 560, back: true }] as const;
const POLICE_R = POLICE_L.map((p, i) => ({ ...p, id: `pR${i + 1}`, x: 2 * U4_CAMERA.centerX - p.x }));
export const U4_POLICE = { L: POLICE_L.map((p) => p.id) as string[], R: POLICE_R.map((p) => p.id) as string[] };
export const U4_LAYOUT = {
  shieldLeft: 632, shieldRight: 1540, exitX: 1190,
  entrance: { deneb: 660, kaf: 775, kaiden: 890 }, entranceDistance: 700, policeDistance: 330,
  defense: { deneb: 708, kaiden: 830, kaf: 1342, luna: 1472 },
  police: Object.fromEntries([...POLICE_L, ...POLICE_R].map((p) => [p.id, p.x])) as Record<string, number>,
  fallen: { fallenA: 1188, pair: 975 },
  alley: { pair: 735, elder: 880, luna: 1010, deneb: 1140, kaf: 1270, kaiden: 1400 },
  door: { x: 1620, luna: 1000, deneb: 1150, kaf: 1290, kaiden: 1430 },
  rifts: [520, 1650],
} as const;
const BACK_DY = 16;
const BARRIER = { w: 128, h: 256, scale: 1.05, bottomEndX: 86, bottomEndY: 240, apexX: 40, apexY: 128 } as const;
const shieldTop = G - BARRIER.bottomEndY * BARRIER.scale;

/** Shield picture by the shown shield value (visual only): 1–35 작음, 36–75 일반, 76–100 큼. */
export type U4ShieldTier = "small" | "normal" | "large";
export const floor4ShieldTier = (level: number): U4ShieldTier => (level >= 76 ? "large" : level >= 36 ? "normal" : "small");
const TIER_RANGE: Record<U4ShieldTier, [number, number]> = { small: [1, 35], normal: [36, 75], large: [76, 100] };

export const U4_CHEERS = {
  correct: { luna: "바로 그거야!", kaf: "잘했어요!", kaiden: "잘했다.", deneb: "역시 당신이에요!" },
  wrong: { luna: "윽, 아직 멀었어!", kaf: "방어막이 약해졌어요!", kaiden: "아직이다!", deneb: "모두 힘내세요!" },
} as const;
type Cheerer = keyof typeof U4_CHEERS.correct;

type ShieldPhase = "none" | "spawn" | "hold" | "crack" | "crackLoop" | "shatter";
type Scene = {
  actors: Record<string, EventMapActorState>;
  shield: ShieldPhase; impact: Record<Facing, number>; shake: Record<Facing, number>;
  shots: Record<string, number>; rifts: boolean; door: boolean; alarms: Record<string, number>;
  curtain: boolean; curtainMs: number; quake: number; quakeLong: boolean;
};
const actor = (poseId: string, x: number, facing: Facing, z: number, shown = true, back = false): EventMapActorState =>
  ({ pose: poseId, x, facing, shown, moveMs: 0, fadeMs: 600, z, walking: false, pace: "walk", dy: back ? BACK_DY : 0 });
const crowdScene = (): Record<string, EventMapActorState> => {
  const E = U4_LAYOUT.entrance, D = U4_LAYOUT.entranceDistance, F = U4_LAYOUT.fallen, PD = U4_LAYOUT.policeDistance;
  const people: Record<string, EventMapActorState> = {
    deneb: actor("deneb", E.deneb - D, "R", 8), kaf: actor("kafAcademy", E.kaf - D, "R", 9), kaiden: actor("kaiden", E.kaiden - D, "R", 10),
    luna: actor("luna", U4_LAYOUT.defense.luna, "L", 9, false),
    fallenA: actor("fallenFemale", F.fallenA, "R", 3, false), pair: actor("crouch", F.pair, "R", 3, false),
  };
  U4_CROWD.forEach((m) => { people[m.id] = actor(m.pose, m.x, m.facing, m.z, true, m.back); });
  // 헌병 start outside the camera on both sides (left ones face right, right ones face left)
  POLICE_L.forEach((p, i) => { people[p.id] = actor("police", p.x - PD, "R", ("back" in p && p.back) ? 6 : 7 + i, true, "back" in p && p.back); });
  POLICE_R.forEach((p, i) => { people[p.id] = actor("police", p.x + PD, "L", ("back" in p && p.back) ? 6 : 7 + i, true, "back" in p && p.back); });
  return people;
};
/** The defense formation (also the state every skip / retry into the defense starts from). */
const defenseActors = (): Record<string, EventMapActorState> => {
  const base = crowdScene(), P = U4_LAYOUT.defense;
  const out: Record<string, EventMapActorState> = {
    ...base,
    deneb: { ...base.deneb, x: P.deneb, facing: "L", pose: "denebDefense" },
    kaiden: { ...base.kaiden, x: P.kaiden, facing: "L", pose: "kaiden" },
    kaf: { ...base.kaf, x: P.kaf, facing: "R", pose: "kafDefense" },
    luna: { ...base.luna, x: P.luna, facing: "R", pose: "lunaDefense", shown: true },
  };
  [...U4_POLICE.L, ...U4_POLICE.R].forEach((id) => { out[id] = { ...out[id], x: U4_LAYOUT.police[id] }; });
  return out;
};
const initialScene = (): Scene => ({
  actors: crowdScene(), shield: "none", impact: { L: 0, R: 0 }, shake: { L: 0, R: 0 }, shots: {}, rifts: false, door: false, alarms: {},
  curtain: true, curtainMs: 0, quake: 0, quakeLong: false,
});

class Cancelled extends Error {}
type UiMode = "none" | "guide" | "title" | "question" | "success" | "gameover";
type Section = { skipped: boolean; cancelled: boolean; timers: Set<number>; reject: Set<(error: Error) => void> };

export type Unit3Floor4ScreenProps = {
  playerName: string;
  playerStatus?: PlayerState;
  /** the story up to the shield creation was seen before (or skipped) */
  defenseReady: boolean;
  /** the floor was already cleared (replay: defense only, no story after the success) */
  cleared: boolean;
  onNavigate: (screen: ScreenId) => void;
  onQuestionCorrect: (questionId: string) => void;
  onDefenseReady: () => void;
  /** success + the whole post-success story (played or skipped): save flags (루나 joins) and go to the camp.
   *  Phase 6: `runCorrect` = distinct correct answers of the successful attempt (소망). */
  onCleared: (runCorrect: number) => void;
  onReturnToCamp: () => void;
};

export function Unit3Floor4Screen({ playerName, playerStatus, defenseReady, cleared, onNavigate, onQuestionCorrect, onDefenseReady, onCleared, onReturnToCamp }: Unit3Floor4ScreenProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const gaugeRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [frame, setFrame] = useState({ w: 1280, h: 720 });
  const [scene, setScene] = useState<Scene>(initialScene);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const [stagePhase, setStagePhase] = useState<"tapgol" | "map" | "shanghai">(defenseReady ? "map" : "tapgol");
  const [story, setStory] = useState<{ key: string; sequence: StorySequence } | null>(null);
  const [caption, setCaption] = useState<{ text: string; holdMs: number } | null>(null);
  const [ui, setUi] = useState<UiMode>("none");
  const [skippable, setSkippable] = useState(false);
  const [defense, setDefense] = useState<Floor4DefenseState>(createFloor4Defense);
  /** the gauge / shield picture value (follows `defense.shield`; a correct answer lands with the orb) */
  const [shown, setShown] = useState<number>(UNIT3_FLOOR4_DEFENSE.initial);
  /** 3 / 6-question stories and the scripted collapse show the 일반 shield whatever the value */
  const [forceNormal, setForceNormal] = useState(false);
  const [bubble, setBubble] = useState<{ key: number; who: Cheerer; text: string } | null>(null);
  const [vignette, setVignette] = useState(0);
  const [gaugeFlash, setGaugeFlash] = useState(0);
  const [questions, setQuestions] = useState<Question[]>(() => drawUnit3Floor4Questions());
  const [attempt, setAttempt] = useState(1);
  const defenseRef = useRef(defense);
  defenseRef.current = defense;
  const sectionRef = useRef<Section | null>(null);
  const storyDone = useRef<(() => void) | null>(null);
  const uiDone = useRef<(() => void) | null>(null);
  const skipRef = useRef<(() => void) | null>(null);
  const unmounted = useRef(false);
  const sounds = useRef(new Set<Chapter3SfxHandle>());
  const voice = useRef<Chapter3SfxHandle | null>(null);
  const murmur = useRef<Chapter3SfxHandle | null>(null);
  const manseEnded = useRef<Promise<void> | null>(null);
  /** short VFX timers (shots, bubbles, orb) — all cleared by clearFeedback() */
  const fxTimers = useRef(new Set<number>());
  const orbs = useRef(new Set<{ cancel: () => void }>());
  const bubbleKey = useRef(0);
  const attemptCorrect = useRef(new Set<string>());
  const callbacks = useRef({ onQuestionCorrect, onDefenseReady, onCleared, onReturnToCamp });
  callbacks.current = { onQuestionCorrect, onDefenseReady, onCleared, onReturnToCamp };

  /* ------------------------------------------------------------ 16:9 game viewport (state changes only on resize) */
  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => setFrame({ w: element.clientWidth || 1280, h: element.clientHeight || 720 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const vw = Math.min(frame.w, frame.h * U4_CAMERA.aspect);
  const vh = vw / U4_CAMERA.aspect;
  const scale = vh / U3EM_SCENE.height; // the map's full height fills the viewport; no uneven stretch
  const cameraX = U4_CAMERA_X;

  /* ------------------------------------------------------------ audio helpers */
  const sfx = useCallback((key: keyof typeof U4_SFX, options: { loop?: boolean; fadeInMs?: number } = {}) => {
    const handle = playUnit3SfxFile(U4_SFX[key], { level: SFX_LEVEL[key], ...options });
    sounds.current.add(handle);
    void handle.ended.then(() => sounds.current.delete(handle));
    return handle;
  }, []);
  const stopVoice = () => { voice.current?.stop(200); voice.current = null; };
  const startBgm = (level: number) => {
    // same id → the same element keeps playing (a fade-out in progress is reversed); never a second instance
    playBgm(U4_BGM.id, undefined, { loop: true, volume: 0.42, fadeInMs: U4_BGM.rampMs });
    setBgmLevel(level, U4_BGM.rampMs, U4_BGM.id);
  };
  const stopSounds = useCallback((fadeMs = 200) => {
    sounds.current.forEach((handle) => handle.stop(fadeMs));
    sounds.current.clear();
    voice.current = null; murmur.current = null;
  }, []);

  /* ------------------------------------------------------------ scene helpers */
  const set = (update: (current: Scene) => Scene) => { if (!unmounted.current) setScene(update); };
  const patch = (id: string, value: Partial<EventMapActorState>) => set((current) => ({ ...current, actors: { ...current.actors, [id]: { ...current.actors[id], ...value } } }));
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { fxTimers.current.delete(id); if (!unmounted.current) fn(); }, ms);
    fxTimers.current.add(id);
  };
  /** Orbs, bubbles, vignette, pending shots: gone (next question, story, skip, game over, retry, leaving). */
  const clearFeedback = () => {
    fxTimers.current.forEach((id) => window.clearTimeout(id));
    fxTimers.current.clear();
    orbs.current.forEach((orb) => orb.cancel());
    orbs.current.clear();
    setBubble(null);
    setShown(defenseRef.current.shield);
  };

  /* ------------------------------------------------------------ sections (skip / cancel) */
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    const id = window.setTimeout(() => { section.timers.delete(id); section.reject.delete(reject); if (section.cancelled) reject(new Cancelled()); else resolve(); }, ms);
    section.timers.add(id); section.reject.add(reject);
  });
  const cancelSection = (skipped: boolean) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) return;
    section.cancelled = true; section.skipped = skipped;
    section.timers.forEach((id) => window.clearTimeout(id));
    const rejects = [...section.reject];
    section.timers.clear(); section.reject.clear();
    storyDone.current = null; uiDone.current = null;
    setStory(null);
    clearFeedback();
    rejects.forEach((reject) => reject(new Cancelled()));
  };
  /** Runs one section. If 「건너뛰기」 is pressed (skippable sections only), `toEnd` sets its normal end state. */
  const runSection = async (canSkip: boolean, body: () => Promise<void>, toEnd: () => void | Promise<void>) => {
    const section: Section = { skipped: false, cancelled: false, timers: new Set(), reject: new Set() };
    sectionRef.current = section;
    skipRef.current = canSkip ? () => cancelSection(true) : null;
    setSkippable(canSkip);
    try {
      await body();
    } catch (error) {
      if (!(error instanceof Cancelled)) throw error;
      if (!section.skipped || unmounted.current) throw error;
      await toEnd();
    } finally {
      if (sectionRef.current === section) { skipRef.current = null; setSkippable(false); }
    }
  };
  const say = (key: Unit3Floor4SegmentKey | "tapgol" | "shanghai") => new Promise<void>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    setBubble(null);
    section.reject.add(reject);
    storyDone.current = () => { storyDone.current = null; section.reject.delete(reject); setStory(null); resolve(); };
    const sequence = key === "tapgol" ? UNIT3_FLOOR4_TAPGOL_STORY : key === "shanghai" ? UNIT3_FLOOR4_SHANGHAI_STORY : UNIT3_FLOOR4_SEGMENTS[key];
    setStory({ key, sequence });
  });
  const waitUi = (mode: UiMode) => new Promise<void>((resolve, reject) => {
    const section = sectionRef.current;
    if (!section || section.cancelled) { reject(new Cancelled()); return; }
    section.reject.add(reject);
    uiDone.current = () => { uiDone.current = null; section.reject.delete(reject); resolve(); };
    setUi(mode);
  });

  const at = useRef<Record<string, number>>(Object.fromEntries(Object.entries(crowdScene()).map(([id, a]) => [id, a.x])));
  /** Turn to the walking direction → short beat → walk at a fixed pace → stop (facing kept). `speed` scales the
   *  normal walk for one move only. */
  const walkTo = (id: string, x: number, options: { hurry?: boolean; speed?: number } = {}) => {
    const from = at.current[id];
    at.current[id] = x;
    const pace = (options.hurry ? 260 : 150) * (options.speed ?? 1);
    const ms = Math.round((Math.abs(x - from) / pace) * 1000);
    patch(id, { facing: x >= from ? "R" : "L" });
    const arrival = wait(160)
      .then(() => { patch(id, { x, moveMs: ms, walking: true, pace: options.hurry ? "hurry" : "walk" }); return wait(ms); })
      .then(() => patch(id, { walking: false, moveMs: 0 }));
    arrival.catch(() => undefined);
    return arrival;
  };
  const place = (actors: Record<string, EventMapActorState>) => {
    Object.keys(actors).forEach((id) => { at.current[id] = actors[id].x; });
    set((current) => ({ ...current, actors: Object.fromEntries(Object.entries(actors).map(([id, a]) => [id, { ...a, moveMs: 0, walking: false }])) }));
  };
  const alarm = (...ids: string[]) => set((current) => ({ ...current, alarms: { ...current.alarms, ...Object.fromEntries(ids.map((id) => [id, (current.alarms[id] ?? 0) + 1])) } }));
  const setShield = (phase: ShieldPhase) => set((current) => ({ ...current, shield: phase }));
  const curtain = (closed: boolean, ms: number) => set((current) => ({ ...current, curtain: closed, curtainMs: ms }));
  const leave = (ids: readonly string[]) => ids.forEach((id) => patch(id, { shown: false, fadeMs: 700 }));
  const walkOut = async (ids: readonly string[], x: number, gapMs = 220) => {
    await Promise.all(ids.map((id, i) => wait(i * gapMs).then(() => walkTo(id, x))));
    leave(ids);
  };
  /** Phase 5 hotfix 2: every 헌병 aims (offense) while the shields stand; standing again once they are gone. */
  const policeAim = (aim: boolean) => set((current) => {
    const actors = { ...current.actors };
    [...U4_POLICE.L, ...U4_POLICE.R].forEach((id) => { actors[id] = { ...actors[id], pose: aim ? "policeShoot" : "police" }; });
    return { ...current, actors };
  });
  /** One 헌병 shot from the offense pose (kept): muzzle flash at that rifle only + shot. */
  const shoot = (id: string, delayMs: number) => {
    later(() => {
      if (sceneRef.current.actors[id]?.pose !== "policeShoot") return;
      playRifleShot();
      set((current) => ({ ...current, shots: { ...current.shots, [id]: (current.shots[id] ?? 0) + 1 } }));
    }, delayMs);
  };
  /** A few 헌병 on one side fire, never all at once; their shots hit that side's shield (both shields shake).
   *  Always the ordinary hit sound (the Break sound belongs to 방어_깨짐 only). */
  const volley = (side: Facing, count: number, startMs = 0) => {
    const ids = [...U4_POLICE[side]].sort(() => Math.random() - 0.5).slice(0, count);
    let delay = startMs;
    ids.forEach((id) => { shoot(id, delay); delay += 170 + Math.round(Math.random() * 140); });
    later(() => {
      playBarrierImpact(0.24);
      const other: Facing = side === "L" ? "R" : "L";
      set((current) => ({ ...current, impact: { ...current.impact, [side]: current.impact[side] + 1 }, shake: { ...current.shake, [side]: current.shake[side] + 1, [other]: current.shake[other] + 1 } }));
    }, startMs + 230);
  };
  const toStanding = () => {
    // defense ended (shield gone): the four stand normally again
    patch("deneb", { pose: "deneb" }); patch("kaiden", { pose: "kaiden" }); patch("kaf", { pose: "kafAcademy" }); patch("luna", { pose: "luna" });
  };

  /* ------------------------------------------------------------ correct / wrong feedback (visual only) */
  const cheer = (kind: "correct" | "wrong") => {
    const who = (["luna", "kaf", "kaiden", "deneb"] as const)[Math.floor(Math.random() * 4)];
    bubbleKey.current += 1;
    const key = bubbleKey.current;
    setBubble({ key, who, text: U4_CHEERS[kind][who] });
    later(() => setBubble((current) => (current?.key === key ? null : current)), 1350);
  };
  const flyOrb = (value: number) => {
    const root = rootRef.current, gauge = gaugeRef.current, panel = panelRef.current;
    if (!root || !gauge || !panel || typeof root.animate !== "function") { setShown(value); return; }
    const box = root.getBoundingClientRect();
    const fromEl = panel.querySelector(".question-option.is-selected, .question-short-answer, .question-answer-body") ?? panel;
    const a = fromEl.getBoundingClientRect(), b = gauge.getBoundingClientRect();
    const sx = a.left + a.width / 2 - box.left, sy = a.top + a.height / 2 - box.top;
    const ex = b.left + (b.width * Math.max(4, value)) / 100 - box.left, ey = b.top + b.height / 2 - box.top;
    const cx = (sx + ex) / 2 + (ex >= sx ? -40 : 40), cy = Math.min(sy, ey) - Math.max(60, Math.abs(ex - sx) * 0.25);
    const frames = Array.from({ length: 9 }, (_, i) => {
      const t = i / 8, x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex, y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey;
      return { transform: `translate(${x}px, ${y}px) scale(${1 - 0.25 * t})`, opacity: i === 0 ? 0.2 : 1 };
    });
    const orb = document.createElement("span");
    orb.className = "u4-orb";
    root.appendChild(orb);
    const animation = orb.animate(frames, { duration: 650, easing: "ease-in-out", fill: "forwards" });
    const handle = { cancel: () => { animation.cancel(); orb.remove(); } };
    orbs.current.add(handle);
    animation.onfinish = () => {
      orbs.current.delete(handle);
      orb.remove();
      if (unmounted.current) return;
      setShown(value);
      setGaugeFlash((n) => n + 1);
      // a short burst of blue sparks at the landing point
      for (let i = 0; i < 7; i += 1) {
        const spark = document.createElement("span");
        spark.className = "u4-spark";
        root.appendChild(spark);
        const angle = (i / 7) * Math.PI * 2, r = 18 + Math.random() * 10;
        const burst = spark.animate([
          { transform: `translate(${ex}px, ${ey}px) scale(1)`, opacity: 1 },
          { transform: `translate(${ex + Math.cos(angle) * r}px, ${ey + Math.sin(angle) * r}px) scale(0.3)`, opacity: 0 },
        ], { duration: 380, easing: "ease-out", fill: "forwards" });
        const sparkHandle = { cancel: () => { burst.cancel(); spark.remove(); } };
        orbs.current.add(sparkHandle);
        burst.onfinish = () => { orbs.current.delete(sparkHandle); spark.remove(); };
      }
    };
  };

  /* ------------------------------------------------------------ the defense start (also every skip into it) */
  const toDefenseStart = () => {
    stopVoice(); murmur.current?.stop(400); murmur.current = null; manseEnded.current = null;
    clearFeedback();
    setStagePhase("map"); setCaption(null); setStory(null); setForceNormal(false); setVignette(0);
    place(defenseActors());
    policeAim(true);
    set((current) => ({ ...current, shield: "hold", impact: { L: 0, R: 0 }, shake: { L: 0, R: 0 }, shots: {}, alarms: {}, curtain: false, curtainMs: 600, rifts: false, door: false }));
    startBgm(U4_BGM.story);
    callbacks.current.onDefenseReady();
  };

  /* ------------------------------------------------------------ cues from story checkpoints */
  const onCue = (name: string) => {
    switch (name) {
      case "murmur-start": murmur.current = sfx("murmur", { loop: true, fadeInMs: 800 }); break;
      case "murmur-fade": murmur.current?.stop(2200); murmur.current = null; break;
      // final release hotfix: no voice recording for 정재용's lines any more (the cues stay in the script)
      case "declaration-1": case "declaration-2": case "declaration-end": stopVoice(); break;
      case "manse": { const handle = sfx("manse"); manseEnded.current = handle.ended; break; }
      case "bgm-after-manse": {
        const ended = manseEnded.current;
        void (ended ?? Promise.resolve()).then(() => { if (!unmounted.current && manseEnded.current === ended) { manseEnded.current = null; startBgm(U4_BGM.story); } });
        break;
      }
      case "command-1": sfx("command1"); break;
      case "command-2": sfx("command2"); break;
      default: break;
    }
  };

  /* ------------------------------------------------------------ the script */
  const runIntro = async () => {
    // 탑골공원 (illustration stage + caption). Skip → the defense start.
    await runSection(true, async () => {
      setStagePhase("tapgol");
      curtain(false, 600); // the illustration stage is drawn by the StoryPlayer (dialogue layer), above the hidden map
      setCaption({ text: "1919년 3월 1일, 서울 탑골공원", holdMs: 0 });
      await say("tapgol");
      setCaption(null);
      // 아우내 장터 event map
      curtain(true, 0);
      setStagePhase("map");
      await Promise.all([wait(500), decodeImages(U4_IMAGE_URLS, 5000)]);
      const E = U4_LAYOUT.entrance;
      const entrance = [walkTo("kaiden", E.kaiden), walkTo("kaf", E.kaf), walkTo("deneb", E.deneb)];
      curtain(false, 900);
      await wait(400);
      setCaption({ text: "1919년 4월 1일, 천안 아우내 장터", holdMs: 2000 });
      await Promise.all(entrance);
      await wait(800);
      await say("crowd");
      alarm("deneb", "kaiden", "kaf");
      await wait(1800);
      await say("voice");
      patch("luna", { shown: true, fadeMs: 800 });
      await wait(900);
      await say("reunion");
      // whistle + boots: the 헌병 march in from outside the camera on both sides
      sfx("whistle");
      await wait(700);
      sfx("footsteps");
      const P = U4_LAYOUT.police;
      const march = [...U4_POLICE.L, ...U4_POLICE.R].map((id, i) => wait((i % 3) * 180).then(() => walkTo(id, P[id])));
      await wait(900);
      await say("command");
      await Promise.all(march);
      // 포위: exclamations, everyone glances left and right
      alarm("deneb", "kaiden", "kaf", "luna");
      for (const facing of ["L", "R", "L"] as const) {
        (["deneb", "kaiden", "kaf", "luna"] as const).forEach((id) => patch(id, { facing }));
        await wait(520);
      }
      await say("surrounded");
      // dialogue hidden: the four walk to their places (turn → walk; 카프 hurries to 루나), defense poses, shields
      const D = U4_LAYOUT.defense;
      await Promise.all([walkTo("deneb", D.deneb), walkTo("kaiden", D.kaiden), walkTo("kaf", D.kaf, { speed: 1.5 }), walkTo("luna", D.luna)]);
      patch("deneb", { pose: "denebDefense", facing: "L" }); patch("kaiden", { facing: "L" });
      patch("kaf", { pose: "kafDefense", facing: "R" }); patch("luna", { pose: "lunaDefense", facing: "R" });
      await wait(300);
      sounds.current.add(playBarrierSpawn());
      setShield("spawn");
      policeAim(true);
      await wait(1100);
      volley("L", 2);
      volley("R", 2, 260);
      await wait(1400);
      await say("pressure");
    }, () => undefined);
    toDefenseStart();
  };

  const runDefenseStart = async () => {
    await runSection(false, async () => {
      setDefense(createFloor4Defense());
      await waitUi("guide");
      setBgmLevel(U4_BGM.defense, U4_BGM.rampMs, U4_BGM.id); // with the title, over ~1.5 s
      setUi("title");
      await wait(1900);
      setUi("question");
    }, () => undefined);
  };

  const resumeQuestions = () => { setForceNormal(false); setShown(defenseRef.current.shield); setBgmLevel(U4_BGM.defense, 800, U4_BGM.id); setUi("question"); };
  const storyBreak = async () => {
    setUi("none");
    setForceNormal(true); // the 일반 shield during the talk (value unchanged)
    setBgmLevel(U4_BGM.talk, 600, U4_BGM.id);
    await wait(500);
  };

  const runTalk3 = () => runSection(true, async () => {
    await storyBreak();
    await say("talk3");
  }, () => undefined).then(resumeQuestions);

  const runEvacuate6 = () => runSection(true, async () => {
    await storyBreak();
    await say("evacuate6a");
    // 주민 일부 → the gate in the middle of the back row, then gone; the 연락책 goes last.
    await walkOut(EVAC6.filter((id) => id !== "liaison"), U4_LAYOUT.exitX);
    await walkOut(["liaison"], U4_LAYOUT.exitX);
    await wait(700);
    await say("evacuate6b");
  }, () => {
    EVAC6.forEach((id) => { at.current[id] = U4_LAYOUT.exitX; patch(id, { x: U4_LAYOUT.exitX, shown: false, walking: false, moveMs: 0, fadeMs: 0 }); });
  }).then(resumeQuestions);

  const toGameOver = () => {
    stopSounds(300);
    clearFeedback();
    set((current) => ({ ...current, curtain: true, curtainMs: 500, shield: "none" }));
    void fadeOutBgm(1500, U4_BGM.id);
    setUi("gameover");
  };
  /** 일반 → 균열 → 균열 loop (wait) → 깨짐 → gone. The sprite ends drive the phases; `crackHoldMs` is the loop time. */
  const collapse = async (crackHoldMs: number, beforeBreak?: () => Promise<void>) => {
    setForceNormal(true);
    await wait(450); // the 일반 picture settles before the crack starts from it
    sfx("crack"); // once, at the 균열 one-shot start (not per loop)
    setShield("crack");
    await wait(1400); // cracking (16 f @ 12 fps) → its onEnd switches to the cracked loop
    setShield("crackLoop");
    await wait(crackHoldMs);
    if (beforeBreak) await beforeBreak();
    sfx("impact"); // the Break sound, with the 깨짐 one-shot
    set((current) => ({ ...current, shield: "shatter", quake: current.quake + 1, quakeLong: false }));
    await wait(1700); // shatter (20 f @ 12 fps), last frame empty
    setShield("none");
    toStanding();
    policeAim(false);
  };
  const runFail = () => runSection(true, async () => {
    setUi("none");
    await collapse(800);
    // some people in the middle are now lying down, others crouch beside them (no injury shown, state not fixed)
    const now = sceneRef.current.actors;
    if (now.male?.shown) patch("male", { pose: "fallenMale", dy: 0 });
    if (now.female2?.shown) patch("female2", { pose: "fallenFemale", dy: 0 });
    if (now.elder?.shown) patch("elder", { pose: "crouch", dy: 0 });
    await wait(600);
    await say("fail");
    curtain(true, 900);
    await wait(1000);
  }, () => undefined).then(toGameOver);

  const finish = () => {
    stopSounds(300);
    clearFeedback();
    void fadeOutBgm(1200, U4_BGM.id);
    callbacks.current.onCleared(attemptCorrect.current.size);
  };
  const runSuccess = () => runSection(!cleared, async () => {
    setUi("success");
    setForceNormal(true);
    setBgmLevel(U4_BGM.story, 2000, U4_BGM.id);
    await wait(2600);
    setUi("none");
    if (cleared) { await wait(300); return; } // replay after the floor was cleared: no story again
    await say("success1");
    await walkOut(EVAC_SUCCESS, U4_LAYOUT.exitX);
    await wait(500);
    await say("success2");
    // 거대한 힘 — the defense is already won; this collapse is the script's scene, not a judgement.
    await wait(1200); // attacks die down
    await say("quiet");
    // dialogue hidden: ~2 s of ground shaking (map and people together; horizontal only, so no empty edge shows)
    set((current) => ({ ...current, quake: current.quake + 1, quakeLong: true }));
    await wait(2100);
    await say("biggerForce");
    sfx("rumble"); // the bigger force closing in (replaces the Japanese command here)
    await wait(1100);
    // the giant attack: every 헌병 fires, staggered, at both shields
    volley("L", 3);
    volley("R", 3, 140);
    await wait(1100);
    await collapse(500, async () => {
      await say("brace");
      await wait(400);
      await say("getDown");
    });
    // people lying down, others helping each other toward the back alley (no injury shown, state not fixed)
    patch("male", { pose: "fallenMale", facing: "L" });
    patch("fallenA", { shown: true, fadeMs: 500 });
    patch("pair", { shown: true, fadeMs: 600 });
    // the 헌병 close in on the people
    const P = U4_LAYOUT.police;
    U4_POLICE.L.forEach((id, i) => void walkTo(id, P[id] + 90 + i * 6));
    U4_POLICE.R.forEach((id, i) => void walkTo(id, P[id] - 90 - i * 6));
    await wait(1000);
    await say("afterCollapse");
    patch("pair", { x: U4_LAYOUT.fallen.pair + 90, moveMs: 1600, shown: false, fadeMs: 1600 });
    sfx("whistle");
    await wait(500);
    sfx("footsteps");
    await say("arrest");
    // two 헌병 go to 유관순 and the man near her; they are taken away to the left, out of the camera
    patch("male", { pose: "male" });
    await Promise.all([walkTo("pL2", 1060, { hurry: true }), walkTo("pL3", 990, { hurry: true })]);
    await wait(500);
    const out = U4_CAMERA_X - 120;
    await Promise.all([walkTo("yu", out, { hurry: true }), walkTo("pL2", out + 40, { hurry: true }), walkTo("male", out - 60, { hurry: true }), walkTo("pL3", out - 20, { hurry: true })]);
    leave(["yu", "male", "pL2", "pL3"]);
    await wait(600);
    await say("lunaWait");
    await walkTo("luna", 1200);
    await walkTo("kaf", 1070);
    await say("lunaStopped");
    curtain(true, 900);
    await wait(1000);
    // 안전한 골목 (same market, original colours): the four + people being helped
    const A = U4_LAYOUT.alley, base = crowdScene();
    const alley: Record<string, EventMapActorState> = Object.fromEntries(Object.keys(base).map((id) => [id, { ...base[id], shown: false, fadeMs: 0 }]));
    alley.pair = { ...alley.pair, x: A.pair, facing: "R", shown: true };
    alley.elder = { ...alley.elder, pose: "elder", x: A.elder, facing: "R", shown: true, dy: 0 };
    alley.luna = { ...alley.luna, pose: "luna", x: A.luna, facing: "R", shown: true };
    alley.deneb = { ...alley.deneb, pose: "deneb", x: A.deneb, facing: "L", shown: true };
    alley.kaf = { ...alley.kaf, pose: "kafAcademy", x: A.kaf, facing: "L", shown: true };
    alley.kaiden = { ...alley.kaiden, pose: "kaiden", x: A.kaiden, facing: "L", shown: true };
    place(alley);
    set((current) => ({ ...current, shield: "none", shots: {}, alarms: {}, rifts: false }));
    await wait(400);
    curtain(false, 900);
    await wait(1000);
    await say("alley");
    // final release hotfix: the glowing record-door (portal) VFX on the right of the final alley scene is no longer
    // shown (unwanted); everyone still turns to look down the alley

    (["deneb", "kaf", "kaiden", "luna", "elder", "pair"] as const).forEach((id) => patch(id, { facing: "R" }));
    await wait(1800);
    curtain(true, 900);
    await wait(1000);
    // 대한민국 임시정부 (illustration only; no expedition members)
    setStagePhase("shanghai");
    curtain(false, 900);
    setCaption({ text: "1919년 4월, 중국 상하이", holdMs: 2000 });
    await say("shanghai");
    setCaption(null);
    // 루나의 선택 — in front of the record door
    const D = U4_LAYOUT.door;
    const door: Record<string, EventMapActorState> = Object.fromEntries(Object.keys(alley).map((id) => [id, { ...alley[id], shown: false }]));
    door.luna = { ...alley.luna, x: D.luna, facing: "R", shown: true };
    door.deneb = { ...alley.deneb, x: D.deneb, facing: "L", shown: true };
    door.kaf = { ...alley.kaf, x: D.kaf, facing: "L", shown: true };
    door.kaiden = { ...alley.kaiden, x: D.kaiden, facing: "L", shown: true };
    curtain(true, 600);
    await wait(700);
    place(door);
    setStagePhase("map");
    await wait(400);
    curtain(false, 900);
    await wait(1000);
    await say("choice");
    curtain(true, 900);
    await wait(1000);
  }, () => undefined).then(finish);

  /* ------------------------------------------------------------ questions */
  const questionIndex = defense.processed;
  const handleReview = (questionId: string, correct: boolean) => {
    const before = defenseRef.current;
    const next = applyFloor4Answer(before, questionIndex, correct);
    if (next === before) return; // double submit / already answered
    defenseRef.current = next;
    setDefense(next);
    if (correct) {
      callbacks.current.onQuestionCorrect(questionId);
      attemptCorrect.current.add(questionId); // Phase 6 (소망): this attempt's distinct correct answers
      flyOrb(next.shield); // the visible gauge / shield picture change lands with the orb
      cheer("correct");
    } else {
      setShown(next.shield);
      setVignette((n) => n + 1);
      volley(Math.random() < 0.5 ? "L" : "R", 2); // same ordinary hit sound for questions 1–12
      cheer("wrong");
    }
  };
  const handleProcessed = () => {
    const { state, event } = processFloor4Question(defenseRef.current, questionIndex);
    if (state === defenseRef.current) return;
    defenseRef.current = state;
    setDefense(state);
    clearFeedback();
    if (event === "fail") void runFail();
    else if (event === "success") void runSuccess();
    else if (event === "talk3") void runTalk3();
    else if (event === "evacuate6") void runEvacuate6();
  };

  // While a question is being read (not while its answer / explanation shows), a 헌병 now and then fires at a
  // shield. Visual only: the value changes only on a wrong answer.
  const reading = ui === "question" && defense.answeredIndex !== defense.processed && !defense.failed;
  useEffect(() => {
    if (!reading) return;
    let id = 0;
    const next = () => {
      id = window.setTimeout(() => {
        const side: Facing = Math.random() < 0.5 ? "L" : "R";
        const shooter = U4_POLICE[side][Math.floor(Math.random() * 3)];
        shoot(shooter, 0);
        later(() => { playBarrierImpact(0.14); set((current) => ({ ...current, impact: { ...current.impact, [side]: current.impact[side] + 1 } })); }, 240);
        next();
      }, 1500 + Math.random() * 1500);
    };
    next();
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reading]);

  const retry = () => {
    attemptCorrect.current = new Set();
    stopSounds(100);
    setQuestions(drawUnit3Floor4Questions());
    setAttempt((value) => value + 1);
    const fresh = createFloor4Defense();
    defenseRef.current = fresh;
    setDefense(fresh);
    setUi("none");
    toDefenseStart();
    void runDefenseStart();
  };

  /* ------------------------------------------------------------ lifecycle */
  useEffect(() => {
    unmounted.current = false;
    (window as unknown as { __u3f4Bgm?: unknown }).__u3f4Bgm = getBgmDebugState;
    Object.values(U4_SFX).forEach((url) => void preloadUnit3SfxFile(url));
    const start = async () => {
      if (defenseReady || cleared) {
        await decodeImages(U4_IMAGE_URLS, 5000);
        toDefenseStart();
      } else {
        await runIntro();
      }
      await runDefenseStart();
    };
    start().catch((error) => { if (!(error instanceof Cancelled)) console.error(error); });
    const timers = fxTimers.current, liveOrbs = orbs.current;
    return () => {
      unmounted.current = true;
      cancelSection(false);
      timers.forEach((id) => window.clearTimeout(id));
      liveOrbs.forEach((orb) => orb.cancel());
      stopSounds(150);
      delete (window as unknown as { __u3f4Bgm?: unknown }).__u3f4Bgm;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------ render */
  const L = U4_LAYOUT;
  const tier: U4ShieldTier = forceNormal ? "normal" : floor4ShieldTier(Math.max(1, shown));
  // inside one picture only a slight size change (the anchor stays put)
  const [lo, hi] = TIER_RANGE[tier];
  const within = forceNormal ? 0.5 : Math.max(0, Math.min(1, (shown - lo) / (hi - lo)));
  const renderShield = (side: Facing) => {
    const phase = scene.shield;
    if (phase === "none") return null;
    const S = BARRIER.scale;
    const left = side === "L" ? L.shieldLeft - BARRIER.bottomEndX * S : L.shieldRight - (BARRIER.w - BARRIER.bottomEndX) * S;
    const sprite = (src: string, cols: number, rows: number, frames: number, fps: number, loop: boolean, options: { key?: string; frameW?: number; offsetX?: number; className?: string; paused?: boolean; onEnd?: () => void } = {}) => (
      <GridSprite key={options.key} src={src} cols={cols} rows={rows} frames={frames} fps={fps} frameW={options.frameW ?? BARRIER.w} frameH={BARRIER.h} scale={S} loop={loop}
        paused={options.paused} onEnd={options.onEnd} className={options.className} style={options.offsetX ? { left: options.offsetX * S } : undefined} />
    );
    const holdLayer = (t: U4ShieldTier, src: string, frameW: number = BARRIER.w) => (
      sprite(src, 4, 4, 16, 8, true, { key: `hold-${t}`, frameW, className: `u4-shield-tier ${tier === t ? "is-on" : ""}`, paused: tier !== t })
    );
    return (
      <div key={side} className={`u4-shield is-${side === "L" ? "left" : "right"}`} data-phase={phase} data-tier={tier} data-testid={`u4-shield-${side}`}
        style={{ left, top: shieldTop, width: BARRIER.w * S, height: BARRIER.h * S }}>
        <div key={`shake-${scene.shake[side]}`} className={`u4-shield-body ${scene.shake[side] ? "is-shaking" : ""}`}>
          <div className="u4-shield-flip" style={{ transform: side === "R" ? "scaleX(-1)" : undefined }}>
            <div className="u4-shield-size" style={{ transformOrigin: `${BARRIER.apexX * S}px ${BARRIER.apexY * S}px`, transform: phase === "hold" ? `scale(${0.97 + 0.06 * within})` : undefined }}>
              {phase === "spawn" && sprite(U4_IMAGES.shieldSpawn, 4, 4, 16, 16, false, { key: "spawn", onEnd: () => set((current) => current.shield === "spawn" ? { ...current, shield: "hold" } : current) })}
              {phase === "hold" && <>
                {holdLayer("small", U4_IMAGES.shieldSmall)}
                {holdLayer("normal", U4_IMAGES.shieldNormal)}
                {holdLayer("large", U4_IMAGES.shieldLarge, 256)}
                {scene.impact[side] > 0 && sprite(U3EM_IMAGES.barrierImpact, 5, 2, 10, 16, false, { key: `impact-${scene.impact[side]}` })}
              </>}
              {phase === "crack" && sprite(U4_IMAGES.shieldCracking, 4, 4, 16, 12, false, { key: "crack", onEnd: () => set((current) => current.shield === "crack" ? { ...current, shield: "crackLoop" } : current) })}
              {phase === "crackLoop" && sprite(U4_IMAGES.shieldCrackedLoop, 4, 4, 16, 12, true, { key: "crack-loop" })}
              {phase === "shatter" && sprite(U4_IMAGES.shieldShatter, 5, 4, 20, 12, false, { key: "shatter", frameW: 256, offsetX: -64 })}
            </div>
          </div>
        </div>
      </div>
    );
  };
  const actors = useMemo(() => Object.entries(scene.actors), [scene.actors]);
  const showQuestion = ui === "question" && questionIndex < UNIT3_FLOOR4_DEFENSE.total;
  const bubblePos = (() => {
    if (!bubble) return null;
    const a = scene.actors[bubble.who];
    const p = a && U4_POSES[a.pose];
    if (!a || !p) return null;
    const x = Math.max(80, Math.min(vw - 80, (a.x - cameraX) * scale));
    const top = Math.max(8, (G - (a.dy ?? 0) - p.visibleH - 10) * scale);
    return { left: x, top };
  })();
  const muzzle = (id: string, a: EventMapActorState) => {
    const n = scene.shots[id];
    if (!n || a.pose !== "policeShoot") return null;
    const flip = a.facing !== U4_POSES.policeShoot.natural;
    return <span key={n} className="u4-muzzle" style={{ left: flip ? "2%" : "98%", top: "34%" }} />;
  };

  return (
    <div ref={frameRef} className="u4-frame">
      <div ref={rootRef} className="u3em-root is-entered u4-root" data-testid="u4-screen" data-ui={ui}
        style={{ left: (frame.w - vw) / 2, top: (frame.h - vh) / 2, width: vw, height: vh }}
        data-stage={stagePhase} data-shield={defense.shield} data-shown={shown} data-tier={tier} data-processed={defense.processed} data-story={story?.key ?? ""} data-attempt={attempt}>
        <div className="u3em-camera u4-camera" style={{ transform: `translate3d(${-cameraX * scale}px,0,0) scale(${scale})` }}>
          <div key={`quake-${scene.quake}`} className={`u3em-scene ${scene.quake ? (scene.quakeLong ? "u4-quake-long" : "u4-quake") : ""}`} style={{ width: U3EM_SCENE.width, height: U3EM_SCENE.height }}>
            <img className="u3em-layer u3em-bg" src={U4_IMAGES.background} alt="" draggable={false} />
            {scene.rifts && L.rifts.map((x) => (
              <div key={x} className="u4-fx u4-rift" style={{ left: x - 80 * 1.3, top: 210 - 72 * 1.3 }}>
                <GridSprite src={U4_IMAGES.rift} cols={10} rows={6} frames={60} fps={15} frameW={160} frameH={144} scale={1.3} loop /></div>
            ))}
            <img className="u3em-layer u3em-wall" src={U4_IMAGES.wall} alt="" draggable={false} />
            <img className="u3em-layer u3em-ground" src={U4_IMAGES.ground} alt="" draggable={false} />
            {scene.door && <div className="u4-fx u4-door" style={{ left: L.door.x - 76 * 1.7, top: G - 106 * 1.7 }}>
              <GridSprite src={U4_IMAGES.recordDoor} cols={6} rows={6} frames={36} fps={15} frameW={152} frameH={116} scale={1.7} loop /></div>}
            {actors.map(([id, a]) => (
              <EventMapActor key={id} id={id} actor={a} pose={U4_POSES[a.pose]} groundY={G} phaseMs={(a.z * 137 + id.length * 53) % 560}>
                {scene.alarms[id] ? <GridSprite key={scene.alarms[id]} className="u3em-exclamation" src={U3EM_IMAGES.exclamation} cols={12} rows={1} frames={12} fps={7} frameW={60} frameH={60} scale={1.1}
                  loop={false} style={{ top: -62 }} /> : null}
                {muzzle(id, a)}
              </EventMapActor>
            ))}
            {renderShield("L")}
            {renderShield("R")}
          </div>
        </div>
        <div className="story-player story-player-baseCampOverlay u3em-probe" aria-hidden="true"><div className="story-dialogue-box" /></div>
        <div className={`u3em-curtain ${scene.curtain ? "is-closed" : ""}`} style={{ transitionDuration: `${scene.curtainMs}ms` }} />
        <Unit3Floor4Caption text={caption?.text ?? null} holdMs={caption?.holdMs ?? 0} />
        {vignette > 0 && <div key={`vignette-${vignette}`} className="u4-vignette" aria-hidden="true" />}
        {bubble && bubblePos && <div key={bubble.key} className="u4-bubble" data-testid="u4-bubble" data-who={bubble.who} style={bubblePos}>{bubble.text}</div>}

        {(ui === "question" || ui === "title" || ui === "guide") && (
          <div className="u4-hud" role="status" aria-label="보호막 상태" data-testid="u4-hud">
            <span className="u4-hud-label">보호막의 힘</span>
            <span ref={gaugeRef} key={`gauge-${gaugeFlash}`} className={`u4-hud-gauge ${gaugeFlash ? "is-flash" : ""}`} aria-hidden="true"><span style={{ width: `${shown}%` }} /></span>
            <strong>{shown} / {UNIT3_FLOOR4_DEFENSE.max}</strong>
            <span className="u4-hud-count">처리 문항 {defense.processed} / {UNIT3_FLOOR4_DEFENSE.total}</span>
          </div>
        )}
        {showQuestion && questions[questionIndex] && (
          <section ref={panelRef} className="dungeon-room-event-panel is-question u4-question-panel" aria-label="방어전 문제">
            <QuestionScreen key={`${attempt}-${questionIndex}`} embedded eyebrow={`QUESTION ${questionIndex + 1} / ${UNIT3_FLOOR4_DEFENSE.total}`}
              questions={[questions[questionIndex]]} instanceSeed={`u3f4-${attempt}-${questionIndex}`} onNavigate={() => undefined}
              onReviewChange={(result) => handleReview(result.questionId, result.isCorrect)}
              onResult={(result) => { handleReview(result.questionId, result.isCorrect); handleProcessed(); }} />
          </section>
        )}
        {ui === "guide" && (
          <div className="pixel-popup-backdrop u4-guide">
            <section className="pixel-rpg-popup" role="dialog" aria-modal="true" aria-labelledby="u4-guide-title">
              <header><p className="eyebrow">3·1 운동 방어전</p><h2 id="u4-guide-title">보호막을 지켜 주세요</h2></header>
              <p className="u4-guide-text">{UNIT3_FLOOR4_DEFENSE.total}문항 동안 보호막을 유지해 주세요.<br />정답이면 보호막이 커지고, 오답이면 작아집니다.<br />보호막이 사라지면 방어에 실패합니다.</p>
              <div className="quest-reward-actions"><button type="button" onClick={() => uiDone.current?.()}>확인</button></div>
            </section>
          </div>
        )}
        {ui === "title" && <div className="u4-title" aria-live="polite">3·1 운동 방어전</div>}
        {ui === "success" && <div className="u4-banner" role="status">방어 성공 — 사람들이 피할 시간을 확보했습니다.</div>}
        {ui === "gameover" && (
          <PlayerDefeatedOverlay busy={false} className="u4-gameover" eyebrow="GAME OVER" title="게임 오버"
            message={<>보호막이 너무 일찍 무너졌습니다.<br />다시 도전해 사람들이 피할 시간을 확보해 주세요.</>}
            returnLabel="베이스캠프로 돌아가기" onRetry={retry} onReturnToBaseCamp={() => { stopSounds(100); clearFeedback(); callbacks.current.onReturnToCamp(); }} />
        )}

        {story && (
          // on the event map the dialogue sits in the sky band at the top, so the people on the ground stay visible
          <div className={`u3em-dialogue u4-dialogue ${story.key !== "tapgol" && story.key !== "shanghai" ? "is-top" : ""}`}>
            <StoryPlayer key={story.key} sequence={story.sequence} playerName={playerName} playerStatus={playerStatus}
              presentationMode="baseCampOverlay" onNavigate={onNavigate}
              stageRenderers={{ [UNIT3_FLOOR4_STAGE_ID]: (phase) => (story.key === "tapgol" || story.key === "shanghai") ? <Unit3Floor4Stage phase={phase} /> : null }}
              onCheckpointReached={(_, checkpointId) => { if (checkpointId.startsWith("u3f4:")) onCue(checkpointId.slice(5)); }}
              onComplete={() => storyDone.current?.()} />
          </div>
        )}
        {skippable && <button type="button" className="story-dialogue-skip-button u3em-skip" onClick={() => skipRef.current?.()}>건너뛰기</button>}
      </div>
    </div>
  );
}
