import type { DungeonMapDefinition } from "../dungeonTypes";
import { FLOOR_DEFINITIONS } from "../../floor/floorDefinitions";
import type { FloorId } from "../../floor/floorTypes";
import { TEST_DUNGEON_MAP } from "../testDungeonMap";
import { generateDungeon } from "./DungeonGenerator";
import {
  FLOOR1_GENERATION_CONFIG,
  FLOOR1_MAP_TEMPLATES,
  FLOOR1_QUESTION_SET_POOL,
} from "./mapTemplates";
import type { DungeonGenerationResult, GeneratedDungeon } from "./dungeonGenerationTypes";
import { createDungeon5LinearLayout } from "./dungeon5LinearLayout";
import { createLayoutRunSeed, isLayoutPresetFloor, parseLayoutSeed, resolveLayoutTemplate, type ResolvedLayout } from "./dungeonLayoutPresets";

export type Floor1DungeonRun = {
  seed: string;
  map: DungeonMapDefinition;
  generatedDungeon?: GeneratedDungeon;
  generationResult: DungeonGenerationResult;
  source: "generated" | "fallback";
  /** Phase 9 Hotfix 1: layout preset of the run (seeds with the layout marker only) */
  layout?: { presetId: string; variant: string; fallback: "none" | "preset" | "templates" };
};

let productionSeedCounter = 0;

export function createFloor1RunSeed(): string {
  productionSeedCounter += 1;
  return `floor1-${Date.now()}-${productionSeedCounter}`;
}

export function createFloor1DungeonRun(seed = createFloor1RunSeed()): Floor1DungeonRun {
  return createDungeonRun("floor-1", seed);
}

export function createDungeonRun(
  floorId: FloorId,
  requestedSeed?: string,
): Floor1DungeonRun {
  // Phase 9 Hotfix 1: a NEW run of a layout floor gets a layout-preset seed; a given seed (reload / "이어하기" / an
  // old save without the marker) is used as it is, so a run in progress is rebuilt exactly as it was generated.
  const seed = requestedSeed ?? (isLayoutPresetFloor(floorId)
    ? createLayoutRunSeed(floorId, `${floorId}-${Date.now()}-${++productionSeedCounter}`)
    : `${floorId}-${Date.now()}-${++productionSeedCounter}`);
  const floor = FLOOR_DEFINITIONS.find((candidate) => candidate.id === floorId);
  if (!floor) throw new Error(`[dungeonRuntime] Unknown floor: ${floorId}`);
  const config = {
    ...FLOOR1_GENERATION_CONFIG,
    floorId,
    questionCount: floor.questionCount,
    questionBudget: { min: floor.questionCount, max: floor.questionCount },
    maximumRoomCounts: {
      ...FLOOR1_GENERATION_CONFIG.maximumRoomCounts,
      elite: Number.POSITIVE_INFINITY,
    },
  };
  const layoutSeed = isLayoutPresetFloor(floorId) ? parseLayoutSeed(seed) : null;
  let layout: ResolvedLayout | null = layoutSeed ? resolveLayoutTemplate(seed, layoutSeed.presetIndex) : null;
  let generationResult = generateDungeon({
    templates: layout ? [layout.template] : FLOOR1_MAP_TEMPLATES,
    config: layout ? { ...config, minRoomCount: 10, maxRoomCount: 11 } : config,
    seed,
    questionSetPool: FLOOR1_QUESTION_SET_POOL,
  });
  if (layout && !generationResult.success) {
    // a preset that cannot be typed for this floor (limited retries inside generateDungeon) → the original templates
    layout = null;
    generationResult = generateDungeon({ templates: FLOOR1_MAP_TEMPLATES, config, seed, questionSetPool: FLOOR1_QUESTION_SET_POOL });
  }
  const layoutInfo = layoutSeed ? { presetId: layout?.presetId ?? "templates", variant: layout?.variant ?? "", fallback: layout ? layout.fallback : "templates" as const } : undefined;
  if (generationResult.success) {
    const map = floorId === "floor-4"
      ? createDungeon5LinearLayout(generationResult.dungeon)
      : generationResult.dungeon;
    return {
      seed,
      map,
      generatedDungeon: generationResult.dungeon,
      generationResult,
      source: "generated",
      layout: layoutInfo,
    };
  }
  if (import.meta.env.DEV) {
    console.warn("[dungeonRuntime] generation failed; using fixed fallback", {
      seed,
      validationErrors: generationResult.validationErrors,
    });
  }
  return {
    seed,
    map: floorId === "floor-4"
      ? createDungeon5LinearLayout(TEST_DUNGEON_MAP)
      : TEST_DUNGEON_MAP,
    generationResult,
    source: "fallback",
  };
}
