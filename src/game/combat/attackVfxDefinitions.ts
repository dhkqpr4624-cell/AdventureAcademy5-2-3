export const POWERFUL_IMPACT_VFX = {
  id: "powerful-impact",
  assetFile: "powerful-impact.png",
  sheetWidth: 800,
  sheetHeight: 100,
  frameWidth: 100,
  frameHeight: 100,
  frameCount: 8,
  fps: 8,
  durationMs: 1000,
  displayWidth: 800,
  displayHeight: 800,
} as const;

/**
 * 의병의 환도 전용 검 swing VFX. Same contract as the other weapon VFX: 8 square frames in one row, 8 fps,
 * played once over 1 s, shown 800×800 pixelated. Rendered with PixelFX (melee/sword-slash, silver palette,
 * no actor) in Phase 3 and packed by scripts/chapter3/pack_pixelfx_sheets.py: 8 cells of 136×136 (1088×136).
 */
export const UIBYEONG_HWANDO_SLASH_VFX = {
  id: "uibyeong-hwando-slash",
  assetFile: "uibyeong-hwando-slash.png",
  sheetWidth: 1088,
  sheetHeight: 136,
  frameWidth: 136,
  frameHeight: 136,
  frameCount: 8,
  fps: 8,
  durationMs: 1000,
  displayWidth: 800,
  displayHeight: 800,
} as const;

/**
 * Phase 6 · 독립군의 소총 hit. Same weapon contract (8 square frames, 8 fps, once over 1 s, shown 800×800
 * pixelated), played at the existing hit moment. Rendered with PixelFX `impacts/bullet-impact` (no actor) and
 * packed by scripts/chapter3/pack_pixelfx_sheets.py (pack_anchored): 8 cells of 192×192, hit point centred.
 */
export const INDEPENDENCE_RIFLE_HIT_VFX = {
  id: "independence-rifle-hit",
  assetFile: "independence-rifle-hit.png",
  sheetWidth: 1536,
  sheetHeight: 192,
  frameWidth: 192,
  frameHeight: 192,
  frameCount: 8,
  fps: 8,
  durationMs: 1000,
  displayWidth: 800,
  displayHeight: 800,
} as const;
