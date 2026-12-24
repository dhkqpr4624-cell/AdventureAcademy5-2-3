import type { StoryActor, StorySequence, StoryStep } from "../../types/story";
import { CHAPTER3_STORY_ACTORS, UNIT3_KAF_ACADEMY_ACTOR } from "./chapter3Actors";
import researcherHqPortrait from "../../assets/portraits/chapter3/floor10/researcher-hq.png";

/**
 * Unit 3 · Floor 10 — 「최종 결전」 / 퀘스트 「잊고 싶지 않은 것들」 (Phase 11 · hotfix 1: the full script).
 *
 * Every line, speaker, expression, choice and the order are the script's. Production notes / ※ directions are
 * screen cues in Unit3Floor10Screen (between segments), never shown — except the quest offer's explicit ending
 * notice. "(플레이어 이름)" is replaced by the saved name. Lines marked "자막 + 음성 SFX" in the script are
 * subtitles (no dialogue box / portrait); the rest use the normal dialogue.
 *
 * Requested expressions that have no portrait use the closest existing one (UNIT3_FLOOR10_EXPRESSION_FALLBACKS).
 */
type Who = "deneb" | "kaiden" | "kaf" | "luna" | "aron" | "theo" | "researcher" | "soul";
const voiceActor = (id: string, name: string): StoryActor => ({ id, name, role: "", accentColor: "#e9d7a8", defaultExpression: "default", portraits: {} });
const alias = (actor: StoryActor, map: Record<string, string>): StoryActor => ({
  ...actor,
  portraits: { ...actor.portraits, ...Object.fromEntries(Object.entries(map).flatMap(([from, to]) => actor.portraits[to] && !actor.portraits[from] ? [[from, actor.portraits[to]]] : [])) },
});
/** requested → used (no portrait for the requested one) */
export const UNIT3_FLOOR10_EXPRESSION_FALLBACKS: Record<string, Record<string, string>> = {
  deneb: { serious: "default", surprised: "hurt", shout: "angry" },
  kaiden: { serious: "default", surprised: "default" },
  kaf: { shout: "shouting", sirprised: "surprised" },
  luna: { surprised: "scared" },
  aron: { shout: "shouting", surprised: "serious" },
  theo: { serious: "default" },
};
export const UNIT3_FLOOR10_ACTORS: Record<Who, StoryActor> = {
  deneb: alias(CHAPTER3_STORY_ACTORS.deneb, UNIT3_FLOOR10_EXPRESSION_FALLBACKS.deneb),
  kaiden: alias(CHAPTER3_STORY_ACTORS.kaiden, UNIT3_FLOOR10_EXPRESSION_FALLBACKS.kaiden),
  kaf: alias({ ...UNIT3_KAF_ACADEMY_ACTOR, id: "kaf" }, UNIT3_FLOOR10_EXPRESSION_FALLBACKS.kaf),
  luna: alias({ ...CHAPTER3_STORY_ACTORS.luna, displayRole: undefined }, UNIT3_FLOOR10_EXPRESSION_FALLBACKS.luna),
  aron: alias({ ...CHAPTER3_STORY_ACTORS.aron, displayRole: undefined }, UNIT3_FLOOR10_EXPRESSION_FALLBACKS.aron),
  theo: alias({ ...CHAPTER3_STORY_ACTORS.theo, displayRole: undefined }, UNIT3_FLOOR10_EXPRESSION_FALLBACKS.theo),
  // hotfix 2: the ending's 본부 연구원 uses the new portrait (only here — other scenes keep theirs)
  researcher: {
    ...CHAPTER3_STORY_ACTORS.researcher, name: "본부 연구원", displayRole: undefined,
    portraits: { default: { imageUrl: researcherHqPortrait, placeholder: { label: "본부 연구원", gradient: "linear-gradient(135deg, #30291f, #111)" } } },
    defaultExpression: "default",
  },
  soul: voiceActor("soul", "정체불명의 영혼"),
};

let auto = 0;
const nextId = (prefix: string) => `u3f10-${prefix}-${(auto += 1).toString().padStart(3, "0")}`;
export const d = (who: Who, expression: string, text: string, opts: { id?: string; next?: string } = {}): StoryStep => ({
  id: opts.id ?? nextId(who), type: "dialogue", speakerId: who, speakerName: UNIT3_FLOOR10_ACTORS[who].name,
  activeActorId: who, expression, text, nextStepId: opts.next, advanceMode: "click",
});
const ds = (who: Who, expression: string, ...texts: string[]) => texts.map((text) => d(who, expression, text));
const n = (text: string): StoryStep => ({ id: nextId("narration"), type: "narration", text, advanceMode: "click" });
/** a soul line (no portrait; the speaker name only) */
const s = (...texts: string[]) => texts.map((text) => d("soul", "default", text));

const sequence = (id: string, title: string, steps: StoryStep[], extra: Partial<StorySequence> = {}): StorySequence => ({
  id, title, replayable: false, skippable: false, dialogueSkip: true,
  onCompleteScreen: "dungeon", backgrounds: {}, actors: UNIT3_FLOOR10_ACTORS,
  scenes: [{ id: `${id}-scene`, steps }],
  ...extra,
});

