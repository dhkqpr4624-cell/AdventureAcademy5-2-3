import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StoryPlayer } from "../../story/StoryPlayer";
import type { BgmTrackId } from "../../audioBgm";
import type { Chapter3SfxHandle } from "../../audio/chapter3ProceduralSfx";
import type { StorySequence } from "../../../types/story";
import {
  UNIT3_FLOOR10_CREDITS, UNIT3_FLOOR10_CREDIT_BUBBLES, UNIT3_FLOOR10_EPILOGUE, UNIT3_FLOOR10_EPILOGUE_WORLD, UNIT3_FLOOR10_RISING_NAMES,
  UNIT3_FLOOR10_SOUL_NAMES, UNIT3_FLOOR10_TEXTS, unit3Floor10Segment, type Floor10Bubble, type Floor10CreditItem, type Floor10EpilogueLine, type Unit3Floor10SegmentKey,
} from "../../../data/chapter3/floor10Stories";
import { FLOOR10_BRIGHT_SKY, FLOOR10_CREDIT_ILLUSTRATIONS, FLOOR10_MAPS, FLOOR10_STANDINGS, partyStandingSrc, type Floor10SfxId } from "./floor10Assets";
import { BossFigure, MapImg, Person, stageStanding } from "./Floor10Parts";
import type { AllyId, Floor10Ending as Ending } from "./floor10Battle";
import { FLOOR10_SHEETS } from "./floor10Sheets.generated";
import { PagedSprite } from "./PagedSprite";
import { CHAPTER3_ASSETS } from "../../../data/chapter3/chapter3Assets";

/**
 * Phase 11 · after the final attack: ending (common part → the ending's own part) → credits → (D: special
 * epilogue) → the closing black screen 「주인공」 + the player's name → onDone (the App records the ending and
 * goes to the title). Every part has its own 「건너뛰기」; skipping never starts a sound / timer twice.
 *
 *  common   the boss dissolves (light + black fragments), a circle opens on the bright sky (the base camp's blue
 *           sky), the dark / cracks clear, back on the Final event map under the bright sky.
 *  B / C / D the souls overlap and become glowing names rising: 화연 · 정훈 · 해성 first, then many others.
 *  credits  each item fades in → holds → fades out (no scroll). A · B: Unit 3 story illustrations cross-fade
 *           behind centred credits on a dark layer. C · D: museum (화연) → classroom (정훈) → military school (해성)
 *           event maps, credits on the left, the people and their auto speech bubbles centre / right.
 *  D        epilogue (「원정이 끝난 뒤, 몇 달 후」 once): 지휘관 책상 → 회의가 없는 날 → 출발 날짜만 정한 여행,
 *           then the world subtitles one line per click with a bobbing ▼.
 */
type Part = "dissolve" | "reveal" | "map" | "credits" | "epilogue" | "protagonist" | "done";
type CreditMap = "museum" | "classroom" | "military";
const CREDIT_MAPS: readonly CreditMap[] = ["museum", "classroom", "military"];
/** request: museum = 제작 / 지휘관 / 전투 및 보급 · classroom = 정찰 / 보급 및 전략 / 특별 출연① · military = 특별 출연② / ③ / 음악·효과음·음성 */
const CREDITS_PER_MAP = 3;
const CREDIT_TIMING = { fadeIn: 900, hold: 2600, fadeOut: 900 } as const;

class Cancelled extends Error {}

