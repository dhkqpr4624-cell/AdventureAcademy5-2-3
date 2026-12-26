export type BgmTrackId =
  | "airship"
  | "intro-story"
  | "village"
  | "dungeon"
  | "boss-battle"
  | "sacrifice"
  | "reminiscence"
  | "ending-credit"
  | "save-deneb"
  | "unit3-hq"
  | "unit3-tension"
  | "unit3-basecamp"
  | "unit3-dungeon"
  | "unit3-dungeon4"
  /** Phase 8 Hotfix 1: supplied Dungeon7_Escape_BGM (collapse → escort) */
  | "unit3-dungeon7-escape"
  /** Phase 10: supplied Dungeon9_BGM (Dungeon 9 exploration / combat / story) */
  | "unit3-dungeon9"
  /** Phase 11: supplied Floor 10 tracks (boss phases 1–2, phase 3, ending credits, special epilogue) */
  | "unit3-boss12"
  | "unit3-boss3"
  /** Phase 11 hotfix 4: the white-space loop cut from the phase-3 theme (seamless, played through Web Audio) */
  | "unit3-boss3-white"
  | "unit3-ending-credit"
  | "unit3-epilogue";

export type BgmOptions = {
  loop?: boolean;
  volume?: number;
  restartDelayMs?: number;
  restartDelayRangeMs?: readonly [number, number];
  exclusive?: boolean;
  /** Ramp the volume up from 0 over this many ms. */
  fadeInMs?: number;
  /** Phase 11: start playback at this second (instead of the loop start / 0). */
  startAt?: number;
  /** Phase 11: loop region [start, end] s for this playback (overrides BGM_LOOP_REGIONS; can be changed later with setBgmLoopRegion). */
  loopRegion?: readonly [number, number];
};

