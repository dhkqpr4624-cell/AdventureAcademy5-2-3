import { useMemo } from "react";
import { FLOOR10_STANDINGS, partyStandingSrc } from "./floor10Assets";
import { Person, stageStanding } from "./Floor10Parts";
import type { AllyId } from "./floor10Battle";
import { PagedSprite } from "./PagedSprite";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";
import { GridSprite } from "../eventMap/GridSprite";
import { CHAPTER3_ASSETS } from "../../../data/chapter3/chapter3Assets";

/**
 * Phase 11 (hotfix 1: the script's staging) · the white space — a code-made white room with a faint floor line.
 * The six companions (standing PNGs, facing the souls) and every soul (Silent_Shadow_Bright_Standing; speaker
 * 「정체 불명의 영혼」) have a weak mirror reflection (flipped, low alpha, fading downward). The camera moves along a
 * world wider than the screen: soul 1 → soul 2 → soul 3, then zooms out over the many souls (near = sharp, far =
 * small and faint, irregular), then frames the party with the three souls. The speaking soul is a little brighter.
 * The player is never shown.
 */
export type WhiteSpaceView = {
  shown: boolean;
  /** souls that have appeared (1–3) */
  souls: 0 | 1 | 2 | 3;
  /** the soul that is speaking (brighter) */
  speaking: 0 | 1 | 2 | null;
  /** camera: 0 soul 1 · 1 soul 2 · 2 soul 3 · 3 wide (many) · 4 party + the three souls */
  camX: 0 | 1 | 2 | 3 | 4;
  /** hotfix 2: how many of the crowd's groups have faded in (0 = none) */
  manyGroups: number;
  /** hotfix 2: the companions are shown (2 s after the map) */
  party: boolean;
  /** hotfix 2: 「!」 over the six (sheet replays on change) */
  exclaim: number;
  flash: number;
  choice: boolean;
  /** black energy rises, the souls flicker */
  unstable: boolean;
  /** the companions reach out */
  reach: boolean;
};
export const WHITE_SPACE_INITIAL: WhiteSpaceView = { shown: false, souls: 0, speaking: null, camX: 0, manyGroups: 0, party: true, exclaim: 0, flash: 0, choice: false, unstable: false, reach: false };
const CROWD_GROUPS = 4;

const FLOOR_Y = 800;
const PARTY: { ally: AllyId; x: number }[] = [
  { ally: "theo", x: 260 }, { ally: "aron", x: 410 }, { ally: "kapp", x: 560 }, { ally: "deneb", x: 710 }, { ally: "kaiden", x: 860 }, { ally: "luna", x: 1010 },
];
/** the three souls along the world (x) */
export const WHITE_SOULS_X = [1330, 1960, 2590] as const;
const CAMERA: Record<WhiteSpaceView["camX"], { x: number; scale: number }> = {
  0: { x: 0, scale: 1 }, 1: { x: -630, scale: 1 }, 2: { x: -1260, scale: 1 }, 3: { x: 0, scale: 0.5 }, 4: { x: 0, scale: 0.66 },
};

