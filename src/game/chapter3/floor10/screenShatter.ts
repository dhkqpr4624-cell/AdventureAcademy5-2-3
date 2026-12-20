/**
 * Phase 11 · Screen Shatter transition (code only — no image asset).
 *
 *   freeze       the captured screen stands still
 *   crackGrow    white / purple cracks run out from the impact point (crack SFX — the caller plays it)
 *   glow         (hotfix 1: 2 s) the cracks' glow rises steadily — no flashing
 *   break        one short flash; 40–70 Voronoi pieces of the real captured image fly off, spin and fall,
 *                revealing what is already prepared underneath (shatter SFX — the caller, at the brightest moment)
 *
 * Everything lives in one canvas over the stage; `cancel()` (skip) or the end removes it and releases the
 * shard canvases, the capture and the rAF. Pieces are pre-rendered once into small canvases, so a frame is only
 * N small drawImage calls.
 */
export type ShatterHandle = { done: Promise<void>; cancel: () => void };
type Pt = { x: number; y: number };
type Shard = { poly: Pt[]; cx: number; cy: number; img: HTMLCanvasElement; ox: number; oy: number; vx: number; vy: number; va: number; delay: number };
type Edge = { a: Pt; b: Pt; d: number };

export const SHATTER_TIMING = { freezeEnd: 0.25, crackEnd: 0.7, end: 1.5 } as const;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Clips polygon `poly` to the half-plane closer to `a` than to `b`. */
function clipHalf(poly: Pt[], a: Pt, b: Pt): Pt[] {
  const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
  const nx = b.x - a.x; const ny = b.y - a.y;
  const side = (p: Pt) => (p.x - mx) * nx + (p.y - my) * ny; // < 0 = a's side
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i += 1) {
    const p = poly[i]; const q = poly[(i + 1) % poly.length];
    const sp = side(p); const sq = side(q);
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

export function voronoiCells(width: number, height: number, count: number, impact: Pt, seed = 11): Pt[][] {
  const random = rng(seed);
  const seeds: Pt[] = [];
  // half near the impact (small pieces), half over the screen (bigger pieces)
  for (let i = 0; i < count; i += 1) {
    if (i < count * 0.45) {
      const r = Math.pow(random(), 1.6) * Math.min(width, height) * 0.5;
      const a = random() * Math.PI * 2;
      seeds.push({ x: Math.max(1, Math.min(width - 1, impact.x + Math.cos(a) * r)), y: Math.max(1, Math.min(height - 1, impact.y + Math.sin(a) * r)) });
    } else seeds.push({ x: random() * width, y: random() * height });
  }
  const rect: Pt[] = [{ x: 0, y: 0 }, { x: width, y: 0 }, { x: width, y: height }, { x: 0, y: height }];
  return seeds.map((s) => seeds.reduce((poly, o) => (o === s || poly.length < 3 ? poly : clipHalf(poly, s, o)), rect)).filter((p) => p.length >= 3);
}

export function runScreenShatter(host: HTMLElement, capture: HTMLCanvasElement, options: { impact?: Pt; pieces?: number; onCrack?: () => void; onShatter?: () => void;
  /** Phase 11 hotfix 1: freeze / crackGrow / glow / breakDuration (s) */ timing?: { freeze: number; crackGrow: number; glow: number; breakDuration: number } } = {}): ShatterHandle {
  const canvas = document.createElement("canvas");
  canvas.className = "u3f10-shatter-canvas";
  canvas.width = capture.width;
  canvas.height = capture.height;
  canvas.dataset.testid = "u3f10-shatter";
  host.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width; const H = canvas.height;
  const impact = { x: (options.impact?.x ?? 0.52) * W, y: (options.impact?.y ?? 0.42) * H };
  const pieces = Math.max(40, Math.min(70, options.pieces ?? 56));
  const cells = voronoiCells(W, H, pieces, impact);
  // unique crack edges, ordered by their distance from the impact (the cracks spread outward)
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (const poly of cells) for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i]; const b = poly[(i + 1) % poly.length];
    if ((a.x <= 0.5 && b.x <= 0.5) || (a.y <= 0.5 && b.y <= 0.5) || (a.x >= W - 0.5 && b.x >= W - 0.5) || (a.y >= H - 0.5 && b.y >= H - 0.5)) continue;
    const key = [Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y)].sort().join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ a, b, d: Math.hypot((a.x + b.x) / 2 - impact.x, (a.y + b.y) / 2 - impact.y) });
  }
  edges.sort((p, q) => p.d - q.d);
  const maxD = edges.length ? edges[edges.length - 1].d : 1;
  const random = rng(29);
  let shards: Shard[] | null = null;
  const buildShards = () => cells.map((poly) => {
    const xs = poly.map((p) => p.x); const ys = poly.map((p) => p.y);
    const x0 = Math.floor(Math.min(...xs)); const y0 = Math.floor(Math.min(...ys));
    const w = Math.max(1, Math.ceil(Math.max(...xs)) - x0); const h = Math.max(1, Math.ceil(Math.max(...ys)) - y0);
    const img = document.createElement("canvas");
    img.width = w; img.height = h;
    const c = img.getContext("2d")!;
    c.beginPath();
    poly.forEach((p, i) => (i ? c.lineTo(p.x - x0, p.y - y0) : c.moveTo(p.x - x0, p.y - y0)));
    c.closePath();
    c.save(); c.clip(); c.drawImage(capture, x0, y0, w, h, 0, 0, w, h); c.restore();
    c.strokeStyle = "rgba(240,225,255,0.85)"; c.lineWidth = Math.max(1, W / 900); c.stroke();
    const cx = xs.reduce((s, v) => s + v, 0) / xs.length; const cy = ys.reduce((s, v) => s + v, 0) / ys.length;
    const dx = cx - impact.x; const dy = cy - impact.y; const dist = Math.max(1, Math.hypot(dx, dy));
    const speed = (0.35 + random() * 0.55) * W * (1.25 - Math.min(1, dist / Math.max(W, H)));
    return { poly, cx, cy, img, ox: x0, oy: y0, vx: (dx / dist) * speed, vy: (dy / dist) * speed - H * 0.25 * random(), va: (random() - 0.5) * 7, delay: (dist / Math.max(W, H)) * 0.18 };
  });

  let raf = 0;
  let finished = false;
  let resolveDone: () => void = () => undefined;
  const done = new Promise<void>((resolve) => { resolveDone = resolve; });
  let crackFired = false; let shatterFired = false;
  const start = performance.now();
  const cleanup = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    canvas.remove();
    shards?.forEach((s) => { s.img.width = 0; s.img.height = 0; });
    shards = null;
    capture.width = 0; capture.height = 0;
    resolveDone();
  };
  // phases (s): freeze → the crack grows → its glow rises (no flashing) → the break
  const T = options.timing ?? { freeze: SHATTER_TIMING.freezeEnd, crackGrow: SHATTER_TIMING.crackEnd - SHATTER_TIMING.freezeEnd, glow: 0, breakDuration: SHATTER_TIMING.end - SHATTER_TIMING.crackEnd };
  const crackStart = T.freeze; const glowStart = crackStart + T.crackGrow; const breakStart = glowStart + T.glow; const endAt = breakStart + T.breakDuration;
  const drawCracks = (reach: number, glow: number) => {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    const passes = [
      // the glow: wide, faint violet → brighter as `glow` rises
      { color: `rgba(170,90,255,${0.12 + 0.3 * glow})`, width: (W / 140) * (1 + 2.2 * glow) },
      { color: `rgba(205,150,255,${0.35 + 0.35 * glow})`, width: (W / 260) * (1 + 1.2 * glow) },
      { color: `rgba(255,255,255,${0.9 + 0.1 * glow})`, width: (W / 900) * (1 + 0.8 * glow) },
    ];
    for (const pass of passes) {
      ctx.strokeStyle = pass.color; ctx.lineWidth = pass.width;
      ctx.beginPath();
      for (const e of edges) {
        if (e.d > reach) break;
        ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y);
      }
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(impact.x, impact.y, 0, impact.x, impact.y, W * (0.07 + 0.18 * glow));
    g.addColorStop(0, `rgba(255,255,255,${0.55 + 0.35 * glow})`); g.addColorStop(1, "rgba(160,80,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  };
  const frame = (now: number) => {
    if (finished) return;
    const t = (now - start) / 1000;
    ctx.clearRect(0, 0, W, H);
    if (t < breakStart) {
      ctx.drawImage(capture, 0, 0);
      if (t >= crackStart) {
        if (!crackFired) { crackFired = true; options.onCrack?.(); }
        const k = Math.min(1, (t - crackStart) / Math.max(0.01, T.crackGrow));
        const glow = T.glow > 0 ? Math.max(0, Math.min(1, (t - glowStart) / T.glow)) : 0;
        drawCracks(maxD * (0.15 + 0.85 * (1 - (1 - k) * (1 - k))), glow * glow);
        // the pieces are cut while the glow rises, so the break itself never waits for them
        if (!shards && t >= glowStart) shards = buildShards();
      }
    } else if (t < endAt) {
      if (!shards) shards = buildShards();
      if (!shatterFired) { shatterFired = true; options.onShatter?.(); }
      const s = t - breakStart;
      for (const shard of shards) {
        const u = Math.max(0, s - shard.delay);
        const fade = Math.max(0, 1 - Math.max(0, u - 0.35) / 0.45);
        if (fade <= 0) continue;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(shard.cx + shard.vx * u, shard.cy + shard.vy * u + H * 1.6 * u * u);
        ctx.rotate(shard.va * u);
        ctx.scale(1 - u * 0.35, 1 - u * 0.35);
        ctx.drawImage(shard.img, shard.ox - shard.cx, shard.oy - shard.cy);
        ctx.restore();
      }
      // one short flash at the break
      const flash = Math.max(0, 0.6 - s / 0.25);
      if (flash > 0) { ctx.fillStyle = `rgba(245,235,255,${flash})`; ctx.fillRect(0, 0, W, H); }
    } else {
      cleanup();
      return;
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return { done, cancel: cleanup };
}
