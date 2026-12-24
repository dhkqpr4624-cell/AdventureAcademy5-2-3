import { forwardRef, memo, useEffect, useImperativeHandle, useRef, type CSSProperties, type ReactNode } from "react";
import * as THREE from "three";
import { PagedSprite } from "./PagedSprite";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";
import { f10, layerBox, partyIdleSheet, partySkillSheet, type Floor10Layer, type Floor10Standing } from "./floor10Assets";
import type { AllyId } from "./floor10Battle";
import type { Floor10Sheet } from "./floor10Types";
import { FLOOR10_FORMATION, FLOOR10_FORMATION_ORDER } from "./floor10Layout";
import { SwordViewModel, getSwordDefinitionForEquippedItem } from "../../../three/weapon/SwordViewModel";
import { WeaponAnimationController } from "../../../three/weapon/WeaponAnimationController";

/**
 * A map layer (captured by the screen capture). Default: the logical 1080 height, centred. `fit`:
 * "width" = screen width, bottom-aligned; a number = that many × the 1080 height, bottom-aligned, centred.
 */
export const MapImg = memo(function MapImg({ layer, src, className = "", style, fit }: {
  layer: Floor10Layer; src?: string; className?: string; style?: CSSProperties; fit?: "width" | number;
}) {
  let box = layerBox(layer);
  if (fit === "width") { const h = (layer.h * 1920) / layer.w; box = { left: 0, width: 1920, height: h, top: 1080 - h }; }
  else if (typeof fit === "number") { const h = 1080 * fit; const w = (layer.w * h) / layer.h; box = { left: (1920 - w) / 2, top: 1080 - h, width: w, height: h }; }
  return <img data-cap="img" className={`u3f10-layer ${className}`} src={src ?? layer.src} alt="" draggable={false}
    style={{ left: box.left, top: box.top, width: box.width, height: box.height, ...style }} />;
});

/**
 * A standing person: `x` = centre of the visible pixels, `feetY` = their bottom row, `visibleH` = the height of the
 * visible pixels in logical px. `flip` mirrors the image.
 */
