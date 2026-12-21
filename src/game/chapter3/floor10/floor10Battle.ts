import { BASE_PLAYER_MAX_HP } from "../../balance/floorBalance";
import { FLOOR10_CONFIG, phaseKey, type Floor10Phase } from "./floor10Config";

/**
 * Phase 11 · the Floor 10 battle rules — pure functions only (no timers, no React), so the screen, the checks and
 * the balance simulation run the very same code.
 *
 * Hotfix 2 — one question = one TURN, in this order (the screen plays each step and calls the matching function once):
 *   correct: playerAttack (weapon, 50) → allyAttack (random companion, 50) → barrier + DIRECTION CHOICE (left / up /
 *            right; the attack's direction + kind were fixed before the choice) → bossAttack → resolveFloor10Defense
 *            (block / partial / direct) → survival check → next.
 *   wrong:   bossAttack straight at the player (no barrier, no choice; `damage.wrong`) → survival check → allyAttack
 *            (boosted, 100: the player's share included, ONE attack) → next. No second boss attack.
 * Damage to the boss is applied ONCE per step (`applyBossDamage` refuses a step id it has already applied), the same
 * for the player (`applyPlayerDamage`). Companions have no HP. No damage depends on time or on the player's record.
 */
export type AllyId = "aron" | "kaiden" | "luna" | "kapp" | "theo" | "deneb";
export const FLOOR10_ALLIES: readonly AllyId[] = ["aron", "kaiden", "luna", "kapp", "theo", "deneb"];
export type BossAttackKind = "claw" | "debris" | "beam";
export type GuardDirection = "left" | "up" | "right";
export const FLOOR10_DIRECTIONS: readonly GuardDirection[] = ["left", "up", "right"];
/** block: normal attack guessed · partial: heavy attack guessed · direct: wrong guess · unguarded: wrong answer */
export type DefenseResult = "block" | "partial" | "direct" | "unguarded";

export type Floor10BattleState = {
  phase: Floor10Phase;
  /** questions fully resolved in the current phase */
  answeredInPhase: number;
  /** questions fully resolved in the whole battle */
  answeredTotal: number;
  correctTotal: number;
  bossHp: number;
  bossMaxHp: number;
  hp: number;
  /** the equipped max HP (heals / revives cap here) */
  maxHp: number;
  /** BASE max HP (kept for reference; hotfix 2 damage is absolute) */
  baseMaxHp: number;
  revivesUsed: number;
  lastReviveAlly: AllyId | null;
  /** step ids already applied (duplicate protection) */
  applied: readonly string[];
  /** event keys already fired this attempt */
  firedEvents: readonly string[];
  /** set when the player fell with no revive left */
  gameOver: boolean;
  /** true after P3's last question (the final attack is next; enemy damage is over for good) */
  enemyDamageOver: boolean;
  /** alternate the claw side (mirrors the claw + its VFX + the hit position) */
  clawSide: "left" | "right";
};

export type BossAttackPlan = {
  kind: BossAttackKind;
  side: "left" | "right";
  /** where the attack comes from — fixed before the player chooses */
  direction: GuardDirection;
  heavy: boolean;
};
export type TurnPlan = {
  turnId: string;
  correct: boolean;
  /** correct only: the weapon hit */
  playerAttack: number;
  ally: AllyId;
  allyDamage: number;
  boosted: boolean;
  attack: BossAttackPlan;
};

export type Random = () => number;

export function createFloor10Battle(input: { hp: number; maxHp: number; baseMaxHp?: number; phase?: Floor10Phase; revivesUsed?: number }): Floor10BattleState {
  const phase = input.phase ?? 1;
  const bossMaxHp = FLOOR10_CONFIG.bossHp[phaseKey(phase)];
  return {
    phase, answeredInPhase: 0, answeredTotal: 0, correctTotal: 0, bossHp: bossMaxHp, bossMaxHp,
    hp: Math.max(1, Math.min(input.maxHp, Math.round(input.hp))), maxHp: input.maxHp, baseMaxHp: input.baseMaxHp ?? BASE_PLAYER_MAX_HP,
    revivesUsed: input.revivesUsed ?? 0, lastReviveAlly: null, applied: [], firedEvents: [], gameOver: false,
    enemyDamageOver: false, clawSide: "right",
  };
}

