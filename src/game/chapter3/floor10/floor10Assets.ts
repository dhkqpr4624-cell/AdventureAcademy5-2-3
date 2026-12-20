import { CHAPTER3_ASSETS } from "../../../data/chapter3/chapter3Assets";
import { CHAPTER3_STAGE_SPRITES, type Chapter3ActorId } from "../../../data/chapter3/chapter3Actors";
import { FLOOR10_IMAGE_SIZES, FLOOR10_SHEETS } from "./floor10Sheets.generated";
import type { AllyId } from "./floor10Battle";
import type { Floor10Sheet } from "./floor10Types";

/**
 * Phase 11 · Floor 10 asset URLs and layouts. Logical stage = 1920 × 1080 (scaled to the 16:9 viewport).
 * Map layers are drawn at the logical 1080 height: 1672 × 941 sources → 1919 × 1080 (one screen), 2172 × 724
 * sources → 3240 × 1080 (centred: the sides are outside the screen and only show when the camera moves).
 */
const BASE = import.meta.env.BASE_URL;
const F10 = `${BASE}assets/chapter3/floor10/`;
export const f10 = (path: string) => `${F10}${path}`;

export type Floor10Layer = { id: string; src: string; w: number; h: number };
const layer = (id: string, path: string): Floor10Layer => {
  const size = FLOOR10_IMAGE_SIZES[path];
  return { id, src: f10(path), w: size?.w ?? 1672, h: size?.h ?? 941 };
};
/** layer box at the logical 1080 height, horizontally centred */
export const layerBox = (l: Floor10Layer, height = 1080) => {
  const w = (l.w * height) / l.h;
  return { left: (1920 - w) / 2, top: 0, width: w, height };
};

export const FLOOR10_MAPS = {
  final: {
    sky: layer("sky", "maps/final/sky.png"), far: layer("far", "maps/final/far.png"), mid: layer("mid", "maps/final/mid.png"),
    ground: layer("ground", "maps/final/ground.png"), foreground: layer("foreground", "maps/final/foreground.png"),
    /** top of the stone wall (the path) in logical px — people stand here */
    feetY: 828,
  },
  bossfield: {
    sky: layer("sky", "maps/bossfield/sky.png"), far: layer("far", "maps/bossfield/far.png"), mid: layer("mid", "maps/bossfield/mid.png"),
    ground: layer("ground", "maps/bossfield/ground.png"),
    /** the horizon of the boss-field ground (the boss rises behind it) */
    horizonY: 600,
    /** the formation's feet (back view, bottom of the screen) */
    formationFeetY: 1100,
  },
  museum: { background: layer("background", "maps/museum/background.png"), ground: layer("ground", "maps/museum/ground.png") },
  school: { background: layer("background", "maps/school/background.png"), foreground: layer("foreground", "maps/school/foreground.png"), ground: layer("ground", "maps/school/ground.png") },
  military: { sky: layer("sky", "maps/military/sky.png"), background: layer("background", "maps/military/background.png"), foreground: layer("foreground", "maps/military/foreground.png"), ground: layer("ground", "maps/military/ground.png") },
  office: { background: layer("background", "maps/office/background.png"), foreground: layer("foreground", "maps/office/foreground.png"), ground: layer("ground", "maps/office/ground.png") },
  cinema: { sky: layer("sky", "maps/cinema/sky.png"), background: layer("background", "maps/cinema/background.png"), ground: layer("ground", "maps/cinema/ground.png"), foreground: layer("foreground", "maps/cinema/foreground.png") },
  epilogueHq: { sky: layer("sky", "maps/epilogue-hq/sky.png"), background: layer("background", "maps/epilogue-hq/background.png"), ground: layer("ground", "maps/epilogue-hq/ground.png"), foreground: layer("foreground", "maps/epilogue-hq/foreground.png") },
} as const;

/** The base camp's blue sky (reused for the opened sky of the endings). */
export const FLOOR10_BRIGHT_SKY = CHAPTER3_ASSETS.sky;

/** Standing PNGs (bbox = visible pixels, from the asset manifest) */
export type Floor10Standing = { src: string; w: number; h: number; bbox: readonly number[] };
const standing = (path: string): Floor10Standing => {
  const size = FLOOR10_IMAGE_SIZES[path];
  return { src: f10(path), w: size?.w ?? 400, h: size?.h ?? 700, bbox: size?.bbox ?? [0, 0, size?.w ?? 400, size?.h ?? 700] };
};
export const FLOOR10_STANDINGS = {
  soul: standing("standings/silent-shadow-bright.png"),
  hwayeon: standing("standings/hwayeon-curator.png"),
  jeonghun: standing("standings/jeonghun-teacher.png"),
  haeseong: standing("standings/haeseong-instructor.png"),
  museumVisitor: standing("standings/museum-visitor-01.png"),
  student: standing("standings/student-01.png"),
  cadet: standing("standings/cadet-01.png"),
  aronDocuments: standing("standings/aron-documents.png"),
  kappCommander: standing("standings/kapp-commander.png"),
  kaidenTravel: standing("standings/kaiden-travel.png"),
  denebTravel: standing("standings/deneb-travel.png"),
} as const;

