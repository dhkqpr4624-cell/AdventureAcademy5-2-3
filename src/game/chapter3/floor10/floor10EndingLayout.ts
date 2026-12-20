/**
 * Phase 11 hotfix 1 · ending / credits / epilogue staging, one place per scene (logical 1920 × 1080 stage).
 * x = centre of the visible pixels, feetY = their bottom row, h = visible height. Facing: "L" / "R" use the
 * party's own side-view sprites (never mirrored when a directional image exists); "F" = the scene's front
 * standing PNG (commander / documents / travel outfits), used only while standing still.
 */
export type EndingActor = { x: number; feetY: number; h: number };

export const FLOOR10_ENDING_LAYOUT = {
  /** the Final event map (bright): the party in the middle, the souls on both sides */
  finalMap: {
    party: { deneb: 1180, kaiden: 1030, kapp: 880, luna: 730, aron: 580, theo: 430 } as Record<string, number>,
    partyH: 236, denebH: 250,
    soulsLeft: [70, 150, 230, 300], soulsRight: [1330, 1420, 1500, 1590, 1680, 1770, 1850],
    soulH: [228, 214, 236, 220, 230, 210, 232, 218, 226, 212, 234],
  },
  credits: {
    fadeIn: 800, fadeOut: 800, gap: 300, titleMs: 4000, illustEveryMs: 5200, protagonistMs: 5000,
    bubbleBaseMs: 1500, bubblePerCharMs: 60, bubbleGap: 350,
    /** C · D maps (height-fitted 2172 × 724 strips): the people right of the credits */
    museum: { feetY: 1000, lead: { x: 1120, h: 380 }, leadInFront: true, extrasFeetY: 1000, extrasInFront: true, extras: [{ x: 1420, h: 350, flip: true }, { x: 1580, h: 335, flip: false }, { x: 1740, h: 345, flip: true }] },
    /** the teacher beside the lectern (behind the foreground desk), the three students at their desks in front of it */
    classroom: { feetY: 965, lead: { x: 1010, h: 390 }, leadInFront: false, extrasFeetY: 1060, extrasInFront: true,
      extras: [{ x: 1150, h: 280, flip: false }, { x: 1420, h: 285, flip: false }, { x: 1690, h: 280, flip: false }] },
    /** everyone stands in front of the training props (feet visible on the sand) */
    military: { feetY: 985, lead: { x: 1000, h: 380 }, leadInFront: true, extrasFeetY: 1000, extrasInFront: true,
      extras: [{ x: 1300, h: 345, flip: false }, { x: 1470, h: 340, flip: false }, { x: 1640, h: 346, flip: false }, { x: 1810, h: 340, flip: false }] },
  },
  epilogue: {
    office: {
      /** 2172 × 724 ground / foreground fitted to the width: k = 0.884, top 440. The desk front (y ≥ 807) is drawn again
       *  in front of 카프 so he stands behind it; the chair stays behind him. */
      deskFront: { left: 825, right: 1475, top: 807 },
      nameplate: { x: 1170, y: 790, zoom: 2.6 },
      kapp: { x: 1170, feetY: 940, h: 350 } as EndingActor,
      aron: { x: 1640, feetY: 985, h: 340 } as EndingActor,
      aronToDesk: 1500,
    },
    cinema: {
      feetY: 985, h: 300,
      theo: 1080, lunaFrom: -160, luna: 820,
      /** the entrance (doors under the marquee) */
      entrance: 870,
      ticket: { y: 820 },
    },
    hq: {
      feetY: 985,
      deneb: { x: 1260, h: 330 }, kaiden: { x: 1480, h: 345, from: 2120 },
      /** the four at the academy gate */
      gate: { kapp: 520, aron: 640, luna: 760, theo: 880 } as Record<string, number>, gateH: 285,
      /** framing is clamped to the map (no empty edge) */
      camDeneb: { zoom: 1.22, x: 1330, y: 640 }, camGate: { zoom: 1.22, x: 760, y: 640 },
      exitX: 2150, turnX: 1700,
    },
  },
} as const;
