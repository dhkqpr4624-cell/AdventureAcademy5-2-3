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
import { U3EM_IMAGES, U3EM_MEMORY_VFX, U3EM_POSES } from "./Unit3Floor3EventMap";
import {
  HIDEOUT_IMAGE_URLS, HIDEOUT_LAYERS, HIDEOUT_LAYOUT, HIDEOUT_MAP, HIDEOUT_POSES, HIDEOUT_RESTING, HIDEOUT_SKY_TILE, HIDEOUT_WALK_SPEED,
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
type PoseId = HideoutPersonId | "denebCast";
const POSES: Record<PoseId, EventMapPose> = {
  ...HIDEOUT_POSES,
  // 데네브's existing spell pose (the Floor 3 barrier stance), same body scale
  denebCast: { ...U3EM_POSES.denebDefense, visibleH: U3EM_POSES.denebDefense.visibleH * (HIDEOUT_POSES.deneb.visibleH / U3EM_POSES.deneb.visibleH) },
};
type Actor = EventMapActorState & { pose: PoseId };
type Vfx = { heal: number; healWeak: boolean; stain: number };
type Scene = {
  actors: Record<ActorId, Actor>;
  cameraFocus: number; cameraMs: number;
  curtain: boolean; curtainMs: number;
  record: boolean; highlight: boolean; bandage: boolean;
  vfx: Vfx | null;
};

const HEAL_SFX_URL = `${import.meta.env.BASE_URL}assets/audio/heal-sfx.mp3`;
const STAIN_SHEET = `${import.meta.env.BASE_URL}assets/chapter3/floor2/vfx/informer-shadow-fog.png`; // PixelFX smoke-burst (existing)
export const UNIT3_FLOOR6_EVENT_MAP_IMAGE_URLS: string[] = [
  ...HIDEOUT_IMAGE_URLS, POSES.denebCast.src, U3EM_IMAGES.memoryAwakening, STAIN_SHEET, UNIT3_FLOOR6_BANDAGE_ILLUST, UNIT3_FLOOR5_RECORDS.confirm,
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
  record: false, highlight: false, bandage: false, vfx: null,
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
  const [segment, setSegment] = useState<{ key: Unit3Floor6MapSegmentKey; sequence: StorySequence } | null>(null);
  const segmentDone = useRef<(() => void) | null>(null);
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
    const swap = (id: ActorId, pose: PoseId, facing?: "L" | "R") => { poseOf[id] = pose; patchActor(id, { pose, moveMs: 0, walking: false, ...(facing ? { facing } : {}) }); };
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
    const say = (key: Unit3Floor6MapSegmentKey) => new Promise<void>((resolve, reject) => {
      if (cancelledRef.current) { reject(new Cancelled()); return; }
      segmentDone.current = () => { segmentDone.current = null; setSegment(null); if (cancelledRef.current) reject(new Cancelled()); else resolve(); };
      setSegment({ key, sequence: UNIT3_FLOOR6_MAP_SEGMENTS[key] });
    });
    const sound = (level: number) => {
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
      // 4) 루나 walks toward 테오 (dialogue hidden) and is stopped at the moment of 테오's line
      const lunaWalk = walkTo("luna", L.lunaTowardTheo);
      // her real position is followed (not a timer), so she always stops at her place whatever the frame rate
      for (let i = 0; i < 400 && currentX("luna") < L.lunaStop; i += 1) await wait(30);
      freeze("luna");
      void lunaWalk.arrival.catch(() => undefined);
      await say("stop");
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
      // 6) 데네브 walks to 아론's legs → spell pose → healing light (gathers, scatters; nothing changes)
      await walkTo("deneb", L.treatment.deneb).arrival;
      swap("deneb", "denebCast", "R");
      await wait(300);
      sound(0.5);
      set((current) => ({ ...current, vfx: { heal: (current.vfx?.heal ?? 0) + 1, healWeak: false, stain: 0 } }));
      await wait(900);
      await say("heal");
      await wait(400);
      set((current) => ({ ...current, vfx: null }));
      await say("healFailed");
      // weak light, a faint dark stain blocks it, both fade (no attack, no damage)
      sound(0.28);
      set((current) => ({ ...current, vfx: { heal: (current.vfx?.heal ?? 0) + 2, healWeak: true, stain: 0 } }));
      await wait(700);
      set((current) => current.vfx ? { ...current, vfx: { ...current.vfx, stain: current.vfx.stain + 1 } } : current);
      await wait(1900);
      set((current) => ({ ...current, vfx: null }));
      swap("deneb", "deneb", "R");
      await wait(400);
      await say("blocked");
      // 7) first aid: the guard back near the entrance, 카프 · 카이든 to their own places, 루나 steps a little
      const guardBack = walkTo("guard", L.treatment.guard);
      await wait(700);
      const places = [walkTo("kaf", L.treatment.kaf), walkTo("kaiden", L.treatment.kaiden), walkTo("luna", L.treatment.luna)];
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
          <img className="u3f6em-layer u3f6em-pillar" src={HIDEOUT_LAYERS.pillar} alt="" draggable={false} data-testid="u3f6-pillar" />
          {scene.vfx && (() => {
            // healing light (existing holy light sheet) round 아론's legs; the weak cast is smaller and dimmer, and a
            // faint dark stain (existing smoke-burst sheet) blocks it and fades — no attack, no damage
            const healScale = scene.vfx.healWeak ? 0.95 : 1.2;
            return (
              <div className="u3f6em-vfx">
                <GridSprite key={`heal-${scene.vfx.heal}`} className="u3f6em-heal" src={U3EM_IMAGES.memoryAwakening}
                  cols={U3EM_MEMORY_VFX.cols} rows={U3EM_MEMORY_VFX.rows} frames={U3EM_MEMORY_VFX.frames} fps={U3EM_MEMORY_VFX.fps}
                  frameW={U3EM_MEMORY_VFX.frameW} frameH={U3EM_MEMORY_VFX.frameH} scale={healScale} loop={false}
                  style={{ left: legs.x - U3EM_MEMORY_VFX.pivotX * healScale, top: legs.y + 40 - U3EM_MEMORY_VFX.pivotY * healScale, opacity: scene.vfx.healWeak ? 0.55 : 1 }} />
                {scene.vfx.stain > 0 && (
                  <GridSprite key={`stain-${scene.vfx.stain}`} className="u3f6em-stain" src={STAIN_SHEET} cols={8} rows={1} frames={8} fps={6}
                    frameW={260} frameH={260} scale={0.8} loop={false} style={{ left: legs.x - 130 * 0.8, top: legs.y + 14 - 156 * 0.8 }} />
                )}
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
        <div className="u3em-dialogue">
          <StoryPlayer key={segment.key} sequence={segment.sequence} playerName={playerName} playerStatus={playerStatus}
            presentationMode="baseCampOverlay" onNavigate={() => undefined} onComplete={() => segmentDone.current?.()} />
        </div>
      )}
      {/* One skip button (the existing 「건너뛰기」 design) for the door and the whole map. */}
      <button type="button" className="story-dialogue-skip-button u3em-skip" onClick={finish}>건너뛰기</button>
    </div>
  );
}
