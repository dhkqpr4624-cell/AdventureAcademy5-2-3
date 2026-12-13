import { playStaticNoise, playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../audio/chapter3ProceduralSfx";
import { UNIT3_FLOOR8_CUE_PREFIX } from "../../data/chapter3/floor8Stories";

/**
 * Phase 9 · Floor 8 story sounds — existing files only (no new Floor 8 SFX were supplied): the Floor 4 crowd murmur
 * for the 웅성웅성 / 군중 웅성거림 cues and a short procedural static before "…슬퍼…" (no voice recording was
 * supplied: the line is the dialogue text only). Cues come from story checkpoints (`u3f8:<name>`); every handle is
 * stopped by stopUnit3Floor8Sfx() — called when a story ends (played or skipped) and when the dungeon unmounts
 * (leave / game over / retry). The 제주 4·3 scene has no sound cue at all.
 */
const SFX = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f4/`;
export const UNIT3_FLOOR8_SFX = { murmur: `${SFX}crowd-murmur.mp3` } as const;
const LEVEL = { murmur: 0.22, crowd: 0.32 } as const;

let murmur: Chapter3SfxHandle | null = null;
let noise: Chapter3SfxHandle | null = null;

export function preloadUnit3Floor8Sfx(): void {
  Object.values(UNIT3_FLOOR8_SFX).forEach((url) => void preloadUnit3SfxFile(url));
}

function startMurmur(level: number) {
  murmur?.stop(300);
  murmur = playUnit3SfxFile(UNIT3_FLOOR8_SFX.murmur, { level, loop: true, fadeInMs: 900 });
}

/** Story checkpoint → sound. */
export function handleUnit3Floor8Cue(checkpointId: string): void {
  if (!checkpointId.startsWith(UNIT3_FLOOR8_CUE_PREFIX)) return;
  const name = checkpointId.slice(UNIT3_FLOOR8_CUE_PREFIX.length);
  if (name === "murmur") startMurmur(LEVEL.murmur);
  else if (name === "crowd") startMurmur(LEVEL.crowd);
  else if (name === "murmur-fade" || name === "crowd-fade") { murmur?.stop(3500); murmur = null; }
  else if (name === "murmur-stop" || name === "crowd-stop") { murmur?.stop(600); murmur = null; }
  else if (name === "noise") { noise?.stop(50); noise = playStaticNoise(0.16, 450); }
}

export function stopUnit3Floor8Sfx(): void {
  murmur?.stop(400); murmur = null;
  noise?.stop(50); noise = null;
}
