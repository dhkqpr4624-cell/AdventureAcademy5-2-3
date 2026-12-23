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
  wrong: { allyBoostedAttack: 100 },
  /**
   * Phase 3: the boss is never brought to 0 by the questions — at least this much stays for the final attack
   * (the HP bar is hidden before the final attack; the final kill is the 소망의 빛).
   */
  p3MinRemainingHp: 12,
  /**
   * Hotfix 2 · the boss attack + the direction defence (replaces the random automatic defence).
   * A CORRECT answer gives a defence: the player picks left / up / right while the barrier loops; the attack's
   * direction (uniform of the three) and kind (normal / heavy by `heavyChance`) are fixed BEFORE the choice opens.
   *   normal attack, right direction → full block (0) · heavy attack, right direction → partial (heavy × partialShare)
   *   wrong direction → the attack's full damage (normal or heavy).
   * A WRONG answer: no defence, the boss hits directly for `wrong` (higher than any guarded hit).
   * Absolute HP (the player has 50 base + armour; small potion +20, medium +35, revive = 50 % of max HP).
   * Tuned with simulateFloor10Balance — see the hotfix 2 report.
   */
  damage: {
    p1: { normal: 3, heavy: 7, wrong: 21 },
    p2: { normal: 3, heavy: 8, wrong: 26 },
    p3: { normal: 4, heavy: 9, wrong: 30 },
  },
  heavyChance: { p1: 0.25, p2: 0.3, p3: 0.3 },
  defense: { /** a guessed heavy attack still deals this share */ partialShare: 0.5 },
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
    /**
     * hotfix 3 · the boss battle BGM volume (before the per-track loudness trim), used from Screen Shatter on for
     * P1–2 and for P3 — one value, so both themes sit at the same level. Before the shatter (and in the white
     * space / 소망의 빛) the tracks keep their previous scene volume `sceneVolume`.
     */
    battleVolume: 0.75,
    sceneVolume: 0.42,
    /** ramp from the scene volume to the battle volume, started at the shatter */
    battleRampMs: 1200,
    phase12Loop: [0.64, 118.0] as const,
    /** white space (before hotfix 4): a very quiet 1.2–13 s loop of the phase-3 theme (the file has 1.24 s of silence first) */
    whiteSpaceLoop: [1.2, 13.0] as const,
    /**
     * hotfix 4: the white space plays this dedicated loop asset instead — 2.990–12.2635 s of the phase-3 theme
     * (6 bars), cross-faded 200 ms at the seam and looped sample-accurately (audioBgm SEAMLESS_LOOP_TRACKS)
     */
    whiteSpaceTrack: "unit3-boss3-white" as const,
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
  /** hotfix 2 · encounter / intro / rise / title */
  encounter: { lunaPauseMs: 1500 },
  intro: { riseMs: 1800, titleMs: 3300 },
  /** hotfix 2 · direction defence: how long the result row stays before the attack; the support caption */
  guard: { resultMs: 1250 },
  support: { markMs: 650, captionMs: 1800 },
  /** hotfix 2 · revive: line on screen, fade to black, black lifts slowly */
  revive: { eyesMs: 2300, toBlackMs: 1800, lightenMs: 3200 },
  /** hotfix 2 · phase 2 end / white space / the light (2 × the hotfix-1 times) */
  white: { p2EndWhiteMs: 3200, mapFadeMs: 2800, partyDelayMs: 2000, manySouls: { zoomMs: 2400, exclaimMs: 1900, silenceMs: 1500, groups: 4, groupMs: 2600, settleMs: 2400 },
    trappedLightMs: 3000, lunaLineMs: 2600 },
  /** hotfix 2 · 소망의 빛: the playing BGM rises (gain only, capped) instead of an SFX */
  hopeSwell: { level: 0.62, ms: 4500 },
  /** hotfix 2 · ending names: soul fade-out, rise time, interval (s / ms) */
  names: { soulFadeMs: 1500, riseMs: 8000, firstGapMs: 2100, gapStartMs: 590, gapMinMs: 160 },
  /** hotfix 2 · the closing thank-you screen */
  thanks: { fadeMs: 1400, holdMs: 10000 },
} as const;

export type Floor10Phase = 1 | 2 | 3;
export const phaseKey = (phase: Floor10Phase) => (`p${phase}` as const);
export const FLOOR10_TOTAL_QUESTIONS = FLOOR10_CONFIG.questions.p1 + FLOOR10_CONFIG.questions.p2 + FLOOR10_CONFIG.questions.p3;
