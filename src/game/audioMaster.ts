/**
 * Final release hotfix · one global mute for every sound of the game (BGM, SFX, voices, ambient loops, procedural
 * Web Audio, and anything started after the toggle).
 *
 * The game plays sound two ways, both covered here without touching each player:
 *  - <audio> / Audio() elements (BGM, file SFX, one-shots): `muted` is set on every element that plays — volume and
 *    any running fade are untouched, so unmuting restores exactly the scene's level and nothing restarts;
 *  - Web Audio (seamless BGM loops, procedural SFX): every connection to a context's destination is routed through
 *    one master gain per context (0 when muted, 1 otherwise) — the graph keeps running, only the output is silent.
 *
 * The preference is stored on its own key (not in the save), so a new game never resets it, and survives reloads.
 */
export const AUDIO_PREFS_KEY = "adventure-academy-5-2-3:audio-prefs";

type Listener = (muted: boolean) => void;
let muted = readStoredMuted();
const listeners = new Set<Listener>();
const elements = new Set<WeakRef<HTMLMediaElement>>();
const knownElements = new WeakSet<HTMLMediaElement>();
let addedSincePrune = 0;
const masterGains = new WeakMap<BaseAudioContext, GainNode>();
const masterNodes = new WeakSet<AudioNode>();
const contexts = new Set<WeakRef<BaseAudioContext>>();
let installed = false;

function readStoredMuted(): boolean {
  try {
    const raw = globalThis.localStorage?.getItem(AUDIO_PREFS_KEY);
    if (!raw) return false;
    const value = JSON.parse(raw) as { muted?: unknown };
    return value?.muted === true;
  } catch {
    return false;
  }
}

export function isAudioMuted(): boolean {
  return muted;
}

export function onAudioMutedChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setAudioMuted(next: boolean): void {
  if (next === muted) return;
  muted = next;
  try { globalThis.localStorage?.setItem(AUDIO_PREFS_KEY, JSON.stringify({ muted })); } catch { /* storage unavailable: this session only */ }
  for (const ref of elements) {
    const element = ref.deref();
    if (element) element.muted = muted;
    else elements.delete(ref);
  }
  for (const ref of contexts) {
    const context = ref.deref();
    const gain = context && masterGains.get(context);
    if (context && gain) {
      try { gain.gain.setValueAtTime(muted ? 0 : 1, context.currentTime); } catch { gain.gain.value = muted ? 0 : 1; }
    } else if (!context) contexts.delete(ref);
  }
  listeners.forEach((listener) => listener(muted));
}

function masterFor(context: BaseAudioContext, connect: AudioNode["connect"]): GainNode {
  let gain = masterGains.get(context);
  if (!gain) {
    gain = context.createGain();
    gain.gain.value = muted ? 0 : 1;
    masterNodes.add(gain);
    (connect as (this: AudioNode, destination: AudioNode) => AudioNode).call(gain, context.destination);
    masterGains.set(context, gain);
    contexts.add(new WeakRef(context));
  }
  return gain;
}

/** Installs the two hooks once (call at start-up, before any sound plays). Safe without audio support. */
export function installAudioMaster(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  if (typeof HTMLMediaElement !== "undefined") {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function patchedPlay(this: HTMLMediaElement) {
      if (!knownElements.has(this)) {
        knownElements.add(this);
        elements.add(new WeakRef(this));
        // one-shot SFX create many short-lived elements: drop the collected ones now and then
        if ((addedSincePrune += 1) >= 64) { addedSincePrune = 0; for (const ref of elements) if (!ref.deref()) elements.delete(ref); }
      }
      this.muted = muted;
      return play.call(this);
    };
  }
  if (typeof AudioNode !== "undefined") {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function patchedConnect(this: AudioNode, destination: AudioNode | AudioParam, ...rest: number[]) {
      if (destination instanceof AudioDestinationNode && !masterNodes.has(this)) {
        return (connect as (...args: unknown[]) => AudioNode).call(this, masterFor(this.context, connect), ...rest);
      }
      return (connect as (...args: unknown[]) => AudioNode | void).call(this, destination, ...rest);
    } as AudioNode["connect"];
  }
}
