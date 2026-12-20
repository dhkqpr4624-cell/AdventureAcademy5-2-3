/**
 * Phase 11 · Unit 3 Floor 10 (최종 결전) — every tunable number of the final battle in one place.
 *
 * Nothing else in the code hard-codes these: the battle rules (floor10Battle.ts), the screen and the checks read
 * them from here. Percentages of HP are always of the BASE max HP (BASE_PLAYER_MAX_HP, without equipment), so a
 * stronger armour makes the fight easier (more HP) without making the boss hit harder.
 */
export const FLOOR10_CONFIG = {
  /** questions per phase — a phase ends after its count, whatever the number of correct answers */
  questions: { p1: 6, p2: 7, p3: 12 },
  /** boss HP per phase (example values from the request: 100 per question) */
  bossHp: { p1: 600, p2: 700, p3: 1200 },
  /** correct answer: the player's weapon (hit frame) + one random companion skill */
  correct: { playerAttack: 50, allyAttack: 50 },
  /** wrong answer: no player attack; one random companion makes a boosted attack (equal total per question) */
  wrong: { allyBoostedAttack: 100, /** separate hit on the player right after the wrong answer (of base max HP) */ selfHitPct: 0.06 },
  /**
   * Phase 3: the boss is never brought to 0 by the questions — at least this much stays for the final attack
   * (the HP bar is hidden before the final attack; the final kill is the 소망의 빛).
   */
  p3MinRemainingHp: 12,
  /** automatic defence against every boss counter (probabilities sum to 1) */
  defense: { block: 0.3, partial: 0.45, direct: 0.25, /** partial = this share of the direct damage */ partialShare: 0.4 },
  /** direct-hit damage of one boss counter, share of the base max HP */
  counterPct: { p1: 0.1, p2: 0.12, p3: 0.14 },
  /** revives per attempt (the 3rd fall is the game over); restores this share of the CURRENT (equipped) max HP */
  revives: { max: 2, hpShare: 0.5 },
  /**
   * Events fire after the question with this number (1-based, in the phase) has been fully resolved — answer,
   * attacks, the boss counter, the survival check and a revive if one was needed. 0 = at the phase start.
   */
  events: {
    p1: [0, 3, 6],
    p2: [3, 5, 7],
    p3: [0, 3, 6, 9, 12],
  },
  /** 소망 ending thresholds (score = the 소망 total snapshotted when Floor 10 was entered, 0…90) */
  endings: { bMin: 45, cMin: 72, dMin: 90 },
  /** the final attack: seconds of holding / tapping until the beam ends (independent of the 소망 score) */
  finalAttack: { minSeconds: 6, maxSeconds: 8, /** one tap adds this many seconds of progress */ tapSeconds: 0.55, /** holding fills at this rate (s per s) */ holdRate: 1.15, /** idle fill so it can never stall */ idleRate: 0.46 },
  /** BGM windows (seconds) */
  bgm: {
    phase12Loop: [0.64, 118.0] as const,
    /** white space: a very quiet 0–13 s loop of the phase-3 theme (the file has 1.24 s of silence first) */
    whiteSpaceLoop: [1.2, 13.0] as const,
    whiteSpaceLevel: 0.22,
    /** 소망의 빛: the theme jumps to 50 s with a fast fade-in, then the full 0–2:00 loop */
    phase3StartAt: 50,
    phase3Loop: [1.2, 120.0] as const,
  },
} as const;

/**
 * Phase 11 hotfix 1 · presentation timings (ms). One place for every wait of the battle / transitions; damage is
 * still applied on the VFX hit frames, so these change the pacing only (never the balance).
 */
export const FLOOR10_TIMING = {
  turn: {
    /** after the answer's explanation, before the weapon swing */
    beforePlayerAttack: 350,
    /** player attack finished → the companion's attack */
    playerToAlly: 1500,
    /** companion attack finished → the barrier (magic circle) starts */
    allyToBarrier: 450,
    /** barrier formed (start done, loop running) → the boss attack */
    barrierHold: 2500,
    /** after the impact: barrier holds / breaks, damage shown, VFX cleared */
    afterImpact: 1100,
    /** wrong answer: the self hit is shown before the companion attacks */
    afterWrongHit: 900,
  },
  /** the screen-shatter transition (s): crack grows, then its glow rises for 2 s, then the break */
  shatter: { freeze: 0.25, crackGrow: 0.9, glow: 2.0, breakDuration: 0.85 },
  /** the eye-beam cut: out (s), hold (s), back (s) */
  beamCut: { out: 0.15, hold: 1.5, back: 0.4 },
  /** subtitles without a voice file: shown for base + per-character ms */
  subtitle: { baseMs: 1500, perCharMs: 70 },
} as const;

export type Floor10Phase = 1 | 2 | 3;
export const phaseKey = (phase: Floor10Phase) => (`p${phase}` as const);
export const FLOOR10_TOTAL_QUESTIONS = FLOOR10_CONFIG.questions.p1 + FLOOR10_CONFIG.questions.p2 + FLOOR10_CONFIG.questions.p3;
