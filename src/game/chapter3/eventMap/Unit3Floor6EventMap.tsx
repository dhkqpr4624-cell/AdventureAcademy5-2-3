import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StoryPlayer } from "../../story/StoryPlayer";
import type { StorySequence } from "../../../types/story";
import {
  UNIT3_FLOOR6_BANDAGE_ILLUST, UNIT3_FLOOR6_FINAL_DOOR_STORY, UNIT3_FLOOR6_MAP_SEGMENTS, UNIT3_FLOOR6_STAGE_ID, type Unit3Floor6MapSegmentKey,
} from "../../../data/chapter3/floor6Stories";
import { Unit3Floor6Stage } from "../Unit3Floor6Stage";
import { LiaisonConfirmRecord } from "../Unit3Floor5Stage";
import { EventMapActor, decodeImages, type EventMapActorState, type EventMapPose } from "./eventMapActor";
import { GridSprite } from "./GridSprite";
import { U3EM_IMAGES } from "./Unit3Floor3EventMap";
import {
  HIDEOUT_IMAGE_URLS, HIDEOUT_LAYERS, HIDEOUT_LAYOUT, HIDEOUT_MAP, HIDEOUT_PILLAR_SHIFT_X, HIDEOUT_POSES, HIDEOUT_RESTING, HIDEOUT_SKY_TILE, HIDEOUT_WALK_SPEED,
  hideoutRestingBox, type HideoutPersonId,
} from "./provisionalGovernmentHideout";
import { playUnit3SfxFile, preloadUnit3SfxFile, type Chapter3SfxHandle } from "../../audio/chapter3ProceduralSfx";
import { UNIT3_FLOOR5_RECORDS } from "../../../data/chapter3/floor5Stories";

/**
 * Phase 7 · Unit 3 Floor 6 final room — the door (illustrations + dialogue), then the 2D event map of the
 * 대한민국 임시정부 secret hideout (place settings: provisionalGovernmentHideout.ts; this file is Floor 6's script).
 * Scripted cutscene: no combat, no quiz, no player standing. The Floor 3 event-map rules are reused: one world
 * transform for every layer and person (camera = translate + scale, clamped to the map), people placed by their
 * measured alpha box with the feet on one line, moves = CSS `left` transitions with the procedural walk running
 * only while the position moves (no walking sheets exist), React state changes only at cues, every wait
 * cancellable. The pillar layer is drawn after the people (they pass behind it), the VFX after the pillar.
 *
 * Skip (the one 「건너뛰기」 button, door included) ends at once; the caller saves the same final state as a full
 * play. Unmount / skip / end stop every timer and sound; nothing of the map survives the screen.
 */
type ActorId = HideoutPersonId;
type PoseId = HideoutPersonId; // Hotfix 1: 데네브 keeps her standing pose while healing (no spell / defence pose)
const POSES: Record<PoseId, EventMapPose> = HIDEOUT_POSES;
type Actor = EventMapActorState & { pose: PoseId };
/**
 * Hotfix 1 healing VFX (supplied sheets, 128×96 frames, anchor body_center 64,48): Healing_Start once → Healing_Loop
 * (looping) → either a fade, or (weak attempt) Healing_Blocked once in place right after a Loop cycle ends.
 */
type Vfx = { n: number; kind: "start" | "loop" | "blocked"; weak: boolean; fading: boolean; block: boolean };
type Scene = {
  actors: Record<ActorId, Actor>;
  cameraFocus: number; cameraMs: number;
  curtain: boolean; curtainMs: number;
  record: boolean; highlight: boolean; bandage: boolean;
  vfx: Vfx | null;
  /** the "!" over 루나's head (one-shot; 0 = none) */
  alarm: number; alarmX: number;
};

