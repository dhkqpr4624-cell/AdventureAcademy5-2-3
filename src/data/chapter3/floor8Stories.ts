import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";
import { UNIT3_FLOOR5_STAGE_ID } from "./floor5Stories";

/**
 * Unit 3 · Floor 8 dialogue — 「대한민국 정부 수립 과정」 / 퀘스트 「다시 세우는 나라」 (Phase 9).
 * Source: the Phase 9 request script (Dungeon8 story). Speakers, expressions, wording, choices and order are kept;
 * stage directions are stage phases (Unit3Floor8Stage), waits and sound cues — never shown as dialogue. The lines
 * marked "dialogue" in the script are narration. The player has no standing PNG; "(플레이어 이름)" is replaced by
 * the saved name. Request additions (kept verbatim): 미소 공동 위원회 (event 1, 아론 · 카이든), 남북 협상 (event 2,
 * 데네브 · 카프) and the 검은 인영 lines after the purple VFX (데네브 · 카이든 · 카프).
 * The whole expedition (데네브 · 카이든 · 카프 · 루나 · 아론 · 테오) goes in with the player on this floor.
 * 이승만 · 김구's lines are creative lines explaining their positions (the stage shows a short notice); the 주민 are
 * fictional people.
 */
export const UNIT3_FLOOR8_STAGE_ID = "unit3-floor8-stage";

const asset = (path: string) => `${import.meta.env.BASE_URL}assets/chapter3/${path}`;
export const UNIT3_FLOOR8_ILLUST = {
  peninsula: asset("floor8/illust/korean-peninsula.png"), // 광복 이후 한반도 지도 (overlays: 38도선, 소련군, 미군)
  residentsFuture: asset("floor8/illust/residents-future.png"), // 나라의 앞날을 이야기하는 주민들
  savingRecords: asset("floor8/illust/resident-saving-records.png"), // 흩어진 기록을 붙잡는 주민
  moscow: asset("floor8/illust/moscow-conference.png"), // 모스크바 3국 외상 회의 (신문)
  trusteeship: asset("floor8/illust/trusteeship-demonstrations.png"), // 회의 결정 지지 · 신탁 통치 반대 집회 (신문)
  government: asset("floor8/illust/government-discussion.png"), // 정부 수립 방안을 두고 이야기하는 사람들 (신문)
  jeju: asset("floor8/illust/jeju-april3.png"), // 제주 4·3 사건 (신문)
  election: asset("floor8/illust/may10-election.png"), // 5·10 총선거 (신문)
  assembly: asset("floor8/illust/constituent-assembly.png"), // 제헌 국회 (신문)
  establishment: asset("floor8/illust/rok-establishment.png"), // 대한민국 정부 수립 기념식 (신문)
  divided: asset("floor8/illust/divided-peninsula.png"), // 남과 북에 각각 정부가 수립된 한반도 지도
  letter: asset("floor8/illust/undelivered-letter.png"), // 보내지 못한 편지를 든 주민
  alley: asset("floor8/illust/foggy-empty-alley.png"), // 안개가 낀 빈 골목
} as const;
export const UNIT3_FLOOR8_RECORDS = {
  newspaper: asset("floor8/records/newspaper.png"),
  torn: asset("floor8/records/torn-newspaper.png"),
  constitution: asset("floor8/records/first-constitution.png"),
} as const;
/** 침묵하는 검은 인영 — the Phase 8 Hotfix 1 Silent_Shadow standing (reused, same file). */
export const UNIT3_FLOOR8_FIGURE = asset("floor7/standing/silent-shadow-standing.png");