/* ================================================================ 퀘스트 수령 — 데네브 */
export const UNIT3_FLOOR10_DEPART_CHECKPOINT = "unit3-floor10-depart";
/** The ending notice the script shows with the offer (with the live 소망 score below it). */
export const UNIT3_FLOOR10_ENDING_NOTICE = "※ 획득한 소망 점수에 따라 엔딩이 달라집니다.";
export const unit3Floor10HopeLine = (score: number) => `소망: ${score} / 90`;
export const UNIT3_FLOOR10_OFFER_CHOICES = { depart: "출발하겠습니다.", later: "조금 더 준비하겠습니다." } as const;

export function createUnit3Floor10OfferStory(hopeScore: number): StorySequence {
  return sequence("unit3-floor10-quest-offer", "퀘스트 수령: 잊고 싶지 않은 것들", [
    d("deneb", "default", "(플레이어 이름), 준비되셨나요? 이제 최종 결전의 시간이군요."),
    d("aron", "default", "진입 경로는 확인했습니다. 다른 특이점은 발견하지 못했습니다."),
    d("theo", "default", "보급품도 준비했습니다. 출발 전에 꼭 확인해 주십시오."),
    ...ds("kaf", "serious", "드디어군요. 데네브가 말했듯, 그 괴물… 역사포식자의 목적이 무엇인지 아직 몰라요.", "주의할 필요가 있겠어요."),
    d("luna", "serious", "응. 이번에야말로 그 녀석이 왜 그러는지 알아내고… 그 녀석이 삼킨 시간도 되찾아 오는 거야."),
    ...ds("kaiden", "default", "무엇보다 전원 무사히 돌아오는 것이 우선이다.", "(플레이어 이름), 준비는 되었나?"),
    n(`${UNIT3_FLOOR10_ENDING_NOTICE}\n「${unit3Floor10HopeLine(hopeScore)}」`),
    { id: "u3f10-offer-choice", type: "choice", options: [
      { id: "depart", label: UNIT3_FLOOR10_OFFER_CHOICES.depart, nextStepId: "u3f10-offer-depart" },
      { id: "later", label: UNIT3_FLOOR10_OFFER_CHOICES.later, nextStepId: "u3f10-offer-later" },
    ], advanceMode: "click" },
    // ② 「조금 더 준비하겠습니다」: no quest acceptance
    d("deneb", "default", "네. 준비가 끝나면 다시 와 주세요.", { id: "u3f10-offer-later", next: "u3f10-offer-end" }),
    d("deneb", "serious", "좋아요. 함께 가요… 그리고 모두 함께 돌아가는 거예요.", { id: "u3f10-offer-depart" }),
    { id: "u3f10-offer-depart-check", type: "checkpoint", checkpointId: UNIT3_FLOOR10_DEPART_CHECKPOINT, advanceMode: "auto" },
    { id: "u3f10-offer-end", type: "wait", durationMs: 1, advanceMode: "auto" },
  ], { onCompleteScreen: "baseCamp", dialogueSkip: false });
}

