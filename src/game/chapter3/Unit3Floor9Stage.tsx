import { useEffect } from "react";
import { UNIT3_FLOOR9_FIGURE, UNIT3_FLOOR9_ILLUST, UNIT3_FLOOR9_MAPS, UNIT3_FLOOR9_PORTRAIT_URLS } from "../../data/chapter3/floor9Stories";
import { Unit3Floor4Caption } from "./floor4/Unit3Floor4Stage";
import { GridSprite } from "./eventMap/GridSprite";

/**
 * Illustration / cutscene stage for the Unit 3 Floor 9 events (rendered by StoryPlayer through stageRenderers).
 * Floors 1–8 rules: illustrations centred at their own aspect ratio (the frame has the D9 illustrations' 1672 × 941
 * ratio, so every VFX position below is a % of the IMAGE — normalised illustration coordinates — and stays on the
 * same spot at any screen size), cross-faded; maps in a box with the map's own ratio. The three maps already carry
 * their arrows / lines, so nothing is drawn over them.
 *
 * 3D phases (no illustration): the 검은 인영 (the Floor 7 Silent_Shadow standing, reused) over the 3D view with the
 * Floor 8 edge ripple + purple dungeon energy; the black fog in front of the 3D view (Floor 3 fog sheet).
 * Final cutscene: red "……!" + sharp-noise edges + shake, weakening in steps; the resonance VFX (blue glow at 데네브's
 * hand → energy link → purple at the figure's chest → a dark translucent layer; the blue grows unstable; darkness
 * gathers at the chest), one dark shockwave toward 데네브, the figure fading and a dark wisp to the alley's end.
 * Center texts sit at 34 % of the screen height — above the dialogue box, never under it.
 * Everything is phase-driven CSS: leaving the phase (next step, skip, unmount) removes it at once — no timers. The
 * shake class on <html> is removed on phase change / unmount. No HP is ever changed here.
 */
type Layer = keyof typeof UNIT3_FLOOR9_ILLUST;
type MapId = keyof typeof UNIT3_FLOOR9_MAPS;
type CenterText = { text: string; tone: "blue" | "red" | "voice" };
type PhaseSpec = {
  layer?: Layer;
  map?: MapId;
  caption?: string;
  /** dark full screen (time passing) */
  blackout?: boolean;
  /** black fog in front of the 3D view */
  fog?: boolean;
  /** 검은 인영 over the 3D view / the alley */
  figure?: "in" | "distort" | "fade" | "gone";
  /** the substitute alley illustration behind the figure (final cutscene) */
  alley?: boolean;
  center?: CenterText;
  /** sharp-noise screen edges: 2 = strong, 1 = weakening, 0 = none */
  edges?: 0 | 1 | 2;
  shake?: boolean;
  /** resonance VFX stage: purple at the figure → blue reaching from the hand → link + dark layer → unstable → gather */
  resonance?: "purple" | "reach" | "link" | "unstable" | "gather";
  shockwave?: boolean;
  wisp?: boolean;
  dim?: boolean;
  /** the Floor 5 faint blue voice effect (u3f5-voice-dim + u3f5-faint-voice), reused as is */
  faintVoice?: string;
};

const BASE = import.meta.env.BASE_URL;
const FOG_SHEET = `${BASE}assets/chapter3/floor3/vfx/black-fog-loop-16f.png`;
const DARK_ENERGY_SHEET = `${BASE}assets/chapter3/floor7/vfx/dark-intrusion-12f.png`;

export const UNIT3_FLOOR9_CENTER_TEXTS = {
  stop: { text: "그만...", tone: "blue" },
  noise: { text: "■...■■...■..!", tone: "red" },
  alert: { text: "……!", tone: "red" },
  voice1: { text: "…전부 잊어야 해.", tone: "voice" },
  voice2: { text: "모든 걸 잊어야 편안한 거야!", tone: "voice" },
  voice3: { text: "기억이 남아 있으면… 계속…", tone: "voice" },
  wait: { text: "앞에서 기다리겠다.", tone: "red" },
  stopMe: { text: "막을 테면 막아 봐라.", tone: "red" },
} as const satisfies Record<string, CenterText>;
const T = UNIT3_FLOOR9_CENTER_TEXTS;