export function Floor10Ending({ ending, playerName, viewScale, sfx, bgm, onDone }: {
  ending: Ending; playerName: string; viewScale: number;
  sfx: (id: Floor10SfxId, options?: { loop?: boolean; level?: number; fadeInMs?: number }) => Chapter3SfxHandle;
  bgm: (id: BgmTrackId | null, fadeMs?: number, options?: { level?: number; fadeInMs?: number }) => void;
  onDone: () => void;
}) {
  const [part, setPart] = useState<Part>("dissolve");
  const [story, setStory] = useState<{ key: string; sequence: StorySequence } | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const [credit, setCredit] = useState<{ item: Floor10CreditItem | null; shown: boolean; index: number }>({ item: null, shown: false, index: -1 });
  const [illust, setIllust] = useState(0);
  const [creditMap, setCreditMap] = useState<CreditMap>("museum");
  const [bubble, setBubble] = useState<(Floor10Bubble & { key: number }) | null>(null);
  const [epi, setEpi] = useState<{ scene: "desk" | "cinema" | "trip"; caption: boolean; line: (Floor10EpilogueLine & { key: number }) | null; walking: boolean }>({ scene: "desk", caption: false, line: null, walking: false });
  const [world, setWorld] = useState<number>(-1);
  const [protagonist, setProtagonist] = useState(false);
  const token = useRef({ cancelled: false, timers: new Set<number>(), rejects: new Set<(e: Error) => void>() });
  const storyDone = useRef<(() => void) | null>(null);
  const clickNext = useRef<(() => void) | null>(null);
  const doneRef = useRef(false);
  const keyRef = useRef(1);
  const bossClock = useRef(performance.now());
  const high = ending !== "A";

  const run = useCallback((body: () => Promise<void>) => {
    const t = token.current;
    t.cancelled = true; t.timers.forEach((id) => window.clearTimeout(id)); t.rejects.forEach((r) => r(new Cancelled()));
    const next = { cancelled: false, timers: new Set<number>(), rejects: new Set<(e: Error) => void>() };
    token.current = next;
    storyDone.current = null; clickNext.current = null; setStory(null); setBubble(null);
    void body().catch((error) => { if (!(error instanceof Cancelled)) console.error(error); });
  }, []);
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    const t = token.current;
    if (t.cancelled) { reject(new Cancelled()); return; }
    const id = window.setTimeout(() => { t.timers.delete(id); t.rejects.delete(reject); if (t.cancelled) reject(new Cancelled()); else resolve(); }, ms);
    t.timers.add(id); t.rejects.add(reject);
  });
  const say = (key: Unit3Floor10SegmentKey) => new Promise<void>((resolve, reject) => {
    const sequence = unit3Floor10Segment(key);
    const t = token.current;
    if (t.cancelled) { reject(new Cancelled()); return; }
    if (!sequence) { resolve(); return; }
    t.rejects.add(reject);
    storyDone.current = () => { storyDone.current = null; t.rejects.delete(reject); setStory(null); if (t.cancelled) reject(new Cancelled()); else resolve(); };
    setStory({ key, sequence });
  });
  const click = () => new Promise<void>((resolve, reject) => {
    const t = token.current;
    if (t.cancelled) { reject(new Cancelled()); return; }
    t.rejects.add(reject);
    clickNext.current = () => { clickNext.current = null; t.rejects.delete(reject); resolve(); };
  });
  useEffect(() => () => { const t = token.current; t.cancelled = true; t.timers.forEach((id) => window.clearTimeout(id)); }, []);

  const finish = () => { if (doneRef.current) return; doneRef.current = true; onDone(); };

  /* ------------------------------------------------------------ parts */
  const playEnding = () => run(async () => {
    setPart("dissolve");
    sfx("bossDissolve");
    await wait(2600);
    setPart("reveal");
    await wait(2400);
    setPart("map");
    await wait(1200);
    await say("endingCommon");
    if (high) {
      // the souls overlap and become names of light: the three first, then many others
      sfx("nameRise");
      for (const name of UNIT3_FLOOR10_SOUL_NAMES) { setNames((list) => [...list, name]); await wait(900); }
      const others = UNIT3_FLOOR10_RISING_NAMES;
      for (let i = 0; i < others.length; i += 1) { setNames((list) => [...list, others[i]]); await wait(140); }
      await wait(1600);
      await say("endingNames");
    }
    await say(`ending${ending}` as Unit3Floor10SegmentKey);
    playCredits();
  });

  const showCredit = async (item: Floor10CreditItem, index: number) => {
    setCredit({ item, shown: false, index });
    await wait(40);
    setCredit({ item, shown: true, index });
    await wait(CREDIT_TIMING.fadeIn + CREDIT_TIMING.hold);
    setCredit({ item, shown: false, index });
    await wait(CREDIT_TIMING.fadeOut);
  };
  const playCredits = () => run(async () => {
    setPart("credits");
    bgm("unit3-ending-credit", 1500, { fadeInMs: 2500 });
    const items = UNIT3_FLOOR10_CREDITS;
    if (ending === "A" || ending === "B") {
      // Unit 3 story illustrations cross-fade under centred credits
      for (let i = 0; i < Math.max(items.length, 3); i += 1) {
        setIllust(i % FLOOR10_CREDIT_ILLUSTRATIONS.length);
        if (items[i]) await showCredit(items[i], i);
        else await wait(3200);
      }
    } else {
      for (let m = 0; m < CREDIT_MAPS.length; m += 1) {
        const map = CREDIT_MAPS[m];
        setCreditMap(map);
        await wait(900);
        const bubbles = UNIT3_FLOOR10_CREDIT_BUBBLES[map];
        let b = 0;
        const mapItems = items.slice(m * CREDITS_PER_MAP, m * CREDITS_PER_MAP + CREDITS_PER_MAP);
        for (let i = 0; i < Math.max(mapItems.length, 1); i += 1) {
          if (bubbles[b]) { setBubble({ ...bubbles[b], key: (keyRef.current += 1) }); b += 1; }
          if (mapItems[i]) await showCredit(mapItems[i], m * CREDITS_PER_MAP + i);
          else await wait(3000);
        }
        while (bubbles[b]) { setBubble({ ...bubbles[b], key: (keyRef.current += 1) }); b += 1; await wait(2600); }
        setBubble(null);
      }
      // any credit item beyond the three maps follows on the last map
      for (let i = CREDIT_MAPS.length * CREDITS_PER_MAP; i < items.length; i += 1) await showCredit(items[i], i);
    }
    setCredit({ item: null, shown: false, index: -1 });
    if (ending === "D") playEpilogue();
    else playProtagonist();
  });

  const playEpilogue = () => run(async () => {
    setPart("epilogue");
    bgm("unit3-epilogue", 1500, { fadeInMs: 2000 });
    setEpi({ scene: "desk", caption: true, line: null, walking: false });
    await wait(3000);
    setEpi((e) => ({ ...e, caption: false }));
    await wait(900);
    for (const scene of ["desk", "cinema", "trip"] as const) {
      setEpi((e) => ({ ...e, scene, line: null, walking: true }));
      await wait(2200);
      setEpi((e) => ({ ...e, walking: false }));
      for (const line of UNIT3_FLOOR10_EPILOGUE[scene]) {
        setEpi((e) => ({ ...e, line: { ...line, key: (keyRef.current += 1) } }));
        await wait(Math.max(2200, 900 + line.text.length * 85));
      }
      setEpi((e) => ({ ...e, line: null }));
      await wait(800);
    }
    // the closing world subtitles: one more line per click, ▼ under the last one
    for (let i = 0; i < UNIT3_FLOOR10_EPILOGUE_WORLD.length; i += 1) {
      setWorld(i);
      await click();
    }
    playProtagonist();
  });

  const playProtagonist = () => run(async () => {
    setPart("protagonist");
    setProtagonist(false);
    await wait(700);
    setProtagonist(true);
    await wait(4200);
    setProtagonist(false);
    await wait(1400);
    setPart("done");
    finish();
  });

  useEffect(() => { playEnding(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const skip = () => {
    if (part === "dissolve" || part === "reveal" || part === "map") playCredits();
    else if (part === "credits") { if (ending === "D") playEpilogue(); else playProtagonist(); }
    else if (part === "epilogue") playProtagonist();
    else finish();
  };

  /* ------------------------------------------------------------ render */
  const final = FLOOR10_MAPS.final;
  const party = useMemo(() => (["deneb", "kaiden", "kapp", "luna", "aron", "theo"] as AllyId[]).map((ally, i) => {
    const st = partyStandingSrc(ally, "R");
    return { ally, x: 1180 - i * 150, standing: stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head), flip: st.flip };
  }), []);
  return (
    <div className="u3f10-ending" data-testid="u3f10-ending-scene" data-part={part} data-ending={ending}>
      <div className="u3f10-stage" style={{ transform: `scale(${viewScale})` }}>
      {(part === "dissolve" || part === "reveal") && (
        <div className="u3f10-field u3f10-ending-field">
          <MapImg layer={FLOOR10_MAPS.bossfield.sky} />
          <div className={`u3f10-sky-open ${part === "reveal" ? "is-open" : ""}`}><img src={FLOOR10_BRIGHT_SKY} alt="" /></div>
          <MapImg layer={FLOOR10_MAPS.bossfield.far} className={part === "reveal" ? "is-cleared" : ""} />
          <div className="u3f10-dissolve"><BossFigure look="clawed" place={{ eyeX: 960, eyeY: 330, scale: 1.6 }} clock={bossClock.current} armSweep={null} /></div>
          <div className="u3f10-fragments" />
          <MapImg layer={FLOOR10_MAPS.bossfield.mid} className={part === "reveal" ? "is-cleared" : ""} />
          <MapImg layer={FLOOR10_MAPS.bossfield.ground} className={part === "reveal" ? "is-cleared" : ""} />
        </div>
      )}
      {(part === "map") && (
        <div className="u3f10-encounter is-bright">
          <img data-cap="img" className="u3f10-layer u3f10-bright-sky" src={FLOOR10_BRIGHT_SKY} alt="" />
          <MapImg layer={final.far} className="is-cleared" />
          <MapImg layer={final.mid} className="is-cleared" />
          <MapImg layer={final.ground} className="is-cleared" />
          <MapImg layer={final.foreground} className="is-cleared" />
          {party.map((p) => <Person key={p.ally} standing={p.standing} flip={p.flip} x={p.x} feetY={final.feetY} visibleH={p.ally === "deneb" ? 250 : 236} />)}
          {high && <div className="u3f10-names">{names.map((name, i) => <span key={`${name}-${i}`} className={i < 3 ? "is-soul" : ""} style={{ left: `${12 + ((i * 37) % 76)}%`, animationDelay: `${(i % 5) * 0.12}s` }}>{name}</span>)}</div>}
        </div>
      )}
      {part === "credits" && (ending === "A" || ending === "B") && (
        <div className="u3f10-credits is-illust">
          {FLOOR10_CREDIT_ILLUSTRATIONS.map((src, i) => <img key={src} src={src} alt="" className={i === illust ? "is-on" : ""} />)}
          <div className="u3f10-credits-dark" />
        </div>
      )}
      {part === "credits" && (ending === "C" || ending === "D") && <CreditMapScene map={creditMap} bubble={bubble} />}
      {part === "credits" && credit.item && (
        <div className={`u3f10-credit ${ending === "C" || ending === "D" ? "is-left" : "is-center"} ${credit.shown ? "is-shown" : ""}`}
          style={{ transitionDuration: `${credit.shown ? CREDIT_TIMING.fadeIn : CREDIT_TIMING.fadeOut}ms` }} data-testid="u3f10-credit">
          <small>{credit.item.role}</small>
          {credit.item.names.map((name) => <strong key={name}>{name}</strong>)}
        </div>
      )}
      {part === "epilogue" && <EpilogueScene scene={epi.scene} line={epi.line} walking={epi.walking} caption={epi.caption}
        world={world} onWorldClick={() => clickNext.current?.()} />}
      {part === "protagonist" && (
        <div className="u3f10-protagonist" data-testid="u3f10-protagonist">
          <div className={protagonist ? "is-shown" : ""}>
            <small>{UNIT3_FLOOR10_TEXTS.protagonist}</small>
            <strong>{playerName}</strong>
          </div>
        </div>
      )}
      </div>
      {story && (
        <div className="u3em-dialogue u4-dialogue is-top u3f10-story">
          <StoryPlayer key={story.key} sequence={story.sequence} playerName={playerName} presentationMode="baseCampOverlay" onNavigate={() => undefined} onComplete={() => storyDone.current?.()} />
        </div>
      )}
      {part !== "done" && part !== "protagonist" && <button type="button" className="story-dialogue-skip-button u3f10-skip" data-testid="u3f10-ending-skip" onClick={skip}>건너뛰기</button>}
    </div>
  );
}

/* ------------------------------------------------------------------ C / D credit maps */
const CREDIT_CAST: Record<CreditMap, { lead: keyof typeof FLOOR10_STANDINGS; extra: keyof typeof FLOOR10_STANDINGS; leadKey: Floor10Bubble["who"]; extraKey: Floor10Bubble["who"] }> = {
  museum: { lead: "hwayeon", extra: "museumVisitor", leadKey: "hwayeon", extraKey: "visitor" },
  classroom: { lead: "jeonghun", extra: "student", leadKey: "jeonghun", extraKey: "student" },
  military: { lead: "haeseong", extra: "cadet", leadKey: "haeseong", extraKey: "cadet" },
};
function CreditMapScene({ map, bubble }: { map: CreditMap; bubble: (Floor10Bubble & { key: number }) | null }) {
  const cast = CREDIT_CAST[map];
  const maps = FLOOR10_MAPS;
  const layers = map === "museum" ? [maps.museum.background, maps.museum.ground]
    : map === "classroom" ? [maps.school.background, maps.school.ground, maps.school.foreground]
      : [maps.military.sky, maps.military.background, maps.military.ground, maps.military.foreground];
  const feetY = 905;
  const leadX = 1180; const extraX = 1540;
  return (
    <div className="u3f10-credit-map" key={map} data-map={map}>
      {map === "museum" && <img className="u3f10-layer u3f10-bright-sky" src={CHAPTER3_ASSETS.sky} alt="" />}
      {layers.map((l) => <MapImg key={l.src} layer={l} />)}
      <Person standing={FLOOR10_STANDINGS[cast.lead]} x={leadX} feetY={feetY} visibleH={340} />
      <Person standing={FLOOR10_STANDINGS[cast.extra]} x={extraX} feetY={feetY} visibleH={map === "classroom" ? 250 : 310} flip />
      {bubble && <div className="u3f10-bubble" key={bubble.key} style={{ left: bubble.who === cast.leadKey ? leadX : extraX }}>{bubble.text}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------ D epilogue */
/** desk = the commander's office (Office_* — the supplied foreground has the desk, files and the 「지휘관 카프」 plate);
 *  cinema = Epilogue_Cinema_*; trip = Epilogue_HQ_* (the academy gate). */
const EPI_CAST = {
  // the office background is a 1920 × 1080 screen; its 2172 × 724 ground / foreground are fitted to the screen width
  // (bottom-aligned), so the desk sits in the room. 카프 stands behind the desk, 아론 walks in from the right.
  desk: { feetY: 960, fitWidth: true, layers: () => [FLOOR10_MAPS.office.background, FLOOR10_MAPS.office.ground], front: () => FLOOR10_MAPS.office.foreground,
    people: [{ who: "kapp" as const, standing: () => FLOOR10_STANDINGS.kappCommander, x: 900, h: 380 }, { who: "aron" as const, standing: () => FLOOR10_STANDINGS.aronDocuments, x: 1320, h: 370, from: 2100 }], peopleInFront: true },
  cinema: { feetY: 985, fitWidth: false, peopleInFront: false, layers: () => [FLOOR10_MAPS.cinema.sky, FLOOR10_MAPS.cinema.background, FLOOR10_MAPS.cinema.ground], front: () => FLOOR10_MAPS.cinema.foreground,
    people: [{ who: "theo" as const, standing: null, x: 820, h: 300, from: -300 }, { who: "luna" as const, standing: null, x: 1010, h: 300, from: -480 }] },
  trip: { feetY: 990, fitWidth: false, peopleInFront: false, layers: () => [FLOOR10_MAPS.epilogueHq.sky, FLOOR10_MAPS.epilogueHq.background, FLOOR10_MAPS.epilogueHq.ground], front: () => FLOOR10_MAPS.epilogueHq.foreground,
    people: [{ who: "deneb" as const, standing: () => FLOOR10_STANDINGS.denebTravel, x: 860, h: 360, from: -260 }, { who: "kaiden" as const, standing: () => FLOOR10_STANDINGS.kaidenTravel, x: 1100, h: 380, from: -480 }] },
} as const;
function EpilogueScene({ scene, line, walking, caption, world, onWorldClick }: {
  scene: "desk" | "cinema" | "trip"; line: (Floor10EpilogueLine & { key: number }) | null; walking: boolean; caption: boolean; world: number; onWorldClick: () => void;
}) {
  const spec = EPI_CAST[scene];
  const feetY = spec.feetY;
  const front = spec.front();
  return (
    <div className="u3f10-epilogue" data-scene={scene} onClick={world >= 0 ? onWorldClick : undefined}>
      {spec.layers().map((l) => <MapImg key={l.src} layer={l} fitWidth={spec.fitWidth && l.w !== 1920} />)}
      {front && spec.peopleInFront && <MapImg layer={front} fitWidth={spec.fitWidth} />}
      {spec.people.map((p) => {
        const st = p.standing ? p.standing() : (() => { const s = partyStandingSrc(p.who as AllyId, "R"); return { ...stageStanding(s.src, s.frameW, s.frameH, s.foot, s.cx, s.head), flip: s.flip }; })();
        const x = walking && "from" in p ? p.x : p.x;
        return <Person key={p.who} standing={st} x={x} feetY={feetY} visibleH={p.h} walking={walking && "from" in p}
          flip={"flip" in st ? Boolean((st as { flip?: boolean }).flip) : false}
          className={walking && "from" in p ? "is-entering" : ""} style={{ ["--enter-from" as string]: `${("from" in p ? p.from : p.x) - p.x}px` }} />;
      })}
      {front && !spec.peopleInFront && <MapImg layer={front} fitWidth={spec.fitWidth} />}
      {line && <div className="u3f10-bubble is-epilogue" key={line.key} style={{ left: spec.people.find((p) => p.who === line.who)?.x ?? 960 }}>{line.text}</div>}
      {caption && <div className="u3f10-epilogue-caption">{UNIT3_FLOOR10_TEXTS.epilogueCaption}</div>}
      {world >= 0 && (
        <div className="u3f10-world" data-testid="u3f10-world">
          {UNIT3_FLOOR10_EPILOGUE_WORLD.slice(0, world + 1).map((text, i) => <p key={i}>{text}</p>)}
          <span className="u3f10-world-next" aria-hidden="true">▼</span>
        </div>
      )}
    </div>
  );
}

export { FLOOR10_SHEETS, PagedSprite };
