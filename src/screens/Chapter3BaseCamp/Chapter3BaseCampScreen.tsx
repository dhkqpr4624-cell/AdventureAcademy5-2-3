import { useEffect, useMemo, useRef, useState } from "react";
import type { ScreenId } from "../../app/routes";
import type { GameSaveState } from "../../save/saveStateAdapter";
import type { SaveReason } from "../../save/saveTypes";
import type { StorySequence } from "../../types/story";
import { CHAPTER3_BASE_CAMP_MAP, createChapter3BaseCampHitboxes, createChapter3BaseCampNpcs, type Chapter3CampTargetId } from "../../data/chapter3/chapter3BaseCamp";
import { BaseCampViewport, type BaseCampViewportController } from "../BaseCampScreen/BaseCampViewport";
import { StoryPlayer } from "../../game/story/StoryPlayer";
import { ShopPopup } from "../../components/ShopPopup";
import { InventoryPopup, getItemTooltipContent } from "../../components/InventoryPopup";
import { ItemTooltip } from "../../components/ItemTooltip";
import { scheduleUnit3DungeonPreload } from "../../game/chapter3/dungeonPreload";
import { UNIT3_FLOOR_ACHIEVEMENTS, claimUnit3SpecialReward, completeUnit3QuestWithSpecialReward, getUnit3FloorAchievement, getUnit3SpecialRewardStatus } from "../../game/chapter3/unit3Achievements";
import { ItemIcon } from "../../components/ItemIcon";
import { NpcQuestMarker } from "../../components/NpcQuestMarker";
import { purchaseShopItem } from "../../game/inventory/shopResolver";
import { recalculatePlayerMaxHp } from "../../game/inventory/inventoryState";
import { getItemDefinition } from "../../game/inventory/itemDefinitions";
import {
  UNIT3_FLOOR1_ACHIEVEMENT, UNIT3_FLOOR1_FLAGS, UNIT3_FLOOR1_QUEST_ID, UNIT3_FLOOR1_QUEST_TITLE, UNIT3_FLOOR1_REWARD, UNIT3_FLOOR1_TITLE,
  acceptUnit3Floor1Quest, completeUnit3Floor1Quest, getUnit3Floor1QuestPhase, hasFlag, markUnit3Flag,
} from "../../game/chapter3/unit3Floor1";
import {
  UNIT3_FLOOR1_ACTIVE_REMINDER_STORY, UNIT3_FLOOR1_AFTER_COMPLETE_STORY, UNIT3_FLOOR1_BASE_CAMP_RETURN_STORY, UNIT3_FLOOR1_KAIDEN_ACTIVE_STORY,
  UNIT3_FLOOR1_KAIDEN_TALK_STORY, UNIT3_FLOOR1_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR1_QUEST_COMPLETE_STORY, UNIT3_FLOOR1_QUEST_OFFER_STORY,
} from "../../data/chapter3/floor1Stories";
import {
  UNIT3_FLOOR2_ACHIEVEMENT, UNIT3_FLOOR2_FLAGS, UNIT3_FLOOR2_ID, UNIT3_FLOOR2_QUEST_ID, UNIT3_FLOOR2_QUEST_TITLE, UNIT3_FLOOR2_REWARD, UNIT3_FLOOR2_TITLE,
  acceptUnit3Floor2Quest, completeUnit3Floor2Quest, getUnit3Floor2QuestPhase,
} from "../../game/chapter3/unit3Floor2";
import {
  UNIT3_FLOOR2_ACTIVE_REMINDER_STORY, UNIT3_FLOOR2_AFTER_COMPLETE_STORY, UNIT3_FLOOR2_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR2_KAIDEN_TALK_STORY,
  UNIT3_FLOOR2_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR2_QUEST_COMPLETE_STORY, UNIT3_FLOOR2_QUEST_OFFER_STORY,
} from "../../data/chapter3/floor2Stories";
import { UNIT3_FLOOR1_ID } from "../../game/chapter3/unit3Floor1";
import {
  UNIT3_FLOOR3_ACHIEVEMENT, UNIT3_FLOOR3_FLAGS, UNIT3_FLOOR3_ID, UNIT3_FLOOR3_QUEST_ID, UNIT3_FLOOR3_QUEST_TITLE, UNIT3_FLOOR3_REWARD, UNIT3_FLOOR3_TITLE,
  acceptUnit3Floor3Quest, completeUnit3Floor3Quest, getUnit3Floor3QuestPhase, isKafAtBaseCamp,
} from "../../game/chapter3/unit3Floor3";
import {
  UNIT3_FLOOR3_DENEB_ACTIVE_STORY, UNIT3_FLOOR3_DENEB_AFTER_STORY, UNIT3_FLOOR3_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR3_KAIDEN_AFTER_STORY,
  UNIT3_FLOOR3_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR3_QUEST_COMPLETE_STORY, UNIT3_FLOOR3_QUEST_OFFER_STORY, UNIT3_KAF_BASE_TALK_STORY,
} from "../../data/chapter3/floor3Stories";
import {
  UNIT3_FLOOR4_ACHIEVEMENT, UNIT3_FLOOR4_FLAGS, UNIT3_FLOOR4_ID, UNIT3_FLOOR4_QUEST_ID, UNIT3_FLOOR4_QUEST_TITLE, UNIT3_FLOOR4_REWARD, UNIT3_FLOOR4_TITLE,
  acceptUnit3Floor4Quest, completeUnit3Floor4Quest, getUnit3Floor4QuestPhase, isLunaAtBaseCamp,
} from "../../game/chapter3/unit3Floor4";
import {
  UNIT3_FLOOR4_DENEB_ACTIVE_STORY, UNIT3_FLOOR4_DENEB_AFTER_STORY, UNIT3_FLOOR4_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR4_KAIDEN_AFTER_STORY,
  UNIT3_FLOOR4_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR4_QUEST_COMPLETE_STORY, UNIT3_FLOOR4_QUEST_OFFER_STORY, UNIT3_LUNA_BASE_TALK_STORY,
} from "../../data/chapter3/floor4Stories";
import { EMERGENCY_SUPPLY_STORY } from "../../data/chapter3/emergencySupplyStory";
import { applyEmergencySupply, evaluateEmergencySupply } from "../../game/chapter3/emergencySupply";
import { playRandomizedOneShot } from "../../game/audioOneShot";
import {
  UNIT3_FLOOR5_ACHIEVEMENT, UNIT3_FLOOR5_FLAGS, UNIT3_FLOOR5_ID, UNIT3_FLOOR5_QUEST_ID, UNIT3_FLOOR5_QUEST_TITLE, UNIT3_FLOOR5_REWARD, UNIT3_FLOOR5_TITLE,
  acceptUnit3Floor5Quest, completeUnit3Floor5Quest, getUnit3Floor5QuestPhase,
} from "../../game/chapter3/unit3Floor5";
import {
  UNIT3_FLOOR5_BASE_CAMP_RETURN_STORY, UNIT3_FLOOR5_DENEB_ACTIVE_STORY, UNIT3_FLOOR5_DENEB_AFTER_STORY, UNIT3_FLOOR5_KAIDEN_ACTIVE_STORY,
  UNIT3_FLOOR5_KAIDEN_AFTER_STORY, UNIT3_FLOOR5_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR5_QUEST_COMPLETE_STORY, UNIT3_FLOOR5_QUEST_OFFER_STORY,
  UNIT3_HOPE_D2_INTRO_STORY, UNIT3_HOPE_SPOTLIGHT_END_CHECKPOINT,
} from "../../data/chapter3/floor5Stories";
import {
  UNIT3_FLOOR6_ACHIEVEMENT, UNIT3_FLOOR6_FLAGS, UNIT3_FLOOR6_ID, UNIT3_FLOOR6_QUEST_ID, UNIT3_FLOOR6_QUEST_TITLE, UNIT3_FLOOR6_REWARD, UNIT3_FLOOR6_TITLE,
  acceptUnit3Floor6Quest, completeUnit3Floor6Quest, getUnit3Floor6QuestPhase,
} from "../../game/chapter3/unit3Floor6";
import {
  UNIT3_FLOOR6_DENEB_ACTIVE_STORY, UNIT3_FLOOR6_DENEB_AFTER_STORY, UNIT3_FLOOR6_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR6_KAIDEN_AFTER_STORY,
  UNIT3_FLOOR6_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR6_QUEST_COMPLETE_STORY, UNIT3_FLOOR6_QUEST_OFFER_STORY,
} from "../../data/chapter3/floor6Stories";
import {
  UNIT3_FLOOR7_ACHIEVEMENT, UNIT3_FLOOR7_FLAGS, UNIT3_FLOOR7_ID, UNIT3_FLOOR7_QUEST_ID, UNIT3_FLOOR7_QUEST_TITLE, UNIT3_FLOOR7_REWARD, UNIT3_FLOOR7_TITLE,
  acceptUnit3Floor7Quest, completeUnit3Floor7Quest, getUnit3Floor7QuestPhase, isAronTheoAtBaseCamp,
} from "../../game/chapter3/unit3Floor7";
import {
  UNIT3_FLOOR7_DENEB_ACTIVE_STORY, UNIT3_FLOOR7_DENEB_AFTER_STORY, UNIT3_FLOOR7_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR7_KAIDEN_AFTER_STORY,
  UNIT3_FLOOR7_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR7_QUEST_COMPLETE_STORY, UNIT3_FLOOR7_QUEST_OFFER_STORY, UNIT3_FLOOR7_ARON_CAMP_STORY, UNIT3_FLOOR7_THEO_CAMP_STORY,
} from "../../data/chapter3/floor7Stories";
import {
  UNIT3_FLOOR8_ACHIEVEMENT, UNIT3_FLOOR8_FLAGS, UNIT3_FLOOR8_ID, UNIT3_FLOOR8_QUEST_ID, UNIT3_FLOOR8_QUEST_TITLE, UNIT3_FLOOR8_REWARD, UNIT3_FLOOR8_TITLE,
  acceptUnit3Floor8Quest, completeUnit3Floor8Quest, getUnit3Floor8QuestPhase,
} from "../../game/chapter3/unit3Floor8";
import {
  UNIT3_FLOOR8_DENEB_ACTIVE_STORY, UNIT3_FLOOR8_DENEB_AFTER_STORY, UNIT3_FLOOR8_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR8_KAIDEN_AFTER_STORY,
  UNIT3_FLOOR8_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR8_QUEST_COMPLETE_STORY, UNIT3_FLOOR8_QUEST_OFFER_STORY,
} from "../../data/chapter3/floor8Stories";
import {
  UNIT3_FLOOR9_ACHIEVEMENT, UNIT3_FLOOR9_FLAGS, UNIT3_FLOOR9_ID, UNIT3_FLOOR9_QUEST_ID, UNIT3_FLOOR9_QUEST_TITLE, UNIT3_FLOOR9_REWARD, UNIT3_FLOOR9_TITLE,
  acceptUnit3Floor9Quest, completeUnit3Floor9Quest, getUnit3Floor9QuestPhase,
} from "../../game/chapter3/unit3Floor9";
import {
  UNIT3_FLOOR9_BASE_CAMP_RETURN_STORY, UNIT3_FLOOR9_CAMP_CUE_PREFIX, UNIT3_FLOOR9_DENEB_AFTER_STORY, UNIT3_FLOOR9_KAIDEN_ACTIVE_STORY,
  UNIT3_FLOOR9_KAIDEN_AFTER_STORY, UNIT3_FLOOR9_QUEST_ACCEPTED_CHECKPOINT, UNIT3_FLOOR9_QUEST_COMPLETE_STORY, UNIT3_FLOOR9_QUEST_OFFER_STORY,
} from "../../data/chapter3/floor9Stories";
import {
  UNIT3_FLOOR10_ACHIEVEMENTS, UNIT3_FLOOR10_ID, UNIT3_FLOOR10_QUEST_TITLE, UNIT3_FLOOR10_TITLE, FLOOR10_ENDING_ORDER,
  acceptUnit3Floor10Quest, getUnit3Floor10EndingsSeen, getUnit3Floor10QuestPhase,
} from "../../game/chapter3/unit3Floor10";
import { UNIT3_FLOOR10_DEPART_CHECKPOINT, createUnit3Floor10OfferStory } from "../../data/chapter3/floor10Stories";
import { getHopeTotal } from "../../game/hope/hopeSystem";
import { UNIT3_FLOOR5_STAGE_ID } from "../../data/chapter3/floor5Stories";
import { Unit3Floor5Stage } from "../../game/chapter3/Unit3Floor5Stage";
import { HOPE_D2_INTRO_FLAG, getHopeShownTotal, markHopeShown, needsHopeD2Intro, planHopeArrival } from "../../game/hope/hopeSystem";
import { HopeGauge, useHopeAbsorb } from "../../game/hope/HopeGauge";

