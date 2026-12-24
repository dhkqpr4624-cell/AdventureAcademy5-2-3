import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";

/**
 * Unit 3 · Floor 7 dialogue — 「8·15 광복과 달라진 생활」 / 퀘스트 「함께 돌아갈 곳」 (Phase 8).
 * Source: the Phase 8 request script (Dungeon7 story). Speakers, expressions, wording, choices and order are kept;
 * stage directions are screen cues (Unit3Floor7Screen) — never shown as dialogue. "(플레이어 이름)" is replaced by
 * the saved name. The script's checkpoint notes (1·4·7문항 체크포인트, 구간 복원, "재도전 시 이 이벤트 나타나지 않음")
 * are NOT implemented: the request replaced them — Floor 7 is always retried from the beginning and every mid
 * story plays again in a new attempt.
 *
 * Portraits: 아론 · 테오 use the Floor 6 period portraits until their memories return in the 6-question story,
 * then their own Adventure Academy portraits (their period costume standing / support PNGs stay).
 */
export const UNIT3_FLOOR7_ASSET = (path: string) => `${import.meta.env.BASE_URL}assets/chapter3/${path}`;
const asset = UNIT3_FLOOR7_ASSET;

const portraitActor = (id: string, name: string, imageUrl: string): StoryActor => ({
  id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default",
  portraits: { default: { imageUrl, placeholder: { label: name, gradient: "linear-gradient(135deg,#30291f,#111)" } } },
});
const voiceActor = (id: string, name: string): StoryActor => ({ id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default", portraits: {} });
/** requested expression → an existing one (no new portraits were supplied for these) */
const withAlias = (actor: StoryActor, aliases: Record<string, string>): StoryActor => ({
  ...actor,
  portraits: {
    ...actor.portraits,
    ...Object.fromEntries(Object.entries(aliases).flatMap(([alias, target]) => actor.portraits[target] && !actor.portraits[alias] ? [[alias, actor.portraits[target]]] : [])),
  },
});

/** 카프 "offensive smile (신규)" — the supplied angried_smile portrait (quest completion only). */
export const UNIT3_FLOOR7_KAF_OFFENSIVE_SMILE = asset("floor7/portraits/kaf-offensive-smile.png");
const kaf: StoryActor = {
  ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf",
  portraits: {
    ...UNIT3_KAF_ACADEMY_ACTOR.portraits,
    offensiveSmile: { imageUrl: UNIT3_FLOOR7_KAF_OFFENSIVE_SMILE, placeholder: { label: "카프", gradient: "linear-gradient(135deg, #3a2430, #111)" } },
  },
};
export const UNIT3_FLOOR7_ACTORS: Record<string, StoryActor> = {
  deneb: CHAPTER3_STORY_ACTORS.deneb,
  kaiden: CHAPTER3_STORY_ACTORS.kaiden,
  kaf,
  luna: { ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined },
  // before the memories return: the Floor 6 period portraits (one each)
  aron: portraitActor("aron", "아론", asset("floor6/portraits/aron-period.png")),
  theo: portraitActor("theo", "테오", asset("floor6/portraits/theo-period.png")),
  // after: their own Adventure Academy portraits
  aronAcademy: withAlias({ ...CHAPTER3_STORY_ACTORS.aron, id: "aronAcademy", displayRole: undefined }, { surprised: "default", shout: "shouting" }),
  theoAcademy: withAlias({ ...CHAPTER3_STORY_ACTORS.theo, id: "theoAcademy", displayRole: undefined }, { serious: "default", shout: "surprised" }),
  resident: voiceActor("resident", "주민"),
  residents: voiceActor("residents", "주민들"),
  returnee: voiceActor("returnee", "귀환 동포"),
  child: portraitActor("child", "아이", asset("floor2/portraits/student.png")),
  teacher: voiceActor("teacher", "교사"),
};
type ActorId = keyof typeof UNIT3_FLOOR7_ACTORS;
export const UNIT3_FLOOR7_PORTRAIT_URLS: string[] = [
  asset("floor6/portraits/aron-period.png"), asset("floor6/portraits/theo-period.png"), asset("floor2/portraits/student.png"), UNIT3_FLOOR7_KAF_OFFENSIVE_SMILE,
];

let auto = 0;
const nextId = (prefix: string) => `u3f7-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
const d = (actorId: ActorId, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(actorId), type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR7_ACTORS[actorId].name,
  activeActorId: actorId, expression, text, nextStepId: opts.next, advanceMode: "click",
});
const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR7_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});
const camp = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}) =>
  sequence(id, title, steps, { onCompleteScreen: "baseCamp", ...extra });

/* ---------------------------------------------------------------- 퀘스트 수령 (데네브) */
export const UNIT3_FLOOR7_QUEST_ACCEPTED_CHECKPOINT = "unit3-floor7-quest-accepted";
export const UNIT3_FLOOR7_QUEST_OFFER_STORY = camp("unit3-floor7-quest-offer", "퀘스트 수령: 함께 돌아갈 곳", [
  d("deneb", "default", "(플레이어 이름), 아론과 테오에게 가져갈 물품을 준비했어요. 이제 다시 만나러 가죠."),
  d("kaf", "default", "약과 붕대도 챙겼어요. 아론이 걷기 어렵다면 옮길 수 있도록 준비했고요."),
  d("luna", "smile", "이번에는 같이 돌아오는 거야. 어제 약속했잖아!"),
  d("kaiden", "default", "두 사람이 우리를 기억하지 못하더라도 서두르지 마라. 어제처럼 차근차근 설명하면 된다."),
  d("deneb", "default", "네. 다시 찾아오겠다는 약속을 지키러 가요."),
  { id: "u3f7-offer-choice", type: "choice", options: [
    { id: "accept", label: "두 사람에게 돌아가겠습니다.", nextStepId: "u3f7-offer-accept" },
    { id: "later", label: "잠시 준비하겠습니다.", nextStepId: "u3f7-offer-later" },
  ], advanceMode: "click" },
  // ① accepted (던전 7층 open) the moment it is chosen; ② ends the talk without accepting.
  { id: "u3f7-offer-accept", type: "checkpoint", checkpointId: UNIT3_FLOOR7_QUEST_ACCEPTED_CHECKPOINT, advanceMode: "auto" },
  d("luna", "smile", "좋아! 출발!", { next: "u3f7-offer-end" }),
  d("deneb", "default", "네. 준비되면 다시 이야기해 주세요.", { id: "u3f7-offer-later", next: "u3f7-offer-end" }),
  { id: "u3f7-offer-end", type: "wait", durationMs: 0, advanceMode: "auto" },
], { dialogueSkip: false });

/** Short replayable camp lines while Floor 7 is in progress / done — script lines reused verbatim (none were scripted). */
export const UNIT3_FLOOR7_DENEB_ACTIVE_STORY = camp("unit3-floor7-deneb-active", "데네브", [
  d("deneb", "default", "네. 다시 찾아오겠다는 약속을 지키러 가요."),
], { replayable: true });
export const UNIT3_FLOOR7_KAIDEN_ACTIVE_STORY = camp("unit3-floor7-kaiden-active", "카이든", [
  d("kaiden", "default", "두 사람이 우리를 기억하지 못하더라도 서두르지 마라. 어제처럼 차근차근 설명하면 된다."),
], { replayable: true });
export const UNIT3_FLOOR7_DENEB_AFTER_STORY = camp("unit3-floor7-deneb-after", "데네브", [
  d("deneb", "default", "광복을 맞은 사람들도 돌아갈 곳을 찾고, 생활을 다시 꾸려 가기 시작했어요."),
], { replayable: true });
export const UNIT3_FLOOR7_KAIDEN_AFTER_STORY = camp("unit3-floor7-kaiden-after", "카이든", [
  d("kaiden", "default", "우리에게도 해야 할 일이 있지. 이제야 원점이군."),
], { replayable: true });

/**
 * Hotfix 1 · camp talk with 아론 / 테오 after the rescue (no camp lines were scripted): their own quest-completion
 * lines about recovering and checking the supplies, reused verbatim. No shop, no quest.
 */
export const UNIT3_FLOOR7_ARON_CAMP_STORY = camp("unit3-floor7-aron-camp", "아론", [
  d("aronAcademy", "default", "회복하는 동안 기록과 경로를 정리하겠습니다."),
], { replayable: true });
export const UNIT3_FLOOR7_THEO_CAMP_STORY = camp("unit3-floor7-theo-camp", "테오", [
  d("theoAcademy", "default", "저도 보급품을 확인하겠습니다."),
], { replayable: true });

/* ---------------------------------------------------------------- 퀘스트 완료 (데네브) */
export const UNIT3_FLOOR7_QUEST_COMPLETE_STORY = camp("unit3-floor7-quest-complete", "퀘스트 완료: 함께 돌아갈 곳", [
  d("deneb", "default", "수고했어요, (플레이어 이름). 끝까지 길을 지켜 준 덕분에 아론과 테오를 데려올 수 있었어요."),
  d("luna", "smile", "이제 일곱 명이야. 처음 출발했을 때처럼!"),
  d("deneb", "default", "광복을 맞은 사람들도 돌아갈 곳을 찾고, 생활을 다시 꾸려 가기 시작했어요."),
  d("deneb", "default", "하지만 어려움이 모두 사라진 것은 아니었죠. 앞으로 어떤 나라를 세울지도 함께 풀어야 할 과제였고요."),
  d("kaiden", "default", "우리에게도 해야 할 일이 있지. 이제야 원점이군."),
  d("aronAcademy", "default", "회복하는 동안 기록과 경로를 정리하겠습니다."),
  d("theoAcademy", "default", "저도 보급품을 확인하겠습니다."),
  d("kaf", "offensiveSmile", "잠깐만요~?"),
  d("kaf", "offensiveSmile", "그 전에 둘 다 충분히 쉬는 거예요."),
  d("luna", "scared", "히, 히익..."),
  d("luna", "scared", "걱정해 줄 때의 카프 얼굴... 무서워..."),
]);

/* ---------------------------------------------------------------- the floor screen: segments (one StoryPlayer each) */
const segment = (key: string, steps: StoryStep[]) => sequence(`unit3-floor7-${key}`, "함께 돌아갈 곳", steps, { dialogueSkip: false });
/** One segment per stretch of dialogue; the screen runs the stage directions between them. */
export const UNIT3_FLOOR7_SEGMENTS = {
  /* [시작 — 다시 잊힌 만남] */
  greet: segment("greet", [
    d("luna", "smile", "약속대로 왔어! 잘 쉬었어?"),
    d("theo", "serious", "잠깐, 거기 멈추십시오."),
  ]),
  // (잠시 정적)
  who: segment("who", [
    d("theo", "default", "당신들은..."),
    d("theo", "default", "…누구십니까?"),
    d("luna", "default", "응? 지난번에 왔었잖아. 필요한 물품도 가져왔어."),
    d("theo", "serious", "어제요? 무슨 말씀인지 모르겠습니다."),
    d("kaf", "serious", "…저희가 다리에 붕대도 감아 드렸는데, 기억나지 않나요?"),
    d("aron", "default", "붕대는 테오가 감아 주었습니다만…"),
    d("aron", "default", "여러분을 만난 기억은 없습니다."),
    d("aron", "default", "여기에는 어떻게 들어오신 겁니까?"),
  ]),
  // (잠시 정적)
  forgot: segment("forgot", [
    d("luna", "surprised", "어제 이야기한 것까지 전부…?"),
    d("kaiden", "serious", "데네브님. 어제보다 던전의 영향이 강해진 것 같습니다."),
    d("deneb", "serious", "네. 짐작은 하고 있었지만."),
    d("deneb", "serious", "바로 하루 전의 기억까지 잊어버리다니..."),
  ]),
  // (테오가 아론 쪽으로 몸을 돌림)
  suspicious: segment("suspicious", [
    d("theo", "serious", "두 분이서 무슨 이야기를 하는 겁니까? 수상하군요."),
    d("theo", "serious", "아론님께 가까이 오지 마십시오."),
    d("kaf", "default", "알겠어요. 우선 진정해요."),
  ]),
  /* [이상한 흐름] */
  sound: segment("sound", [
    d("aron", "serious", "…방금 무슨 소리입니까?"),
  ]),
  // (루나가 출입구 방향을 바라봄)
  door: segment("door", [
    d("luna", "serious", "…잠깐. 들어왔던 문이 이상해."),
  ]),
  // (출입구 검은 안개 · 문 가장자리 소멸)
  back: segment("back", [
    d("kaiden", "serious", "물러서라!"),
  ]),
  // (큰 진동 · 균열 · 먼지 · 카메라 흔들림)
  wall: segment("wall", [
    d("theo", "surprised", "벽이…!"),
  ]),
  // (데네브의 보호 VFX)
  collapse: segment("collapse", [
    d("kaf", "serious", "이곳이 무너지고 있어요!"),
    d("deneb", "serious", "기억만 사라지는 게 아니에요. 공간까지 삼켜지고 있어요."),
    d("luna", "serious", "오른쪽 통로는 아직 열려 있어! 저쪽으로 나갈 수 있어!"),
    d("kaiden", "serious", "시간이 없다! 두 사람부터 옮기지!"),
    d("theo", "serious", "잠깐만요, 아론님을 어디로 데려가려는 겁니까?!"),
    d("kaiden", "serious", "여기 남아 있으면 위험하다! 의심하는 것은 이해하지만, 살아 나가는 것이 먼저야!"),
    d("theo", "serious", "...!"),
    d("aron", "default", "…테오, 저도 동의합니다."),
    d("aron", "default", "상태가 이상해요. 이곳은... 저희가 알고 있는 임시 정부가 아닙니다."),
    d("theo", "serious", "..."),
    d("theo", "serious", "좋습니다, 따라가겠습니다!"),
    d("deneb", "default", "믿어주어서 고마워요."),
    d("deneb", "default", "자, 모두 탈출 준비를!"),
  ]),
  /* [탈출 준비] (after the support swap) */
  prepare: segment("prepare", [
    d("deneb", "serious", "제가 뒤에서 검은 기운을 막겠어요. 루나는 앞길을 확인해 주세요."),
    d("luna", "serious", "맡겨만 줘!"),
    d("theo", "serious", "제가 아론님 상태를 살피겠습니다."),
    d("aron", "default", "…부탁드리겠습니다."),
    d("deneb", "serious", "(플레이어 이름), 보호를 유지하려면 당신의 힘이 필요해요. 함께 길을 열어요."),
  ]),
  /* [3문항 처리 후] */
  talk3: segment("talk3", [
    d("theo", "serious", "…당신들은 대체 누구입니까? 왜 저희를 위해 이렇게까지 하는 겁니까?"),
    d("kaf", "default", "동료니까요. 두 분이 기억하지 못해도, 저희에게는 소중한 동료예요."),
    d("aron", "default", "…믿기 어려운 이야기군요."),
    d("kaiden", "default", "지금 당장 믿으라는 뜻은 아니다. 우선 무사히 나가자."),
    d("luna", "serious", "앞쪽도 오래 버티지는 못하겠어. 계속 가야 해."),
    d("deneb", "default", "아론, 조금만 더 힘내 주세요."),
  ]),
  /* [6문항 처리 후] (테오가 아론 가까이 이동 · 물품 가방 확인) */
  bandage: segment("bandage", [
    d("theo", "serious", "붕대가 느슨해졌습니다. 잠깐만 확인하겠습니다."),
    d("kaf", "default", "여기 여분이 있어요."),
  ]),
  // (루나의 물품 가방에서 작은 물건이 떨어짐 · 낙하 SFX · 자동 회수)
  dropped: segment("dropped", [
    d("theo", "default", "루나, 가방에서 물건이 또 떨어지지 않았습니까. 출발하기 전에 잘 챙기라고 그렇게 말씀드렸는데."),
  ]),
  // (잠시 정적)
  name: segment("name", [
    d("luna", "surprised", "…테오."),
    d("theo", "surprised", "…제가 방금…"),
    d("kaf", "default", "루나의 이름을 불렀어요."),
    d("theo", "serious", "…어쩐지 익숙하군요... 루나가 까먹고 챙기지 않은 물건을 다시 챙겨 주고, 출발 준비를 확인하고…"),
    d("aron", "serious", "…"),
  ]),
  /* [함께 돌아오는 기억] (본부 회상 이미지 dissolve) */
  hq: segment("hq", [
    d("theo", "serious", "본부에서… 모두 모였죠."),
    d("theo", "serious", "제가 챙긴 물건을 확인하고…"),
    d("aron", "serious", "저는 항상 먼저 길을 살폈죠. 모두가 안전하게 들어갈 수 있도록…"),
  ]),
  // (짧은 포탈 SFX · 포탈 진입 회상 이미지)
  academy: segment("academy", [
    d("theo", "surprised", "…어드벤처 아카데미."),
    d("aron", "surprised", "던전에 들어오고 나서 가장 중요한 것을 잊고 있었군요. 저도... 테오, 당신도…"),
    d("theo", "sad", "…예. 이제 기억납니다."),
  ]),
  // (회상 fade out · 검은 기운 흔들림 · 푸른 입자) — from here both have their memories back
  remembered: segment("remembered", [
    d("aronAcademy", "default", "데네브님, 카이든님… 카프, 루나."),
    d("aronAcademy", "default", "그리고 (플레이어 이름)…"),
    d("theoAcademy", "sad", "…어제 찾아오셨던 일도 기억납니다. 저희가 또 잊어버렸군요."),
    d("luna", "sad", "돌아온 거지? 둘 다…"),
    d("aronAcademy", "default", "예. 늦어서 죄송합니다."),
    d("kaiden", "smile", "...사과할 일이 아니지 않나."),
    /* [아직 지켜보고 싶은 것] */
    d("theoAcademy", "default", "… 이곳에서 저희는 스스로를 이 시대의 독립운동가라고 생각해왔습니다."),
    d("theoAcademy", "default", "다친 분들을 돌보고... 물품을 운반했죠."),
    d("aronAcademy", "default", "저희가 도왔던 사람들은 지금 어떻게 되었을까요."),
    d("kaf", "smile", "그 마음, 잘 알아요."),
    d("luna", "smile", "이곳에서의 '나'도, '나'인 거지?"),
    d("deneb", "default", "기억을 되찾았다고 그분들을 잊을 필요는 없어요. 저희도 함께 기억할 테니까요.."),
    d("aronAcademy", "serious", "…그렇다면 더더욱 앞으로 나아가야겠군요."),
    d("aronAcademy", "serious", "그분들이 바라던 대한의 독립을, 저도 끝까지 지켜보고 싶습니다."),
    d("theoAcademy", "default", "저도 그렇습니다. 기다리던 사람들이 어떤 날을 맞는지 보고 싶습니다."),
    d("luna", "default", "응. 함께 지켜보자! 그러니까 여기서 멈추면 안 돼."),
  ]),
  /* [치유를 가로막는 힘] (다리의 검은 기운이 옅어짐) */
  healStart: segment("heal-start", [
    d("deneb", "serious", "…기운이 달라졌어요. 잠깐 치료해 볼게요."),
  ]),
  // (Healing_Start · Heal_SFX → Healing_Loop, 빛이 다리에 도달)
  healed: segment("healed", [
    d("aronAcademy", "surprised", "…따뜻하군요. 어제와 다릅니다."),
    d("kaf", "default", "마법이 닿고 있어요."),
    d("deneb", "default", "기억을 되찾으면서 던전의 힘이 약해진 것 같아요."),
    d("deneb", "default", "하지만 지금은 길게 치료할 수 없어요. 우선 여기서 나가야 해요."),
  ]),
  // (낮은 진동 SFX)
  moveOn: segment("move-on", [
    d("kaiden", "serious", "... 던전이 다시 움직이고 있군."),
    d("kaiden", "serious", "데네브님, 다시 움직여야겠습니다."),
    d("deneb", "default", "네. 모두, 계속 나아가요!"),
  ]),
  /* [7~10문항 — 모두 함께 나아가라] (뒤편 · 출구 안개) */
  finalStretch: segment("final-stretch", [
    d("luna", "serious", "앞에 길이 보여! 저기만 지나면 돼!"),
    d("deneb", "serious", "뒤는 제가 막겠어요. 모두 계속 나아가요!"),
  ]),
  /* [호위 실패] — before the memories return (period portraits) */
  fail: segment("fail", [
    d("aron", "sad", "…더는 다리에 힘이…"),
    d("theo", "shout", "아론님!"),
    d("kaf", "serious", "멈춰요! 지금은 더 움직이면 안 돼요!"),
  ]),
  /** the same lines after the memories returned (Adventure Academy portraits) */
  failRemembered: segment("fail-remembered", [
    d("aronAcademy", "sad", "…더는 다리에 힘이…"),
    d("theoAcademy", "shout", "아론님!"),
    d("kaf", "serious", "멈춰요! 지금은 더 움직이면 안 돼요!"),
  ]),
  // (데네브의 보호 VFX가 일행 전체를 감쌈)
  failHold: segment("fail-hold", [
    d("deneb", "serious", "제가 막고 있을게요. 우선 아론의 상태부터 살펴봐요!"),
    d("kaiden", "serious", "길을 다시 확인해야 한다. 이대로는 빠져나갈 수 없어."),
  ]),
  /* [탈출 직후 — 갑작스러운 고요] */
  quiet: segment("quiet", [
    d("luna", "serious", "…멈췄어."),
    d("kaiden", "serious", "뒤쪽의 기운도 더는 따라오지 않는군요."),
    d("kaf", "default", "갑자기 이렇게 조용해지다니…"),
  ]),
  // (잠시 정적 · 멀리서 군중의 목소리)
  voices: segment("voices", [
    d("luna", "default", "잠깐, 이 목소리들..."),
    d("luna", "default", "…들려?"),
  ]),
  /* [광복] (시민 · 자막) */
  liberationNews: segment("liberation-news", [
    d("resident", "default", "일본이 항복했소! 우리나라가 해방되었소!"),
  ]),
  // (대한 독립 만세 SFX)
  liberationManse: segment("liberation-manse", [
    d("residents", "default", "대한 독립 만세!"),
    d("theoAcademy", "surprised", "…해방되었다고요?"),
    d("aronAcademy", "surprised", "마침내…"),
    d("deneb", "smile", "1945년 8월 15일, 일본이 연합국에 항복하면서 우리나라는 일제의 지배에서 벗어났죠."),
    d("deneb", "smile", "그동안 국내외에서 이어 온 독립운동이 빛을 발한 순간이군요..."),
    d("luna", "sad", "…이번에는 마음껏 외칠 수 있는 거네."),
    d("kaf", "smile", "우리가 만났던 사람들의 노력이 여기까지 이어진 거예요."),
    d("theoAcademy", "sad", "물품을 전해 주던 분들도… 이 소식을 들었겠지요."),
    d("aronAcademy", "smile", "…이날을 함께 볼 수 있어서 다행입니다."),
  ]),
  /* [침묵하는 검은 인영] */
  strange: segment("strange", [
    d("luna", "default", "…그런데 이상해. 아까까지 그렇게 쫓아오던 기운이 없어졌어."),
    d("kaiden", "serious", "방심하지 마라. 우선 주변을 살펴보겠다."),
  ]),
  figureSilence: segment("figure-silence", [
    d("deneb", "serious", "…"),
  ]),
  /** 데네브's inner voice (shown in the dialogue box with the inner-voice style) */
  figureThought: segment("figure-thought", [
    d("deneb", "serious", "…설마…"),
  ]),
  notice: segment("notice", [
    d("kaf", "default", "데네브?"),
  ]),
  nothing: segment("nothing", [
    d("deneb", "default", "..."),
    d("deneb", "default", "아무것도... 아니에요."),
    d("deneb", "default", "…우선 아론이 쉴 곳부터 찾아요."),
    d("kaf", "default", "...?"),
    d("kaf", "default", "네, 그러죠."),
  ]),
  /* [광복 이후 — 돌아갈 곳을 찾는 사람들] */
  relief: segment("relief", [
    n("나라를 떠났던 동포들이 고향으로 돌아갈 준비를 했다. 사람들은 식량을 나누고 머물 곳을 안내했다."),
    d("returnee", "default", "이제 집으로 돌아갈 수 있겠구려. 식구들이 살아 있는지부터 알아봐야겠소."),
    d("resident", "default", "우선 이쪽에서 쉬십시오. 먹을 것은 함께 나누겠습니다."),
    d("luna", "default", "모두 기뻐하면서도 바쁘게 움직이네."),
    d("deneb", "default", "많은 동포가 고국으로 돌아오려고 했어요. 하지만 돌아온 뒤에도 집과 일자리, 먹을 것이 필요했죠."),
    d("theoAcademy", "default", "제가 정리한 물품 장부를 전해 드리겠습니다. 도움이 될 겁니다."),
    d("aronAcademy", "default", "길을 적은 수첩도 함께 부탁드립니다."),
    n("일행은 장부와 수첩을 전달했다. 담당자는 남은 일을 이어서 맡겠다고 약속했다."),
    d("kaf", "default", "이제 두 사람이 맡았던 일도 다른 사람들에게 이어졌네요."),
    d("theoAcademy", "default", "…예. 저희도 돌아갈 준비를 해야겠습니다."),
  ]),
  // (교실 일러스트로 전환)
  classroom: segment("classroom", [
    n("학교에서는 우리말로 수업할 준비를 했다. 아이들은 공책에 자기 이름을 적었다."),
    d("child", "default", "이제 제 이름을 그대로 써도 되는 거죠?"),
    d("teacher", "default", "그래. 네 이름을 또박또박 써 보렴."),
  ]),
  /* [전원 귀환] */
  return: segment("return", [
    d("kaiden", "default", "캠프로 이어지는 길을 확인했다. 이동해도 좋겠습니다."),
    d("deneb", "default", "좋아요. 돌아가죠. 모두 함께."),
    d("theoAcademy", "default", "이곳에서 있었던 일도 잊지 않겠습니다."),
    d("aronAcademy", "default", "예. 함께 도왔던 사람들도, 오늘 본 모습도요."),
    d("luna", "smile", "좋아. 이번에는 한 명도 빠지지 않는 거야!"),
  ]),
} as const;
export type Unit3Floor7SegmentKey = keyof typeof UNIT3_FLOOR7_SEGMENTS;

/* ---------------------------------------------------------------- screen texts (script) */
export const UNIT3_FLOOR7_TEXTS = {
  guide: "문제를 풀어 일행의 탈출을 도와주세요.\n\n정답이면 위협을 막고 안전하게 이동합니다.\n오답이면 보호가 약해져 아론의 상태가 나빠집니다.\n\n아론의 상태가 0이 되면 도전 실패.",
  title: "함께 돌아갈 곳",
  gaugeLabel: "아론의 상태",
  success: "호위 성공 — 무너지는 공간을 벗어났습니다.",
  failMessage: "아론이 더는 이동을 버티지 못했습니다.\n다시 도전해 안전하게 탈출해 주세요.",
  failTitle: "구출 실패",
  retry: "7층 처음부터 다시 도전",
  toCamp: "베이스캠프로 돌아가기",
  liberationCaption: "1945년 8월 15일 이후, 광복을 맞은 거리",
  afterCaption: "광복 이후",
} as const;

/** Every Floor 7 sequence (checks: wording, speakers). */
export const UNIT3_FLOOR7_ALL_SEQUENCES: readonly StorySequence[] = [
  UNIT3_FLOOR7_QUEST_OFFER_STORY, ...Object.values(UNIT3_FLOOR7_SEGMENTS), UNIT3_FLOOR7_QUEST_COMPLETE_STORY,
];
