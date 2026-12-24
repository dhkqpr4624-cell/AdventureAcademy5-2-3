import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";

/**
 * Unit 3 · Floor 6 dialogue — 「3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활(2)」 / 퀘스트 「사라지지 않도록」
 * (Phase 7). Source: the Phase 7 request script (Dungeon6_Story). Speakers, expressions, wording, choices and order
 * are kept; stage directions are stage phases (Unit3Floor6Stage), waits, sound cues and event-map cues — never shown
 * as dialogue. Production notes (fictional people, creative meetings, creative lines) are kept here only; no notice
 * is shown on screen. The duplicated 카프 thanks after the 임시정부 hint is played once (the first version).
 * The player has no standing PNG; "(플레이어 이름)" is replaced by the saved name.
 *
 * Fictional people: 연구자 (조선어 학회), 경계하는 독립운동가, the family, the mobilized residents, the soldier.
 * 전형필 · 김구 · 이봉창 · 윤봉길 are historical people with creative lines (not quotations).
 */
export const UNIT3_FLOOR6_STAGE_ID = "unit3-floor6-stage";

const asset = (path: string) => `${import.meta.env.BASE_URL}assets/chapter3/${path}`;
export const UNIT3_FLOOR6_ILLUST = {
  family: asset("floor6/illust/name-change-family.png"), // 이름을 바꾸라는 통지를 받은 가족
  researcher: asset("floor6/illust/researcher-manuscript.png"), // 책을 빼앗기지 않으려는 연구자
  mobilization: asset("floor6/illust/forced-mobilization.png"), // 강제 동원을 앞둔 주민들
  rescued: asset("floor6/illust/rescued-residents.png"), // 골목에서 쉬는 구출 주민들
  heritage: asset("floor6/illust/heritage-keepers.png"), // 책과 문화유산을 정리하는 사람들
  doorClosed: asset("floor6/illust/hideout-door-closed.png"), // 비밀 연락 거점 — 닫힌 문
  doorAjar: asset("floor6/illust/hideout-door-ajar.png"), // 비밀 연락 거점 — 살짝 열린 문
} as const;
/** 붕대 감은 아론 다리 — shown over the event map during the first aid. */
export const UNIT3_FLOOR6_BANDAGE_ILLUST = asset("floor6/illust/aron-bandaged-leg.png");
export const UNIT3_FLOOR6_PASSWORD_NOTE = asset("floor6/records/password-note.png"); // 연락 거점 암호 쪽지
export const UNIT3_FLOOR6_RESEARCHER_STANDING = asset("floor6/standing/researcher.png");

