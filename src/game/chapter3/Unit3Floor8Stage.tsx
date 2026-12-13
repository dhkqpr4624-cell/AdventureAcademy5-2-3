import { UNIT3_FLOOR8_FIGURE, UNIT3_FLOOR8_ILLUST, UNIT3_FLOOR8_PORTRAIT_URLS, UNIT3_FLOOR8_RECORDS } from "../../data/chapter3/floor8Stories";
import { Unit3Floor4Caption } from "./floor4/Unit3Floor4Stage";
import { GridSprite } from "./eventMap/GridSprite";

/**
 * Illustration stage for the Unit 3 Floor 8 events (rendered by StoryPlayer through stageRenderers) — the Floors
 * 1–7 stage rules: illustrations centred and cross-faded at their own aspect ratio, the newspaper / constitution
 * papers above their scene, place / date captions with the Floor 4 caption box (bottom left, typed).
 *
 * Maps: the two peninsula maps sit in a box with the image's own aspect ratio, and every overlay (38도선, 소련군 /
 * 미군, the north label highlight) is positioned in % of that box — i.e. in image coordinates — so it stays on the
 * same spot at any screen size. The line is the 1945 북위 38도선 (a straight parallel), labelled so it is not
 * confused with today's 군사분계선.
 *
 * Final room: no illustration at first — a faint black fog over the 3D view (the Floor 3 black fog sheet + a soft
 * vignette), then the empty alley with the Floor 7 Silent_Shadow standing far inside. The figure never moves, has
 * no attack pose / HP bar / combat UI; its edges ripple (SVG displacement) under a faint purple dungeon-energy
 * glow (the Floor 7 dark-intrusion sheet + CSS glow), a thin black wisp flows from it deeper into the alley and a
 * trace lingers there after it fades. Everything is phase-driven CSS: leaving the phase (next step, skip, unmount)
 * removes it at once — no timers. No expedition standing is ever added.
 */
type Layer = keyof typeof UNIT3_FLOOR8_ILLUST;
type MapStep = 0 | 1 | 2 | 3;
type PhaseSpec = {
  layer: Layer | null;
  /** peninsula overlays shown: 1 = 38도선, 2 = + 소련군, 3 = + 미군 */
  map?: MapStep;
  record?: "newspaper" | "torn" | "constitution";
  caption?: string;
  /** creative-line notice (이승만 · 김구) */
  notice?: boolean;
  northLabel?: boolean;
  /** final room: fog over the 3D view / alley figure states */
  fog?: boolean;
  figure?: "in" | "distort" | "wisp" | "gone";
};

const BASE = import.meta.env.BASE_URL;
const FOG_SHEET = `${BASE}assets/chapter3/floor3/vfx/black-fog-loop-16f.png`;
const DARK_ENERGY_SHEET = `${BASE}assets/chapter3/floor7/vfx/dark-intrusion-12f.png`;

export const UNIT3_FLOOR8_STAGE_PHASES: Record<string, PhaseSpec> = {
  none: { layer: null },
  map: { layer: "peninsula", map: 0 },
  "map-caption": { layer: "peninsula", map: 0, caption: "1945년, 광복 이후" },
  "map-38": { layer: "peninsula", map: 1, caption: "1945년, 광복 이후" },
  "map-soviet": { layer: "peninsula", map: 2, caption: "1945년, 광복 이후" },
  "map-us": { layer: "peninsula", map: 3, caption: "1945년, 광복 이후" },
  "residents-future": { layer: "residentsFuture" },
  "saving-records": { layer: "savingRecords" },
  newspaper: { layer: null, record: "newspaper" },
  torn: { layer: null, record: "torn" },
  moscow: { layer: "moscow" },
  "moscow-caption": { layer: "moscow", caption: "1945년 12월, 모스크바 3국 외상 회의" },
  trusteeship: { layer: "trusteeship" },
  government: { layer: "government" },
  "government-notice": { layer: "government", notice: true },
  jeju: { layer: "jeju" },
  "jeju-caption": { layer: "jeju", caption: "제주 4·3 사건" },
  election: { layer: "election" },
  "election-caption": { layer: "election", caption: "1948년 5월 10일, 총선거" },
  assembly: { layer: "assembly" },
  constitution: { layer: "assembly", record: "constitution" },
  establishment: { layer: "establishment" },
  divided: { layer: "divided" },
  "divided-north": { layer: "divided", northLabel: true },
  letter: { layer: "letter" },
  fog: { layer: null, fog: true },
  alley: { layer: "alley", fog: true },
  "alley-figure": { layer: "alley", fog: true, figure: "in" },
  "alley-distort": { layer: "alley", fog: true, figure: "distort" },
  "alley-wisp": { layer: "alley", fog: true, figure: "wisp" },
  "alley-trace": { layer: "alley", fog: true, figure: "gone" },
};

