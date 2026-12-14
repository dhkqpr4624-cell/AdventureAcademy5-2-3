/**
 * Phase 10 · Floor 9 start room: "the camera looks up at the sky for ~2 s and comes back" (input locked by the
 * story). DungeonScreen registers the handler (it owns the camera); the story cue calls request(); every story end
 * (played or skipped) and the dungeon unmount call restore(), which puts the camera back at once and stops the
 * animation — so a skip never leaves the camera tilted.
 */
type SkyLookHandler = { start: (durationMs: number, rampMs: number) => void; restore: () => void };
let handler: SkyLookHandler | null = null;
export function registerUnit3Floor9SkyLook(next: SkyLookHandler | null): void { handler = next; }
export function requestUnit3Floor9SkyLook(durationMs: number, rampMs: number): void { handler?.start(durationMs, rampMs); }
export function restoreUnit3Floor9SkyLook(): void { handler?.restore(); }
