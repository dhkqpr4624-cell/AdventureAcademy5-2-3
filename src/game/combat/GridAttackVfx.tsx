import { useEffect, useState } from "react";
import type { GridAttackVfxSpec } from "./attackVfxDefinitions";

/**
 * Phase 11 hotfix 3 · one-shot player hit VFX from a row-major grid sheet (3D dungeon overlay).
 * Centred on the target (screen centre, like the 환도 slash), plays every frame once at the sheet's fps and then
 * stays hidden — it never loops and never shows a stale frame. Remount (new key) to play it again.
 */
export function GridAttackVfx({ spec, className = "" }: { spec: GridAttackVfxSpec; className?: string }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    // the clock starts at the first animation frame (a rAF timestamp can be earlier than performance.now() here,
    // which would give a negative frame index)
    let start: number | null = null;
    let raf = 0;
    const tick = (now: number) => {
      if (start === null) start = now;
      const index = Math.max(0, Math.floor(((now - start) / 1000) * spec.fps));
      if (index >= spec.frameCount) { setFrame(spec.frameCount); return; }
      setFrame(index);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [spec]);
  if (frame >= spec.frameCount) return null;
  const col = frame % spec.cols;
  const row = Math.floor(frame / spec.cols);
  return (
    <div
      className={`weapon-grid-hit-vfx ${className}`}
      data-vfx={spec.id}
      data-frame={frame}
      aria-hidden="true"
      style={{
        width: spec.displaySize, height: spec.displaySize,
        backgroundImage: `url(${import.meta.env.BASE_URL}assets/combat/vfx/${spec.assetFile})`,
        backgroundSize: `${spec.cols * 100}% ${spec.rows * 100}%`,
        backgroundPosition: `${spec.cols > 1 ? (col / (spec.cols - 1)) * 100 : 0}% ${spec.rows > 1 ? (row / (spec.rows - 1)) * 100 : 0}%`,
      }}
    />
  );
}
