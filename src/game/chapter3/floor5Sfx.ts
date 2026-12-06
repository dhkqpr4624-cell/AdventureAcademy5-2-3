import { playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../audio/chapter3ProceduralSfx";
import { UNIT3_FLOOR5_CUE_PREFIX } from "../../data/chapter3/floor5Stories";

/**
 * Phase 6 · Floor 5 story sounds (supplied files, Unit 3 SFX bus). Cues come from story checkpoints
 * (`u3f5:<name>`). Gunfire is a one-shot per cue (Phase 6 Hotfix: no loop / repeat). Every handle is stopped by stopUnit3Floor5Sfx() — called when a
 * story ends (played or skipped) and when the dungeon screen unmounts (leave / game over / retry).
 * No noise / faint-voice recording was supplied: that moment is the blurred subtitle only (no sound).
 */
const SFX = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f5/`;
export const UNIT3_FLOOR5_SFX = {
  gunfire: `${SFX}distant-gunfire.mp3`, // −25.4 LUFS, 5 s, played once per cue
  cheer: `${SFX}independence-army-cheer.mp3`, // −13.7 LUFS, 6 s
  footsteps: `${SFX}running-footsteps.mp3`, // −30.8 LUFS, 3 s
} as const;
const LEVEL = { gunfire: 0.62, cheer: 0.3, footsteps: 0.95 } as const;

const live = new Set<Chapter3SfxHandle>();
let gunfire: Chapter3SfxHandle | null = null;
let cheerTimer: number | null = null;

function play(key: keyof typeof UNIT3_FLOOR5_SFX, options: { fadeInMs?: number } = {}): Chapter3SfxHandle & { ended: Promise<void> } {
  const handle = playUnit3SfxFile(UNIT3_FLOOR5_SFX[key], { level: LEVEL[key], ...options });
  live.add(handle);
  void handle.ended.then(() => live.delete(handle));
  return handle;
}

export function preloadUnit3Floor5Sfx(): void {
  Object.values(UNIT3_FLOOR5_SFX).forEach((url) => void preloadUnit3SfxFile(url));
}

/** Story checkpoint → sound. Each cue plays once where the script puts it. */
export function handleUnit3Floor5Cue(checkpointId: string): void {
  if (!checkpointId.startsWith(UNIT3_FLOOR5_CUE_PREFIX)) return;
  const name = checkpointId.slice(UNIT3_FLOOR5_CUE_PREFIX.length);
  if (name === "gunfire-start") {
    // one shot: never looped, never restarted by a timer
    if (!gunfire) {
      const handle = play("gunfire", { fadeInMs: 600 });
      gunfire = handle;
      void handle.ended.then(() => { if (gunfire === handle) gunfire = null; });
    }
  } else if (name === "gunfire-fade") {
    // if the shot is still sounding it dies down slowly (stopped for good by gunfire-stop / the story end)
    gunfire?.stop(6000);
    gunfire = null;
  } else if (name === "gunfire-stop") {
    gunfire?.stop(900);
    gunfire = null;
  } else if (name === "cheer" || name === "cheer-end") {
    play("cheer");
  } else if (name === "cheer-short") {
    const handle = play("cheer");
    if (cheerTimer !== null) window.clearTimeout(cheerTimer);
    cheerTimer = window.setTimeout(() => { cheerTimer = null; handle.stop(700); }, 2200);
  } else if (name === "footsteps") {
    play("footsteps");
  }
}

export function stopUnit3Floor5Sfx(fadeMs = 300): void {
  if (cheerTimer !== null) { window.clearTimeout(cheerTimer); cheerTimer = null; }
  live.forEach((handle) => handle.stop(fadeMs));
  live.clear();
  gunfire = null;
}

export function isUnit3Floor5SfxPlaying(): boolean {
  return live.size > 0;
}
