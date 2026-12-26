import { forwardRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HOPE_MAX_TOTAL } from "./hopeSystem";
import { playUnit3SfxFile } from "../audio/chapter3ProceduralSfx";
import { FLOOR10_CONFIG } from "../chapter3/floor10/floor10Config";

/**
 * Final release hotfix: thin markers at the real ending boundaries (read from the Floor 10 ending config — A | B at
 * bMin, B | C at cMin, C | D at dMin), placed at value / 90 along the channel, each with its number underneath; a
 * marker the current total has reached turns gold.
 */
export const HOPE_ENDING_THRESHOLDS: readonly number[] = [FLOOR10_CONFIG.endings.bMin, FLOOR10_CONFIG.endings.cMin, FLOOR10_CONFIG.endings.dMin];

/**
 * Phase 6 · 소망 gauge (base camp, top centre; Hotfix 2: about twice the Hotfix 1 size with 「n / 90」 on its right;
 * always visible, dialogue included). The supplied frame
 * (Hope_Gauge_Frame.png, trimmed) over a dark CSS channel and a CSS blue-cyan fill (the supplied fill image also
 * contains the frame, so it is not layered). Display only: the value shown is whatever the camp passes; the real
 * total is already saved. pointer-events: none — it never blocks NPC hover / clicks.
 */
