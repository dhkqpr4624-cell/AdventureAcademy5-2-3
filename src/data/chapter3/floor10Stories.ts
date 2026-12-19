import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";

/**
 * Unit 3 · Floor 10 dialogue — 「최종 결전」 / 퀘스트 「잊고 싶지 않은 것들」 (Phase 11).
 *
 * Source: the Dungeon 10 script of the Phase 11 request. Speakers, wording, choices and order are the script's;
 * the script's production notes / ※ directions are screen cues (Unit3Floor10Screen), never shown as text — except
 * the explicit ending notice of the quest offer. "(플레이어 이름)" is replaced by the saved name.
 *
 * SCRIPT STATUS: the script text was lost from the working context; the segments below that are still empty are
 * filled from the script as soon as it is re-sent. An empty segment is skipped by the screen (the flow, the battle
 * and every cue still run), so nothing is invented in the meantime.
 */
const voiceActor = (id: string, name: string): StoryActor => ({ id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default", portraits: {} });
export const UNIT3_FLOOR10_ACTORS: Record<string, StoryActor> = {
  deneb: CHAPTER3_STORY_ACTORS.deneb,
  kaiden: CHAPTER3_STORY_ACTORS.kaiden,
  kaf: { ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf" },
  luna: { ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined },
  aron: { ...CHAPTER3_STORY_ACTORS.aron, displayRole: undefined },
  theo: { ...CHAPTER3_STORY_ACTORS.theo, displayRole: undefined },
  boss: voiceActor("boss", "역사포식자"),
  soul: voiceActor("soul", "정체 불명의 영혼"),
  hwayeon: voiceActor("hwayeon", "화연"),
  jeonghun: voiceActor("jeonghun", "정훈"),
  haeseong: voiceActor("haeseong", "해성"),
};
export type Floor10ActorId = keyof typeof UNIT3_FLOOR10_ACTORS;

let auto = 0;
const nextId = (prefix: string) => `u3f10-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
export const d = (actorId: Floor10ActorId, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(actorId), type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR10_ACTORS[actorId].name,
  activeActorId: actorId, expression, text, nextStepId: opts.next, advanceMode: "click",
});
export const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR10_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});
const camp = (id: string, title: string, steps: StoryStep[]) => sequence(id, title, steps, { onCompleteScreen: "baseCamp" });

/* ---------------------------------------------------------------- 퀘스트 수령 (데네브) */
export const UNIT3_FLOOR10_QUEST_ACCEPTED_CHECKPOINT = "unit3-floor10-quest-accepted";
export const UNIT3_FLOOR10_DEPART_CHECKPOINT = "unit3-floor10-depart";
/** The ending notice the request asks to show with the offer (with the live 소망 score). */
export const UNIT3_FLOOR10_ENDING_NOTICE = "※ 획득한 소망 점수에 따라 엔딩이 달라집니다.";
export const unit3Floor10HopeLine = (score: number) => `소망: ${score} / 90`;
export const UNIT3_FLOOR10_OFFER_CHOICES = { depart: "출발하겠습니다.", later: "조금 더 준비하겠습니다." } as const;

/** Offer lines of 데네브 from the script (filled when the script is re-sent). */
export const UNIT3_FLOOR10_OFFER_LINES: StoryStep[] = [];

export function createUnit3Floor10OfferStory(hopeScore: number): StorySequence {
  return camp("unit3-floor10-quest-offer", "퀘스트 수령: 잊고 싶지 않은 것들", [
    ...UNIT3_FLOOR10_OFFER_LINES,
    n(`${UNIT3_FLOOR10_ENDING_NOTICE}\n${unit3Floor10HopeLine(hopeScore)}`),
    { id: "u3f10-offer-choice", type: "choice", options: [
      { id: "depart", label: UNIT3_FLOOR10_OFFER_CHOICES.depart, nextStepId: "u3f10-offer-depart" },
      { id: "later", label: UNIT3_FLOOR10_OFFER_CHOICES.later, nextStepId: "u3f10-offer-later" },
    ], advanceMode: "click" },
    { id: "u3f10-offer-depart", type: "checkpoint", checkpointId: UNIT3_FLOOR10_DEPART_CHECKPOINT, advanceMode: "auto" },
    { id: "u3f10-offer-depart-end", type: "wait", durationMs: 1, advanceMode: "auto" },
    { id: "u3f10-offer-later", type: "checkpoint", checkpointId: UNIT3_FLOOR10_QUEST_ACCEPTED_CHECKPOINT, advanceMode: "auto" },
  ]);
}

/* ---------------------------------------------------------------- in-floor segments (cue order: Unit3Floor10Screen) */
export type Unit3Floor10SegmentKey =
  | "encounter" | "encounterLook" | "encounterBoss"
  | "p1Start" | "p1After3" | "p1After6"
  | "p2After3" | "p2After5" | "p2After7"
  | "white1" | "whiteSouls" | "whiteChoice" | "whiteAfterChoice" | "whiteSwallow" | "whiteMany" | "whiteFlash"
  | "hopeLight" | "p3Start" | "p3After3" | "p3After6" | "p3After9" | "p3After12"
  | "finalAttackStart" | "endingCommon" | "endingNames" | "endingA" | "endingB" | "endingC" | "endingD";

const SEGMENT_TITLES: Record<Unit3Floor10SegmentKey, string> = {
  encounter: "10층 도착", encounterLook: "하늘", encounterBoss: "역사포식자",
  p1Start: "1페이즈 시작", p1After3: "1페이즈 3문항", p1After6: "각성",
  p2After3: "2페이즈 3문항", p2After5: "2페이즈 5문항", p2After7: "2페이즈 7문항",
  white1: "흰 공간", whiteSouls: "영혼", whiteChoice: "선택", whiteAfterChoice: "선택 이후", whiteSwallow: "삼켜진 영혼", whiteMany: "수없이 많은 사람들", whiteFlash: "실루엣",
  hopeLight: "소망의 빛", p3Start: "3페이즈 시작", p3After3: "3페이즈 3문항", p3After6: "3페이즈 6문항", p3After9: "3페이즈 9문항", p3After12: "3페이즈 12문항",
  finalAttackStart: "마지막 공격", endingCommon: "결전 이후", endingNames: "이름", endingA: "엔딩 A", endingB: "엔딩 B", endingC: "엔딩 C", endingD: "엔딩 D",
};
/** Script lines per segment (filled from the re-sent script). */
export const UNIT3_FLOOR10_SEGMENT_STEPS: Record<Unit3Floor10SegmentKey, StoryStep[]> = Object.fromEntries(
  (Object.keys(SEGMENT_TITLES) as Unit3Floor10SegmentKey[]).map((key) => [key, [] as StoryStep[]]),
) as Record<Unit3Floor10SegmentKey, StoryStep[]>;
/** The white space choice (the request names its text). */
export const UNIT3_FLOOR10_WHITE_CHOICE = "간직하고 싶은 기억도 있지 않나요?";

export function unit3Floor10Segment(key: Unit3Floor10SegmentKey): StorySequence | null {
  const steps = UNIT3_FLOOR10_SEGMENT_STEPS[key];
  return steps.length ? sequence(`unit3-floor10-${key}`, SEGMENT_TITLES[key], steps) : null;
}

/* ---------------------------------------------------------------- subtitle lines (no dialogue box, no portrait) */
export type Floor10Subtitle = { speaker: string; text: string; voice?: string };
/** Boss intro cinematic: 아론 / 테오 (right claw), 데네브 (left claw), the boss (zoom-out). Voices Boss_Intro_Voice_01–05. */
export const UNIT3_FLOOR10_INTRO_SUBTITLES: Floor10Subtitle[] = [];
/** Revive lines per companion (one is picked; never the same voice twice in a row). */
export const UNIT3_FLOOR10_REVIVE_SUBTITLES: Partial<Record<"aron" | "kaiden" | "luna" | "kapp" | "theo" | "deneb", Floor10Subtitle>> = {};
/** Final attack: 카이든 and 루나 once each during the beam; 데네브 at the end. */
export const UNIT3_FLOOR10_FINAL_SUBTITLES: { kaiden?: Floor10Subtitle; luna?: Floor10Subtitle; deneb?: Floor10Subtitle } = {};

/* ---------------------------------------------------------------- texts */
export const UNIT3_FLOOR10_TEXTS = {
  bossName: "역사포식자",
  command: "무엇을 할까?",
  attack: "공격하기",
  item: "아이템 사용",
  retry: "10층 다시 도전",
  toCamp: "베이스캠프로 돌아가기",
  finalHint: "클릭 · 스페이스 · 터치 — 길게 누르거나 연타하세요",
  hopeLabel: "소망",
  epilogueCaption: "원정이 끝난 뒤, 몇 달 후",
  protagonist: "주인공",
} as const;
/** The three souls of the white space (one spelling everywhere: 화연 · 정훈 · 해성). */
export const UNIT3_FLOOR10_SOUL_NAMES = ["화연", "정훈", "해성"] as const;
/**
 * Names that rise from the light in endings B–D after the three souls: invented / abstract only (no real
 * person's name) — filled with the script's list when it is re-sent.
 */
export const UNIT3_FLOOR10_RISING_NAMES: string[] = [];

/* ---------------------------------------------------------------- credits (script) */
export type Floor10CreditItem = { role: string; names: string[] };
/** Credit items in order (filled from the script). */
export const UNIT3_FLOOR10_CREDITS: Floor10CreditItem[] = [];

/* ---------------------------------------------------------------- C / D credit maps and the D epilogue (script) */
export type Floor10Bubble = { who: "hwayeon" | "jeonghun" | "haeseong" | "visitor" | "student" | "cadet"; text: string };
/** auto speech bubbles on the three C / D credit maps (museum → classroom → military school) */
export const UNIT3_FLOOR10_CREDIT_BUBBLES: Record<"museum" | "classroom" | "military", Floor10Bubble[]> = { museum: [], classroom: [], military: [] };
export type Floor10EpilogueLine = { who: "aron" | "kapp" | "theo" | "luna" | "deneb" | "kaiden"; text: string };
/** D special epilogue: 지휘관 책상 (카프 · 아론) → 회의가 없는 날 (테오 · 루나, cinema) → 출발 날짜만 정한 여행 (데네브 · 카이든) */
export const UNIT3_FLOOR10_EPILOGUE: Record<"desk" | "cinema" | "trip", Floor10EpilogueLine[]> = { desk: [], cinema: [], trip: [] };
/** the closing world subtitles (one more line per click; ▼ under the last line) */
export const UNIT3_FLOOR10_EPILOGUE_WORLD: string[] = [];
