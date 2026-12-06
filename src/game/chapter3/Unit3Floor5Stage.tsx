import { UNIT3_FLOOR5_ILLUST, UNIT3_FLOOR5_LIAISON_STANDING, UNIT3_FLOOR5_PORTRAIT_URLS, UNIT3_FLOOR5_RECORDS } from "../../data/chapter3/floor5Stories";
import { Unit3Floor4Caption } from "./floor4/Unit3Floor4Stage";

/**
 * Illustration stage for the Unit 3 Floor 5 events (rendered by StoryPlayer through stageRenderers) — the Floors
 * 1–3 stage rules: illustrations centred and cross-faded at their own aspect ratio; the 연락원 standing (after
 * the rescue fight) alone in the middle; the two paper records shown above their scene; place / date captions
 * with the Floor 4 caption box (bottom left, typed); the creative-line notice while 홍범도 / 김좌진 speak.
 * No expedition standing is ever added. Sounds are cues (floor5Sfx), not stage state.
 */
type Layer = keyof typeof UNIT3_FLOOR5_ILLUST;
type PhaseSpec = { layer: Layer | null; liaison?: boolean; record?: "erased" | "ledger"; voice?: boolean; highlight?: boolean; caption?: string; creative?: boolean };

const BONGO_CAPTION = "1920년 6월, 중국 만주 봉오동 일대";
const CHEONGSAN_CAPTION = "1920년 10월, 중국 만주 청산리 일대";
export const UNIT3_FLOOR5_STAGE_PHASES: Record<string, PhaseSpec> = {
  none: { layer: null },
  street: { layer: "street" },
  "street-caption": { layer: "street", caption: "1920년대, 국내의 거리" },
  alley: { layer: "alley" },
  liaison: { layer: null, liaison: true },
  market: { layer: "market" },
  "bongo-supply": { layer: "bongoSupply" },
  "bongo-supply-caption": { layer: "bongoSupply", caption: BONGO_CAPTION },
  "bongo-supply-hold": { layer: "bongoSupply" },
  "bongo-valley": { layer: "bongoValley", creative: true },
  "bongo-supply-after": { layer: "bongoSupply", creative: true },
  "cheongsan-supply": { layer: "cheongsanSupply", creative: true },
  "cheongsan-supply-caption": { layer: "cheongsanSupply", caption: CHEONGSAN_CAPTION, creative: true },
  "cheongsan-supply-hold": { layer: "cheongsanSupply", creative: true },
  "cheongsan-battle": { layer: "cheongsanBattle", creative: true },
  "cheongsan-rest": { layer: "cheongsanRest", creative: true },
  record: { layer: "cheongsanRest", record: "erased" },
  "record-voice": { layer: "cheongsanRest", record: "erased", voice: true },
  hideout: { layer: "hideout" },
  ledger: { layer: "hideout", record: "ledger" },
  "ledger-highlight": { layer: "hideout", record: "ledger", highlight: true },
};

const LAYERS = Object.keys(UNIT3_FLOOR5_ILLUST) as Layer[];
export const UNIT3_FLOOR5_STAGE_IMAGE_URLS: string[] = [...Object.values(UNIT3_FLOOR5_ILLUST), ...Object.values(UNIT3_FLOOR5_RECORDS), UNIT3_FLOOR5_LIAISON_STANDING];
export { UNIT3_FLOOR5_PORTRAIT_URLS };

export function Unit3Floor5Stage({ phase }: { phase: string }) {
  const spec = UNIT3_FLOOR5_STAGE_PHASES[phase] ?? UNIT3_FLOOR5_STAGE_PHASES.none;
  const visible = spec.layer !== null || Boolean(spec.liaison);
  return (
    <div className={`u3f1-stage u3f2-stage u3f5-stage ${visible ? "is-visible" : ""} ${spec.layer ? "" : "is-standing-only"}`} data-phase={phase} aria-hidden={spec.record !== "ledger"}>
      <div className="u3f1-stage-frame">
        {LAYERS.map((layer) => (
          <img key={layer} className={`u3f1-stage-illust ${spec.layer === layer ? "is-current" : ""} ${spec.record && spec.layer === layer ? "is-dimmed" : ""}`}
            src={UNIT3_FLOOR5_ILLUST[layer]} alt="" draggable={false} />
        ))}
        <div className={`u3f5-record is-erased ${spec.record === "erased" ? "is-shown" : ""}`}>
          <img src={UNIT3_FLOOR5_RECORDS.erased} alt="" draggable={false} />
        </div>
        <div className={`u3f5-record is-ledger ${spec.record === "ledger" ? "is-shown" : ""} ${spec.highlight ? "is-highlighted" : ""}`} data-testid="u3f5-ledger">
          <img src={UNIT3_FLOOR5_RECORDS.ledger} alt="보급품 전달 장부" draggable={false} />
          {/* the two lines the script highlights (positions measured on the supplied 1448×1086 ledger) */}
          <span className="u3f5-ledger-line is-aron">길 안내 및 연락: 아론</span>
          <span className="u3f5-ledger-line is-theo">식량·약품 확인: 테오</span>
        </div>
        <p className={`u3f5-faint-voice ${spec.voice ? "is-shown" : ""}`} data-testid="u3f5-faint-voice">…아파…</p>
      </div>
      <img className={`u3f2-kaf-standing u3f5-liaison-standing is-solo ${spec.liaison ? "is-shown" : ""}`} src={UNIT3_FLOOR5_LIAISON_STANDING} alt="" draggable={false} decoding="sync" />
      {spec.creative && <p className="u3f5-creative-note">※ 홍범도·김좌진의 대사는 역사적 상황을 바탕으로 만든 창작 대사입니다.</p>}
      <Unit3Floor4Caption text={spec.caption ?? null} holdMs={3200} />
    </div>
  );
}