export const UNIT3_FLOOR9_STAGE_PHASES: Record<string, PhaseSpec> = {
  none: {},
  // start room
  "war-opening": { layer: "warOpening" },
  "war-opening-caption": { layer: "warOpening", caption: "1950년 6월 25일, 6·25 전쟁 발발" },
  // every appearance of the figure: distorted edges + faint purple (script)
  "figure-in": { figure: "distort" },
  // "그만..." — exactly the Floor 5 "…아파…" effect (same classes: dim + faint blue voice, 2.8 s)
  "figure-stop": { figure: "distort", faintVoice: T.stop.text },
  "figure-gone": { figure: "gone" },
  // rescue
  "child-trapped": { layer: "childTrapped" },
  "child-rescued": { layer: "childRescued" },
  "figure-noise": { figure: "distort", center: T.noise },
  // event 1
  "relief-center": { layer: "reliefCenter" },
  "map-initial": { map: "initialWar" },
  // event 2
  "relief-messenger": { layer: "reliefMessenger" },
  "map-incheon": { map: "incheon" },
  "refugees-again": { layer: "refugeesAgain" },
  blackout: { blackout: true },
  "map-chinese": { map: "chineseIntervention" },
  // final room — history
  armistice: { layer: "armisticeNews" },
  "armistice-caption": { layer: "armisticeNews", caption: "1953년 7월 27일, 정전 협정" },
  "ruined-village": { layer: "ruinedVillage" },
  // final room — cutscene over the 3D view
  fog: { fog: true },
  "fog-alley": { fog: true, alley: true },
  "fog-figure": { fog: true, alley: true, figure: "distort" },
  "fog-alert": { fog: true, alley: true, figure: "distort", center: T.alert, edges: 2, shake: true },
  "fog-tense": { fog: true, alley: true, figure: "distort", edges: 2 },
  "prepare-attack": { layer: "prepareAttack", edges: 2 },
  "prepare-attack-calm": { layer: "prepareAttack", edges: 1 },
  // resonance: D9_Resonance already shows the figure — no extra PNG; edges stay weak until the figure is gone
  resonance: { layer: "resonance", edges: 1 },
  "resonance-purple": { layer: "resonance", resonance: "purple", edges: 1 },
  "resonance-reach": { layer: "resonance", resonance: "reach", edges: 1 },
  "resonance-link": { layer: "resonance", resonance: "link", edges: 1 },
  "resonance-voice-1": { layer: "resonance", resonance: "link", center: T.voice1, edges: 1 },
  "resonance-voice-2": { layer: "resonance", resonance: "link", center: T.voice2, edges: 1 },
  "resonance-unstable": { layer: "resonance", resonance: "unstable", edges: 1 },
  "resonance-voice-3": { layer: "resonance", resonance: "unstable", center: T.voice3, edges: 1 },
  "resonance-gather": { layer: "resonance", resonance: "gather", edges: 1 },
  impact: { layer: "resonanceImpact", shockwave: true, shake: true, edges: 1 },
  "impact-hold": { layer: "resonanceImpact", edges: 1 },
  "kaiden-catch": { layer: "kaidenCatch", edges: 1 },
  "fog-figure-after": { fog: true, alley: true, figure: "distort", edges: 1 },
  "fog-figure-fade": { fog: true, alley: true, figure: "fade", wisp: true, edges: 1 },
  "fog-empty": { fog: true, alley: true, figure: "gone" },
  // what the resonance told (illustration not supplied: the catch illustration)
  "deneb-tells": { layer: "kaidenCatch" },
  "final-dim": { layer: "kaidenCatch", dim: true },
  "final-wait": { layer: "kaidenCatch", dim: true, center: T.wait },
  "final-stop": { layer: "kaidenCatch", dim: true, center: T.stopMe },
};

