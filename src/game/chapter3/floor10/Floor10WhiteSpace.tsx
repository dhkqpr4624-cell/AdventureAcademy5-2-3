import { useMemo } from "react";
import { FLOOR10_FLASHBACKS, FLOOR10_STANDINGS, partyStandingSrc } from "./floor10Assets";
import { Person, stageStanding } from "./Floor10Parts";
import type { AllyId } from "./floor10Battle";
import { PagedSprite } from "./PagedSprite";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";

/**
 * Phase 11 · the white space (code-made: white background + a faint floor line). The six companions stand with
 * vertical-flip reflections (low alpha, fading to the bottom); the souls are Silent_Shadow_Bright_Standing
 * (speaker "정체 불명의 영혼"): three first, then many; the boss silhouette flashes; 소망의 빛 adds blue light
 * shafts / particles / glow on the souls (effect layers only — no global bloom over the UI) and the flashbacks.
 */
export type WhiteSpaceView = { shown: boolean; souls: 0 | 3; choice: boolean; swallowed: boolean; many: boolean; flash: number; hopeLight: boolean };
export const WHITE_SPACE_INITIAL: WhiteSpaceView = { shown: false, souls: 0, choice: false, swallowed: false, many: false, flash: 0, hopeLight: false };

const FLOOR_Y = 760;
const PARTY: { ally: AllyId; x: number }[] = [
  { ally: "theo", x: 300 }, { ally: "aron", x: 450 }, { ally: "kapp", x: 600 }, { ally: "deneb", x: 750 }, { ally: "kaiden", x: 900 }, { ally: "luna", x: 1050 },
];
const SOULS3 = [1350, 1520, 1690];

export function Floor10WhiteSpace({ view, choiceText, onChoice }: { view: WhiteSpaceView; choiceText: string; onChoice: () => void }) {
  // many souls: a fixed crowd spread over the back (deterministic)
  const crowd = useMemo(() => Array.from({ length: 34 }, (_, i) => {
    const row = i % 3;
    return { x: 120 + ((i * 173) % 1700), feet: FLOOR_Y - 140 - row * 70, h: 170 - row * 30, delay: (i * 97) % 1400 };
  }), []);
  const soul = FLOOR10_STANDINGS.soul;
  return (
    <div className={`u3f10-white ${view.hopeLight ? "is-hope" : ""}`} data-testid="u3f10-white">
      <div className="u3f10-white-floor" style={{ top: FLOOR_Y }} />
      {view.many && <div className="u3f10-white-crowd">
        {crowd.map((c, i) => <Person key={i} standing={soul} x={c.x} feetY={c.feet} visibleH={c.h} className="u3f10-soul is-crowd" style={{ animationDelay: `${c.delay}ms` }} />)}
      </div>}
      {PARTY.map(({ ally, x }) => {
        const st = partyStandingSrc(ally, "R");
        const standing = stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head);
        return (
          <div key={ally} className="u3f10-white-member">
            <Person standing={standing} flip={st.flip} x={x} feetY={FLOOR_Y} visibleH={ally === "deneb" ? 268 : 250} />
            <Person standing={standing} flip={st.flip} x={x} feetY={FLOOR_Y} visibleH={ally === "deneb" ? 268 : 250} className="u3f10-reflection" />
          </div>
        );
      })}
      {view.souls === 3 && SOULS3.map((x, i) => (
        <div key={x} className={`u3f10-white-member ${view.swallowed ? "is-swallowed" : ""}`} style={{ transitionDelay: `${i * 180}ms` }}>
          <Person standing={soul} x={x} feetY={FLOOR_Y} visibleH={262} flip className="u3f10-soul" />
          <Person standing={soul} x={x} feetY={FLOOR_Y} visibleH={262} flip className="u3f10-soul u3f10-reflection" />
        </div>
      ))}
      {view.flash > 0 && <div className="u3f10-silhouette" key={view.flash} aria-hidden="true">
        <PagedSprite sheet={FLOOR10_SHEETS["boss/clawed-idle"]} scale={2.4} holdFrame={0} className="u3f10-abs" style={{ left: 960 - 355 * 2.4, top: 330 - 196.5 * 2.4 }} />
      </div>}
      {view.hopeLight && <div className="u3f10-hope-light">
        <div className="u3f10-shafts" />
        <div className="u3f10-motes" />
        <div className="u3f10-flashbacks">
          {[FLOOR10_FLASHBACKS.sharing, FLOOR10_FLASHBACKS.classroom, FLOOR10_FLASHBACKS.familyName].map((src, i) => (
            <img key={src} src={src} alt="" style={{ animationDelay: `${i * 1.6}s` }} />
          ))}
        </div>
      </div>}
      {view.choice && (
        <div className="u3f10-white-choice">
          <button type="button" data-testid="u3f10-white-choice" onClick={onChoice}>{choiceText}</button>
        </div>
      )}
    </div>
  );
}
