import { playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../audio/chapter3ProceduralSfx";
import { UNIT3_FLOOR6_CUE_PREFIX } from "../../data/chapter3/floor6Stories";

/**
 * Phase 7 · Floor 6 story sounds (checkpoint cues `u3f6:<name>`). Only existing files are used: 군홧발 = the Floor 4
 * military footsteps. Every handle is stopped when a story ends (played or skipped) or the dungeon unmounts.
 */
const BOOTS_URL = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f4/military-footsteps.wav`;
let boots: Chapter3SfxHandle | null = null;

export function handleUnit3Floor6Cue(checkpointId: string): void {
  if (!checkpointId.startsWith(UNIT3_FLOOR6_CUE_PREFIX)) return;
  const name = checkpointId.slice(UNIT3_FLOOR6_CUE_PREFIX.length);
  if (name === "boots") {
    boots?.stop(120);
    const handle = playUnit3SfxFile(BOOTS_URL, { level: 0.7 });
    boots = handle;
    void handle.ended.then(() => { if (boots === handle) boots = null; });
  }
}
export function stopUnit3Floor6Sfx(): void {
  boots?.stop(250);
  boots = null;
}
export function preloadUnit3Floor6Sfx(): void {
  void preloadUnit3SfxFile(BOOTS_URL);
}
