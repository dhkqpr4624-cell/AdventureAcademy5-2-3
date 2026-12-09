import type { EventMapPose } from "./eventMapActor";
import { U3EM_POSES } from "./Unit3Floor3EventMap";
import lunaStandingR from "../../../assets/story/npcs/chapter3/luna/standing_R.png";

/**
 * Phase 7 · 대한민국 임시정부 비밀 연락 거점 — the 2D event map's SETTINGS only (assets, layers, camera, people
 * sizes, positions, paths, treatment spots). No dialogue logic lives here, so Floor 7 can revisit the same place
 * with its own script (Floor 6's script: Unit3Floor6EventMap).
 *
 * Coordinates are map pixels of the supplied 5760 × 1080 layers (= three 1920 × 1080 16:9 screens). Layers, back
 * to front: sky → background (wall, windows are transparent) → ground (floor strip, y ≥ 901) → foreground (props
 * standing against the wall) → PEOPLE → pillar (one column, x 4097–4180, always in front of every person; no
 * collision) → VFX → dialogue / UI. Every layer and person share ONE world transform (the camera); nothing has its
 * own parallax, so the pillar never drifts away from the people it hides.
 */
const F6 = `${import.meta.env.BASE_URL}assets/chapter3/floor6/`;

export const HIDEOUT_MAP = {
  width: 5760,
  height: 1080,
  /** feet line (the props stand on y 905–913; the ground strip starts at 901) */
  feetY: 908,
  /** camera window width in map px on a 16:9 screen (one third of the map) */
  screenWidth: 1920,
  /** solid colour under the map (the lattice's bottom tone) for screens taller than the map */
  underColor: "#2b1b10",
} as const;

export const HIDEOUT_LAYERS = {
  sky: `${F6}eventmap/sky.png`,
  background: `${F6}eventmap/background.png`,
  ground: `${F6}eventmap/ground.png`,
  foreground: `${F6}eventmap/foreground.png`,
  pillar: `${F6}eventmap/pillar.png`,
} as const;
/** The sky (1670 × 941) is tiled behind the windows at the map height. */
export const HIDEOUT_SKY_TILE = { width: Math.round(1670 * 1080 / 941), height: 1080 } as const;

const pose = (src: string, w: number, h: number, box: [number, number, number, number], visibleH: number, natural: "L" | "R" = "R"): EventMapPose =>
  ({ src, w, h, left: box[0], top: box[1], right: box[2], bottom: box[3], natural, visibleH });
/**
 * People: measured alpha boxes (alpha > 128) and one body scale for everyone (카이든 = 300 map px; the others keep
 * the relative sizes the Floor 3 / Floor 4 event maps use), so no one changes size when moving or turning.
 */
const BODY = 300 / U3EM_POSES.kaiden.visibleH;
export const HIDEOUT_POSES = {
  luna: pose(lunaStandingR, 600, 700, [83, 51, 487, 666], 271),
  kaiden: { ...U3EM_POSES.kaiden, visibleH: U3EM_POSES.kaiden.visibleH * BODY },
  kaf: { ...U3EM_POSES.kafAcademy, visibleH: U3EM_POSES.kafAcademy.visibleH * BODY },
  deneb: { ...U3EM_POSES.deneb, visibleH: U3EM_POSES.deneb.visibleH * BODY },
  guard: pose(`${F6}standing/wary-activist-R.png`, 600, 700, [146, 36, 452, 663], 292),
  lee: pose(`${F6}standing/lee-bong-chang-R.png`, 600, 700, [181, 61, 429, 662], 290),
  yun: pose(`${F6}standing/yun-bong-gil-R.png`, 600, 700, [168, 57, 413, 665], 290),
  kimgu: pose(`${F6}standing/kim-gu-R.png`, 600, 700, [170, 70, 439, 664], 284),
} satisfies Record<string, EventMapPose>;
export type HideoutPersonId = keyof typeof HIDEOUT_POSES;

/**
 * Phase 7 Hotfix 1: the pillar layer is drawn shifted left by this many map px (its columns 4088–4191 → 3788–3891)
 * so the whole party fits right of it in the resting room. Nothing else of the pillar is painted elsewhere.
 */
export const HIDEOUT_PILLAR_SHIFT_X = -300;
/** the pillar's drawn columns (alpha > 0) on the map after the shift */
export const HIDEOUT_PILLAR_SPAN = { left: 4088 + HIDEOUT_PILLAR_SHIFT_X, right: 4191 + HIDEOUT_PILLAR_SHIFT_X } as const;

