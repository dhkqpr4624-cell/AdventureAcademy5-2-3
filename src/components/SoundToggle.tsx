import type React from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isAudioMuted, onAudioMutedChange, setAudioMuted } from "../game/audioMaster";

/**
 * Final release hotfix: the global sound toggle (upper right). Speaker = sound on, speaker with a cross = muted.
 * `place` keeps it clear of each screen's own top-right control (title 설정, camp 처음 화면, the dungeon minimap).
 * Story events add their own top-right buttons (처음 화면, 건너뛰기 …) on top of any screen, so the toggle also
 * measures the visible controls beside it and slides left past any it would overlap (`useAvoidOverlap`).
 */
const AVOID_SELECTOR = "button, a[href], [role='button']";
const AVOID_GAP = 8;

function isShown(el: Element): boolean {
  for (let node: Element | null = el; node; node = node.parentElement) {
    const st = getComputedStyle(node);
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) < 0.05) return false;
  }
  return true;
}

/** Shift (px, to the left) that keeps the toggle clear of other visible controls in its row. */
function useAvoidOverlap(ref: React.RefObject<HTMLButtonElement | null>) {
  const [shift, setShift] = useState(0);
  const shiftRef = useRef(0);
  useLayoutEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const self = ref.current;
      if (!self) return;
      const own = self.getBoundingClientRect();
      const baseRight = own.right + shiftRef.current;
      const top = own.top - 2;
      const bottom = own.bottom + 2;
      const others = [...document.querySelectorAll(AVOID_SELECTOR)]
        .filter((el) => el !== self && !self.contains(el))
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0 && r.top < bottom && r.bottom > top && r.left < baseRight)
        .filter(({ el }) => isShown(el));
      let next = 0;
      for (let pass = 0; pass < 8; pass += 1) {
        const right = baseRight - next;
        const left = right - own.width;
        const hit = others.find(({ r }) => r.left < right + AVOID_GAP && r.right > left - AVOID_GAP);
        if (!hit) break;
        next = baseRight - hit.r.left + AVOID_GAP;
      }
      if (next !== shiftRef.current) { shiftRef.current = next; setShift(next); }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = window.setInterval(schedule, 400);
    window.addEventListener("resize", schedule);
    return () => { observer.disconnect(); window.clearInterval(timer); window.removeEventListener("resize", schedule); if (frame) cancelAnimationFrame(frame); };
  }, [ref]);
  return shift;
}
export type SoundTogglePlace = "title" | "camp" | "dungeon" | "stage";

export function SoundToggle({ place }: { place: SoundTogglePlace }) {
  const [muted, setMuted] = useState(isAudioMuted);
  useEffect(() => onAudioMutedChange(setMuted), []);
  const ref = useRef<HTMLButtonElement>(null);
  const shift = useAvoidOverlap(ref);
  return (
    <button ref={ref} type="button" style={shift ? { transform: `translateX(${-shift}px)` } : undefined} data-shift={shift} className={`sound-toggle is-${place} ${muted ? "is-muted" : ""}`} data-testid="sound-toggle" data-muted={muted ? "1" : "0"}
      aria-pressed={muted} aria-label={muted ? "소리 켜기" : "소리 끄기"} title={muted ? "소리 켜기" : "소리 끄기"}
      onClick={(event) => { event.stopPropagation(); setAudioMuted(!muted); }}
      onPointerDown={(event) => event.stopPropagation()}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
        {muted
          ? <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
          : <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />}
      </svg>
    </button>
  );
}