/** Resonance VFX anchors, normalised on D9_Resonance / D9_Resonance_Impact (1672 × 941), measured from the images. */
export const UNIT3_FLOOR9_VFX_ANCHORS = {
  hand: { x: 0.622, y: 0.557 }, // 데네브's outstretched hand
  chest: { x: 0.77, y: 0.64 }, // the figure's chest
  figure: { x: 0.77, y: 0.45 }, // the figure's body centre
  impactFrom: { x: 0.826, y: 0.596 }, // shockwave origin (figure, impact illustration)
  impactTo: { x: 0.3, y: 0.5 }, // 데네브
} as const;

const PLAIN_LAYERS = Object.keys(UNIT3_FLOOR9_ILLUST) as Layer[];
export const UNIT3_FLOOR9_STAGE_IMAGE_URLS: string[] = [...Object.values(UNIT3_FLOOR9_ILLUST), ...Object.values(UNIT3_FLOOR9_MAPS), UNIT3_FLOOR9_FIGURE, FOG_SHEET, DARK_ENERGY_SHEET];
export { UNIT3_FLOOR9_PORTRAIT_URLS };

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;

export function Unit3Floor9Stage({ phase }: { phase: string }) {
  const spec = UNIT3_FLOOR9_STAGE_PHASES[phase] ?? UNIT3_FLOOR9_STAGE_PHASES.none;
  const illustrated = Boolean(spec.layer || spec.map || spec.blackout);
  const visible = illustrated || Boolean(spec.fog || spec.figure || spec.center || spec.faintVoice);
  // 3D shake: a class on <html> while the phase asks for it (removed on phase change / unmount / skip)
  useEffect(() => {
    if (!spec.shake) return;
    document.documentElement.classList.add("u3f9-shake");
    return () => document.documentElement.classList.remove("u3f9-shake");
  }, [spec.shake, phase]);
  const A = UNIT3_FLOOR9_VFX_ANCHORS;
  const linkLength = Math.hypot((A.chest.x - A.hand.x) * 1672, (A.chest.y - A.hand.y) * 941) / 1672;
  const linkAngle = Math.atan2((A.chest.y - A.hand.y) * 941, (A.chest.x - A.hand.x) * 1672);
  return (
    <div className={`u3f1-stage u3f9-stage ${visible ? "is-visible" : ""} ${illustrated ? "" : "is-overlay-only"} ${spec.blackout ? "is-blackout" : ""}`} data-phase={phase} aria-hidden="true">
      <div className={`u3f9-fog ${spec.fog ? "is-shown" : ""}`} data-testid="u3f9-fog">
        {spec.fog && <>
          <GridSprite className="u3f9-fog-sprite is-left" src={FOG_SHEET} cols={4} rows={4} frames={16} fps={8} frameW={384} frameH={128} scale={2.4} loop />
          <GridSprite className="u3f9-fog-sprite is-right" src={FOG_SHEET} cols={4} rows={4} frames={16} fps={8} frameW={384} frameH={128} scale={2.4} loop />
        </>}
      </div>
      <div className="u3f1-stage-frame u3f9-frame">
        <img className={`u3f1-stage-illust u3f9-alley ${spec.alley && !spec.layer ? "is-current" : ""}`} src={UNIT3_FLOOR9_ILLUST.alley} alt="" draggable={false} decoding="async" />
        {PLAIN_LAYERS.filter((layer) => layer !== "alley").map((layer) => (
          <img key={layer} className={`u3f1-stage-illust u3f9-illust is-${layer} ${spec.layer === layer ? "is-current" : ""} ${spec.layer === layer && spec.dim ? "is-dimmed" : ""}`}
            src={UNIT3_FLOOR9_ILLUST[layer]} alt="" draggable={false} decoding="async" />
        ))}
        {/* resonance (D9_Resonance already shows the figure: no extra PNG) */}
        <div className={`u3f9-resonance ${spec.resonance ? `is-${spec.resonance}` : ""}`} data-testid="u3f9-resonance" data-state={spec.resonance ?? "none"}>
          <span className="u3f9-dark-layer" />
          <span className="u3f9-hand-glow" style={{ left: pct(A.hand.x), top: pct(A.hand.y) }} />
          <span className="u3f9-link" style={{ left: pct(A.hand.x), top: pct(A.hand.y), width: pct(linkLength), transform: `rotate(${linkAngle}rad)` }} />
          <span className="u3f9-chest-glow" style={{ left: pct(A.chest.x), top: pct(A.chest.y) }} />
          <span className="u3f9-gather" style={{ left: pct(A.chest.x), top: pct(A.chest.y) }} />
        </div>
        <span className={`u3f9-shockwave ${spec.shockwave ? "is-shown" : ""}`} data-testid="u3f9-shockwave"
          style={{ left: pct(A.impactFrom.x), top: pct(A.impactFrom.y), ["--u3f9-from-x" as string]: pct(A.impactFrom.x), ["--u3f9-from-y" as string]: pct(A.impactFrom.y), ["--u3f9-to-x" as string]: pct(A.impactTo.x), ["--u3f9-to-y" as string]: pct(A.impactTo.y) }} />
        {/* 검은 인영 (3D view / alley) — never attacks, no HP bar, no combat UI */}
        <div className={`u3f9-figure-box ${spec.figure ? `is-${spec.figure}` : ""} ${spec.alley ? "is-alley" : ""}`} data-testid="u3f9-figure" data-state={spec.figure ?? "none"}>
          <div className="u3f9-figure-glow" />
          <img className="u3f9-figure" src={UNIT3_FLOOR9_FIGURE} alt="" draggable={false} decoding="async" />
          {(spec.figure === "distort" || spec.figure === "fade") && (
            <GridSprite className="u3f9-dark-energy" src={DARK_ENERGY_SHEET} cols={4} rows={3} frames={12} fps={10} frameW={40} frameH={32} scale={4} loop />
          )}
          <span className={`u3f9-wisp ${spec.wisp ? "is-shown" : ""}`} />
        </div>
        {(Object.keys(UNIT3_FLOOR9_MAPS) as MapId[]).map((id) => (
          <div key={id} className={`u3f9-map ${spec.map === id ? "is-current" : ""}`} data-testid={`u3f9-map-${id}`}>
            <img src={UNIT3_FLOOR9_MAPS[id]} alt="" draggable={false} decoding="async" />
          </div>
        ))}
      </div>
      <div className={`u3f5-voice-dim ${spec.faintVoice ? "is-shown" : ""}`} data-testid="u3f9-faint-voice-dim" />
      <p className={`u3f5-faint-voice ${spec.faintVoice ? "is-shown" : ""}`} data-testid="u3f9-faint-voice">{spec.faintVoice ?? ""}</p>
      <div className={`u3f9-edges is-level-${spec.edges ?? 0}`} data-testid="u3f9-edges" />
      <p className={`u3f9-center is-${spec.center?.tone ?? "none"} ${spec.center ? "is-shown" : ""}`} key={spec.center?.text ?? "none"} data-testid="u3f9-center">{spec.center?.text ?? ""}</p>
      <svg className="u3f8-svg-defs" width="0" height="0" aria-hidden="true" focusable="false">
        <filter id="u3f9-distort" x="-20%" y="-10%" width="140%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.018 0.05" numOctaves="2" seed="11" result="noise">
            <animate attributeName="baseFrequency" dur="3.2s" values="0.018 0.05;0.024 0.07;0.018 0.05" repeatCount="indefinite" />
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="8" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <Unit3Floor4Caption text={spec.caption ?? null} holdMs={3200} />
    </div>
  );
}
