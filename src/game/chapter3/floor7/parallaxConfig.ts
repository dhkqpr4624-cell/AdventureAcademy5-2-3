import { HIDEOUT_LAYERS, HIDEOUT_MAP, HIDEOUT_PILLAR_SHIFT_X, HIDEOUT_SKY_TILE } from "../eventMap/provisionalGovernmentHideout";

/**
 * Phase 8 · opt-in multi-layer parallax for 2D event maps (MapleStory-like). Nothing here is applied to an
 * existing map: Floors 3 / 4 / 6 keep their single-camera maps; only a map that passes a ParallaxMapConfig to
 * ParallaxScene gets layer factors.
 *
 *   screenX = layerWorldX − cameraX × factor + ambientOffset          (map px; × viewScale for screen px)
 *
 * - Every person, VFX and object that touches the walking path lives in the world container (factor 1.0) and
 *   uses the same world coordinates as the ground; layers with factor 1.0 are therefore locked to them.
 * - `tile`: the layer repeats horizontally (seamless sources only, checked from the supplied PNGs' edges);
 *   one-off streets / buildings never tile — the map is then as wide as that layer.
 * - Factors live ONLY in these configs (no component hard-codes one).
 */
export type ParallaxLayer = {
  id: string;
  src: string;
  /** source PNG size */
  srcW: number;
  srcH: number;
  /** map px per source px (all layers are drawn at the logical 1080 map height) */
  scale: number;
  factor: number;
  tile: boolean;
  /** world x of the (first) tile's left edge, map px */
  x?: number;
  /** top, map px */
  y?: number;
  /** slow own drift (map px / s, + = to the right): ambient clouds / fog only */
  ambientSpeed?: number;
  /** drawn in front of the people (pillar, near foreground) */
  front?: boolean;
  opacity?: number;
  className?: string;
};
export type ParallaxMapConfig = {
  id: string;
  /** world width (map px); the camera never shows outside 0…width */
  width: number;
  height: number;
  /** the walking line (feet) */
  feetY: number;
  /** colour under / around the map (letterbox) */
  underColor: string;
  layers: readonly ParallaxLayer[];
};

/** Logical screen: 1920 × 1080 map px (16:9). */
export const PARALLAX_SCREEN = { width: 1920, height: 1080 } as const;

/** Default factors (request). The maps below take theirs from here unless a layer has its own reason. */
export const PARALLAX_FACTORS = {
  sky: 0, cloud: 0.12, backgroundFar: 0.3, backgroundMid: 0.6, backgroundNear: 0.9,
  ground: 1, foreground: 1, npc: 1, pillar: 1, foregroundNear: 1.2,
  /** ambient fog between the middle and near backgrounds */
  ambientFog: 0.45,
} as const;

const F7 = `${import.meta.env.BASE_URL}assets/chapter3/floor7/eventmap/`;
const at1080 = (srcH: number) => 1080 / srcH;
const layer = (id: string, file: string, srcW: number, srcH: number, factor: number, tile: boolean, extra: Partial<ParallaxLayer> = {}): ParallaxLayer =>
  ({ id, src: `${F7}${file}`, srcW, srcH, scale: at1080(srcH), factor, tile, ...extra });

/** The screen-fixed skies (1672 × 941) cover the whole 1920 × 1080 screen (no tiling at factor 0). */
const SKY_COVER = Math.max(1920 / 1672, 1080 / 941);
/**
 * 무너지는 귀환로 (escort map). All supplied layers are seamless (edge columns match), so they tile; the world is
 * four screens wide (7680) — enough for three question sections, the exit chains and the walk-out — instead of
 * the suggested 11520, so no layer is stretched or repeated more than needed.
 * Background_Near (trees) does not touch the path (the market props / fence of Foreground stand in front of it),
 * so it keeps the 0.9 default; Ground and Foreground (props standing on the wall) are 1.0.
 */
export const ESCAPE_MAP: ParallaxMapConfig = {
  id: "escape",
  width: 7680,
  height: 1080,
  feetY: 845,
  underColor: "#0b0710",
  layers: [
    layer("sky", "escape-sky.png", 1672, 941, PARALLAX_FACTORS.sky, false, { scale: SKY_COVER }),
    layer("cloud", "escape-cloud.png", 2172, 724, PARALLAX_FACTORS.cloud, true, { ambientSpeed: -9 }),
    layer("far", "escape-background-far.png", 2170, 725, PARALLAX_FACTORS.backgroundFar, true),
    layer("mid", "escape-background-mid.png", 2172, 724, PARALLAX_FACTORS.backgroundMid, true),
    // A · ambient fog (decoration only, no damage): the cloud sheet's low violet haze band, faint, drifting slowly
    layer("ambientFog", "escape-cloud.png", 2172, 724, PARALLAX_FACTORS.ambientFog, true, { y: -420, ambientSpeed: -16, opacity: 0.28 }),
    layer("near", "escape-background-near.png", 2172, 724, PARALLAX_FACTORS.backgroundNear, true),
    layer("ground", "escape-ground.png", 1672, 941, PARALLAX_FACTORS.ground, true),
    layer("foreground", "escape-foreground.png", 2172, 724, PARALLAX_FACTORS.foreground, true),
    layer("foregroundNear", "escape-foreground-near.png", 2172, 724, PARALLAX_FACTORS.foregroundNear, true, { front: true }),
  ],
};

