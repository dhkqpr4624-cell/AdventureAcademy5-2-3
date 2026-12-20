import { useLayoutEffect, useRef } from "react";
import { locateFrame, type Floor10Sheet } from "./floor10Types";

/**
 * Phase 11 · plays a (possibly multi-page) sprite sheet at its fps: requestAnimationFrame writes background-position
 * directly (no React state per frame). Every page is its own layer, all mounted (the shown one at opacity 1, the
 * others at 0 — still composited, so a page switch never waits for a decode and never blinks). One-shots call
 * `onEnd` once and hold the last frame (or vanish with `hideAtEnd`). `onFrame(i)` fires once per new frame — used
 * for hit frames. Page layers carry data-cap so the screen capture redraws exactly the visible cell.
 */
export function PagedSprite({ sheet, scale, loop = sheet.loop, fps = sheet.fps, paused = false, flip = false, startFrame = 0, holdFrame, hideAtEnd = false,
  clockStart, playKey, onEnd, onFrame, className = "", style }: {
  sheet: Floor10Sheet; scale: number; loop?: boolean; fps?: number; paused?: boolean; flip?: boolean; startFrame?: number;
  /** show this frame only (no animation) */
  holdFrame?: number;
  hideAtEnd?: boolean;
  /** shared clock (performance.now() origin): sprites with the same origin show the same frame (layer swaps stay in sync) */
  clockStart?: number;
  /** Phase 11 hotfix 1: a new value restarts a one-shot on the SAME element (no remount → no reload / blink) */
  playKey?: number | string;
  onEnd?: () => void; onFrame?: (index: number) => void; className?: string; style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  const w = sheet.frameW * scale;
  const h = sheet.frameH * scale;

  // layout effect: the first frame is positioned before the browser paints (a sheet switch never shows a stale cell)
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const layers = Array.from(element.children) as HTMLDivElement[];
    let raf = 0;
    let shown = -1;
    let shownPage = -1;
    let ended = false;
    let last = performance.now();
    let elapsed = startFrame * (1000 / fps);
    element.style.visibility = "";
    const draw = (index: number) => {
      if (index === shown) return;
      shown = index;
      const { page, col, row } = locateFrame(sheet, index);
      const pageIndex = sheet.pages.indexOf(page);
      const layer = layers[pageIndex];
      if (layer) layer.style.backgroundPosition = `${-col * w}px ${-row * h}px`;
      if (pageIndex !== shownPage) {
        layers.forEach((l, i) => { l.style.opacity = i === pageIndex ? "1" : "0"; });
        shownPage = pageIndex;
      }
      element.dataset.frame = String(index);
      onFrameRef.current?.(index);
    };
    if (holdFrame !== undefined) { draw(holdFrame); return; }
    const frameMs = 1000 / fps;
    draw(clockStart !== undefined ? Math.floor(Math.max(0, performance.now() - clockStart) / frameMs) % sheet.frames : Math.min(sheet.frames - 1, startFrame));
    const tick = (now: number) => {
      const delta = Math.min(100, now - last);
      last = now;
      if (clockStart !== undefined) elapsed = now - clockStart;
      else if (!pausedRef.current) elapsed += delta;
      let index = Math.floor(elapsed / frameMs);
      if (loop) index %= sheet.frames;
      else if (index >= sheet.frames) {
        if (!ended) {
          ended = true;
          draw(sheet.frames - 1);
          if (hideAtEnd) element.style.visibility = "hidden";
          onEndRef.current?.();
        }
        return;
      }
      draw(index);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sheet, w, h, loop, fps, startFrame, holdFrame, hideAtEnd, clockStart, playKey]);

  return (
    <div ref={ref} data-flip={flip ? "1" : undefined} className={`u3f10-sprite ${className}`}
      style={{ ...style, width: w, height: h, transform: `${style?.transform ?? ""}${flip ? " scaleX(-1)" : ""}`.trim() || undefined }}>
      {sheet.pages.map((page, i) => (
        <div key={page.src} data-cap="sprite" className="u3f10-sprite-page"
          style={{ backgroundImage: `url("${page.src}")`, backgroundSize: `${page.cols * w}px ${page.rows * h}px`, opacity: i === 0 ? 1 : 0 }} />
      ))}
    </div>
  );
}
