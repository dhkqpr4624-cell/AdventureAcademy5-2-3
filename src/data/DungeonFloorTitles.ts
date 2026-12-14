export type DungeonFloorTitle = {
  floor: number;
  floorId: string;
  title: string;
  subtitle: string;
};

export const DUNGEON_FLOOR_TITLES: DungeonFloorTitle[] = [
  {
    floor: 1,
    floorId: "unit3-floor-1",
    title: "던전 1층",
    subtitle: "을사늑약과 항일 의병 운동",
  },
  {
    floor: 2,
    floorId: "unit3-floor-2",
    title: "던전 2층",
    subtitle: "일제 침략에 맞선 다양한 노력(애국계몽운동과 의거 활동)",
  },
  {
    floor: 3,
    floorId: "unit3-floor-3",
    title: "던전 3층",
    subtitle: "일제의 식민 통치와 달라진 생활",
  },
  {
    floor: 4,
    floorId: "unit3-floor-4",
    title: "던전 4층",
    subtitle: "3·1 운동과 대한민국 임시정부",
  },
  {
    floor: 5,
    floorId: "unit3-floor-5",
    title: "던전 5층",
    subtitle: "3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활",
  },
  {
    floor: 6,
    floorId: "unit3-floor-6",
    title: "던전 6층",
    subtitle: "3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활(2)",
  },
  {
    floor: 7,
    floorId: "unit3-floor-7",
    title: "던전 7층",
    subtitle: "8·15 광복과 달라진 생활",
  },
  {
    floor: 8,
    floorId: "unit3-floor-8",
    title: "던전 8층",
    subtitle: "대한민국 정부 수립 과정",
  },
  {
    floor: 9,
    floorId: "unit3-floor-9",
    title: "던전 9층",
    subtitle: "6·25 전쟁과 남겨진 사람들",
  },
  {
    floor: 1,
    floorId: "floor-1",
    title: "던전 1층",
    subtitle: "조선의 건국과 발전",
  },
  {
    floor: 2,
    floorId: "floor-2",
    title: "던전 2층",
    subtitle: "유교 질서에 따른 조선 사회의 모습",
  },
  {
    floor: 3,
    floorId: "floor-3",
    title: "던전 3층",
    subtitle: "조선시대의 문화(학문 및 과학)",
  },
  {
    floor: 4,
    floorId: "floor-4",
    title: "던전 4층",
    subtitle: "임진왜란과 병자호란",
  },
  { floor: 5, floorId: "floor-5", title: "던전 5층", subtitle: "조선후기 개혁정치" },
  { floor: 6, floorId: "floor-6", title: "던전 6층", subtitle: "조선후기의 서민문화" },
  { floor: 7, floorId: "floor-7", title: "던전 7층", subtitle: "개항 전후의 조선(1)" },
  { floor: 8, floorId: "floor-8", title: "던전 8층", subtitle: "개항 전후의 조선 (2)" },
  { floor: 9, floorId: "floor-9", title: "던전 9층", subtitle: "근대국가 수립을 위한 노력" },
  { floor: 10, floorId: "floor-10", title: "던전 10층", subtitle: "????" },
];

export const getDungeonFloorTitle = (floorId: string) =>
  DUNGEON_FLOOR_TITLES.find((entry) => entry.floorId === floorId) ?? null;
