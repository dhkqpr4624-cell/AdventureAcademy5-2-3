/**
 * Phase 11 · redraws what is on screen into a canvas (for the Screen Shatter transition and the beam cut).
 *
 * The Floor 10 scenes are built only from images: every drawn element carries `data-cap` — `img` (an <img>) or
 * `sprite` (a div whose background is a sprite sheet / layer) or `canvas` (a canvas layer, e.g. the fog). The capture walks them in document order (the
 * scenes are written back-to-front), takes each one's on-screen box (getBoundingClientRect: CSS transforms,
 * zoom and camera included), its effective opacity and, for sprites, the background cell, and draws them at the
 * same place — so the canvas shows the real current frame of every layer, person, boss and VFX.
 * CSS filters / blend modes are not reproduced (none of the captured scenes depends on one).
 */
const cache = new Map<string, HTMLImageElement>();

export function floor10Image(url: string): HTMLImageElement {
  let image = cache.get(url);
  if (!image) {
    image = new Image();
    image.decoding = "async";
    image.src = url;
    cache.set(url, image);
  }
  return image;
}

/** Loads (and decodes) images; resolves after all are ready or `timeoutMs`. */
export function preloadFloor10Images(urls: readonly string[], timeoutMs = 8000): Promise<void> {
  const unique = [...new Set(urls.filter(Boolean))];
  const all = Promise.all(unique.map((url) => {
    const image = floor10Image(url);
    if (image.complete && image.naturalWidth > 0) return Promise.resolve();
    return image.decode().catch(() => new Promise<void>((resolve) => { image.onload = () => resolve(); image.onerror = () => resolve(); }));
  })).then(() => undefined);
  return Promise.race([all, new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs))]);
}

const urlOf = (background: string) => /url\(["']?([^"')]+)["']?\)/.exec(background)?.[1] ?? null;

function effectiveOpacity(element: Element, root: Element): number {
  let opacity = 1;
  for (let node: Element | null = element; node && node !== root.parentElement; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.visibility === "hidden" || style.display === "none") return 0;
    opacity *= Number(style.opacity || "1");
    if (opacity <= 0.001) return 0;
  }
  return opacity;
}

/**
 * Draws `root`'s captured elements into a new canvas of the root's on-screen size × `pixelRatio` (≤ 1.5).
 * `exclude` (selector) skips subtrees (e.g. HUD) when only the scene is wanted.
 */
export function captureFloor10Stage(root: HTMLElement, options: { pixelRatio?: number; background?: string; exclude?: string } = {}): HTMLCanvasElement {
  const box = root.getBoundingClientRect();
  const ratio = Math.min(1.5, options.pixelRatio ?? (window.devicePixelRatio || 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box.width * ratio));
  canvas.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = options.background ?? "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(ratio, ratio);
  root.querySelectorAll<HTMLElement>("[data-cap]").forEach((element) => {
    if (options.exclude && element.closest(options.exclude)) return;
    const opacity = effectiveOpacity(element, root);
    if (opacity <= 0) return;
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const x = rect.left - box.left;
    const y = rect.top - box.top;
    ctx.save();
    ctx.globalAlpha = Math.min(1, opacity);
    if (element.dataset.flip === "1" || (element.parentElement as HTMLElement | null)?.dataset.flip === "1") { ctx.translate(x * 2 + rect.width, 0); ctx.scale(-1, 1); }
    try {
      if (element instanceof HTMLCanvasElement) {
        // hotfix 1: canvas-drawn layers (the fog) are captured too, so the shatter shows exactly what was on screen
        if (element.width && element.height) ctx.drawImage(element, x, y, rect.width, rect.height);
      } else if (element instanceof HTMLImageElement) {
        const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(element).transform);
        const [a, b] = m ? m[1].split(",").map(Number) : [1, 0];
        const angle = Math.atan2(b, a);
        if (element.complete && element.naturalWidth && Math.abs(angle) > 0.001) {
          // a rotating image (the boss halo): drawn rotated about its centre at its own size
          const w = element.offsetWidth; const h = element.offsetHeight;
          const k = rect.width / (w * Math.abs(Math.cos(angle)) + h * Math.abs(Math.sin(angle)));
          ctx.translate(x + rect.width / 2, y + rect.height / 2);
          ctx.rotate(angle);
          ctx.drawImage(element, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
        } else if (element.complete && element.naturalWidth) ctx.drawImage(element, x, y, rect.width, rect.height);
      } else {
        const style = getComputedStyle(element);
        const url = urlOf(style.backgroundImage);
        if (url) {
          const image = floor10Image(url);
          if (image.complete && image.naturalWidth) {
            // background cell: position / size are in CSS px of the element's own (untransformed) box
            const ownW = element.offsetWidth || rect.width;
            const ownH = element.offsetHeight || rect.height;
            const [sizeW, sizeH] = style.backgroundSize.split(" ").map((v) => parseFloat(v));
            const [posX, posY] = style.backgroundPosition.split(" ").map((v) => parseFloat(v) || 0);
            const bw = Number.isFinite(sizeW) ? sizeW : ownW;
            const bh = Number.isFinite(sizeH) ? sizeH : ownH;
            const kx = image.naturalWidth / bw;
            const ky = image.naturalHeight / bh;
            ctx.drawImage(image, -posX * kx, -posY * ky, ownW * kx, ownH * ky, x, y, rect.width, rect.height);
          }
        }
      }
    } catch {
      /* a tainted / missing image is simply not drawn */
    }
    ctx.restore();
  });
  return canvas;
}