const portraitActor = (id: string, name: string, imageUrl: string): StoryActor => ({
  id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default",
  portraits: { default: { imageUrl, placeholder: { label: name, gradient: "linear-gradient(135deg,#30291f,#111)" } } },
});
const voiceActor = (id: string, name: string): StoryActor => ({ id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default", portraits: {} });
/** requested expression → an existing one (no new expedition portraits were supplied) */
const withAlias = (actor: StoryActor, aliases: Record<string, string>): StoryActor => ({
  ...actor,
  portraits: {
    ...actor.portraits,
    ...Object.fromEntries(Object.entries(aliases).flatMap(([alias, target]) => actor.portraits[target] && !actor.portraits[alias] ? [[alias, actor.portraits[target]]] : [])),
  },
});

export const UNIT3_FLOOR8_ACTORS: Record<string, StoryActor> = {
  deneb: CHAPTER3_STORY_ACTORS.deneb,
  kaiden: CHAPTER3_STORY_ACTORS.kaiden,
  kaf: withAlias({ ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf" }, { serious: "default" }),
  luna: withAlias({ ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined }, { surprised: "scared" }),
  aron: { ...CHAPTER3_STORY_ACTORS.aron, displayRole: undefined },
  theo: withAlias({ ...CHAPTER3_STORY_ACTORS.theo, displayRole: undefined }, { serious: "default" }),
  // the supplied resident portrait: the man with the newspaper (he goes with the party until the letter)
  resident: portraitActor("resident", "주민", asset("floor8/portraits/resident.png")),
  // other residents (crowd voices, no portrait)
  crowd: voiceActor("crowd", "주민"),
  crowdOther: voiceActor("crowdOther", "또다른 주민"),
  crowdNext: voiceActor("crowdNext", "다른 주민"),
  crowd1: voiceActor("crowd1", "주민 1"),
  crowd2: voiceActor("crowd2", "주민 2"),
  // supplied historical portraits — creative lines explaining their positions (stage notice while shown)
  rhee: portraitActor("rhee", "이승만", asset("floor8/portraits/rhee-syng-man.png")),
  kimGu: portraitActor("kimGu", "김구", asset("floor8/portraits/kim-gu.png")),
  unknown: voiceActor("unknown", "알 수 없는 목소리"),
};
type ActorId = keyof typeof UNIT3_FLOOR8_ACTORS;
export const UNIT3_FLOOR8_PORTRAIT_URLS: string[] = ["resident", "rhee", "kimGu"]
  .map((id) => UNIT3_FLOOR8_ACTORS[id].portraits.default?.imageUrl)
  .filter((url): url is string => Boolean(url));

let auto = 0;
const nextId = (prefix: string) => `u3f8-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
const d = (actorId: ActorId, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(actorId), type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR8_ACTORS[actorId].name,
  activeActorId: actorId, expression, text, nextStepId: opts.next, advanceMode: "click",
});
const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });
const wait = (durationMs: number): StoryStep => ({ id: nextId("wait"), type: "wait", durationMs, advanceMode: "auto" });
/** Stage phase (Unit3Floor8Stage); hides the dialogue box while it changes. */
const stage = (phase: string, durationMs = 750, stageId = UNIT3_FLOOR8_STAGE_ID): StoryStep => ({
  id: nextId(`stage-${phase}`), type: "setStagePhase", stageId, phase, durationMs, hideDialogue: true, advanceMode: "auto",
});
/** Sound cue (DungeonScreen → unit3StoryFloors → floor8Sfx). */
export const UNIT3_FLOOR8_CUE_PREFIX = "u3f8:";
const cue = (name: string): StoryStep => ({ id: nextId(`cue-${name}`), type: "checkpoint", checkpointId: `${UNIT3_FLOOR8_CUE_PREFIX}${name}`, advanceMode: "auto" });

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR8_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});
const camp = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}) =>
  sequence(id, title, steps, { onCompleteScreen: "baseCamp", ...extra });

/* ---------------------------------------------------------------- 퀘스트 수령 (아론) */
export const UNIT3_FLOOR8_QUEST_ACCEPTED_CHECKPOINT = "unit3-floor8-quest-accepted";
export const UNIT3_FLOOR8_QUEST_OFFER_STORY = camp("unit3-floor8-quest-offer", "퀘스트 수령: 다시 세우는 나라", [
  d("aron", "default", "(플레이어 이름), 오셨군요."),
  d("aron", "default", "이제 7명이 다시 모였으니, 던전의 중심을 향해 나아가야겠지요."),
  d("aron", "default", "그러기 위해서 다음 층의 입구를 먼저 살펴보고 왔습니다."),
  d("luna", "smile", "벌써 일을 시작한 거야? 카프 선배가 쉬라고 했잖아."),
  d("aron", "smile", "무리하지는 않고 있습니다. 무엇보다 데네브님의 치유 덕에 이미 거의 다 회복되었으니까요."),
  d("aron", "smile", "그리고, 그 동안 여러분들이 힘내신 것에 비하면 아무것도 아닙니다. 저는 빚을 지고는 못 사는 성격이라, 이렇게라도 도움이 되려고 하는 것이니 이해해 주십시오."),
  d("theo", "default", "보급품도 준비했습니다. 필요한 물건은 출발 전에 확인해 주십시오."),
  d("luna", "smile", "오, 역시 테오야! 오랜만에 본 베이스캠프는 어때?"),
  d("theo", "smile", "이제야 집에 돌아온 기분이 드는군요."),
  d("theo", "smile", "원래의 제 역할을 이상한 상자 더미에게 빼앗긴 것 같은 기묘한 느낌이 들지만요…"),
  d("luna", "default", "?"),
  d("luna", "default", "무슨 말이야?"),
  d("theo", "smile", "하하, 아무것도 아닙니다."),
  d("kaiden", "default", "두 사람이 돌아오니 준비가 한결 수월해졌군."),
  d("deneb", "default", "네. 아론님의 말씀대로, 이제는 던전의 중심으로 나아가야 하지요."),
  d("deneb", "default", "아론님, 다음 층의 입구에서 알게 되신 내용을 자세히 설명해 주시겠어요?"),
  d("aron", "default", "예. 던전 내부에서 어떤 상황이 이어지는 지 확실히 알지는 못하였지만, 희미하게 사람들이 다투는 소리가 나는 듯 했습니다. 여러 의견 충돌이 있는 것 같은 분위기였지요."),
  d("aron", "default", "설상가상으로, 던전의 기운도 강해져 있었습니다."),
  d("kaf", "serious", "던전의 기운..."),
  d("kaf", "serious", "지난 번 광복의 역사를 마주했을 때에는 갑자기 던전의 기운이 약해졌었지요."),
  d("kaf", "serious", "그런데 이번에는 던전의 기운이 한층 강해져 있었다니... 이런 던전의 변화는 일시적인 것일 뿐일까요?"),
  d("kaiden", "serious", "그러고 보니, 지난 번에 독립운동 물품을 조사하다가 이상한 목소리가 들렸던 적도 있었지."),
  // 회상: Floor 5 의 이름이 지워진 기록과 희미한 "…아파…" (the Floor 5 stage phases, shortened)
  stage("record", 1000, UNIT3_FLOOR5_STAGE_ID),
  stage("record-voice", 2800, UNIT3_FLOOR5_STAGE_ID),
  stage("record", 300, UNIT3_FLOOR5_STAGE_ID),
  stage("none", 800, UNIT3_FLOOR5_STAGE_ID),
  d("luna", "scared", "히익! 맞아, 그랬었지!"),
  d("luna", "scared", "그때 갑자기 이상한 목소리가 들려서 얼마나 놀랐다구!"),
  d("luna", "scared", "분명 \"아파...\" 라고 했던 것 같은데..."),
  d("aron", "default", "던전에서 이상한 목소리가 들렸었다는 말씀이군요."),
  d("aron", "default", "변덕스럽게 흔들리는 던전의 기운과, 던전 안에서 들리는 이상한 목소리..."),
  d("aron", "default", "아무래도 이 던전의 원흉과 관련해서 중요한 힌트가 될지도 모르겠군요."),
  d("deneb", "default", "...우선 이번 층을 무사히 공략하는 것이 가장 우선이지요."),
  d("deneb", "default", "수상한 부분들이 많으나, 앞으로 나아가다 보면 알게 될 테니까요."),
  d("deneb", "default", "던전의 기운이 강해졌다 하니, 던전 안에서 어떤 일이 생길지 미지수입니다."),
  d("deneb", "default", "조심해서 나아가야겠어요."),
  d("kaf", "default", "그렇지요. 그럼 모두 출발 준비를 마치고 다시 모여요."),
  { id: "u3f8-offer-choice", type: "choice", options: [
    { id: "accept", label: "함께 출발하겠습니다.", nextStepId: "u3f8-offer-accept" },
    { id: "later", label: "잠시 준비하겠습니다.", nextStepId: "u3f8-offer-later" },
  ], advanceMode: "click" },
  // ② ends the talk without accepting; ① accepts (던전 8층 open) the moment it is chosen — the script has no line
  // after the acceptance ("대화 종료, 퀘스트 수락"), so the talk ends right there.
  d("aron", "default", "예. 준비되면 다시 이야기해 주십시오.", { id: "u3f8-offer-later", next: "u3f8-offer-end" }),
  { id: "u3f8-offer-accept", type: "checkpoint", checkpointId: UNIT3_FLOOR8_QUEST_ACCEPTED_CHECKPOINT, advanceMode: "auto" },
  { id: "u3f8-offer-end", type: "wait", durationMs: 0, advanceMode: "auto" },
], { dialogueSkip: false });

/** Short replayable camp lines while Floor 8 is in progress / done — script lines reused verbatim (none were scripted). */
export const UNIT3_FLOOR8_DENEB_ACTIVE_STORY = camp("unit3-floor8-deneb-active", "데네브", [
  d("deneb", "default", "던전의 기운이 강해졌다 하니, 던전 안에서 어떤 일이 생길지 미지수입니다."),
  d("deneb", "default", "조심해서 나아가야겠어요."),
], { replayable: true });
export const UNIT3_FLOOR8_KAIDEN_ACTIVE_STORY = camp("unit3-floor8-kaiden-active", "카이든", [
  d("kaiden", "default", "두 사람이 돌아오니 준비가 한결 수월해졌군."),
], { replayable: true });
export const UNIT3_FLOOR8_DENEB_AFTER_STORY = camp("unit3-floor8-deneb-after", "데네브", [
  d("deneb", "default", "정부가 세워지는 과정뿐 아니라, 그 속에서 희생된 사람들의 삶도 기억해야 해요..."),
], { replayable: true });
export const UNIT3_FLOOR8_KAIDEN_AFTER_STORY = camp("unit3-floor8-kaiden-after", "카이든", [
  d("kaiden", "default", "저 형체가 무엇일지, 우리는 아직 아무것도 몰라. 베이스캠프로 돌아가서 준비를 다시 갖추고 오는 것이 좋다."),
], { replayable: true });

/* ---------------------------------------------------------------- 시작방 최초 입장 */
export const UNIT3_FLOOR8_START_STORY = sequence("unit3-floor8-start", "던전 8층 시작방", [
  stage("map", 900), // 한반도 illust 중앙 fade in
  wait(1500),
  stage("map-caption", 400), // 왼쪽 아래 자막 “1945년, 광복 이후”
  stage("map-38", 600), // 북위 38도선 (수평선)
  wait(1500),
  stage("map-soviet", 700), // 북쪽: 소련군 주둔
  wait(500),
  stage("map-us", 700), // 남쪽: 미군 주둔
  cue("murmur"), // 웅성웅성
  d("crowd", "default", "지, 지금 무슨 일이 일어나고 있는 거예요?"),
  d("crowdOther", "default", "남쪽에는 미군, 북쪽에는 소련군... 우리 땅에서 뭘 하고 있는 거냐구요!"),
  cue("murmur-fade"),
  d("luna", "surprised", "이건 또 무슨 일이야?!"),
  d("luna", "surprised", "…나라를 되찾았는데, 왜 다른 나라 군대가 들어온 거야?"),
  d("theo", "sad", "일본군이 대한민국에서 물러나게 하겠다는 이유였지요."),
  d("theo", "sad", "하지만 결국... 남쪽과 북쪽이 각각 미국과 소련의 영향 아래 놓이게 된 것입니다."),
  d("kaf", "serious", "함께 나라의 일을 결정할 우리 민족의 정부가 아직 없었던 상황이군요..."),
  d("aron", "default", "우리가 해 왔던 독립 운동은 하나의 독립된 나라를 세우기 위한 것이었는데..."),
  d("aron", "default", "씁쓸하군요..."),
  d("kaiden", "default", "하지만 통일된 하나의 정부를 세우기 위한 노력이 사라진 것은 아닐테지. 저길 봐라."),
  stage("none", 700), // 지도 illust fade out
  stage("residents-future", 900),
  d("crowd", "default", "이제는 우리 손으로 나라를 세워야 하지 않겠소."),
  d("crowdNext", "default", "그렇소. 남과 북이 함께 살아갈 나라를 말이오."),
  stage("none", 900),
  cue("murmur-stop"),
]);

/* ---------------------------------------------------------------- 메인루트 중간 이벤트 (주민 → 전투 → 신문) */
export const UNIT3_FLOOR8_RESCUE_INTRO_STORY = sequence("unit3-floor8-rescue-intro", "흩어진 기록을 붙잡는 주민", [
  stage("saving-records", 900),
  wait(1000),
  d("resident", "default", "안 돼! 다가오지 마…!"),
  d("kaf", "serious", "던전의 몬스터가 주민을 위협하고 있어요!"),
  d("theo", "angry", "던전의 기운이 강해진 탓입니다! 이제는 던전 속 주민들까지 위협하다니!"),
  d("kaiden", "angry", "어서 막아야 한다!"),
  d("kaiden", "angry", "(플레이어 이름), 전투 준비!"),
  stage("none", 700),
]);

export const UNIT3_FLOOR8_RESCUE_AFTER_STORY = sequence("unit3-floor8-rescue-after", "찢어진 신문", [
  d("resident", "default", "고마워요. 하마터면 큰일 날 뻔했지 뭐예요."),
  d("luna", "default", "응? 아저씨, 손에 든 그건 뭐예요?"),
  stage("newspaper", 900),
  wait(1500),
  d("resident", "default", "새 나라를 세우려는 사람들의 소식이 적힌 신문입니다. 사람들마다 의견이 서로 달라서, 나도 차근차근 읽어 보려던 참이었지요."),
  d("deneb", "default", "저희도 함께 확인해 봐도 될까요?"),
  d("resident", "default", "물론입니다. 사람들이 어떤 생각을 했는지 직접 들어 보면 더 잘 알 수 있을 겁니다."),
  stage("none", 800), // 신문 fade out
  wait(1000), // 잠시 정적
  stage("torn", 900),
  wait(1500),
  d("resident", "default", "아니, 이게 뭐야?! 신문이 찢어져 있잖아..!"),
  d("resident", "default", "미안하오. 보여주고 싶었는데... 몬스터에게서 도망치다가 찢어진 것 같네요."),
  d("resident", "default", "왔던 길을 다시 돌아가면서 찾아보면 찢어진 부분들을 찾을 수 있을 것 같긴 한데... 혹시 같이 가시겠습니까?"),
  d("kaiden", "smile", "그렇게 하지. 우리도 신문 속 내용이 궁금하니까."),
  d("kaiden", "smile", "무엇보다, 혼자 다니면 위험할 수 있으니 함께 다니는 것이 좋겠어."),
  stage("none", 800),
]);

/* ---------------------------------------------------------------- 이벤트 1: 모스크바 3국 외상 회의 · 신탁 통치 */
const STORY_1 = sequence("unit3-floor8-story-1", "모스크바 3국 외상 회의", [
  d("luna", "smile", "앗! 저기 봐!"),
  d("luna", "smile", "찢어진 신문 조각이 떨어져 있어!"),
  d("aron", "smile", "함께 확인해 봅시다."),
  stage("moscow", 900),
  wait(1500),
  stage("moscow-caption", 400), // “1945년 12월, 모스크바 3국 외상 회의”
  n("미국·영국·소련의 외무 장관들이 모여 한반도 문제를 논의했다."),
  n("한반도에 임시 민주 정부를 세우고, 일정 기간 신탁 통치를 실시하는 방안을 결정했다."),
  d("luna", "default", "음... 무슨 말인지 하나도 모르겠다! 헤헤~"),
  d("luna", "default", "데네브 대장, 신탁 통치가 뭐야?"),
  d("deneb", "default", "다른 나라들이 일정 기간 동안 그 지역의 통치를 대신 맡는 제도예요."),
  d("deneb", "default", "모스크바 3국 외상 회의에서는 앞으로 미국과 소련이 우리나라의 임시 정부 수립을 돕고, 최대 5년 동안 신탁 통치를 실시하기로 했다고 적혀 있군요..."),
  d("deneb", "default", "그리고..."),
  stage("trusteeship", 900),
  d("crowd1", "default", "회의 결정을 따라 임시 정부부터 세워야 하오!"),
  d("crowd2", "default", "또 다른 나라의 통치를 받으라니! 우리 힘으로 나라를 세워야 하오!"),
  d("kaf", "serious", "신탁통치를 두고 생각이 크게 갈렸네요."),
  d("deneb", "default", "네. 신탁통치에 찬성하는 사람들과 신탁 통치에 반대하는 사람들 사이에 갈등이 생긴 모습이네요."),
  // 보완 (미소 공동 위원회)
  d("aron", "default", "미국과 소련은 우리나라에 임시 정부를 세우는 문제를 논의하기 위해 미소 공동 위원회를 열었습니다."),
  d("kaiden", "serious", "하지만 서로 의견이 달라 합의하지 못했지."),
  d("theo", "angry", "어떻게 하여 얻어낸 독립인데... 독립 이후에도 바로 서기가 쉽지는 않았군요..."),
  stage("none", 900),
]);

/* ---------------------------------------------------------------- 이벤트 2: 정부 수립 방안 · 제주 4·3 */
const STORY_2 = sequence("unit3-floor8-story-2", "정부 수립 방안과 제주 4·3 사건", [
  d("theo", "default", "저기, 찢어진 신문 조각이 떨어져 있습니다!"),
  d("aron", "default", "확인해보죠."),
  stage("government", 900),
  wait(1500),
  d("deneb", "default", "유엔은 남북한에서 총선거를 실시해 통일 정부를 세우기로 결정했다."),
  d("deneb", "default", "그러나 소련과 북한이 이를 받아들이지 않아, 유엔은 선거가 가능한 지역에서 선거를 실시하기로 했다..."),
  d("deneb", "default", "...라고 적혀있어요."),
  d("kaf", "serious", "그러면 남쪽에서만 선거를 하게 되는 건가요?"),
  d("kaiden", "angry", "...그렇다."),
  d("kaiden", "angry", "신문을 보니, 이 결정을 두고도 의견이 여럿으로 갈렸나보군."),
  stage("government-notice", 300), // 창작 대사 안내 (초상화가 보이는 동안)
  d("rhee", "default", "남북이 함께하는 정부를 기다리기만 할 수는 없소. 우선 남쪽에서 정부를 세워야 하오."),
  d("kimGu", "default", "남과 북이 따로 정부를 세우면 분단이 굳어질 것이오...! 하나의 나라를 세울 길을 더 찾아야 하오."),
  stage("government", 300),
  // 보완 (남북 협상)
  d("deneb", "default", "김구와 김규식 등은 남과 북이 하나의 정부를 세울 방법을 찾기 위해 북한으로 가서 남북 협상에 참여했어요."),
  d("kaf", "serious", "하지만 하나의 정부를 세우지는 못했군요…"),
  d("luna", "serious", "나라를 세우는 방법을 두고도 사람들끼리 생각이 이렇게 달랐다니..."),
  d("luna", "serious", "쉬운게 하나 없네..."),
  // 이어지는 사건 — 제주 4·3 (차분하게: 전투·보상·승리 연출 없음)
  stage("jeju", 1100),
  stage("jeju-caption", 400), // “제주 4·3 사건”
  d("theo", "default", "신문의 나머지 부분도 읽어보겠습니다."),
  d("theo", "default", "1948년 4월 3일에는 제주도의 일부 주민들이 남한만의 단독 선거에 반대하며 무장봉기를 일으켰다."),
  d("theo", "default", "미 군정은 군대와 경찰을 동원해 이 봉기를 진압하였고, 이 과정에서 수많은 주민이 희생되었다."),
  d("theo", "default", "...처참한 기사군요..."),
  d("luna", "sad", "…나라를 세우는 동안에도 이렇게 많은 사람이 고통받았구나."),
  d("resident", "default", "아무리 그래도 이건 조금 심한 것 같은데..."),
  d("deneb", "sad", "..."),
  d("deneb", "sad", "정부가 세워지는 과정뿐 아니라, 그 속에서 희생된 사람들의 삶도 기억해야 해요..."),
  wait(1500), // 잠시 정적
  stage("none", 1200),
]);

/* ---------------------------------------------------------------- 이벤트 3: 5·10 총선거 · 제헌 국회 · 제헌 헌법 */
const STORY_3 = sequence("unit3-floor8-story-3", "5·10 총선거와 제헌 헌법", [
  d("kaf", "default", "저기, 떨어진 신문 조각이 있어요."),
  d("kaf", "default", "함께 읽어보죠."),
  stage("election", 900),
  wait(1500),
  stage("election-caption", 400), // “1948년 5월 10일, 총선거”
  d("kaf", "default", "남한에서 국회의원을 뽑는 총선거가 실시되었다."),
  d("kaf", "default", "만 21세 이상의 국민은 모두 투표권이 주어진다. 성별이나 재산 등에 관계없이 참여하는 우리나라 최초의 민주 선거가 실시된 것이다."),
  d("kaf", "default", "...라고 적혀있네요."),
  d("luna", "default", "국제연합(UN)의 결정대로, 남한만의 선거가 실시된 거구나."),
  d("luna", "default", "그래서? 그 뒤는 뭐라고 적혀 있어?"),
  d("kaiden", "default", "내가 읽어 보지."),
  stage("assembly", 900),
  d("kaiden", "default", "총선거를 통해 구성된 제헌 국회는 나라의 이름을 '대한민국'으로 정하고, 우리나라 최초의 헌법인 제헌 헌법을 만들었다..."),
  d("kaiden", "default", "라고 적혀 있군."),
  stage("constitution", 900), // 제헌헌법 문서 (제헌 국회 일러스트 위)
  n("제헌 헌법에는 다음과 같은 조항이 적혀 있었다."),
  n("「대한민국은 민주공화국이다.」"),
  n("「대한민국의 주권은 국민에게 있고 모든 권력은 국민으로부터 나온다.」"),
  d("kaf", "default", "이 말은..."),
  d("deneb", "default", "네. 제헌헌법은 3·1 운동의 독립 정신을 이어받고, 대한민국 임시정부를 계승한 정부임을 밝혔어요."),
  // 선택지 — 플레이어의 말 (정답 수 · 소망에 합산하지 않음)
  { id: "u3f8-constitution-choice", type: "choice", options: [
    { id: "owner", label: "나라의 주인이 국민이라는 원칙이 이어졌군요.", nextStepId: "u3f8-constitution-a" },
    { id: "king", label: "왕 한 사람이 나라의 일을 결정한다는 뜻인가요?", nextStepId: "u3f8-constitution-b" },
  ], advanceMode: "click" },
  d("deneb", "smile", "맞아요. 국민에게서 나라의 권력이 나온다는 뜻이에요.", { id: "u3f8-constitution-a", next: "u3f8-constitution-merge" }),
  d("kaf", "default", "국민이 나라의 주인이라는 뜻이에요. 왕 한 사람이 다스리는 나라와는 달라요.", { id: "u3f8-constitution-b", next: "u3f8-constitution-merge" }),
  { id: "u3f8-constitution-merge", type: "wait", durationMs: 0, advanceMode: "auto" },
  stage("none", 900), // 문서와 illust fade out
  d("luna", "default", "어찌 되었든, 결국 남한의 국회가 만들어졌네!"),
  d("luna", "default", "앞으로는 어떻게 되는 걸까..?"),
  d("resident", "default", "찢어진 신문 조각이 한 조각 남았네요."),
  d("resident", "default", "마지막 조각을 찾으면 알 수 있겠죠."),
]);
export const UNIT3_FLOOR8_STORY_ROOM_STORIES = [STORY_1, STORY_2, STORY_3] as const;

/* ---------------------------------------------------------------- 마지막 방 (스토리 전용, 전투 없음) */
export const UNIT3_FLOOR8_FINAL_STORY = sequence("unit3-floor8-final", "마지막 신문 조각", [
  n("찢어진 신문 조각을 찾았다."),
  stage("establishment", 900),
  wait(1500),
  n("신문에 적힌 내용은 이렇다."),
  cue("crowd"), // 군중 웅성거림
  n("제헌헌법에 따라 국회는 이승만을 초대 대통령으로 선출했다."),
  n("이승만 대통령은 정부를 구성하고, 1948년 8월 15일 대한민국 정부 수립을 선포했다."),
  cue("crowd-fade"), // 서서히 감소
  stage("divided", 1000),
  stage("divided-north", 500), // 북쪽 표시: 1948년 9월 조선민주주의인민공화국 수립
  n("한편 북쪽에도 별도의 정권이 들어섰다. 결국 남과 북이 나뉜 상태가 이어지게 되었다."),
  d("resident", "default", "..."),
  d("kaf", "serious", "남쪽과 북쪽에 서로 다른 정부가 세워지게 되었어요."),
  d("kaf", "serious", "분단이 남긴 문제도... 생각해봐야 할 문제군요."),
  stage("none", 900), // 지도 illust fade out
  cue("crowd-stop"),
  // 전해지지 못한 편지
  stage("letter", 900),
  d("resident", "default", "...말도 안됩니다..."),
  d("resident", "default", "동생이 저쪽에 있어요. 광복이 되었으니 곧 만나겠거니 했는데…"),
  d("resident", "default", "..."),
  d("resident", "default", "잘 지내고 있는지 소식이라도 들었으면 좋겠군요..."),
  d("luna", "sad", "…"),
  d("resident", "default", "..."),
  d("resident", "default", "휴... 어쨌든, 저와 함께 잃어버린 신문을 찾으러 다녀주셔서 고맙습니다."),
  d("resident", "default", "덕분에 현재 상황이 어떤지 알게 되었네요.."),
  d("resident", "default", "지금 당장이라도 편지를 보내봐야겠어요. 어쩌면... 어쩌면 닿을지도 모르니까요."),
  d("resident", "default", "여러분이 없었다면, 뒤늦게 이 소식을 알게 되어서 아무 것도 시도해보지 못했을지도 모르죠."),
  d("deneb", "default", "저희에게도 필요한 일이었어요. 저희야 말로... 감사해요."),
  d("luna", "smile", "아저씨 동생이랑은 분명 다시 만날 수 있을 거예요! 그렇게 믿어요!"),
  d("resident", "default", "고마워요... 고마워..."),
  n("주민은 편지를 품 안에 넣고 길을 떠났다."),
  stage("none", 900),
  // 스토리 진전 — 같은 기운
  d("aron", "serious", "... 편지가.. 잘 전달되었으면 좋겠군요..."),
  d("theo", "serious", "...예, 동감입니다..."),
  stage("fog", 1200), // 3D 화면 위 희미한 검은 안개
  cue("noise"), // 아주 짧은 잡음
  d("unknown", "default", "…슬퍼…"),
  d("kaiden", "serious", "...!"),
  d("kaiden", "serious", "이 목소리는..!"),
  d("luna", "serious", "이 목소리...!"),
  d("luna", "serious", "…지난 번에 들었던 그 목소리야...!"),
  d("kaiden", "angry", "...!"),
  d("kaiden", "angry", "모두 멈춰라!"),
  // 다시 나타난 검은 인영 — 움직이지 않음, 공격 자세 · 괴성 · 전투 UI 없음
  stage("alley", 1000),
  stage("alley-figure", 2600), // 골목 안쪽에 인영 천천히 fade in
  d("kaf", "serious", "…저기, 사람이 있어요."),
  d("luna", "serious", "누구야? 우리 말 들려?"),
  wait(1500), // 검은 인영은 대답하지 않음
  d("deneb", "serious", "…"),
  d("kaiden", "serious", "데네브님...?"),
  d("deneb", "serious", "..."),
  stage("alley-distort", 1400), // 가장자리 일그러짐 + 역사포식자의 보랏빛 기운 (희미하게)
  // 보완 (보랏빛 VFX 직후)
  d("deneb", "serious", "…이 기운은…"),
  d("deneb", "serious", "제가 던전의 기운에 잠식되었을 때와 비슷해요."),
  d("kaiden", "serious", "그렇다면 저것도 던전의 기운에 잠식된 존재라는 말씀이십니까?"),
  d("deneb", "serious", "아직은 모르겠어요. 하지만… 그저 우리를 공격하려는 기운처럼 느껴지지는 않아요."),
  d("deneb", "serious", "무언가… 슬픈 감정이 남아 있는 것 같아요."),
  d("kaf", "serious", "그렇다면 무조건 공격하는 것만이 해결 방법은 아닐 수도 있겠군요."),
  // 다음 층으로 이어지는 흔적
  stage("alley-wisp", 1800), // 인영이 천천히 흐려지고, 가느다란 검은 기운이 골목 안쪽(다음 층 방향)으로
  d("luna", "serious", "자, 잠깐 잠깐!"),
  d("theo", "surprised", "사라지고 있습니다…!"),
  d("aron", "serious", "...!"),
  d("aron", "serious", "카이든 경, 아무래도 수상합니다."),
  d("aron", "serious", "추격할까요?"),
  d("kaiden", "serious", "...."),
  d("kaiden", "serious", "따라가지 마라. 흔적부터 확인해."),
  d("kaf", "serious", "…흔적은..."),
  d("kaf", "serious", "다음 층으로 이어지네요."),
  stage("alley-trace", 1600), // 인영 fade out, 검은 기운의 흔적이 골목 끝에 잠시 남음
  d("theo", "default", "..."),
  d("theo", "default", "대장, 방금 보았던 그 인영은 아무래도 이 던전과 관련이 큰 것 같습니다."),
  d("theo", "default", "바로 추격하면, 어쩌면 따라잡을 수 있을지도 모릅니다."),
  d("kaiden", "default", "..."),
  d("kaiden", "default", "아니, 우선 베이스캠프로 돌아간다."),
  d("kaiden", "default", "저 형체가 무엇일지, 우리는 아직 아무것도 몰라. 베이스캠프로 돌아가서 준비를 다시 갖추고 오는 것이 좋다."),
  d("kaf", "default", "같은 생각이에요."),
  d("theo", "default", "...알겠습니다."),
  d("theo", "default", "모두 베이스캠프로 이동하죠."),
  stage("none", 1200), // 골목 illust · VFX fade out → 베이스캠프
]);
/** No post-event talk on Floor 8 (its post-event flag is the event-3 flag, so it is never due). */
export const UNIT3_FLOOR8_POST_EVENTS_STORY = sequence("unit3-floor8-post-events", "던전 8층", [wait(0)]);

/* ---------------------------------------------------------------- 퀘스트 완료 (데네브 클릭, 화자 테오) */
export const UNIT3_FLOOR8_QUEST_COMPLETE_STORY = camp("unit3-floor8-quest-complete", "퀘스트 완료: 다시 세우는 나라", [
  d("theo", "default", "수고했습니다, (플레이어 이름). 대한민국 정부가 세워지는 과정과 그 속에서 사람들이 겪은 일을 함께 확인했네요."),
  d("theo", "default", "정부 수립은 분명 의미 있는 일이지만, 그 과정에서 생긴 갈등과 희생, 그리고 분단의 아픔까지... 함께 기억해야 하겠습니다."),
  d("theo", "default", "그리고 마지막에 본 그 기이한 형체... 그것은 대체 무엇일지... 이 던전의 주인 '역사포식자'와 대체 무슨 관계일지..."),
  d("theo", "default", "알아가야 할 것이 많네요. 차근차근 알아가보도록 하죠."),
  d("theo", "default", "이만 쉬십시오. 부상 당한 곳이 있다면, 저기 저 상자더미로 가 보십시오. 돈을 내고 포션을 살 수 있는 모양입니다. 원래 제 역할이었지만 말이죠.^^"),
]);