/**
 * 광복을 맞은 거리. The street (Foreground: station, shops, 京城日報) is ONE unique street and not seamless, so it
 * is not repeated: the world is that street's width (2172 × 1080/724 ≈ 3240). Far / near houses are wide enough
 * for their factors over that camera range without tiling; the ground (seamless) and clouds tile.
 */
const LIB_STREET_W = Math.round(2172 * at1080(724));
export const LIBERATION_MAP: ParallaxMapConfig = {
  id: "liberation",
  width: LIB_STREET_W,
  height: 1080,
  feetY: 930,
  underColor: "#6aa6e8",
  layers: [
    layer("sky", "liberation-sky.png", 1672, 941, PARALLAX_FACTORS.sky, false, { scale: SKY_COVER }),
    layer("cloud", "liberation-cloud.png", 2172, 724, PARALLAX_FACTORS.cloud, true, { ambientSpeed: -7 }),
    layer("far", "liberation-background-far.png", 2172, 724, PARALLAX_FACTORS.backgroundFar, false),
    layer("near", "liberation-background-near.png", 2172, 724, PARALLAX_FACTORS.backgroundMid, false),
    layer("ground", "liberation-ground.png", 1717, 916, PARALLAX_FACTORS.ground, true),
    layer("foreground", "liberation-foreground.png", 2172, 724, PARALLAX_FACTORS.foreground, false),
  ],
};

/**
 * The Floor 6 hideout drawn by the same renderer with every factor 1.0 (no parallax — the Phase 7 map), from
 * provisionalGovernmentHideout.ts settings (read only): sky tiled behind the windows, the pillar in front of the
 * people at its Hotfix 1 shift.
 */
export const HIDEOUT_PARALLAX_MAP: ParallaxMapConfig = {
  id: "hideout",
  width: HIDEOUT_MAP.width,
  height: HIDEOUT_MAP.height,
  feetY: HIDEOUT_MAP.feetY,
  underColor: HIDEOUT_MAP.underColor,
  layers: [
    { id: "sky", src: HIDEOUT_LAYERS.sky, srcW: 1670, srcH: 941, scale: HIDEOUT_SKY_TILE.height / 941, factor: 1, tile: true },
    { id: "background", src: HIDEOUT_LAYERS.background, srcW: HIDEOUT_MAP.width, srcH: HIDEOUT_MAP.height, scale: 1, factor: 1, tile: false },
    { id: "ground", src: HIDEOUT_LAYERS.ground, srcW: HIDEOUT_MAP.width, srcH: HIDEOUT_MAP.height, scale: 1, factor: 1, tile: false },
    { id: "foreground", src: HIDEOUT_LAYERS.foreground, srcW: HIDEOUT_MAP.width, srcH: HIDEOUT_MAP.height, scale: 1, factor: 1, tile: false },
    { id: "pillar", src: HIDEOUT_LAYERS.pillar, srcW: HIDEOUT_MAP.width, srcH: HIDEOUT_MAP.height, scale: 1, factor: PARALLAX_FACTORS.pillar, tile: false, x: HIDEOUT_PILLAR_SHIFT_X, front: true, className: "u3f7-pillar" },
  ],
};

/* ------------------------------------------------------------------ pure math (renderer + checks) */
/** A layer's left edge on screen, in map px. */
export function layerScreenX(layerWorldX: number, cameraX: number, factor: number, ambientOffset = 0): number {
  return layerWorldX - cameraX * factor + ambientOffset;
}
export const layerTileWidth = (l: ParallaxLayer) => l.srcW * l.scale;
/**
 * The tiles a tiled layer needs to cover the screen [0, viewW): index of the first one (may be negative) and the
 * count. Works for any (negative included) offset; adjacent tiles share an edge (no gap).
 */
export function visibleTileRange(screenX: number, tileW: number, viewW: number): { first: number; count: number } {
  const first = Math.floor(-screenX / tileW);
  const last = Math.floor((viewW - screenX - 1e-6) / tileW);
  return { first, count: last - first + 1 };
}
/** Camera x for a focus point, clamped so the screen never leaves the map. */
export function clampCamera(focusX: number, mapWidth: number, viewW: number = PARALLAX_SCREEN.width): number {
  return Math.max(0, Math.min(Math.max(0, mapWidth - viewW), focusX - viewW / 2));
}
/** Does a non-tiled layer cover the whole screen for every allowed camera x? (checks) */
export function layerCoversCameraRange(l: ParallaxLayer, mapWidth: number, viewW: number = PARALLAX_SCREEN.width): boolean {
  if (l.tile) return true;
  const w = layerTileWidth(l);
  const maxCam = Math.max(0, mapWidth - viewW);
  return [0, maxCam].every((cam) => { const sx = layerScreenX(l.x ?? 0, cam, l.factor); return sx <= 0.5 && sx + w >= viewW - 0.5; });
}