export const BGM_URLS: Readonly<Record<BgmTrackId, string>> = {
  airship: `${import.meta.env.BASE_URL}assets/audio/airship-theme.wav`,
  "intro-story": `${import.meta.env.BASE_URL}assets/audio/intro-story-theme.wav`,
  village: `${import.meta.env.BASE_URL}assets/audio/bgm/basecamp-bgm.wav`,
  dungeon: `${import.meta.env.BASE_URL}assets/audio/dungeon-theme.wav`,
  "boss-battle": `${import.meta.env.BASE_URL}assets/audio/boss-battle-theme.wav`,
  sacrifice: `${import.meta.env.BASE_URL}assets/audio/sacrifice-theme.wav`,
  reminiscence: `${import.meta.env.BASE_URL}assets/audio/bgm/revive-ending-scene.wav`,
  "ending-credit": `${import.meta.env.BASE_URL}assets/audio/bgm/revive-ending-scene.wav`,
  "save-deneb": `${import.meta.env.BASE_URL}assets/audio/bgm/save-deneb-dungeon7.wav`,
  // Unit 3 intro: Adventure Academy HQ theme (whole HQ map, through the warp) and the legacy tense portal theme.
  "unit3-hq": `${import.meta.env.BASE_URL}assets/audio/bgm/intro-adventureacademy.wav`,
  "unit3-tension": `${import.meta.env.BASE_URL}assets/audio/intro-story-theme.wav`,
  // Unit 3 base camp theme.
  "unit3-basecamp": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-basecamp.wav`,
  // Phase 3 hotfix: Unit 3 dungeon theme (Floors 1–2; per-floor tracks can be mapped in UNIT3_DUNGEON_BGM_BY_FLOOR).
  "unit3-dungeon": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-dungeon.wav`,
  // Phase 5: Floor 4 (3·1 운동 방어전) — the supplied Strong BGM, one instance whose volume is ramped between the
  // story level and the defense level (never paused / restarted for it).
  "unit3-dungeon4": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-dungeon4.wav`,
  "unit3-dungeon7-escape": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-dungeon7-escape.wav`,
  "unit3-dungeon9": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-dungeon9.wav`,
  "unit3-boss12": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-boss-phase12.wav`,
  "unit3-boss3": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-boss-phase3.wav`,
  // Phase 11 hotfix 4: 2.990–12.2635 s of unit3-boss-phase3.wav (6 bars at ≈155 BPM; the original file is untouched),
  // its last 200 ms equal-power cross-faded into the 200 ms before 2.990 s, so the file loops end → start seamlessly.
  "unit3-boss3-white": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-boss-phase3-white-loop.wav`,
  "unit3-ending-credit": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-ending-credit.wav`,
  "unit3-epilogue": `${import.meta.env.BASE_URL}assets/audio/bgm/unit3-epilogue.mp3`,
};

/**
 * Per-track loudness trim, multiplied into the requested volume. The WAV files stay byte-identical;
 * the trim brings each master to the integrated loudness of the existing BGM set (basecamp-bgm.wav,
 * -25.5 LUFS) so every scene keeps its SFX balance at the shared 0.42 volume.
 *   intro-adventureacademy.wav  -12.2 LUFS  ->  10^((-25.5 + 12.2) / 20) = 0.216
 *   unit3-basecamp.wav          -19.0 LUFS  ->  10^((-25.5 + 19.0) / 20) = 0.473
 *   unit3-dungeon.wav           -15.8 LUFS  ->  10^((-25.5 + 15.8) / 20) = 0.327   (Phase 3 hotfix)
 *   unit3-dungeon4.wav          -25.3 LUFS  ->  10^((-25.5 + 25.3) / 20) = 0.977   (Phase 5)
 *   unit3-dungeon7-escape.wav   -13.6 LUFS  ->  10^((-25.5 + 13.6) / 20) = 0.254   (Phase 8 Hotfix 1)
 *   unit3-dungeon9.wav          -18.5 LUFS  ->  10^((-25.5 + 18.5) / 20) = 0.447   (Phase 10)
 *   unit3-boss-phase12.wav      -24.5 LUFS  ->  10^((-25.5 + 24.5) / 20) = 0.891   (Phase 11)
 *   unit3-boss-phase3.wav       -23.1 LUFS  ->  10^((-25.5 + 23.1) / 20) = 0.759   (Phase 11)
 *   unit3-ending-credit.wav     -23.0 LUFS  ->  10^((-25.5 + 23.0) / 20) = 0.750   (Phase 11)
 *   unit3-epilogue.mp3          -26.8 LUFS  ->  10^((-25.5 + 26.8) / 20) = 1.161   (Phase 11)
 */
export const BGM_LOUDNESS_TRIM: Readonly<Partial<Record<BgmTrackId, number>>> = {
  "unit3-hq": 0.216,
  "unit3-basecamp": 0.473,
  "unit3-dungeon": 0.327,
  "unit3-dungeon4": 0.977,
  "unit3-dungeon7-escape": 0.254,
  "unit3-dungeon9": 0.447,
  "unit3-boss12": 0.891,
  "unit3-boss3": 0.759,
  "unit3-boss3-white": 0.759, // cut from the same master → same trim, same level as before
  "unit3-ending-credit": 0.75,
  "unit3-epilogue": 1.161,
};

/**
 * Loop region [start, end] in seconds for looping tracks whose master has silence around the music
 * (the file itself is untouched). Playback starts at `start`; on reaching `end` it jumps back to `start`.
 *   unit3-dungeon.wav: 1.43 s of digital silence before the first note → start 1.40 s; the reverb tail is kept
 *   until it falls below -60 dBFS (118.2 s; the file runs to 119.6 s) → end 118.2 s.
 */
export const BGM_LOOP_REGIONS: Readonly<Partial<Record<BgmTrackId, readonly [number, number]>>> = {
  // intro-adventureacademy.wav (작전본부): 1.95 s of digital silence before the first note, and from ≈ 98 s a sparse
  // outro at ≈ -23 LUFS — with the loudness trim that is ≈ -44 LUFS in game, i.e. about 22 s of the 120 s loop that
  // sound like no BGM at all. The loop now starts at the first note and wraps after the last chord's decay (99.0 s).
  "unit3-hq": [1.9, 99.0],
  "unit3-dungeon": [1.4, 118.2],
  // Dungeon7_Escape_BGM: 1.18 s of silence before the first note (file 119.74 s)
  "unit3-dungeon7-escape": [1.15, 119.7],
  // Dungeon9_BGM: 0.85 s of silence before the first note (file 119.8 s)
  "unit3-dungeon9": [0.82, 119.7],
  // Phase 11 (silence measured at -60 dBFS): Boss_Phase1and2 0.67 s lead-in, tail silent from 118.0 s
  "unit3-boss12": [0.64, 118.0],
  // Boss_Phase3: 1.24 s lead-in, file 120.77 s (the screen switches the region for the white space / 소망의 빛)
  "unit3-boss3": [1.2, 120.0],
  "unit3-ending-credit": [1.7, 120.2],
  "unit3-epilogue": [1.7, 120.4],
};

/** Phase 11: per-playback loop region (set by playBgm({ loopRegion }) / setBgmLoopRegion) */
const loopOverride = new WeakMap<HTMLAudioElement, readonly [number, number]>();

/** When another track replaces one of these, the outgoing track fades out over this many ms instead of cutting. */
const BGM_RELEASE_MS: Readonly<Partial<Record<BgmTrackId, number>>> = {
  "unit3-hq": 1000,
  "unit3-basecamp": 1000,
  "unit3-dungeon": 1000,
};

export function effectiveBgmVolume(id: BgmTrackId, volume = 0.42): number {
  return Math.max(0, Math.min(1, volume * (BGM_LOUDNESS_TRIM[id] ?? 1)));
}

/**
 * Phase 11 hotfix 4: tracks whose loop must be sample-accurate. An HTMLAudioElement loop (native `loop` or the
 * timeupdate jump used for BGM_LOOP_REGIONS, ≈ 250 ms late) leaves an audible gap / musical jump, so these play
 * from a decoded AudioBuffer (AudioBufferSourceNode.loop) behind a small element-like adapter. Without Web Audio
 * (or if decoding fails) the adapter falls back to a normal looping <audio>.
 */
const SEAMLESS_LOOP_TRACKS: ReadonlySet<BgmTrackId> = new Set<BgmTrackId>(["unit3-boss3-white"]);

let seamlessContext: AudioContext | null = null;
const seamlessBuffers = new Map<string, Promise<AudioBuffer>>();
function getSeamlessContext(): AudioContext | null {
  if (seamlessContext) return seamlessContext;
  const Ctor = typeof window !== "undefined"
    ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
    : undefined;
  if (!Ctor) return null;
  try { seamlessContext = new Ctor(); } catch { seamlessContext = null; }
  return seamlessContext;
}

/** The subset of HTMLAudioElement this module uses, backed by a looping AudioBufferSourceNode. */
class SeamlessLoopAudio {
  readonly src: string;
  preload = "auto";
  loop = true;
  onended: (() => void) | null = null;
  ontimeupdate: (() => void) | null = null;
  onloadedmetadata: (() => void) | null = null;
  private readonly ctx: AudioContext;
  private readonly gain: GainNode;
  private buffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;
  private fallback: HTMLAudioElement | null = null;
  private wantPlay = false;
  private startedAt = 0;
  private offset = 0;
  private level = 0;

  constructor(url: string, ctx: AudioContext) {
    this.src = url;
    this.ctx = ctx;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.level = 0;
    this.gain.connect(ctx.destination);
    let pending = seamlessBuffers.get(url);
    if (!pending) {
      pending = fetch(url).then((response) => response.arrayBuffer()).then((data) => ctx.decodeAudioData(data));
      seamlessBuffers.set(url, pending);
    }
    pending.then((buffer) => {
      this.buffer = buffer;
      this.onloadedmetadata?.();
      if (this.wantPlay) this.startSource();
    }).catch(() => {
      seamlessBuffers.delete(url);
      const audio = new Audio(url);
      audio.loop = true;
      audio.volume = this.level;
      this.fallback = audio;
      if (this.wantPlay) void audio.play().catch(() => undefined);
    });
  }

  get readyState(): number { return this.buffer || this.fallback ? 4 : 0; }
  get paused(): boolean { return this.fallback ? this.fallback.paused : !this.source; }
  get volume(): number { return this.level; }
  set volume(value: number) {
    this.level = Math.max(0, Math.min(1, value));
    if (this.fallback) { this.fallback.volume = this.level; return; }
    // short smoothing so the 40 ms ramp steps of rampVolume never zipper
    this.gain.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.015);
  }
  get currentTime(): number {
    if (this.fallback) return this.fallback.currentTime;
    const duration = this.buffer?.duration ?? 0;
    if (!this.source || duration <= 0) return this.offset;
    return (this.offset + this.ctx.currentTime - this.startedAt) % duration;
  }
  set currentTime(value: number) {
    if (this.fallback) { this.fallback.currentTime = value; return; }
    const playing = Boolean(this.source);
    this.stopSource();
    this.offset = Math.max(0, value);
    if (playing) this.startSource();
  }
  play(): Promise<void> {
    this.wantPlay = true;
    if (this.fallback) return this.fallback.play();
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
    if (this.buffer && !this.source) this.startSource();
    return Promise.resolve();
  }
  pause(): void {
    this.wantPlay = false;
    if (this.fallback) { this.fallback.pause(); return; }
    if (this.source) this.offset = this.currentTime;
    this.stopSource();
  }
  private startSource(): void {
    if (!this.buffer || this.source) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = true; // sample-accurate: the end of the buffer runs straight into its start
    source.connect(this.gain);
    const offset = this.offset % this.buffer.duration;
    this.startedAt = this.ctx.currentTime - offset;
    this.offset = 0;
    source.start(0, offset);
    this.source = source;
  }
  private stopSource(): void {
    if (!this.source) return;
    try { this.source.stop(); } catch { /* already stopped */ }
    this.source.disconnect();
    this.source = null;
  }
}

function createBgmAudio(id: BgmTrackId, url: string): HTMLAudioElement {
  const ctx = SEAMLESS_LOOP_TRACKS.has(id) ? getSeamlessContext() : null;
  return ctx ? (new SeamlessLoopAudio(url, ctx) as unknown as HTMLAudioElement) : new Audio(url);
}

type ActiveBgm = {
  id: BgmTrackId;
  audio: HTMLAudioElement;
  restartDelayMs: number;
  restartDelayRangeMs?: readonly [number, number];
  exclusive: boolean;
  restartTimer: number | null;
  rampTimer: number | null;
  targetVolume: number;
  /** true while fadeOutBgm() ramps this entry to silence (it will be disposed at the end). */
  fadingOut: boolean;
};

let activeBgm: ActiveBgm | null = null;
/** Replaced tracks that are still releasing (fading out). Never more than a short tail; stopBgm() kills them. */
const releasing = new Set<ActiveBgm>();
let gestureListenersInstalled = false;

function tryPlayActive(): void {
  if (!activeBgm || !activeBgm.audio.paused) return;
  void activeBgm.audio.play().catch(() => undefined);
}

function installGestureRetry(): void {
  if (gestureListenersInstalled || typeof document === "undefined") return;
  gestureListenersInstalled = true;
  const retry = () => tryPlayActive();
  // A blocked play() (autoplay policy) is retried on the next user activation. For touch input the activation events
  // are pointerup / touchend / click — a touch pointerdown is not one, so tablets never retried. Listen to all of them
  // (tryPlayActive is a no-op while the track plays) and also when the tab comes back to the foreground.
  for (const type of ["pointerdown", "pointerup", "touchend", "click"]) document.addEventListener(type, retry, { passive: true, capture: true });
  document.addEventListener("keydown", retry, { capture: true });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") retry(); });
}

function disposeEntry(entry: ActiveBgm): void {
  if (entry.restartTimer !== null) window.clearTimeout(entry.restartTimer);
  if (entry.rampTimer !== null) window.clearInterval(entry.rampTimer);
  entry.restartTimer = null;
  entry.rampTimer = null;
  entry.audio.onended = null;
  entry.audio.ontimeupdate = null;
  entry.audio.onloadedmetadata = null;
  entry.audio.pause();
  entry.audio.currentTime = 0;
  releasing.delete(entry);
}

function disposeReleasing(): void {
  for (const entry of [...releasing]) disposeEntry(entry);
}

/** Drops the active track: cut, or — for tracks with a release time — a short fade-out tail. */
function disposeActive(allowRelease = false): void {
  const entry = activeBgm;
  if (!entry) return;
  activeBgm = null;
  const releaseMs = allowRelease ? BGM_RELEASE_MS[entry.id] ?? 0 : 0;
  if (releaseMs > 0 && !entry.audio.paused) {
    if (entry.restartTimer !== null) window.clearTimeout(entry.restartTimer);
    entry.restartTimer = null;
    entry.audio.onended = null;
    releasing.add(entry);
    rampVolume(entry, 0, releaseMs, () => disposeEntry(entry));
    return;
  }
  disposeEntry(entry);
}

export function playBgm(
  id: BgmTrackId,
  url = BGM_URLS[id],
  options: BgmOptions = {},
): void {
  if (typeof Audio === "undefined") return;
  if (activeBgm?.exclusive && activeBgm.id !== id) return;
  if (activeBgm?.id === id) {
    // Requested again while it fades out (e.g. re-entering a scene mid-fade): keep the same element and bring it back.
    if (activeBgm.fadingOut) {
      activeBgm.fadingOut = false;
      rampVolume(activeBgm, activeBgm.targetVolume, Math.max(300, options.fadeInMs ?? 600));
    }
    tryPlayActive();
    return;
  }

  disposeActive(true);
  const audio = createBgmAudio(id, url);
  const restartDelayMs = Math.max(0, options.restartDelayMs ?? 0);
  const restartDelayRangeMs = options.restartDelayRangeMs;
  audio.preload = "auto";
  const targetVolume = effectiveBgmVolume(id, options.volume ?? 0.42);
  audio.volume = options.fadeInMs ? 0 : targetVolume;
  audio.loop = Boolean(options.loop) && restartDelayMs === 0;
  activeBgm = { id, audio, restartDelayMs, restartDelayRangeMs, exclusive: Boolean(options.exclusive), restartTimer: null, rampTimer: null, targetVolume, fadingOut: false };
  if (options.fadeInMs) rampVolume(activeBgm, targetVolume, options.fadeInMs);

  if (options.loopRegion) loopOverride.set(audio, options.loopRegion);
  const loopRegion = audio.loop ? (options.loopRegion ?? BGM_LOOP_REGIONS[id]) : undefined;
  if (options.startAt !== undefined && !loopRegion) {
    const toAt = () => { audio.currentTime = options.startAt!; };
    if (audio.readyState >= 1) toAt(); else audio.onloadedmetadata = toAt;
  }
  if (loopRegion) {
    const region = () => loopOverride.get(audio) ?? loopRegion;
    const toStart = () => {
      const [loopStart] = region();
      if (options.startAt !== undefined) audio.currentTime = options.startAt;
      else if (audio.currentTime < loopStart - 0.05) audio.currentTime = loopStart;
    };
    if (audio.readyState >= 1) toStart(); else audio.onloadedmetadata = toStart;
    audio.ontimeupdate = () => {
      const [loopStart, loopEnd] = region();
      if (audio.currentTime >= loopEnd || audio.currentTime < loopStart - 0.05) audio.currentTime = loopStart;
    };
  }

  if (restartDelayMs > 0 || restartDelayRangeMs) {
    audio.onended = () => {
      if (!activeBgm || activeBgm.audio !== audio) return;
      const [minimum, maximum] = restartDelayRangeMs ?? [restartDelayMs, restartDelayMs];
      const delay = Math.max(0, minimum) + Math.random() * Math.max(0, maximum - minimum);
      if (activeBgm.restartTimer !== null) window.clearTimeout(activeBgm.restartTimer);
      activeBgm.restartTimer = window.setTimeout(() => {
        if (!activeBgm || activeBgm.audio !== audio) return;
        activeBgm.restartTimer = null;
        audio.currentTime = 0;
        void audio.play().catch(() => undefined);
      }, delay);
    };
  }

  installGestureRetry();
  void audio.play().catch(() => undefined);
}

function rampVolume(entry: ActiveBgm, to: number, durationMs: number, onDone?: () => void): void {
  if (entry.rampTimer !== null) window.clearInterval(entry.rampTimer);
  const from = entry.audio.volume;
  const startedAt = performance.now();
  entry.rampTimer = window.setInterval(() => {
    const progress = Math.min(1, (performance.now() - startedAt) / Math.max(1, durationMs));
    entry.audio.volume = Math.max(0, Math.min(1, from + (to - from) * progress));
    if (progress >= 1) {
      if (entry.rampTimer !== null) window.clearInterval(entry.rampTimer);
      entry.rampTimer = null;
      onDone?.();
    }
  }, 40);
}

/** Fade the active BGM out and stop it. Resolves when it is silent (or immediately when nothing plays). */
export function fadeOutBgm(durationMs: number, id?: BgmTrackId): Promise<void> {
  const entry = activeBgm;
  if (!entry || (id && entry.id !== id)) return Promise.resolve();
  entry.fadingOut = true;
  return new Promise((resolve) => {
    rampVolume(entry, 0, durationMs, () => {
      if (activeBgm === entry && entry.fadingOut) disposeActive();
      resolve();
    });
  });
}

/**
 * Temporarily lowers the active track to `factor` x its target volume (e.g. under an important effect).
 * It keeps playing; the next fadeOutBgm() / track change takes it from there.
 */
export function duckBgm(factor: number, durationMs: number, id?: BgmTrackId): void {
  const entry = activeBgm;
  if (!entry || entry.fadingOut || (id && entry.id !== id)) return;
  rampVolume(entry, Math.max(0, Math.min(1, entry.targetVolume * factor)), durationMs);
}

/** Lower the active BGM, then start `id` with a fade-in (one track at a time, never overlapping twice). */
export function crossfadeBgm(id: BgmTrackId, fadeOutMs: number, options: BgmOptions = {}): Promise<void> {
  if (activeBgm?.id === id) return Promise.resolve();
  return fadeOutBgm(fadeOutMs).then(() => playBgm(id, undefined, options));
}

/**
 * Phase 5: ramps the active track to `factor` × its own target volume (one Audio element; position untouched).
 * Unlike duckBgm it may also go above a lowered level again (factor 1 = the track's full scene volume).
 */
export function setBgmLevel(factor: number, durationMs: number, id?: BgmTrackId): void {
  const entry = activeBgm;
  if (!entry || entry.fadingOut || (id && entry.id !== id)) return;
  rampVolume(entry, Math.max(0, Math.min(1, entry.targetVolume * factor)), durationMs);
}

/**
 * Phase 11 hotfix 3: changes the scene volume of the playing track `id` (same element, no restart) and ramps
 * to it. Later setBgmLevel factors are relative to this new volume. Capped at 1 (the element's own limit).
 */
export function setBgmBaseVolume(id: BgmTrackId, volume: number, durationMs: number): void {
  const entry = activeBgm;
  if (!entry || entry.fadingOut || entry.id !== id) return;
  entry.targetVolume = effectiveBgmVolume(id, volume);
  rampVolume(entry, entry.targetVolume, durationMs);
}

export function stopBgm(id?: BgmTrackId): void {
  if (!id) disposeReleasing();
  if (!activeBgm || (id && activeBgm.id !== id)) return;
  disposeActive();
}

/**
 * Phase 11: changes the loop region of the playing track `id` (position untouched unless `jumpTo` is given).
 * The white space loops 0–13 s of the phase-3 theme; 소망의 빛 jumps it to 50 s and widens the loop to the file.
 */
export function setBgmLoopRegion(id: BgmTrackId, region: readonly [number, number], jumpTo?: number): void {
  const entry = activeBgm;
  if (!entry || entry.id !== id) return;
  loopOverride.set(entry.audio, region);
  if (jumpTo !== undefined) entry.audio.currentTime = jumpTo;
}

export function getActiveBgmId(): BgmTrackId | null {
  return activeBgm?.id ?? null;
}

export type BgmDebugState = {
  id: BgmTrackId | null;
  src: string | null;
  paused: boolean | null;
  loop: boolean | null;
  volume: number | null;
  targetVolume: number | null;
  currentTime: number | null;
  fadingOut: boolean;
  releasing: { id: BgmTrackId; volume: number; paused: boolean }[];
};

/** Read-only snapshot of the BGM manager (used by the browser regression scripts). */
export function getBgmDebugState(): BgmDebugState {
  const entry = activeBgm;
  return {
    id: entry?.id ?? null,
    src: entry?.audio.src ?? null,
    paused: entry ? entry.audio.paused : null,
    loop: entry ? entry.audio.loop : null,
    volume: entry ? entry.audio.volume : null,
    targetVolume: entry?.targetVolume ?? null,
    currentTime: entry ? entry.audio.currentTime : null,
    fadingOut: entry?.fadingOut ?? false,
    releasing: [...releasing].map((item) => ({ id: item.id, volume: item.audio.volume, paused: item.audio.paused })),
  };
}

if (typeof window !== "undefined") {
  (window as unknown as { __aaBgmDebug?: () => BgmDebugState }).__aaBgmDebug = getBgmDebugState;
}
