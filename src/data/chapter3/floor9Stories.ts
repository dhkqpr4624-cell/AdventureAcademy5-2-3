import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";

/**
 * Unit 3 · Floor 9 dialogue — 「6·25 전쟁과 남겨진 사람들」 / 퀘스트 「돌아갈 집을 기억하며」 (Phase 10).
 * Quest giver / reporter: 카이든. The whole expedition (데네브 · 카이든 · 카프 · 루나 · 아론 · 테오) goes in.
 * Stage directions are stage phases (Unit3Floor9Stage), waits, camera and sound cues — never shown as dialogue.
 * "(플레이어 이름)" is replaced by the saved name. Monsters: 총을 든 검은 형체 (normal) · 포화의 그림자 (elite).
 *
 * DIALOGUE TEXT: the supplied Dungeon 9 script, verbatim (speaker, expression, text, order). Script lines that are
 * directions ("잠시 정적", fades, VFX, SFX, camera) are waits / stage phases / cues, never dialogue.
 * Camp talk outside the script (talking to 카이든 / 데네브 while the quest runs or after it) only REPEATS script lines.
 */
export const UNIT3_FLOOR9_STAGE_ID = "unit3-floor9-stage";

const asset = (path: string) => `${import.meta.env.BASE_URL}assets/chapter3/${path}`;
export const UNIT3_FLOOR9_ILLUST = {
  warOpening: asset("floor9/illust/war-opening.png"),
  childTrapped: asset("floor9/illust/child-trapped.png"),
  childRescued: asset("floor9/illust/child-rescued.png"),
  reliefCenter: asset("floor9/illust/relief-center.png"),
  reliefMessenger: asset("floor9/illust/relief-messenger.png"),
  refugeesAgain: asset("floor9/illust/refugees-again.png"),
  armisticeNews: asset("floor9/illust/armistice-news.png"),
  ruinedVillage: asset("floor9/illust/ruined-village.png"),
  prepareAttack: asset("floor9/illust/prepare-attack.png"),
  resonance: asset("floor9/illust/resonance.png"),
  resonanceImpact: asset("floor9/illust/resonance-impact.png"),
  kaidenCatch: asset("floor9/illust/kaiden-catch.png"),
  /** substitute for the missing "검은 안개 너머의 인영" illustration: the Floor 8 foggy alley (+ fog + figure PNG) */
  alley: asset("floor8/illust/foggy-empty-alley.png"),
} as const;
export const UNIT3_FLOOR9_MAPS = {
  initialWar: asset("floor9/maps/initial-war.png"),
  incheon: asset("floor9/maps/incheon.png"),
  chineseIntervention: asset("floor9/maps/chinese-intervention.png"),
} as const;
/** 검은 형체 standing = the existing 검은 인영 (Silent_Shadow) standing PNG (request). */
export const UNIT3_FLOOR9_FIGURE = asset("floor7/standing/silent-shadow-standing.png");

