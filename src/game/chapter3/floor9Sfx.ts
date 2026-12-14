import { playRifleShot, playStaticNoise, playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../audio/chapter3ProceduralSfx";
import { UNIT3_FLOOR9_CUE_PREFIX } from "../../data/chapter3/floor9Stories";

/**
 * Phase 10 · Floor 9 story sounds. No Floor 9 SFX were supplied, so existing files / the shared procedural noise
 * are reused (no second audio system): 포성 = the Floor 5 distant gunfire + a rifle shot + the Floor 4 rumble,
 * 라디오 잡음 = the shared static (longer), the figure's shout = the supplied boss scream (once),
 * 데네브가 튕겨 나갈 때 = the supplied 마법 상충 SFX.
 * Cues come from story checkpoints (`u3f9:<name>`); every handle is stopped by stopUnit3Floor9Sfx() — called when a
 * story ends (played or skipped) and when the dungeon unmounts.
 */
const F4 = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f4/`;
const F5 = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f5/`;
const F9 = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f9/`;
export const UNIT3_FLOOR9_SFX = {
  rumble: `${F4}heavy-rumble.wav`,
  gunfire: `${F5}distant-gunfire.mp3`,
  /** Phase 10 hotfix (supplied): the figure's shout in the final room, played once */
  scream: `${F9}boss-scream.mp3`,
  /** Phase 10 hotfix (supplied): 데네브 thrown back — 마법 상충 */
  magicClash: `${F9}magic-clash.mp3`,
} as const;

const handles = new Set<Chapter3SfxHandle>();
let noiseLoop: number | null = null;
const keep = (handle: Chapter3SfxHandle) => { handles.add(handle); return handle; };

export function preloadUnit3Floor9Sfx(): void {
  Object.values(UNIT3_FLOOR9_SFX).forEach((url) => void preloadUnit3SfxFile(url));
}

function stopNoiseLoop() { if (noiseLoop !== null) { window.clearInterval(noiseLoop); noiseLoop = null; } }

/** Story checkpoint → sound. */
export function handleUnit3Floor9Cue(checkpointId: string): void {
  if (!checkpointId.startsWith(UNIT3_FLOOR9_CUE_PREFIX)) return;
  const name = checkpointId.slice(UNIT3_FLOOR9_CUE_PREFIX.length);
  switch (name) {
    case "artillery": // 시작방 일러스트: 총성 (Phase 10 hotfix — the shield-break-like impact is gone) + far rumble
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.gunfire, { level: 0.55 }));
      playRifleShot(0.24);
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.rumble, { level: 0.18, fadeInMs: 400 }));
      break;
    case "artillery-far":
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.rumble, { level: 0.18, fadeInMs: 400 }));
      break;
    case "radio": // 라디오 잡음
      keep(playStaticNoise(0.12, 1600));
      break;
    case "noise": // 짧은 잡음 (검은 인영)
      keep(playStaticNoise(0.16, 450));
      break;
    case "sharp-noise": // the figure's shout ("……!"): the supplied boss scream, ONCE (no loop — Phase 10 hotfix)
      stopNoiseLoop();
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.scream, { level: 0.2 }));
      break;
    case "noise-fade": // 데네브 stops them: nothing loops any more — only make sure no noise loop is left
      stopNoiseLoop();
      break;
    case "noise-low": // resonance: the script's low noise under the scene (quiet, until "noise-stop")
      stopNoiseLoop();
      noiseLoop = window.setInterval(() => keep(playStaticNoise(0.035, 620)), 900);
      break;
    case "noise-cut": // the voice is cut by overlapping noise
      keep(playStaticNoise(0.2, 700));
      break;
    case "noise-stop":
      stopNoiseLoop();
      break;
    case "impact": // 데네브 thrown back: 마법 상충 (Phase 10 hotfix, supplied)
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.magicClash, { level: 0.6 }));
      break;
    default:
      break;
  }
}

export function stopUnit3Floor9Sfx(): void {
  stopNoiseLoop();
  handles.forEach((handle) => handle.stop(300));
  handles.clear();
}
