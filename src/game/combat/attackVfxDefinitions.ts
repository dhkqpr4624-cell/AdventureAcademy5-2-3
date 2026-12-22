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

/**
 * Phase 11 hotfix 3 · weapon-specific player hit VFX (supplied PixelFX sheets, copied unmodified into
 * public/assets/combat/vfx/). Every sheet: 256 × 256 frames on one fixed canvas, hit point = the frame centre,
 * row-major grid from the top-left, 24 fps, one-shot (trailing frames are empty). `hitFrame` is 0-based.
 * `waitMs` is how long the dungeon attack waits — kept at the existing 1 s so combat pacing does not change.
 */
export type GridAttackVfxSpec = {
  readonly id: string;
  readonly assetFile: string;
  readonly frameWidth: number;
  readonly frameHeight: number;
  readonly cols: number;
  readonly rows: number;
  readonly frameCount: number;
  readonly fps: number;
  readonly hitFrame: number;
  readonly waitMs: number;
  /** on-screen size in the 3D dungeon (px, square, pixelated) */
  readonly displaySize: number;
};
const gridVfx = (id: string, assetFile: string, cols: number, rows: number, frameCount: number, hitFrame: number): GridAttackVfxSpec =>
  ({ id, assetFile, frameWidth: 256, frameHeight: 256, cols, rows, frameCount, fps: 24, hitFrame, waitMs: 1000, displaySize: 768 });

export const FOUNTAIN_PEN_INK_HIT_VFX = gridVfx("fountain-pen-ink-hit", "Fountain_Pen_Ink_Hit.png", 4, 4, 16, 0);
export const TAEGEUK_FLAG_HIT_VFX = gridVfx("taegeuk-flag-hit", "Taegeuk_Flag_Hit.png", 4, 4, 16, 3);
export const LUNCHBOX_BURST_HIT_VFX = gridVfx("lunchbox-burst-hit", "Lunchbox_Burst_Hit.png", 4, 4, 16, 0);
export const GAVEL_IMPACT_HIT_VFX = gridVfx("gavel-impact-hit", "Gavel_Impact_Hit.png", 4, 3, 12, 0);

export const GRID_ATTACK_VFX: Readonly<Record<string, GridAttackVfxSpec>> = Object.fromEntries(
  [FOUNTAIN_PEN_INK_HIT_VFX, TAEGEUK_FLAG_HIT_VFX, LUNCHBOX_BURST_HIT_VFX, GAVEL_IMPACT_HIT_VFX].map((spec) => [spec.id, spec]),
);

/**
 * The one weapon-skin → player attack VFX table (stable item ids). Skins not listed keep their item's own
 * `attackVfxId`, and anything unknown falls back to "fire-attack" — see resolveWeaponAttackVfxId.
 */
export const WEAPON_SKIN_ATTACK_VFX: Readonly<Record<string, string>> = {
  "weapon-uibyeong-hwando": UIBYEONG_HWANDO_SLASH_VFX.id,
  "weapon-learning-fountain-pen": FOUNTAIN_PEN_INK_HIT_VFX.id,
  "weapon-taegeuk-flag": TAEGEUK_FLAG_HIT_VFX.id,
  "weapon-lunchbox-bomb": LUNCHBOX_BURST_HIT_VFX.id,
  "weapon-constitution-gavel": GAVEL_IMPACT_HIT_VFX.id,
};

export function resolveWeaponAttackVfxId(weaponId: string | null | undefined, itemAttackVfxId?: string | null): string {
  return (weaponId ? WEAPON_SKIN_ATTACK_VFX[weaponId] : undefined) ?? itemAttackVfxId ?? "fire-attack";
}