const portraitActor = (id: string, name: string, imageUrl: string): StoryActor => ({
  id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default",
  portraits: { default: { imageUrl, placeholder: { label: name, gradient: "linear-gradient(135deg,#30291f,#111)" } } },
});
const voiceActor = (id: string, name: string): StoryActor => ({ id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default", portraits: {} });
const withAlias = (actor: StoryActor, aliases: Record<string, string>): StoryActor => ({
  ...actor,
  portraits: {
    ...actor.portraits,
    ...Object.fromEntries(Object.entries(aliases).flatMap(([alias, target]) => actor.portraits[target] && !actor.portraits[alias] ? [[alias, actor.portraits[target]]] : [])),
  },
});
const LUNA_HURT = { imageUrl: asset("floor9/portraits/luna-hurt.png"), placeholder: { label: "루나", gradient: "linear-gradient(135deg,#3a1f2a,#111)" } };

export const UNIT3_FLOOR9_ACTORS: Record<string, StoryActor> = {
  deneb: CHAPTER3_STORY_ACTORS.deneb, // has the existing "hurt" portrait
  kaiden: CHAPTER3_STORY_ACTORS.kaiden,
  kaf: withAlias({ ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf" }, { serious: "default" }),
  // Phase 10: the supplied Luna_Hurt portrait
  luna: withAlias({ ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined, portraits: { ...CHAPTER3_STORY_ACTORS.luna.portraits, hurt: LUNA_HURT } }, { surprised: "scared" }),
  aron: { ...CHAPTER3_STORY_ACTORS.aron, displayRole: undefined },
  theo: withAlias({ ...CHAPTER3_STORY_ACTORS.theo, displayRole: undefined }, { serious: "default" }),
  child: portraitActor("child", "아이", asset("floor9/portraits/child.png")),
  guardian: portraitActor("guardian", "보호자", asset("floor9/portraits/guardian.png")),
  reliefOfficer: portraitActor("reliefOfficer", "구호소 담당자", asset("floor9/portraits/relief-officer.png")),
  // no portrait supplied: voice only
  messenger: voiceActor("messenger", "연락원"),
  injured: voiceActor("injured", "다친 주민"),
  resident: voiceActor("resident", "주민"),
  residentVoice: voiceActor("residentVoice", "주민의 목소리"),
  // the start room's crying child is the child of the rescue (same supplied portrait), named as the script names it
  youngChild: portraitActor("youngChild", "어린 아이", asset("floor9/portraits/child.png")),
  unknown: voiceActor("unknown", "알 수 없는 목소리"),
};
type ActorId = keyof typeof UNIT3_FLOOR9_ACTORS;
export const UNIT3_FLOOR9_PORTRAIT_URLS: string[] = ["child", "guardian", "reliefOfficer"]
  .map((id) => UNIT3_FLOOR9_ACTORS[id].portraits.default?.imageUrl)
  .concat(LUNA_HURT.imageUrl)
  .filter((url): url is string => Boolean(url));

let auto = 0;
const nextId = (prefix: string) => `u3f9-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
const d = (actorId: ActorId, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(actorId), type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR9_ACTORS[actorId].name,
  activeActorId: actorId, expression, text, nextStepId: opts.next, advanceMode: "click",
});
/** "dialogue" lines of the script: narration */
const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });
/** several lines of one speaker */
const ds = (actorId: ActorId, expression: string, ...texts: string[]): StoryStep[] => texts.map((text) => d(actorId, expression, text));
const wait = (durationMs: number): StoryStep => ({ id: nextId("wait"), type: "wait", durationMs, advanceMode: "auto" });
/** Stage phase (Unit3Floor9Stage); hides the dialogue box while it changes. */
const stage = (phase: string, durationMs = 750): StoryStep => ({
  id: nextId(`stage-${phase}`), type: "setStagePhase", stageId: UNIT3_FLOOR9_STAGE_ID, phase, durationMs, hideDialogue: true, advanceMode: "auto",
});
/** Sound / camera cue (DungeonScreen → unit3StoryFloors → floor9Sfx / the sky-look camera). */
export const UNIT3_FLOOR9_CUE_PREFIX = "u3f9:";
export const UNIT3_FLOOR9_SKY_LOOK_CUE = `${UNIT3_FLOOR9_CUE_PREFIX}sky-look`;
/** Phase 10 hotfix: slower tilt up (1.6 s), hold on the sky 2.5 s, slower tilt down (1.6 s) */
export const UNIT3_FLOOR9_SKY_LOOK_RAMP_MS = 1600;
export const UNIT3_FLOOR9_SKY_LOOK_HOLD_MS = 2500;
export const UNIT3_FLOOR9_SKY_LOOK_MS = UNIT3_FLOOR9_SKY_LOOK_RAMP_MS * 2 + UNIT3_FLOOR9_SKY_LOOK_HOLD_MS;
const cue = (name: string): StoryStep => ({ id: nextId(`cue-${name}`), type: "checkpoint", checkpointId: `${UNIT3_FLOOR9_CUE_PREFIX}${name}`, advanceMode: "auto" });

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR9_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});
const camp = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}) =>
  sequence(id, title, steps, { onCompleteScreen: "baseCamp", ...extra });

/* ---------------------------------------------------------------- C1 퀘스트 수령 (카이든, 던전 8층 이후) */
export const UNIT3_FLOOR9_QUEST_ACCEPTED_CHECKPOINT = "unit3-floor9-quest-accepted";
export const UNIT3_FLOOR9_QUEST_OFFER_STORY = camp("unit3-floor9-quest-offer", "퀘스트 수령: 돌아갈 집을 기억하며", [
  d("kaiden", "default", "(플레이어 이름), 준비됐나? 검은 기운이 이어진 길을 확인했다."),
  d("aron", "serious", "그런데...다음 층 입구에서 폭발음이 들렸습니다. 사람들이 달리는 소리도 났고요."),
  d("luna", "serious", "…또 사람들이 위험한 거야?"),
  d("kaf", "default", "...자세한 건 들어가서 확인해 보면 알게 되겠죠."),
  ...ds("theo", "serious", "던전의 기운을 무시하면 안 됩니다.", "지난 번에 보였던 수상한 형체의 정체도...아직 확인하지 못했으니까요."),
  ...ds("luna", "serious", "응... 던전의 기운이 점점 짙어지는 게 느껴져.", "어떤 강력한 몬스터가 있을지 모르니, 모두 조심해야겠어."),
  { id: "u3f9-offer-choice", type: "choice", options: [
    { id: "accept", label: "함께 확인하겠습니다.", nextStepId: "u3f9-offer-accept-1" },
    { id: "later", label: "잠시 준비하겠습니다.", nextStepId: "u3f9-offer-later" },
  ], advanceMode: "click" },
  d("kaiden", "default", "준비가 끝나면 다시 와라.", { id: "u3f9-offer-later", next: "u3f9-offer-end" }),
  d("kaiden", "default", "좋다. 이번에도 함께 움직인다.", { id: "u3f9-offer-accept-1" }),
  d("kaiden", "default", "강해진 던전의 기운에 유의하며 나아가도록 하지."),
  { id: "u3f9-offer-accept", type: "checkpoint", checkpointId: UNIT3_FLOOR9_QUEST_ACCEPTED_CHECKPOINT, advanceMode: "auto" },
  { id: "u3f9-offer-end", type: "wait", durationMs: 0, advanceMode: "auto" },
], { dialogueSkip: false });

// Camp talk while the quest runs / after it: script lines repeated (no new text).
export const UNIT3_FLOOR9_KAIDEN_ACTIVE_STORY = camp("unit3-floor9-kaiden-active", "카이든", [
  ...ds("kaiden", "default", "좋다. 이번에도 함께 움직인다.", "강해진 던전의 기운에 유의하며 나아가도록 하지."),
], { replayable: true });
export const UNIT3_FLOOR9_KAIDEN_AFTER_STORY = camp("unit3-floor9-kaiden-after", "카이든", [
  d("kaiden", "default", "다음은 역사포식자와의 싸움이다. 장비와 보급품을 확인하고, 충분히 쉬어 둬라."),
], { replayable: true });
export const UNIT3_FLOOR9_DENEB_AFTER_STORY = camp("unit3-floor9-deneb-after", "데네브", [
  ...ds("deneb", "serious", "무엇 때문에 역사를 지우려고 하는지… 직접 확인해야겠어요.", "하지만 그가 현실의 시간까지 삼키게 둘 수는 없어요. 반드시 막아야 해요."),
], { replayable: true });

/* ---------------------------------------------------------------- C2 시작방 */
export const UNIT3_FLOOR9_START_STORY = sequence("unit3-floor9-start", "던전 9층 시작방", [
  cue("artillery"), // 멀리서 포성
  stage("war-opening", 900),
  stage("war-opening-caption", 1200),
  ...ds("theo", "surprised", "여긴..!", "전쟁통이로군요..!"),
  d("kaiden", "angry", "6.25 전쟁..."),
  n("북한군이 38도선을 넘어 남쪽을 기습 공격하며 전쟁이 시작되었다."),
  n("사람들은 서둘러 짐을 챙겨 피란길에 올랐다."),
  d("resident", "default", "어서 가야 해! 짐은 내려놓고 아이부터 데려와!"),
  ...ds("youngChild", "default", "엄마..! 엄마..!", "어디있어요..! 엄마...!"),
  d("resident", "default", "으, 으윽..."),
  ...ds("deneb", "sad", "...", "6.25 전쟁으로 인해 주민들이 피해받은 모습이 보여요...", "이렇게나 끔찍하다니..."),
  stage("none", 800),
  ...ds("luna", "surprised", "... 하늘을 봐...!", "하늘이 이상해!"),
  stage("none", 900), // 잠시 정적
  // 카메라가 잠시 하늘을 올려다 보고 2초 뒤 원래 화면으로 (input locked; skip restores the camera)
  cue("sky-look"),
  stage("none", UNIT3_FLOOR9_SKY_LOOK_MS + 400),
  ...ds("aron", "angry", "땅도 마찬가지로 심하게 오염되어 있어요...", "주변에서 강력한 던전의 기운이 느껴집니다.", "숨 쉬기 힘들 정도의 강한 기운이군요...!"),
  ...ds("kaf", "surprised", "잠깐...!", "모두, 앞을 보세요...!"),
  cue("noise"),
  stage("figure-in", 1400),
  ...ds("theo", "angry", "저 형체는...!", "이전에 보았던 그 형체가 틀림 없습니다!"),
  stage("figure-stop", 2800), // 파란 글씨 "그만..."
  stage("figure-in", 300),
  d("kaiden", "angry", "또다시 목소리가..!"),
  d("aron", "angry", "윽, 추격하겠습니다!"),
  stage("figure-gone", 1100),
  ...ds("kaf", "angry", "...!", "또 사라졌어요...!"),
  ...ds("theo", "angry", "아직 흔적이 남아있을 겁니다!", "흔적을 따라가면 분명..!"),
  stage("none", 900), // 잠시 정적
  d("residentVoice", "default", "누가 좀 도와주세요! 아이가 저 안에 있어요!"),
  d("kaf", "angry", "…! 이 목소리는...!"),
  d("kaiden", "angry", "주민의 목소리군! 저쪽에서 들려왔다!"),
  ...ds("deneb", "angry", "주민을 구하는 게 우선입니다!", "어서 가죠!"),
  stage("none", 500),
]);

/* ---------------------------------------------------------------- C3 필수 구조 (아이) → 전투 → 구조 후 */
export const UNIT3_FLOOR9_RESCUE_INTRO_STORY = sequence("unit3-floor9-rescue-intro", "무너진 담장 앞의 아이", [
  stage("child-trapped", 1000),
  n("무너진 담장 안쪽에 아이가 웅크리고 있다."),
  n("잿더미 사이에서 검은 그림자들이 일어나 길을 막는다."),
  d("kaf", "angry", "저건...? 아까 봤던 그 형체잖아?!"),
  ...ds("theo", "angry", "하지만 아까 봤던 그 검은 형체와는 조금 달라 보입니다...!", "대체 뭐가 어떻게 되고 있는 건지..."),
  d("child", "default", "엄마…!"),
  d("guardian", "default", "조금만 기다려! 엄마가 갈게!"),
  ...ds("kaiden", "angry", "생각할 시간이 없군!", "카프, 아이를 부탁한다!"),
  d("kaf", "angry", "네! (플레이어 이름), 저 검은 형체들을 물리쳐 주세요!"),
  stage("none", 500),
]);
export const UNIT3_FLOOR9_RESCUE_AFTER_STORY = sequence("unit3-floor9-rescue-after", "아이를 안은 보호자", [
  stage("child-rescued", 900),
  d("guardian", "default", "고맙습니다… 정말 고맙습니다."),
  d("kaf", "default", "아이는 괜찮아요. 두 분 모두 다친 곳은 없나요?"),
  d("guardian", "default", "네. 그런데 남편을 찾을 수가 없어요. 피란길에서 그만 떨어져서…"),
  d("aron", "default", "앞쪽에 구호소가 있습니다. 다친 사람들을 돌보고, 헤어진 가족의 소식도 모으는 곳 같습니다."),
  ...ds("guardian", "default", "그럼 거기로 가 봐야겠군요.", "고마워요... 정말로..."),
  stage("none", 600),
  n("아이와 보호자는 구호소 방향으로 사라졌다."),
  stage("none", 900), // 잠시 정적
  cue("noise"),
  stage("figure-in", 1400),
  ...ds("aron", "angry", "...!", "다시 나타났습니다!"),
  stage("figure-noise", 2400), // 빨간 글씨 "■...■■...■..!"
  stage("figure-in", 300),
  ...ds("luna", "hurt", "윽..!?", "뭐라고 하는지 하나도 모르겠어...!"),
  stage("figure-gone", 1000),
  ...ds("theo", "angry", "...!", "사라졌습니다. 저쪽 방향입니다!"),
  d("aron", "angry", "추격하겠습니다!"),
  d("kaiden", "angry", "모두, 진형을 유지하고 나아가도록!"),
]);

/* ---------------------------------------------------------------- C4 이벤트 1 (구호소) */
const STORY_1 = sequence("unit3-floor9-story-1", "임시 구호소", [
  stage("relief-center", 1500),
  ...ds("theo", "angry", "검은 형체의 흔적이 여기에서 끊겼습니다.", "그런데 이곳은..."),
  d("kaf", "serious", "...구호소군요."),
  n("구호소에는 다친 사람과 가족을 찾는 사람들이 모여 있다."),
  ...ds("reliefOfficer", "default", "...", "아이와 함께 오셨군요. 이쪽에서 잠시 쉬십시오."),
  d("guardian", "default", "...남편을 찾고 있어요. 혹시 이름을 남길 수 있을까요?"),
  d("reliefOfficer", "default", "물론입니다. 헤어진 장소도 함께 적어 주세요."),
  ...ds("luna", "default", "…이렇게 많은 사람이 다치거나 가족을 잃어버렸다니", "전쟁이란 건... 말로만 들었던 것보다 더 참혹하네..."),
  cue("artillery-far"), // 멀리서 포성
  ...ds("luna", "serious", "...!", "바깥에서 포격음이 계속 들리잖아...!", "전쟁은 지금 어떻게 되고 있는 거야?"),
  stage("map-initial", 1000),
  d("reliefOfficer", "default", "국군이 남쪽으로 밀려났습니다. 지금은 우리나라를 도우러 온 유엔군과 함께 낙동강 부근을 지키고 있다고 합니다."),
  ...ds("kaiden", "serious", "…어떻게든 버티고 있는 건가.", "위태롭군..."),
  stage("relief-center", 800), // 지도 fade out
  d("theo", "default", "저희가 도울 일은 없습니까?"),
  d("reliefOfficer", "default", "그렇다면 이 물과 담요를 나눠 주시겠습니까? 도움이 필요한 사람이 많습니다."),
  n("일행은 구호소 사람들과 함께 물과 담요를 나누었다."),
  stage("none", 1500), // illust fade out, 약 1.5초 뒤
  cue("noise"),
  stage("figure-in", 1400),
  ...ds("kaiden", "angry", "...!", "다시 나타났군!"),
  d("deneb", "default", "..."),
  stage("figure-gone", 1000),
  ...ds("kaf", "serious", "이번엔 저쪽 방향으로 사라졌어요...!", "쫓겠습니다!"),
]);

/* ---------------------------------------------------------------- C5 이벤트 2 (연락원 → 인천 → 피란 → 중국군) */
const STORY_2 = sequence("unit3-floor9-story-2", "소식을 전하는 연락원", [
  stage("relief-messenger", 1500),
  d("messenger", "default", "인천에서 상륙 작전이 성공했답니다! 국군과 유엔군이 서울도 되찾았다고 합니다!"),
  d("injured", "default", "정말인가요? 그럼 집으로 돌아갈 수 있나요?"),
  stage("map-incheon", 1000),
  n("인천 상륙 작전 이후 국군과 유엔군은 반격에 나섰다."),
  n("서울을 되찾은 뒤에는 38도선을 넘어 북쪽으로 진격했다."),
  stage("refugees-again", 1600),
  stage("blackout", 1400), // 화면을 짧게 어둡게 했다가 밝히며 시간이 흘렀음을 표현
  stage("map-chinese", 1100),
  n("그러나 중국군이 전쟁에 참전하면서 전세가 다시 바뀌었다."),
  n("국군과 유엔군이 물러나자, 집으로 돌아가려던 사람들도 다시 피란길에 올랐다."),
  d("guardian", "default", "돌아갈 수 있는 줄 알았는데…"),
  d("child", "default", "엄마, 우리 집에 못 가?"),
  d("guardian", "default", "…조금만 더 기다리자. 아빠도 찾아야지."),
  d("luna", "sad", "…"),
  stage("none", 1500), // 지도 fade out, 약 1.5초 뒤
  cue("noise"),
  stage("figure-in", 1400),
  d("theo", "serious", "또 나타났군요...!"),
  ...ds("luna", "angry", "이게 벌써 몇 번째야...!", "대체 정체가 뭐야?!"),
  stage("figure-gone", 1000),
  ...ds("aron", "angry", "이번엔 저쪽 방향입니다.", "추격하겠습니다!"),
]);
export const UNIT3_FLOOR9_STORY_ROOM_STORIES = [STORY_1, STORY_2] as const;
export const UNIT3_FLOOR9_POST_EVENTS_STORY = sequence("unit3-floor9-post-events", "던전 9층", [wait(0)]);

/* ---------------------------------------------------------------- C6 + D 마지막 방 */
export const UNIT3_FLOOR9_FINAL_STORY = sequence("unit3-floor9-final", "돌아갈 집을 기억하며", [
  // C6 정전 · 무너진 마을
  stage("armistice", 1500),
  stage("armistice-caption", 600), // 왼쪽 아래 자막
  cue("radio"), // 라디오 잡음
  n("오랜 전투와 회담 끝에 정전 협정이 체결되었다."),
  n("싸움은 멈추었지만, 남과 북이 갈라진 상황은 계속되었다."),
  d("reliefOfficer", "default", "…이제 총소리는 멈추겠군요."),
  d("child", "default", "그럼 아빠도 돌아와?"),
  d("guardian", "default", "…아빠도 분명 우리를 찾고 있을 거야."),
  stage("ruined-village", 1000),
  n("전쟁은 수많은 사람의 목숨을 앗아 갔다. 집과 학교, 공장도 무너졌다."),
  n("가족과 헤어진 사람들은 전쟁이 멈춘 뒤에도 오랫동안 서로를 기다려야 했다."),
  stage("none", 900),
  // D2 붙잡고 있는 것 — 3D 화면 위, 길 앞에 검은 안개
  stage("fog", 1500),
  d("kaiden", "serious", "…모두 멈춰라."),
  stage("fog-alley", 1000),
  stage("fog-figure", 1600),
  cue("sharp-noise"),
  stage("fog-alert", 2000), // 빨간 글씨 "……!" + 가장자리 어두운 VFX + 짧은 흔들림
  stage("fog-tense", 500), // 빨간 글씨 fade out
  d("luna", "hurt", "으윽…! 귀를 막아도 들려…!"),
  d("theo", "angry", "머릿속에서… 소리가 울립니다…!"),
  d("aron", "angry", "저 형체 때문입니다! 이대로 두어서는…!"),
  stage("prepare-attack", 1000),
  d("kaiden", "angry", "…내가 앞을 막겠다. 아론, 함께 움직여라!"),
  d("deneb", "serious", "잠깐만요!"),
  d("kaiden", "angry", "데네브님…?"),
  cue("noise-fade"), // 잡음과 가장자리 VFX를 서서히 약하게
  stage("prepare-attack-calm", 1400),
  ...ds("deneb", "serious", "…저 안에서 슬픔과 고통이 느껴져요. 처음 마주쳤을 때부터 계속요.", "어쩌면… 제가 전에 겪었던 것과 비슷한 상태일지도 몰라요."),
  d("kaf", "serious", "데네브, 당신이 던전의 일부가 되어 있었던 때를 말하는 건가요?"),
  d("deneb", "default", "네. 제 뜻대로 말하거나 움직이기 어려웠죠. 저 형체도 그런 건지 확인하고 싶어요."),
  d("kaiden", "serious", "가까이 가시겠다는 겁니까? 지금도 이 정도인데…"),
  d("deneb", "serious", "잠깐이면 돼요. 기운을 느껴 보면, 무엇을 전하려는지 알 수 있을지도 몰라요."),
  d("kaiden", "serious", "…제가 바로 뒤에 있겠습니다. 위험하면 즉시 물러나십시오."),
  // D3 검은 형체와의 감응
  stage("resonance", 1000),
  d("deneb", "default", "…제 말이 들리나요?"),
  stage("resonance-purple", 900), // 인영 위치에 보랏빛 VFX가 약하게
  d("deneb", "default", "무슨 말을 하려는 건지, 듣고 싶어요."),
  stage("resonance-reach", 1600), // 손의 푸른빛 → 가슴까지 천천히
  cue("noise-low"),
  stage("resonance-link", 1400), // 반투명 검은 레이어, 잡음 낮게
  stage("resonance-voice-1", 2600),
  stage("resonance-link", 900), // 잠시 정적
  stage("resonance-voice-2", 2600),
  stage("resonance-unstable", 900), // 보랏빛 강해짐, 푸른빛 불안정
  d("deneb", "serious", "…무엇을 잊으려는 건가요?"),
  cue("noise-cut"), // 잡음이 겹치며 뒷말이 끊김
  stage("resonance-voice-3", 2400),
  stage("resonance-unstable", 500),
  d("deneb", "sad", "…괴로운 건가요?"),
  stage("resonance-unstable", 900), // 잠시 정적
  stage("resonance-gather", 1600), // 가슴 부근으로 검은 기운
  d("kaiden", "angry", "데네브님! 물러나십시오!"),
  // D4 충격
  cue("impact"),
  stage("impact", 1100),
  stage("impact-hold", 300),
  d("deneb", "hurt", "윽…!"),
  stage("kaiden-catch", 900),
  d("kaiden", "angry", "데네브님!"),
  d("kaf", "angry", "두 분, 뒤로 물러나세요!"),
  d("theo", "angry", "괜찮으십니까?!"),
  d("deneb", "hurt", "…괜찮아요. 잠깐… 숨만 고르면 돼요."),
  stage("fog-figure-after", 1400),
  stage("fog-figure-fade", 1800), // 인영이 천천히 흐려지고, 검은 기운이 골목 끝으로
  d("aron", "serious", "형체가 사라집니다…!"),
  d("kaiden", "angry", "쫓지 마라! 우선 모두의 상태부터 확인해!"),
  cue("noise-stop"),
  stage("fog-empty", 1200), // 인영 · 보랏빛 · 검은 기운 · 잡음 · 가장자리 VFX 종료
  // D5 감응으로 전해진 것 (전용 일러스트 미제공 — 데네브를 받아 낸 카이든 일러스트로 대체)
  stage("deneb-tells", 900),
  d("kaf", "default", "...데네브! 괜찮아요?"),
  d("deneb", "serious", "덕분에, 괜찮아요."),
  d("kaf", "default", "...무리하지 말아요. 아직 일어서지 않아도 괜찮아요..."),
  ...ds("deneb", "serious", "고마워요. 그나저나, 그 검은 형체와 관련해서....", "…오래 들여다보지는 못했어요. 하지만 역사포식자와 이어져 있다는 건 느꼈어요."),
  d("luna", "serious", "그럼 저게 역사포식자인 거야?"),
  d("deneb", "default", "본체인지는 모르겠어요. 역사포식자에게서 떨어져 나온 생각이나 감정… 그런 것일지도 몰라요."),
  d("kaf", "serious", "…무엇을 느끼셨나요?"),
  d("deneb", "sad", "깊은 슬픔과 고통이요. 그리고… 모두가 역사를 잊게 해야 한다는 생각이 아주 강했어요."),
  d("theo", "serious", "그래서 역사를 삼키고 있는 겁니까? 모두가 잊어버리도록…"),
  d("deneb", "serious", "그에게는 그럴 이유가 있는 것 같아요. 다만, 무엇 때문에 그렇게까지 하려는지는 알 수 없었어요."),
  d("kaiden", "serious", "…마지막에 기운이 거칠어졌습니다. 더 전해진 것은 없습니까?"),
  d("deneb", "serious", "사라지기 직전에… 분명히 저희에게 한 말이 있었어요."),
  stage("final-dim", 700),
  stage("final-wait", 2600),
  stage("final-dim", 500),
  stage("final-stop", 2800),
  stage("deneb-tells", 700),
  d("luna", "serious", "…우리가 쫓아오고 있다는 걸 알고 있었구나."),
  d("aron", "serious", "저 너머에서 기다리고 있는 모양입니다."),
  d("kaiden", "default", "…우선 캠프로 돌아간다. 상대가 기다리고 있다면, 우리도 준비를 갖춰야지."),
  stage("none", 700),
  stage("blackout", 1200), // 화면 전체 fade out → 베이스캠프
]);

/* ---------------------------------------------------------------- G 베이스캠프 첫 귀환 + 퀘스트 완료 (카이든) */
export const UNIT3_FLOOR9_CAMP_CUE_PREFIX = "u3f9-camp:";
const castCue = (who: "kaf" | "luna" | "theo"): StoryStep => ({ id: nextId(`cast-${who}`), type: "checkpoint", checkpointId: `${UNIT3_FLOOR9_CAMP_CUE_PREFIX}${who}`, advanceMode: "auto" });
/** 카이든 + 데네브 standing; 카프 · 루나 · 테오 fade in on their cues (Chapter3BaseCampScreen). */
export const UNIT3_FLOOR9_BASE_CAMP_RETURN_STORY = camp("unit3-floor9-base-camp-return", "베이스캠프 귀환", [
  wait(700),
  castCue("kaf"), wait(1000),
  d("kaf", "serious", "어지럽거나 아픈 곳은 없나요?"),
  d("deneb", "default", "네. 이제 괜찮아요. 걱정을 끼쳤네요."),
  d("kaiden", "serious", "다음에는 그 기운을 혼자 받아 내려고 하지 마십시오."),
  d("kaf", "default", "…정말이지! 당신 때문에 제명에 못 살아요!"),
  castCue("luna"), wait(1000),
  d("luna", "serious", "그 안에서 무슨 일이 있었는지는 아직 몰라도… 우리까지 전부 잊게 둘 수는 없어."),
  castCue("theo"), wait(1000),
  d("theo", "default", "그러려면 우선 재정비가 필수입니다. 모두 최종 결전을 준비하고 다시 모입시다."),
]);
export const UNIT3_FLOOR9_QUEST_COMPLETE_STORY = camp("unit3-floor9-quest-complete", "퀘스트 완료: 돌아갈 집을 기억하며", [
  d("kaiden", "default", "수고했다, (플레이어 이름). 역사포식자가 기다리는 곳까지 길을 찾았다."),
  ...ds("deneb", "serious", "무엇 때문에 역사를 지우려고 하는지… 직접 확인해야겠어요.", "하지만 그가 현실의 시간까지 삼키게 둘 수는 없어요. 반드시 막아야 해요."),
  d("kaiden", "default", "다음은 역사포식자와의 싸움이다. 장비와 보급품을 확인하고, 충분히 쉬어 둬라."),
]);