const HEAL_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/sfx/unit3-f6/heal.mp3`; // supplied Heal_SFX (3.0 s)
const F6_VFX = `${import.meta.env.BASE_URL}assets/chapter3/floor6/vfx/`;
export const UNIT3_FLOOR6_HEAL_VFX = {
  start: { src: `${F6_VFX}healing-start-12f.png`, cols: 4, rows: 3, frames: 12, fps: 15 },
  loop: { src: `${F6_VFX}healing-loop-24f.png`, cols: 6, rows: 4, frames: 24, fps: 16 },
  blocked: { src: `${F6_VFX}healing-blocked-12f.png`, cols: 4, rows: 3, frames: 12, fps: 16 },
  frameW: 128, frameH: 96, anchorX: 64, anchorY: 48,
  /**
   * map px per sheet px (pixel art, nearest-neighbour): the sparkles cover ≈ 40 of the 128 px, so ×5 keeps the
   * light round the legs (≈ 200 map px) without covering 아론 · 테오; the weak attempt is smaller and dimmer
   */
  scale: 5, weakScale: 4, weakOpacity: 0.6,
} as const;
/** 테오's automatic line stays this long after it is shown (no 「다음」), then closes by itself */
export const UNIT3_FLOOR6_AUTO_LINE_MS = 1800;
export const UNIT3_FLOOR6_EVENT_MAP_IMAGE_URLS: string[] = [
  ...HIDEOUT_IMAGE_URLS, UNIT3_FLOOR6_HEAL_VFX.start.src, UNIT3_FLOOR6_HEAL_VFX.loop.src, UNIT3_FLOOR6_HEAL_VFX.blocked.src,
  U3EM_IMAGES.exclamation, UNIT3_FLOOR6_BANDAGE_ILLUST, UNIT3_FLOOR5_RECORDS.confirm,
];

const L = HIDEOUT_LAYOUT;
const actor = (pose: PoseId, x: number, facing: "L" | "R", z: number, shown = true): Actor =>
  ({ pose, x, facing, shown, moveMs: 0, fadeMs: 500, z, walking: false, pace: "walk" });
const initialScene = (): Scene => ({
  actors: {
    luna: actor("luna", L.entrance.luna, "R", 1), kaiden: actor("kaiden", L.entrance.kaiden, "R", 2),
    kaf: actor("kaf", L.entrance.kaf, "R", 3), deneb: actor("deneb", L.entrance.deneb, "R", 4),
    guard: actor("guard", L.entrance.guard, "L", 5),
    lee: actor("lee", L.patriots.lee, "R", 6), yun: actor("yun", L.patriots.yun, "R", 7), kimgu: actor("kimgu", L.patriots.kimgu, "L", 8),
  },
  cameraFocus: L.entranceCamera, cameraMs: 0, curtain: true, curtainMs: 0,
  record: false, highlight: false, bandage: false, vfx: null, alarm: 0, alarmX: 0,
});

class Cancelled extends Error {}

export function Unit3Floor6EventMap({ playerName, playerStatus, onComplete }: {
  playerName: string;
  playerStatus: React.ComponentProps<typeof StoryPlayer>["playerStatus"];
  /** Called once, after the final fade (or on skip). The caller saves the floor as cleared and returns to camp. */
  onComplete: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ w: 1280, h: 720, boxTop: 517 });
  const [part, setPart] = useState<"door" | "map">("door");
  const [scene, setScene] = useState<Scene>(() => ({ ...initialScene(), curtain: false }));
  const [entered, setEntered] = useState(false);
  const [segment, setSegment] = useState<{ key: Unit3Floor6MapSegmentKey; sequence: StorySequence; autoMs?: number } | null>(null);
  const segmentDone = useRef<(() => void) | null>(null);
  /** resolved when the weak attempt's Healing_Blocked has played out */
  const healGone = useRef<(() => void) | null>(null);
  /** last Healing_Loop frame drawn (to catch the end of a cycle even if a slow frame clock skips frame 24) */
  const loopFrame = useRef(-1);
  const timers = useRef(new Set<number>());
  const cancelledRef = useRef(false);
  const doneRef = useRef(false);
  const sounds = useRef(new Set<Chapter3SfxHandle>());
  const visibleWRef = useRef<number>(HIDEOUT_MAP.screenWidth);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    // The probe has the dialogue box's own class, so its top follows the same responsive CSS.
    const measure = () => {
      const h = element.clientHeight || 720;
      const probe = probeRef.current;
      setViewport({ w: element.clientWidth || 1280, h, boxTop: probe ? probe.getBoundingClientRect().top - element.getBoundingClientRect().top : h * 0.72 });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // A 16:9 screen shows one third of the map (1920 map px); feet always stay above the dialogue box (the top of
  // the wall is cropped on short screens); below the map the root shows the ground's tone.
  const safeFeetY = Math.max(60, viewport.boxTop - 10);
  const scale = Math.max(viewport.w / HIDEOUT_MAP.screenWidth, safeFeetY / HIDEOUT_MAP.feetY);
  const sceneTop = Math.min(0, safeFeetY - HIDEOUT_MAP.feetY * scale);
  const visibleW = viewport.w / scale;
  visibleWRef.current = visibleW;
  const cameraX = Math.max(0, Math.min(HIDEOUT_MAP.width - visibleW, scene.cameraFocus - visibleW / 2));

  const stopSounds = (fadeMs: number) => { sounds.current.forEach((handle) => handle.stop(fadeMs)); sounds.current.clear(); };
  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    cancelledRef.current = true;
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current.clear();
    stopSounds(200);
    segmentDone.current = null;
    setScene((current) => ({ ...current, vfx: null, alarm: 0 }));
    setSegment(null);
    onCompleteRef.current();
  }, []);

  useEffect(() => () => {
    cancelledRef.current = true;
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current.clear();
  }, []);

  // The map script (after the door part).
  useEffect(() => {
    if (part !== "map") return;
    cancelledRef.current = false;
    const wait = (ms: number) => new Promise<void>((resolve, reject) => {
      if (cancelledRef.current) { reject(new Cancelled()); return; }
      const id = window.setTimeout(() => { timers.current.delete(id); if (cancelledRef.current) reject(new Cancelled()); else resolve(); }, ms);
      timers.current.add(id);
    });
    const set = (update: (current: Scene) => Scene) => { if (!cancelledRef.current) setScene(update); };
    const patchActor = (id: ActorId, patch: Partial<Actor>) => set((current) => ({ ...current, actors: { ...current.actors, [id]: { ...current.actors[id], ...patch } } }));
    const at = Object.fromEntries(Object.entries(initialScene().actors).map(([id, a]) => [id, a.x])) as Record<ActorId, number>;
    const poseOf = Object.fromEntries(Object.entries(initialScene().actors).map(([id, a]) => [id, a.pose])) as Record<ActorId, PoseId>;
    const TURN_MS = 160;
    /** turn toward the target → short beat → real position move with the walk on → standing on arrival. */
    const walkTo = (id: ActorId, x: number, speed = HIDEOUT_WALK_SPEED, delayMs = 0) => {
      const from = at[id];
      at[id] = x;
      const ms = Math.round((Math.abs(x - from) / speed) * 1000);
      const arrival = wait(delayMs)
        .then(() => { patchActor(id, { facing: x >= from ? "R" : "L" }); return wait(TURN_MS); })
        .then(() => { patchActor(id, { x, moveMs: ms, walking: true, pace: "walk" }); return wait(ms); })
        .then(() => patchActor(id, { walking: false, moveMs: 0 }));
      arrival.catch(() => undefined);
      return { arrival, ms: ms + TURN_MS + delayMs };
    };
    /** Where a person is right now (the computed CSS position, mid-move included), in map px. */
    const currentX = (id: ActorId) => {
      const element = rootRef.current?.querySelector<HTMLElement>(`[data-actor="${id}"]`);
      const pose = POSES[poseOf[id]];
      if (!element) return at[id];
      const elementH = pose.visibleH * pose.h / (pose.bottom - pose.top);
      const elementW = elementH * pose.w / pose.h;
      const flip = element.dataset.facing !== pose.natural;
      return Math.round(parseFloat(getComputedStyle(element).left) + ((pose.left + pose.right) / 2 / pose.w - 0.5) * elementW * (flip ? -1 : 1));
    };
    /** Stops a walker where it is right now, standing, facing kept. */
    const freeze = (id: ActorId) => {
      const x = currentX(id);
      at[id] = x;
      patchActor(id, { x, moveMs: 0, walking: false });
      return x;
    };
    const camera = (focus: number, ms: number) => set((current) => ({ ...current, cameraFocus: focus, cameraMs: ms }));
    /** The camera follows smoothly once the leader passes the right of the screen centre. */
    const follow = (leaderFrom: number, leaderTo: number, cameraFrom: number, cameraTo: number, speed = HIDEOUT_WALK_SPEED) => {
      const visible = visibleWRef.current;
      const trigger = cameraFrom - visible / 2 + visible * 0.6;
      const delay = Math.max(0, ((trigger - leaderFrom) / speed) * 1000) + TURN_MS;
      const walkMs = (Math.abs(leaderTo - leaderFrom) / speed) * 1000 + TURN_MS;
      const ms = Math.max(1200, Math.round(walkMs - delay + 500));
      timers.current.add(window.setTimeout(() => camera(cameraTo, ms), delay));
    };
    const curtain = (closed: boolean, ms: number) => set((current) => ({ ...current, curtain: closed, curtainMs: ms }));
    const say = (key: Unit3Floor6MapSegmentKey, autoMs?: number) => new Promise<void>((resolve, reject) => {
      if (cancelledRef.current) { reject(new Cancelled()); return; }
      segmentDone.current = () => { segmentDone.current = null; setSegment(null); if (cancelledRef.current) reject(new Cancelled()); else resolve(); };
      setSegment({ key, sequence: UNIT3_FLOOR6_MAP_SEGMENTS[key], autoMs });
    });
    /** the heal SFX: once per attempt, never overlapping (a previous one still playing is stopped first) */
    const sound = (level: number) => {
      stopSounds(80);
      const handle = playUnit3SfxFile(HEAL_SFX_URL, { level });
      sounds.current.add(handle);
      void handle.ended.then(() => sounds.current.delete(handle));
    };
    const party = ["guard", "deneb", "kaf", "kaiden", "luna"] as const; // leading → last

    const run = async () => {
      // 1) black (the door illustration is gone with the door story), map + people decoded and placed behind it
      await Promise.all([wait(120), decodeImages(UNIT3_FLOOR6_EVENT_MAP_IMAGE_URLS, 6000), preloadUnit3SfxFile(HEAL_SFX_URL)]);
      if (cancelledRef.current) throw new Cancelled();
      setEntered(true);
      await wait(150);
      curtain(false, 900);
      await wait(1000);
      await say("entrance");
      // 2) the guard turns right and leads; 데네브 · 카프 · 카이든 · 루나 follow at one pace, gaps kept
      const toPatriots = party.map((id, index) => walkTo(id, L.patriots[id], HIDEOUT_WALK_SPEED, index * 90));
      follow(at.guard - (L.patriots.guard - L.entrance.guard), L.patriots.guard, L.entranceCamera, L.patriotsCamera);
      await Promise.all(toPatriots.map((walk) => walk.arrival));
      party.forEach((id) => patchActor(id, { facing: "R" }));
      await wait(400);
      await say("patriots");
      // 3) 김구 · 이봉창 · 윤봉길 stay; the five walk on into the resting room (camera fixed there afterwards)
      const toRoom = party.map((id, index) => walkTo(id, L.room[id], HIDEOUT_WALK_SPEED, index * 90));
      follow(L.patriots.guard, L.room.guard, L.patriotsCamera, L.roomCamera);
      await Promise.all(toRoom.map((walk) => walk.arrival));
      party.forEach((id) => patchActor(id, { facing: "R" }));
      camera(L.roomCamera, 600);
      await wait(600);
      await say("found");
      // 4) (dialogue hidden) 루나 walks right toward 테오; while she is still walking 테오's AUTOMATIC line shows (same
      //    dialogue design, no 「다음」) and closes by itself; the moment it is gone she freezes where she really is,
      //    the "!" plays once over her head, then the click dialogue goes on.
      const lunaWalk = walkTo("luna", L.lunaTowardTheo, L.lunaSpeed);
      void lunaWalk.arrival.catch(() => undefined);
      for (let i = 0; i < 400 && currentX("luna") < L.lunaAutoLineAt; i += 1) await wait(30);
      // the line closes by itself once she reaches lunaAutoLineClose (≈ 1.8 s at her pace) — tied to her real
      // position, so she is always still walking while it shows; the player's own auto-advance is only a fallback
      let lineOpen = true;
      const autoLine = say("stop", UNIT3_FLOOR6_AUTO_LINE_MS + 900).finally(() => { lineOpen = false; });
      for (let i = 0; i < 400 && lineOpen && currentX("luna") < L.lunaAutoLineClose; i += 1) await wait(30);
      if (lineOpen) segmentDone.current?.();
      await autoLine;
      const lunaAt = freeze("luna");
      set((current) => ({ ...current, alarm: current.alarm + 1, alarmX: lunaAt }));
      await wait(Math.round((12 / 7) * 1000) + 80); // the "!" (12 frames at 7 fps) plays once and is removed
      set((current) => ({ ...current, alarm: 0 }));
      await wait(150);
      await say("doubt");
      // 5) 연락원의 확인 기록: shown → (dialogue hidden) the mark and the duties glow briefly → talk → hidden
      set((current) => ({ ...current, record: true }));
      await wait(900);
      await say("record");
      set((current) => ({ ...current, highlight: true }));
      await wait(1800);
      set((current) => ({ ...current, highlight: false }));
      await wait(300);
      await say("recordAfter");
      set((current) => ({ ...current, record: false }));
      await wait(800);
      await say("circumstances");
      // 6) 데네브 walks to 아론's legs (walking → standing, no other pose) → Healing_Start once + Heal_SFX →
      //    Healing_Loop → 아론's line → the light fades away (nothing about 아론 changes)
      const START_MS = Math.round((12 / 15) * 1000), LOOP_MS = Math.round((24 / 16) * 1000), BLOCKED_MS = Math.round((12 / 16) * 1000);
      await walkTo("deneb", L.treatment.deneb).arrival;
      patchActor("deneb", { facing: "R" });
      await wait(300);
      sound(0.55);
      set((current) => ({ ...current, vfx: { n: (current.vfx?.n ?? 0) + 1, kind: "start", weak: false, fading: false, block: false } }));
      await wait(START_MS + 700); // Start → Loop (switched on Start's last frame)
      await say("heal");
      set((current) => current.vfx ? { ...current, vfx: { ...current.vfx, fading: true } } : current);
      await wait(650);
      set((current) => ({ ...current, vfx: null }));
      await wait(250);
      await say("healFailed");
      // the weak attempt: Start → one Loop cycle → Healing_Blocked once in the same place (no sound) → gone
      sound(0.32);
      set((current) => ({ ...current, vfx: { n: (current.vfx?.n ?? 0) + 1, kind: "start", weak: true, fading: false, block: true } }));
      // Healing_Blocked removes itself on its last frame; the timer only guards a stalled frame clock
      await Promise.race([new Promise<void>((resolve) => { healGone.current = resolve; }), wait(START_MS + LOOP_MS * 2 + BLOCKED_MS + 1200)]);
      healGone.current = null;
      set((current) => ({ ...current, vfx: null }));
      await wait(400);
      await say("blocked");
      // 7) first aid: the guard back near the entrance (right of the pillar), 카프 · 카이든 to their own places;
      //    루나 stays where she stopped (clear of 카프 and 데네브)
      const guardBack = walkTo("guard", L.treatment.guard);
      await wait(700);
      const places = [walkTo("kaf", L.treatment.kaf), walkTo("kaiden", L.treatment.kaiden)];
      await Promise.all([guardBack.arrival, ...places.map((walk) => walk.arrival)]);
      (["kaf", "kaiden", "luna", "deneb"] as const).forEach((id) => patchActor(id, { facing: "R" }));
      patchActor("guard", { facing: "R" });
      await wait(400);
      set((current) => ({ ...current, bandage: true }));
      await wait(1000);
      await say("aid");
      set((current) => ({ ...current, bandage: false }));
      await wait(900);
      await say("memory");
      await wait(1600); // 잠시 정적
      await say("memoryAfter");
      // 8) everyone (not 아론 · 테오) turns left and walks a short way toward the door → black → camp
      party.forEach((id) => { void walkTo(id, at[id] - L.exitDistance); });
      await wait(1300);
      curtain(true, 900);
      await wait(1100);
      finish();
    };
    run().catch((error) => { if (!(error instanceof Cancelled)) { console.error(error); finish(); } });
    const pending = timers.current;
    return () => {
      cancelledRef.current = true;
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
      stopSounds(100);
    };
  }, [part, finish]);

  // Door part done: dialogue hidden, the black screen closes over the door illustration, then the map script runs.
  const doorDone = () => {
    if (doneRef.current) return;
    setScene((current) => ({ ...current, curtain: true, curtainMs: 800 }));
    const id = window.setTimeout(() => { timers.current.delete(id); if (!doneRef.current) setPart("map"); }, 860);
    timers.current.add(id);
  };

  const actors = useMemo(() => Object.entries(scene.actors) as [ActorId, Actor][], [scene.actors]);
  const resting = hideoutRestingBox();
  const legs = resting.toMap(HIDEOUT_RESTING.aronLegs);
  const skyTiles = Math.ceil(HIDEOUT_MAP.width / HIDEOUT_SKY_TILE.width);

  return (
    <div ref={rootRef} className={`u3em-root u3f6em-root ${entered ? "is-entered" : ""}`} data-testid="u3f6-event-map" data-part={part}
      data-segment={segment?.key ?? ""} style={entered ? { background: HIDEOUT_MAP.underColor } : undefined}>
      {part === "door" && (
        <div className="u3em-dialogue u3f6em-door">
          <StoryPlayer sequence={UNIT3_FLOOR6_FINAL_DOOR_STORY} playerName={playerName} playerStatus={playerStatus}
            presentationMode="baseCampOverlay" onNavigate={() => undefined}
            stageRenderers={{ [UNIT3_FLOOR6_STAGE_ID]: (stagePhase: string) => <Unit3Floor6Stage phase={stagePhase} /> }}
            onComplete={doorDone} />
        </div>
      )}
      <div className="u3em-camera" style={{ transform: `translate3d(${-cameraX * scale}px,${sceneTop}px,0) scale(${scale})`, transitionDuration: `${scene.cameraMs}ms` }}
        data-camera-x={Math.round(cameraX)}>
        <div className="u3em-scene u3f6em-scene" style={{ width: HIDEOUT_MAP.width, height: HIDEOUT_MAP.height }}>
          {Array.from({ length: skyTiles }, (_, index) => (
            <img key={`sky-${index}`} className="u3f6em-layer u3f6em-sky" src={HIDEOUT_LAYERS.sky} alt="" draggable={false}
              style={{ left: index * HIDEOUT_SKY_TILE.width, width: HIDEOUT_SKY_TILE.width + 1, height: HIDEOUT_SKY_TILE.height }} />
          ))}
          <img className="u3f6em-layer" src={HIDEOUT_LAYERS.background} alt="" draggable={false} style={{ zIndex: 1 }} />
          <img className="u3f6em-layer" src={HIDEOUT_LAYERS.ground} alt="" draggable={false} style={{ zIndex: 2 }} />
          <img className="u3f6em-layer" src={HIDEOUT_LAYERS.foreground} alt="" draggable={false} style={{ zIndex: 3 }} />
          <img className="u3f6em-resting" src={HIDEOUT_RESTING.src} alt="" draggable={false} data-testid="u3f6-resting"
            style={{ left: resting.left, top: resting.top, width: resting.width, height: resting.height }} />
          {actors.map(([id, a]) => (
            <EventMapActor key={id} id={id} actor={a} pose={POSES[a.pose]} groundY={HIDEOUT_MAP.feetY} phaseMs={(a.z * 137) % 560} />
          ))}
          {/* the pillar: one world layer in front of every person (z above all actors), no collision */}
          <img className="u3f6em-layer u3f6em-pillar" src={HIDEOUT_LAYERS.pillar} alt="" draggable={false} data-testid="u3f6-pillar"
            style={{ left: HIDEOUT_PILLAR_SHIFT_X }} />
          {scene.alarm > 0 && (
            <GridSprite key={`alarm-${scene.alarm}`} className="u3f6em-alarm" src={U3EM_IMAGES.exclamation} cols={12} rows={1} frames={12} fps={7}
              frameW={60} frameH={60} scale={1.5} loop={false} onEnd={() => setScene((current) => ({ ...current, alarm: 0 }))}
              style={{ left: scene.alarmX - 45, top: HIDEOUT_MAP.feetY - HIDEOUT_POSES.luna.visibleH - 100 }} />
          )}
          {scene.vfx && (() => {
            const v = scene.vfx, H = UNIT3_FLOOR6_HEAL_VFX;
            const s = v.weak ? H.weakScale : H.scale;
            const sheet = H[v.kind];
            const toLoop = () => setScene((current) => current.vfx && current.vfx.n === v.n && current.vfx.kind === "start" ? { ...current, vfx: { ...current.vfx, kind: "loop" } } : current);
            const toBlocked = (index: number) => {
              const previous = loopFrame.current;
              loopFrame.current = index;
              const wrapped = previous > index; // a whole cycle ended between two drawn frames
              if (index !== H.loop.frames - 1 && !wrapped) return;
              loopFrame.current = -1000; // once
              // Blocked frame 1 = Loop frame 1, so it takes over right after Loop's last frame (never both at once)
              const id = window.setTimeout(() => { timers.current.delete(id); if (cancelledRef.current) return; setScene((current) => current.vfx && current.vfx.n === v.n && current.vfx.kind === "loop" && current.vfx.block
                ? { ...current, vfx: { ...current.vfx, kind: "blocked" } } : current); }, Math.round(1000 / H.loop.fps));
              timers.current.add(id);
            };
            const gone = () => { setScene((current) => current.vfx && current.vfx.n === v.n ? { ...current, vfx: null } : current); healGone.current?.(); };
            return (
              <div className={`u3f6em-vfx ${v.fading ? "is-fading" : ""}`} data-heal-kind={v.kind} data-heal-weak={v.weak ? "1" : "0"}>
                <GridSprite key={`heal-${v.n}-${v.kind}`} className="u3f6em-heal" src={sheet.src} cols={sheet.cols} rows={sheet.rows} frames={sheet.frames}
                  fps={sheet.fps} frameW={H.frameW} frameH={H.frameH} scale={s} loop={v.kind === "loop"}
                  onEnd={v.kind === "start" ? toLoop : v.kind === "blocked" ? gone : undefined}
                  onFrame={v.kind === "loop" && v.block ? toBlocked : undefined}
                  style={{ left: legs.x - H.anchorX * s, top: legs.y - H.anchorY * s, opacity: v.weak ? H.weakOpacity : 1 }} />
              </div>
            );
          })()}
        </div>
      </div>
      <div className="story-player story-player-baseCampOverlay u3em-probe" aria-hidden="true"><div ref={probeRef} className="story-dialogue-box" /></div>
      {/* 연락원의 확인 기록 (the Floor 5 record) and the first-aid illustration, centred over the map */}
      <div className={`u3f6em-overlay ${scene.record ? "is-on" : ""}`} aria-hidden={!scene.record}>
        <div className="u3f1-stage-frame u3f6em-record-frame"><LiaisonConfirmRecord shown={scene.record} highlight={scene.highlight} /></div>
      </div>
      <div className={`u3f6em-overlay ${scene.bandage ? "is-on" : ""}`} aria-hidden={!scene.bandage}>
        <div className="u3f1-stage-frame"><img className={`u3f1-stage-illust ${scene.bandage ? "is-current" : ""}`} src={UNIT3_FLOOR6_BANDAGE_ILLUST} alt="" draggable={false} data-testid="u3f6-bandage" /></div>
      </div>
      <div className={`u3em-curtain ${scene.curtain ? "is-closed" : ""}`} style={{ transitionDuration: `${scene.curtainMs}ms` }} />
      {segment && (
        <div className="u3em-dialogue" data-auto={segment.autoMs ? "1" : "0"}>
          <StoryPlayer key={segment.key} sequence={segment.sequence} playerName={playerName} playerStatus={playerStatus}
            presentationMode="baseCampOverlay" onNavigate={() => undefined} onComplete={() => segmentDone.current?.()}
            autoAdvanceMs={segment.autoMs} />
        </div>
      )}
      {/* One skip button (the existing 「건너뛰기」 design) for the door and the whole map. */}
      <button type="button" className="story-dialogue-skip-button u3em-skip" onClick={finish}>건너뛰기</button>
    </div>
  );
}
