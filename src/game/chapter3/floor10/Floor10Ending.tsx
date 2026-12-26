import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { StoryPlayer } from "../../story/StoryPlayer";
import type { BgmTrackId } from "../../audioBgm";
import { playStaticNoise, startWarpCharge, type Chapter3SfxHandle, type WarpHandle } from "../../audio/chapter3ProceduralSfx";
import type { StorySequence } from "../../../types/story";
import {
  UNIT3_FLOOR10_CREDITS, UNIT3_FLOOR10_CREDIT_BUBBLES, UNIT3_FLOOR10_CREDIT_MAP_ITEMS, UNIT3_FLOOR10_EPILOGUE_WORLD, UNIT3_FLOOR10_RISING_NAMES,
  UNIT3_FLOOR10_SOUL_NAMES, UNIT3_FLOOR10_TEXTS, unit3Floor10Segment, type Floor10Bubble, type Floor10CreditItem, type Unit3Floor10SegmentKey,
} from "../../../data/chapter3/floor10Stories";
import { FLOOR10_BRIGHT_SKY, FLOOR10_CREDIT_ILLUSTRATIONS, FLOOR10_MAPS, FLOOR10_STANDINGS, partyStandingSrc, type Floor10SfxId, type Floor10Standing } from "./floor10Assets";
import { BossFigure, MapImg, Person, stageStanding } from "./Floor10Parts";
import type { AllyId, Floor10Ending as Ending } from "./floor10Battle";
import { FLOOR10_ENDING_LAYOUT as L, type CreditExtra } from "./floor10EndingLayout";
import { FLOOR10_TIMING } from "./floor10Config";
import { FLOOR10_FIELD } from "./floor10Layout";
import { MagicCircle } from "../Chapter3IntroStage";
import { GridSprite } from "../eventMap/GridSprite";
import { CHAPTER3_ASSETS } from "../../../data/chapter3/chapter3Assets";

/**
 * Phase 11 (hotfix 1: the script's staging) · after the final attack.
 *
 *  common  the field under blue light → the boss dissolves into light and black pieces → a circle of blue sky
 *          (the base camp's sky) opens from the centre until the last piece is gone, light falls, the cracks clear →
 *          silence → the Final event map under the blue sky: endCommon1–3.
 *  A       endA1–2 → silence → radio noise → ! over the six → 본부 연구원 (ending BGM after 「이에 보고드립니다.」) →
 *          teleport circles + pillars on everyone → the farewell (3-option choice) → teleport → light → credits.
 *  B C D   the sky turns white, the souls stand on both sides → ! → endB1 → ending BGM → endB2 → the souls vanish
 *          one by one as rising names (화연 · 정훈 · 해성, then many) → endB3 → the sky returns → the A part from the
 *          radio noise (no BGM restart) → credits.
 *  credits title (어드벤처 아카데미 / 잊고 싶지 않은 것들) → items fade in 0.8 / hold (per item) / fade out 0.8 / gap 0.3.
 *          A · B: story illustrations cross-fade on their own clock under a dark layer, credits centred.
 *          C · D: museum (화연 + visitors) → classroom (정훈 + students) → military school (해성 + cadets), credits on
 *          the left, each map waits for its own bubbles. Last: 「주인공」 + the player's name.
 *  D       「원정이 끝난 뒤, 몇 달 후」 → office → cinema → HQ front → the world subtitles (one per click, ▼) → title.
 *  Skip (hotfix 3, one section at a time; the ending is still recorded by the closing screen → finish):
 *          boss disappearance (common) → the ending story · ending story (map) → the credits · credits: NOT skippable
 *          (no button) · D epilogue 1 → 2 → 3 → the world subtitles (click-anywhere, no button) → thanks → title.
 */
type Part = "common" | "map" | "credits" | "epilogue" | "thanks" | "done";
type CommonStage = "field" | "dissolve" | "sky" | "clear";
type CreditMap = "museum" | "classroom" | "military";
type Facing = "L" | "R" | "F";
type ActorState = { x: number; facing: Facing; walking: boolean; ms: number; hidden?: boolean; placing?: boolean };
type EpiScene = "caption" | "office" | "cinema" | "hq" | "world";
type Cam = { zoom: number; x: number; y: number; ms: number };
const WIDE: Cam = { zoom: 1, x: 960, y: 540, ms: 0 };
const PARTY_ORDER: AllyId[] = ["deneb", "kaiden", "kapp", "luna", "aron", "theo"];
const CREDIT_MAPS: readonly CreditMap[] = ["museum", "classroom", "military"];

class Cancelled extends Error {}