/** Layers drawn as plain centred illustrations (the two maps have their own image-coordinate boxes). */
const PLAIN_LAYERS = (Object.keys(UNIT3_FLOOR8_ILLUST) as Layer[]).filter((layer) => layer !== "peninsula" && layer !== "divided");
export const UNIT3_FLOOR8_STAGE_IMAGE_URLS: string[] = [...Object.values(UNIT3_FLOOR8_ILLUST), ...Object.values(UNIT3_FLOOR8_RECORDS), UNIT3_FLOOR8_FIGURE, FOG_SHEET, DARK_ENERGY_SHEET];
export { UNIT3_FLOOR8_PORTRAIT_URLS };

/**
 * Overlay positions on the supplied 1024×1536 maps (% of the image): the 38th parallel is placed by the map's own
 * latitude span (north tip ≈ 43°N at y 1 %, 제주 south ≈ 33.2°N at y 99 % → 38°N ≈ 51 %).
 */
export const UNIT3_FLOOR8_MAP_LAYOUT = {
  parallel38Y: 51,
  soviet: { x: 58, y: 28 },
  us: { x: 60, y: 70 },
  /** the "조선민주주의인민공화국 (1948년 9월 수립)" label printed on the divided map */
  northLabel: { x: 21.5, y: 28, w: 44.5, h: 12 },
} as const;

