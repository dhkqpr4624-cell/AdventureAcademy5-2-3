import type { AllyId } from "./floor10Battle";

/**
 * Final release hotfix · Floor 10 Phase 3 checkpoint (persisted in the Unit 3 save).
 *
 * Written the moment Phase 3 begins (after the white space / 소망의 빛, played or skipped). While it exists:
 *   - a defeat with no revive left → 「다시 도전」 restarts at the beginning of Phase 3 with THIS state;
 *   - leaving, a refresh, a closed browser or a crash → entering Floor 10 again resumes at the beginning of Phase 3
 *     (Phase 1, Phase 2 and the white-space story are not played again).
 * It holds the state at checkpoint entry only (HP, revives used, potions, the attempt's 25 questions, 소망, equipment),
 * so a retry can never add potions, revives or questions. It is cleared by a successful clear and by a new game.
 * Phases 1–2 write nothing: a defeat or a reload there starts the boss battle from Phase 1 as before.
 */
export type Floor10Checkpoint = {
  version: 1;
  phase: 3;
  hp: number;
  maxHp: number;
  revivesUsed: number;
  lastReviveAlly: AllyId | null;
  answeredTotal: number;
  correctTotal: number;
  potions: { small: number; medium: number };
  /** the attempt's question list (ids, in order) — Phase 3 continues at index p1 + p2, nothing is asked twice */
  questionIds: string[];
  /** the 소망 total of the attempt (Floor 10 never adds 소망; the ending follows this value) */
  hope: number;
  equipped: { weaponSkin: string | null; armor: string | null };
};

const ALLIES = new Set(["aron", "kaiden", "luna", "kapp", "theo", "deneb"]);
const count = (value: unknown, max = 1e6) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? Math.floor(value) : null;

/** Validates a stored checkpoint; anything malformed or outdated is dropped (null) — never repaired by guessing. */
export function parseFloor10Checkpoint(value: unknown): Floor10Checkpoint | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (v.version !== 1 || v.phase !== 3) return null;
  const hp = count(v.hp), maxHp = count(v.maxHp), revivesUsed = count(v.revivesUsed, 99), hope = count(v.hope, 90);
  const answeredTotal = count(v.answeredTotal, 999), correctTotal = count(v.correctTotal, 999);
  const potions = v.potions as Record<string, unknown> | undefined;
  const small = count(potions?.small, 9999), medium = count(potions?.medium, 9999);
  const equipped = v.equipped as Record<string, unknown> | undefined;
  const ids = Array.isArray(v.questionIds) && v.questionIds.every((id) => typeof id === "string") ? (v.questionIds as string[]) : null;
  if (hp === null || !maxHp || hp < 1 || hp > maxHp || revivesUsed === null || hope === null || answeredTotal === null || correctTotal === null
    || small === null || medium === null || !ids || ids.length === 0 || new Set(ids).size !== ids.length) return null;
  const lastReviveAlly = typeof v.lastReviveAlly === "string" && ALLIES.has(v.lastReviveAlly) ? v.lastReviveAlly as AllyId : null;
  const slot = (key: string) => (typeof equipped?.[key] === "string" ? equipped[key] as string : null);
  return {
    version: 1, phase: 3, hp, maxHp, revivesUsed, lastReviveAlly, answeredTotal, correctTotal,
    potions: { small, medium }, questionIds: [...ids], hope, equipped: { weaponSkin: slot("weaponSkin"), armor: slot("armor") },
  };
}
