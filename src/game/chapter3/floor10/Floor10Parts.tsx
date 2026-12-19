import { memo, type CSSProperties, type ReactNode } from "react";
import { PagedSprite } from "./PagedSprite";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";
import { f10, layerBox, partyIdleSheet, partySkillSheet, type Floor10Layer, type Floor10Standing } from "./floor10Assets";
import type { AllyId } from "./floor10Battle";
import type { Floor10Sheet } from "./floor10Types";

/** A map layer at the logical 1080 height (centred), captured by the screen capture. */
export const MapImg = memo(function MapImg({ layer, src, className = "", style, fitWidth = false }: { layer: Floor10Layer; src?: string; className?: string; style?: CSSProperties;
  /** scale to the screen width and sit on the bottom edge (instead of the 1080 height) */ fitWidth?: boolean }) {
  const box = fitWidth ? { left: 0, width: 1920, height: (layer.h * 1920) / layer.w, top: 1080 - (layer.h * 1920) / layer.w } : layerBox(layer);
  return <img data-cap="img" className={`u3f10-layer ${className}`} src={src ?? layer.src} alt="" draggable={false}
    style={{ left: box.left, top: box.top, width: box.width, height: box.height, ...style }} />;
});

/**
 * A standing person: `x` = centre of the visible pixels, `feetY` = their bottom row, `visibleH` = the height of
 * the visible pixels in logical px. `flip` mirrors (the image's natural facing is the caller's business).
 */
export function Person({ standing, x, feetY, visibleH, flip = false, className = "", style, walking = false, children, testId }: {
  standing: Floor10Standing | { src: string; w: number; h: number; bbox: readonly number[] }; x: number; feetY: number; visibleH: number; flip?: boolean;
  className?: string; style?: CSSProperties; walking?: boolean; children?: ReactNode; testId?: string;
}) {
  const [bx0, by0, bx1, by1] = standing.bbox;
  const k = visibleH / Math.max(1, by1 - by0);
  const w = standing.w * k;
  const h = standing.h * k;
  const cx = ((bx0 + bx1) / 2) * k;
  const left = x - (flip ? w - cx : cx);
  const top = feetY - by1 * k;
  return (
    <div className={`u3f10-person ${walking ? "is-walking" : ""} ${className}`} data-testid={testId} style={{ left, top, width: w, height: h, ...style }}>
      <div className="u3f10-person-bob">
        <img data-cap="img" data-flip={flip ? "1" : undefined} src={standing.src} alt="" draggable={false} style={{ width: w, height: h, transform: flip ? "scaleX(-1)" : undefined }} />
      </div>
      {children}
    </div>
  );
}

/** Stage sprites (600×700 / 400×700) as Person standings: foot / cx / head fractions → a bbox. */
export function stageStanding(src: string, frameW: number, frameH: number, foot: number, cx: number, head: number) {
  const halfW = frameW * 0.3;
  return { src, w: frameW, h: frameH, bbox: [cx * frameW - halfW, head * frameH, cx * frameW + halfW, foot * frameH] as const };
}

/* ------------------------------------------------------------------ the boss */
export type BossLook = "clawed" | "hooded";
/** Where the boss is drawn: the eye (pivot) in logical px and the scale of the @0.5x frames. */
export type BossPlacement = { eyeX: number; eyeY: number; scale: number };
const HALO = {
  clawed: { src: f10("boss/clawed-halo.png"), w: 333, h: 343, cx: 164.72, cy: 166.46, inFrame: [355.23, 200.46] },
  hooded: { src: f10("boss/hooded-halo.png"), w: 368.5, h: 368.5, cx: 184.25, cy: 184.25, inFrame: [310, 192.75] },
} as const;

/**
 * The boss: halo (turning, 16 s clockwise) behind, the idle body, and — during a claw counter — the idle without
 * the swept arm (same shared clock: the swap never jumps a frame) plus HistoryDevourer_ArmSweep Back / Front
 * (mirrored for the other side, around the eye).
 */