/** The party's side-view standings (encounter map, white space, ending map) — the existing Unit 3 sprites. */
export const FLOOR10_PARTY_STANDING: Record<AllyId, Chapter3ActorId> = {
  aron: "aron", kaiden: "kaiden", luna: "luna", kapp: "kapp", theo: "theo", deneb: "deneb",
};
export const partyStandingSrc = (ally: AllyId, facing: "L" | "R"): { src: string; flip: boolean; frameW: number; frameH: number; foot: number; cx: number; head: number } => {
  const sprite = CHAPTER3_STAGE_SPRITES[FLOOR10_PARTY_STANDING[ally]];
  const own = sprite.images[facing];
  const other = sprite.images[facing === "L" ? "R" : "L"];
  return { src: (own ?? other)!, flip: !own, frameW: sprite.frameWidth, frameH: sprite.frameHeight, foot: sprite.foot, cx: sprite.cx, head: sprite.head };
};

/** Back-view battle sheets (idle 8 f, skill 12 / 16 f) */
export const partyIdleSheet = (ally: AllyId): Floor10Sheet => FLOOR10_SHEETS[`party/${ally}-idle`];
export const partySkillSheet = (ally: AllyId): Floor10Sheet => FLOOR10_SHEETS[`party/${ally}-skill`];
/** Skill hit VFX on the boss per companion (deneb also casts the circle at herself) */
export const partyHitSheet = (ally: AllyId): Floor10Sheet => FLOOR10_SHEETS[`vfx/skill-${ally}`];
/** any sheet by id, typed loosely (meta read as unknown values) */
export const sheet = (id: keyof typeof FLOOR10_SHEETS): Floor10Sheet => FLOOR10_SHEETS[id];

/**
 * Earlier floors' illustrations reused for 소망의 빛 / the P3 memories / the P2 afterimage (no file of the script's
 * names exists; the closest supplied scene of each is used — see the hotfix report).
 */
export const FLOOR10_FLASHBACKS = {
  /** 「서로 식량을 나누던 사람들」 → Floor 5 청산리: villagers handing food to the independence army */
  sharing: `${BASE}assets/chapter3/floor5/illust/cheongsan-supply.png`,
  /** 「우리말로 공부하던 아이들」 → Floor 7 우리말 교실 */
  classroom: `${BASE}assets/chapter3/floor7/illust/korean-classroom.png`,
  /** 「가족의 이름을 적던 사람들」 → Floor 6 the family with its name ledger (closest; no exact scene was supplied) */
  familyName: `${BASE}assets/chapter3/floor6/illust/name-change-family.png`,
  /** 「이름이 지워진 보급 기록」 → Floor 5 record */
  records: `${BASE}assets/chapter3/floor5/records/name-erased-record.png`,
} as const;
export const FLOOR10_CREDIT_ILLUSTRATIONS: readonly string[] = [
  `${BASE}assets/chapter3/floor1/illust/street-1905.png`,
  `${BASE}assets/chapter3/floor4/illust/tapgol-declaration.png`,
  `${BASE}assets/chapter3/floor5/illust/cheongsan-battle.png`,
  `${BASE}assets/chapter3/floor7/illust/korean-classroom.png`,
  `${BASE}assets/chapter3/floor9/illust/refugees-again.png`,
];

/** Existing VFX reused */
export const FLOOR10_REUSED_VFX = {
  exclamation: CHAPTER3_ASSETS.vfx.exclamationSheet,
  healStart: `${BASE}assets/chapter3/floor6/vfx/healing-start-12f.png`,
  healLoop: `${BASE}assets/chapter3/floor6/vfx/healing-loop-24f.png`,
} as const;

