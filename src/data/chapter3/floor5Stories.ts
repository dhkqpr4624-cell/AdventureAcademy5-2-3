import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";

/**
 * Unit 3 · Floor 5 dialogue — 「달라진 통치, 이어지는 독립운동」 / 퀘스트 「국경 너머로 이어지는 길」 (Phase 6).
 * Source: the Phase 6 request script (Dungeon5_Story). Speakers, expressions, wording, choices and order are
 * kept; stage directions are stage phases (Unit3Floor5Stage), waits and sound cues — never shown as dialogue.
 * The player has no standing PNG; "(플레이어 이름)" is replaced by the saved name.
 * 연락원 · 보급 담당자 (and the 신문 판매원 · 상인 · 독립군 · 연락병) are fictional people; 홍범도 · 김좌진's lines are
 * creative lines based on the historical situation (the stage shows a short notice while they speak).
 */
export const UNIT3_FLOOR5_STAGE_ID = "unit3-floor5-stage";

const asset = (path: string) => `${import.meta.env.BASE_URL}assets/chapter3/${path}`;
export const UNIT3_FLOOR5_ILLUST = {
  street: asset("floor5/illust/newspaper-street.png"), // 1920년대 신문 가판대와 거리
  alley: asset("floor5/illust/liaison-alley.png"), // 골목에서 보따리를 숨기는 연락원
  market: asset("floor5/illust/native-goods-market.png"), // 우리 물건을 권하는 시장 사람들
  bongoSupply: asset("floor5/illust/bongo-supply.png"), // 독립군에게 식량을 전하는 동포들
  bongoValley: asset("floor5/illust/bongo-valley.png"), // 봉오동 골짜기의 독립군
  cheongsanSupply: asset("floor5/illust/cheongsan-supply.png"), // 청산리에서 보급품을 받는 독립군
  cheongsanBattle: asset("floor5/illust/cheongsan-battle.png"), // 청산리에서 싸우는 독립군
  cheongsanRest: asset("floor5/illust/cheongsan-rest.png"), // 청산리 전투 뒤 쉬고 있는 독립군
  hideout: asset("floor5/illust/liaison-hideout.png"), // 보급품이 놓인 연락원의 은신처
} as const;
export const UNIT3_FLOOR5_RECORDS = {
  erased: asset("floor5/records/name-erased-record.png"), // 이름이 지워진 보급 기록
  ledger: asset("floor5/records/supply-ledger.png"), // 보급품 전달 장부
  /** Phase 7: 연락원의 확인 기록 — the record handed over at the hideout (place, duties, items, the delivery
   *  confirmation and the liaison's own seal; drawn by tools/make_record.py — no file was supplied). Shown again
   *  and highlighted on Floor 6. */
  confirm: asset("floor5/records/liaison-confirmation-record.png"),
} as const;
export const UNIT3_FLOOR5_LIAISON_STANDING = asset("floor5/standing/liaison.png");

const portraitActor = (id: string, name: string, imageUrl: string): StoryActor => ({
  id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default",
  portraits: { default: { imageUrl, placeholder: { label: name, gradient: "linear-gradient(135deg,#30291f,#111)" } } },
});