export function Floor10WhiteSpace({ view, choiceText, onChoice }: { view: WhiteSpaceView; choiceText: string; onChoice: () => void }) {
  // the many souls: a fixed, irregular crowd over the whole world (deterministic), far ones small and faint
  const crowd = useMemo(() => {
    let seed = 41;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    return Array.from({ length: 46 }, (_, id) => {
      const depth = rnd();
      return { id, x: 80 + rnd() * 3700, feet: FLOOR_Y - 40 - depth * 260, h: 250 - depth * 150, alpha: 0.85 - depth * 0.55, blur: depth * 2.2, delay: Math.round(rnd() * 1400), group: 1 + Math.floor(rnd() * CROWD_GROUPS) };
    }).sort((a, b) => a.feet - b.feet);
  }, []);
  /*
   * hotfix 4: the crowd used to be keyed by its index in the FILTERED list. The list is sorted by depth, not by
   * group, so every new group was inserted between the souls already shown: React then handed their DOM nodes to
   * other souls (a shown soul jumped away / vanished, a new one sat at full opacity) and remounted the rest, whose
   * fade-in started again. Each soul now has its own stable key, its fade-in runs once on its own wrapper, and the
   * "unstable" flicker runs on an inner element so it can never replace (and later restart) the fade-in. The
   * blur sits on that inner element too, so the fading wrapper is a cheap compositor-only opacity animation.
   * The member list only changes when a group is added (memoised), not on other white-space updates.
   */
  const shownCrowd = useMemo(() => crowd.filter((c) => c.group <= view.manyGroups), [crowd, view.manyGroups]);
  const soul = FLOOR10_STANDINGS.soul;
  const cam = CAMERA[view.camX];
  return (
    <div className={`u3f10-white ${view.unstable ? "is-unstable" : ""}`} data-testid="u3f10-white" data-cam={view.camX}>
      <div className="u3f10-white-world" style={{ transform: `translateX(${cam.x * cam.scale}px) scale(${cam.scale})` }}>
        <div className="u3f10-white-floor" style={{ top: FLOOR_Y }} />
        {view.manyGroups > 0 && <div className="u3f10-white-crowd">
          {shownCrowd.map((c) => (
            <div key={`crowd-${c.id}`} className="u3f10-white-member is-crowd" data-crowd={c.id} style={{ animationDelay: `${c.delay}ms`, ["--a" as string]: c.alpha }}>
              <div className="u3f10-crowd-body" style={{ filter: c.blur > 0.4 ? `blur(${c.blur.toFixed(1)}px)` : undefined }}>
                <Person standing={soul} x={c.x} feetY={c.feet} visibleH={c.h} className="u3f10-soul" />
                <Person standing={soul} x={c.x} feetY={c.feet} visibleH={c.h} className="u3f10-soul u3f10-reflection" />
              </div>
            </div>
          ))}
        </div>}
        {PARTY.map(({ ally, x }) => {
          const st = partyStandingSrc(ally, "R");
          const standing = stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head);
          const h = ally === "deneb" ? 268 : 250;
          return (
            <div key={ally} className={`u3f10-white-member is-party ${view.reach ? "is-reaching" : ""} ${view.party ? "is-shown" : "is-waiting"}`}>
              <Person standing={standing} flip={st.flip} x={x} feetY={FLOOR_Y} visibleH={h} />
              <Person standing={standing} flip={st.flip} x={x} feetY={FLOOR_Y} visibleH={h} className="u3f10-reflection" />
              {view.exclaim > 0 && (
                <GridSprite key={`ex-${view.exclaim}`} src={CHAPTER3_ASSETS.vfx.exclamationSheet} cols={12} rows={1} frames={12} fps={7} frameW={60} frameH={60} scale={1.2}
                  loop={false} className="u3f10-exclaim" style={{ left: x - 36, top: FLOOR_Y - h - 86 }} />
              )}
            </div>
          );
        })}
        {WHITE_SOULS_X.slice(0, view.souls).map((x, i) => (
          <div key={x} className={`u3f10-white-member is-soul ${view.speaking === i ? "is-speaking" : ""}`}>
            <Person standing={soul} x={x} feetY={FLOOR_Y} visibleH={262} flip className="u3f10-soul" />
            <Person standing={soul} x={x} feetY={FLOOR_Y} visibleH={262} flip className="u3f10-soul u3f10-reflection" />
          </div>
        ))}
      </div>
      {view.flash > 0 && <div className="u3f10-silhouette" key={view.flash} aria-hidden="true">
        <PagedSprite sheet={FLOOR10_SHEETS["boss/clawed-idle"]} scale={2.4} holdFrame={0} className="u3f10-abs" style={{ left: 960 - 355 * 2.4, top: 330 - 196.5 * 2.4 }} />
      </div>}
      {view.choice && (
        <div className="u3f10-white-choice">
          <button type="button" className="u3f10-white-choice-button" data-testid="u3f10-white-choice" onClick={onChoice}>{choiceText}</button>
        </div>
      )}
    </div>
  );
}
