import { playStaticNoise, playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../audio/chapter3ProceduralSfx";
import { UNIT3_FLOOR9_CUE_PREFIX } from "../../data/chapter3/floor9Stories";

/**
 * Phase 10 · Floor 9 story sounds. No Floor 9 SFX were supplied, so existing files / the shared procedural noise
 * are reused (no second audio system): 포성 = the Floor 4 heavy impact + rumble and the Floor 5 distant gunfire,
 * 라디오 잡음 = the shared static (longer), 날카로운 잡음 = high static bursts, 충격음 = the Floor 4 heavy impact.
 * Cues come from story checkpoints (`u3f9:<name>`); every handle is stopped by stopUnit3Floor9Sfx() — called when a
 * story ends (played or skipped) and when the dungeon unmounts.
 */
const F4 = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f4/`;
const F5 = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f5/`;
export const UNIT3_FLOOR9_SFX = {
  impact: `${F4}heavy-impact.wav`,
  rumble: `${F4}heavy-rumble.wav`,
  gunfire: `${F5}distant-gunfire.mp3`,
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
    case "artillery": // 포성: a distant blast + rumble + far gunfire
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.impact, { level: 0.32 }));
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.rumble, { level: 0.26, fadeInMs: 200 }));
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.gunfire, { level: 0.14, fadeInMs: 400 }));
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
    case "sharp-noise": // 날카로운 잡음 — repeated bursts until "noise-fade" / "noise-stop"
      stopNoiseLoop();
      keep(playStaticNoise(0.22, 520));
      noiseLoop = window.setInterval(() => keep(playStaticNoise(0.2, 480)), 560);
      break;
    case "noise-fade": { // gradually weaker, then a low noise that goes on (resonance) until "noise-stop"
      stopNoiseLoop();
      let level = 0.16;
      keep(playStaticNoise(level, 600));
      noiseLoop = window.setInterval(() => { level = Math.max(0.035, level * 0.72); keep(playStaticNoise(level, 620)); }, 700);
      break;
    }
    case "noise-cut": // the voice is cut by overlapping noise
      keep(playStaticNoise(0.2, 700));
      break;
    case "noise-stop":
      stopNoiseLoop();
      break;
    case "impact": // 충격음
      keep(playUnit3SfxFile(UNIT3_FLOOR9_SFX.impact, { level: 0.42 }));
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