export const UNIT3_FLOOR5_ACTORS: Record<string, StoryActor> = {
  deneb: CHAPTER3_STORY_ACTORS.deneb,
  kaiden: CHAPTER3_STORY_ACTORS.kaiden,
  kaf: { ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf" },
  luna: { ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined },
  // supplied portraits (one each; every expression falls back to it)
  liaison: portraitActor("liaison", "연락원", asset("floor5/portraits/liaison.png")),
  seller: portraitActor("seller", "신문 판매원", asset("floor5/portraits/newspaper-seller.png")),
  merchant: portraitActor("merchant", "상인", asset("floor5/portraits/merchant.png")),
  supply: portraitActor("supply", "보급 담당자", asset("floor5/portraits/supply-officer.png")),
  hong: portraitActor("hong", "홍범도", asset("floor5/portraits/hong-beom-do.png")),
  kim: portraitActor("kim", "김좌진", asset("floor5/portraits/kim-jwa-jin.png")),
  // no 독립군 / 연락병 portraits were supplied: existing Unit 3 portraits reused (fixed per person). Hotfix 2: never
  // 민수's (Floor 1 porter.png) — 연락병 uses the young street resident (headband, rope pack).
  soldier: portraitActor("soldier", "독립군", asset("floor1/portraits/militia-liaison.png")),
  messenger: portraitActor("messenger", "연락병", asset("floor1/portraits/street-resident-2.png")),
};
type ActorId = keyof typeof UNIT3_FLOOR5_ACTORS;
export const UNIT3_FLOOR5_PORTRAIT_URLS: string[] = ["liaison", "seller", "merchant", "supply", "hong", "kim", "soldier", "messenger"]
  .map((id) => UNIT3_FLOOR5_ACTORS[id].portraits.default?.imageUrl)
  .filter((url): url is string => Boolean(url));

let auto = 0;
const nextId = (prefix: string) => `u3f5-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
const d = (actorId: ActorId, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(actorId), type: "dialogue", speakerId: actorId, speakerName: UNIT3_FLOOR5_ACTORS[actorId].name,
  activeActorId: actorId, expression, text, nextStepId: opts.next, advanceMode: "click",
});
const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });
const wait = (durationMs: number): StoryStep => ({ id: nextId("wait"), type: "wait", durationMs, advanceMode: "auto" });
/** Illustration stage phase (Unit3Floor5Stage); hides the dialogue box while it changes. */
const stage = (phase: string, durationMs = 750): StoryStep => ({
  id: nextId(`stage-${phase}`), type: "setStagePhase", stageId: UNIT3_FLOOR5_STAGE_ID, phase, durationMs, hideDialogue: true, advanceMode: "auto",
});
/** Sound cue (DungeonScreen → unit3StoryFloors → floor5Sfx). */
export const UNIT3_FLOOR5_CUE_PREFIX = "u3f5:";
const cue = (name: string): StoryStep => ({ id: nextId(`cue-${name}`), type: "checkpoint", checkpointId: `${UNIT3_FLOOR5_CUE_PREFIX}${name}`, advanceMode: "auto" });

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR5_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});
const camp = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}) =>
  sequence(id, title, steps, { onCompleteScreen: "baseCamp", ...extra });

/* ---------------------------------------------------------------- 퀘스트 수령 (데네브) */
export const UNIT3_FLOOR5_QUEST_ACCEPTED_CHECKPOINT = "unit3-floor5-quest-accepted";
export const UNIT3_FLOOR5_QUEST_OFFER_STORY = camp("unit3-floor5-quest-offer", "퀘스트 수령: 국경 너머로 이어지는 길", [
  d("luna", "smile", "(플레이어 이름)! 이번에는 내가 먼저 주변을 살펴봤어!"),
  d("luna", "smile", "다음 층에도 사람들이 살고 있더라. 신문을 파는 가게도 있고, 학교에 가는 아이들도 있었어."),
  d("luna", "smile", "그런데… 이번엔 어쩐지 평화로워 보였어."),
  d("kaf", "default", "혼자 멀리 가지는 않았겠죠?"),
  d("luna", "default", "물론이지! 입구 근처만 확인하고 바로 돌아왔어. 카프 선배는 걱정이 너무 많다니까."),
  d("kaiden", "default", "아론과 테오의 흔적을 발견할 수 있을지도 모르겠군."),
  d("deneb", "default", "네. 거리에서 두 사람을 본 사람이 있는지 물어보죠."),
  d("deneb", "default", "다만 평온해 보인다고 방심해서는 안 돼요. 이곳도 던전 안이니까요."),
  { id: "u3f5-offer-choice", type: "choice", options: [
    { id: "accept", label: "거리로 가겠습니다.", nextStepId: "u3f5-offer-accept" },
    { id: "later", label: "잠시 준비하겠습니다.", nextStepId: "u3f5-offer-later" },
  ], advanceMode: "click" },
  // ① accepted (던전 5층 open) the moment it is chosen; ② ends the talk without accepting.
  { id: "u3f5-offer-accept", type: "checkpoint", checkpointId: UNIT3_FLOOR5_QUEST_ACCEPTED_CHECKPOINT, advanceMode: "auto" },
  d("deneb", "smile", "좋아요. 이번에도 함께 움직여요.", { next: "u3f5-offer-end" }),
  d("deneb", "default", "네. 준비되면 다시 이야기해 주세요.", { id: "u3f5-offer-later", next: "u3f5-offer-end" }),
  { id: "u3f5-offer-end", type: "wait", durationMs: 0, advanceMode: "auto" },
], { dialogueSkip: false });

/** Short replayable camp lines while Floor 5 is in progress / done — script lines reused verbatim (none were scripted). */
export const UNIT3_FLOOR5_DENEB_ACTIVE_STORY = camp("unit3-floor5-deneb-active", "데네브", [
  d("deneb", "default", "다만 평온해 보인다고 방심해서는 안 돼요. 이곳도 던전 안이니까요."),
], { replayable: true });
export const UNIT3_FLOOR5_KAIDEN_ACTIVE_STORY = camp("unit3-floor5-kaiden-active", "카이든", [
  d("kaiden", "default", "아론과 테오의 흔적을 발견할 수 있을지도 모르겠군."),
], { replayable: true });
export const UNIT3_FLOOR5_DENEB_AFTER_STORY = camp("unit3-floor5-deneb-after", "데네브", [
  d("deneb", "default", "맞아요. 우리는 그분들의 희생과 노력 또한 잊지 말아야 해요."),
], { replayable: true });
export const UNIT3_FLOOR5_KAIDEN_AFTER_STORY = camp("unit3-floor5-kaiden-after", "카이든", [
  d("kaiden", "default", "일제가 통치 방식을 바꾸었어도 독립을 억누르는 지배는 계속되고 있었지. 앞으로도 방심해서는 안 된다, (플레이어 이름)."),
], { replayable: true });

/* ---------------------------------------------------------------- 시작방 최초 입장 */
export const UNIT3_FLOOR5_START_STORY = sequence("unit3-floor5-start", "던전 5층 시작방", [
  stage("street", 900),
  wait(1500),
  stage("street-caption", 400), // 왼쪽 아래 자막 “1920년대, 국내의 거리”
  n("가판대에 우리말로 쓴 신문이 놓여 있다. 책을 든 학생들이 그 앞을 지나간다."),
  d("seller", "default", "신문이오! 새로 나온 신문이오!"),
  d("luna", "default", "지난번과는 분위기가 다른데? 지나다니는 사람들 표정도 밝아."),
  d("luna", "default", "무슨 좋은 일이라도 있나?"),
  d("seller", "default", "거기 젊은 아가씨, 세상일이 궁금하오? 여기, 이 신문 한 장 사는 건 어떻겠소?"),
  n("판매원이 신문 한 장을 펼친다. 기사 몇 곳이 비어 있다."),
  d("kaf", "serious", "…?"),
  d("kaf", "serious", "이 신문, 글이 비어 있는 곳이 조금 많은 것 같은데요?"),
  d("seller", "default", "크흠, 흠!!"),
  d("seller", "default", "어허! 그 글들은 나라의 분위기를 해친다고 해서 검열당했소."),
  d("seller", "default", "괜히 궁금해하지도 마시오!"),
  d("deneb", "serious", "…교묘하네요. 이제는 우리 문화와 관습을 존중하는 척하고 있는 것이로군요."),
  d("deneb", "serious", "우리나라 사람이 신문을 발행하는 것도 일부 허용했지만, 여전히 사람들이 읽고 쓰는 내용을 검사하고 있네요."),
  d("kaiden", "serious", "3·1 운동 이후에는 통치 방식을 바꾼 모양이군요. 강압적인 모습만 보이기보다, 자유를 주는 것처럼 꾸미려는 것이겠지요."),
  d("deneb", "default", "네. 일제가 내세운 ‘문화 통치’예요. 하지만 식민 지배를 계속하려는 목적은 달라지지 않았죠."),
  d("seller", "default", "이, 이 사람들이 뭐라는 거야?! 난 아무것도 못 들은 것으로 하겠네!"),
  d("seller", "default", "어휴, 무서우니 어서 저리 가! 난 댁들과 아무 관련도 없는 거야!"),
  stage("none", 900),
  d("kaf", "serious", "…우선 계속 길을 따라가 보죠."),
]);

/* ---------------------------------------------------------------- 메인루트 중간 이벤트: 연락원 발견 → 전투 */
export const UNIT3_FLOOR5_RESCUE_INTRO_STORY = sequence("unit3-floor5-rescue-intro", "골목의 연락원", [
  stage("alley", 900),
  wait(1000),
  n("골목 안에서 한 사람이 보따리를 품에 안고 주위를 살핀다."),
  n("그의 뒤로 먹물에 젖은 신문 괴물들이 다가온다."),
  d("liaison", "default", "쳇, 이쪽까지 따라왔나…!"),
  d("luna", "serious", "자, 잠깐잠깐!! 모두 멈춰 봐!!"),
  d("luna", "serious", "저기 저 사람, 괴물에게 쫓기고 있어!"),
  d("kaiden", "angry", "…!"),
  d("kaiden", "angry", "길을 막아라! 주민에게 접근하지 못하게 해야 한다!"),
  stage("none", 800),
]);

/** After the won fight: 연락원 standing on the dungeon screen → talk → standing fades out (supply request accepted). */
export const UNIT3_FLOOR5_RESCUE_AFTER_STORY = sequence("unit3-floor5-rescue-after", "연락원 구출", [
  stage("liaison", 700),
  d("liaison", "default", "당신들은 누구지?"),
  d("liaison", "default", "왜 나를 도왔소? 당신들의 목적은 뭐요?"),
  d("kaf", "default", "진정하세요! 저희는 원하는 게 있어서 당신을 구한 게 아니에요!"),
  d("deneb", "smile", "몬스터에게 쫓기시는 모습을 보고 도와드렸을 뿐이에요."),
  d("deneb", "smile", "저희의 목적은… 이곳에 있는 주민들을 보호하는 것에 가깝고요."),
  d("luna", "angry", "일제의 탄압 때문에 고통받는 사람들의 얼굴은 다시 보고 싶지 않으니까 말이야!"),
  d("liaison", "default", "그렇다는 건…"),
  d("liaison", "default", "후… 미안하오. 우리를 돕는 사람들인 줄도 모르고 그만…"),
  d("liaison", "default", "보시다시피 중요한 물건을 옮기던 중이라, 내가 예민했소."),
  d("kaiden", "default", "문제없다. 다친 곳은 없나?"),
  d("liaison", "default", "나는 괜찮소. 하지만 오래 머물 수는 없소."),
  d("liaison", "default", "이 물건들은 독립군에게 보낼 물건들이라서 말이오. 한시가 급하지."),
  d("deneb", "default", "무엇이 들어 있죠?"),
  d("liaison", "default", "식량과 약이오. 만주에서 일본군과 싸우는 사람들에게 전해야 하오."),
  d("luna", "default", "만주라면 국경 너머에 있는 곳이지?"),
  d("kaiden", "default", "그렇다. 그곳에도 우리 동포들이 살고 있지."),
  d("liaison", "default", "그렇소. 그곳의 독립군에게는 먹을 것과 입을 것, 다친 사람을 돌볼 약이 필요하오."),
  d("liaison", "default", "원래 이 물건을 전해 주기로 한 사람이 두 명 있었는데, 어찌 된 일인지 약속 장소에 나타나지 않았소."),
  d("liaison", "default", "계속 기다리고 있었더니 아까 그 괴물들이 따라와서 이곳으로 도망쳐 온 것이지."),
  d("kaf", "serious", "…두 사람이라고요? 혹시 이름을 아시나요?"),
  d("kaf", "serious", "어쩌면 저희가 찾고 있는 사람들일지도 모릅니다."),
  d("liaison", "default", "이름은 장부에 적어 두었소. 장부는 은신처에 있으니, 거기까지 함께 가 주겠소?"),
  d("deneb", "default", "네. 함께 가죠."),
  stage("none", 800),
]);

/* ---------------------------------------------------------------- 스토리 이벤트 1: 물산장려 운동 */
const STORY_1 = sequence("unit3-floor5-story-1", "우리 물건을 권하는 시장", [
  stage("market", 900),
  wait(1500),
  n("시장에서 한 상인이 천과 생활용품을 펼쳐 놓고 사람들에게 이야기한다."),
  n("가게 앞에는 ‘내 살림 내 것으로’라고 쓴 종이가 붙어 있다."),
  d("merchant", "default", "우리 손으로 만든 물건을 씁시다! 우리 가게와 공장이 힘을 키워야 하지 않겠소!"),
  d("luna", "default", "우리 손으로 만든 물건을 쓰자고? 특별히 그런 말을 하는 이유가 있어?"),
  d("merchant", "default", "일본에서 들어온 물건만 사 쓰면, 우리 물건을 만드는 사람들은 점점 설 곳을 잃게 되오."),
  d("merchant", "default", "우리가 만든 물건을 사 주어야 우리 가게와 공장도 일을 계속할 수 있지."),
  d("deneb", "default", "물산장려 운동이네요. 우리나라 사람이 만든 물건을 쓰고, 우리 산업을 키우려는 운동이에요."),
  d("kaf", "default", "물건을 사고 쓰는 일로도 우리 민족의 힘을 키우려 했던 거군요."),
  d("merchant", "default", "그렇소. 남에게만 기대지 않고, 우리 힘으로 살아갈 바탕을 마련하려는 것이오."),
  d("luna", "default", "독립을 위해 할 수 있는 일이 싸우는 것만 있는 건 아니네."),
  d("liaison", "default", "맞소. 누군가는 물건을 만들고, 누군가는 식량을 모으고, 또 누군가는 그것을 전하러 가지."),
  n("상인이 연락원의 보따리를 보고 작은 천 꾸러미를 내민다."),
  d("merchant", "default", "다친 사람들에게 보낼 것이라면 이것도 가져가시오. 우리 가게에서 마련한 깨끗한 천이오."),
  d("luna", "smile", "고맙습니다. 다른 물품과 함께 잘 전할게요."),
  d("liaison", "default", "이제 앞으로 나아가세. 이 물건들은 만주까지 전해져야 하니, 갈 길이 멀다네."),
  stage("none", 900),
]);

/* ---------------------------------------------------------------- 스토리 이벤트 2: 봉오동 전투와 보급 */
const STORY_2 = sequence("unit3-floor5-story-2", "봉오동 전투와 보급", [
  stage("bongo-supply", 900),
  wait(1500),
  stage("bongo-supply-caption", 400), // 자막을 한 글자씩: “1920년 6월, 중국 만주 봉오동 일대”
  wait(2400),
  n("좁은 길을 빠져나오자 마을이 나타났다. 사람들은 식량 자루와 약 보따리를 나르고 있었다."),
  d("luna", "surprised", "…벌써 만주에 도착한 거야? 아까까지는 시장에 있었는데?"),
  d("kaiden", "default", "던전 안이니까. 공간이 뒤틀리는 건 흔히 있는 일이지."),
  d("deneb", "default", "네. 다른 시대로 이어지기도 했으니, 장소가 달라지는 것도 이상한 일은 아니겠죠."),
  d("deneb", "default", "모두 멀리 떨어지지 않도록 해요."),
  d("supply", "default", "기다리고 있었소. 무사히 도착했구려!"),
  d("liaison", "default", "도중에 괴물을 만났지만, 이분들이 도와주었소. 식량과 약, 그리고 깨끗한 천도 가져왔소."),
  d("supply", "default", "고맙소. 식량은 저쪽으로, 약과 천은 다친 사람들을 돌보는 곳으로 부탁하오."),
  n("일행은 마을 사람들과 함께 보급품을 옮겼다."),
  d("supply", "default", "고맙소. 우리는 지금 일본군의 공격에 대비하고 있소."),
  d("supply", "default", "여러분도 어서 안전한 곳으로 이동하시오."),
  // 잠시 dialogue 숨김 → 멀리서 총성
  cue("gunfire-start"),
  stage("bongo-supply-hold", 1600),
  d("supply", "default", "…시작된 모양이군."),
  d("supply", "default", "자, 당신들은 어서 몸을 피하시오!"),
  stage("bongo-valley", 1100),
  d("hong", "default", "이곳, 봉오동까지 무사히 일본군을 유인했군!"),
  d("hong", "default", "전군! 기습하라!"),
  cue("cheer"),
  n("홍범도가 이끈 대한 독립군 등 여러 독립군 부대는 힘을 모았다."),
  n("독립군은 일본군을 봉오동의 골짜기로 유인한 뒤 공격하여 크게 승리했다."),
  cue("gunfire-stop"),
  stage("bongo-supply-after", 1100),
  d("supply", "default", "독립군이 일본군을 물리쳤소! 여러 부대가 함께 싸워 이겨 낸 것이오!"),
  d("hong", "default", "우리가 승리했다!"),
  d("kaiden", "default", "여러 부대가 힘을 모으고, 지형을 이용해 현명하게 싸웠군."),
  d("kaf", "default", "그들이 싸울 수 있도록 뒤에서 도운 사람들도 잊어서는 안 되겠어요."),
  d("luna", "smile", "우리가 가져온 보따리도 조금은 도움이 되었겠지?"),
  d("supply", "default", "물론이오. 모두 소중하게 쓰겠소."),
  d("liaison", "default", "이제 갑시다. 남은 물품은 또 다른 이들에게 전해 주어야 하니."),
  stage("none", 900),
]);

/* ---------------------------------------------------------------- 스토리 이벤트 3: 청산리 대첩과 이름이 지워진 보급 기록 */
const STORY_3 = sequence("unit3-floor5-story-3", "청산리 대첩과 이름이 지워진 보급 기록", [
  stage("cheongsan-supply", 900),
  wait(1500),
  stage("cheongsan-supply-caption", 400), // “1920년 10월, 중국 만주 청산리 일대”
  cue("gunfire-start"),
  wait(1800),
  n("길 끝에 도착하자, 일행은 분주하게 움직이는 독립군을 만났다. 멀리서 총소리가 들려왔다."),
  d("liaison", "default", "물품을 나누어 주러 왔소."),
  d("soldier", "default", "아… 정말 고맙소. 전투가 계속되어 식량과 약이 필요하던 참이오."),
  d("soldier", "default", "약은 다친 사람들을 돌보는 곳으로, 식량은 저쪽으로 부탁하오."),
  d("kaiden", "serious", "지금도 일본군과 싸우고 있는 건가?"),
  d("soldier", "default", "그렇소. 김좌진 장군의 북로 군정서군과 홍범도 장군의 부대 등 여러 독립군 부대가 함께 싸우고 있소."),
  n("일행은 서둘러 물품을 옮겼다."),
  // 잠시 dialogue 숨김 → 달리는 발소리
  cue("footsteps"),
  stage("cheongsan-supply-hold", 1600),
  d("messenger", "default", "장군님! 일본군이 골짜기 쪽으로 접근하고 있습니다!"),
  d("kim", "serious", "주변 지형을 살피고, 각 부대와 연락을 이어 가라. 서로의 위치를 확인하며 움직여야 한다!"),
  d("soldier", "default", "알겠습니다!"),
  d("kim", "serious", "물자를 가져온 분들도 왔군. 고맙소. 이곳은 위험하니 부상자들과 함께 뒤쪽으로 이동해 주시오."),
  d("kaf", "serious", "네. 저희도 다친 분들이 이동하는 것을 돕겠습니다."),
  n("일행은 다친 사람들을 부축해 안전한 곳으로 이동했다."),
  stage("cheongsan-battle", 1100),
  d("kim", "serious", "각자 맡은 위치를 지켜라! 힘을 모아 맞서 싸우자!"),
  d("kim", "serious", "무슨 일이 있어도, 이곳 청산리에서 우리는 승리할 것이다!"),
  cue("cheer"),
  cue("gunfire-fade"), // 총성이 이어지다가 서서히 잦아듦
  n("김좌진이 이끈 북로 군정서군과 홍범도의 대한 독립군 등 독립군 연합부대는 청산리 일대에서 일본군에 맞서 싸웠다."),
  n("전투는 한 번으로 끝나지 않았다. 독립군은 며칠 동안 여러 차례 전투를 벌여 큰 승리를 거두었다."),
  // 시간이 흘렀음을 보여 주는 짧은 fade out → fade in
  stage("none", 900),
  cue("gunfire-stop"),
  stage("cheongsan-rest", 1100),
  d("soldier", "default", "일본군을 물리쳤소! 우리가 이겼소!"),
  d("luna", "smile", "해냈어! 이번에도 함께 싸워서 이겨 냈네!"),
  d("deneb", "default", "…청산리 대첩이네요. 여러 독립군 부대가 힘을 모아 거둔 큰 승리죠."),
  d("kim", "default", "함께 싸운 대원들뿐 아니라, 우리를 도운 동포들에게도 감사하오."),
  d("kim", "default", "식량을 마련하고, 약을 나르고, 길을 알려 준 손길을 잊지 않겠소."),
  d("luna", "smile", "우리가 가져온 물품도 필요한 곳에 쓰일 수 있어서 다행이네!"),
  n("물품을 정리하던 독립군 한 사람이 식량 자루에 매달린 작은 종이를 펴 보았다."),
  d("soldier", "default", "이 자루를 보내 준 동포의 이름도 적어 두어야겠군. 그런데…"),
  stage("record", 1000),
  d("luna", "serious", "이름이 지워져 있어. 다른 글자는 멀쩡한데…"),
  // 아주 짧은 잡음 + 희미한 목소리 (흐린 자막, 화자·초상화 없음, 한 번만)
  cue("faint-voice"),
  stage("record-voice", 2800), // dim 0.3 s → voice in 0.25 s → 1.5 s → out 0.3 s → dim out 0.4 s
  stage("record", 300),
  d("luna", "serious", "잠깐. 방금 누가 말하지 않았어?"),
  d("kaiden", "serious", "…이 종이에서 흘러나온 소리 같은데."),
  d("kaf", "serious", "…이 물품을 보낸 사람의 목소리일까요?"),
  d("luna", "surprised", "그, 그건 좀 무서운데!?"),
  d("deneb", "serious", "…확실히, 수상하군요."),
  d("deneb", "serious", "어쩌면…"),
  d("luna", "surprised", "어, 어쩌면…?"),
  d("deneb", "serious", "…"),
  d("deneb", "smile", "…아무것도 아니에요."),
  d("deneb", "smile", "우선 계속 나아가죠. 아론과 테오를 찾는 게 우선입니다."),
  stage("cheongsan-rest", 900),
  d("liaison", "default", "수고했소. 여기서부터는 내 은신처가 멀지 않소."),
  d("liaison", "default", "어서 가서 장부를 확인합시다. 찾고 싶은 사람이 있다고 했지 않소?"),
  stage("none", 900),
]);
export const UNIT3_FLOOR5_STORY_ROOM_STORIES = [STORY_1, STORY_2, STORY_3] as const;

/* ---------------------------------------------------------------- 마지막 방: 연락원의 은신처 */
export const UNIT3_FLOOR5_FINAL_STORY = sequence("unit3-floor5-final", "연락원의 은신처", [
  stage("hideout", 900),
  wait(1500),
  n("은신처 안에는 빈 식량 자루와 약 상자가 가지런히 놓여 있다."),
  n("연락원이 책상 서랍에서 장부를 꺼낸다."),
  d("liaison", "default", "여기가 내 은신처요."),
  d("liaison", "default", "자, 약속한 장부를 보여 드리겠소."),
  stage("ledger", 1000),
  stage("ledger-highlight", 900), // 「길 안내 및 연락: 아론」 「식량·약품 확인: 테오」
  d("luna", "shout", "아론! 테오! 여기 이름이 있어!"),
  d("liaison", "default", "그 두 사람이 당신들이 찾고 있던 사람인가?"),
  d("kaf", "serious", "네, 맞아요."),
  d("kaf", "serious", "두 사람을 만나셨나요? 지금은 어디에 있는지 짐작 가는 곳이라도 있나요?"),
  d("liaison", "default", "그 사람들과는 얼마 전까지 연락을 주고받았소. 한 사람은 길을 정찰했고, 다른 사람은 약과 식량을 꼼꼼히 챙겼소."),
  d("kaiden", "default", "두 사람답군."),
  d("liaison", "default", "원래 그 두 사람이 내게서 물건을 받아 만주까지 대신 전하기로 했었소. 그런데 약속 장소에서 아무리 기다려도 두 사람이 나타나지 않은 것이오."),
  d("deneb", "serious", "두 사람이 사라지기 전에 받은 연락은 없었나요?"),
  d("liaison", "default", "없었소. 그래도 두 사람이 함께 다니니, 큰 문제는 없을 것이라고 생각할 뿐이지."),
  d("luna", "default", "그래도 둘이 함께 있었던 거네. 분명 괜찮을 거야. 두 사람 다 훌륭한 요원이니까!"),
  d("kaf", "default", "네. 서로 도우며 버티고 있을 거예요."),
  d("liaison", "default", "이쪽을 보시오. 두 사람이 은신처로 쓰고 있다고 했던 곳이오."),
  d("liaison", "default", "그곳으로 가면 소식을 들을 수 있을지도 모르오."),
  stage("confirm-record", 900), // Phase 7: 연락원의 확인 기록
  n("두 사람이 머물던 장소가 적힌 기록을 받았다."),
  stage("hideout", 900),
  d("deneb", "default", "고맙습니다. 큰 도움이 되었어요."),
  d("kaiden", "default", "데네브님, 우선 캠프로 돌아가 경로를 확인하지요. 다음 수색을 준비해야겠습니다."),
  stage("none", 1000),
]);
/** Never played: Floor 5 has no post-event talk (its post-event flag is the story-3 flag). */
export const UNIT3_FLOOR5_POST_EVENTS_STORY = sequence("unit3-floor5-post-events", "보급로", [wait(0)]);

/* ---------------------------------------------------------------- 베이스캠프 최초 귀환 · 퀘스트 완료 */
/** 루나 stands by the map, 카프 joins her (both already camp NPCs) — played once, after the 소망 events. */
export const UNIT3_FLOOR5_BASE_CAMP_RETURN_STORY = camp("unit3-floor5-base-camp-return", "베이스캠프 귀환", [
  d("luna", "default", "아론은 길을 찾고, 테오는 물건을 챙기고… 기억을 잃었어도 하던 일은 비슷하네."),
  d("kaf", "default", "저도 그랬어요. 동료들은 잊었는데, 누군가를 돕고 싶다는 마음은 남아 있었죠."),
  d("luna", "smile", "…이번에는 우리가 두 사람을 도와줄 차례네."),
  d("kaf", "smile", "네. 함께 데려와요."),
]);
export const UNIT3_FLOOR5_QUEST_COMPLETE_STORY = camp("unit3-floor5-quest-complete", "퀘스트 완료: 국경 너머로 이어지는 길", [
  d("deneb", "default", "수고했어요, (플레이어 이름). 보급품을 전하고 두 사람의 흔적도 찾았네요."),
  d("kaiden", "default", "일제가 통치 방식을 바꾸었어도 독립을 억누르는 지배는 계속되고 있었지. 앞으로도 방심해서는 안 된다, (플레이어 이름)."),
  d("deneb", "default", "네. 하지만… 그 속에서도 사람들은 여러 방법으로 독립을 위해 힘썼어요."),
  d("deneb", "default", "우리 물건을 쓰며 산업을 키우려는 사람들도 있었고, 만주에서 싸우는 독립군과 그들을 도운 동포들도 있었죠."),
  d("luna", "default", "마음이 싱숭생숭해. 이름이 알려지지 않은 수많은 동포들의 노력이 있었구나."),
  d("deneb", "default", "맞아요. 우리는 그분들의 희생과 노력 또한 잊지 말아야 해요."),
  d("deneb", "default", "자, 재정비하죠. 앞으로 어떤 일이 있을지 모르니, 각자 충분한 휴식을 취하도록 해요."),
  d("deneb", "default", "저와 카이든은 다음 작전을 생각하고 있겠습니다."),
]);

/* ---------------------------------------------------------------- 소망 설명 이벤트 (Phase 6 Hotfix: 2층 퀘스트 수령 직전, 1회) */
/** Checkpoint near the end: the gauge spotlight eases back before the Dungeon 2 quest offer starts. */
export const UNIT3_HOPE_SPOTLIGHT_END_CHECKPOINT = "unit3-hope-spotlight-end";
/** [소망 게이지 부분 확대] … [확대 해제] — the camp zooms the gauge while this plays (only the gauge, not the camp). */
export const UNIT3_HOPE_D2_INTRO_STORY = camp("unit3-hope-d2-intro", "소망", [
  wait(700),
  d("kaiden", "default", "그나저나, 이것은..?"),
  d("deneb", "default", "이 기운... 던전 안에서 사람들을 만났던 곳에서 느껴지던 기운과 비슷해요."),
  d("kaiden", "default", "던전 속 사람들과 관련이 있다는 말씀이십니까?"),
  d("deneb", "default", "네. 역사 속 사람들이 남긴 마음이 모인 것 같아요."),
  d("deneb", "default", "나라를 되찾고 싶다는 마음, 소중한 사람에게 돌아가고 싶다는 마음… 그런 소망들이요."),
  d("kaiden", "default", "우리가 그들의 삶을 알아갈수록, 흩어져 있던 힘도 모이는 것이군요."),
  d("deneb", "default", "그런 것 같아요. 이 힘이 모이면 어떤 일이 생길지는 아직 더 알아봐야겠지만요."),
  d("kaiden", "default", "…그 사람들이 바라던 일이 사라지지 않고 남아 있었던 것이군요."),
  d("deneb", "default", "네. 이 소망도 소중히 간직해 나가야 겠어요."),
  d("kaiden", "smile", "보아하니, <blue><b>던전 안에서 맞춘 문제 갯수</b></blue>에 따라 소망이 모이는 것 같군요."),
  d("kaiden", "smile", "(플레이어 이름), 던전 안에서 자네의 역할이 더욱 중요해지겠어."),
  d("deneb", "smile", "(플레이어 이름), 당신을 믿습니다."),
  d("deneb", "smile", "그나저나, 이제 다음 던전 공략 계획에 대해 이야기해 보죠."),
  { id: nextId("hope-spotlight-end"), type: "checkpoint", checkpointId: UNIT3_HOPE_SPOTLIGHT_END_CHECKPOINT, advanceMode: "auto" },
  wait(550),
]);

export const UNIT3_FLOOR5_ALL_STORIES: readonly StorySequence[] = [
  UNIT3_FLOOR5_QUEST_OFFER_STORY, UNIT3_FLOOR5_DENEB_ACTIVE_STORY, UNIT3_FLOOR5_KAIDEN_ACTIVE_STORY, UNIT3_FLOOR5_DENEB_AFTER_STORY,
  UNIT3_FLOOR5_KAIDEN_AFTER_STORY, UNIT3_FLOOR5_START_STORY, UNIT3_FLOOR5_RESCUE_INTRO_STORY, UNIT3_FLOOR5_RESCUE_AFTER_STORY,
  ...UNIT3_FLOOR5_STORY_ROOM_STORIES, UNIT3_FLOOR5_FINAL_STORY, UNIT3_FLOOR5_BASE_CAMP_RETURN_STORY, UNIT3_FLOOR5_QUEST_COMPLETE_STORY,
  UNIT3_HOPE_D2_INTRO_STORY,
];