export const questionsInPhase = (phase: Floor10Phase) => FLOOR10_CONFIG.questions[phaseKey(phase)];
export const isPhaseFinished = (state: Floor10BattleState) => state.answeredInPhase >= questionsInPhase(state.phase);

/** the attacks a phase may use (P1 claw only; P2 + falling debris; P3 + the eye beam) */
export function bossAttacksForPhase(phase: Floor10Phase): readonly BossAttackKind[] {
  return phase === 1 ? ["claw"] : phase === 2 ? ["claw", "debris"] : ["claw", "debris", "beam"];
}

const pick = <T,>(list: readonly T[], random: Random): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

/** Plans the whole turn of the NEXT question (no state change): the attack's direction + kind are decided here. */
export function planFloor10Turn(state: Floor10BattleState, correct: boolean, random: Random = Math.random): TurnPlan {
  const kind = pick(bossAttacksForPhase(state.phase), random);
  const direction = pick(FLOOR10_DIRECTIONS, random);
  const heavy = random() < FLOOR10_CONFIG.heavyChance[phaseKey(state.phase)];
  return {
    turnId: `p${state.phase}-q${state.answeredInPhase + 1}`,
    correct,
    playerAttack: correct ? FLOOR10_CONFIG.correct.playerAttack : 0,
    ally: pick(FLOOR10_ALLIES, random),
    allyDamage: correct ? FLOOR10_CONFIG.correct.allyAttack : FLOOR10_CONFIG.wrong.allyBoostedAttack,
    boosted: !correct,
    attack: { kind, side: kind === "claw" ? state.clawSide : "right", direction, heavy },
  };
}

/**
 * The defence result of a planned attack. `chosen` = the player's direction (correct answers only; null for a
 * wrong answer). The plan is never changed by the choice.
 */
export function resolveFloor10Defense(phase: Floor10Phase, plan: TurnPlan, chosen: GuardDirection | null): { result: DefenseResult; damage: number } {
  const d = FLOOR10_CONFIG.damage[phaseKey(phase)];
  if (!plan.correct || chosen === null) return { result: "unguarded", damage: d.wrong };
  const full = plan.attack.heavy ? d.heavy : d.normal;
  if (chosen !== plan.attack.direction) return { result: "direct", damage: full };
  if (!plan.attack.heavy) return { result: "block", damage: 0 };
  return { result: "partial", damage: Math.max(1, Math.round(d.heavy * FLOOR10_CONFIG.defense.partialShare)) };
}

/** Damage to the boss for one step (idempotent per stepId). P3 never goes below the minimum the final attack needs. */
export function applyBossDamage(state: Floor10BattleState, stepId: string, amount: number): Floor10BattleState {
  if (state.applied.includes(stepId) || amount <= 0) return state;
  const floor = state.phase === 3 ? FLOOR10_CONFIG.p3MinRemainingHp : 0;
  return { ...state, bossHp: Math.max(floor, state.bossHp - amount), applied: [...state.applied, stepId] };
}

/** Damage to the player for one step (idempotent per stepId). After P3's last question no enemy damage exists. */
export function applyPlayerDamage(state: Floor10BattleState, stepId: string, amount: number): Floor10BattleState {
  if (state.applied.includes(stepId) || amount <= 0 || state.enemyDamageOver || state.gameOver) return state;
  return { ...state, hp: Math.max(0, state.hp - amount), applied: [...state.applied, stepId] };
}

export type SurvivalCheck = "alive" | "revive" | "gameOver";
export function checkFloor10Survival(state: Floor10BattleState): SurvivalCheck {
  if (state.hp > 0) return "alive";
  return state.revivesUsed < FLOOR10_CONFIG.revives.max ? "revive" : "gameOver";
}

/** A revive (only when checkFloor10Survival says so): 50 % of the equipped max HP; never the same voice twice. */
export function reviveFloor10(state: Floor10BattleState, random: Random = Math.random): { state: Floor10BattleState; ally: AllyId } {
  if (checkFloor10Survival(state) !== "revive") throw new Error("[floor10] revive not allowed");
  const choices = FLOOR10_ALLIES.filter((ally) => ally !== state.lastReviveAlly);
  const ally = pick(choices, random);
  return {
    ally,
    state: { ...state, hp: Math.max(1, Math.round(state.maxHp * FLOOR10_CONFIG.revives.hpShare)), revivesUsed: state.revivesUsed + 1, lastReviveAlly: ally },
  };
}
export const markFloor10GameOver = (state: Floor10BattleState): Floor10BattleState => ({ ...state, gameOver: true });