/**
 * Phase 7 Hotfix 1: the party's standing PNGs are drawn at (visibleH / source alpha height) map px per source px;
 * the resting image uses the same ratio (the mean of 루나 · 카이든 · 카프 · 데네브, ≈ 0.457), not a box fit.
 */
const PARTY_RATIO = (["luna", "kaiden", "kaf", "deneb"] as const)
  .map((id) => HIDEOUT_POSES[id].visibleH / (HIDEOUT_POSES[id].bottom - HIDEOUT_POSES[id].top))
  .reduce((sum, ratio) => sum + ratio, 0) / 4;
export const HIDEOUT_PARTY_SOURCE_RATIO = PARTY_RATIO;

/**
 * 테오 and 아론 resting (one supplied image with both; no separate standing), drawn at the party's source px ratio
 * (aspect kept); its bottom alpha row (845 of 900) sits on the feet line.
 */
export const HIDEOUT_RESTING = {
  src: `${F6}standing/theo-aron-resting.png`, w: 1200, h: 900, bottom: 845, scale: PARTY_RATIO,
  /** centre x of the image on the map: right edge ≈ 5750 (visible bed from x ≈ 5228) */
  x: 5750 - (1200 * PARTY_RATIO) / 2,
  /** 아론's legs under the blanket (source px) — where the healing light and the dark stain play */
  aronLegs: { x: 430, y: 600 },
  /** 테오 (source px, head) — where 루나 walks toward */
  theo: { x: 530, y: 420 },
} as const;
export const hideoutRestingBox = () => {
  const r = HIDEOUT_RESTING;
  const width = r.w * r.scale, height = r.h * r.scale;
  const left = r.x - width / 2, top = HIDEOUT_MAP.feetY - r.bottom * r.scale;
  return { left, top, width, height, toMap: (p: { x: number; y: number }) => ({ x: left + p.x * r.scale, y: top + p.y * r.scale }) };
};

/** Walking pace (map px / s) — one pace for everyone, so the gaps hold and no one overtakes. */
export const HIDEOUT_WALK_SPEED = 230;

/**
 * Positions (x = centre of the visible body, feet on feetY). Spacing ≥ visible width + ~30 so nobody overlaps at
 * a stop; every group fits one 1920-wide screen with the camera centre given.
 */
export const HIDEOUT_LAYOUT = {
  /** A · entrance (left screen): 루나 · 카이든 · 카프 · 데네브 facing right, the guard facing left */
  entrance: { luna: 330, kaiden: 520, kaf: 700, deneb: 880, guard: 1110 },
  entranceCamera: 960,
  /** B · 김구와 한인 애국단 (middle screen) — left → right, all eight in one screen */
  patriots: { luna: 2060, kaiden: 2245, kaf: 2425, deneb: 2605, guard: 2780, lee: 2960, yun: 3110, kimgu: 3265 },
  patriotsCamera: 2660,
  /**
   * C · the resting room (camera fixed on the right screen 3840–5760): all five stop right of the pillar
   * (3788–3891) in the order 루나 · 카이든 · 카프 · 데네브 · 경비, ≥ 10 px apart, the bed (from ≈ 5228) clear.
   */
  room: { luna: 3990, kaiden: 4180, kaf: 4365, deneb: 4548, guard: 4720 },
  roomCamera: 4800,
  /**
   * 루나 walks right toward 테오 (passing behind the line) at a slightly hurried pace; 테오's automatic line is shown
   * once she passes lunaAutoLineAt, and she freezes where she is the moment it closes (lunaAutoLineClose). lunaTowardTheo is the
   * farthest she can get (clear of 데네브's treatment spot); lunaStop is the nearest place clear of the guard.
   */
  lunaStop: 4885,
  lunaTowardTheo: 4955,
  lunaSpeed: 250,
  lunaAutoLineAt: 4440,
  /** 테오's automatic line closes when 루나 reaches this (≈ 1.86 s after it showed); she freezes right there */
  lunaAutoLineClose: 4905,
  /**
   * The treatment: 데네브 beside 아론's legs (right of 루나, left of the bed); the guard goes back near the
   * entrance (right of the pillar) first, then 카프 and 카이든 take their own places; 루나 stays.
   */
  treatment: { deneb: 5135, kaf: 4640, kaiden: 4440, guard: 4010 },
  /** the end: everyone turns left and walks a short way toward the door */
  exitDistance: 360,
} as const;

export const HIDEOUT_IMAGE_URLS: string[] = [
  ...Object.values(HIDEOUT_LAYERS), HIDEOUT_RESTING.src, ...Object.values(HIDEOUT_POSES).map((p) => p.src),
];