export function Unit3Floor8Stage({ phase }: { phase: string }) {
  const spec = UNIT3_FLOOR8_STAGE_PHASES[phase] ?? UNIT3_FLOOR8_STAGE_PHASES.none;
  const visible = spec.layer !== null || Boolean(spec.record);
  const step = spec.map ?? 0;
  const L = UNIT3_FLOOR8_MAP_LAYOUT;
  return (
    <div className={`u3f1-stage u3f2-stage u3f8-stage ${visible ? "is-visible" : ""} ${spec.fog ? "has-fog" : ""} ${spec.fog && !spec.layer ? "is-fog-only" : ""}`}
      data-phase={phase} aria-hidden={spec.record !== "constitution"}>
      {/* final room: faint black fog over the 3D view (and around the alley) */}
      <div className={`u3f8-fog ${spec.fog ? "is-shown" : ""}`} data-testid="u3f8-fog">
        {spec.fog && <>
          <GridSprite className="u3f8-fog-sprite is-left" src={FOG_SHEET} cols={4} rows={4} frames={16} fps={8} frameW={384} frameH={128} scale={2.4} loop />
          <GridSprite className="u3f8-fog-sprite is-right" src={FOG_SHEET} cols={4} rows={4} frames={16} fps={8} frameW={384} frameH={128} scale={2.4} loop />
        </>}
      </div>
      <div className="u3f1-stage-frame">
        {PLAIN_LAYERS.map((layer) => (
          <img key={layer} className={`u3f1-stage-illust u3f8-illust is-${layer} ${spec.layer === layer ? "is-current" : ""} ${spec.record && spec.layer === layer ? "is-dimmed" : ""}`}
            src={UNIT3_FLOOR8_ILLUST[layer]} alt="" draggable={false} />
        ))}
        {/* 광복 이후 한반도 — overlays in image coordinates */}
        <div className={`u3f8-map ${spec.layer === "peninsula" ? "is-current" : ""}`} data-testid="u3f8-map" data-step={step}>
          <img src={UNIT3_FLOOR8_ILLUST.peninsula} alt="" draggable={false} />
          <div className={`u3f8-parallel ${step >= 1 ? "is-shown" : ""}`} style={{ top: `${L.parallel38Y}%` }} data-testid="u3f8-parallel">
            <span className="u3f8-parallel-label">북위 38도선 (1945)</span>
            <span className="u3f8-parallel-note">오늘날의 휴전선(군사분계선)과 다른 선</span>
          </div>
          <div className={`u3f8-troops is-soviet ${step >= 2 ? "is-shown" : ""}`} style={{ left: `${L.soviet.x}%`, top: `${L.soviet.y}%` }} data-testid="u3f8-soviet">
            <strong>소련군 주둔</strong><small>북쪽</small>
          </div>
          <div className={`u3f8-troops is-us ${step >= 3 ? "is-shown" : ""}`} style={{ left: `${L.us.x}%`, top: `${L.us.y}%` }} data-testid="u3f8-us">
            <strong>미군 주둔</strong><small>남쪽</small>
          </div>
        </div>
        {/* 남과 북에 각각 정부가 수립된 한반도 — the printed north label is highlighted */}
        <div className={`u3f8-map is-divided ${spec.layer === "divided" ? "is-current" : ""}`} data-testid="u3f8-divided">
          <img src={UNIT3_FLOOR8_ILLUST.divided} alt="" draggable={false} />
          <span className={`u3f8-north-label ${spec.northLabel ? "is-shown" : ""}`} aria-label="1948년 9월 조선민주주의인민공화국 수립"
            style={{ left: `${L.northLabel.x}%`, top: `${L.northLabel.y}%`, width: `${L.northLabel.w}%`, height: `${L.northLabel.h}%` }} />
        </div>
        {/* 침묵하는 검은 인영 (alley) */}
        <div className={`u3f8-figure-box ${spec.figure ? `is-${spec.figure}` : ""} ${spec.layer === "alley" ? "is-alley" : ""}`} data-testid="u3f8-figure" data-state={spec.figure ?? "none"}>
          <div className="u3f8-figure-glow" />
          <img className="u3f8-figure" src={UNIT3_FLOOR8_FIGURE} alt="" draggable={false} />
          {(spec.figure === "distort" || spec.figure === "wisp") && (
            <GridSprite className="u3f8-dark-energy" src={DARK_ENERGY_SHEET} cols={4} rows={3} frames={12} fps={10} frameW={40} frameH={32} scale={4} loop />
          )}
          <span className="u3f8-wisp" />
        </div>
        <span className={`u3f8-trace ${spec.figure === "wisp" || spec.figure === "gone" ? "is-shown" : ""}`} data-testid="u3f8-trace" />
        <div className={`u3f5-record u3f8-record is-newspaper ${spec.record === "newspaper" ? "is-shown" : ""}`}><img src={UNIT3_FLOOR8_RECORDS.newspaper} alt="" draggable={false} /></div>
        <div className={`u3f5-record u3f8-record is-torn ${spec.record === "torn" ? "is-shown" : ""}`}><img src={UNIT3_FLOOR8_RECORDS.torn} alt="" draggable={false} /></div>
        <div className={`u3f5-record u3f8-record is-constitution ${spec.record === "constitution" ? "is-shown" : ""}`} data-testid="u3f8-constitution">
          <img src={UNIT3_FLOOR8_RECORDS.constitution} alt="제헌 헌법 문서" draggable={false} />
        </div>
      </div>
      <p className={`u3f8-notice ${spec.notice ? "is-shown" : ""}`} data-testid="u3f8-notice">※ 교과서에 제시된 입장을 이해하기 쉽게 풀어 쓴 창작 대사입니다.</p>
      {/* edge ripple of the figure (SVG displacement; animated only while the figure is distorted) */}
      <svg className="u3f8-svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="u3f8-distort" x="-20%" y="-10%" width="140%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.05" numOctaves="2" seed="7" result="noise">
            <animate attributeName="baseFrequency" dur="3.2s" values="0.018 0.05;0.024 0.07;0.018 0.05" repeatCount="indefinite" />
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <Unit3Floor4Caption text={spec.caption ?? null} holdMs={3200} />
    </div>
  );
}
