import type { StorySequence, StoryStep } from "../../types/story";
import { UNIT3_FLOOR7_ACTORS } from "./floor7Stories";

/**
 * Final release hotfix · camp waiting lines.
 *
 * Before this, every camp NPC that was not offering / reporting a quest replayed a line copied verbatim from an
 * earlier offer or quest-completion scene (e.g. 카프's Floor 3 memory line, 아론·테오's Floor 7 report lines). These
 * dedicated lines replace that: they only point the student to the right person or to the entrance, never change
 * quest progress, and never mention what is still ahead in the story.
 */
export type CampIdleNpc = "deneb" | "kaiden" | "kaf" | "luna" | "aron" | "theo";
export type CampQuestGiver = "deneb" | "kaiden" | "aron";
/**
 * waitGiver  — the floor's quest is not accepted yet and this NPC is not the one who offers it
 * accepted   — the quest is accepted (any NPC, the giver included)
 * report     — the floor is cleared and must be reported to the giver (this NPC is not the giver)
 * done       — the quest is reported and the next one is not offered yet
 * final      — the last battle is open (데네브 offers it; everyone else waits)
 */
export type CampIdleState = "waitGiver" | "accepted" | "report" | "done" | "final";

type ActorKey = "deneb" | "kaiden" | "kaf" | "luna" | "aronAcademy" | "theoAcademy";
const ACTOR: Record<CampIdleNpc, ActorKey> = { deneb: "deneb", kaiden: "kaiden", kaf: "kaf", luna: "luna", aron: "aronAcademy", theo: "theoAcademy" };
const NAME: Record<CampQuestGiver, string> = { deneb: "데네브", kaiden: "카이든", aron: "아론" };

const finalConsonant = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
};
const 이가 = (word: string) => `${word}${finalConsonant(word) ? "이" : "가"}`;
/** how each speaker names the giver (아론 · 테오 add 「님」, as in their story lines) */
const giverFor = (npc: CampIdleNpc, giver: CampQuestGiver) => (npc === "aron" || npc === "theo" ? `${NAME[giver]}님` : NAME[giver]);

/** one line per (NPC, state); {giver} is filled with the current quest giver as that NPC calls them */
const LINES: Record<CampIdleNpc, Record<CampIdleState, (giver: CampQuestGiver) => [string, string]>> = {
  deneb: {
    waitGiver: (g) => ["default", `${이가(giverFor("deneb", g))} 이번 일에 대해 할 이야기가 있대요. 먼저 ${giverFor("deneb", g)}에게 가 보세요.`],
    accepted: () => ["default", "준비가 끝나면 던전 입구에서 들어갈 층을 골라 주세요. 무리하지는 말고요."],
    report: (g) => ["smile", `무사히 돌아와서 다행이에요. 알게 된 것은 ${giverFor("deneb", g)}에게 먼저 전해 주세요.`],
    done: () => ["smile", "수고했어요, (플레이어 이름). 다음 일을 준비하는 동안 잠시 쉬어 가요."],
    final: () => ["default", "준비가 끝나면 말해 주세요. 저는 여기서 기다릴게요."],
  },
  kaiden: {
    waitGiver: (g) => ["default", `${이가(giverFor("kaiden", g))} 너를 찾고 있었다. 먼저 이야기를 듣고 오도록.`],
    accepted: () => ["default", "장비와 보급품을 점검하고 출발하도록. 서두를 필요는 없다."],
    report: (g) => ["default", `돌아왔군. 보고는 ${giverFor("kaiden", g)}에게 먼저 하도록.`],
    done: () => ["default", "다음 수색까지 몸을 쉬어 두어라. 그것도 임무다."],
    final: () => ["default", "마지막까지 방심하지 마라. 준비가 끝났다면 데네브에게 알리도록."],
  },
  kaf: {
    waitGiver: (g) => ["default", `${이가(giverFor("kaf", g))} 찾던데요? 먼저 그쪽 이야기부터 듣고 와요.`],
    accepted: () => ["smile", "출발하기 전에 물약은 챙겼어요? 저는 언제든 준비돼 있어요."],
    report: (g) => ["smile", `다녀왔군요! 보고부터 하고 와요. ${이가(giverFor("kaf", g))} 기다리고 있어요.`],
    done: () => ["smile", "잠깐 숨 좀 돌려요. 쉬는 것도 실력이에요."],
    final: () => ["default", "여기까지 함께 왔잖아요. 마지막도 같이 가요."],
  },
  luna: {
    waitGiver: (g) => ["smile", `${이가(giverFor("luna", g))} 할 말이 있대! 먼저 가 봐!`],
    accepted: () => ["smile", "정찰은 나한테 맡겨! 준비되면 바로 출발하자!"],
    report: (g) => ["smile", `다녀왔구나! ${giverFor("luna", g)}한테 먼저 알려 줘!`],
    done: () => ["smile", "휴, 이번에도 해냈다! 잠깐만 쉬었다 가자."],
    final: () => ["smile", "다 같이 있으니까 하나도 안 무서워! …아마도!"],
  },
  aron: {
    waitGiver: (g) => ["default", `${giverFor("aron", g)}께서 기다리고 계십니다. 먼저 말씀을 들어 보시지요.`],
    accepted: () => ["default", "기록과 경로는 정리해 두었습니다. 준비되시면 출발하시지요."],
    report: (g) => ["default", `무사히 돌아오셨군요. 보고는 ${giverFor("aron", g)}께 먼저 해 주십시오.`],
    done: () => ["default", "다음 조사를 위해 기록을 정리하는 중입니다. 필요한 것이 있으면 말씀해 주십시오."],
    final: () => ["default", "모두의 기록이 여기까지 이어졌습니다. 마지막까지 함께하겠습니다."],
  },
  theo: {
    waitGiver: (g) => ["default", `${giverFor("theo", g)}께서 찾으셨습니다. 먼저 그쪽으로 가 보시지요.`],
    accepted: () => ["default", "보급품은 확인해 두었습니다. 다치시면 바로 말씀해 주십시오."],
    report: (g) => ["default", `고생 많으셨습니다. ${giverFor("theo", g)}께 먼저 보고해 주시지요.`],
    done: () => ["default", "잠시 쉬어 가시지요. 상처는 제가 살펴 드리겠습니다."],
    final: () => ["default", "이번에는 제가 끝까지 곁을 지키겠습니다."],
  },
};

