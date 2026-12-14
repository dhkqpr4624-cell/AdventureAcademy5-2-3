import type { ReactNode } from "react";
import type { DungeonMapDefinition, DungeonRoomProgress } from "../dungeon/dungeonTypes";
import type { StorySequence } from "../../types/story";
import { CHAPTER3_STORY_ACTORS } from "../../data/chapter3/chapter3Actors";
import {
  findCartRoomId,
  UNIT3_FLOOR1_FLAGS, UNIT3_FLOOR1_ID, UNIT3_FLOOR1_STORY_FLAGS, applyUnit3Floor1Progress, prepareUnit3Floor1Map, type Unit3Flags,
} from "./unit3Floor1";
import {
  UNIT3_FLOOR2_FLAGS, UNIT3_FLOOR2_ID, UNIT3_FLOOR2_STORY_FLAGS, applyUnit3Floor2Progress, prepareUnit3Floor2Map,
} from "./unit3Floor2";
import {
  UNIT3_FLOOR1_CART_AFTER_STORY, UNIT3_FLOOR1_CART_CRASH_CHECKPOINT, UNIT3_FLOOR1_CART_INTRO_STORY, UNIT3_FLOOR1_FINAL_STORY,
  UNIT3_FLOOR1_POST_EVENTS_STORY, UNIT3_FLOOR1_STAGE_ID, UNIT3_FLOOR1_START_STORY, UNIT3_FLOOR1_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor1Stories";
import {
  UNIT3_FLOOR2_FINAL_STORY, UNIT3_FLOOR2_FOOTSTEPS_CHECKPOINT, UNIT3_FLOOR2_POST_EVENTS_STORY, UNIT3_FLOOR2_SCHOOL_AFTER_STORY,
  UNIT3_FLOOR2_SCHOOL_INTRO_STORY, UNIT3_FLOOR2_SHOUT_CHECKPOINT, UNIT3_FLOOR2_STAGE_ID, UNIT3_FLOOR2_START_STORY, UNIT3_FLOOR2_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor2Stories";
import {
  UNIT3_FLOOR3_FLAGS, UNIT3_FLOOR3_ID, UNIT3_FLOOR3_INVESTIGATION_PLACES, UNIT3_FLOOR3_STORY_FLAGS, applyUnit3Floor3Progress, prepareUnit3Floor3Map,
} from "./unit3Floor3";
import {
  UNIT3_FLOOR3_EVENT_MAP_SEGMENTS, UNIT3_FLOOR3_MID_STORY, UNIT3_FLOOR3_POST_EVENTS_STORY, UNIT3_FLOOR3_STAGE_ID, UNIT3_FLOOR3_START_STORY,
  UNIT3_FLOOR3_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor3Stories";
import { Unit3Floor3Stage, UNIT3_FLOOR3_PORTRAIT_URLS, UNIT3_FLOOR3_STAGE_IMAGE_URLS, preloadImages } from "./Unit3Floor3Stage";
import { Unit3Floor3EventMap, U3EM_IMAGE_URLS } from "./eventMap/Unit3Floor3EventMap";
import { Unit3Floor1Stage } from "./Unit3Floor1Stage";
import { Unit3Floor2Stage, preloadUnit3Floor2StageImages } from "./Unit3Floor2Stage";
import { playCartCrash, playDistantShout, playFootsteps } from "../audio/chapter3ProceduralSfx";
import {
  UNIT3_FLOOR9_ELITE_ROOM_ID, UNIT3_FLOOR9_FLAGS, UNIT3_FLOOR9_ID, UNIT3_FLOOR9_STORY_FLAGS, UNIT3_FLOOR9_STORY_ROOM_IDS, applyUnit3Floor9Progress,
  getUnit3Floor9NextStoryIndex, getUnit3Floor9RoomCompletionFlags, getUnit3Floor9RoomGate, getUnit3Floor9StoryGate, isUnit3Floor9EventRoomDone, prepareUnit3Floor9Map,
} from "./unit3Floor9";
import {
  UNIT3_FLOOR9_FINAL_STORY, UNIT3_FLOOR9_POST_EVENTS_STORY, UNIT3_FLOOR9_RESCUE_AFTER_STORY, UNIT3_FLOOR9_RESCUE_INTRO_STORY, UNIT3_FLOOR9_SKY_LOOK_CUE,
  UNIT3_FLOOR9_SKY_LOOK_MS, UNIT3_FLOOR9_SKY_LOOK_RAMP_MS, UNIT3_FLOOR9_STAGE_ID, UNIT3_FLOOR9_START_STORY, UNIT3_FLOOR9_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor9Stories";
import { Unit3Floor9Stage, UNIT3_FLOOR9_PORTRAIT_URLS, UNIT3_FLOOR9_STAGE_IMAGE_URLS } from "./Unit3Floor9Stage";
import { handleUnit3Floor9Cue, preloadUnit3Floor9Sfx, stopUnit3Floor9Sfx } from "./floor9Sfx";
import { requestUnit3Floor9SkyLook, restoreUnit3Floor9SkyLook } from "./floor9Camera";
import type { GyeongseongProfile } from "../../three/dungeon/gyeongseong/gyeongseongLayout";
import {
  UNIT3_FLOOR5_FLAGS, UNIT3_FLOOR5_ID, UNIT3_FLOOR5_ROUTE_PLACES, UNIT3_FLOOR5_STORY_FLAGS, UNIT3_FLOOR5_STORY_ROOM_IDS, applyUnit3Floor5Progress, getUnit3Floor5NextStoryIndex, getUnit3Floor5RoomCompletionFlags, isUnit3Floor5EventRoomDone,
  getUnit3Floor5EliteRoomIds, getUnit3Floor5StoryGate, prepareUnit3Floor5Map,
} from "./unit3Floor5";
import {
  UNIT3_FLOOR5_FINAL_STORY, UNIT3_FLOOR5_POST_EVENTS_STORY, UNIT3_FLOOR5_RESCUE_AFTER_STORY, UNIT3_FLOOR5_RESCUE_INTRO_STORY, UNIT3_FLOOR5_STAGE_ID,
  UNIT3_FLOOR5_START_STORY, UNIT3_FLOOR5_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor5Stories";
import { Unit3Floor5Stage, UNIT3_FLOOR5_PORTRAIT_URLS, UNIT3_FLOOR5_STAGE_IMAGE_URLS } from "./Unit3Floor5Stage";
import { handleUnit3Floor5Cue, preloadUnit3Floor5Sfx, stopUnit3Floor5Sfx } from "./floor5Sfx";
import {
  UNIT3_FLOOR6_FLAGS, UNIT3_FLOOR6_ID, UNIT3_FLOOR6_STORY_FLAGS, UNIT3_FLOOR6_STORY_ROOM_IDS, applyUnit3Floor6Progress, getUnit3Floor6NextStoryIndex,
  getUnit3Floor6RoomCompletionFlags, getUnit3Floor6StoryGate, isUnit3Floor6EventRoomDone, prepareUnit3Floor6Map,
} from "./unit3Floor6";
import {
  UNIT3_FLOOR6_FINAL_DOOR_STORY, UNIT3_FLOOR6_POST_EVENTS_STORY, UNIT3_FLOOR6_RESCUE_AFTER_STORY, UNIT3_FLOOR6_RESCUE_INTRO_STORY, UNIT3_FLOOR6_STAGE_ID,
  UNIT3_FLOOR6_START_STORY, UNIT3_FLOOR6_STORY_1_AFTER, UNIT3_FLOOR6_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor6Stories";
import { Unit3Floor6Stage, UNIT3_FLOOR6_PORTRAIT_URLS, UNIT3_FLOOR6_STAGE_IMAGE_URLS } from "./Unit3Floor6Stage";
import { Unit3Floor6EventMap, UNIT3_FLOOR6_EVENT_MAP_IMAGE_URLS } from "./eventMap/Unit3Floor6EventMap";
import { handleUnit3Floor6Cue, preloadUnit3Floor6Sfx, stopUnit3Floor6Sfx } from "./floor6Sfx";
import {
  UNIT3_FLOOR8_FLAGS, UNIT3_FLOOR8_ID, UNIT3_FLOOR8_STORY_FLAGS, UNIT3_FLOOR8_STORY_ROOM_IDS, applyUnit3Floor8Progress, getUnit3Floor8NextStoryIndex,
  getUnit3Floor8RoomCompletionFlags, getUnit3Floor8StoryGate, isUnit3Floor8EventRoomDone, prepareUnit3Floor8Map,
} from "./unit3Floor8";
import {
  UNIT3_FLOOR8_FINAL_STORY, UNIT3_FLOOR8_POST_EVENTS_STORY, UNIT3_FLOOR8_RESCUE_AFTER_STORY, UNIT3_FLOOR8_RESCUE_INTRO_STORY, UNIT3_FLOOR8_STAGE_ID,
  UNIT3_FLOOR8_START_STORY, UNIT3_FLOOR8_STORY_ROOM_STORIES,
} from "../../data/chapter3/floor8Stories";
import { Unit3Floor8Stage, UNIT3_FLOOR8_PORTRAIT_URLS, UNIT3_FLOOR8_STAGE_IMAGE_URLS } from "./Unit3Floor8Stage";
import { handleUnit3Floor8Cue, preloadUnit3Floor8Sfx, stopUnit3Floor8Sfx } from "./floor8Sfx";

/**
 * Unit 3 story floors share one dungeon flow (Phase 2 Floor 1, reused for Floor 2 in Phase 3):
 * start event → mandatory main-route fight (room right after the start) with a story before and after →
 * three dead-end story rooms in any order → one post-event talk → combat-free final room → base camp.
 * Everything floor-specific (flags, stories, stage, SFX cues, layout rules, street profile) lives here.
 */
export type Unit3StoryFloor = {
  floorId: typeof UNIT3_FLOOR1_ID | typeof UNIT3_FLOOR2_ID | typeof UNIT3_FLOOR3_ID | typeof UNIT3_FLOOR5_ID | typeof UNIT3_FLOOR6_ID | typeof UNIT3_FLOOR8_ID | typeof UNIT3_FLOOR9_ID;
  flags: { startEvent: string; mainFight: string; postEventTalk: string; finalStory: string };
  storyFlags: readonly string[];
  prepareMap: (map: DungeonMapDefinition, seed: string) => DungeonMapDefinition;
  applyProgress: (map: DungeonMapDefinition, progress: Record<string, DungeonRoomProgress>, flags: Unit3Flags) => Record<string, DungeonRoomProgress>;
  stories: { start: StorySequence; fightIntro: StorySequence; fightAfter: StorySequence; rooms: readonly StorySequence[]; postEvents: StorySequence; final: StorySequence };
  stageId: string;
  renderStage: (phase: string) => ReactNode;
  onCheckpoint: (checkpointId: string) => void;
  /** Exploration message after the main-route fight story. */
  afterFightMessage: string;
  streetProfile: GyeongseongProfile;
  preload?: () => void;
  /**
   * Phase 4 (Floor 3): the main-route room right after the start is a dialogue-only story room — `fightIntro`
   * plays there and completes the room; there is no fight and `fightAfter` is never played.
   */
  mainEventFightless?: boolean;
  /** Phase 4 (Floor 3): the final room plays this scripted scene instead of the `final` StorySequence. */
  renderFinal?: (props: { playerName: string; playerStatus: unknown; onComplete: () => void }) => ReactNode;
  /** Phase 4 (Floor 3): "조사 현황" labels for the three story rooms (same order as storyFlags). */
  investigationPlaces?: readonly string[];
  /** Phase 6 (Floor 5): title of that status panel (default 조사 현황). */
  investigationTitle?: string;
  /**
   * Phase 6 (Floor 5): story rooms that must be played in order. Returns the exploration message when story room
   * `index` cannot be played yet (the room stays unresolved), else null.
   */
  storyGate?: (index: number, flags: Unit3Flags, map: DungeonMapDefinition, progress: Record<string, DungeonRoomProgress>) => string | null;
  /** Phase 6 (Floor 5): minimap labels per room id (event places), `locked` while not playable yet. */
  minimapMarkers?: (map: DungeonMapDefinition, flags: Unit3Flags, progress: Record<string, DungeonRoomProgress>) => Record<string, { label: string; locked: boolean }>;
  /** Phase 6 (Floor 5): extra permanent flags written when story room `index` completes. */
  storyRoomExtraFlags?: readonly (readonly string[])[];
  /**
   * Phase 6 Hotfix (Floor 5): story rooms separate from story progress — any unfinished room plays the next
   * story. Without it, room i always plays story i (Floors 1–3).
   */
  storyRooms?: { isDone: (flags: Unit3Flags, roomIndex: number) => boolean; nextStory: (flags: Unit3Flags) => number; completionFlags: (flags: Unit3Flags, roomIndex: number) => string[] };
  /** Phase 6 (Floor 5): stops the story sounds — called when any story ends and when the dungeon unmounts. */
  onStoryEnd?: () => void;
  /**
   * Phase 7 (Floor 6): story `index` leads into a normal quiz fight in its room (the room's own monster and
   * questions; story skip never skips the fight). The event is recorded only when `after` ends (played or
   * skipped) after a won fight — a lost fight records nothing and the room stays unresolved.
   */
  storyRoomCombat?: Readonly<Record<number, { after: StorySequence }>>;
  /** Phase 9B: this floor's street can be restyled with Dungeon Editor data (dungeon.json of this dungeon id). */
  visualOverrideId?: string;
  /**
   * Phase 10 (Floor 9): moving into room `roomId` is not possible yet — returns the exploration message (the move is
   * cancelled, the player stays), else null. Checked before the final-room gate.
   */
  roomGate?: (roomId: string, flags: Unit3Flags) => string | null;
};

export const UNIT3_STORY_FLOORS: Record<string, Unit3StoryFloor> = {
  [UNIT3_FLOOR1_ID]: {
    floorId: UNIT3_FLOOR1_ID,
    flags: { startEvent: UNIT3_FLOOR1_FLAGS.startEvent, mainFight: UNIT3_FLOOR1_FLAGS.cartRescue, postEventTalk: UNIT3_FLOOR1_FLAGS.postEventTalk, finalStory: UNIT3_FLOOR1_FLAGS.finalStory },
    storyFlags: UNIT3_FLOOR1_STORY_FLAGS,
    prepareMap: prepareUnit3Floor1Map,
    applyProgress: applyUnit3Floor1Progress,
    stories: {
      start: UNIT3_FLOOR1_START_STORY, fightIntro: UNIT3_FLOOR1_CART_INTRO_STORY, fightAfter: UNIT3_FLOOR1_CART_AFTER_STORY,
      rooms: UNIT3_FLOOR1_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR1_POST_EVENTS_STORY, final: UNIT3_FLOOR1_FINAL_STORY,
    },
    stageId: UNIT3_FLOOR1_STAGE_ID,
    renderStage: (phase) => <Unit3Floor1Stage phase={phase} />,
    onCheckpoint: (checkpointId) => { if (checkpointId === UNIT3_FLOOR1_CART_CRASH_CHECKPOINT) playCartCrash(); },
    afterFightMessage: "전투 이벤트가 끝났다. 이동할 길을 선택하자.",
    streetProfile: "floor1",
  },
  [UNIT3_FLOOR2_ID]: {
    floorId: UNIT3_FLOOR2_ID,
    flags: { startEvent: UNIT3_FLOOR2_FLAGS.startEvent, mainFight: UNIT3_FLOOR2_FLAGS.schoolBattle, postEventTalk: UNIT3_FLOOR2_FLAGS.postEventTalk, finalStory: UNIT3_FLOOR2_FLAGS.finalStory },
    storyFlags: UNIT3_FLOOR2_STORY_FLAGS,
    prepareMap: prepareUnit3Floor2Map,
    applyProgress: applyUnit3Floor2Progress,
    stories: {
      start: UNIT3_FLOOR2_START_STORY, fightIntro: UNIT3_FLOOR2_SCHOOL_INTRO_STORY, fightAfter: UNIT3_FLOOR2_SCHOOL_AFTER_STORY,
      rooms: UNIT3_FLOOR2_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR2_POST_EVENTS_STORY, final: UNIT3_FLOOR2_FINAL_STORY,
    },
    stageId: UNIT3_FLOOR2_STAGE_ID,
    renderStage: (phase) => <Unit3Floor2Stage phase={phase} />,
    onCheckpoint: (checkpointId) => {
      if (checkpointId === UNIT3_FLOOR2_SHOUT_CHECKPOINT) playDistantShout();
      if (checkpointId === UNIT3_FLOOR2_FOOTSTEPS_CHECKPOINT) playFootsteps();
    },
    afterFightMessage: "학교를 지켜 냈다. 이동할 길을 선택하자.",
    streetProfile: "floor2-school",
    preload: preloadUnit3Floor2StageImages,
  },
};

UNIT3_STORY_FLOORS[UNIT3_FLOOR3_ID] = {
  floorId: UNIT3_FLOOR3_ID,
  flags: { startEvent: UNIT3_FLOOR3_FLAGS.startEvent, mainFight: UNIT3_FLOOR3_FLAGS.midEvent, postEventTalk: UNIT3_FLOOR3_FLAGS.postEventTalk, finalStory: UNIT3_FLOOR3_FLAGS.finalStory },
  storyFlags: UNIT3_FLOOR3_STORY_FLAGS,
  prepareMap: prepareUnit3Floor3Map,
  applyProgress: applyUnit3Floor3Progress,
  stories: {
    start: UNIT3_FLOOR3_START_STORY, fightIntro: UNIT3_FLOOR3_MID_STORY, fightAfter: UNIT3_FLOOR3_MID_STORY,
    rooms: UNIT3_FLOOR3_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR3_POST_EVENTS_STORY, final: UNIT3_FLOOR3_EVENT_MAP_SEGMENTS.safeAlley,
  },
  stageId: UNIT3_FLOOR3_STAGE_ID,
  renderStage: (phase) => <Unit3Floor3Stage phase={phase} />,
  onCheckpoint: () => undefined,
  afterFightMessage: "이동할 길을 선택하자.",
  streetProfile: "floor1",
  // Story illustrations, portraits and every event-map image are decoded when the run starts, so the final
  // cutscene never waits on the network.
  preload: () => preloadImages([...UNIT3_FLOOR3_STAGE_IMAGE_URLS, ...UNIT3_FLOOR3_PORTRAIT_URLS, ...U3EM_IMAGE_URLS]),
  mainEventFightless: true,
  renderFinal: ({ playerName, playerStatus, onComplete }) => (
    <Unit3Floor3EventMap playerName={playerName} playerStatus={playerStatus as never} onComplete={onComplete} />
  ),
  investigationPlaces: UNIT3_FLOOR3_INVESTIGATION_PLACES,
};

// Phase 6 · Floor 5: the Floor 1 flow (rescue fight on the main route) with ordered story rooms 1 → 2 → 3 (room 3
// also waits for the elite), minimap event labels, a "보급 경로" panel and the floor's sound cues. It has no
// post-event talk: its post-event flag is the story-3 flag, so the talk is never due.
UNIT3_STORY_FLOORS[UNIT3_FLOOR5_ID] = {
  floorId: UNIT3_FLOOR5_ID,
  flags: { startEvent: UNIT3_FLOOR5_FLAGS.startEvent, mainFight: UNIT3_FLOOR5_FLAGS.liaisonRescue, postEventTalk: UNIT3_FLOOR5_FLAGS.story3, finalStory: UNIT3_FLOOR5_FLAGS.finalStory },
  storyFlags: UNIT3_FLOOR5_STORY_FLAGS,
  prepareMap: prepareUnit3Floor5Map,
  applyProgress: applyUnit3Floor5Progress,
  stories: {
    start: UNIT3_FLOOR5_START_STORY, fightIntro: UNIT3_FLOOR5_RESCUE_INTRO_STORY, fightAfter: UNIT3_FLOOR5_RESCUE_AFTER_STORY,
    rooms: UNIT3_FLOOR5_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR5_POST_EVENTS_STORY, final: UNIT3_FLOOR5_FINAL_STORY,
  },
  stageId: UNIT3_FLOOR5_STAGE_ID,
  renderStage: (phase) => <Unit3Floor5Stage phase={phase} />,
  onCheckpoint: handleUnit3Floor5Cue,
  afterFightMessage: "연락원과 함께 은신처로 향하자. 이동할 길을 선택하자.",
  streetProfile: "floor1",
  preload: () => { preloadImages([...UNIT3_FLOOR5_STAGE_IMAGE_URLS, ...UNIT3_FLOOR5_PORTRAIT_URLS]); preloadUnit3Floor5Sfx(); },
  investigationPlaces: UNIT3_FLOOR5_ROUTE_PLACES,
  investigationTitle: "보급 경로",
  storyGate: getUnit3Floor5StoryGate,
  minimapMarkers: (map, flags, progress) => {
    const markers: Record<string, { label: string; locked: boolean }> = {};
    // the three event rooms share one plain event marker (no order); done rooms get the usual ✓
    const next = getUnit3Floor5NextStoryIndex(flags);
    UNIT3_FLOOR5_STORY_ROOM_IDS.forEach((roomId) => {
      markers[roomId] = { label: "?", locked: next < 0 || getUnit3Floor5StoryGate(next, flags, map, progress) !== null };
    });
    markers[findCartRoomId(map)] = { label: "!", locked: false }; // 연락원
    getUnit3Floor5EliteRoomIds(map).forEach((roomId) => { markers[roomId] = { label: "⚔", locked: false }; }); // 일제 추격병
    return markers;
  },
  storyRoomExtraFlags: [[], [], [UNIT3_FLOOR5_FLAGS.erasedRecordKept]],
  storyRooms: { isDone: isUnit3Floor5EventRoomDone, nextStory: getUnit3Floor5NextStoryIndex, completionFlags: getUnit3Floor5RoomCompletionFlags },
  onStoryEnd: () => stopUnit3Floor5Sfx(),
};

// Phase 7 · Floor 6: the Floor 5 flow (researcher rescue on the main route) with two dead-end event rooms in any
// physical order (event 1 = story → elite fight → after-story; event 2 = dialogue), the "?" event markers and the
// final room's door + 2D event map. No post-event talk (its post-event flag is the event-2 flag).
UNIT3_STORY_FLOORS[UNIT3_FLOOR6_ID] = {
  floorId: UNIT3_FLOOR6_ID,
  flags: { startEvent: UNIT3_FLOOR6_FLAGS.startEvent, mainFight: UNIT3_FLOOR6_FLAGS.researcherRescue, postEventTalk: UNIT3_FLOOR6_FLAGS.story2, finalStory: UNIT3_FLOOR6_FLAGS.finalStory },
  storyFlags: UNIT3_FLOOR6_STORY_FLAGS,
  prepareMap: prepareUnit3Floor6Map,
  applyProgress: applyUnit3Floor6Progress,
  stories: {
    start: UNIT3_FLOOR6_START_STORY, fightIntro: UNIT3_FLOOR6_RESCUE_INTRO_STORY, fightAfter: UNIT3_FLOOR6_RESCUE_AFTER_STORY,
    rooms: UNIT3_FLOOR6_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR6_POST_EVENTS_STORY, final: UNIT3_FLOOR6_FINAL_DOOR_STORY,
  },
  stageId: UNIT3_FLOOR6_STAGE_ID,
  renderStage: (phase) => <Unit3Floor6Stage phase={phase} />,
  onCheckpoint: handleUnit3Floor6Cue,
  afterFightMessage: "연구자와 함께 길을 나서자. 이동할 길을 선택하자.",
  streetProfile: "floor1",
  preload: () => { preloadImages([...UNIT3_FLOOR6_STAGE_IMAGE_URLS, ...UNIT3_FLOOR6_PORTRAIT_URLS, ...UNIT3_FLOOR6_EVENT_MAP_IMAGE_URLS]); preloadUnit3Floor6Sfx(); },
  storyGate: (index, flags) => getUnit3Floor6StoryGate(index, flags),
  minimapMarkers: (map, flags) => {
    const markers: Record<string, { label: string; locked: boolean }> = {};
    const next = getUnit3Floor6NextStoryIndex(flags);
    // the two event rooms share one plain event marker (no order); done rooms get the usual ✓
    UNIT3_FLOOR6_STORY_ROOM_IDS.forEach((roomId) => { markers[roomId] = { label: "?", locked: next < 0 || getUnit3Floor6StoryGate(next, flags) !== null }; });
    markers[findCartRoomId(map)] = { label: "!", locked: false }; // 연구자
    return markers;
  },
  storyRooms: { isDone: isUnit3Floor6EventRoomDone, nextStory: getUnit3Floor6NextStoryIndex, completionFlags: getUnit3Floor6RoomCompletionFlags },
  storyRoomCombat: { 0: { after: UNIT3_FLOOR6_STORY_1_AFTER } },
  renderFinal: ({ playerName, playerStatus, onComplete }) => (
    <Unit3Floor6EventMap playerName={playerName} playerStatus={playerStatus as never} onComplete={onComplete} />
  ),
  onStoryEnd: () => stopUnit3Floor6Sfx(),
};

// Phase 9 · Floor 8: the Floor 5 flow (resident rescue + newspaper on the main route) with three dead-end event
// rooms in any physical order (the first new room visited plays event 1, the second event 2, the third event 3;
// a revisited room never plays the next event), the "?" event markers and a story-only final room (no fight).
// No post-event talk (its post-event flag is the event-3 flag). `streetProfile` "floor1" is the same 3D street;
// its visuals can be overridden for Floor 8 only by the Dungeon Editor data (see dungeon8VisualOverride).
UNIT3_STORY_FLOORS[UNIT3_FLOOR8_ID] = {
  floorId: UNIT3_FLOOR8_ID,
  flags: { startEvent: UNIT3_FLOOR8_FLAGS.startEvent, mainFight: UNIT3_FLOOR8_FLAGS.newspaperSearch, postEventTalk: UNIT3_FLOOR8_FLAGS.story3, finalStory: UNIT3_FLOOR8_FLAGS.finalStory },
  storyFlags: UNIT3_FLOOR8_STORY_FLAGS,
  prepareMap: prepareUnit3Floor8Map,
  applyProgress: applyUnit3Floor8Progress,
  stories: {
    start: UNIT3_FLOOR8_START_STORY, fightIntro: UNIT3_FLOOR8_RESCUE_INTRO_STORY, fightAfter: UNIT3_FLOOR8_RESCUE_AFTER_STORY,
    rooms: UNIT3_FLOOR8_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR8_POST_EVENTS_STORY, final: UNIT3_FLOOR8_FINAL_STORY,
  },
  stageId: UNIT3_FLOOR8_STAGE_ID,
  renderStage: (phase) => <Unit3Floor8Stage phase={phase} />,
  onCheckpoint: handleUnit3Floor8Cue,
  afterFightMessage: "주민과 함께 찢어진 신문 조각을 찾아보자. 이동할 길을 선택하자.",
  streetProfile: "floor1",
  preload: () => { preloadImages([...UNIT3_FLOOR8_STAGE_IMAGE_URLS, ...UNIT3_FLOOR8_PORTRAIT_URLS]); preloadUnit3Floor8Sfx(); },
  storyGate: (index, flags) => getUnit3Floor8StoryGate(index, flags),
  minimapMarkers: (map, flags) => {
    const markers: Record<string, { label: string; locked: boolean }> = {};
    const next = getUnit3Floor8NextStoryIndex(flags);
    // the three event rooms share one plain event marker (no order); done rooms get the usual ✓
    UNIT3_FLOOR8_STORY_ROOM_IDS.forEach((roomId) => { markers[roomId] = { label: "?", locked: next < 0 || getUnit3Floor8StoryGate(next, flags) !== null }; });
    markers[findCartRoomId(map)] = { label: "!", locked: false }; // 주민
    return markers;
  },
  storyRooms: { isDone: isUnit3Floor8EventRoomDone, nextStory: getUnit3Floor8NextStoryIndex, completionFlags: getUnit3Floor8RoomCompletionFlags },
  onStoryEnd: () => stopUnit3Floor8Sfx(),
  visualOverrideId: UNIT3_FLOOR8_ID,
};

// Phase 10 · Floor 9: the Floor 8 flow — rescue (아이) on the main route, two dead-end story rooms in any physical
// order ("?" markers), then the third dead end opens (포화의 그림자, gated until event 2 — the "!" marker shows it
// locked) and a story-only final room. The street is the Dungeon 9 editor data (dungeon.json: the Dungeon 8 models
// by reference + the corruption sky / cracks / fire / smoke).
UNIT3_STORY_FLOORS[UNIT3_FLOOR9_ID] = {
  floorId: UNIT3_FLOOR9_ID,
  flags: { startEvent: UNIT3_FLOOR9_FLAGS.startEvent, mainFight: UNIT3_FLOOR9_FLAGS.rescue, postEventTalk: UNIT3_FLOOR9_FLAGS.story2, finalStory: UNIT3_FLOOR9_FLAGS.finalStory },
  storyFlags: UNIT3_FLOOR9_STORY_FLAGS,
  prepareMap: prepareUnit3Floor9Map,
  applyProgress: applyUnit3Floor9Progress,
  stories: {
    start: UNIT3_FLOOR9_START_STORY, fightIntro: UNIT3_FLOOR9_RESCUE_INTRO_STORY, fightAfter: UNIT3_FLOOR9_RESCUE_AFTER_STORY,
    rooms: UNIT3_FLOOR9_STORY_ROOM_STORIES, postEvents: UNIT3_FLOOR9_POST_EVENTS_STORY, final: UNIT3_FLOOR9_FINAL_STORY,
  },
  stageId: UNIT3_FLOOR9_STAGE_ID,
  renderStage: (phase) => <Unit3Floor9Stage phase={phase} />,
  onCheckpoint: (checkpointId) => {
    if (checkpointId === UNIT3_FLOOR9_SKY_LOOK_CUE) requestUnit3Floor9SkyLook(UNIT3_FLOOR9_SKY_LOOK_MS, UNIT3_FLOOR9_SKY_LOOK_RAMP_MS);
    else handleUnit3Floor9Cue(checkpointId);
  },
  afterFightMessage: "아이를 무사히 구했다. 이동할 길을 선택하자.",
  streetProfile: "floor1",
  preload: () => { preloadImages([...UNIT3_FLOOR9_STAGE_IMAGE_URLS, ...UNIT3_FLOOR9_PORTRAIT_URLS]); preloadUnit3Floor9Sfx(); },
  storyGate: (index, flags) => getUnit3Floor9StoryGate(index, flags),
  roomGate: getUnit3Floor9RoomGate,
  minimapMarkers: (map, flags) => {
    const markers: Record<string, { label: string; locked: boolean }> = {};
    const next = getUnit3Floor9NextStoryIndex(flags);
    UNIT3_FLOOR9_STORY_ROOM_IDS.forEach((roomId) => { markers[roomId] = { label: "?", locked: next < 0 || getUnit3Floor9StoryGate(next, flags) !== null }; });
    if (map.rooms.some((room) => room.id === UNIT3_FLOOR9_ELITE_ROOM_ID)) markers[UNIT3_FLOOR9_ELITE_ROOM_ID] = { label: "!", locked: getUnit3Floor9RoomGate(UNIT3_FLOOR9_ELITE_ROOM_ID, flags) !== null };
    return markers;
  },
  storyRooms: { isDone: isUnit3Floor9EventRoomDone, nextStory: getUnit3Floor9NextStoryIndex, completionFlags: getUnit3Floor9RoomCompletionFlags },
  onStoryEnd: () => { stopUnit3Floor9Sfx(); restoreUnit3Floor9SkyLook(); },
  visualOverrideId: UNIT3_FLOOR9_ID,
};

/** Is the physical story room `roomIndex` finished? (Floors 1–3: room i ↔ story i.) */
export function isUnit3StoryRoomDone(floor: Unit3StoryFloor, flags: Unit3Flags, roomIndex: number): boolean {
  return floor.storyRooms ? floor.storyRooms.isDone(flags, roomIndex) : flags[floor.storyFlags[roomIndex]] === true;
}
/** The story an unfinished story room `roomIndex` plays now (-1 = none). */
export function getUnit3StoryIndexForRoom(floor: Unit3StoryFloor, flags: Unit3Flags, roomIndex: number): number {
  return floor.storyRooms ? floor.storyRooms.nextStory(flags) : roomIndex;
}

/**
 * Phase 6 Hotfix 2: every Unit 3 room-exploration floor (this registry — Floors 1, 2, 3, 5 and any later floor
 * added here; Floor 4's defense has its own screen) opens the final room only after full exploration
 * (getUnexploredRoomIds). Otherwise 카이든 says this line in the dialogue UI and the move is cancelled.
 */
export const UNIT3_FINAL_GATE_STORY: StorySequence = {
  id: "unit3-final-room-gate", title: "아직 탐색하지 못한 곳", replayable: true, skippable: false, dialogueSkip: false,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: { kaiden: CHAPTER3_STORY_ACTORS.kaiden },
  scenes: [{ id: "unit3-final-room-gate-scene", steps: [{
    id: "unit3-final-room-gate-kaiden", type: "dialogue", speakerId: "kaiden", speakerName: CHAPTER3_STORY_ACTORS.kaiden.name,
    activeActorId: "kaiden", expression: "default", text: "아직 탐색하지 못한 곳이 남아있다. 모든 곳을 탐색하고 돌아오자.", advanceMode: "click",
  }] }],
};

export function getUnit3StoryFloor(floorId: string): Unit3StoryFloor | null {
  return UNIT3_STORY_FLOORS[floorId] ?? null;
}

export function allUnit3StoryEventsDone(floor: Unit3StoryFloor, flags: Unit3Flags): boolean {
  return floor.storyFlags.every((flag) => flags[flag] === true);
}