export const BossFigure = memo(function BossFigure({ look, place, clock, armSweep, opacity = 1, className = "", onArmFrame, onArmEnd }: {
  look: BossLook; place: BossPlacement; clock: number; opacity?: number; className?: string;
  armSweep: null | { side: "left" | "right"; key: number };
  onArmFrame?: (index: number) => void; onArmEnd?: () => void;
}) {
  const idle = look === "clawed" ? FLOOR10_SHEETS["boss/clawed-idle"] : FLOOR10_SHEETS["boss/hooded-idle"];
  const pivot = (idle.meta.pivot as number[]) ?? [355, 196.5];
  const s = place.scale;
  const halo = HALO[look];
  const frameBox = (sheet: Floor10Sheet, mirrored = false): CSSProperties => {
    const px = mirrored ? sheet.frameW - pivot[0] : pivot[0];
    return { left: place.eyeX - px * s, top: place.eyeY - pivot[1] * s };
  };
  const sweeping = look === "clawed" && armSweep !== null;
  const mirrored = armSweep?.side === "left";
  const noArm = mirrored ? FLOOR10_SHEETS["boss/clawed-idle-no-armR"] : FLOOR10_SHEETS["boss/clawed-idle-no-armL"];
  return (
    <div className={`u3f10-boss is-${look} ${className}`} style={{ opacity }} data-testid="u3f10-boss" data-look={look}>
      <img className="u3f10-boss-halo" src={halo.src} alt="" draggable={false}
        style={{ left: place.eyeX + (halo.inFrame[0] - pivot[0] - halo.cx) * s, top: place.eyeY + (halo.inFrame[1] - pivot[1] - halo.cy) * s, width: halo.w * s, height: halo.h * s,
          transformOrigin: `${halo.cx * s}px ${halo.cy * s}px` }} />
      {sweeping && <PagedSprite key={`b${armSweep!.key}`} sheet={FLOOR10_SHEETS["boss/armsweep-back"]} scale={s} loop={false} flip={mirrored} className="u3f10-abs" style={frameBox(FLOOR10_SHEETS["boss/armsweep-back"], mirrored)} />}
      <PagedSprite sheet={idle} scale={s} clockStart={clock} className={`u3f10-abs ${sweeping ? "is-hidden" : ""}`} style={frameBox(idle)} />
      {sweeping && <PagedSprite sheet={noArm} scale={s} clockStart={clock} className="u3f10-abs" style={frameBox(noArm)} />}
      {sweeping && <PagedSprite key={`f${armSweep!.key}`} sheet={FLOOR10_SHEETS["boss/armsweep-front"]} scale={s} loop={false} flip={mirrored} className="u3f10-abs"
        style={frameBox(FLOOR10_SHEETS["boss/armsweep-front"], mirrored)} onFrame={onArmFrame} onEnd={onArmEnd} />}
    </div>
  );
});

/* ------------------------------------------------------------------ the party (back view) */
export const FORMATION_ORDER: readonly AllyId[] = ["theo", "aron", "kapp", "deneb", "kaiden", "luna"];
/** feet centre x of each slot (logical px) */
export const FORMATION_X: Record<AllyId, number> = { theo: 255, aron: 560, kapp: 830, deneb: 1090, kaiden: 1360, luna: 1660 };
export const FORMATION_SCALE = 0.98;

export type PartyAction = { ally: AllyId; key: number; boosted: boolean } | null;

export const PartyFormation = memo(function PartyFormation({ feetY, action, hopeGlow, onSkillFrame, onSkillEnd }: {
  feetY: number; action: PartyAction; hopeGlow: boolean;
  onSkillFrame?: (ally: AllyId, index: number) => void; onSkillEnd?: (ally: AllyId) => void;
}) {
  return (
    <div className={`u3f10-party ${hopeGlow ? "is-hope" : ""}`} data-testid="u3f10-party">
      {FORMATION_ORDER.map((ally) => {
        const acting = action?.ally === ally;
        const sheet = acting ? partySkillSheet(ally) : partyIdleSheet(ally);
        const k = FORMATION_SCALE * Number(sheet.meta.displayScale ?? 1);
        const foot = Number(sheet.meta.foot ?? sheet.frameH);
        const cx = Number(sheet.meta.cx ?? sheet.frameW / 2);
        return (
          <div key={ally} className={`u3f10-ally ${acting ? "is-acting" : ""} ${acting && action?.boosted ? "is-boosted" : ""}`} data-ally={ally}
            style={{ left: FORMATION_X[ally] - cx * k, top: feetY - foot * k }}>
            <PagedSprite key={acting ? `skill-${action!.key}` : "idle"} sheet={sheet} scale={k} loop={!acting}
              onFrame={acting ? (i) => onSkillFrame?.(ally, i) : undefined} onEnd={acting ? () => onSkillEnd?.(ally) : undefined} />
          </div>
        );
      })}
    </div>
  );
});

/* ------------------------------------------------------------------ one-shot VFX */
export type Fx = {
  id: number;
  sheet: Floor10Sheet;
  /** where the sheet's anchor goes (logical px) */
  x: number; y: number;
  /** anchor in frame px (default: the sheet pivot, else the frame centre) */
  anchor?: readonly [number, number];
  scale: number;
  flip?: boolean;
  layer: "behindBoss" | "boss" | "field" | "screen";
  className?: string;
  loop?: boolean;
  onFrame?: (index: number) => void;
  onEnd?: () => void;
};

export function FxSprite({ fx }: { fx: Fx }) {
  const pivot = fx.anchor ?? (fx.sheet.meta.pivot as [number, number] | undefined) ?? [fx.sheet.frameW / 2, fx.sheet.frameH / 2];
  const px = fx.flip ? fx.sheet.frameW - pivot[0] : pivot[0];
  return <PagedSprite sheet={fx.sheet} scale={fx.scale} loop={fx.loop ?? false} flip={fx.flip} hideAtEnd={!fx.loop} onFrame={fx.onFrame} onEnd={fx.onEnd}
    className={`u3f10-abs u3f10-fx ${fx.className ?? ""}`} style={{ left: fx.x - px * fx.scale, top: fx.y - pivot[1] * fx.scale }} />;
}
