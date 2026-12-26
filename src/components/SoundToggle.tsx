import { useEffect, useState } from "react";
import { isAudioMuted, onAudioMutedChange, setAudioMuted } from "../game/audioMaster";

/**
 * Final release hotfix: the global sound toggle (upper right). Speaker = sound on, speaker with a cross = muted.
 * `place` keeps it clear of each screen's own top-right control (title 설정, camp 처음 화면, the dungeon minimap).
 */
export type SoundTogglePlace = "title" | "camp" | "dungeon" | "stage";

export function SoundToggle({ place }: { place: SoundTogglePlace }) {
  const [muted, setMuted] = useState(isAudioMuted);
  useEffect(() => onAudioMutedChange(setMuted), []);
  return (
    <button type="button" className={`sound-toggle is-${place} ${muted ? "is-muted" : ""}`} data-testid="sound-toggle" data-muted={muted ? "1" : "0"}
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