export function Person({ standing, x, feetY, visibleH, flip = false, className = "", style, walking = false, children, testId, imgStyle }: {
  standing: Floor10Standing | { src: string; w: number; h: number; bbox: readonly number[] }; x: number; feetY: number; visibleH: number; flip?: boolean;
  className?: string; style?: CSSProperties; walking?: boolean; children?: ReactNode; testId?: string; imgStyle?: CSSProperties;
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
        <img data-cap="img" data-flip={flip ? "1" : undefined} src={standing.src} alt="" draggable={false} style={{ width: w, height: h, transform: flip ? "scaleX(-1)" : undefined, ...imgStyle }} />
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

/** Fog drawn once into a canvas (so the screen capture keeps it — CSS gradients are not captured). */
export const FogCanvas = memo(function FogCanvas({ kind, className = "", style }: { kind: "back" | "front"; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const W = canvas.width; const H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (kind === "back") {
      const g = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.05, W / 2, H * 0.46, W * 0.55);
      g.addColorStop(0, "rgba(120,60,170,0)"); g.addColorStop(1, "rgba(64,26,96,0.38)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const t = ctx.createLinearGradient(0, 0, 0, H * 0.55);
      t.addColorStop(0, "rgba(40,14,70,0.35)"); t.addColorStop(1, "rgba(40,14,70,0)");
      ctx.fillStyle = t; ctx.fillRect(0, 0, W, H);
    } else {
      const b = ctx.createLinearGradient(0, H, 0, H * 0.68);
      b.addColorStop(0, "rgba(70,30,100,0.55)"); b.addColorStop(1, "rgba(70,30,100,0)");
      ctx.fillStyle = b; ctx.fillRect(0, 0, W, H);
    }
  }, [kind]);
  return <canvas ref={ref} width={480} height={270} data-cap="canvas" className={`u3f10-fog-canvas is-${kind} ${className}`} style={style} />;
});

/* ------------------------------------------------------------------ the boss */
/** Phase 1 = the hooded History Devourer (History_Devourer_Phase1_Idle); phases 2–3 = the clawed body (PixelFX kit). */
export type BossLook = "hooded" | "clawed";
/** Where the boss is drawn: the eye (pivot) in logical px and the scale of the @0.5x frames. */
export type BossPlacement = { eyeX: number; eyeY: number; scale: number };
const HALO = {
  clawed: { src: f10("boss/clawed-halo.png"), w: 333, h: 343, cx: 164.72, cy: 166.46, inFrame: [355.23, 200.46] },
  hooded: { src: f10("boss/hooded-halo.png"), w: 368.5, h: 368.5, cx: 184.25, cy: 184.25, inFrame: [310.25, 192.75] },
} as const;
export const bossIdleSheet = (look: BossLook): Floor10Sheet => (look === "clawed" ? FLOOR10_SHEETS["boss/clawed-idle"] : FLOOR10_SHEETS["boss/hooded-idle"]);

/**
 * The boss: halo (turning, 16 s) behind, the idle body, and — clawed only, during a claw counter — the idle without
 * the swept arm (shared clock: the swap never jumps a frame) plus HistoryDevourer_ArmSweep Back / Front (mirrored for
 * the other side, around the eye). The hooded phase-1 body has no arms: its claw counter is the screen claw only.
 */
export const BossFigure = memo(function BossFigure({ look, place, clock, armSweep, opacity = 1, className = "", onArmEnd }: {
  look: BossLook; place: BossPlacement; clock: number; opacity?: number; className?: string;
  armSweep: null | { side: "left" | "right"; key: number };
  onArmEnd?: () => void;
}) {
  const idle = bossIdleSheet(look);
  const pivot = (idle.meta.pivot as number[]) ?? [355, 196.5];
  const s = place.scale;
  const halo = HALO[look];
  const frameBox = (sheet: Floor10Sheet, mirrored = false): CSSProperties => {
    const p = (sheet.meta.pivot as number[]) ?? pivot;
    const px = mirrored ? sheet.frameW - p[0] : p[0];
    return { left: place.eyeX - px * s, top: place.eyeY - p[1] * s };
  };
  const sweeping = look === "clawed" && armSweep !== null;
  const mirrored = armSweep?.side === "left";
  const noArm = mirrored ? FLOOR10_SHEETS["boss/clawed-idle-no-armR"] : FLOOR10_SHEETS["boss/clawed-idle-no-armL"];
  return (
    <div className={`u3f10-boss is-${look} ${className}`} style={{ opacity }} data-testid="u3f10-boss" data-look={look}>
      <img data-cap="img" className="u3f10-boss-halo" src={halo.src} alt="" draggable={false}
        style={{ left: place.eyeX + (halo.inFrame[0] - pivot[0] - halo.cx) * s, top: place.eyeY + (halo.inFrame[1] - pivot[1] - halo.cy) * s, width: halo.w * s, height: halo.h * s,
          transformOrigin: `${halo.cx * s}px ${halo.cy * s}px` }} />
      {sweeping && <PagedSprite key={`b${armSweep!.key}`} sheet={FLOOR10_SHEETS["boss/armsweep-back"]} scale={s} loop={false} flip={mirrored} className="u3f10-abs" style={frameBox(FLOOR10_SHEETS["boss/armsweep-back"], mirrored)} />}
      <PagedSprite sheet={idle} scale={s} clockStart={clock} className={`u3f10-abs ${sweeping ? "is-hidden" : ""}`} style={frameBox(idle)} />
      {look === "clawed" && <PagedSprite sheet={noArm} scale={s} clockStart={clock} className={`u3f10-abs ${sweeping ? "" : "is-hidden"}`} style={frameBox(noArm)} />}
      {sweeping && <PagedSprite key={`f${armSweep!.key}`} sheet={FLOOR10_SHEETS["boss/armsweep-front"]} scale={s} loop={false} flip={mirrored} className="u3f10-abs"
        style={frameBox(FLOOR10_SHEETS["boss/armsweep-front"], mirrored)} onEnd={onArmEnd} />}
    </div>
  );
});

/* ------------------------------------------------------------------ the party (back view) */
export type PartyAction = { ally: AllyId; key: number; boosted: boolean } | null;

/**
 * Phase 11 hotfix 1 · each companion keeps BOTH sheets mounted (idle running, skill parked on its first frame,
 * invisible). A skill restarts the same skill element (playKey) and swaps visibility in the same layout pass —
 * nothing is (re)loaded or remounted, so the switch never blinks. Both sheets are aligned on frame 1's feet and
 * head centre at the same pixel scale, so the body does not jump or resize.
 */
export const PartyFormation = memo(function PartyFormation({ action, hopeGlow, powerUp, onSkillFrame, onSkillEnd }: {
  action: PartyAction; hopeGlow: boolean; powerUp?: boolean;
  onSkillFrame?: (ally: AllyId, index: number) => void; onSkillEnd?: (ally: AllyId) => void;
}) {
  return (
    <div className={`u3f10-party ${hopeGlow ? "is-hope" : ""} ${powerUp ? "is-power" : ""}`} data-testid="u3f10-party">
      {FLOOR10_FORMATION_ORDER.map((ally) => {
        const slot = FLOOR10_FORMATION[ally];
        const acting = action?.ally === ally;
        const box = (sheet: Floor10Sheet): CSSProperties => {
          const k = slot.scale * Number(sheet.meta.displayScale ?? 1);
          return { left: slot.x - Number(sheet.meta.cx ?? sheet.frameW / 2) * k, top: slot.feetY - Number(sheet.meta.foot ?? sheet.frameH) * k };
        };
        const idle = partyIdleSheet(ally);
        const skill = partySkillSheet(ally);
        return (
          <div key={ally} className={`u3f10-ally ${acting ? "is-acting" : ""} ${acting && action?.boosted ? "is-boosted" : ""} is-${slot.row}`} data-ally={ally} data-acting={acting ? "1" : "0"}>
            <PagedSprite sheet={idle} scale={slot.scale * Number(idle.meta.displayScale ?? 1)} loop className={`u3f10-abs ${acting ? "is-hidden" : ""}`} style={box(idle)} />
            {/* hotfix 2: exactly one sprite per companion — the skill only while acting (the final beam's power-up is a
                glow on the idle, never the skill sheet) */}
            <PagedSprite sheet={skill} scale={slot.scale * Number(skill.meta.displayScale ?? 1)} loop={false}
              holdFrame={acting ? undefined : 0} playKey={acting ? action!.key : "parked"}
              className={`u3f10-abs ${acting ? "" : "is-hidden"}`} style={box(skill)}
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
  fps?: number;
  /** play only frames [from, to] (0-based, inclusive) */
  range?: readonly [number, number];
  onFrame?: (index: number) => void;
  onEnd?: () => void;
};

export function FxSprite({ fx }: { fx: Fx }) {
  const pivot = fx.anchor ?? (fx.sheet.meta.pivot as [number, number] | undefined) ?? [fx.sheet.frameW / 2, fx.sheet.frameH / 2];
  const px = fx.flip ? fx.sheet.frameW - pivot[0] : pivot[0];
  const sheet = fx.range ? sliceSheet(fx.sheet, fx.range) : fx.sheet;
  return <PagedSprite sheet={sheet} scale={fx.scale} loop={fx.loop ?? false} fps={fx.fps ?? sheet.fps} flip={fx.flip} hideAtEnd={!fx.loop} onFrame={fx.onFrame} onEnd={fx.onEnd}
    className={`u3f10-abs u3f10-fx ${fx.className ?? ""}`} style={{ left: fx.x - px * fx.scale, top: fx.y - pivot[1] * fx.scale }} />;
}
const sliceCache = new WeakMap<Floor10Sheet, Map<string, Floor10Sheet>>();
/** a sub-range of a sheet as its own sheet (frames re-indexed) */
function sliceSheet(sheet: Floor10Sheet, [from, to]: readonly [number, number]): Floor10Sheet {
  let map = sliceCache.get(sheet);
  if (!map) { map = new Map(); sliceCache.set(sheet, map); }
  const key = `${from}-${to}`;
  const hit = map.get(key);
  if (hit) return hit;
  // frame i of the slice is the original frame from + i (locateFrame adds meta.sliceFrom)
  const sliced: Floor10Sheet = { ...sheet, frames: to - from + 1, meta: { ...sheet.meta, sliceFrom: from } };
  map.set(key, sliced);
  return sliced;
}

/* ------------------------------------------------------------------ the player's weapon (the 3D dungeon HUD) */
export type WeaponHudHandle = { attack: (onHit: () => void) => Promise<void>; recoil: () => void };
/**
 * Phase 11 hotfix 1 · the same first-person weapon as the 3D dungeon: SwordViewModel (idle position / rotation /
 * scale / pivot per weapon) animated by WeaponAnimationController ("hit": windup → swing → settle → return), in a
 * small transparent WebGL canvas over the stage. The idle transform is captured at every attack start and restored
 * at the end, so nothing accumulates; camera zoom / shake of the 2D stage never touch it.
 */
export const WeaponHud = forwardRef<WeaponHudHandle, { weaponId: string | null; visible: boolean }>(function WeaponHud({ weaponId, visible }, handleRef) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ weapon: WeaponAnimationController | null; recoil: number }>({ weapon: null, recoil: 0 });
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // Final hotfix: the weapon overlay is decorative — without WebGL the battle goes on without it (attack() then
    // resolves at once, see the handle below) instead of taking the whole screen down.
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, premultipliedAlpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.className = "u3f10-weapon-canvas";
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 10);
    scene.add(camera);
    const sword = new SwordViewModel(camera);
    const weapon = new WeaponAnimationController(sword, camera);
    api.current.weapon = weapon;
    let busyFrames = 30; let idleTick = 0; // see the render loop below
    const resize = () => {
      const w = Math.max(1, host.clientWidth); const h = Math.max(1, host.clientHeight);
      busyFrames = 12;
      weapon.cancel();
      camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      sword.updateAspect(camera.aspect);
    };
    resize();
    sword.setDefinition(getSwordDefinitionForEquippedItem(weaponId), camera.aspect);
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    let raf = 0; let last = performance.now();
    // Final hotfix (performance): the weapon's idle pose is static, so the canvas is redrawn every frame only while
    // it swings / recoils (and for a short while after any change); at rest it is refreshed ~4× a second (picks up
    // a model / texture that finished loading). The old loop redrew the full-screen WebGL canvas 60× a second all
    // battle long, which cost the whole GPU budget on software / low-end GPUs (≈ 33 fps on the idle command screen).
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      weapon.update(dt);
      // a short recoil on the camera (the weapon's own idle transform is never changed)
      const r = api.current.recoil;
      if (r > 0) { api.current.recoil = Math.max(0, r - dt * 3); camera.position.set(Math.sin(now / 18) * 0.012 * r, -0.02 * r, 0); } else camera.position.set(0, 0, 0);
      if (weapon.isPlaying || r > 0) busyFrames = 12;
      idleTick += 1;
      if (busyFrames > 0 || idleTick % 15 === 0) { renderer.render(scene, camera); if (busyFrames > 0) busyFrames -= 1; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf); observer.disconnect();
      weapon.dispose(); sword.dispose(); renderer.dispose(); renderer.domElement.remove();
      api.current.weapon = null;
    };
  }, [weaponId]);
  useImperativeHandle(handleRef, () => ({
    attack: (onHit) => new Promise<void>((resolve) => {
      const weapon = api.current.weapon;
      let hit = false;
      const fire = () => { if (!hit) { hit = true; onHit(); } };
      if (!weapon || !weapon.play("hit", { onHit: fire, onComplete: () => { fire(); resolve(); } })) { fire(); resolve(); }
    }),
    recoil: () => { api.current.recoil = 1; },
  }), []);
  return <div ref={hostRef} className={`u3f10-weapon-hud ${visible ? "" : "is-hidden"}`} aria-hidden="true" />;
});
