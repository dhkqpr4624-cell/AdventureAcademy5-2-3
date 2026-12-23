/**
 * Phase 11 hotfix 1 + 2 · ending / credits / epilogue staging, one place per scene (logical 1920 × 1080 stage).
 * x = centre of the visible pixels, feetY = their bottom row (on the ground line), h = visible height. Facing:
 * "L" / "R" use the party's own side-view sprites; "F" = the scene's front standing PNG (commander / documents /
 * travel outfits).
 */
export type EndingActor = { x: number; feetY: number; h: number };
export type CreditExtra = { x: number; feetY: number; h: number; flip: boolean };

export const FLOOR10_ENDING_LAYOUT = {
  /** the Final event map (bright): the party in the middle, the souls on both sides */
  finalMap: {
    party: { deneb: 1130, kaiden: 1000, kapp: 870, luna: 740, aron: 610, theo: 480 } as Record<string, number>,
    partyH: 200, denebH: 212,
    soulsLeft: [70, 150, 230, 300], soulsRight: [1290, 1380, 1460, 1550, 1640, 1730, 1820],
    soulH: [200, 188, 206, 194, 202, 184, 204, 192, 198, 186, 205],
    /** the three named souls vanish first (indices into left + right) */
    namedSouls: [1, 5, 8] as const,
  },
  credits: {
    fadeIn: 800, fadeOut: 800, gap: 300, titleMs: 4000, illustEveryMs: 5200, protagonistMs: 5000,
    bubbleBaseMs: 1500, bubblePerCharMs: 60, bubbleGap: 350,
    /**
     * Hotfix 2 · C / D: black screen; the credits on the left (0 … `textW`), the map on the right in a box that keeps
     * the 16:9 scene (`box`), its edges feathered into the black. People positions are in the 1920 × 1080 scene.
     */
    textW: 520,
    box: { left: 540, top: 150, width: 1340, height: 754 },
    /** bubbles never cross these scene x / y limits (the box edges, with a margin) */
    bubbleClamp: { minX: 230, maxX: 1690, minY: 120 },
    museum: {
      shiftX: 0,
      lead: { x: 760, feetY: 1000, h: 330 },
      leadFront: true,
      extras: [
        { x: 1010, feetY: 968, h: 286, flip: true }, { x: 1150, feetY: 975, h: 296, flip: false }, { x: 1290, feetY: 966, h: 288, flip: true },
        { x: 1085, feetY: 1020, h: 312, flip: false }, { x: 1230, feetY: 1030, h: 318, flip: true }, { x: 1385, feetY: 1012, h: 306, flip: false },
        { x: 1500, feetY: 990, h: 296, flip: true },
      ] as CreditExtra[],
    },
    /** the teacher on the dais (top step ≈ y 843 at this scale), the students on the floor to his left */
    classroom: {
      shiftX: -170,
      lead: { x: 1290, feetY: 846, h: 330 },
      leadFront: false,
      extras: [
        { x: 520, feetY: 1040, h: 220, flip: false }, { x: 760, feetY: 1048, h: 226, flip: false },
        { x: 1000, feetY: 1040, h: 220, flip: false }, { x: 640, feetY: 990, h: 196, flip: false },
      ] as CreditExtra[],
    },
    /** 해성 on the right, the cadets on his left facing him (the sheet faces left → mirrored), on the sand */
    military: {
      shiftX: 0,
      lead: { x: 1420, feetY: 985, h: 320 },
      leadFront: true,
      extras: [
        // hotfix 4: cadet-01.png already faces right (cap visor / saluting arm toward 해성, who stands to the right),
        // so the cadets are drawn unflipped; the old flip turned them away from him
        { x: 640, feetY: 975, h: 300, flip: false }, { x: 820, feetY: 985, h: 304, flip: false },
        { x: 1000, feetY: 975, h: 300, flip: false }, { x: 1180, feetY: 985, h: 304, flip: false },
      ] as CreditExtra[],
    },
  },
  epilogue: {
    /** hotfix 2: the new 1920 × 1080 office layers; both stand in front of the desk, ~2/3 of the hotfix-1 size */
    office: {
      nameplate: { x: 1088, y: 776, zoom: 2.6 },
      /** hotfix 3: feet on the floor's walkable top band (ground rows 941–960), no longer in the marble front face */
      /** hotfix 4: feet (visible-pixel bottom) on the golden edge ABOVE the dark-blue strip (ground rows 929–940) */
      kapp: { x: 1270, feetY: 937, h: 233 } as EndingActor,
      aron: { x: 1010, feetY: 937, h: 227 } as EndingActor,
      aronToKapp: 1080,
    },
    /** hotfix 2: ~2/3 size, feet on the pavement's top edge, a slightly closer camera on the entrance */
    cinema: {
      /** hotfix 3: feet on the sidewalk paving (ground rows ≈ 933–959), above the curb's front edge */
      feetY: 950, h: 200,
      theo: 1010, lunaFrom: -120, luna: 820,
      entrance: 880,
      cam: { zoom: 1.22, x: 900, y: 700 },
    },
    /** hotfix 2: ~1/3 size, a closer camera; 카이든 walks in from the left in his travel outfit */
    hq: {
      /** hotfix 3: feet on the pavement (above its front ledge); camera zoom ×1.2 of hotfix 2 (1.6 → 1.92) with the
       *  people moved in so nobody is cropped at either framing (visible width 1000 at 1.92) */
      feetY: 995,
      deneb: { x: 1300, h: 118 }, kaiden: { x: 1190, h: 122, from: 560 },
      /**
       * hotfix 4: the four now WALK IN from the left after epi3c and stop right next to 카이든 (one group), while the
       * camera eases left onto the whole group. Their visible heights (head → feet, own pixels) keep the sprites'
       * natural proportions at the scale of 데네브 / 카이든's travel standings: standing heights in px — aron 591,
       * kapp 549, luna 616, theo 563, deneb 644 (incl. halo), kaiden 648 — × ≈0.186 (118 / 644 ≈ 122 / 648 ≈ 0.186).
       * Before: all four at 90 px (gateH 100 × 0.9), visibly smaller than 데네브 118 / 카이든 122.
       */
      gate: { kapp: 850, aron: 930, luna: 1010, theo: 1090 } as Record<string, number>,
      gateFrom: { kapp: 430, aron: 510, luna: 590, theo: 670 } as Record<string, number>,
      gateVisibleH: { kapp: 102, aron: 110, luna: 115, theo: 105 } as Record<string, number>,
      gateWalkPxPerSec: 140,
      camDeneb: { zoom: 1.92, x: 1280, y: 790 }, camGate: { zoom: 1.92, x: 1075, y: 790 },
      /** they say goodbye where they stand (inside the frame) and only then walk off to the right */
      exitX: 2150,
    },
  },
} as const;