const portraitActor = (id: string, name: string, imageUrl: string): StoryActor => ({
  id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default",
  portraits: { default: { imageUrl, placeholder: { label: name, gradient: "linear-gradient(135deg,#30291f,#111)" } } },
});
/** A speaker with a name and no portrait (as Floor 4's crowd voices) — only one more unnamed woman's portrait exists. */
const voiceActor = (id: string, name: string): StoryActor => ({ id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default", portraits: {} });

export const UNIT3_FLOOR6_ACTORS: Record<string, StoryActor> = {
  deneb: CHAPTER3_STORY_ACTORS.deneb,
  kaiden: CHAPTER3_STORY_ACTORS.kaiden,
  kaf: { ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf" },
  luna: { ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined },
  // supplied portraits (one each; every expression falls back to it)
  researcher: portraitActor("researcher", "연구자", asset("floor6/portraits/researcher.png")),
  // 전형필 before his name is told: same person and portrait, shown as 기록 보관인
  archivist: portraitActor("archivist", "기록 보관인", asset("floor6/portraits/jeon-hyeong-pil.png")),
  jeon: portraitActor("jeon", "전형필", asset("floor6/portraits/jeon-hyeong-pil.png")),
  guard: portraitActor("guard", "경계하는 독립운동가", asset("floor6/portraits/wary-activist.png")),
  kimgu: portraitActor("kimgu", "김구", asset("floor6/portraits/kim-gu.png")),
  lee: portraitActor("lee", "이봉창", asset("floor6/portraits/lee-bong-chang.png")),
  yun: portraitActor("yun", "윤봉길", asset("floor6/portraits/yun-bong-gil.png")),
  // 아론 · 테오 before their memories return: the supplied period-costume portraits
  theo: portraitActor("theo", "테오", asset("floor6/portraits/theo-period.png")),
  aron: portraitActor("aron", "아론", asset("floor6/portraits/aron-period.png")),
  // No portraits were supplied for these fictional people: existing Unit 3 resident portraits, one per person and
  // never a named character's (민수 / 유관순 / 루나 / 카프 are never reused). 또 다른 여성 has a name only.
  child: portraitActor("child", "아이", asset("floor2/portraits/student.png")),
  father: portraitActor("father", "아버지", asset("floor3/portraits/farmer.png")),
  soldier: portraitActor("soldier", "일제 병사", asset("floor3/portraits/kenpei.png")),
  youth: portraitActor("youth", "청년", asset("floor4/portraits/activist-2.png")),
  mother: portraitActor("mother", "어머니", asset("floor1/portraits/street-resident.png")),
  woman: portraitActor("woman", "여성", asset("floor4/portraits/activist-1.png")),
  woman2: voiceActor("woman2", "또 다른 여성"),
};
type ActorId = keyof typeof UNIT3_FLOOR6_ACTORS;
export const UNIT3_FLOOR6_PORTRAIT_URLS: string[] = [...new Set(Object.values(UNIT3_FLOOR6_ACTORS)
  .filter((actor) => !["deneb", "kaiden", "kaf", "luna"].includes(actor.id))
  .map((actor) => actor.portraits.default?.imageUrl)
  .filter((url): url is string => Boolean(url)))];

let auto = 0;
const nextId = (prefix: string) => `u3f6-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
const d = (actorId: ActorId, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(actorId), type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR6_ACTORS[actorId].name,
  activeActorId: actorId, expression, text, nextStepId: opts.next, advanceMode: "click",
});
const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });
const wait = (durationMs: number): StoryStep => ({ id: nextId("wait"), type: "wait", durationMs, advanceMode: "auto" });
/** Illustration stage phase (Unit3Floor6Stage); hides the dialogue box while it changes. */
const stage = (phase: string, durationMs = 750): StoryStep => ({
  id: nextId(`stage-${phase}`), type: "setStagePhase", stageId: UNIT3_FLOOR6_STAGE_ID, phase, durationMs, hideDialogue: true, advanceMode: "auto",
});
/** Sound cue (DungeonScreen → unit3StoryFloors → floor6 cue handler). */
export const UNIT3_FLOOR6_CUE_PREFIX = "u3f6:";
const cue = (name: string): StoryStep => ({ id: nextId(`cue-${name}`), type: "checkpoint", checkpointId: `${UNIT3_FLOOR6_CUE_PREFIX}${name}`, advanceMode: "auto" });

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR6_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});
const camp = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}) =>
  sequence(id, title, steps, { onCompleteScreen: "baseCamp", ...extra });

/* ---------------------------------------------------------------- 퀘스트 수령 (데네브) */
export const UNIT3_FLOOR6_QUEST_ACCEPTED_CHECKPOINT = "unit3-floor6-quest-accepted";
export const UNIT3_FLOOR6_QUEST_OFFER_STORY = camp("unit3-floor6-quest-offer", "퀘스트 수령: 사라지지 않도록", [
  d("deneb", "default", "(플레이어 이름), 지난번에 받은 기록을 확인했어요. 두 사람이 머물렀다는 장소로 가는 길을 찾았어요."),
  d("kaiden", "default", "다만 감시가 삼엄하다. 백성들이 겪는 수탈도 매우 심해져 있었지."),
  d("luna", "serious", "아론과 테오, 일제에 붙잡힌 건 아니겠지…?"),
  d("kaf", "default", "두 사람이라면 무사할 거라고 믿어요…"),
  d("kaf", "default", "감시가 심하니, 우리도 조심히 나아가야겠어요."),
  { id: "u3f6-offer-choice", type: "choice", options: [
    { id: "accept", label: "두 사람을 찾으러 가겠습니다.", nextStepId: "u3f6-offer-accept" },
    { id: "later", label: "잠시 준비하겠습니다.", nextStepId: "u3f6-offer-later" },
  ], advanceMode: "click" },
  // ① accepted (던전 6층 open) the moment it is chosen; ② ends the talk without accepting.
  { id: "u3f6-offer-accept", type: "checkpoint", checkpointId: UNIT3_FLOOR6_QUEST_ACCEPTED_CHECKPOINT, advanceMode: "auto" },
  d("luna", "smile", "좋아! 출발!", { next: "u3f6-offer-end" }),
  d("deneb", "default", "네. 준비되면 다시 이야기해 주세요.", { id: "u3f6-offer-later", next: "u3f6-offer-end" }),
  { id: "u3f6-offer-end", type: "wait", durationMs: 0, advanceMode: "auto" },
], { dialogueSkip: false });

/** Short replayable camp lines while Floor 6 is in progress / done — script lines reused verbatim (none were scripted). */
export const UNIT3_FLOOR6_DENEB_ACTIVE_STORY = camp("unit3-floor6-deneb-active", "데네브", [
  d("deneb", "default", "(플레이어 이름), 지난번에 받은 기록을 확인했어요. 두 사람이 머물렀다는 장소로 가는 길을 찾았어요."),
], { replayable: true });
export const UNIT3_FLOOR6_KAIDEN_ACTIVE_STORY = camp("unit3-floor6-kaiden-active", "카이든", [
  d("kaiden", "default", "다만 감시가 삼엄하다. 백성들이 겪는 수탈도 매우 심해져 있었지."),
], { replayable: true });
export const UNIT3_FLOOR6_DENEB_AFTER_STORY = camp("unit3-floor6-deneb-after", "데네브", [
  d("deneb", "default", "하지만 그 속에서도 사람들은 서로를 돕고, 소중한 것을 지키기 위해 애썼죠."),
], { replayable: true });
export const UNIT3_FLOOR6_KAIDEN_AFTER_STORY = camp("unit3-floor6-kaiden-after", "카이든", [
  d("kaiden", "default", "이제 우리 동료들을 데려올 차례다. 준비가 끝나는 대로 다시 출발하자."),
], { replayable: true });

/* ---------------------------------------------------------------- 시작방 최초 입장 */
export const UNIT3_FLOOR6_START_STORY = sequence("unit3-floor6-start", "던전 6층 시작방", [
  stage("family", 900),
  wait(1500),
  stage("family-caption", 400), // 왼쪽 아래 자막 “1940년대, 국내”
  n("한 가족이 모여 있다. 어른은 통지서를 들고 있고, 아이는 공책에 적힌 자기 이름을 바라본다."),
  d("child", "default", "아버지, 학교에서도 일본식 이름을 쓰라고 해요. 제 이름을 계속 쓰면 안 되나요?"),
  d("father", "default", "우리 이름인데… 마음대로 쓰지도 못하게 하는구나."),
  d("luna", "serious", "듣자 하니 이거…!"),
  d("luna", "serious", "이제는 우리의 이름까지 바꾸라고 하는 거야?"),
  d("kaf", "serious", "공책도 보세요. 우리말로 적은 글을 지운 흔적이 있어요."),
  d("deneb", "serious", "학교에서 일본어를 쓰게 하고, 일본식 성과 이름을 사용하도록 강요하는 것…"),
  d("deneb", "serious", "우리 민족의 말과 문화, 우리가 누구인지에 대한 생각까지 없애려는 거예요."),
  d("kaiden", "serious", "자기 이름과 말을 잊게 해서, 우리 민족이라는 생각까지 없애려는 것이군요."),
  n("가까운 골목에서 급한 발소리가 들린다."),
  d("researcher", "default", "저리 가시오! 저리 가!"),
  d("researcher", "default", "윽, 이것만은…!"),
  d("kaf", "surprised", "누군가의 목소리가 들려요!"),
  d("kaiden", "default", "루나, 소리가 난 장소는?"),
  d("luna", "serious", "저쪽이야! 어서 가 보자!"),
  stage("none", 900),
]);

/* ---------------------------------------------------------------- 메인루트 중간 이벤트: 연구자 구출 → 전투 */
export const UNIT3_FLOOR6_RESCUE_INTRO_STORY = sequence("unit3-floor6-rescue-intro", "원고를 지키는 연구자", [
  stage("researcher-illust", 900),
  wait(1000),
  n("연구자가 책과 원고를 끌어안고 있다. 명부 모양의 괴물이 그를 향해 다가간다."),
  d("researcher", "default", "다, 당신들은 누구요?!"),
  d("kaf", "angry", "이런, 몬스터가 주민을 위협하고 있어요! 지켜야 해요!"),
  d("kaiden", "angry", "(플레이어 이름), 전투 준비다!"),
  stage("none", 800),
]);

/**
 * After the won fight: 연구자 standing on the dungeon screen → talk → 연락원의 확인 기록 over him (its mark and item
 * list glow while he checks them) → both fade out. He lowers his guard a little — not full trust yet.
 */
export const UNIT3_FLOOR6_RESCUE_AFTER_STORY = sequence("unit3-floor6-rescue-after", "연구자 구출", [
  stage("researcher", 700),
  d("researcher", "default", "…다가오지 마시오."),
  d("luna", "surprised", "응? 아저씨, 진정해요. 괴물은 이제 없는걸요!"),
  d("researcher", "default", "알고 있소. 하지만 당신들이 누구인지는 모르지 않소."),
  d("researcher", "default", "왜 나를 도운 거지?! 원고를 넘기라는 말이라면 거절하겠소!"),
  d("deneb", "default", "진정하세요. 빼앗으려는 것이 아니에요. 다친 곳은 없는지 확인하려던 거예요."),
  d("kaf", "default", "원고는 직접 가지고 계세요. 저희는 가까이 가지 않을게요."),
  d("researcher", "default", "…"),
  d("researcher", "default", "…구해 주었는데 미안하지만, 역시 당신들을 믿을 수 없소."),
  d("kaiden", "default", "이해한다. 어려운 시대이지 않나."),
  d("kaiden", "default", "우리는 사람을 찾고 있다. 아론과 테오라는 이름을 들어 보았나?"),
  d("researcher", "default", "…!"),
  d("researcher", "default", "그 이름은 또 어디서 들었소?"),
  d("deneb", "default", "저희를 경계하시는 것을 이해해요."),
  d("deneb", "default", "그렇지만 이것을 보고 판단해주시겠어요?"),
  stage("researcher-record", 900), // ‘연락원의 확인 기록’ 화면 중앙에 fade in (after 데네브's two lines)
  d("deneb", "default", "만주로 보급품을 보내던 연락원이 준 확인서예요."),
  d("deneb", "default", "저희도 만주에 있는 독립운동가들에게 식량과 약을 운반했지요. 확인해 보시겠어요?"),
  stage("researcher-record-highlight", 700), // 표식과 물품 내역
  n("연구자가 종이 아래쪽의 표식과 물품 내역을 살펴본다."),
  d("researcher", "default", "이 표식은… 내가 아는 연락원이 쓰는 것이 맞군."),
  d("researcher", "default", "알겠소, 아직 당신들을 믿을 수는 없지만..."),
  d("researcher", "default", "아론과 테오를 찾는다고 했나... 잘은 모르네만, 두 사람이 독립운동에 필요한 물품을 운반하는 임무를 수행 중이었다는 것을 알고 있소."),
  d("luna", "serious", "그럼 어디 있는지 알아요, 아저씨?"),
  d("researcher", "default", "정확히는 모르오. 다만 그들과 연락하던 사람이 있는 곳은 알려 줄 수 있소."),
  d("deneb", "default", "그곳으로 안내해 주실 수 있나요?"),
  d("researcher", "default", "…우선 나는 이 서적을 맡기러 가야 하오."), // 전형필 is not named yet
  d("researcher", "default", "그곳까지 함께 가 봅시다."),
  stage("none", 900), // 기록과 연구자 PNG fade out
]);

/* ---------------------------------------------------------------- 스토리 이벤트 1: 강제 동원 주민 구출 (→ 전투 → 승리 후) */
const STORY_1 = sequence("unit3-floor6-story-1", "강제 동원을 앞둔 주민들", [
  stage("mobilization", 900),
  wait(1500),
  stage("mobilization-caption", 400), // 왼쪽 아래 자막 “1944년 무렵, 국내”
  cue("boots"), // 군홧발 SFX
  d("soldier", "default", "어이! 얼른얼른 안 움직여!"),
  d("youth", "default", "저는 가고 싶지 않습니다! 어머니를 혼자 두고 갈 수는 없어요!"),
  d("mother", "default", "내 아들을 어디로 데려가는 거요!"),
  d("soldier", "default", "명령이다! 모두 줄을 서라!"),
  d("luna", "serious", "저 사람들을 억지로 데려가고 있어…"),
  d("luna", "serious", "어디로 데려가는 거야?!"),
  d("researcher", "default", "일본군으로 보내려는 것이오. 일제가 전쟁을 벌이면서 우리 청년들까지 군인으로 끌고 가고 있소."),
  d("woman", "default", "집에도 못 가게 하고, 어디로 가는지도 알려 주지 않아…"),
  d("woman", "default", "돌아가고 싶어요…"),
  d("woman2", "default", "우리를 군대가 있는 곳으로 데려간대요. 제발, 누구든 좋으니 우리를…"),
  d("kaf", "serious", "…데네브."),
  d("deneb", "serious", "들었어요, 카프. 저분들을 두고 갈 수는 없어요."),
  d("deneb", "serious", "모두, 전투 준비를!"),
  d("deneb", "serious", "끌려가는 분들을 구출하겠습니다!"),
  d("deneb", "serious", "카프, 주민들을 보호해 주세요. 루나는 주민들의 대피로를 확보해 주세요!"),
  d("researcher", "default", "…당신들은 정말…"),
  d("researcher", "default", "…저 뒤편에 골목이 있소. 내가 길을 알고 있으니, 주민들은 나에게 맡기시오!"),
  d("kaiden", "angry", "좋다. (플레이어 이름), 전투다!"),
  d("soldier", "default", "큭, 네놈들은 뭐야?!"),
  d("soldier", "default", "한꺼번에 쓰러뜨려 주마!"),
  stage("none", 900),
]);
/** Event 1 after the won fight with 민족 말살 집행자 (the event completes only when this ends — played or skipped). */
export const UNIT3_FLOOR6_STORY_1_AFTER = sequence("unit3-floor6-story-1-after", "골목에서 쉬는 구출 주민들", [
  stage("rescued", 900),
  d("youth", "default", "살았습니다… 정말 고맙습니다."),
  d("woman", "default", "집에 돌아갈 수 있을까요?"),
  d("kaf", "default", "바로 큰길로 나가면 다시 붙잡힐 수 있어요. 몸을 숨기는 게 좋습니다."),
  d("researcher", "default", "근처에 믿을 만한 사람들이 있소. 이곳으로 가서 몸을 숨기시고, 조금 후에 돌아가시오."),
  d("woman", "default", "감사합니다… 정말 감사합니다…"),
  n("구출된 주민들은 조심스럽게 골목 너머로 사라졌다."),
  wait(1500), // 잠시 정적
  d("researcher", "default", "…나는 당신들을 정말 믿어도 되는지 확신하지 못했소."),
  d("researcher", "default", "하지만 위험을 무릅쓰고 사람들을 구하는 모습을 보니… 역시 당신들을 믿어도 되겠다는 확신이 드오."),
  d("researcher", "default", "정말 고맙소."),
  d("luna", "smile", "아잇… 흐흐, 이거 조금 부끄러운걸?!"),
  d("luna", "smile", "아저씨, 어서 가요! 가야 할 곳이 있잖아요!"),
  stage("none", 900),
]);

/* ---------------------------------------------------------------- 스토리 이벤트 2: 전형필과 조선어 학회 연구자 */
const STORY_2 = sequence("unit3-floor6-story-2", "책과 문화유산을 지키는 사람들", [
  stage("heritage", 900),
  wait(1500),
  n("방 안에는 책과 원고, 천으로 감싼 그릇들이 놓여 있다."),
  d("archivist", "default", "잠깐. 이분들은 누구십니까?"),
  d("researcher", "default", "내 원고를 지켜 주신 분들이오. 오는 길에는 강제로 끌려가던 사람들까지 구해 주셨소."),
  d("researcher", "default", "내가 직접 보았소. 믿을 만한 분들이오."),
  d("archivist", "default", "…그런 일이 있었군요. 안으로 들어오십시오. 밖에서는 이곳 이야기를 하지 말아 주세요."),
  d("luna", "default", "여기에는 책 말고 다른 물건도 많네. 이 그릇도 지키려는 거야?"),
  d("archivist", "default", "그렇습니다. 우리말과 글뿐 아니라 조상들이 남긴 물건도 지켜야 하니까요."),
  // from here the same person is shown as 전형필
  d("jeon", "default", "제 이름은 전형필입니다. 우리나라의 문화유산이 흩어지거나 나라 밖으로 나가는 것을 막으려 애쓰고 있습니다."),
  d("researcher", "default", "우리 역사를 연구해 글로 남기는 사람들도 있소. 우리가 어떤 역사를 가진 민족인지 잊지 않으려는 것이지."),
  n("연구자가 원고를 내려놓았다. 종이에는 여러 낱말과 뜻이 빼곡하게 적혀 있다."),
  d("researcher", "default", "내 소개가 늦었소. 나는 조선어 학회에 속한 사람으로, 우리말 사전을 만들기 위해 노력하고 있소."),
  d("researcher", "default", "이것은 사전을 만드는 데 필요한 원고요. 당신들이 없었다면 빼앗겼을지도 모르오. 정말 고맙소."),
  d("deneb", "default", "(플레이어 이름) 덕분이죠. 도움이 되어서 다행입니다."),
  d("luna", "serious", "아저씨는 말과 글을 지키고 있었던 거군요. 우리말과 글까지 위협하다니… 너무 분하네."),
  d("jeon", "default", "시를 지어서 마음을 지키려는 사람들도 있습니다. 우리말로 생각하고 느낀 것을 남기는 것이지요."),
  d("kaiden", "default", "말과 역사, 문화유산과 문학… 그대들은 여러 방법으로 민족의 정신을 지키고 있었군."),
  d("researcher", "default", "우리 민족을 위해서라면, 힘들어도 해야 할 일이지."),
  d("researcher", "default", "아론과 테오를 찾고 있다고 했지? 대한민국 임시정부에 가면 소식을 들을 수 있을 것이오."),
  // Phase 7 Hotfix 1: 카프's thanks — these two lines only
  d("kaf", "surprised", "그런가요…!"),
  d("kaf", "surprised", "감사해요. 도움이 되었어요."),
  d("kaiden", "smile", "다음 행선지가 정해졌군."),
  d("jeon", "default", "여러분은 이제 대한민국 임시정부로 향하는 것인가요?"),
  d("jeon", "default", "그렇다면… 실례지만, 부탁드리고 싶은 것이 한 가지 있습니다. 들어주시겠습니까?"),
  d("luna", "smile", "무슨 일인데요, 아저씨?"),
  d("jeon", "default", "여기 있는 이 문화유산들 중 일부는 다른 곳에도 나누어 보관하려 합니다."),
  d("jeon", "default", "이곳에만 보관해 두었다가는, 혹시 일제에 들켰을 때 모두 빼앗길지도 모르니까요."),
  d("jeon", "default", "그래서 말이지만… 혹시 몇 가지 물건을 대한민국 임시정부까지 옮기는 걸 도와주시겠습니까?"),
  d("deneb", "default", "네. 저희가 옮기겠습니다. 마침 가던 길이니까요."),
  d("researcher", "default", "정말 고맙소."),
  d("researcher", "default", "여기 거점에 들어가기 위한 암호 쪽지요."),
  stage("heritage-note", 900), // ‘연락 거점 암호 쪽지’ 화면 중앙에 fade in
  d("researcher", "default", "거점에 도착하면, 이 암호 쪽지를 보여 주시오."),
  d("researcher", "default", "부디 두 사람을 찾을 수 있기를 바라오."),
  stage("none", 1000), // 쪽지와 illust fade out (물품과 암호 쪽지는 자동 소지)
]);
export const UNIT3_FLOOR6_STORY_ROOM_STORIES: readonly StorySequence[] = [STORY_1, STORY_2];

/* ---------------------------------------------------------------- 마지막 방: 문 (→ 2D 이벤트 맵) */
/** The door part of the final room (illustrations + dialogue); the 2D event map follows behind a black fade. */
export const UNIT3_FLOOR6_FINAL_DOOR_STORY = sequence("unit3-floor6-final-door", "비밀 연락 거점", [
  stage("door-closed", 900),
  wait(1500),
  stage("door-closed-caption", 400), // 왼쪽 아래 자막 “대한민국 임시정부”
  n("문을 두드리자 안쪽에서 작은 창이 열린다."),
  stage("door-ajar", 900),
  d("guard", "default", "누구십니까?"),
  d("deneb", "default", "전형필 선생께서 맡기신 물건을 전하러 왔어요. 아론과 테오라는 두 사람도 찾고 있습니다."),
  d("guard", "default", "…그 이름을 어디서 들었습니까?"),
  d("kaf", "default", "우선 이것부터 확인해 주세요."),
  stage("door-ajar-note", 900), // ‘연락 거점 암호 쪽지’ 화면 중앙에 fade in
  n("담당자가 암호를 확인한다."),
  d("guard", "default", "이 쪽지는…"),
  d("guard", "default", "확인했습니다. 안으로 들어오십시오."),
  stage("door-ajar", 700), // 쪽지 fade out
], { dialogueSkip: false });

/* ---------------------------------------------------------------- 2D 이벤트 맵 대사 구간 (Unit3Floor6EventMap) */
const segment = (key: string, steps: StoryStep[]) => sequence(`unit3-floor6-map-${key}`, "대한민국 임시정부 비밀 연락 거점", steps, { dialogueSkip: false });
export const UNIT3_FLOOR6_MAP_SEGMENTS = {
  entrance: segment("entrance", [
    d("guard", "default", "아론과 테오 씨를 찾는다고 하셨습니까?"),
    d("luna", "serious", "응. 혹시 어디 있는지 알아요?"),
    d("guard", "default", "…두 분은 지금 이곳에 있습니다. 다만 부상을 당하셔서…"),
    d("luna", "surprised", "두 사람이 여기 있다고?!"),
    d("kaf", "serious", "부상을 당했나요?"),
    d("guard", "default", "자세한 이야기는 직접 들으시는 편이 좋겠습니다. 안쪽으로 오십시오."),
  ]),
  patriots: segment("patriots", [
    d("kimgu", "default", "소중한 물건을 무사히 전해 주셨군요. 고맙습니다."),
    d("guard", "default", "김구 선생님께서는 한인 애국단을 조직해 의거 활동을 이끌고 계십니다."),
    d("kaf", "default", "(한인 애국단… 분명 윤봉길 의사, 이봉창 의사가 속했던 조직이죠.)"),
    d("deneb", "default", "(네, 맞아요. 아마도 저기에 계신 분들이 그 두 분이겠죠…)"),
    d("kimgu", "serious", "나는 김구라고 하네. 일제의 침략에 맞서고, 우리가 독립을 바란다는 뜻을 널리 알리기 위해 노력하고 있지."),
    d("lee", "serious", "이봉창이라고 합니다. 죽는 것은 두렵지 않소. 영원한 쾌락을 위해, 나는 우리 독립 사업에 헌신할 거요."),
    d("yun", "serious", "제 이름은 윤봉길입니다. 독립을 위해서, 이 한 몸 바칠 각오가 되어 있습니다."),
    d("deneb", "default", "국내에서 우리말과 문화를 지키는 노력도, 국외에서 펼친 독립운동도 계속 이어지고 있었지요."),
    d("deneb", "default", "독립을 위해 목숨을 바치고자 다짐하신 여러분의 마음이 존경스럽습니다."),
    d("kimgu", "default", "허허, 당연히 해야 할 일이지."),
    d("kimgu", "default", "아론과 테오를 찾는다고 했나? 두 사람은 방 안에 있네."),
    d("kimgu", "default", "안내를 부탁하네."),
    d("guard", "default", "예."),
    d("guard", "default", "이쪽입니다. 두 분께 여러분이 오셨다고 알리겠습니다."),
  ]),
  found: segment("found", [
    d("luna", "shout", "테오! 아론!"),
    d("theo", "surprised", "…제 이름을 어떻게 아십니까?"),
    d("luna", "default", "나야, 루나! 드디어 찾았어!"),
  ]),
  /** Hotfix 1: an AUTOMATIC line (no 「다음」) shown while 루나 is still walking; she stops when it closes */
  stop: segment("stop", [
    d("theo", "serious", "잠깐만요, 더 가까이 오지 마십시오!"),
  ]),
  /** after 루나 stopped and the "!" over her head — click dialogue again from here */
  doubt: segment("doubt", [
    d("theo", "serious", "누구신지 먼저 말씀해 주십시오. 저희는 당신들을 모릅니다."),
    d("luna", "sad", "…역시 우리를 기억하지 못하는 거야?"),
    d("kaf", "default", "루나, 진정해요."),
    d("kaf", "default", "예상했던 일이니, 천천히 이야기해요."),
    d("kaiden", "default", "테오, 아론."),
    d("kaiden", "default", "너희들은 지금 이 던전의 영향으로 기억을 잃은 상태다."),
    d("deneb", "default", "그리고 믿기지 않으시겠지만, 저희는 두 분이 기억을 잃기 전의 동료예요."),
    d("deneb", "default", "여러분을 오랫동안 찾고 있었어요."),
    d("theo", "serious", "던전? 기억?"),
    d("theo", "serious", "지금 무슨 말을 하는 겁니까?"),
    d("theo", "serious", "애초에 저희는 지금 당신들을 처음 봅니다. 일제의 스파이가 아니라는 보장이 있습니까?"),
    d("guard", "default", "진정하십시오, 테오 경. 저분들이 가져오신 암호와 전달 물품은 확인했습니다."),
    d("guard", "default", "저희 측 사람인 것은 확실합니다."),
    d("theo", "serious", "…"),
    d("theo", "serious", "…후, 미안하군요. 부상 때문에 예민해진 모양입니다."),
    d("theo", "serious", "…어디에서 저희 소식을 듣고 찾아오셨습니까?"),
  ]),
  /** 연락원의 확인 기록 shown (fade in before this segment) */
  record: segment("record", [
    d("kaf", "default", "두 분이 동행하기로 했던 연락원이 주신 기록이에요."),
    d("theo", "serious", "이 기록은…"),
    d("aron", "default", "테오, 제게도 보여 주시겠습니까?"),
  ]),
  /** after the short highlight of the mark and the duties / items */
  recordAfter: segment("record-after", [
    d("aron", "default", "맞습니다. 저희가 맡았던 임무가 확실합니다."),
    d("aron", "default", "그런데 저희는 부상을 당해 결국 가지 못했었죠…"),
    d("kaf", "default", "두 분이 오지 않아서, 저희가 대신 물건을 전했어요."),
    d("aron", "default", "…그랬군요. 큰 도움이 되었습니다. 감사합니다."),
    d("theo", "default", "저희가 맡았던 일까지 도와주신 거군요. 경계해서 죄송합니다."),
    d("kaiden", "default", "필요한 확인이었다. 사과할 일은 아니야."),
  ]),
  circumstances: segment("circumstances", [
    d("deneb", "default", "무슨 일이 있었나요?"),
    d("aron", "default", "임무 장소로 향하던 길에 쫓기는 사람들을 만났습니다. 그대로 지나칠 수는 없었지요."),
    d("aron", "default", "다른 길로 안내하던 중 다리를 공격받아서 그만…"),
    d("theo", "sad", "처음에는 조금 쉬면 나아질 줄 알았습니다. 그런데 좀처럼 낫지 않았습니다."),
    d("kaiden", "serious", "그래서 약속 장소에 나오지 못한 것이군."),
    d("aron", "default", "예. 테오에게 먼저 가라고 했지만…"),
    d("theo", "serious", "혼자 걷지도 못하는 분을 두고 어떻게 갑니까."),
    d("luna", "sad", "…둘 다 정말 그대로네."),
    d("theo", "default", "…무슨 뜻입니까?"),
    d("luna", "default", "아냐. 두 사람이 함께 있어서 다행이라는 뜻이야."),
    d("deneb", "default", "제가 다리를 살펴봐도 될까요? 치료를 도울 수 있어요."),
    d("aron", "default", "예. 부탁드리겠습니다."),
  ]),
  /** during the first healing light */
  heal: segment("heal", [
    d("aron", "surprised", "이 빛은 대체…?"),
  ]),
  /** after the light scattered without changing anything */
  healFailed: segment("heal-failed", [
    d("deneb", "serious", "…이상하군요."),
    d("kaf", "serious", "…데네브?"),
    d("deneb", "serious", "마법이 제대로 닿지 않아요. 무언가 가로막고 있는 것 같아요."),
  ]),
  /** after the weak light and the dark stain */
  blocked: segment("blocked", [
    d("kaiden", "serious", "던전의 기운입니까?"),
    d("deneb", "serious", "그런 것 같아요. 하지만 원인은 더 알아봐야겠어요."),
    d("theo", "sad", "…그럼 치료할 수 없는 겁니까?"),
    d("kaf", "default", "마법이 통하지 않아도 할 수 있는 일이 있어요. 우선 붕대와 약품부터 확인해 봐요."),
  ]),
  /** over the 붕대 감은 아론 다리 illustration */
  aid: segment("aid", [
    d("aron", "default", "감사합니다. 조금 편해졌습니다."),
  ]),
  memory: segment("memory", [
    d("kaiden", "default", "아론. 어드벤처 아카데미라는 이름은 기억나나?"),
    d("aron", "serious", "어드벤처… 아카데미…"),
  ]),
  /** after a short silence */
  memoryAfter: segment("memory-after", [
    d("aron", "serious", "…모르겠습니다. 그런데 이상하게 낯설지만은 않군요."),
    d("luna", "default", "테오, 너도 생각해 봐. 우리 같이 원정을 다녔잖아."),
    d("theo", "serious", "저는 물품을 챙기고 다친 사람들을 돕고 있었습니다."),
    d("theo", "serious", "여러분과 원정을 다녔다는 기억은… 없습니다."),
    d("kaf", "default", "…저도 여러분과 마찬가지로 동료들을 알아보지 못했어요. 하지만 조금씩 기억을 되찾았죠."),
    d("kaf", "default", "지금 당장 떠올리려고 애쓰지 않아도 돼요."),
    d("aron", "default", "…미안합니다."),
    d("deneb", "default", "미안해하지 말아요. 무리하지 않아도 괜찮아요."),
    d("guard", "default", "시간이 늦었습니다. 잠시 휴식을 취하시는 게 좋겠습니다."),
    d("deneb", "default", "네. 저희는 나중에 다시 찾아올게요."),
    d("deneb", "default", "휴식을 취하도록 해요, 아론, 테오."),
    d("kaf", "default", "이만 베이스캠프로 돌아가죠. 겸사겸사 아론과 테오에게 필요한 물품을 챙겨 와도 좋겠어요."),
    d("luna", "smile", "그러자!"),
    d("luna", "smile", "날이 밝으면 다시 올게, 테오, 아론!"),
  ]),
} as const;
export type Unit3Floor6MapSegmentKey = keyof typeof UNIT3_FLOOR6_MAP_SEGMENTS;

/* ---------------------------------------------------------------- 퀘스트 완료 (데네브) */
export const UNIT3_FLOOR6_QUEST_COMPLETE_STORY = camp("unit3-floor6-quest-complete", "퀘스트 완료: 사라지지 않도록", [
  d("deneb", "default", "수고했어요, (플레이어 이름). 끌려가던 주민들을 구하고, 아론과 테오도 찾았네요."),
  d("kaiden", "default", "연구자도 자네가 사람들을 지키는 모습을 보고 마음을 열었지. 말뿐 아니라 행동으로 믿음을 얻은 것이다."),
  d("deneb", "default", "일제는 사람들의 자유뿐 아니라 말과 글, 역사와 문화까지 빼앗으려 했어요."),
  d("deneb", "default", "하지만 그 속에서도 사람들은 서로를 돕고, 소중한 것을 지키기 위해 애썼죠."),
  d("kaiden", "default", "이제 우리 동료들을 데려올 차례다. 준비가 끝나는 대로 다시 출발하자."),
]);

/** Never played: Floor 6 has no post-event talk (its post-event flag is the event-2 flag). */
export const UNIT3_FLOOR6_POST_EVENTS_STORY = sequence("unit3-floor6-post-events", "던전 6층", [wait(0)]);

export const UNIT3_FLOOR6_ALL_STORIES: readonly StorySequence[] = [
  UNIT3_FLOOR6_QUEST_OFFER_STORY, UNIT3_FLOOR6_START_STORY, UNIT3_FLOOR6_RESCUE_INTRO_STORY, UNIT3_FLOOR6_RESCUE_AFTER_STORY,
  ...UNIT3_FLOOR6_STORY_ROOM_STORIES, UNIT3_FLOOR6_STORY_1_AFTER, UNIT3_FLOOR6_FINAL_DOOR_STORY,
  ...Object.values(UNIT3_FLOOR6_MAP_SEGMENTS), UNIT3_FLOOR6_QUEST_COMPLETE_STORY,
];