/* ================================================================ dialogue segments (cue order: the screen) */
const SEG = {
  // 이벤트 맵 — 보이지 않는 적
  enc1: [d("luna", "default", "…여기가 맞아? 아무도 없는데."), d("aron", "serious", "흔적은 분명 이곳까지 이어져 있습니다.")],
  enc2: [d("theo", "serious", "기운은 바로 앞에서 느껴집니다만…"), d("kaiden", "serious", "흩어지지 마라.")],
  enc3: [d("luna", "surprised", "…!"), ...ds("deneb", "serious", "…!", "이 기운은… 위쪽이에요!")],
  // hotfix 2: 루나's line is its own segment (a pause before it; the boss BGM starts with it)
  enc4a: [d("luna", "surprised", "…저게… 전부 몸이라고?")],
  enc4b: [
    d("theo", "surprised", "이렇게나 거대하다니…!"), d("kaf", "angry", "윽, 지독한 독기군요!"),
    d("aron", "shout", "보스가 움직입니다!"), d("deneb", "angry", "방어 마법진을 펼치겠습니다!"),
  ],
  enc5: ds("kaiden", "shout", "…해야 할 일은 변함없다!", "전원, 전투 준비!"),
  // 흰 공간
  white1: [d("luna", "default", "…여긴 어디야?"), d("theo", "serious", "방금까지 싸우던 곳은 아닌 것 같습니다.")],
  white2: ds("kaf", "serious", "…!", "누군가가 있어요…!"),
  soul1a: s("아이가 기다릴 텐데…"),
  soul1b: [...s("일찍 돌아간다고 했는데."), d("luna", "default", "…무슨 말을 하는 거야?"),
    ...s("집을 나설 때는 돌아갈 수 있을 줄 알았어.", "그런데… 끝내 돌아가지 못했지.", "길을 걷다가… 헌병 경찰에게 붙잡혀서… 그래서…")],
  soul1c: s("아이가 보고 싶어서 떠올리면, 고통스러웠던 마지막 날이 함께 생각나.", "그래서 잊고 싶었어… 아무것도 떠오르지 않으면 괜찮아질 줄 알았어…"),
  soul2a: [...s("나라를 되찾으면… 헤어졌던 동료들과 다시 만나기로 했어.", "하지만 나는 결국 붙잡혔지…"), d("kaf", "sad", "…"),
    ...s("붙잡힌 이후로 매 순간이 너무나도 고통스러워서… 차라리 모든 것을 내려놓고 싶었어…", "끝내 아무것도 달라지지 않는다면… 차라리…", "모든 것을 잊는다면… 편해지지 않을까.")],
  soul3a: [...s("내 아내의 얼굴을 기억하려고 애썼어…", "남과 북이 갈라져서… 더 이상 얼굴을 볼 수 없게 되어서… 그래서…"),
    ...s("그런데 아내의 얼굴을 떠올리려고 노력할 때마다 헤어질 때의 모습이 함께 떠올랐어.", "행복했던 우리의 집은 사라졌고… 근처에는 총소리와 군인들의 함성 소리가 가득했지…",
      "전쟁을 피해서 부산으로 떠나는 배를 타려 했는데… 그만 아내의 손을 놓쳐 버렸어.", "어째서 그날, 그녀의 손을 더 꽉 붙잡지 않은 걸까…!",
      "살아 있을 때도, 죽은 뒤에도… 그날의 기억에서 벗어날 수가 없었어. 그게 너무 고통스러워서…"),
    ...ds("deneb", "sad", "…기억하려 할 때마다 고통스러워서…", "차라리 잊고 싶었나요…?"),
    ...s("…밥 먹으라고 부르던 목소리.", "내 아내는… 별것 아닌 일에도 참 잘 웃었는데.")],
  soul3b: s("고통스러운 기억을 잊고 싶었지만… 그런 모습까지 잊고 싶었던 건…"),
  truth1: [d("aron", "serious", "…이 많은 사람이, 전부 이 안에 있었던 겁니까?")],
  truth2: s("우리 모두… 각자 돌아가고 싶은 곳이 있었어."),
  truth3: s("그런데 시간이 흐를수록 이름도, 얼굴도 흐려졌어."),
  truth4: s("너무 괴로워서 잊고 싶다는 생각만 남았지.", "그 생각들이 서로 엉켜서… 다른 것은 들리지 않게 되었어."),
  truth5: s("모두 잊으면 편안해질 줄 알았어."),
  answer1: s("내 아이가 웃던 얼굴까지 잊고 싶었던 건 아니야."),
  answer2: s("내가 바랐던 건… 아무것도 남지 않는 세상이 아니었어."),
  answer3: [...s("그저… 더는 그날처럼 아프고 싶지 않았어."),
    ...ds("deneb", "sad", "…이제야 들었네요. 끝까지 하지 못했던 말을.", "그날, 그 검은 형체에서 느껴졌던 마음은… 바로 여러분의 마음이었네요."),
    d("kaf", "serious", "역사포식자의 정체는… 고통받은 우리 민족의 영혼들이었군요."),
    ...ds("theo", "serious", "예…", "그들의 고통스러운 기억과 원망스러운 마음이 한데 뒤엉켜 있었던 겁니다.")],
  trapped1: s("이러고 싶었던 게 아니야…", "모두를 괴롭게 만들고 싶었던 게 아니야.", "우리의 역사를 없애고 싶었던 게 아닌데… 그런데…"),
  trapped2: s("…빠져나갈 수가… 없…어…"),
  // 보스전 필드 — 구해야 할 사람들
  rescue1: [d("luna", "surprised", "…돌아왔어?! 그 사람들은…!")],
  rescue2: [d("deneb", "serious", "아직 저 안에 있어요. 역사포식자가 놓아주지 않고 있어요."),
    d("theo", "serious", "모습이 점점 흐려지고 있었습니다. 더 늦으면 자신이 누구였는지도 완전히 잊어버릴 겁니다."),
    d("kaiden", "serious", "…역사포식자를 쓰러뜨려야 꺼낼 수 있겠군."), d("luna", "shout", "하지만, 저 거대한 것을 대체 무슨 수로…!")],
  // 소망의 빛
  hope1: [d("deneb", "surprised", "이 빛은…!")],
  hope2: [...ds("luna", "surprised", "이 기억은…?", "우리가 만났던 사람들이야."),
    ...ds("deneb", "default", "마음이 스며들어 와요…", "집으로 돌아가고 싶었던 마음, 누군가를 지키고 싶었던 마음…")],
  hope3: [...ds("deneb", "serious", "그렇군요. 이 빛은…", "고통 속에서도 사라지지 않았던 우리 민족의 염원이에요!"),
    d("kaf", "smile", "우리가 지금까지의 여정을 통해 지켜 온, 우리 민족의 희망이군요!")],
  hope4: [d("theo", "surprised", "역사포식자가 고통스러워하고 있습니다!"), d("aron", "shout", "이 힘을 사용한다면…!"),
    d("luna", "shout", "역사포식자를 물리칠 수 있을지도 몰라!"), d("deneb", "serious", "더 이상 물러날 이유가 없군요!"),
    d("deneb", "shout", "빼앗긴 시간도, 잊혀 가는 이름도… 이제 우리가 되찾겠습니다!")],
  // 3페이즈 기억 (dialogue 내레이션)
  p3m3: [n("당신은 서로 먹을 것을 나누던 사람들의 염원을 떠올렸다."), n("모두 무사히 집으로 돌아가기를 바랐던 마음이 전해졌다.")],
  p3m6: [n("당신은 우리말로 글을 배우던 아이들의 염원을 떠올렸다."), n("내일도 이곳에서 함께 공부하고 싶다는 마음이 전해졌다.")],
  p3m9: [n("당신은 헤어진 가족을 그리워하던 사람들의 모습을 떠올렸다."), n("언젠가 다시 만나 그 이름을 부르고 싶다는 마음이 전해졌다.")],
  // 엔딩 공통
  endCommon1: [d("luna", "default", "…끝난... 건가?"), ...ds("theo", "default", "…", "그 대사를 말하면 보통... 물리쳤던 적도 다시 살아 돌아오던데요..."),
    ...ds("luna", "scared", "히익?!", "싫어! 싫어! 취소할래 취소!"), d("theo", "smile", "취소하고 싶으시면 퉤퉤퉤하십시오."), d("luna", "scared", "퉤퉤퉤!")],
  endCommon2: [d("kaiden", "smile", "생체 반응은 없다. 다시 살아날 일은 없으니 걱정할 필요 없겠어."), d("luna", "angry", "테오!!! 나 놀린 거지!!!"), d("theo", "smile", "저런... 이제 아셨습니까?")],
  endCommon3: [...ds("kaf", "smile", "...", "왁자지껄하네요."), ...ds("aron", "smile", "이게 우리의 원래 모습이죠.", "모두, 이제야 긴장이 풀린 듯합니다."),
    ...ds("kaf", "smile", "네, 이제 진짜 모두 끝났군요.", "...", "안에 있던 영혼들은.. 어떻게 되었을까요?")],
  // 엔딩 A
  endA1: [...ds("deneb", "smile", "역사포식자 속에서 느껴지던 짙은 슬픔의 기운들이.. 이제 더 이상 느껴지지 않아요.", "역사포식자가 소멸하면서, 붙잡혀 있던 그들의 영혼도 해방되었겠지요.", "…부디...이제 그들도 편안할 수 있기를...")],
  endA2: [d("aron", "smile", "분명 그럴 겁니다."), ...ds("luna", "smile", "응, 이제 모두 고통에서 벗어났을 거야!", "이야~ 그나저나 역사포식자가 설마 우리 민족의 고통 때문에 생긴 거였다니, 깜짝 놀랐어."),
    d("theo", "serious", "예. 이제껏 던전의 원흉은 전부 악의가 가득하다고 생각했는데 말이죠..."), ...ds("aron", "smile", "...", "그들을 해방시킬 수 있어 다행입니다...")],
  // 본부 연결 (A · B 공통) — 엔딩 BGM은 A에서 「이에 보고드립니다.」 다음에 시작
  hq1: ds("researcher", "default", "....!", "여, 연결됐습니다!", "들리십니까? 여기는 어드벤처 아카데미, 본부입니다!", "...던전의 움직임이 멈췄습니다. 던전에 집어삼켜졌던 사람들도, 건물들도... 하나둘 돌아오고 있습니다.", "이에 보고드립니다."),
  hq2: [d("researcher", "default", "역사포식자 소탕 작전, 성공입니다!"), ...ds("kaiden", "default", "...", "…돌아가지.", "우리에게도, 돌아갈 곳이 있지 않나."),
    d("researcher", "default", "잠시 기다려주십시오. 금방 전송 장치를 가동시키겠습니다.")],
  hq3: [d("aron", "default", "긴 여행이 끝난 느낌이군요."), d("kaf", "smile", "돌아가면, 일단 씻고 누워야겠어요..."), d("luna", "smile", "나는 아직 다 못 본 드라마를 정주행할 거야!"),
    d("theo", "smile", "저는 아직 읽지 못한 소설책을..."), d("luna", "default", "데네브 대장이랑 카이든 대장은?"), d("deneb", "smile", "저는... 휴가를 써 볼까 해요."),
    d("kaf", "sirprised", "데네브가 휴가요?! 그 말, 거짓은 아니겠죠!"),
    ...ds("aron", "smile", "잘 생각하셨습니다. 데네브님이 일중독이신 것 같다고, 카프가 얼마나 걱정을 하던지요.", "그나저나, 카이든님은 생각해 두신 일정이 있습니까?"),
    ...ds("kaiden", "smile", "..아직 생각해 둔 것은 없다.", "하지만... 하고 싶은 게 생긴 것 같긴 하군."),
    ...ds("deneb", "smile", "...", "(플레이어 이름), 당신은요? 무엇을 하고 싶나요?"),
    { id: "u3f10-hq-choice", type: "choice", options: [
      { id: "study", label: "공부를 할 거예요.", nextStepId: "u3f10-hq-after" },
      { id: "eat", label: "밥을 좀 먹고 싶어요.", nextStepId: "u3f10-hq-after" },
      { id: "drama", label: "아직 다 못 본 드라마를 볼래요.", nextStepId: "u3f10-hq-after" },
    ], advanceMode: "click" },
    d("deneb", "smile", "그래요. 후후, 당신답군요.", { id: "u3f10-hq-after" }),
    ...ds("researcher", "default", "전송 준비가 끝났습니다.", "전송을 시작하겠습니다!"),
    d("luna", "smile", "저쪽에서 봐! (플레이어 이름)!"), d("theo", "smile", "본부에서 다시 봅시다."), d("kaf", "smile", "또 만나요, (플레이어 이름)."),
    d("aron", "smile", "다시 만날 날을 기대하고 있겠습니다."), d("kaiden", "smile", "다시 만나지, (플레이어 이름)"), d("deneb", "smile", "건너편에서 우리 다시 만나요, (플레이어 이름).")],
  // 엔딩 B (C · D 동일)
  endB1: [d("luna", "default", "...여긴...?"), ...s("고마워....")],
  endB2: [...s("덕분에, 잊어버릴 뻔했던 소중한 기억들을 되찾았어...", "우리가 역사를 지우지 않게 해줘서 고마워...", "우리를 고통에서 해방시켜주어 고맙소..."),
    d("kaf", "default", "아까 그 영혼들이에요..."), d("theo", "default", "역사포식자가 사라지면서, 이 영혼들도 무사히 해방되었군요...!"), d("aron", "default", "다들, 후련해보이는 목소리입니다."),
    ...s("우리는 고통을 잊고 싶었지만... 오히려 그 고통에 얽매여 있었어", "우리를 옭매던 고통에서 해방되었으니, 우리는 이제야 앞으로 나아갈 수 있어",
      "잊고 있던 우리의 이름도... 이제는 떠올릴 수 있어", "있지, 우리의 이름을... 기억해 줄래?", "우리가 살아 있었다는 것을... 고통스러웠던 삶을 살아내고 드디어 해방되었다는 것을...", "기억해줘..."),
    d("luna", "sad", "..."), ...ds("luna", "smile", "물론이지! 우리 기억력 엄청 좋거든!", "모두의 기억, 고통, 슬픔과 소망까지도 우리가 제대로 미래에 전할게!"),
    ...s("고마워... 내 이름은...")],
  endB3: [d("luna", "sad", "…화연, 정훈, 해성... 모두 기억했어."), d("kaf", "default", "이제는 편히 쉬시길...")],
  // 특별 에필로그 1 — 새 지휘관의 책상
  epi1a: [d("kaf", "default", "…이게 오늘 처리할 서류라고요?"), d("aron", "smile", "예. 급한 것만 먼저 모았습니다."), d("kaf", "serious", "…급한 것만요?"), d("aron", "default", "나머지는 오후에 가져오겠습니다.")],
  epi1b: [d("kaf", "default", "데네브가 왜 그렇게 책상을 떠나지 못했는지 이제 알겠네요…"), d("aron", "smile", "대신 오늘 일정은 조정했습니다. 식사하실 시간은 확보해 두었지요."),
    d("kaf", "default", "…고마워요. 앞으로도 잘 부탁해요, 아론."), d("aron", "default", "저야말로 잘 부탁드립니다, 대장님.")],
  // 특별 에필로그 2 — 회의가 없는 날
  epi2a: [d("luna", "default", "…많이 기다렸어?"), d("theo", "default", "아닙니다. 저도 방금 왔습니다."), d("luna", "smile", "정말 영화만 보러 온 거네. 회의도, 물품 조사도 없이."),
    d("theo", "smile", "오늘은 쉬는 날이니까요.")],
  epi2b: [d("luna", "default", "…너랑 이렇게 나오는 건 처음이라 좀 이상하다."), d("theo", "default", "…불편하십니까?"), d("luna", "surprised", "아니! 그런 뜻이 아니라…")],
  epi2c: [d("luna", "default", "…다음에도 이래도 괜찮겠다고.")],
  epi2d: [d("theo", "smile", "그럼 다음 쉬는 날에도 시간을 비워 두겠습니다."), d("luna", "smile", "…응.")],
  // 특별 에필로그 3 — 출발 날짜만 정한 여행 (hotfix 4: every 데네브 line here uses her existing smile portrait)
  epi3a: [d("deneb", "smile", "…쉬는 날에도 해야 할 일이 있네요.")],
  epi3b: [d("kaiden", "smile", "데네브님."), ...ds("deneb", "smile", "카이든?", "그 가방은... 뭐죠?", "배웅만 하러 온 게 아니었나요?"),
    ...ds("kaiden", "default", "저도 장기 휴가를 받았습니다.", "그 김에 저도... 여행을 가볼까 해서요."), d("deneb", "smile", "…저와 목적지가 같은가요?"),
    ...ds("kaiden", "default", "...", "오랜만에 데네브님과 임무를 하며 느낀 점이 많습니다.", "아직 제게 배울 점이 많다는 것도 새롭게 알게 되었죠.")],
  epi3c: [...ds("deneb", "smile", "…같이 간다는 뜻이로군요? 예전부터 말을 참 돌려 하는 버릇이 있다니깐요.", "저도 좋아요, 카이든. 심심할 걱정이 없는 여행이 되겠군요."),
    ...ds("kaiden", "default", "다만 재활 일정은 지키셔야 합니다.", "구출되신 지 얼마 되지도 않아 바로 임무에 투입되셨죠. 의원에게 물어보니, 아직 몸이 완전히 회복되지 않으셨다던데요."),
    ...ds("deneb", "smile", "이것 참...", "…휴가를 같이 가는 건지, 감시를 받는 건지 모르겠네요."), d("kaiden", "smile", "둘 다입니다.")],
  epi3d: [...ds("theo", "default", "데네브님, 카이든 대장님. 이제 떠나시는 건가요?", "이번 임무에서 구출되었던 시민분들의 소식을 전해드리러 왔습니다. 모두 서서히 기억을 되찾고 안정되고 있다는 소식입니다.", "민수님도 따님과 행복한 시간을 보내고 계십니다."),
    d("deneb", "smile", "…다행이네요."), d("kaf", "default", "너무 걱정 말고, 이쪽 일은 맡겨 주세요. 대신 이번에는 정말 쉬고 오는 거예요."),
    d("aron", "smile", "보고서는 보내지 않겠습니다. 푹 쉬다 오십시오."), d("luna", "smile", "돌아오면 여행 이야기는 해 줘야 해!"),
    d("deneb", "smile", "네. 재미가 있을지는 모르겠지만요."), d("kaiden", "default", "편지로 안부 전하겠다.")],
  epi3e: [d("deneb", "smile", "다녀올게요, (플레이어 이름).")],
} satisfies Record<string, StoryStep[]>;
export type Unit3Floor10SegmentKey = keyof typeof SEG;
export const UNIT3_FLOOR10_SEGMENT_STEPS: Record<Unit3Floor10SegmentKey, StoryStep[]> = SEG;
/** The white space choice (one option: the player's words). */
export const UNIT3_FLOOR10_WHITE_CHOICE = "간직하고 싶은 기억도 있지 않나요?";

