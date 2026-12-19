export type FloorId = "floor-1" | "floor-2" | "floor-3" | "floor-4" | "floor-5" | "floor-6" | "floor-7" | "floor-8" | "floor-9" | "floor-10"
  /** Unit 3 (Chapter 3) Floor 1 — 을사늑약과 항일 의병 운동. */
  | "unit3-floor-1"
  /** Unit 3 Floor 2 — 일제 침략에 맞선 다양한 노력(애국계몽운동과 의거 활동). */
  | "unit3-floor-2"
  | "unit3-floor-3"
  | "unit3-floor-4"
  | "unit3-floor-5"
  /** Unit 3 Floor 6 (Phase 7) — 3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활(2). */
  | "unit3-floor-6"
  /** Unit 3 Floor 7 (Phase 8) — 8·15 광복과 달라진 생활 (special escort; no 3D run). */
  | "unit3-floor-7"
  /** Unit 3 Floor 8 (Phase 9) — 대한민국 정부 수립 과정 (3D dungeon). */
  | "unit3-floor-8"
  | "unit3-floor-9"
  /** Unit 3 Floor 10 (Phase 11) — 최종 결전 (own screen; no 3D run). */
  | "unit3-floor-10";

export type FloorDefinition = {
  id: FloorId;
  order: number;
  title: string;
  questId: string;
  questionCount: number;
};

export type FloorUnlockState = {
  unlockedFloorIds: FloorId[];
};

export type UnlockFloorResult = {
  success: boolean;
  changed: boolean;
  nextState: FloorUnlockState;
  reason?: "floorNotFound";
};