type Unit3CampFloorId = typeof UNIT3_FLOOR1_ID | typeof UNIT3_FLOOR2_ID | typeof UNIT3_FLOOR3_ID | typeof UNIT3_FLOOR4_ID | typeof UNIT3_FLOOR5_ID | typeof UNIT3_FLOOR6_ID | typeof UNIT3_FLOOR7_ID | typeof UNIT3_FLOOR8_ID | typeof UNIT3_FLOOR9_ID | typeof UNIT3_FLOOR10_ID;
const UNIT3_CAMP_FLOORS: readonly Unit3CampFloorId[] = [UNIT3_FLOOR1_ID, UNIT3_FLOOR2_ID, UNIT3_FLOOR3_ID, UNIT3_FLOOR4_ID, UNIT3_FLOOR5_ID, UNIT3_FLOOR6_ID, UNIT3_FLOOR7_ID, UNIT3_FLOOR8_ID, UNIT3_FLOOR9_ID, UNIT3_FLOOR10_ID];
const CAMP_FLOOR_INFO: Record<Unit3CampFloorId, { label: string; title: string; questId: string; finalFlag: string }> = {
  [UNIT3_FLOOR1_ID]: { label: "던전 1층", title: UNIT3_FLOOR1_TITLE, questId: UNIT3_FLOOR1_QUEST_ID, finalFlag: UNIT3_FLOOR1_FLAGS.finalStory },
  [UNIT3_FLOOR2_ID]: { label: "던전 2층", title: UNIT3_FLOOR2_TITLE, questId: UNIT3_FLOOR2_QUEST_ID, finalFlag: UNIT3_FLOOR2_FLAGS.finalStory },
  [UNIT3_FLOOR3_ID]: { label: "던전 3층", title: UNIT3_FLOOR3_TITLE, questId: UNIT3_FLOOR3_QUEST_ID, finalFlag: UNIT3_FLOOR3_FLAGS.finalStory },
  [UNIT3_FLOOR4_ID]: { label: "던전 4층", title: UNIT3_FLOOR4_TITLE, questId: UNIT3_FLOOR4_QUEST_ID, finalFlag: UNIT3_FLOOR4_FLAGS.finalStory },
  [UNIT3_FLOOR5_ID]: { label: "던전 5층", title: UNIT3_FLOOR5_TITLE, questId: UNIT3_FLOOR5_QUEST_ID, finalFlag: UNIT3_FLOOR5_FLAGS.finalStory },
  [UNIT3_FLOOR6_ID]: { label: "던전 6층", title: UNIT3_FLOOR6_TITLE, questId: UNIT3_FLOOR6_QUEST_ID, finalFlag: UNIT3_FLOOR6_FLAGS.finalStory },
  [UNIT3_FLOOR7_ID]: { label: "던전 7층", title: UNIT3_FLOOR7_TITLE, questId: UNIT3_FLOOR7_QUEST_ID, finalFlag: UNIT3_FLOOR7_FLAGS.finalStory },
  [UNIT3_FLOOR8_ID]: { label: "던전 8층", title: UNIT3_FLOOR8_TITLE, questId: UNIT3_FLOOR8_QUEST_ID, finalFlag: UNIT3_FLOOR8_FLAGS.finalStory },
  [UNIT3_FLOOR9_ID]: { label: "던전 9층", title: UNIT3_FLOOR9_TITLE, questId: UNIT3_FLOOR9_QUEST_ID, finalFlag: UNIT3_FLOOR9_FLAGS.finalStory },
  // Phase 11: Floor 10 (final battle) — listed once its quest is accepted; replayable after a clear.
  [UNIT3_FLOOR10_ID]: { label: "던전 10층", title: UNIT3_FLOOR10_TITLE, questId: "quest-unit3-floor-10", finalFlag: "unit3-floor-10:boss-cleared" },
};
const HEAL_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/heal-sfx.mp3`;

type Props = {
  game: GameSaveState;
  updateGame: (update: (current: GameSaveState) => GameSaveState) => void;
  requestSave: (reason: SaveReason, immediate?: boolean) => void;
  onNavigate: (screen: ScreenId) => void;
  /** Opens the dungeon on the given Unit 3 floor. */
  onEnterDungeon: (floorId: Unit3CampFloorId) => void;
};

type ActiveStory = { sequence: StorySequence; kind: "offer" | "offer10" | "return" | "return5" | "return9" | "hopeD2" | "complete" | "talk" | "supply"; floor?: Unit3CampFloorId };

/**
 * Unit 3 base camp (Phase 2). Deneb, Kaiden, the supply crates and the dungeon entrance are clickable
 * (white pixel outline + pointer cursor on hover, hitboxes fitted to the visible pixels). The HP bar is not
 * shown here (dungeon only). The shop reuses the Unit 2 ShopPopup, inventory and gold logic unchanged.
 */
export function Chapter3BaseCampScreen({ game, updateGame, requestSave, onNavigate, onEnterDungeon }: Props) {
  const viewportRef = useRef<BaseCampViewportController>(null);
  // Phase 4: 카프 stands in the camp from the moment the Floor 3 event map ends (saved there, before the report).
  const kafAtCamp = isKafAtBaseCamp(game);
  // Phase 5: 루나 from the moment the Floor 4 story ends (saved there, before the report).
  const lunaAtCamp = isLunaAtBaseCamp(game);
  // Phase 8: 아론 · 테오 from the moment a successful Floor 7 ends (saved there, before the report).
  const aronTheoAtCamp = isAronTheoAtBaseCamp(game);
  // Phase 10 (G1): during the first return from Floor 9 only 카이든 + 데네브 stand; 카프 · 루나 · 테오 fade in on their
  // cues, then (scene end, played or skipped) the usual layout — the same NPC list, so nobody is ever duplicated.
  const [returnCast, setReturnCast] = useState<{ kaf: boolean; luna: boolean; theo: boolean } | null>(() =>
    hasFlag(game.firstObjectiveEventSeen, UNIT3_FLOOR9_FLAGS.finalStory) && !hasFlag(game.firstObjectiveEventSeen, UNIT3_FLOOR9_FLAGS.baseCampReturn) ? { kaf: false, luna: false, theo: false } : null);
  const npcViews = useMemo(() => createChapter3BaseCampNpcs(returnCast
    ? { kaf: kafAtCamp && returnCast.kaf, luna: lunaAtCamp && returnCast.luna, aronTheo: false, theo: aronTheoAtCamp && returnCast.theo }
    : { kaf: kafAtCamp, luna: lunaAtCamp, aronTheo: aronTheoAtCamp }), [kafAtCamp, lunaAtCamp, aronTheoAtCamp, returnCast]);
  const hitboxes = useMemo(() => createChapter3BaseCampHitboxes(npcViews), [npcViews]);
  const [hovered, setHovered] = useState<Chapter3CampTargetId | null>(null);
  const [story, setStory] = useState<ActiveStory | null>(null);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopMessage, setShopMessage] = useState("");
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [achievementOpen, setAchievementOpen] = useState(false);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [rewardFloor, setRewardFloor] = useState<Unit3CampFloorId>(UNIT3_FLOOR1_ID);
  const [floorSelectOpen, setFloorSelectOpen] = useState(false);
  /** final hotfix: the floor whose full title is shown under the number buttons (pointer / focus) */
  const [floorHint, setFloorHint] = useState<Unit3CampFloorId | null>(null);
  const [supplyGrant, setSupplyGrant] = useState<number | null>(null);
  const floor1Phase = getUnit3Floor1QuestPhase(game);
  const floor2Phase = getUnit3Floor2QuestPhase(game);
  const floor3Phase = getUnit3Floor3QuestPhase(game);
  const floor4Phase = getUnit3Floor4QuestPhase(game);
  const floor5Phase = getUnit3Floor5QuestPhase(game);
  const floor6Phase = getUnit3Floor6QuestPhase(game);
  const floor7Phase = getUnit3Floor7QuestPhase(game);
  const floor8Phase = getUnit3Floor8QuestPhase(game);
  const floor9Phase = getUnit3Floor9QuestPhase(game);
  /** Deneb / Kaiden / tracker follow Floor 1 until its quest is completed, then Floor 2 (Phase 3), then Floor 3 (Phase 4). */
  const campFloor: Unit3CampFloorId = floor8Phase === "completed" && floor9Phase !== "locked" ? UNIT3_FLOOR9_ID
    : floor7Phase === "completed" && floor8Phase !== "locked" ? UNIT3_FLOOR8_ID
    : floor6Phase === "completed" && floor7Phase !== "locked" ? UNIT3_FLOOR7_ID
    : floor5Phase === "completed" && floor6Phase !== "locked" ? UNIT3_FLOOR6_ID
    : floor4Phase === "completed" && floor5Phase !== "locked" ? UNIT3_FLOOR5_ID
    : floor3Phase === "completed" && floor4Phase !== "locked" ? UNIT3_FLOOR4_ID
    : floor2Phase === "completed" && floor3Phase !== "locked" ? UNIT3_FLOOR3_ID
    : floor1Phase === "completed" && floor2Phase !== "locked" ? UNIT3_FLOOR2_ID : UNIT3_FLOOR1_ID;
  const questPhase = campFloor === UNIT3_FLOOR9_ID ? floor9Phase as Exclude<typeof floor9Phase, "locked">
    : campFloor === UNIT3_FLOOR8_ID ? floor8Phase as Exclude<typeof floor8Phase, "locked">
    : campFloor === UNIT3_FLOOR7_ID ? floor7Phase as Exclude<typeof floor7Phase, "locked">
    : campFloor === UNIT3_FLOOR6_ID ? floor6Phase as Exclude<typeof floor6Phase, "locked">
    : campFloor === UNIT3_FLOOR5_ID ? floor5Phase as Exclude<typeof floor5Phase, "locked">
    : campFloor === UNIT3_FLOOR4_ID ? floor4Phase as Exclude<typeof floor4Phase, "locked">
    : campFloor === UNIT3_FLOOR3_ID ? floor3Phase as Exclude<typeof floor3Phase, "locked">
    : campFloor === UNIT3_FLOOR2_ID ? floor2Phase as Exclude<typeof floor2Phase, "locked"> : floor1Phase;
  /** Floor 3's quest is offered and reported to 카이든 (script); Floors 1–2 to 데네브. */
  // Phase 9 Hotfix 1: Floor 8 is offered by and reported to 아론 (the report is still spoken by 테오).
  // Phase 10: Floor 9 is offered by and reported to 카이든.
  /** Phase 11: once Floor 9's quest is completed, 데네브 offers Floor 10 (the final battle; replayable after a clear). */
  const floor10Phase = getUnit3Floor10QuestPhase(game);
  const floor10Open = floor10Phase !== "locked";
  const departRef = useRef(false);
  const questGiver: "deneb" | "kaiden" | "aron" = floor10Open ? "deneb" : campFloor === UNIT3_FLOOR3_ID || campFloor === UNIT3_FLOOR9_ID ? "kaiden"
    : campFloor === UNIT3_FLOOR8_ID ? "aron" : "deneb";

  /**
   * Phase 6 · arrival sequence (once per camp visit): ① the 소망 absorb animation when the total rose since the
   * gauge was last shown (the new total is saved FIRST — the animation only moves the displayed number) →
   * ② the 소망 explanation (once per player, after Floor 1) → ③ the first-return scenes (Floor 1 narration,
   * Floor 5 루나·카프) → then the usual quest talk. Each auto scene writes its flag when it ends (played or skipped).
   */
  const arrival = useRef(planHopeArrival(game));
  const autoQueue = useRef<ActiveStory[]>([]);
  /** Phase 6 Hotfix: 소망 gauge spotlight (Dungeon 2 explanation) — display only; gone with the camp on unmount. */
  const [hopeSpotlight, setHopeSpotlight] = useState(false);
  const [spotlightInstant, setSpotlightInstant] = useState(false);
  const hopeSpotlightRef = useRef(false);
  hopeSpotlightRef.current = hopeSpotlight;
  const playNextAuto = () => {
    const next = autoQueue.current.shift();
    if (next?.kind === "return9") setReturnCast({ kaf: false, luna: false, theo: false });
    if (next) setStory(next);
  };
  const hope = useHopeAbsorb({
    from: arrival.current.from, to: arrival.current.to, animate: arrival.current.animate,
    getSource: () => document.querySelector(".chapter3-base-camp-screen .hitbox-dungeonEntrance")?.getBoundingClientRect() ?? null,
    onDone: () => {
      const state = gameRef.current;
      const queue: ActiveStory[] = [];
      // Event I: first return after the Floor 1 final story — a short narration (민수 escorted to the protected area).
      if (hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR1_FLAGS.finalStory) && !hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR1_FLAGS.baseCampReturn)) {
        queue.push({ sequence: UNIT3_FLOOR1_BASE_CAMP_RETURN_STORY, kind: "return" });
      }
      if (hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR5_FLAGS.finalStory) && !hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR5_FLAGS.baseCampReturn)) {
        queue.push({ sequence: UNIT3_FLOOR5_BASE_CAMP_RETURN_STORY, kind: "return5" });
      }
      // Phase 7: back from the Floor 6 hideout — after the 소망 absorb the quest-completion talk follows at once
      // (script order); until it is reported it plays again on the next camp arrival.
      if (getUnit3Floor6QuestPhase(state) === "readyToComplete" && !state.rewardClaimed[UNIT3_FLOOR6_QUEST_ID]) {
        queue.push({ sequence: UNIT3_FLOOR6_QUEST_COMPLETE_STORY, kind: "complete", floor: UNIT3_FLOOR6_ID });
      }
      // Phase 8: back from a successful Floor 7 — the completion talk follows the 소망 absorb (until reported).
      if (getUnit3Floor7QuestPhase(state) === "readyToComplete" && !state.rewardClaimed[UNIT3_FLOOR7_QUEST_ID]) {
        queue.push({ sequence: UNIT3_FLOOR7_QUEST_COMPLETE_STORY, kind: "complete", floor: UNIT3_FLOOR7_ID });
      }
      // Phase 10: back from the Floor 9 final room — the first-return scene (once, persisted), then 카이든's
      // completion talk (until reported). Both follow the 소망 absorb; neither blocks the NPCs after it ends.
      if (hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR9_FLAGS.finalStory) && !hasFlag(state.firstObjectiveEventSeen, UNIT3_FLOOR9_FLAGS.baseCampReturn)) {
        queue.push({ sequence: UNIT3_FLOOR9_BASE_CAMP_RETURN_STORY, kind: "return9" });
      }
      if (getUnit3Floor9QuestPhase(state) === "readyToComplete" && !state.rewardClaimed[UNIT3_FLOOR9_QUEST_ID]) {
        queue.push({ sequence: UNIT3_FLOOR9_QUEST_COMPLETE_STORY, kind: "complete", floor: UNIT3_FLOOR9_ID });
      }
      autoQueue.current = queue;
      playNextAuto();
    },
  });
  const gameRef = useRef(game);
  gameRef.current = game;
  useEffect(() => {
    // the total being shown now is saved before any animation (a reload never replays the same increase)
    if (getHopeShownTotal(game) !== arrival.current.to) { updateGame((state) => markHopeShown(state, arrival.current.to)); requestSave("baseCampEntered", true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const busy = story !== null || shopOpen || inventoryOpen || achievementOpen || rewardOpen || floorSelectOpen || supplyGrant !== null || hope.running;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const openTarget = (target: Chapter3CampTargetId) => {
    if (busy) return;
    setHovered(null);
    if (target === "supply") {
      // Emergency support first (only when the student truly cannot afford the current floor), then the shop.
      if (evaluateEmergencySupply(game).grant > 0) { setStory({ sequence: EMERGENCY_SUPPLY_STORY, kind: "supply" }); return; }
      setShopMessage(""); setShopOpen(true); return;
    }
    if (target === "dungeonEntrance") {
      // Phase 3 hotfix: choosing a floor and entering it are separate steps — the entrance always opens the
      // floor list (every unlocked floor, whatever quest is in progress); only a button in that list enters.
      if (enterableFloors().length === 0) { setNotice("데네브와 먼저 이야기해 보세요."); return; }
      setFloorSelectOpen(true);
      return;
    }
    if (target === "kaf") { setStory({ sequence: UNIT3_KAF_BASE_TALK_STORY, kind: "talk" }); return; }
    if (target === "luna") { setStory({ sequence: UNIT3_LUNA_BASE_TALK_STORY, kind: "talk" }); return; }
    if (target === "aron") {
      // Phase 9: 아론 offers Floor 8 (after Floor 7 is completed); otherwise his usual camp role.
      if (campFloor === UNIT3_FLOOR8_ID && questPhase === "notAccepted") { setStory({ sequence: UNIT3_FLOOR8_QUEST_OFFER_STORY, kind: "offer", floor: campFloor }); return; }
      if (campFloor === UNIT3_FLOOR8_ID && questPhase === "readyToComplete") { setStory({ sequence: UNIT3_FLOOR8_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor }); return; }
      setStory({ sequence: UNIT3_FLOOR7_ARON_CAMP_STORY, kind: "talk" }); return;
    }
    if (target === "theo") { setStory({ sequence: UNIT3_FLOOR7_THEO_CAMP_STORY, kind: "talk" }); return; }
    if (floor10Open && target === "deneb") {
      // Phase 11: the Floor 10 offer — with the ending notice and the live 소망 score — every time (also to replay).
      setStory({ sequence: createUnit3Floor10OfferStory(getHopeTotal(game)), kind: "offer10" });
      return;
    }
    if (campFloor === UNIT3_FLOOR9_ID) {
      // Phase 10: Floor 9 is offered and reported to 카이든 (script); 데네브 only talks.
      if (target === "kaiden") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR9_QUEST_OFFER_STORY, kind: "offer", floor: campFloor });
        else if (questPhase === "readyToComplete") setStory({ sequence: UNIT3_FLOOR9_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR9_KAIDEN_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR9_KAIDEN_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR9_DENEB_AFTER_STORY : UNIT3_FLOOR8_DENEB_AFTER_STORY, kind: "talk" });
      }
      return;
    }
    if (campFloor === UNIT3_FLOOR8_ID) {
      // Phase 9 Hotfix 1: Floor 8 is offered and reported to 아론 (above) — 데네브 only talks, never completes it.
      if (target === "deneb") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR7_DENEB_AFTER_STORY, kind: "talk" });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR8_DENEB_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR8_DENEB_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR8_KAIDEN_AFTER_STORY : questPhase === "notAccepted" ? UNIT3_FLOOR7_KAIDEN_AFTER_STORY : UNIT3_FLOOR8_KAIDEN_ACTIVE_STORY, kind: "talk" });
      }
      return;
    }
    if (campFloor === UNIT3_FLOOR7_ID) {
      // Phase 8: Floor 7 is offered and reported to 데네브 (script).
      if (target === "deneb") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR7_QUEST_OFFER_STORY, kind: "offer", floor: campFloor });
        else if (questPhase === "readyToComplete") setStory({ sequence: UNIT3_FLOOR7_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR7_DENEB_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR7_DENEB_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR7_KAIDEN_AFTER_STORY : UNIT3_FLOOR7_KAIDEN_ACTIVE_STORY, kind: "talk" });
      }
      return;
    }
    if (campFloor === UNIT3_FLOOR6_ID) {
      // Phase 7: Floor 6 is offered and reported to 데네브 (script).
      if (target === "deneb") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR6_QUEST_OFFER_STORY, kind: "offer", floor: campFloor });
        else if (questPhase === "readyToComplete") setStory({ sequence: UNIT3_FLOOR6_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR6_DENEB_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR6_DENEB_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR6_KAIDEN_AFTER_STORY : UNIT3_FLOOR6_KAIDEN_ACTIVE_STORY, kind: "talk" });
      }
      return;
    }
    if (campFloor === UNIT3_FLOOR5_ID) {
      // Phase 6: Floor 5 is offered and reported to 데네브 (script).
      if (target === "deneb") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR5_QUEST_OFFER_STORY, kind: "offer", floor: campFloor });
        else if (questPhase === "readyToComplete") setStory({ sequence: UNIT3_FLOOR5_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR5_DENEB_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR5_DENEB_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR5_KAIDEN_AFTER_STORY : UNIT3_FLOOR5_KAIDEN_ACTIVE_STORY, kind: "talk" });
      }
      return;
    }
    if (campFloor === UNIT3_FLOOR4_ID) {
      // Phase 5: Floor 4 is offered and reported to 데네브 (script).
      if (target === "deneb") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR4_QUEST_OFFER_STORY, kind: "offer", floor: campFloor });
        else if (questPhase === "readyToComplete") setStory({ sequence: UNIT3_FLOOR4_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR4_DENEB_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR4_DENEB_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR4_KAIDEN_AFTER_STORY : UNIT3_FLOOR4_KAIDEN_ACTIVE_STORY, kind: "talk" });
      }
      return;
    }
    if (campFloor === UNIT3_FLOOR3_ID) {
      if (target === "kaiden") {
        if (questPhase === "notAccepted") setStory({ sequence: UNIT3_FLOOR3_QUEST_OFFER_STORY, kind: "offer", floor: campFloor });
        else if (questPhase === "readyToComplete") setStory({ sequence: UNIT3_FLOOR3_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
        else if (questPhase === "active") setStory({ sequence: UNIT3_FLOOR3_KAIDEN_ACTIVE_STORY, kind: "talk" });
        else setStory({ sequence: UNIT3_FLOOR3_KAIDEN_AFTER_STORY, kind: "talk" });
      } else {
        setStory({ sequence: questPhase === "completed" ? UNIT3_FLOOR3_DENEB_AFTER_STORY : UNIT3_FLOOR3_DENEB_ACTIVE_STORY, kind: "talk" });
      }
      return;
    }
    const floor2 = campFloor === UNIT3_FLOOR2_ID;
    const offer = floor2 ? UNIT3_FLOOR2_QUEST_OFFER_STORY : UNIT3_FLOOR1_QUEST_OFFER_STORY;
    if (floor2 && needsHopeD2Intro(game, questPhase)) {
      // Phase 6 Hotfix: the 소망 explanation (gauge spotlight) plays once right before the first Dungeon 2 offer.
      setSpotlightInstant(false);
      setHopeSpotlight(true);
      setStory({ sequence: UNIT3_HOPE_D2_INTRO_STORY, kind: "hopeD2", floor: campFloor });
      return;
    }
    if (target === "deneb") {
      if (questPhase === "notAccepted") setStory({ sequence: offer, kind: "offer", floor: campFloor });
      else if (questPhase === "readyToComplete") setStory({ sequence: floor2 ? UNIT3_FLOOR2_QUEST_COMPLETE_STORY : UNIT3_FLOOR1_QUEST_COMPLETE_STORY, kind: "complete", floor: campFloor });
      else if (questPhase === "active") setStory({ sequence: floor2 ? UNIT3_FLOOR2_ACTIVE_REMINDER_STORY : UNIT3_FLOOR1_ACTIVE_REMINDER_STORY, kind: "talk" });
      else setStory({ sequence: floor2 ? UNIT3_FLOOR2_AFTER_COMPLETE_STORY : UNIT3_FLOOR1_AFTER_COMPLETE_STORY, kind: "talk" });
      return;
    }
    if (questPhase === "notAccepted") setStory({ sequence: offer, kind: "offer", floor: campFloor });
    else if (questPhase === "completed") setStory({ sequence: floor2 ? UNIT3_FLOOR2_KAIDEN_TALK_STORY : UNIT3_FLOOR1_KAIDEN_TALK_STORY, kind: "talk" });
    else setStory({ sequence: floor2 ? UNIT3_FLOOR2_KAIDEN_ACTIVE_STORY : UNIT3_FLOOR1_KAIDEN_ACTIVE_STORY, kind: "talk" });
  };

  /** Floors whose quest was accepted (unlocked) — offered by the entrance when nothing is pending. */
  const enterableFloors = (): Unit3CampFloorId[] =>
    UNIT3_CAMP_FLOORS.filter((floorId) => game.floorUnlockState.unlockedFloorIds.includes(floorId));

  // Phase 3 hotfix: warm the dungeon (code, street models, monsters, weapon VFX) while the student is in the camp.
  // Scheduled once per camp visit, idle-time only; cancelled when the camp unmounts.
  useEffect(() => scheduleUnit3DungeonPreload(
    enterableFloors(),
    game.inventoryState.equippedItemIds.weaponSkin ?? null,
    // floors whose story (illustrations) is still ahead: accepted and the final story not seen yet
    UNIT3_CAMP_FLOORS.filter((floorId) => game.questState[CAMP_FLOOR_INFO[floorId].questId] === "active"
      && !game.firstObjectiveEventSeen[CAMP_FLOOR_INFO[floorId].finalFlag]),
  ), []);

  const finishStory = () => {
    const current = story;
    setStory(null);
    if (!current) return;
    if (current.kind === "offer10") {
      // Phase 11 hotfix 2: ① 출발하겠습니다 → accepted + saved, the player stays in the camp and enters Floor 10
      // through the dungeon entrance like every other floor; ② 조금 더 준비하겠습니다 → nothing is accepted
      if (departRef.current) {
        departRef.current = false;
        requestSave("questAccepted", true);
      }
      return;
    }
    if (current.kind === "hopeD2") {
      // Phase 6 Hotfix: seen once (played or skipped); the gauge spotlight ends at once if still on (skip), then
      // the untouched Dungeon 2 quest offer follows.
      if (hopeSpotlightRef.current) setSpotlightInstant(true);
      setHopeSpotlight(false);
      updateGame((state) => markUnit3Flag(state, HOPE_D2_INTRO_FLAG));
      requestSave("storyCompleted", true);
      setStory({ sequence: UNIT3_FLOOR2_QUEST_OFFER_STORY, kind: "offer", floor: UNIT3_FLOOR2_ID });
    } else if (current.kind === "return9") {
      setReturnCast(null); // the usual camp layout
      updateGame((state) => markUnit3Flag(state, UNIT3_FLOOR9_FLAGS.baseCampReturn));
      requestSave("storyCompleted", true);
      playNextAuto();
    } else if (current.kind === "return" || current.kind === "return5") {
      const flag = current.kind === "return" ? UNIT3_FLOOR1_FLAGS.baseCampReturn : UNIT3_FLOOR5_FLAGS.baseCampReturn;
      updateGame((state) => markUnit3Flag(state, flag));
      requestSave("storyCompleted", true);
      playNextAuto();
    } else if (current.kind === "complete") {
      setRewardFloor(current.floor ?? UNIT3_FLOOR1_ID);
      setRewardOpen(true);
    } else if (current.kind === "supply") {
      // Potions are handed out only after the last line, re-evaluated against the latest state (no duplicates).
      let granted = 0;
      updateGame((state) => { const result = applyEmergencySupply(state); granted = result.granted; return result.state; });
      requestSave("itemAcquired", true);
      if (granted > 0) playRandomizedOneShot(HEAL_SFX_URL);
      setSupplyGrant(granted);
    } else {
      requestSave("npcDialogueCompleted");
    }
  };

  const claimReward = () => {
    // Phase 4: the special item comes with the quest reward when its correct-answer condition is already met.
    updateGame((state) => completeUnit3QuestWithSpecialReward(state, rewardFloor,
      rewardFloor === UNIT3_FLOOR9_ID ? completeUnit3Floor9Quest : rewardFloor === UNIT3_FLOOR8_ID ? completeUnit3Floor8Quest : rewardFloor === UNIT3_FLOOR7_ID ? completeUnit3Floor7Quest : rewardFloor === UNIT3_FLOOR6_ID ? completeUnit3Floor6Quest : rewardFloor === UNIT3_FLOOR5_ID ? completeUnit3Floor5Quest : rewardFloor === UNIT3_FLOOR4_ID ? completeUnit3Floor4Quest : rewardFloor === UNIT3_FLOOR3_ID ? completeUnit3Floor3Quest : rewardFloor === UNIT3_FLOOR2_ID ? completeUnit3Floor2Quest : completeUnit3Floor1Quest));
    requestSave("questCompleted", true);
  };

  const buyItem = (itemId: string) => {
    const result = purchaseShopItem(game.inventoryState, game.playerState.gold, itemId);
    if (!result.success) {
      setShopMessage(result.reason === "maxQuantity" ? "이미 최대 개수만큼 보유하고 있습니다." : "Gold가 부족합니다.");
      return;
    }
    updateGame((state) => ({ ...state, inventoryState: result.inventory, playerState: { ...state.playerState, gold: result.gold } }));
    setShopMessage("구매했습니다.");
    requestSave("shopUsed");
  };

  /** Achievement window "받기": re-checked against the latest state inside updateGame, so double clicks grant once. */
  const claimSpecialReward = (floorId: string) => {
    const spec = getUnit3FloorAchievement(floorId);
    if (!spec || !getUnit3SpecialRewardStatus(game, spec).canClaim) return;
    updateGame((state) => claimUnit3SpecialReward(state, floorId));
    requestSave("itemAcquired", true);
  };

  const marker = floor10Open ? (floor10Phase === "notAccepted" ? "available" : null)
    : questPhase === "notAccepted" ? "available" : questPhase === "readyToComplete" ? "readyToComplete" : null;
  const rewardSpec = rewardFloor === UNIT3_FLOOR9_ID
    ? { questId: UNIT3_FLOOR9_QUEST_ID, title: UNIT3_FLOOR9_QUEST_TITLE, reward: UNIT3_FLOOR9_REWARD, achievement: UNIT3_FLOOR9_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR8_ID
    ? { questId: UNIT3_FLOOR8_QUEST_ID, title: UNIT3_FLOOR8_QUEST_TITLE, reward: UNIT3_FLOOR8_REWARD, achievement: UNIT3_FLOOR8_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR7_ID
    ? { questId: UNIT3_FLOOR7_QUEST_ID, title: UNIT3_FLOOR7_QUEST_TITLE, reward: UNIT3_FLOOR7_REWARD, achievement: UNIT3_FLOOR7_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR6_ID
    ? { questId: UNIT3_FLOOR6_QUEST_ID, title: UNIT3_FLOOR6_QUEST_TITLE, reward: UNIT3_FLOOR6_REWARD, achievement: UNIT3_FLOOR6_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR5_ID
    ? { questId: UNIT3_FLOOR5_QUEST_ID, title: UNIT3_FLOOR5_QUEST_TITLE, reward: UNIT3_FLOOR5_REWARD, achievement: UNIT3_FLOOR5_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR4_ID
    ? { questId: UNIT3_FLOOR4_QUEST_ID, title: UNIT3_FLOOR4_QUEST_TITLE, reward: UNIT3_FLOOR4_REWARD, achievement: UNIT3_FLOOR4_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR3_ID
    ? { questId: UNIT3_FLOOR3_QUEST_ID, title: UNIT3_FLOOR3_QUEST_TITLE, reward: UNIT3_FLOOR3_REWARD, achievement: UNIT3_FLOOR3_ACHIEVEMENT }
    : rewardFloor === UNIT3_FLOOR2_ID
    ? { questId: UNIT3_FLOOR2_QUEST_ID, title: UNIT3_FLOOR2_QUEST_TITLE, reward: UNIT3_FLOOR2_REWARD, achievement: UNIT3_FLOOR2_ACHIEVEMENT }
    : { questId: UNIT3_FLOOR1_QUEST_ID, title: UNIT3_FLOOR1_QUEST_TITLE, reward: UNIT3_FLOOR1_REWARD, achievement: UNIT3_FLOOR1_ACHIEVEMENT };
  const rewardClaimed = Boolean(game.rewardClaimed[rewardSpec.questId]);
  const rewardWeapon = getItemDefinition(rewardSpec.reward.weaponItemId)!;
  const rewardSpecialSpec = getUnit3FloorAchievement(rewardFloor);
  const rewardSpecial = rewardSpecialSpec ? getUnit3SpecialRewardStatus(game, rewardSpecialSpec) : null;
  /** granted with this report (condition met now) or already received */
  const rewardSpecialEarned = Boolean(rewardSpecial && (rewardSpecial.claimed || rewardSpecial.progress >= rewardSpecial.required));
  const smallPotion = getItemDefinition("potion-small")!;
  const campQuestTitle = campFloor === UNIT3_FLOOR9_ID ? UNIT3_FLOOR9_QUEST_TITLE : campFloor === UNIT3_FLOOR8_ID ? UNIT3_FLOOR8_QUEST_TITLE : campFloor === UNIT3_FLOOR7_ID ? UNIT3_FLOOR7_QUEST_TITLE : campFloor === UNIT3_FLOOR6_ID ? UNIT3_FLOOR6_QUEST_TITLE : campFloor === UNIT3_FLOOR5_ID ? UNIT3_FLOOR5_QUEST_TITLE : campFloor === UNIT3_FLOOR4_ID ? UNIT3_FLOOR4_QUEST_TITLE : campFloor === UNIT3_FLOOR3_ID ? UNIT3_FLOOR3_QUEST_TITLE : campFloor === UNIT3_FLOOR2_ID ? UNIT3_FLOOR2_QUEST_TITLE : UNIT3_FLOOR1_QUEST_TITLE;
  const campFloorLabel = `${CAMP_FLOOR_INFO[campFloor].label} · ${CAMP_FLOOR_INFO[campFloor].title}`;
  const giverName = questGiver === "kaiden" ? "카이든" : questGiver === "aron" ? "아론" : "데네브";

  const overlay = (
    <>
      {(Object.keys(hitboxes) as Chapter3CampTargetId[]).map((target) => {
        const box = hitboxes[target as keyof typeof hitboxes];
        if (!box) return null;
        const label = target === "deneb" ? "데네브와 대화하기" : target === "kaiden" ? "카이든과 대화하기" : target === "kaf" ? "카프와 대화하기" : target === "luna" ? "루나와 대화하기" : target === "aron" ? "아론과 대화하기" : target === "theo" ? "테오와 대화하기" : target === "supply" ? "보급물품 상점 열기" : "던전 입구로 들어가기";
        return (
          <button
            key={target}
            type="button"
            className={`chapter3-camp-hitbox hitbox-${target}`}
            style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
            disabled={busy}
            aria-label={label}
            onClick={() => openTarget(target)}
            onPointerEnter={() => setHovered(target)}
            onPointerLeave={() => setHovered((current) => current === target ? null : current)}
            onFocus={() => setHovered(target)}
            onBlur={() => setHovered((current) => current === target ? null : current)}
          >
            {target === questGiver && marker && <NpcQuestMarker displayName={giverName} marker={marker} />}
          </button>
        );
      })}
    </>
  );

  return (
    <main className={`game-screen base-camp-screen chapter3-base-camp-screen ${hovered && !busy ? "is-hovering-target" : ""} ${returnCast ? "is-floor9-return" : ""}`} data-testid="chapter3-base-camp">
      <BaseCampViewport
        ref={viewportRef}
        map={CHAPTER3_BASE_CAMP_MAP}
        mode="play"
        focusPointId="campCenter"
        selectedRegionId={null}
        onSelectRegion={() => undefined}
        interactionsDisabled
        npcViews={npcViews}
        viewHighlightId={busy ? null : hovered}
        worldOverlay={overlay}
        fitWorldWidth
        letterboxColor="rgb(36, 126, 218)"
      />
      <aside className="current-quest-tracker chapter3-camp-status" aria-live="polite">
        <p className="eyebrow">현재 퀘스트</p>
        {floor10Open ? <>
          {floor10Phase === "notAccepted" && <><strong>베이스캠프</strong><span>데네브가 이야기를 나누고 싶어 합니다.</span></>}
          {floor10Phase === "active" && <><strong>{UNIT3_FLOOR10_QUEST_TITLE}</strong><span>던전 10층 · {UNIT3_FLOOR10_TITLE}</span><small>진행 중</small></>}
          {floor10Phase === "completed" && <><strong>{UNIT3_FLOOR10_QUEST_TITLE}</strong><span>완료</span></>}
        </> : <>
        {questPhase === "notAccepted" && <><strong>베이스캠프</strong><span>{questGiver === "kaiden" ? "카이든이" : questGiver === "aron" ? "아론이" : "데네브가"} 이야기를 나누고 싶어 합니다.</span></>}
        {questPhase === "active" && <><strong>{campQuestTitle}</strong><span>{campFloorLabel}</span><small>진행 중</small></>}
        {questPhase === "readyToComplete" && <><strong>{campQuestTitle}</strong><span>{giverName}에게 결과를 보고하세요.</span><small>완료 보고 가능</small></>}
        {questPhase === "completed" && <><strong>{campQuestTitle}</strong><span>완료</span></>}
        </>}
      </aside>
      {!story && (
        <div className="utility-button-row chapter3-utility-buttons">
          <button type="button" className="inventory-open-button" disabled={busy} onClick={() => setInventoryOpen(true)}>
            <img src={`${import.meta.env.BASE_URL}assets/ui/inventory.png`} alt="" aria-hidden="true" draggable={false} />
            <span className="visually-hidden">인벤토리</span>
          </button>
          <button type="button" className="achievement-open-button" disabled={busy} onClick={() => setAchievementOpen(true)}>
            <img src={`${import.meta.env.BASE_URL}assets/ui/achievement.png`} alt="" aria-hidden="true" draggable={false} />
            <span className="visually-hidden">업적</span>
          </button>
        </div>
      )}
      {notice && <div className="chapter3-camp-notice" role="status">{notice}</div>}
      {story && (
        <div className="base-camp-story-overlay chapter3-camp-story-overlay">
          <StoryPlayer
            key={story.sequence.id}
            sequence={story.sequence}
            playerName={game.playerState.name || "플레이어"}
            presentationMode="baseCampOverlay"
            onNavigate={() => undefined}
            // Phase 9: the Floor 8 offer replays the Floor 5 "…아파…" record moment briefly (Floor 5 stage phases).
            stageRenderers={{ [UNIT3_FLOOR5_STAGE_ID]: (phase: string) => <Unit3Floor5Stage phase={phase} /> }}
            onCheckpointReached={(_storyId, checkpointId) => {
              if (checkpointId === UNIT3_HOPE_SPOTLIGHT_END_CHECKPOINT) { hopeSpotlightRef.current = false; setHopeSpotlight(false); return; }
              if (checkpointId === UNIT3_FLOOR10_DEPART_CHECKPOINT) {
                updateGame((state) => acceptUnit3Floor10Quest(state));
                departRef.current = true;
                return;
              }
              if (checkpointId === UNIT3_FLOOR1_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor1Quest(state));
              else if (checkpointId === UNIT3_FLOOR2_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor2Quest(state));
              else if (checkpointId === UNIT3_FLOOR3_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor3Quest(state));
              else if (checkpointId === UNIT3_FLOOR4_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor4Quest(state));
              else if (checkpointId === UNIT3_FLOOR5_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor5Quest(state));
              else if (checkpointId === UNIT3_FLOOR6_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor6Quest(state));
              else if (checkpointId === UNIT3_FLOOR7_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor7Quest(state));
              else if (checkpointId === UNIT3_FLOOR8_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor8Quest(state));
              else if (checkpointId === UNIT3_FLOOR9_QUEST_ACCEPTED_CHECKPOINT) updateGame((state) => acceptUnit3Floor9Quest(state));
              else if (checkpointId.startsWith(UNIT3_FLOOR9_CAMP_CUE_PREFIX)) {
                const who = checkpointId.slice(UNIT3_FLOOR9_CAMP_CUE_PREFIX.length) as "kaf" | "luna" | "theo";
                setReturnCast((cast) => cast ? { ...cast, [who]: true } : cast);
                return;
              }
              else return;
              requestSave("questAccepted", true);
            }}
            onComplete={finishStory}
          />
        </div>
      )}
      {shopOpen && <ShopPopup eyebrow="SUPPLY" title="보급물품" inventory={game.inventoryState} gold={game.playerState.gold} message={shopMessage} onBuy={buyItem} onClose={() => setShopOpen(false)} />}
      {inventoryOpen && <InventoryPopup
        inventory={game.inventoryState}
        gold={game.playerState.gold}
        onClose={() => setInventoryOpen(false)}
        onEquipmentChange={(slot, itemId) => {
          updateGame((state) => {
            const nextInventory = { ...state.inventoryState, equippedItemIds: { ...state.inventoryState.equippedItemIds, [slot]: itemId } };
            return { ...state, inventoryState: nextInventory, playerState: recalculatePlayerMaxHp(state.playerState, state.inventoryState, nextInventory) };
          });
          requestSave("equipmentChanged");
        }}
      />}
      {achievementOpen && (
        <div className="pixel-popup-backdrop achievement-backdrop" role="presentation">
          <section className="achievement-popup chapter3-achievement-popup" role="dialog" aria-modal="true" aria-labelledby="chapter3-achievement-title">
            <header className="achievement-popup-header">
              <div><p className="eyebrow">ACHIEVEMENT</p><h2 id="chapter3-achievement-title">업적</h2></div>
              <button type="button" className="achievement-close-button" onClick={() => setAchievementOpen(false)} aria-label="업적 닫기">×</button>
            </header>
            <div className="achievement-list chapter3-achievement-list">
              {UNIT3_FLOOR_ACHIEVEMENTS.map((spec) => {
                // Phase 3 hotfix: Unit 2 layout — medal · floor/title/description/progress · special reward · 받기.
                const status = getUnit3SpecialRewardStatus(game, spec);
                const rewardItem = getItemDefinition(spec.rewardItemId)!;
                const stateLabel = status.claimed ? "수령 완료" : status.canClaim ? "달성" : status.questCompleted ? "정답 부족" : "진행 중";
                return (
                  <article key={spec.achievement.id} data-floor={spec.floorId}
                    className={`achievement-card chapter3-achievement-card ${status.claimed ? "is-received" : status.canClaim ? "is-completed" : "is-progress"}`}>
                    <div className="achievement-floor-medal" aria-hidden="true">★</div>
                    <div className="achievement-card-copy">
                      <small>{spec.floorLabel} · {spec.floorTitle}</small>
                      <strong>{spec.achievement.title}</strong>
                      <span>{spec.achievement.description}</span>
                      <b className={status.progress >= status.required ? "is-ready" : ""}>정답 문항 {Math.min(status.progress, status.required)} / {status.required}</b>
                      <em className={`chapter3-achievement-quest ${status.questCompleted ? "is-done" : ""}`}>{status.questCompleted ? "스토리 퀘스트 완료" : "스토리 퀘스트 미완료"}</em>
                    </div>
                    <div className="achievement-reward">
                      <span>특수 보상</span>
                      <ItemTooltip content={getItemTooltipContent(rewardItem)}>
                        {(bindings) => (
                          <span className="chapter3-achievement-reward-item" tabIndex={0} role="img" aria-label={rewardItem.name} {...bindings}>
                            <ItemIcon item={rewardItem} />
                          </span>
                        )}
                      </ItemTooltip>
                    </div>
                    <div className="achievement-card-action">
                      <span className="achievement-state">{stateLabel}</span>
                      <button type="button" disabled={!status.canClaim} onClick={() => claimSpecialReward(spec.floorId)}>
                        {status.claimed ? "받음" : "받기"}
                      </button>
                    </div>
                  </article>
                );
              })}
              {/* Phase 11: Floor 10 — the boss clear and the four endings (records only, no reward) */}
              {[UNIT3_FLOOR10_ACHIEVEMENTS.clear, ...FLOOR10_ENDING_ORDER.map((ending) => UNIT3_FLOOR10_ACHIEVEMENTS[ending])].map((achievement) => {
                const received = Boolean(game.achievementReceived[achievement.id]);
                const seen = getUnit3Floor10EndingsSeen(game.firstObjectiveEventSeen);
                return (
                  <article key={achievement.id} data-floor={UNIT3_FLOOR10_ID} data-achievement={achievement.id}
                    className={`achievement-card chapter3-achievement-card ${received ? "is-received" : "is-progress"}`}>
                    <div className="achievement-floor-medal" aria-hidden="true">★</div>
                    <div className="achievement-card-copy">
                      <small>던전 10층 · {UNIT3_FLOOR10_TITLE}</small>
                      <strong>{received ? achievement.title : "???"}</strong>
                      <span>{received ? achievement.description : "아직 달성하지 못했습니다."}</span>
                      {achievement === UNIT3_FLOOR10_ACHIEVEMENTS.clear && <b className={seen.length ? "is-ready" : ""}>본 엔딩 {seen.length} / 4</b>}
                    </div>
                    <div className="achievement-card-action"><span className="achievement-state">{received ? "달성" : "미달성"}</span></div>
                  </article>
                );
              })}
            </div>
            <footer><button type="button" onClick={() => setAchievementOpen(false)}>닫기</button></footer>
          </section>
        </div>
      )}
      {rewardOpen && (
        <div className="pixel-popup-backdrop">
          <section className="pixel-rpg-popup quest-reward-popup chapter3-reward-popup" role="dialog" aria-modal="true" aria-labelledby="chapter3-reward-title">
            <header><p className="eyebrow">QUEST COMPLETE</p><h2 id="chapter3-reward-title">{rewardSpec.title} 완료</h2></header>
            <div className="quest-reward-grid chapter3-reward-grid">
              <article><p className="eyebrow">골드</p><span className="reward-icon">G</span><strong>{rewardSpec.reward.gold} Gold</strong></article>
              {rewardSpec.reward.smallPotions > 0 && <article><p className="eyebrow">포션</p><span className="reward-icon"><ItemIcon item={smallPotion} /></span><strong>{smallPotion.name} {rewardSpec.reward.smallPotions}개</strong></article>}
              {/* Phase 4: the special item comes with the quest reward when its correct-answer condition is met at the
                  report; otherwise it stays claimable in the achievement window. */}
              <article className={`chapter3-reward-special ${rewardSpecialEarned ? "is-unlocked" : "is-pending"}`} data-special={rewardSpecialEarned ? "granted" : "pending"}>
                <p className="eyebrow">특수 보상</p><span className="reward-icon"><ItemIcon item={rewardWeapon} /></span><strong>{rewardWeapon.name}</strong>
                <small>{rewardSpecialEarned
                  ? (rewardClaimed ? "획득 완료" : "함께 지급됩니다")
                  : rewardSpecial ? `정답 문항 ${Math.min(rewardSpecial.progress, rewardSpecial.required)} / ${rewardSpecial.required} · 조건을 채우면 업적 창에서 받기` : "업적 창에서 받기"}</small></article>
              <article className="is-unlocked"><p className="eyebrow">업적</p><span className="reward-icon">★</span><strong>{rewardSpec.achievement.title}</strong><small>{rewardSpec.achievement.description}</small></article>
            </div>
            <div className="quest-reward-actions">
              {rewardClaimed
                ? <button type="button" onClick={() => setRewardOpen(false)}>확인</button>
                : <button type="button" onClick={claimReward}>보상 받기</button>}
            </div>
          </section>
        </div>
      )}
      {supplyGrant !== null && (
        <div className="pixel-popup-backdrop">
          <section className="pixel-rpg-popup quest-reward-popup chapter3-reward-popup chapter3-supply-grant-popup" role="dialog" aria-modal="true" aria-labelledby="chapter3-supply-title">
            <header><p className="eyebrow">SUPPLY</p><h2 id="chapter3-supply-title">보급 물품 획득</h2></header>
            <div className="quest-reward-grid chapter3-reward-grid">
              <article><p className="eyebrow">포션</p><span className="reward-icon"><ItemIcon item={smallPotion} /></span>
                <strong>{supplyGrant > 0 ? `${smallPotion.name} ${supplyGrant}개` : "받을 수 있는 보급품이 없습니다."}</strong></article>
            </div>
            <div className="quest-reward-actions">
              <button type="button" onClick={() => { setSupplyGrant(null); setShopMessage(""); setShopOpen(true); }}>확인</button>
            </div>
          </section>
        </div>
      )}
      {floorSelectOpen && (
        <div className="pixel-popup-backdrop" role="presentation" onMouseDown={() => setFloorSelectOpen(false)}>
          <section className="pixel-rpg-popup chapter3-floor-select-popup" role="dialog" aria-modal="true" aria-labelledby="chapter3-floor-select-title" onMouseDown={(event) => event.stopPropagation()}>
            <header><p className="eyebrow">DUNGEON</p><h2 id="chapter3-floor-select-title">어느 층으로 갈까요?</h2>
              <button className="pixel-popup-close-button" type="button" onClick={() => setFloorSelectOpen(false)} aria-label="층 선택 닫기">×</button></header>
            {/* Final hotfix: with all ten floors open the full titles no longer fit — the buttons show only 「N층」 in a
                grid, and the pointed / focused floor's full title is shown under them (click still enters at once). */}
            <div className="chapter3-floor-select-list is-number-grid">
              {enterableFloors().map((floorId) => (
                <button
                  key={floorId}
                  type="button"
                  className={`chapter3-floor-select-button floor-${floorId}`}
                  aria-label={`${CAMP_FLOOR_INFO[floorId].label} · ${CAMP_FLOOR_INFO[floorId].title}`}
                  title={CAMP_FLOOR_INFO[floorId].title}
                  onPointerEnter={() => setFloorHint(floorId)}
                  onFocus={() => setFloorHint(floorId)}
                  onClick={() => { setFloorSelectOpen(false); onEnterDungeon(floorId); }}
                >
                  <strong>{CAMP_FLOOR_INFO[floorId].label.replace(/^던전\s*/, "")}</strong>
                </button>
              ))}
            </div>
            <p className="chapter3-floor-select-info" aria-live="polite">
              {floorHint && enterableFloors().includes(floorHint)
                ? <><strong>{CAMP_FLOOR_INFO[floorHint].label}</strong><span>{CAMP_FLOOR_INFO[floorHint].title}</span></>
                : <span>들어갈 층을 고르세요.</span>}
            </p>
          </section>
        </div>
      )}
      {/* Phase 3 hotfix: hidden while the achievement / floor list is open — on small screens it covered their × button. */}
      {!achievementOpen && !floorSelectOpen && <button type="button" className="chapter3-title-return" onClick={() => onNavigate("title")}>처음 화면</button>}
      {/* Phase 6: 소망 — always on in the camp (dialogue included), above the map, under popups; never clickable */}
      <HopeGauge ref={hope.fillRef} value={hope.shown} flashKey={hope.flashKey} gain={hope.gain} spotlight={hopeSpotlight} spotlightInstant={spotlightInstant} />
      <div ref={hope.layerRef} className="hope-fx-layer" aria-hidden="true" />
      <div className="chapter3-camp-arrival-fade" aria-hidden="true" />
    </main>
  );
}