export function unit3Floor10Segment(key: Unit3Floor10SegmentKey): StorySequence | null {
  const steps = UNIT3_FLOOR10_SEGMENT_STEPS[key];
  return steps.length ? sequence(`unit3-floor10-${key}`, key, steps) : null;
}

/* ================================================================ subtitles (자막 + 음성 SFX; no box / portrait) */
export type Floor10Subtitle = { speaker: string; text: string; /** FLOOR10_VOICES key (missing file → subtitle only) */ voice?: string };
const sub = (speaker: string, text: string, voice?: string): Floor10Subtitle => ({ speaker, text, voice });
export const UNIT3_FLOOR10_SUBTITLES = {
  introRight: [sub("아론", "저희를 알아본 모양입니다. …반가워하는 눈치는 아니군요!", "bossIntro01"), sub("테오", "심상치 않은 독기입니다! 공격에 유의하십시오!", "bossIntro02")],
  introLeft: [sub("데네브", "우리의 목소리가 들린다면, 대답해 주세요.", "bossIntro03"), sub("데네브", "바라던 대로, 여기 마지막에서 마주하게 되었으니…", "bossIntro04")],
  introFull: [sub("데네브", "우리는 전력으로 당신을 막겠습니다!", "bossIntro05")],
  p1Start: [sub("카이든", "공격이 온다. 진형을 유지해라!")],
  p1After3: [sub("카프", "방어는 저희에게 맡겨 주세요, (플레이어 이름)!"), sub("아론", "(플레이어 이름), 계속 공격해 주십시오!")],
  awaken1: [sub("역사포식자", "빼앗아 주겠다…!"), sub("역사포식자", "너희의 시간도…!"), sub("루나", "말을… 하잖아?!")],
  awaken2: [sub("카프", "모습이 바뀌었어요…!"), sub("루나", "뭐야?! 변신은 반칙이지!"), sub("테오", "다시 공격해 옵니다! 루나, 집중하십시오!")],
  p2After3a: [sub("???", "…집에…")],
  p2After3b: [sub("역사포식자", "떠올리지 마!")],
  p2After3c: [sub("아론", "윽, 역사포식자의 기운이 한층 거세졌습니다! 주의하십시오!")],
  p2After5: [sub("알 수 없는 목소리", "…아파…"), sub("루나", "목소리가 계속 들려…! 이 목소리는…?"), sub("데네브", "…!"), sub("데네브", "역사포식자의 몸체 안쪽이에요…!"), sub("데네브", "누군가… 갇혀 있어요!")],
  p2After7: [sub("알 수 없는 목소리들", "내 이름은…"), sub("알 수 없는 목소리들", "기다리고 있을 텐데…"), sub("알 수 없는 목소리들", "돌아가고 싶어…")],
  p3Boss: [sub("역사포식자", "기억이 남아 있는 한… 고통은 끝나지 않는다!")],
  p3Kaiden: [sub("카이든", "전원, 공격 준비! 이번에 끝낸다!")],
  p3After6: [sub("카이든", "윽…!"), sub("아론", "제가 함께 막겠습니다!"), sub("카이든", "…좋다. 밀리지 마라!")],
  p3After9: [sub("데네브", "빛이 안쪽까지 닿고 있어요!"), sub("루나", "조금만 더…!")],
  p3After12a: [sub("카프", "보세요! 중심을 감싼 기운이 걷히고 있어요!")],
  p3After12b: [sub("데네브", "지금이에요, (플레이어 이름)! 모아 온 소망을 전해 주세요!")],
  finalKaiden: [sub("카이든", "우리가 버티고 있다! 끝까지 밀어붙여라!")],
  finalLuna: [sub("루나", "이건 우리 일곱 명만의 힘이 아니야!")],
  finalDeneb: [sub("데네브", "우리가 지켜 온 마음을… 당신에게 전하겠습니다!")],
} as const;
/** No revive lines are in the script: a revive shows no subtitle (the companion is only named in the report). */