/* ------------------------------------------------------------------ audio */
const SFX = `${BASE}assets/audio/sfx/unit3-f10/`;
export const FLOOR10_SFX = {
  // supplied
  screenCrack: { url: `${SFX}screen-crack.mp3`, level: 0.55 },
  screenShatter: { url: `${SFX}screen-shatter.mp3`, level: 0.6 },
  // reused from earlier floors
  bossScream: { url: `${BASE}assets/audio/sfx/unit3-f9/boss-scream.mp3`, level: 0.5 },
  hit: { url: `${BASE}assets/audio/hit-sfx.mp3`, level: 0.5 },
  heal: { url: `${BASE}assets/audio/sfx/unit3-f6/heal.mp3`, level: 0.55 },
  rumble: { url: `${BASE}assets/audio/sfx/unit3-f4/heavy-rumble.wav`, level: 0.42 },
  impact: { url: `${BASE}assets/audio/sfx/unit3-f4/heavy-impact.wav`, level: 0.45 },
  barrierStart: { url: `${BASE}assets/audio/sfx/barrier-spawn.wav`, level: 0.35 },
  // supplied with hotfix 1 (unprocessed files; levels from their loudness: ebur128 −28 / −27 / −13.3 / −31 / −14.9 LUFS)
  claw: { url: `${SFX}boss-claw.wav`, level: 0.75 },
  debrisImpact: { url: `${SFX}boss-debris-impact.wav`, level: 0.7 },
  beamSweep: { url: `${SFX}boss-beam-sweep.mp3`, level: 0.16 },
  beamBurst: { url: `${SFX}boss-beam-burst.wav`, level: 1 },
  hopeBeamStart: { url: `${SFX}hope-beam-start.mp3`, level: 0.2 },
  // made for Phase 11 (scripts/chapter3/make_floor10_sfx.py)
  eyeCharge: { url: `${SFX}eye-charge.mp3`, level: 0.45 },
  burst: { url: `${SFX}burst.mp3`, level: 0.5 },
  /** kept, but not played on Floor 10 (hotfix 1: no barrier-break SFX) */
  barrierBreak: { url: `${SFX}barrier-break.mp3`, level: 0.5 },
  barrierHum: { url: `${SFX}barrier-hum-loop.wav`, level: 0.18 },
  skillAron: { url: `${SFX}skill-aron.mp3`, level: 0.45 },
  skillKaiden: { url: `${SFX}skill-kaiden.mp3`, level: 0.45 },
  skillLuna: { url: `${SFX}skill-luna.mp3`, level: 0.45 },
  skillKapp: { url: `${SFX}skill-kapp.mp3`, level: 0.45 },
  skillTheo: { url: `${SFX}skill-theo.mp3`, level: 0.45 },
  skillDeneb: { url: `${SFX}skill-deneb.mp3`, level: 0.45 },
  denebCast: { url: `${SFX}deneb-cast.mp3`, level: 0.4 },
  blueBeamLoop: { url: `${SFX}blue-beam-loop.wav`, level: 0.3 },
  bluePulse: { url: `${SFX}blue-pulse.mp3`, level: 0.32 },
  blueBeamEnd: { url: `${SFX}blue-beam-end.mp3`, level: 0.45 },
  finalBurst: { url: `${SFX}final-burst.mp3`, level: 0.6 },
  nameRise: { url: `${SFX}name-rise.mp3`, level: 0.3 },
  soulSwallow: { url: `${SFX}soul-swallow.mp3`, level: 0.45 },
  silhouetteFlash: { url: `${SFX}silhouette-flash.mp3`, level: 0.5 },
  bossDissolve: { url: `${SFX}boss-dissolve.mp3`, level: 0.5 },
  lullaby: { url: `${SFX}lullaby.mp3`, level: 0.32 },
} as const;
export type Floor10SfxId = keyof typeof FLOOR10_SFX;
export const SKILL_SFX: Record<AllyId, Floor10SfxId> = {
  aron: "skillAron", kaiden: "skillKaiden", luna: "skillLuna", kapp: "skillKapp", theo: "skillTheo", deneb: "skillDeneb",
};

/**
 * Voice files named by the script (Boss_Intro_Voice_01–05, the revive lines, 카이든 · 루나 · 데네브 in the final
 * attack). NONE was supplied: every entry is null, so those lines show their subtitle only (no substitute voice).
 * When a file is added, put its URL here — the screen then plays it with the subtitle and waits its real length.
 */
export const FLOOR10_VOICES: Record<string, string | null> = {
  bossIntro01: null, bossIntro02: null, bossIntro03: null, bossIntro04: null, bossIntro05: null,
  finalKaiden: null, finalLuna: null, finalDeneb: null,
  reviveAron: null, reviveKaiden: null, reviveLuna: null, reviveKapp: null, reviveTheo: null, reviveDeneb: null,
};

/** Everything a scene needs before it starts (lazy: loaded per scene, not up front). */
export const FLOOR10_SCENE_IMAGES = {
  encounter: [...Object.values(FLOOR10_MAPS.final).filter((v): v is Floor10Layer => typeof v === "object").map((l) => l.src)],
  bossfield: [...Object.values(FLOOR10_MAPS.bossfield).filter((v): v is Floor10Layer => typeof v === "object").map((l) => l.src)],
} as const;