export function Floor10Ending({ ending, playerName, viewScale, sfx, bgm, onDone, startAt = "common" }: {
  ending: Ending; playerName: string; viewScale: number;
  /** hotfix 3 · "story": the boss-defeat skip enters straight at the ending story (the disappearance is skipped);
   *  "epilogue": Debug only (특별 에필로그 확인) — the credits can no longer be skipped to reach it */
  startAt?: "common" | "story" | "epilogue";
  sfx: (id: Floor10SfxId, options?: { loop?: boolean; level?: number; fadeInMs?: number }) => Chapter3SfxHandle;
  bgm: (id: BgmTrackId | null, fadeMs?: number, options?: { level?: number; fadeInMs?: number }) => void;
  onDone: () => void;
}) {
  const [part, setPart] = useState<Part>("common");
  const [common, setCommon] = useState<CommonStage>("field");
  const [curtain, setCurtain] = useState({ value: 0, ms: 0 });
  const [white, setWhite] = useState({ value: 0, ms: 0 });
  const [story, setStory] = useState<{ key: string; sequence: StorySequence } | null>(null);
  const [map, setMap] = useState({ whiteSky: false, souls: 0, gone: [] as number[], removed: [] as number[], partyShown: true, exclaim: 0, exclaimOn: false, warp: 0 as 0 | 1 | 2, names: [] as { name: string; x: number; key: number }[] });
  const [credit, setCredit] = useState<{ item: Floor10CreditItem | null; shown: boolean }>({ item: null, shown: false });
  const [title, setTitle] = useState({ on: false, shown: false });
  const [protagonist, setProtagonist] = useState({ on: false, shown: false });
  const [illust, setIllust] = useState(0);
  const [creditMap, setCreditMap] = useState<CreditMap | null>(null);
  const [bubble, setBubble] = useState<(Floor10Bubble & { key: number }) | null>(null);
  const [epi, setEpi] = useState<{ scene: EpiScene; cam: Cam; actors: Record<string, ActorState>; ticket: "none" | "theo" | "moving" | "luna" }>({ scene: "caption", cam: WIDE, actors: {}, ticket: "none" });
  const epiRef = useRef(epi);
  epiRef.current = epi;
  const [caption, setCaption] = useState(false);
  const [world, setWorld] = useState(-1);
  const [thanksOn, setThanksOn] = useState(false);
  const thanksShown = useRef(false);
  const clickReadyAt = useRef(0);
  const token = useRef({ cancelled: false, timers: new Set<number>(), intervals: new Set<number>(), rejects: new Set<(e: Error) => void>() });
  const storyDone = useRef<(() => void) | null>(null);
  const clickNext = useRef<(() => void) | null>(null);
  const doneRef = useRef(false);
  const keyRef = useRef(1);
  const bossClock = useRef(performance.now());
  const sounds = useRef(new Set<Chapter3SfxHandle>());
  const warpRef = useRef<WarpHandle | null>(null);
  const partRef = useRef<Part>("common");
  /** hotfix 3 · the epilogue section running (1 office · 2 cinema · 3 HQ · 4 world); a skip moves exactly one on */
  const epiSection = useRef<1 | 2 | 3 | 4>(1);
  const [epiSectionView, setEpiSectionView] = useState<1 | 2 | 3 | 4>(1);
  const skipLockUntil = useRef(0);
  partRef.current = part;
  const high = ending !== "A";
  const nextKey = () => (keyRef.current += 1);

  const stopSounds = (ms = 200) => { sounds.current.forEach((h) => h.stop(ms)); sounds.current.clear(); warpRef.current = null; };
  const track = <H extends Chapter3SfxHandle>(h: H): H => { sounds.current.add(h); return h; };
  const cancelAll = () => {
    const t = token.current;
    t.cancelled = true;
    t.timers.forEach((id) => window.clearTimeout(id));
    t.intervals.forEach((id) => window.clearInterval(id));
    t.rejects.forEach((r) => r(new Cancelled()));
  };
  const run = useCallback((body: () => Promise<void>) => {
    cancelAll();
    token.current = { cancelled: false, timers: new Set(), intervals: new Set(), rejects: new Set() };
    storyDone.current = null; clickNext.current = null; setStory(null); setBubble(null);
    void body().catch((error) => { if (!(error instanceof Cancelled)) console.error(error); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const wait = (ms: number) => new Promise<void>((resolve, reject) => {
    const t = token.current;
    if (t.cancelled) { reject(new Cancelled()); return; }
    const id = window.setTimeout(() => { t.timers.delete(id); t.rejects.delete(reject); if (t.cancelled) reject(new Cancelled()); else resolve(); }, ms);
    t.timers.add(id); t.rejects.add(reject);
  });
  const every = (ms: number, fn: () => void) => { const id = window.setInterval(fn, ms); token.current.intervals.add(id); return () => { window.clearInterval(id); token.current.intervals.delete(id); }; };
  const say = (key: Unit3Floor10SegmentKey) => new Promise<void>((resolve, reject) => {
    const sequence = unit3Floor10Segment(key);
    const t = token.current;
    if (t.cancelled) { reject(new Cancelled()); return; }
    if (!sequence) { resolve(); return; }
    t.rejects.add(reject);
    storyDone.current = () => { storyDone.current = null; t.rejects.delete(reject); setStory(null); if (t.cancelled) reject(new Cancelled()); else resolve(); };
    setStory({ key: `${key}-${nextKey()}`, sequence });
  });
  const click = () => new Promise<void>((resolve, reject) => {
    const t = token.current;
    if (t.cancelled) { reject(new Cancelled()); return; }
    t.rejects.add(reject);
    clickNext.current = () => { clickNext.current = null; t.rejects.delete(reject); resolve(); };
  });
  useEffect(() => () => { cancelAll(); stopSounds(150); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    cancelAll();
    stopSounds(200);
    setPart("done");
    onDone();
  };
  const fade = async (value: number, ms: number) => { setCurtain({ value, ms }); await wait(ms + 40); };
  const actor = (id: string, value: Partial<ActorState>) => setEpi((e) => ({ ...e, actors: { ...e.actors, [id]: { ...(e.actors[id] ?? { x: 0, facing: "F", walking: false, ms: 0 }), ...value } } }));
  /** walk: face the walking direction (directional sprite), move at a steady pace, stop and keep the facing */
  const walk = async (id: string, to: number, pxPerSec = 260, endFacing?: Facing) => {
    const from = epiRef.current.actors[id]?.x ?? to;
    const dir: Facing = to >= from ? "R" : "L";
    const ms = Math.max(300, (Math.abs(to - from) / pxPerSec) * 1000);
    actor(id, { facing: dir, walking: true, ms: 0 });
    await wait(30);
    actor(id, { x: to, ms });
    await wait(ms + 30);
    actor(id, { walking: false, facing: endFacing ?? dir });
  };

  /** walk keeping the front standing (travel outfits have no side view): the image moves with a walking bob */
  const walkFront = async (id: string, to: number, pxPerSec: number) => {
    const from = epiRef.current.actors[id]?.x ?? to;
    const ms = Math.max(300, (Math.abs(to - from) / pxPerSec) * 1000);
    actor(id, { facing: "F", walking: true, ms: 0 });
    await wait(30);
    actor(id, { x: to, ms });
    await wait(ms + 30);
    actor(id, { walking: false });
  };

  /* ============================================================ the ending */
  const playEnding = () => run(async () => {
    setPart("common"); setCommon("field");
    setWhite({ value: 0, ms: 0 });
    await wait(1600);
    setCommon("dissolve");
    sfx("bossDissolve");
    await wait(2600);
    setCommon("sky");
    // final release hotfix: no bright three-note chime (name-rise, 「또로롱」) after the boss dissolves — the
    // dissolve SFX, the animation and the BGM stay; the same file still plays in the later name scene

    await wait(3000);
    setCommon("clear");
    await wait(2400);
    await fade(1, 1200);
    playStory();
  });

  /** the ending story on the Final map (endCommon1–3, then A or B · C · D), then the credits */
  const playStory = () => run(async () => {
    setPart("map");
    setCurtain({ value: 1, ms: 0 });
    setWhite({ value: 0, ms: 0 });
    setMap({ whiteSky: false, souls: 0, gone: [], removed: [], partyShown: true, exclaim: 0, exclaimOn: false, warp: 0, names: [] });
    await wait(300);
    await fade(0, 1400);
    await say("endCommon1");
    await say("endCommon2");
    await say("endCommon3");
    if (!high) {
      await say("endA1");
      await say("endA2");
      await wait(1800);
      await headquarters(true);
    } else {
      // the sky turns white; the souls stand on both sides
      setMap((m) => ({ ...m, whiteSky: true }));
      await wait(2200);
      setMap((m) => ({ ...m, souls: 11 }));
      await wait(1600);
      await exclaim();
      await say("endB1");
      bgm("unit3-ending-credit", 600, { fadeInMs: 2500 });
      await say("endB2");
      // hotfix 2: one soul at a time FADES out (≈ 1.5 s) and its name appears as it goes, rising slowly; the three
      // named souls first, then the others one by one, then the many names (wider gaps than hotfix 1)
      const NM = FLOOR10_TIMING.names;
      const xs = [...L.finalMap.soulsLeft, ...L.finalMap.soulsRight];
      const order = [...L.finalMap.namedSouls, ...xs.map((_, i) => i).filter((i) => !(L.finalMap.namedSouls as readonly number[]).includes(i))];
      // hotfix 3: each soul fades to 0 and is then REMOVED (it can never come back); endB3 waits for all of them
      const fades: Promise<void>[] = [];
      const vanish = (index: number) => {
        setMap((m) => ({ ...m, gone: m.gone.includes(index) ? m.gone : [...m.gone, index] }));
        fades.push(wait(NM.soulFadeMs + 80).then(() => setMap((m) => ({ ...m, removed: m.removed.includes(index) ? m.removed : [...m.removed, index] }))).catch(() => undefined));
      };
      const addName = (name: string, x: number) => setMap((m) => ({ ...m, names: [...m.names, { name, x, key: nextKey() }] }));
      for (let i = 0; i < UNIT3_FLOOR10_SOUL_NAMES.length; i += 1) {
        const index = order[i];
        vanish(index);
        await wait(Math.round(NM.soulFadeMs * 0.45));
        addName(UNIT3_FLOOR10_SOUL_NAMES[i], xs[index]);
        sfx("nameRise", { level: 0.25 });
        await wait(NM.firstGapMs);
      }
      for (let i = 0; i < UNIT3_FLOOR10_RISING_NAMES.length; i += 1) {
        const soul = order[UNIT3_FLOOR10_SOUL_NAMES.length + i];
        if (soul !== undefined) vanish(soul);
        addName(UNIT3_FLOOR10_RISING_NAMES[i], soul !== undefined ? xs[soul] : 80 + ((i * 397) % 1760));
        await wait(Math.max(NM.gapMinMs, NM.gapStartMs - i * 20));
      }
      await wait(NM.riseMs * 0.6);
      await Promise.all(fades);
      setMap((m) => ({ ...m, removed: souls.map((_, i) => i) }));
      await say("endB3");
      setMap((m) => ({ ...m, whiteSky: false }));
      await wait(2400);
      setMap((m) => ({ ...m, names: [] }));
      await headquarters(false);
    }
    playCredits();
  });

  /** 「!」 once over the six heads (the sheet's 12 frames at 7 fps), then gone */
  const exclaim = async () => {
    setMap((m) => ({ ...m, exclaim: m.exclaim + 1, exclaimOn: true }));
    await wait(1800);
    setMap((m) => ({ ...m, exclaimOn: false }));
    await wait(150);
  };
  /** radio noise → ! → 본부 연구원 → teleport → the farewell → teleport out → light */
  const headquarters = async (startBgm: boolean) => {
    track(playStaticNoise(0.16, 1500));
    await wait(1200);
    await exclaim();
    await say("hq1");
    if (startBgm) bgm("unit3-ending-credit", 600, { fadeInMs: 2500 });
    await say("hq2");
    await say("hq3");
    // hotfix 2: every line done and the dialogue gone → the teleport SFX → the intro's circles + pillars → away
    await wait(400);
    warpRef.current = track(startWarpCharge(5200));
    setMap((m) => ({ ...m, warp: 1 }));
    await wait(2000);
    setMap((m) => ({ ...m, warp: 2 }));
    await wait(1600);
    warpRef.current?.distort();
    setWhite({ value: 1, ms: 900 });
    await wait(1000);
    setMap((m) => ({ ...m, partyShown: false, warp: 0 }));
    await wait(900);
    await fade(1, 1200);
    setWhite({ value: 0, ms: 0 });
  };

  /* ============================================================ credits */
  const showCredit = async (item: Floor10CreditItem) => {
    const C = L.credits;
    setCredit({ item, shown: false });
    await wait(40);
    setCredit({ item, shown: true });
    await wait(C.fadeIn + item.holdMs);
    setCredit({ item, shown: false });
    await wait(C.fadeOut);
    setCredit({ item: null, shown: false });
    await wait(C.gap);
  };
  const playBubbles = async (list: Floor10Bubble[]) => {
    const C = L.credits;
    await wait(700);
    for (const b of list) {
      setBubble({ ...b, key: nextKey() });
      await wait(C.bubbleBaseMs + b.text.length * C.bubblePerCharMs);
      setBubble(null);
      await wait(C.bubbleGap);
    }
  };
  const playCredits = () => run(async () => {
    const C = L.credits;
    setPart("credits");
    setCurtain({ value: 1, ms: 0 });
    setWhite({ value: 0, ms: 0 });
    bgm("unit3-ending-credit", 600, { fadeInMs: 2000 });
    // title
    setTitle({ on: true, shown: false });
    await fade(0, 600);
    setTitle({ on: true, shown: true });
    await wait(C.fadeIn + C.titleMs);
    setTitle({ on: true, shown: false });
    await wait(C.fadeOut + C.gap);
    setTitle({ on: false, shown: false });
    const items = UNIT3_FLOOR10_CREDITS;
    if (ending === "A" || ending === "B") {
      setIllust(0);
      const stop = every(C.illustEveryMs, () => setIllust((i) => (i + 1) % FLOOR10_CREDIT_ILLUSTRATIONS.length));
      for (const item of items) await showCredit(item);
      stop();
    } else {
      for (const m of CREDIT_MAPS) {
        await fade(1, 500);
        setCreditMap(m);
        await fade(0, 700);
        const mine = UNIT3_FLOOR10_CREDIT_MAP_ITEMS[m].map((id) => items.find((i) => i.id === id)).filter(Boolean) as Floor10CreditItem[];
        await Promise.all([(async () => { for (const item of mine) await showCredit(item); })(), playBubbles(UNIT3_FLOOR10_CREDIT_BUBBLES[m])]);
        setBubble(null);
      }
      await fade(1, 700);
      setCreditMap(null);
      setCurtain({ value: 0, ms: 0 });
    }
    // 주인공 + the player's name, nothing after
    setProtagonist({ on: true, shown: false });
    await wait(400);
    setProtagonist({ on: true, shown: true });
    await wait(C.fadeIn + C.protagonistMs);
    setProtagonist({ on: true, shown: false });
    await wait(C.fadeOut + 600);
    setProtagonist({ on: false, shown: false });
    if (ending === "D") playEpilogue();
    else await thanks();
  });

  /** hotfix 2 · the closing screen of every ending (black, centred, ≈ 10 s), then the title — shown once */
  const thanks = async () => {
    if (thanksShown.current) return;
    thanksShown.current = true;
    setPart("thanks");
    setCurtain({ value: 0, ms: 0 });
    bgm(null, 2400);
    setThanksOn(true);
    await wait(FLOOR10_TIMING.thanks.fadeMs + FLOOR10_TIMING.thanks.holdMs);
    setThanksOn(false);
    await wait(900);
    finish();
  };

  /* ============================================================ D: epilogue */
  const enterEpilogue = (n: 1 | 2 | 3 | 4) => {
    epiSection.current = n; setEpiSectionView(n);
    setPart("epilogue");
    setTitle({ on: false, shown: false }); setProtagonist({ on: false, shown: false }); setCredit({ item: null, shown: false }); setCreditMap(null);
    setCurtain({ value: 1, ms: 0 });
    setWhite({ value: 0, ms: 0 });
    // the same track is never restarted (bgm() keeps a playing epilogue theme)
    bgm("unit3-epilogue", 1200, { fadeInMs: 2000 });
  };
  /** hotfix 3 · each epilogue section is its own run (a skip cancels its timers / SFX and starts the next one) */
  const playEpilogue = (from: 1 | 2 | 3 | 4 = 1) => {
    if (from === 1) playEpiOffice();
    else if (from === 2) playEpiCinema();
    else if (from === 3) playEpiHq();
    else playEpiWorld();
  };
  const playEpiOffice = () => run(async () => {
    const E = L.epilogue;
    enterEpilogue(1);
    setEpi({ scene: "caption", cam: WIDE, actors: {}, ticket: "none" });
    await wait(500);
    setCaption(true);
    await wait(3400);
    setCaption(false);
    await wait(1000);

    // 1 · the commander's office (new layers): the nameplate first, then the room; 카프 (mirrored, facing left) and
    //     아론 (left of him) stand in front of the desk
    setEpi({ scene: "office", cam: { zoom: E.office.nameplate.zoom, x: E.office.nameplate.x, y: E.office.nameplate.y, ms: 0 }, ticket: "none", actors: {
      kapp: { x: E.office.kapp.x, facing: "F", walking: false, ms: 0 }, aron: { x: E.office.aron.x, facing: "F", walking: false, ms: 0 } } });
    await fade(0, 1000);
    await wait(1800);
    setEpi((e) => ({ ...e, cam: { ...WIDE, ms: 1800 } }));
    await wait(2000);
    await say("epi1a");
    // 아론 hands the documents over: a step towards 카프 and back
    actor("aron", { x: E.office.aronToKapp, walking: true, ms: 600 });
    await wait(620);
    actor("aron", { walking: false, placing: true });
    await wait(900);
    actor("aron", { placing: false, x: E.office.aron.x, walking: true, ms: 600 });
    await wait(620);
    actor("aron", { walking: false });
    await say("epi1b");
    await wait(600);
    await fade(1, 900);
    playEpilogue(2);
  });
  const playEpiCinema = () => run(async () => {
    const E = L.epilogue;
    enterEpilogue(2);

    // 2 · the cinema (no ticket drawing): 테오 waits; 루나 comes in from the side; a closer camera on the entrance
    const C = E.cinema;
    setEpi({ scene: "cinema", cam: { ...C.cam, ms: 0 }, ticket: "none", actors: { theo: { x: C.theo, facing: "L", walking: false, ms: 0 }, luna: { x: C.lunaFrom, facing: "R", walking: false, ms: 0 } } });
    await fade(0, 900);
    await wait(900);
    await walk("luna", C.luna, 260, "R");
    await say("epi2a");
    await say("epi2b");
    await say("epi2c");
    await say("epi2d");
    await Promise.all([walk("luna", C.entrance - 30, 140), walk("theo", C.entrance + 30, 140)]);
    await fade(1, 1000);
    playEpilogue(3);
  });
  const playEpiHq = () => run(async () => {
    const E = L.epilogue;
    enterEpilogue(3);

    // 3 · in front of the HQ (closer camera): only 데네브 first; 카이든 walks in from the left in his travel outfit (the
    //     travel standing moves with a walking bob — never a normal walking sprite). Hotfix 4: after their talk the
    //     four walk in from the left (outside the frame) and stop right beside them while the camera eases onto the
    //     whole group; the farewell is said where they stand (both in frame) and only then do the two walk off.
    const H = E.hq;
    const FOUR = ["kapp", "aron", "luna", "theo"] as const;
    setEpi({ scene: "hq", cam: { ...H.camDeneb, ms: 0 }, ticket: "none", actors: {
      deneb: { x: H.deneb.x, facing: "F", walking: false, ms: 0 }, kaiden: { x: H.kaiden.from, facing: "F", walking: false, ms: 0 },
      ...Object.fromEntries(FOUR.map((id) => [id, { x: H.gateFrom[id], facing: "R" as Facing, walking: false, ms: 0 }])) } });
    await fade(0, 900);
    await wait(700);
    await say("epi3a");
    await walkFront("kaiden", H.kaiden.x, 150);
    await say("epi3b");
    await say("epi3c");
    setEpi((e) => ({ ...e, cam: { ...H.camGate, ms: 2600 } }));
    await Promise.all(FOUR.map((id) => walk(id, H.gate[id], H.gateWalkPxPerSec, "R")));
    await wait(400);
    await say("epi3d");
    await wait(300);
    await say("epi3e");
    await wait(400);
    await Promise.all([walkFront("deneb", H.exitX, 110), walkFront("kaiden", H.exitX - 90, 110)]);
    await fade(1, 1100);
    playEpilogue(4);
  });

  /** the world subtitles: one more line per click (anywhere on the screen); then the closing screen */
  const playEpiWorld = () => run(async () => {
    enterEpilogue(4);
    setEpi((e) => ({ ...e, scene: "world", actors: {} }));
    await fade(0, 500);
    for (let i = 0; i < UNIT3_FLOOR10_EPILOGUE_WORLD.length; i += 1) {
      setWorld(i);
      clickReadyAt.current = performance.now() + 450;
      await click();
    }
    await fade(1, 1200);
    setWorld(-1);
    await thanks();
  });

  useEffect(() => {
    if (startAt === "story") { setCurtain({ value: 1, ms: 0 }); playStory(); }
    else if (startAt === "epilogue" && ending === "D") playEpilogue(1);
    else playEnding();
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, []);

  /**
   * hotfix 3 · section skip: disappearance → story → credits; epilogue n → n + 1. Credits, the world subtitles and
   * the closing screen have no skip. A short lock stops a double click from skipping two sections.
   */
  const skipTarget = (): (() => void) | null => {
    const p = partRef.current;
    if (p === "common") return () => playStory();
    if (p === "map") return () => playCredits();
    if (p === "epilogue" && epiSection.current < 4) { const next = (epiSection.current + 1) as 2 | 3 | 4; return () => playEpilogue(next); }
    return null;
  };
  const skip = () => {
    const now = performance.now();
    if (now < skipLockUntil.current || doneRef.current) return;
    const target = skipTarget();
    if (!target) return;
    skipLockUntil.current = now + 900;
    cancelAll();
    stopSounds(150);
    setWhite({ value: 0, ms: 0 });
    setCurtain({ value: 1, ms: 0 });
    setBubble(null);
    target();
  };
  const canSkip = (part === "common" || part === "map" || (part === "epilogue" && epiSectionView < 4));

  /* ------------------------------------------------------------ render */
  const final = FLOOR10_MAPS.final;
  const party = useMemo(() => PARTY_ORDER.map((ally) => {
    const st = partyStandingSrc(ally, "R");
    return { ally, x: L.finalMap.party[ally], h: ally === "deneb" ? L.finalMap.denebH : L.finalMap.partyH, standing: stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head), flip: st.flip };
  }), []);
  const souls = useMemo(() => [...L.finalMap.soulsLeft.map((x) => ({ x, flip: false })), ...L.finalMap.soulsRight.map((x) => ({ x, flip: true }))], []);
  return (
    <div className="u3f10-ending u3f10-owns-skip" data-testid="u3f10-ending-scene" data-part={part} data-ending={ending} data-epi={epi.scene}>
      <div className="u3f10-stage" style={{ transform: `scale(${viewScale})` }}>
        {part === "common" && (
          <div className={`u3f10-field u3f10-ending-field is-${common}`}>
            <MapImg layer={FLOOR10_MAPS.bossfield.sky} />
            <div className="u3f10-sky-open"><img data-cap="img" src={FLOOR10_BRIGHT_SKY} alt="" /></div>
            <MapImg layer={FLOOR10_MAPS.bossfield.far} className="u3f10-clearable" />
            <div className="u3f10-dissolve">
              <BossFigure look="clawed" place={FLOOR10_FIELD.boss.p2} clock={bossClock.current} armSweep={null} />
              <div className="u3f10-boss-bluelight" style={{ left: FLOOR10_FIELD.boss.p2.eyeX, top: FLOOR10_FIELD.boss.p2.eyeY + 200 }} />
            </div>
            <div className="u3f10-fragments" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ left: 700 + ((i * 73) % 520), top: 180 + ((i * 131) % 520), animationDelay: `${(i % 9) * 0.18}s` }} className={i % 3 ? "is-light" : "is-dark"} />)}</div>
            <MapImg layer={FLOOR10_MAPS.bossfield.mid} className="u3f10-clearable" />
            <MapImg layer={FLOOR10_MAPS.bossfield.ground} fit={FLOOR10_FIELD.ground.scale} className="u3f10-clearable" />
            {(common === "sky" || common === "clear") && <div className="u3f10-falling-light" aria-hidden="true" />}
          </div>
        )}
        {part === "map" && (
          <div className="u3f10-encounter is-bright">
            <img data-cap="img" className="u3f10-layer u3f10-bright-sky" src={FLOOR10_BRIGHT_SKY} alt="" />
            <div className={`u3f10-white-sky ${map.whiteSky ? "is-on" : ""}`} />
            <MapImg layer={final.far} className="is-cleared" />
            <MapImg layer={final.mid} className="is-cleared" />
            {/* hotfix 4: like the encounter map — the foreground sits right behind the ground, people in front */}
            <MapImg layer={final.foreground} className="is-cleared" />
            <MapImg layer={final.ground} className="is-cleared" />
            {souls.slice(0, map.souls).map((s, i) => map.removed.includes(i) ? null : (
              <Person key={`soul-${i}`} standing={FLOOR10_STANDINGS.soul} x={s.x} feetY={final.feetY - (i % 2) * 14} visibleH={L.finalMap.soulH[i % L.finalMap.soulH.length]} flip={s.flip}
                className={`u3f10-soul is-ending ${map.gone.includes(i) ? "is-fading" : ""}`} style={{ transitionDuration: `${FLOOR10_TIMING.names.soulFadeMs}ms`, ["--u3f10-soul-fade" as string]: `${FLOOR10_TIMING.names.soulFadeMs}ms` }} testId={`u3f10-end-soul-${i}`} />
            ))}
            <div className={`u3f10-teleport is-warp-${map.warp}`}>
              {party.map((p) => (
                <div key={p.ally} className={`u3f10-ending-member ${map.partyShown ? "" : "is-gone"}`}>
                  {map.warp > 0 && <MagicCircle x={p.x} y={final.feetY} />}
                  <Person standing={p.standing} flip={p.flip} x={p.x} feetY={final.feetY} visibleH={p.h} />
                  {map.exclaimOn && map.partyShown && (
                    <GridSprite key={`ex-${map.exclaim}`} src={CHAPTER3_ASSETS.vfx.exclamationSheet} cols={12} rows={1} frames={12} fps={7} frameW={60} frameH={60} scale={1}
                      loop={false} className="u3f10-exclaim" style={{ left: p.x - 30, top: final.feetY - p.h - 78 }} />
                  )}
                </div>
              ))}
            </div>
            <div className="u3f10-names">{map.names.map((n, i) => <span key={n.key} className={i < 3 ? "is-soul" : ""} style={{ left: n.x, top: final.feetY - 150, animationDuration: `${FLOOR10_TIMING.names.riseMs}ms` }}>{n.name}</span>)}</div>
          </div>
        )}
        {part === "credits" && (ending === "A" || ending === "B") && (
          <div className="u3f10-credits is-illust">
            {FLOOR10_CREDIT_ILLUSTRATIONS.map((src, i) => <img key={src} src={src} alt="" className={i === illust ? "is-on" : ""} />)}
            <div className="u3f10-credits-dark" />
          </div>
        )}
        {part === "credits" && creditMap && <CreditMapScene map={creditMap} bubble={bubble} />}
        {part === "credits" && title.on && (
          <div className={`u3f10-credit-title ${title.shown ? "is-shown" : ""}`} style={{ transitionDuration: `${title.shown ? L.credits.fadeIn : L.credits.fadeOut}ms` }}>
            <strong>{UNIT3_FLOOR10_TEXTS.creditsTitle}</strong>
            <small>{UNIT3_FLOOR10_TEXTS.creditsSubtitle}</small>
          </div>
        )}
        {part === "credits" && credit.item && (
          <div className={`u3f10-credit ${creditMap ? "is-left" : "is-center"} ${credit.shown ? "is-shown" : ""}`} data-area={creditMap ? "left" : "center"}
            style={{ transitionDuration: `${credit.shown ? L.credits.fadeIn : L.credits.fadeOut}ms` }} data-testid="u3f10-credit">
            <small>{credit.item.role}</small>
            {credit.item.names.map((name) => <strong key={name}>{name}</strong>)}
          </div>
        )}
        {part === "credits" && protagonist.on && (
          <div className="u3f10-protagonist" data-testid="u3f10-protagonist">
            <div className={protagonist.shown ? "is-shown" : ""} style={{ transitionDuration: `${protagonist.shown ? L.credits.fadeIn : L.credits.fadeOut}ms` }}>
              <small>{UNIT3_FLOOR10_TEXTS.protagonist}</small>
              <strong>{playerName}</strong>
            </div>
          </div>
        )}
        {part === "epilogue" && <EpilogueScene scene={epi.scene} cam={epi.cam} actors={epi.actors} ticket={epi.ticket} />}
        {part === "epilogue" && caption && <div className="u3f10-epilogue-caption">{UNIT3_FLOOR10_TEXTS.epilogueCaption}</div>}
        {part === "epilogue" && epi.scene === "world" && world >= 0 && (
          <div className="u3f10-world" data-testid="u3f10-world">
            {UNIT3_FLOOR10_EPILOGUE_WORLD.slice(0, world + 1).map((text, i) => <p key={i}>{text}</p>)}
            <span className="u3f10-world-next" aria-hidden="true">▼</span>
          </div>
        )}
      </div>
      {part === "epilogue" && epi.scene === "world" && world >= 0 && (
        <div className="u3f10-world-click" data-testid="u3f10-world-click" onClick={() => { if (performance.now() < clickReadyAt.current) return; clickReadyAt.current = performance.now() + 450; clickNext.current?.(); }} />
      )}
      {part === "thanks" && <Floor10Thanks shown={thanksOn} />}
      <div className="u3f10-whiteout is-ending" style={{ opacity: white.value, transitionDuration: `${white.ms}ms` }} />
      <div className="u3f10-curtain is-ending" style={{ opacity: curtain.value, transitionDuration: `${curtain.ms}ms` }} />
      {story && (
        <div className="u3em-dialogue u4-dialogue is-top u3f10-story">
          <StoryPlayer key={story.key} sequence={story.sequence} playerName={playerName} presentationMode="baseCampOverlay" onNavigate={() => undefined} onComplete={() => storyDone.current?.()} />
        </div>
      )}
      {canSkip && <button type="button" className="story-dialogue-skip-button u3f10-skip" data-testid="u3f10-ending-skip" data-skip-section={part === "epilogue" ? `epi${epiSectionView}` : part} onClick={skip}>건너뛰기</button>}
    </div>
  );
}

/* ------------------------------------------------------------------ C / D credit maps */
const CREDIT_CAST: Record<CreditMap, { lead: Floor10Standing; extra: Floor10Standing; leadKey: Floor10Bubble["who"] }> = {
  museum: { lead: FLOOR10_STANDINGS.hwayeon, extra: FLOOR10_STANDINGS.museumVisitor, leadKey: "hwayeon" },
  classroom: { lead: FLOOR10_STANDINGS.jeonghun, extra: FLOOR10_STANDINGS.student, leadKey: "jeonghun" },
  military: { lead: FLOOR10_STANDINGS.haeseong, extra: FLOOR10_STANDINGS.cadet, leadKey: "haeseong" },
};
/** the top of a standing's visible pixels when drawn at visibleH with its feet on feetY */
const headTop = (_st: Floor10Standing, feetY: number, h: number) => feetY - h;
/**
 * Hotfix 2 · the map scene of a C / D credit: drawn as the 1920 × 1080 scene, shown scaled inside the right-hand box
 * (black around it, the edges feathered); the people stand on the ground line; a bubble sits above the speaker's
 * head (from the visible pixels), clamped inside the box.
 */
function CreditMapScene({ map, bubble }: { map: CreditMap; bubble: (Floor10Bubble & { key: number }) | null }) {
  const cast = CREDIT_CAST[map];
  const spec = L.credits[map];
  const box = L.credits.box;
  const k = box.width / 1920;
  const maps = FLOOR10_MAPS;
  const back = map === "museum" ? [maps.museum.background, maps.museum.ground]
    : map === "classroom" ? [maps.school.background, maps.school.ground]
      : [maps.military.sky, maps.military.background, maps.military.ground];
  const front = map === "classroom" ? maps.school.foreground : null;
  const extras = spec.extras as CreditExtra[];
  // who speaks: the lead, the middle student, or the cadets as a group
  let speaker: { x: number; top: number } | null = null;
  if (bubble) {
    if (bubble.who === cast.leadKey) speaker = { x: spec.lead.x, top: headTop(cast.lead, spec.lead.feetY, spec.lead.h) };
    else if (bubble.who === "cadets") speaker = { x: (extras[0].x + extras[extras.length - 1].x) / 2, top: Math.min(...extras.map((e) => headTop(cast.extra, e.feetY, e.h))) };
    else { const e = extras[1]; speaker = { x: e.x, top: headTop(cast.extra, e.feetY, e.h) }; }
  }
  const C = L.credits.bubbleClamp;
  const bubbleX = speaker ? Math.min(C.maxX - 290, Math.max(C.minX + 290, speaker.x + spec.shiftX)) : 0;
  const bubbleBottom = speaker ? Math.max(C.minY + 140, speaker.top - 34) : 0;
  const extraEls = extras.map((e, i) => <Person key={i} standing={cast.extra} x={e.x} feetY={e.feetY} visibleH={e.h} flip={e.flip} />);
  const lead = <Person standing={cast.lead} x={spec.lead.x} feetY={spec.lead.feetY} visibleH={spec.lead.h} />;
  return (
    <div className="u3f10-credit-box" key={map} data-map={map} style={{ left: box.left, top: box.top, width: box.width, height: box.height }}>
      <div className="u3f10-credit-scene" style={{ transform: `scale(${k})` }}>
        <div className="u3f10-credit-shift" style={{ transform: `translateX(${spec.shiftX}px)` }}>
          {back.map((l) => <MapImg key={l.src} layer={l} fit={1} />)}
          {!spec.leadFront && lead}
          {front && <MapImg layer={front} fit={1} />}
          {/* back rows first (smaller feetY), so nearer people overlap the farther ones */}
          {[...extraEls].map((el, i) => ({ el, y: extras[i].feetY })).sort((p1, p2) => p1.y - p2.y).map(({ el }) => el)}
          {spec.leadFront && lead}
        </div>
        {bubble && speaker && (
          <div className={`u3f10-bubble is-credit ${bubble.who === "cadets" ? "is-group" : ""}`} key={bubble.key} style={{ left: bubbleX, top: bubbleBottom }}>{bubble.text}</div>
        )}
      </div>
    </div>
  );
}

/** Hotfix 2 · the closing thank-you screen (shared by every ending) */
export function Floor10Thanks({ shown }: { shown: boolean }) {
  return (
    <div className="u3f10-thanks" data-testid="u3f10-thanks">
      <p className={shown ? "is-shown" : ""} style={{ transitionDuration: `${FLOOR10_TIMING.thanks.fadeMs}ms` }}>{UNIT3_FLOOR10_TEXTS.thanks}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ D epilogue scenes */
const FRONT_STANDING: Partial<Record<string, Record<string, Floor10Standing>>> = {
  office: { kapp: FLOOR10_STANDINGS.kappCommander, aron: FLOOR10_STANDINGS.aronDocuments },
  hq: { deneb: FLOOR10_STANDINGS.denebTravel, kaiden: FLOOR10_STANDINGS.kaidenTravel },
};
function EpilogueScene({ scene, cam, actors, ticket }: { scene: EpiScene; cam: Cam; actors: Record<string, ActorState>; ticket: "none" | "theo" | "moving" | "luna" }) {
  const E = L.epilogue;
  if (scene === "caption" || scene === "world") return <div className="u3f10-epilogue is-black" data-scene={scene} />;
  // the framing never leaves the map (no empty edge at any zoom)
  const cx = Math.min(1920 - 960 / cam.zoom, Math.max(960 / cam.zoom, cam.x));
  const cy = Math.min(1080 - 540 / cam.zoom, Math.max(540 / cam.zoom, cam.y));
  const camStyle: CSSProperties = { transform: `translate(${960 - cx * cam.zoom}px, ${540 - cy * cam.zoom}px) scale(${cam.zoom})`, transitionDuration: `${cam.ms}ms` };
  /** `exactH`: h is already the visible (head → feet) height of the side standing — no ×0.9 (hotfix 4, HQ four) */
  const person = (id: string, feetY: number, h: number, mirror = false, exactH = false) => {
    const a = actors[id];
    if (!a || a.hidden) return null;
    const front = FRONT_STANDING[scene]?.[id];
    let standing: Floor10Standing | ReturnType<typeof stageStanding>;
    let flip = false;
    let visibleH = h;
    if (a.facing === "F" && front) { standing = front; flip = mirror; }
    else {
      const st = partyStandingSrc(id as AllyId, a.facing === "L" ? "L" : "R");
      standing = stageStanding(st.src, st.frameW, st.frameH, st.foot, st.cx, st.head);
      flip = st.flip;
      visibleH = exactH ? h : h * (id === "deneb" ? 0.96 : 0.9);
    }
    return <Person key={id} standing={standing} flip={flip} x={a.x} feetY={feetY} visibleH={visibleH} walking={a.walking} testId={`u3f10-epi-${id}`}
      className={a.placing ? "is-placing" : ""} style={{ transition: `left ${a.ms}ms linear` }} />;
  };
  const off = FLOOR10_MAPS.office; const cin = FLOOR10_MAPS.cinema; const hq = FLOOR10_MAPS.epilogueHq;
  void ticket;
  return (
    <div className="u3f10-epilogue" data-scene={scene}>
      <div className="u3f10-cam" style={camStyle}>
        {scene === "office" && <>
          <MapImg layer={off.background} />
          <MapImg layer={off.ground} />
          <MapImg layer={off.foreground} />
          {/* both in front of the furniture; 카프 mirrored to face 아론 on his left */}
          {person("aron", E.office.aron.feetY, E.office.aron.h)}
          {person("kapp", E.office.kapp.feetY, E.office.kapp.h, true)}
        </>}
        {scene === "cinema" && <>
          <MapImg layer={cin.sky} /><MapImg layer={cin.background} /><MapImg layer={cin.ground} />
          <MapImg layer={cin.foreground} />
          {person("theo", E.cinema.feetY, E.cinema.h)}
          {person("luna", E.cinema.feetY, E.cinema.h * 0.96)}
        </>}
        {scene === "hq" && <>
          <MapImg layer={hq.sky} /><MapImg layer={hq.background} /><MapImg layer={hq.ground} />
          <MapImg layer={hq.foreground} />
          {(["kapp", "aron", "luna", "theo"] as const).map((id) => person(id, E.hq.feetY, E.hq.gateVisibleH[id], false, true))}
          {person("deneb", E.hq.feetY, E.hq.deneb.h)}
          {person("kaiden", E.hq.feetY, E.hq.kaiden.h)}
        </>}
      </div>
    </div>
  );
}
