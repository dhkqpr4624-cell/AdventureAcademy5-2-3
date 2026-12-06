import type {
  DungeonMapDefinition,
  DungeonRoomProgress,
} from "./dungeonTypes";

export function getRequiredExplorationRoomIds(
  map: DungeonMapDefinition,
): string[] {
  return map.rooms
    .filter((room) => room.type !== "start" && !room.isFinalQuestRoom && room.isRequired !== false)
    .map((room) => room.id);
}

export function getUnresolvedExplorationRoomIds(
  map: DungeonMapDefinition,
  progress: Record<string, DungeonRoomProgress>,
): string[] {
  return getRequiredExplorationRoomIds(map).filter(
    (roomId) => progress[roomId]?.eventCompleted !== true,
  );
}

export function canEnterFinalRoom(
  map: DungeonMapDefinition,
  progress: Record<string, DungeonRoomProgress>,
): boolean {
  return getUnresolvedExplorationRoomIds(map, progress).length === 0;
}

/**
 * Phase 6 Hotfix 2 — full exploration (Unit 3 room-exploration floors, reusable by any later floor of the same
 * system): every room except the start (the player begins there) and the final room must be explored, whatever its
 * `isRequired` — fights / elites won, story or other events finished, plain rooms visited (all recorded as
 * `eventCompleted` by the existing room progress). Seeing a room on the minimap is not exploring it.
 */
export function getUnexploredRoomIds(
  map: DungeonMapDefinition,
  progress: Record<string, DungeonRoomProgress>,
): string[] {
  return map.rooms
    .filter((room) => room.type !== "start" && !room.isFinalQuestRoom && progress[room.id]?.eventCompleted !== true)
    .map((room) => room.id);
}

export function canEnterFinalRoomAfterFullExploration(
  map: DungeonMapDefinition,
  progress: Record<string, DungeonRoomProgress>,
): boolean {
  return getUnexploredRoomIds(map, progress).length === 0;
}

export function isFinalRoom(
  map: DungeonMapDefinition,
  roomId: string,
): boolean {
  return map.rooms.some(
    (room) => room.id === roomId && room.isFinalQuestRoom === true,
  );
}