/* ================================================================ texts */
export const UNIT3_FLOOR10_TEXTS = {
  bossName: "역사포식자",
  command: "무엇을 할까?",
  attack: "공격하기",
  item: "아이템 사용",
  retry: "10층 다시 도전",
  toCamp: "베이스캠프로 돌아가기",
  finalHint: "화면을 연속으로 눌러 소망의 빛을 전하세요!",
  hopeLabel: "소망",
  epilogueCaption: "원정이 끝난 뒤, 몇 달 후",
  protagonist: "주인공",
  creditsTitle: "어드벤처 아카데미",
  creditsSubtitle: "잊고 싶지 않은 것들",
  nameplate: "지휘관 카프",
  // hotfix 2
  finalTitle: "최종결전",
  finalSubtitle: "역사포식자",
  guardPrompt: "방어막을 펼쳤다. 어디를 막을까?",
  guardNext: "다음",
  guardLeft: "왼쪽", guardUp: "위쪽", guardRight: "오른쪽",
  guardNone: "공격 없음", guardNormal: "공격", guardHeavy: "강공격",
  reviveEyes: "눈이 점점 감긴다...",
  reviveUp: "동료의 도움을 받아, 당신은 다시 일어섰다!",
  thanks: "지금까지 Adventure Academy를 플레이해주셔서 감사합니다.",
} as const;
/** 「○○가 공격을 지원한다!」 — the support caption (가 / 이 by the name's last syllable) */
export const UNIT3_FLOOR10_ALLY_NAMES = { deneb: "데네브", kaiden: "카이든", kapp: "카프", aron: "아론", luna: "루나", theo: "테오" } as const;
export function unit3Floor10SupportCaption(ally: keyof typeof UNIT3_FLOOR10_ALLY_NAMES): string {
  const name = UNIT3_FLOOR10_ALLY_NAMES[ally];
  const code = name.charCodeAt(name.length - 1) - 0xac00;
  const batchim = code >= 0 && code % 28 !== 0;
  return `${name}${batchim ? "이" : "가"} 공격을 지원한다!`;
}
/**
 * Hotfix 3 · each companion's revive line (supplied text). `{playerName}` is replaced by the saved player name
 * with unit3Floor10ReviveLine — plain text, no highlighting. No voice files for these lines.
 */