/** A potion between questions (never during a turn); capped at the equipped max HP. */
export function healFloor10(state: Floor10BattleState, amount: number): Floor10BattleState {
  if (state.gameOver || amount <= 0) return state;
  return { ...state, hp: Math.min(state.maxHp, state.hp + amount) };
}

/** The turn is over (after the survival check): counts it, alternates the claw side. */
export function finishFloor10Turn(state: Floor10BattleState, plan: TurnPlan): Floor10BattleState {
  if (state.applied.includes(`${plan.turnId}:done`)) return state;
  const answeredInPhase = state.answeredInPhase + 1;
  const lastOfBattle = state.phase === 3 && answeredInPhase >= questionsInPhase(3);
  return {
    ...state,
    answeredInPhase,
    answeredTotal: state.answeredTotal + 1,
    correctTotal: state.correctTotal + (plan.correct ? 1 : 0),
    clawSide: plan.attack.kind === "claw" ? (state.clawSide === "right" ? "left" : "right") : state.clawSide,
    enemyDamageOver: lastOfBattle || state.enemyDamageOver,
    applied: [...state.applied, `${plan.turnId}:done`],
  };
}

/** Next phase (HP, potions and revives carry over; the boss bar starts full again). */
export function startFloor10Phase(state: Floor10BattleState, phase: Floor10Phase): Floor10BattleState {
  const bossMaxHp = FLOOR10_CONFIG.bossHp[phaseKey(phase)];
  return { ...state, phase, answeredInPhase: 0, bossHp: bossMaxHp, bossMaxHp, applied: [] };
}

/** The event due right now (after the current count), or null; each fires once per attempt. */
export function dueFloor10Event(state: Floor10BattleState): string | null {
  const counts = FLOOR10_CONFIG.events[phaseKey(state.phase)];
  if (!(counts as readonly number[]).includes(state.answeredInPhase)) return null;
  const key = `p${state.phase}-${state.answeredInPhase}`;
  return state.firedEvents.includes(key) ? null : key;
}
export const markFloor10Event = (state: Floor10BattleState, key: string): Floor10BattleState =>
  state.firedEvents.includes(key) ? state : { ...state, firedEvents: [...state.firedEvents, key] };

/* ------------------------------------------------------------------ endings */
export type Floor10Ending = "A" | "B" | "C" | "D";
export const FLOOR10_ENDING_TITLES: Record<Floor10Ending, string> = {
  A: "고요해진 시간", B: "이름을 부르는 빛", C: "다시 이어진 이름", D: "이어지는 우리의 날들",
};
/** 0–44 A · 45–71 B · 72–89 C · 90 D (thresholds in FLOOR10_CONFIG.endings) */
export function floor10EndingForHope(score: number): Floor10Ending {
  const s = Math.max(0, Math.floor(Number.isFinite(score) ? score : 0));
  const { bMin, cMin, dMin } = FLOOR10_CONFIG.endings;
  return s >= dMin ? "D" : s >= cMin ? "C" : s >= bMin ? "B" : "A";
}

/* ------------------------------------------------------------------ balance simulation (checks + report) */
export type BalanceResult = {
  accuracy: number; runs: number; small: number; medium: number;
  clearRate: number; noReviveClearRate: number; avgRevives: number;
  avgSmallUsed: number; avgMediumUsed: number; avgPhaseDamage: [number, number, number];
};

