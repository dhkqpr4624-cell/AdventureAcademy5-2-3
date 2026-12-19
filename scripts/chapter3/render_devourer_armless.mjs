// Phase 11: node scripts/chapter3/render_devourer_armless.mjs <pixelfx-kit-root> <outDir>
// (the kit's PixelFX/fx/boss/history-devourer-idle.js draws both arms unless `o.arms === false`; this tool needs the one-line
//  change `if (o.armL !== false) drawArm(p, "armL", t); if (o.armR !== false) drawArm(p, "armR", t);` in its working copy)   — History Devourer idle @0.5x without armL / without armR (same frames, same pivot)
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const REPO = resolve(process.argv[2]); const OUT = resolve(process.argv[3]);
const { createFrame, clearFrame, createFx, composite } = await import(join(REPO, "tools/pixelfx/src/core/index.js"));
const { encodePNG } = await import(join(REPO, "tools/pixelfx/tools/lib/png.mjs"));
const FX = await import(join(REPO, "PixelFX/fx/boss/history-devourer-idle.js"));
const { meta } = FX, [W, H] = meta.size, [OX, OY] = meta.origin, FPS = meta.fps, N = Math.round(meta.duration * FPS);
function render(t, o) { const f = createFrame(W, H), fx = createFx(FX, { x: OX, y: OY, ...o }); fx.update(t); clearFrame(f); fx.draw(f); return composite(f, new Uint8ClampedArray(W * H * 4), null); }
function half(rgba, w, h) {
  const w2 = Math.ceil(w / 2), h2 = Math.ceil(h / 2), out = new Uint8ClampedArray(w2 * h2 * 4);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const X = Math.min(w - 1, x * 2 + dx), Y = Math.min(h - 1, y * 2 + dy), i = (Y * w + X) * 4, k = rgba[i + 3];
      r += rgba[i] * k; g += rgba[i + 1] * k; b += rgba[i + 2] * k; a += k;
    }
    const o = (y * w2 + x) * 4; if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = a / 4; }
  }
  return { rgba: out, w: w2, h: h2 };
}
mkdirSync(OUT, { recursive: true });
console.log("size", W, H, "origin", OX, OY, "frames", N);
for (const [name, o] of [["no-armL", { armL: false }], ["no-armR", { armR: false }], ["full", {}]]) {
  for (let i = 0; i < N; i++) {
    const h = half(render(i / FPS, o), W, H);
    writeFileSync(join(OUT, `${name}_${String(i).padStart(2, "0")}.png`), encodePNG(h.w, h.h, h.rgba));
  }
  console.log(name, "done");
}
