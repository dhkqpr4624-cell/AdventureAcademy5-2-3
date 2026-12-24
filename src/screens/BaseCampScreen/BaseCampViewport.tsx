import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import type {
  BaseCampFocusPoint,
  BaseCampInteractionRegion,
  BaseCampMapDefinition,
  BaseCampMode,
  BaseCampNpcView,
} from "../../types/baseCamp";
import { BaseCampWorld } from "./BaseCampWorld";
import {
  BaseCampFocusDevTool,
  type BaseCampCameraDiagnostics,
  type BaseCampFocusDraft,
} from "./BaseCampFocusDevTool";
import type { NpcDefinition } from "../../game/npc/npcTypes";
import type { QuestState } from "../../game/quest/questTypes";

type CameraState = {
  focusX: number;
  focusY: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
};

export type BaseCampCameraSnapshot = CameraState & {
  focusPointId?: string;
};

export type BaseCampViewportController = {
  focus: (
    focusPointId: string,
    durationMs: number,
    signal?: AbortSignal,
  ) => Promise<void>;
  restore: (durationMs: number, signal?: AbortSignal) => Promise<void>;
  getCameraSnapshot: () => BaseCampCameraSnapshot;
};

type ViewportSize = {
  width: number;
  height: number;
};

type BaseCampViewportProps = {
  map: BaseCampMapDefinition;
  mode: BaseCampMode;
  focusPointId?: string;
  zoom?: number;
  offsetX?: number;
  offsetY?: number;
  selectedRegionId: string | null;
  onSelectRegion: (region: BaseCampInteractionRegion) => void;
  highlightTargetId?: string | null;
  onReady?: () => void;
  selectedNpcId?: string | null;
  onSelectNpc?: (npc: NpcDefinition) => void;
  interactionsDisabled?: boolean;
  questState?: QuestState;
  visibleNpcIds?: readonly string[];
  jeonSick?: boolean;
  npcViews?: readonly BaseCampNpcView[];
  /** Unit 3: id of the npc view / "dungeonEntrance" currently hovered (white pixel outline). */
  viewHighlightId?: string | null;
  /** Unit 3: clickable hitboxes rendered in world coordinates above the NPC layer. */
  worldOverlay?: ReactNode;
  /**
   * Final hotfix (Unit 3 camp only): scale to the world's full width instead of "cover", so on screens narrower than
   * 16:9 (4:3 tablets, portrait) no NPC falls outside the view. The world sits on the bottom edge; the strip left
   * above it is filled with `letterboxColor` (the sky's top colour). Unit 1/2 camps do not pass it and are unchanged.
   */
  fitWorldWidth?: boolean;
  letterboxColor?: string;
};

const MIN_ZOOM = 1;
const MAX_ZOOM = 2.25;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), maximum);
}

function cameraFromFocusPoint(
  focusPoint: BaseCampFocusPoint,
  zoom?: number,
  offsetX?: number,
  offsetY?: number,
): CameraState {
  return {
    focusX: focusPoint.x,
    focusY: focusPoint.y,
    zoom: clamp(zoom ?? focusPoint.zoom, MIN_ZOOM, MAX_ZOOM),
    offsetX: offsetX ?? focusPoint.offsetX ?? 0,
    offsetY: offsetY ?? focusPoint.offsetY ?? 0,
  };
}

function getBaseScale(viewport: ViewportSize, map: BaseCampMapDefinition, fitWorldWidth = false) {
  if (viewport.width <= 0 || viewport.height <= 0) return 1;
  if (fitWorldWidth) return viewport.width / map.worldWidth;
  return Math.max(viewport.width / map.worldWidth, viewport.height / map.worldHeight);
}