const FRAME_URL = `${import.meta.env.BASE_URL}assets/ui/hope/hope-gauge-frame.png`;
export const HOPE_ABSORB_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f5/hope-absorb.mp3`;

type Props = { value: number; max?: number; flashKey: number; gain: number | null; spotlight?: boolean; spotlightInstant?: boolean };

/**
 * Hotfix 2 spotlight (Dungeon 2 explanation): the gauge itself (frame + fill + number) grows to ~60 % of the screen
 * width, moves down into the open sky area and glows; the rest of the camp is dimmed slightly (the dialogue overlay
 * sits above both). Sized from the gauge's real box, so any base size / screen works; back to the base on exit.
 */
const SPOTLIGHT_WIDTH = 0.6;
const SPOTLIGHT_TOP = 0.28;
function spotlightTransform(node: HTMLElement): string {
  const width = node.offsetWidth, height = node.offsetHeight, top = node.offsetTop;
  const scale = Math.max(1.15, Math.min(3, (window.innerWidth * SPOTLIGHT_WIDTH) / Math.max(1, width), (window.innerWidth * 0.94) / Math.max(1, width)));
  const y = Math.max(0, Math.min(window.innerHeight * SPOTLIGHT_TOP, window.innerHeight * 0.62 - height * scale) - top);
  return `translate(-50%, ${Math.round(y)}px) scale(${scale.toFixed(3)})`;
}

export const HopeGauge = forwardRef<HTMLDivElement, Props>(function HopeGauge({ value, max = HOPE_MAX_TOTAL, flashKey, gain, spotlight = false, spotlightInstant = false }, fillRef) {
  const ratio = Math.max(0, Math.min(1, value / max));
  const rootRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState<string | undefined>(undefined);
  useLayoutEffect(() => {
    if (!spotlight) { setTransform(undefined); return; }
    const update = () => { if (rootRef.current) setTransform(spotlightTransform(rootRef.current)); };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [spotlight]);
  return (
    <>
      <div className={`hope-spotlight-dim ${spotlight ? "is-shown" : ""} ${spotlightInstant ? "is-instant" : ""}`} aria-hidden="true" />
      <div ref={rootRef} className={`hope-gauge ${spotlight ? "is-spotlight" : ""} ${spotlightInstant ? "is-instant" : ""}`} role="status" aria-label={`소망 ${value} / ${max} · 엔딩 기준 ${HOPE_ENDING_THRESHOLDS.join(", ")}`} data-testid="hope-gauge" data-value={value} data-spotlight={spotlight ? "1" : "0"}
        style={transform ? { transform } : undefined}>
        <div key={`flash-${flashKey}`} className={`hope-gauge-frame ${flashKey ? "is-flash" : ""}`}>
          <div className="hope-gauge-channel">
            <div ref={fillRef} className="hope-gauge-fill" style={{ width: `${ratio * 100}%` }} />
          </div>
          <img src={FRAME_URL} alt="" draggable={false} />
          <div className="hope-gauge-markers" aria-hidden="true">
            {HOPE_ENDING_THRESHOLDS.map((threshold) => (
              <span key={threshold} className={`hope-gauge-marker ${value >= threshold ? "is-passed" : ""}`} data-threshold={threshold}
                style={{ left: `${Math.max(0, Math.min(1, threshold / max)) * 100}%` }}>
                <i /><b>{threshold}</b>
              </span>
            ))}
          </div>
        </div>
        <div className="hope-gauge-label"><strong>{value}</strong> <small>/ {max}</small></div>
        {gain !== null && <div className="hope-gauge-gain" data-testid="hope-gauge-gain">소망 +{gain}</div>}
      </div>
    </>
  );
});

/**
 * The common return animation (display only — the total was saved before it starts):
 * blue light gathers at the dungeon entrance → orb brightens ~0.3 s → flies with a short trail (~1 s) to the
 * END of the current fill → small pop + sparks + absorb SFX + frame glow → the fill and number rise (~0.8 s)
 * → 「소망 +n」 for ~1.5 s. Reuses the Floor 4 orb / spark look (.u4-orb / .u4-spark). Cancel = jump to the end.
 */
export function useHopeAbsorb(options: { from: number; to: number; animate: boolean; startDelayMs?: number; onDone: () => void; getSource: () => DOMRect | null }) {
  const [shown, setShown] = useState(options.from);
  const [flashKey, setFlashKey] = useState(0);
  const [gain, setGain] = useState<number | null>(null);
  const [running, setRunning] = useState(options.animate);
  const fillRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const done = useRef(options.onDone);
  done.current = options.onDone;

  useEffect(() => {
    if (!options.animate) { done.current(); return; }
    const timers = new Set<number>();
    const animations = new Set<Animation>();
    const nodes = new Set<HTMLElement>();
    let cancelled = false;
    const later = (fn: () => void, ms: number) => { const id = window.setTimeout(() => { timers.delete(id); if (!cancelled) fn(); }, ms); timers.add(id); };
    const el = (className: string) => { const node = document.createElement("span"); node.className = className; layerRef.current?.appendChild(node); nodes.add(node); return node; };
    const finish = () => { setShown(options.to); setRunning(false); };
    later(() => {
      const layer = layerRef.current, fill = fillRef.current, source = options.getSource();
      if (!layer || !fill || !source || typeof layer.animate !== "function") { finish(); later(() => done.current(), 50); return; }
      const box = layer.getBoundingClientRect();
      const f = fill.getBoundingClientRect();
      const sx = source.left + source.width / 2 - box.left, sy = source.top + source.height * 0.45 - box.top;
      const ex = f.right - box.left, ey = f.top + f.height / 2 - box.top;
      // ① light gathers + ② the orb brightens (~0.3 s)
      const glow = el("hope-gather");
      animations.add(glow.animate([
        { transform: `translate(${sx}px, ${sy}px) scale(0.2)`, opacity: 0 },
        { transform: `translate(${sx}px, ${sy}px) scale(1)`, opacity: 0.9, offset: 0.7 },
        { transform: `translate(${sx}px, ${sy}px) scale(1.3)`, opacity: 0 },
      ], { duration: 900, easing: "ease-out", fill: "forwards" }));
      later(() => {
        // arc over the straight line, kept on screen (the gauge sits at the top since the Phase 6 hotfix)
        const cx = (sx + ex) / 2, cy = Math.max(12, Math.min(sy, ey) - Math.max(40, Math.abs(ex - sx) * 0.15));
        const path = (t: number) => ({ x: (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * ex, y: (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ey });
        const frames = (scale0: number, scale1: number) => Array.from({ length: 13 }, (_, i) => { const p = path(i / 12); return { transform: `translate(${p.x}px, ${p.y}px) scale(${scale0 + (scale1 - scale0) * (i / 12)})` }; });
        const orb = el("u4-orb hope-orb");
        animations.add(orb.animate([{ transform: `translate(${sx}px, ${sy}px) scale(0.6)`, opacity: 0.4 }, { transform: `translate(${sx}px, ${sy}px) scale(1.25)`, opacity: 1 }], { duration: 300, easing: "ease-out", fill: "forwards" }));
        later(() => {
          // ③ flight (~1 s) with a short trail of fading copies
          const flight = { duration: 1000, easing: "cubic-bezier(.45,.05,.4,1)", fill: "forwards" as const };
          animations.add(orb.animate(frames(1.25, 0.85), flight));
          [1, 2, 3].forEach((n) => {
            const tail = el("u4-orb hope-orb-tail");
            tail.style.opacity = String(0.5 - n * 0.12);
            animations.add(tail.animate(frames(1 - n * 0.18, 0.6 - n * 0.1), { ...flight, delay: n * 55 }));
            later(() => tail.remove(), 1000 + n * 55);
          });
          later(() => {
            // ④ absorb: pop + sparks + SFX + frame glow
            orb.remove();
            try { playUnit3SfxFile(HOPE_ABSORB_SFX_URL, { level: 0.55 }); } catch { /* audio unavailable */ }
            const pop = el("hope-pop");
            animations.add(pop.animate([{ transform: `translate(${ex}px, ${ey}px) scale(0.3)`, opacity: 1 }, { transform: `translate(${ex}px, ${ey}px) scale(1.6)`, opacity: 0 }], { duration: 380, easing: "ease-out", fill: "forwards" }));
            for (let i = 0; i < 8; i += 1) {
              const spark = el("u4-spark");
              const angle = (i / 8) * Math.PI * 2, r = 16 + Math.random() * 10;
              animations.add(spark.animate([
                { transform: `translate(${ex}px, ${ey}px) scale(1)`, opacity: 1 },
                { transform: `translate(${ex + Math.cos(angle) * r}px, ${ey + Math.sin(angle) * r}px) scale(0.3)`, opacity: 0 },
              ], { duration: 420, easing: "ease-out", fill: "forwards" }));
            }
            setFlashKey((k) => k + 1);
            // ⑤ the fill and the number rise (~0.8 s), 「소망 +n」 for ~1.5 s
            const start = performance.now(), from = options.from, to = options.to;
            const step = () => {
              if (cancelled) return;
              const t = Math.min(1, (performance.now() - start) / 800);
              setShown(Math.round(from + (to - from) * t));
              if (t < 1) requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
            setGain(to - from);
            later(() => { setShown(to); setRunning(false); }, 850);
            later(() => setGain(null), 2400);
            later(() => done.current(), 2450);
          }, 1060);
        }, 300);
      }, 650);
    }, options.startDelayMs ?? 1650);
    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      animations.forEach((animation) => animation.cancel());
      nodes.forEach((node) => node.remove());
    };
    // run once per camp visit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { shown, flashKey, gain, running, fillRef, layerRef };
}
