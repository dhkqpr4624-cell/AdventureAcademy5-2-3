import type { FloorDefinition, FloorUnlockState } from "./floorTypes";

export const FLOOR_DEFINITIONS: readonly FloorDefinition[] = [
  {
    id: "floor-1",
    order: 1,
    title: "1층",
    questId: "quest-floor-1-prehistory",
    questionCount: 10,
  },
  {
    id: "floor-2",
    order: 2,
    title: "2층",
    questId: "quest-floor-2-memory-fragment",
    questionCount: 10,
  },
  {
    id: "floor-3",
    order: 3,
    title: "3층",
    questId: "quest-floor-3-torn-cloth",
    questionCount: 10,
  },
  {
    id: "floor-4",
    order: 4,
    title: "4층",
    questId: "quest-floor-4-jeon-rescue",
    questionCount: 10,
  },
  { id: "floor-5", order: 5, title: "5층", questId: "quest-floor-5-unified-silla", questionCount: 10 },
  { id: "floor-6", order: 6, title: "6층", questId: "quest-floor-6-balhae", questionCount: 10 },
  { id: "floor-7", order: 7, title: "7층", questId: "quest-floor-7-goryeo-founding", questionCount: 10 },
  { id: "floor-8", order: 8, title: "8층", questId: "quest-floor-8-goryeo-relations", questionCount: 10 },
  { id: "floor-9", order: 9, title: "9층", questId: "quest-floor-9-goryeo-society-culture", questionCount: 10 },
  { id: "floor-10", order: 10, title: "10층", questId: "quest-floor-10-final-source", questionCount: 0 },
  // Unit 3 floors are listed after the Unit 2 floors so Unit 2 ordering/unlock logic is unchanged.
  { id: "unit3-floor-1", order: 101, title: "3단원 1층", questId: "quest-unit3-floor-1", questionCount: 10 },
  { id: "unit3-floor-2", order: 102, title: "3단원 2층", questId: "quest-unit3-floor-2", questionCount: 10 },
  { id: "unit3-floor-3", order: 103, title: "3단원 3층", questId: "quest-unit3-floor-3", questionCount: 10 },
  // Phase 5: Floor 4 is the 12-question shield defense (no 3D run; Unit3Floor4Screen).
  { id: "unit3-floor-4", order: 104, title: "3단원 4층", questId: "quest-unit3-floor-4", questionCount: 12 },
  { id: "unit3-floor-5", order: 105, title: "3단원 5층", questId: "quest-unit3-floor-5", questionCount: 10 },
  { id: "unit3-floor-6", order: 106, title: "3단원 6층", questId: "quest-unit3-floor-6", questionCount: 10 },
  // Phase 8: Floor 7 is the 10-question escort (no 3D run; Unit3Floor7Screen).
  { id: "unit3-floor-7", order: 107, title: "3단원 7층", questId: "quest-unit3-floor-7", questionCount: 10 },
  // Phase 9: Floor 8 is a normal 3D dungeon (the Floors 1–3 / 5 balance: 10 questions).
  { id: "unit3-floor-8", order: 108, title: "3단원 8층", questId: "quest-unit3-floor-8", questionCount: 10 },
  { id: "unit3-floor-9", order: 109, title: "3단원 9층", questId: "quest-unit3-floor-9", questionCount: 10 },
  // Phase 11: Floor 10 is the final battle screen (25 questions over 3 phases; no 3D run).
  { id: "unit3-floor-10", order: 110, title: "3단원 10층", questId: "quest-unit3-floor-10", questionCount: 25 },
];

export const INITIAL_FLOOR_UNLOCK_STATE: FloorUnlockState = {
  unlockedFloorIds: [],
};