function getClampedCameraCenter(
  camera: CameraState,
  viewport: ViewportSize,
  map: BaseCampMapDefinition,
  fitWorldWidth = false,
) {
  const baseScale = getBaseScale(viewport, map, fitWorldWidth);
  const renderedScale = baseScale * camera.zoom;
  const halfWidth = viewport.width / renderedScale / 2;
  const halfHeight = viewport.height / renderedScale / 2;
  const minimumX = halfWidth;
  const maximumX = map.worldWidth - halfWidth;
  const minimumY = halfHeight;
  const maximumY = map.worldHeight - halfHeight;

  return {
    x:
      minimumX > maximumX
        ? map.worldWidth / 2
        : clamp(camera.focusX + camera.offsetX, minimumX, maximumX),
    y:
      minimumY > maximumY
        ? (fitWorldWidth ? map.worldHeight - halfHeight : map.worldHeight / 2)
        : clamp(camera.focusY + camera.offsetY, minimumY, maximumY),
  };
}

export const BaseCampViewport = forwardRef<BaseCampViewportController, BaseCampViewportProps>(function BaseCampViewport({
  map,
  mode,
  focusPointId = "campCenter",
  zoom,
  offsetX,
  offsetY,
  selectedRegionId,
  onSelectRegion,
  highlightTargetId = null,
  onReady,
  selectedNpcId = null,
  onSelectNpc,
  interactionsDisabled = false,
  questState = {},
  visibleNpcIds,
  jeonSick = false,
  npcViews,
  viewHighlightId = null,
  worldOverlay,
  fitWorldWidth = false,
  letterboxColor,
}, forwardedRef) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const playAnimationFrameRef = useRef<number | null>(null);
  const defaultFocus = map.focusPoints.campCenter;
  const requestedFocus = map.focusPoints[focusPointId] ?? defaultFocus;
  const [viewport, setViewport] = useState<ViewportSize>({ width: 0, height: 0 });
  const [playCamera, setPlayCamera] = useState<CameraState>(() =>
    cameraFromFocusPoint(defaultFocus),
  );
  const [storyCamera, setStoryCamera] = useState<CameraState>(() =>
    cameraFromFocusPoint(requestedFocus, zoom, offsetX, offsetY),
  );
  const [clickedWorld, setClickedWorld] = useState<{ x: number; y: number } | null>(null);
  const [devDraft, setDevDraft] = useState<BaseCampFocusDraft | null>(null);
  const storyCameraRef = useRef(storyCamera);
  const restoreCameraRef = useRef<BaseCampCameraSnapshot>({
    ...cameraFromFocusPoint(defaultFocus),
    focusPointId: "campCenter",
  });

  const setStoryCameraState = useCallback((camera: CameraState) => {
    storyCameraRef.current = camera;
    setStoryCamera(camera);
  }, []);

  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element) {
      return;
    }

    const updateSize = () => {
      const bounds = element.getBoundingClientRect();
      setViewport({ width: bounds.width, height: bounds.height });
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (viewport.width > 0 && viewport.height > 0) {
      onReady?.();
    }
  }, [onReady, viewport.height, viewport.width]);

  useEffect(() => {
    if (mode === "play") {
      setPlayCamera(cameraFromFocusPoint(requestedFocus, zoom, offsetX, offsetY));
    }
  }, [focusPointId, mode, offsetX, offsetY, requestedFocus, zoom]);

  useEffect(() => {
    if (mode !== "story") {
      restoreCameraRef.current = {
        ...playCamera,
        focusPointId,
      };
    }
  }, [focusPointId, mode, playCamera]);

  const animateStoryCamera = useCallback(
    (
      target: CameraState,
      durationMs: number,
      signal?: AbortSignal,
    ) =>
      new Promise<void>((resolve) => {
        if (animationFrameRef.current !== null) {
          cancelAnimationFrame(animationFrameRef.current);
          animationFrameRef.current = null;
        }

        const current = storyCameraRef.current;
        const startCenter = getClampedCameraCenter(current, viewport, map, fitWorldWidth);
        const targetCenter = getClampedCameraCenter(target, viewport, map, fitWorldWidth);
        const start: CameraState = {
          focusX: startCenter.x,
          focusY: startCenter.y,
          zoom: current.zoom,
          offsetX: 0,
          offsetY: 0,
        };
        const end: CameraState = {
          focusX: targetCenter.x,
          focusY: targetCenter.y,
          zoom: target.zoom,
          offsetX: 0,
          offsetY: 0,
        };
        if (durationMs <= 0 || signal?.aborted) {
          setStoryCameraState(end);
          resolve();
          return;
        }

        const startedAt = performance.now();
        const finish = () => {
          if (animationFrameRef.current !== null) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
          }
          resolve();
        };
        const abort = () => finish();
        signal?.addEventListener("abort", abort, { once: true });

        const tick = (now: number) => {
          if (signal?.aborted) {
            finish();
            return;
          }

          const progress = Math.min((now - startedAt) / durationMs, 1);
          const eased =
            progress < 0.5
              ? 4 * progress * progress * progress
              : 1 - Math.pow(-2 * progress + 2, 3) / 2;
          setStoryCameraState({
            focusX: start.focusX + (end.focusX - start.focusX) * eased,
            focusY: start.focusY + (end.focusY - start.focusY) * eased,
            zoom: start.zoom + (end.zoom - start.zoom) * eased,
            offsetX: 0,
            offsetY: 0,
          });

          if (progress >= 1) {
            signal?.removeEventListener("abort", abort);
            animationFrameRef.current = null;
            resolve();
            return;
          }
          animationFrameRef.current = requestAnimationFrame(tick);
        };

        animationFrameRef.current = requestAnimationFrame(tick);
      }),
    [map, setStoryCameraState, viewport],
  );

  useImperativeHandle(
    forwardedRef,
    () => ({
      focus: async (id, durationMs, signal) => {
        const point = map.focusPoints[id];
        if (!point) {
          if (import.meta.env.DEV) {
            console.warn(`[BaseCamp] Unknown focusPointId: ${id}`);
          }
          return;
        }
        await animateStoryCamera(cameraFromFocusPoint(point), durationMs, signal);
      },
      restore: async (durationMs, signal) => {
        await animateStoryCamera(restoreCameraRef.current, durationMs, signal);
      },
      getCameraSnapshot: () => ({
        ...storyCameraRef.current,
      }),
    }),
    [animateStoryCamera, map.focusPoints],
  );

  useEffect(
    () => () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      if (playAnimationFrameRef.current !== null) {
        cancelAnimationFrame(playAnimationFrameRef.current);
      }
    },
    [],
  );

  const camera = mode === "story" ? storyCamera : playCamera;

  const baseScale = getBaseScale(viewport, map, fitWorldWidth);
  const renderedScale = baseScale * camera.zoom;
  const clampedCenter = getClampedCameraCenter(camera, viewport, map, fitWorldWidth);
  const devRequestedCamera: CameraState = devDraft
    ? {
        focusX: devDraft.x,
        focusY: devDraft.y,
        zoom: clamp(devDraft.zoom, MIN_ZOOM, MAX_ZOOM),
        offsetX: devDraft.offsetX ?? 0,
        offsetY: devDraft.offsetY ?? 0,
      }
    : camera;
  const devClampedCenter = getClampedCameraCenter(
    devRequestedCamera,
    viewport,
    map,
    fitWorldWidth,
  );

  const diagnostics: BaseCampCameraDiagnostics = {
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    worldWidth: map.worldWidth,
    worldHeight: map.worldHeight,
    baseScale,
    zoom: camera.zoom,
    cameraCenterX: clampedCenter.x,
    cameraCenterY: clampedCenter.y,
    offsetX: camera.offsetX,
    offsetY: camera.offsetY,
    requestedX: devRequestedCamera.focusX,
    requestedY: devRequestedCamera.focusY,
    offsetTargetX: devRequestedCamera.focusX + devRequestedCamera.offsetX,
    offsetTargetY: devRequestedCamera.focusY + devRequestedCamera.offsetY,
    clampedX: devClampedCenter.x,
    clampedY: devClampedCenter.y,
    visibleWorldWidth: renderedScale > 0 ? viewport.width / renderedScale : 0,
    visibleWorldHeight: renderedScale > 0 ? viewport.height / renderedScale : 0,
  };

  const transform = useMemo(() => {
    if (viewport.width === 0 || viewport.height === 0) {
      return "translate3d(0, 0, 0) scale(1)";
    }

    const translateX = Math.round(viewport.width / 2 - clampedCenter.x * renderedScale);
    const translateY = Math.round(viewport.height / 2 - clampedCenter.y * renderedScale);

    return `translate3d(${translateX}px, ${translateY}px, 0) scale(${renderedScale})`;
  }, [clampedCenter.x, clampedCenter.y, renderedScale, viewport.height, viewport.width]);

  const animatePlayCamera = useCallback((target: CameraState, durationMs: number) => {
    if (playAnimationFrameRef.current !== null) {
      cancelAnimationFrame(playAnimationFrameRef.current);
    }
    const start = playCamera;
    if (durationMs <= 0) {
      setPlayCamera(target);
      return;
    }
    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min((now - startedAt) / durationMs, 1);
      const eased = progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2;
      setPlayCamera({
        focusX: start.focusX + (target.focusX - start.focusX) * eased,
        focusY: start.focusY + (target.focusY - start.focusY) * eased,
        zoom: start.zoom + (target.zoom - start.zoom) * eased,
        offsetX: start.offsetX + (target.offsetX - start.offsetX) * eased,
        offsetY: start.offsetY + (target.offsetY - start.offsetY) * eased,
      });
      if (progress < 1) {
        playAnimationFrameRef.current = requestAnimationFrame(tick);
      } else {
        playAnimationFrameRef.current = null;
      }
    };
    playAnimationFrameRef.current = requestAnimationFrame(tick);
  }, [playCamera]);

  const handleViewportPointerDown = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (!import.meta.env.DEV || mode !== "play" || renderedScale <= 0) {
      return;
    }
    if (
      event.target instanceof Element &&
      event.target.closest(".base-camp-focus-dev-tool")
    ) {
      return;
    }
    const bounds = event.currentTarget.getBoundingClientRect();
    const localX = event.clientX - bounds.left;
    const localY = event.clientY - bounds.top;
    setClickedWorld({
      x: clampedCenter.x + (localX - viewport.width / 2) / renderedScale,
      y: clampedCenter.y + (localY - viewport.height / 2) / renderedScale,
    });
  }, [clampedCenter.x, clampedCenter.y, mode, renderedScale, viewport.height, viewport.width]);

  return (
    <div
      ref={viewportRef}
      className="base-camp-viewport"
      style={fitWorldWidth && letterboxColor ? { backgroundColor: letterboxColor } : undefined}
      data-testid="BaseCampViewport"
      onPointerDown={import.meta.env.DEV && mode === "play" ? handleViewportPointerDown : undefined}
    >
      <div
        className="base-camp-world-transform"
        style={{ transform, width: map.worldWidth, height: map.worldHeight }}
      >
        <BaseCampWorld
          map={map}
          mode={mode}
          selectedRegionId={selectedRegionId}
          onSelectRegion={onSelectRegion}
          highlightTargetId={highlightTargetId}
          selectedNpcId={selectedNpcId}
          onSelectNpc={onSelectNpc}
          interactionsDisabled={interactionsDisabled}
        questState={questState}
        visibleNpcIds={visibleNpcIds}
        jeonSick={jeonSick}
        npcViews={npcViews}
        viewHighlightId={viewHighlightId}
        worldOverlay={worldOverlay}
        />
        {import.meta.env.DEV && mode === "play" && devDraft && (
          <span
            className="base-camp-focus-preview"
            style={{ left: devDraft.x, top: devDraft.y }}
            aria-hidden="true"
          />
        )}
      </div>
      {import.meta.env.DEV && mode === "play" && (
        <BaseCampFocusDevTool
          mode={mode}
          map={map}
          diagnostics={diagnostics}
          clickedWorld={clickedWorld}
          onDraftChange={setDevDraft}
          onTestMove={(draft) =>
            animatePlayCamera(
              {
                focusX: draft.x,
                focusY: draft.y,
                zoom: clamp(draft.zoom, MIN_ZOOM, MAX_ZOOM),
                offsetX: draft.offsetX ?? 0,
                offsetY: draft.offsetY ?? 0,
              },
              Math.max(0, draft.durationMs),
            )
          }
          onResetCamera={() => animatePlayCamera(cameraFromFocusPoint(defaultFocus), 0)}
        />
      )}
    </div>
  );
});
