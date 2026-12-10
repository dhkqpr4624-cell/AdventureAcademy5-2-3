import { forwardRef, useImperativeHandle, useRef, type ReactNode } from "react";
import { layerScreenX, layerTileWidth, type ParallaxLayer, type ParallaxMapConfig } from "./parallaxConfig";

/**
 * Phase 8 · the opt-in parallax renderer. React renders the layer elements ONCE per map; every frame the owner's
 * requestAnimationFrame loop calls `update(cameraX, timeMs)`, which only writes transforms / background
 * positions (no React state, no re-render). Tiled layers are one viewport-wide element with a repeating
 * background (only what is on screen is drawn, negative offsets included, integer tile width in screen px so
 * there is no seam); one-off layers are an <img> moved with translate3d. The world container (people, path VFX)
 * gets the same camera at factor 1.0 in the same call, so the ground and the people never drift apart.
 *
 * Shake is applied by the owner to the element wrapping this whole scene (all layers + world move together;
 * the UI and dialogue are outside it).
 */
export type ParallaxSceneHandle = { update: (cameraX: number, timeMs: number) => void };

type Props = {
  map: ParallaxMapConfig;
  /** screen px per map px */
  viewScale: number;
  /** the people / world-space VFX (map coordinates, factor 1.0) */
  children?: ReactNode;
  /** extra world-space content drawn IN FRONT of the front layers (exclamations, dialogue-free markers) */
  overlay?: ReactNode;
};

export const ParallaxScene = forwardRef<ParallaxSceneHandle, Props>(function ParallaxScene({ map, viewScale, children, overlay }, ref) {
  const layerRefs = useRef(new Map<string, HTMLElement>());
  const worldRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef(viewScale);
  scaleRef.current = viewScale;

  useImperativeHandle(ref, () => ({
    update(cameraX: number, timeMs: number) {
      const s = scaleRef.current;
      for (const l of map.layers) {
        const element = layerRefs.current.get(l.id);
        if (!element) continue;
        const ambient = l.ambientSpeed ? (l.ambientSpeed * timeMs) / 1000 : 0;
        const x = layerScreenX(l.x ?? 0, cameraX, l.factor, ambient) * s;
        if (l.tile) {
          const tileW = Math.max(1, Math.round(layerTileWidth(l) * s));
          element.style.backgroundPosition = `${((x % tileW) + tileW) % tileW}px ${Math.round((l.y ?? 0) * s)}px`;
        } else {
          element.style.transform = `translate3d(${x}px, ${(l.y ?? 0) * s}px, 0)`;
        }
      }
      const world = `translate3d(${-cameraX * s}px, 0, 0) scale(${s})`;
      if (worldRef.current) worldRef.current.style.transform = world;
      if (overlayRef.current) overlayRef.current.style.transform = world;
    },
  }), [map]);

  const renderLayer = (l: ParallaxLayer) => {
    const w = layerTileWidth(l) * viewScale;
    const h = l.srcH * l.scale * viewScale;
    const register = (element: HTMLElement | null) => { if (element) layerRefs.current.set(l.id, element); else layerRefs.current.delete(l.id); };
    if (l.tile) {
      return (
        <div key={l.id} ref={register} className={`u3f7-layer is-tiled ${l.className ?? ""}`} data-layer={l.id} data-factor={l.factor}
          style={{ height: Math.ceil(h), backgroundImage: `url("${l.src}")`, backgroundSize: `${Math.max(1, Math.round(w))}px ${Math.ceil(h)}px`, opacity: l.opacity }} />
      );
    }
    return (
      <img key={l.id} ref={register} className={`u3f7-layer ${l.className ?? ""}`} src={l.src} alt="" draggable={false} data-layer={l.id} data-factor={l.factor}
        style={{ width: w, height: h, opacity: l.opacity }} />
    );
  };

  return (
    <div className="u3f7-parallax" data-map={map.id}>
      {map.layers.filter((l) => !l.front).map(renderLayer)}
      <div ref={worldRef} className="u3f7-world" style={{ width: map.width, height: map.height }}>{children}</div>
      {map.layers.filter((l) => l.front).map(renderLayer)}
      <div ref={overlayRef} className="u3f7-world u3f7-world-overlay" style={{ width: map.width, height: map.height }}>{overlay}</div>
    </div>
  );
});