export const UNIT3_FLOOR10_REVIVE_LINES: Record<keyof typeof UNIT3_FLOOR10_ALLY_NAMES, { text: string; voice?: string }> = {
  luna: { text: "일어나, {playerName}! 모두가 너를 믿고 있어!" },
  theo: { text: "아직입니다, {playerName}! 제가 지원하겠습니다!" },
  aron: { text: "{playerName}, 여기서 멈출 순 없습니다!" },
  kaiden: { text: "아직 포기하기엔 이르다!" },
  kapp: { text: "아직 할 수 있어요, {playerName}!" },
  deneb: { text: "{playerName}, 당신을 믿습니다!" },
};
export function unit3Floor10ReviveLine(ally: keyof typeof UNIT3_FLOOR10_ALLY_NAMES, playerName: string): string {
  return UNIT3_FLOOR10_REVIVE_LINES[ally].text.split("{playerName}").join(playerName);
}
/** Hotfix 2 · 루나's automatic line while the light fills the white space (no next button). */
export const UNIT3_FLOOR10_LUNA_LIGHT_LINE = { who: "luna" as const, expression: "surprised", text: "윽...?! 다시 빛이...!" };
/** The three souls (one spelling everywhere: 화연 · 정훈 · 해성). */
export const UNIT3_FLOOR10_SOUL_NAMES = ["화연", "정훈", "해성"] as const;
/**
 * 「무수히 많은 이름들」 after the three (ending B+). The script lists no further names: these are common given
 * names of the period chosen for the effect — no family names, no specific real person.
 */
