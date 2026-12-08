import { UNIT3_FLOOR6_ILLUST, UNIT3_FLOOR6_PASSWORD_NOTE, UNIT3_FLOOR6_PORTRAIT_URLS, UNIT3_FLOOR6_RESEARCHER_STANDING } from "../../data/chapter3/floor6Stories";
import { UNIT3_FLOOR5_RECORDS } from "../../data/chapter3/floor5Stories";
import { Unit3Floor4Caption } from "./floor4/Unit3Floor4Stage";
import { LiaisonConfirmRecord } from "./Unit3Floor5Stage";

/**
 * Illustration stage for the Unit 3 Floor 6 events (rendered by StoryPlayer through stageRenderers) — the Floor 5
 * stage rules: illustrations centred and cross-faded at their own aspect ratio; the 연구자 standing (after the
 * rescue fight) alone in the middle; 연락원의 확인 기록 and the 암호 쪽지 shown above their scene (the record's mark and
 * duties glow while the researcher checks them — the Floor 5 ledger highlight); place / date captions with the
 * Floor 4 caption box. No expedition / player standing is ever added; no production notice is shown.
 */
type Layer = keyof typeof UNIT3_FLOOR6_ILLUST;
type PhaseSpec = { layer: Layer | null; researcher?: boolean; record?: boolean; highlight?: boolean; note?: boolean; caption?: string };

export const UNIT3_FLOOR6_STAGE_PHASES: Record<string, PhaseSpec> = {
  none: { layer: null },
  family: { layer: "family" },
  "family-caption": { layer: "family", caption: "1940년대, 국내" },
  "researcher-illust": { layer: "researcher" },
  researcher: { layer: null, researcher: true },
  "researcher-record": { layer: null, researcher: true, record: true },
  "researcher-record-highlight": { layer: null, researcher: true, record: true, highlight: true },
  mobilization: { layer: "mobilization" },
  "mobilization-caption": { layer: "mobilization", caption: "1944년 무렵, 국내" },
  rescued: { layer: "rescued" },
  heritage: { layer: "heritage" },
  "heritage-note": { layer: "heritage", note: true },
  "door-closed": { layer: "doorClosed" },
  "door-closed-caption": { layer: "doorClosed", caption: "대한민국 임시정부" },
  "door-ajar": { layer: "doorAjar" },
  "door-ajar-note": { layer: "doorAjar", note: true },
};

const LAYERS = Object.keys(UNIT3_FLOOR6_ILLUST) as Layer[];
export const UNIT3_FLOOR6_STAGE_IMAGE_URLS: string[] = [
  ...Object.values(UNIT3_FLOOR6_ILLUST), UNIT3_FLOOR6_PASSWORD_NOTE, UNIT3_FLOOR6_RESEARCHER_STANDING, UNIT3_FLOOR5_RECORDS.confirm,
];
export { UNIT3_FLOOR6_PORTRAIT_URLS };

export function Unit3Floor6Stage({ phase }: { phase: string }) {
  const spec = UNIT3_FLOOR6_STAGE_PHASES[phase] ?? UNIT3_FLOOR6_STAGE_PHASES.none;
  const visible = spec.layer !== null || Boolean(spec.researcher);
  const overlay = Boolean(spec.record || spec.note);
  return (
    <div className={`u3f1-stage u3f2-stage u3f5-stage u3f6-stage ${visible ? "is-visible" : ""} ${spec.layer ? "" : "is-standing-only"}`} data-phase={phase} aria-hidden={!overlay}>
      <div className="u3f1-stage-frame">
        {LAYERS.map((layer) => (
          <img key={layer} className={`u3f1-stage-illust ${spec.layer === layer ? "is-current" : ""} ${spec.note && spec.layer === layer ? "is-dimmed" : ""}`}
            src={UNIT3_FLOOR6_ILLUST[layer]} alt="" draggable={false} />
        ))}
        <LiaisonConfirmRecord shown={Boolean(spec.record)} highlight={Boolean(spec.highlight)} />
        <div className={`u3f5-record is-note ${spec.note ? "is-shown" : ""}`} data-testid="u3f6-password-note">
          <img src={UNIT3_FLOOR6_PASSWORD_NOTE} alt="연락 거점 암호 쪽지" draggable={false} />
        </div>
      </div>
      <img className={`u3f2-kaf-standing u3f6-researcher-standing is-solo ${spec.researcher ? "is-shown" : ""} ${spec.record ? "is-behind-record" : ""}`}
        src={UNIT3_FLOOR6_RESEARCHER_STANDING} alt="" draggable={false} decoding="sync" />
      <Unit3Floor4Caption text={spec.caption ?? null} holdMs={3200} />
    </div>
  );
}