const NPC_TITLE: Record<CampIdleNpc, string> = { deneb: "데네브", kaiden: "카이든", kaf: "카프", luna: "루나", aron: "아론", theo: "테오" };

/** a short replayable camp talk (no checkpoint, no choice — it never changes quest progress) */
export function createUnit3CampIdleStory(npc: CampIdleNpc, state: CampIdleState, giver: CampQuestGiver): StorySequence {
  const [expression, text] = LINES[npc][state](giver);
  const actorId = ACTOR[npc];
  const id = `unit3-camp-idle-${npc}-${state}-${giver}`;
  const step: StoryStep = {
    id: `${id}-line`, type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR7_ACTORS[actorId].name,
    activeActorId: actorId, expression, text, advanceMode: "click",
  };
  return {
    id, title: NPC_TITLE[npc], replayable: true, skippable: false, dialogueSkip: true,
    onCompleteScreen: "baseCamp", backgrounds: {}, actors: UNIT3_FLOOR7_ACTORS,
    scenes: [{ id: `${id}-scene`, steps: [step] }],
  };
}

/** the idle state for an NPC: the quest phase of the floor the camp follows, and whether this NPC offers it */
export function getUnit3CampIdleState(questPhase: "notAccepted" | "active" | "readyToComplete" | "completed", isGiver: boolean, finalOpen: boolean): CampIdleState {
  if (finalOpen) return "final";
  if (questPhase === "notAccepted") return isGiver ? "accepted" : "waitGiver"; // (the giver offers instead — see the camp)
  if (questPhase === "readyToComplete") return isGiver ? "accepted" : "report";
  if (questPhase === "completed") return "done";
  return "accepted";
}

export type CampTalkChoice =
  | { kind: "offer10" } | { kind: "hopeD2" } | { kind: "offer" } | { kind: "complete" }
  | { kind: "idle"; state: CampIdleState };

/**
 * Which camp talk a click opens. Only the floor's quest giver may open its offer / completion (the clicked NPC id is
 * compared with the giver id); every other case is a waiting line. Pure — the camp screen and the checks share it.
 */
export function pickUnit3CampTalk(input: {
  target: CampIdleNpc; questGiver: CampQuestGiver;
  questPhase: "notAccepted" | "active" | "readyToComplete" | "completed";
  finalOpen: boolean; needsHopeIntro: boolean;
}): CampTalkChoice {
  const { target, questGiver, questPhase, finalOpen, needsHopeIntro } = input;
  if (finalOpen && target === "deneb") return { kind: "offer10" };
  const isGiver = !finalOpen && target === questGiver;
  if (isGiver && questPhase === "notAccepted") return needsHopeIntro ? { kind: "hopeD2" } : { kind: "offer" };
  if (isGiver && questPhase === "readyToComplete") return { kind: "complete" };
  return { kind: "idle", state: getUnit3CampIdleState(questPhase, isGiver, finalOpen) };
}