export const UNIT3_FLOOR10_RISING_NAMES: string[] = [
  "순이", "영수", "복남", "말순", "춘자", "덕배", "옥분", "만석", "금순", "길동", "점례", "석구", "분이", "용팔", "정자", "봉수", "삼순", "태식",
  "옥자", "철수", "막례", "판석", "귀남", "수동", "명자", "동팔", "끝순", "광수", "점순", "만복", "애순", "칠성", "향숙", "병구", "을순", "재봉",
];

/* ================================================================ credits */
export type Floor10CreditItem = { id: string; role: string; names: string[]; holdMs: number };
export const UNIT3_FLOOR10_CREDITS: Floor10CreditItem[] = [
  { id: "production", role: "기획 · 시나리오 · 제작", names: ["고구마맛탕탕"], holdMs: 4000 },
  { id: "command", role: "지휘관", names: ["데네브", "카이든"], holdMs: 4000 },
  { id: "battle", role: "전투 및 보급", names: ["카프"], holdMs: 3000 },
  { id: "scout", role: "정찰", names: ["아론", "루나"], holdMs: 4000 },
  { id: "strategy", role: "보급 및 전략", names: ["테오"], holdMs: 3000 },
  { id: "special1", role: "특별 출연", names: ["민수", "나라를 지키려 모인 의병들", "배움으로 내일을 준비한 사람들", "만세를 외치던 사람들"], holdMs: 6000 },
  { id: "special2", role: "특별 출연", names: ["독립군과 그들을 도운 사람들", "우리말과 문화를 지킨 사람들", "광복의 날을 맞이한 사람들"], holdMs: 6000 },
  { id: "special3", role: "특별 출연", names: ["새로운 나라를 세우려 애쓴 사람들", "전쟁 속에서도 서로를 돌본 사람들", "역사포식자", "고통받은 영혼들"], holdMs: 6000 },
  { id: "audio", role: "음악 · 효과음 · 음성", names: ["ElevenLabs"], holdMs: 4000 },
];
/** C · D maps: museum = 제작 → 지휘관 → 전투 및 보급 · classroom = 정찰 → 보급 및 전략 → 특별 출연 ① · military = 특별 출연 ② → ③ → 음악·효과음·음성 */
export const UNIT3_FLOOR10_CREDIT_MAP_ITEMS: Record<"museum" | "classroom" | "military", string[]> = {
  museum: ["production", "command", "battle"],
  classroom: ["scout", "strategy", "special1"],
  military: ["special2", "special3", "audio"],
};
export type Floor10Bubble = { who: "hwayeon" | "jeonghun" | "haeseong" | "student" | "cadets"; text: string };
export const UNIT3_FLOOR10_CREDIT_BUBBLES: Record<"museum" | "classroom" | "military", Floor10Bubble[]> = {
  museum: [
    { who: "hwayeon", text: "안녕하세요." }, { who: "hwayeon", text: "박물관 소개를 맡은 화연입니다." },
    { who: "hwayeon", text: "이번 전시는 일제강점기를 배경으로 하는 전시입니다." },
    { who: "hwayeon", text: "특히 이곳에는 일제강점기 우리 민족의 고통을 엿볼 수 있는 유물들이 전시되어 있어요." },
    { who: "hwayeon", text: "그럼 함께 살펴볼까요?" },
  ],
  classroom: [
    { who: "jeonghun", text: "오늘은 일제강점기 우리나라의 독립운동가들에 대해 말해볼 거예요." },
    { who: "student", text: "정훈 선생님! 독립운동가는 뭘 하신 분들이에요?" },
    { who: "jeonghun", text: "좋은 질문이에요." },
    { who: "jeonghun", text: "독립운동가는 우리 나라가 일제의 식민지가 되었을 때, 우리나라를 자주 독립국으로 바로 세우기 위해 노력하신 분들이에요." },
    { who: "jeonghun", text: "어떤 분들이 계셨는지 자세히 살펴볼까요?" },
  ],
  military: [
    { who: "haeseong", text: "필승." }, { who: "haeseong", text: "귀관들은 지금부터 이 나라의 안전을 지키는 대한민국의 육군 일원이다." },
    { who: "haeseong", text: "1910년, 우리나라는 우리의 주권을 잃었지." }, { who: "haeseong", text: "1945년, 기나긴 투쟁 끝에 우리나라를 되찾았고" },
    { who: "haeseong", text: "1950년, 우리 민족끼리 싸워야 했던 아픈 역사를 겪었다." },
    { who: "haeseong", text: "우리는 우리나라의 아픈 역사를 기억하고, 우리나라의 미래를 수호하기 위해 온 힘을 바쳐야 한다." },
    { who: "haeseong", text: "항상, 대한민국을 지키는 자로서 자부심을 갖고 나아가길 바란다." }, { who: "haeseong", text: "이상!" },
    { who: "cadets", text: "필승! 명심하겠습니다!" },
  ],
};
/** the closing world subtitles (one more line per click; ▼ under the last line) */
export const UNIT3_FLOOR10_EPILOGUE_WORLD: string[] = [
  "어드벤처 아카데미",
  "오래 전부터 정체를 알 수 없는 포탈이 세계 곳곳에 나타나기 시작했다.",
  "포탈 안에서은 마물들이 사람들을 위협하고 수많은 이상현상이 발생한다",
  "어드벤처 아카데미는 이러한 포탈을 조사하고 세계의 흐름을 바로잡는 탐험가들의 단체이다.",
  "탐험가들의 모험은 앞으로도",
  "끝없이 이어질 것이다.",
];