/** mulberry32 — deterministic random for the checks */
export function seededRandom(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Plays whole battles with the real rules (planFloor10Turn / resolveFloor10Defense / revive):
 * answers are correct with probability `accuracy`; the guarded direction is a uniform random guess (no hint);
 * potions between questions: whenever HP ≤ `potionBelow`, a medium one if ≥ 35 HP is missing, else a small one
 * (else a medium one) while any is left. Only for the checks / the report — never used by the game.
 */
export function simulateFloor10Balance(opts: { accuracy: number; maxHp: number; small: number; medium: number; potionBelow?: number; runs?: number; seed?: number }): BalanceResult {
  const runs = opts.runs ?? 4000;
  const random = seededRandom(opts.seed ?? 7);
  const below = opts.potionBelow ?? 28;
  let clears = 0; let noRevive = 0; let revives = 0; let smallUsed = 0; let mediumUsed = 0;
  const phaseDamage: [number, number, number] = [0, 0, 0];
  for (let run = 0; run < runs; run += 1) {
    let s = createFloor10Battle({ hp: opts.maxHp, maxHp: opts.maxHp });
    let small = opts.small; let medium = opts.medium;
    const survive = (): boolean => {
      const check = checkFloor10Survival(s);
      if (check === "revive") { s = reviveFloor10(s, random).state; revives += 1; return true; }
      if (check === "gameOver") { s = markFloor10GameOver(s); return false; }
      return true;
    };
    outer: for (const phase of [1, 2, 3] as const) {
      if (phase !== 1) s = startFloor10Phase(s, phase);
      while (!isPhaseFinished(s)) {
        while (s.hp <= below && s.hp < s.maxHp) {
          const missing = s.maxHp - s.hp;
          if (medium > 0 && (missing >= 35 || small === 0)) { s = healFloor10(s, 35); medium -= 1; mediumUsed += 1; }
          else if (small > 0) { s = healFloor10(s, 20); small -= 1; smallUsed += 1; }
          else break;
        }
        const plan = planFloor10Turn(s, random() < opts.accuracy, random);
        const chosen = plan.correct ? FLOOR10_DIRECTIONS[Math.floor(random() * 3)] : null;
        const hit = resolveFloor10Defense(phase, plan, chosen);
        const before = s.hp;
        if (plan.correct) {
          s = applyBossDamage(s, `${plan.turnId}:player`, plan.playerAttack);
          s = applyBossDamage(s, `${plan.turnId}:ally`, plan.allyDamage);
          s = applyPlayerDamage(s, `${plan.turnId}:boss`, hit.damage);
          phaseDamage[phase - 1] += before - s.hp;
          if (!survive()) break outer;
        } else {
          s = applyPlayerDamage(s, `${plan.turnId}:boss`, hit.damage);
          phaseDamage[phase - 1] += before - s.hp;
          if (!survive()) break outer;
          s = applyBossDamage(s, `${plan.turnId}:ally`, plan.allyDamage);
        }
        s = finishFloor10Turn(s, plan);
      }
    }
    if (!s.gameOver) { clears += 1; if (s.revivesUsed === 0) noRevive += 1; }
  }
  return {
    accuracy: opts.accuracy, runs, small: opts.small, medium: opts.medium,
    clearRate: clears / runs, noReviveClearRate: noRevive / runs, avgRevives: revives / runs,
    avgSmallUsed: smallUsed / runs, avgMediumUsed: mediumUsed / runs,
    avgPhaseDamage: phaseDamage.map((v) => v / runs) as [number, number, number],
  };
}

/* ------------------------------------------------------------------ final attack (pure stepper) */
export type FinalAttackInput = { holding: boolean; taps: number };
/**
 * One step of the final attack's progress (0…1). Input-driven (hold / taps), never faster than
 * `minSeconds` overall, plus a slow idle fill so it can never stall (no failure, no time limit). The 소망 score
 * does not change the speed: every score finishes the same way (the gauge only shows it).
 */
export function advanceFinalAttack(progress: number, elapsedSeconds: number, dtSeconds: number, input: FinalAttackInput): number {
  const cfg = FLOOR10_CONFIG.finalAttack;
  const target = cfg.minSeconds + 0.5;
  const rate = (input.holding ? cfg.holdRate : 0) + cfg.idleRate;
  const next = progress + (rate * dtSeconds) / target + (input.taps * cfg.tapSeconds) / target;
  return Math.min(next, elapsedSeconds / cfg.minSeconds, 1);
}
/** seconds until the final attack completes for an input pattern (simulation for the checks) */
export function finalAttackSeconds(pattern: (t: number) => FinalAttackInput, dt = 0.05, limit = 600): number {
  let p = 0; let t = 0;
  while (p < 1 && t < limit) { t += dt; p = advanceFinalAttack(p, t, dt, pattern(t)); }
  return t;
}
