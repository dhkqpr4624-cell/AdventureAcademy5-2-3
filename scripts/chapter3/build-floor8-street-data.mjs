// Art pipeline (offline) — Phase 9 Hotfix 1: Dungeon 8 default street (Dungeon Editor data, streetMode "data").
//   node scripts/chapter3/build-floor8-street-data.mjs <converted-dir> <repo-root>
// <converted-dir> is the output of convert-floor8-assets.mjs (models/<id>/*.glb, textures/*.jpg, convert-report.json).
// Copies the models / textures into the Dungeon 8 editor folder and writes its dungeon.json: room presets (façades per
// side, corner buildings, props), the corridor preset (floors, curbs, lamps, side buildings) and the sunset
// environment. Everything stays editable in the Dungeon Editor (this script only writes the starting data).
import fs from "node:fs";
import path from "node:path";

const [convertedDir, repoRoot] = process.argv.slice(2);
if (!convertedDir || !repoRoot) throw new Error("usage: build-floor8-street-data.mjs <converted-dir> <repo-root>");
const folder = path.join(repoRoot, "public/assets/chapter3/editor/dungeons/unit3-floor-8");
const report = JSON.parse(fs.readFileSync(path.join(convertedDir, "convert-report.json"), "utf8"));

/* ------------------------------------------------------------------ assets */
const UNIT = 2; // world units per metre (eye height 3.2 = 1.6 m)
const NAMES = {
  "gs8-building-01": "경성상업회관 (벽돌 3층)", "gs8-building-02": "조선신탁은행", "gs8-building-03": "서적점·잡화점 (2층)", "gs8-building-04": "조선도기상회 (기와)",
  "gs8-building-05": "약국·이발 (벽돌)", "gs8-building-06": "경성시장 (기와 단층)", "gs8-building-07": "학교 (붉은 벽돌 대형)", "gs8-building-08": "기와 연립 주택",
  "gs8-pole": "전신주·가로등", "gs8-wires": "전선 기둥", "gs8-road-2x2": "포석 도로 2×2", "gs8-curb-2x1": "보도 연석 2×1",
  "gs8-sign-barber": "간판 이발관", "gs8-sign-bookshop": "간판 경성서점", "gs8-sign-general-store": "간판 동양잡화점", "gs8-sign-haircut": "간판 이발",
  "gs8-bicycle": "자전거", "gs8-handcart": "손수레", "gs8-ox-cart": "소달구지 (통나무)", "gs8-market-stall": "노점 좌판", "gs8-jars": "항아리 묶음", "gs8-jar-large": "큰 항아리",
  "gs8-baskets-crates": "바구니·나무상자", "gs8-crate": "나무상자", "gs8-fountain": "공동 수도", "gs8-stone-post": "돌기둥", "gs8-brick-wall": "벽돌 담장", "gs8-tree": "앙상한 나무",
};
const category = (id) => id.startsWith("gs8-building") ? "building" : id === "gs8-road-2x2" || id === "gs8-curb-2x1" ? "road" : "prop";
const glbVertices = (file) => {
  const b = fs.readFileSync(file); const jl = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + jl).toString());
  return j.meshes[0].primitives.reduce((sum, p) => sum + j.accessors[p.attributes.POSITION].count, 0);
};
fs.mkdirSync(path.join(folder, "textures"), { recursive: true });
const usedTextures = new Set();
const assets = Object.entries(report).map(([id, info]) => {
  const dir = path.join(folder, "models", id);
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(convertedDir, "models", id, `${id}.glb`), path.join(dir, `${id}.glb`));
  if (info.far) fs.copyFileSync(path.join(convertedDir, "models", id, info.far.file), path.join(dir, info.far.file));
  info.textures.forEach((texture) => usedTextures.add(texture));
  const road = id === "gs8-road-2x2" || id === "gs8-curb-2x1";
  const entry = `models/${id}/${id}.glb`;
  const files = [entry, ...(info.far ? [`models/${id}/${info.far.file}`] : []), ...info.textures.map((t) => `textures/${t}.jpg`)];
  const building = id.startsWith("gs8-building");
  return {
    id, name: NAMES[id] ?? id, category: category(id), format: "glb", entry, files,
    // road pieces: top-centre pivot (top surface at y = 0), 1.5 units per metre so a 2 m tile is one 3-unit cell;
    // the curb is turned so its long side runs along +Z (the street direction)
    importTransform: road
      ? { scale: 1.5, rotation: [0, id === "gs8-curb-2x1" ? 90 : 0, 0], upAxis: "y", groundAlign: false, center: false }
      : { scale: UNIT, rotation: [0, 0, 0], upAxis: "y", groundAlign: true, center: true },
    stats: { vertices: glbVertices(path.join(dir, `${id}.glb`)), triangles: info.triangles, bytes: info.bytes + (info.far?.bytes ?? 0), maxTexture: info.textures.length ? 1024 : 0, size: info.size },
    ...(info.far ? { far: { entry: `models/${id}/${info.far.file}`, distance: building ? 70 : 34 } } : {}),
    ...(building || road ? {} : { cull: 120 }),
  };
});
for (const texture of usedTextures) fs.copyFileSync(path.join(convertedDir, "textures", `${texture}.jpg`), path.join(folder, "textures", `${texture}.jpg`));
const sizeOf = (id) => { const s = report[id].size; return { w: s[0] * UNIT, h: s[1] * UNIT, d: s[2] * UNIT }; };

/* ------------------------------------------------------------------ helpers */
const PLAZA = 12; // plaza half size
const R = (deg) => Math.round(deg * Math.PI / 180 * 10000) / 10000;
const r3 = (v) => Math.round(v * 1000) / 1000;
const object = (id, asset, position, options = {}) => {
  const building = asset.startsWith("gs8-building") || asset.startsWith("builtin:gs-");
  const scale = options.scale ?? 1;
  let collider = { enabled: false, center: [0, 0, 0], size: [1, 1, 1] };
  if (!options.tiling && !asset.startsWith("builtin:")) {
    const s = sizeOf(asset);
    collider = { enabled: building || options.collider === true, center: [0, r3(s.h / 2), 0], size: [r3(s.w), r3(s.h), r3(s.d)] };
  } else if (asset.startsWith("builtin:gs-")) collider = { enabled: true, center: [0, 0.5, 0], size: options.builtinSize };
  return {
    id, name: options.name ?? NAMES[asset] ?? asset, category: options.category ?? (asset === "gs8-road-2x2" || asset === "gs8-curb-2x1" ? "ground" : building ? "building" : "prop"),
    asset, position: position.map(r3), rotation: [0, options.rotY ?? 0, 0], scale: [scale, scale, scale], visible: true, locked: false, collider,
    ...(options.when ? { when: options.when } : {}), ...(options.side ? { side: options.side } : {}), ...(options.corner ? { corner: options.corner } : {}),
    ...(options.repeat ? { repeat: options.repeat } : {}), ...(options.stretch ? { stretch: true } : {}), ...(options.tiling ? { tiling: options.tiling } : {}),
  };
};
/** façade building on a closed side, front towards the plaza */
const facade = (preset, side, asset, options = {}) => {
  const { w, d } = sizeOf(asset);
  const scale = options.scale ?? 1;
  const setback = PLAZA + 0.6 + (d * scale) / 2;
  const along = options.along ?? 0;
  const at = { n: [along, 0, -setback], s: [-along, 0, setback], e: [setback, 0, along], w: [-setback, 0, -along] }[side];
  const rotY = { n: 0, s: R(180), e: R(-90), w: R(90) }[side];
  void w;
  return object(`${preset}-facade-${side}${options.suffix ?? ""}`, asset, at, { when: "closed", side, rotY, scale, name: `${NAMES[asset]} · ${side.toUpperCase()}변` });
};
/** corner building (both sides closed), facing the plaza along z */
const corner = (preset, cornerId, asset, options = {}) => {
  const { w, d } = sizeOf(asset);
  const scale = options.scale ?? 1;
  const sx = cornerId.includes("e") ? 1 : -1, sz = cornerId.includes("s") ? 1 : -1;
  const at = [sx * (PLAZA + 0.6 + (w * scale) / 2), 0, sz * (PLAZA + 0.6 + (d * scale) / 2)];
  return object(`${preset}-corner-${cornerId}`, asset, at, { when: "corner", corner: cornerId, rotY: sz > 0 ? R(180) : 0, scale, name: `${NAMES[asset]} · 모서리 ${cornerId.toUpperCase()}` });
};
const builtinCorner = (preset, cornerId, model, height, size) => {
  const sx = cornerId.includes("e") ? 1 : -1, sz = cornerId.includes("s") ? 1 : -1;
  const w = size[0] * height, d = size[1] * height;
  return { ...object(`${preset}-corner-${cornerId}`, `builtin:${model}`, [sx * (PLAZA + 0.6 + w / 2), 0, sz * (PLAZA + 0.6 + d / 2)], { when: "corner", corner: cornerId, rotY: sz > 0 ? R(180) : 0, scale: height, name: `기존 Tripo ${model} · 모서리 ${cornerId.toUpperCase()}`, builtinSize: [size[0], 1, size[1]] }) };
};
const floorObjects = (preset) => [
  object(`${preset}-floor`, "gs8-road-2x2", [0, 0, 0], { tiling: { size: [24, 24], step: [3, 3] }, name: "광장 포석 바닥" }),
  object(`${preset}-pavement`, "gs8-road-2x2", [0, -0.08, 0], { tiling: { size: [48, 48], step: [3, 3] }, name: "보도 (주변 바닥)" }),
  ...["ne", "nw", "se", "sw"].map((c) => object(`${preset}-lamp-${c}`, "gs8-pole", [(c.includes("e") ? 1 : -1) * 10.8, 0, (c.includes("s") ? 1 : -1) * 10.8], { rotY: R(c === "ne" ? 225 : c === "nw" ? 315 : c === "se" ? 135 : 45), name: `가로등 ${c.toUpperCase()}`, collider: true })),
];
const prop = (preset, name, asset, position, rotDeg = 0, extra = {}) => object(`${preset}-${name}`, asset, position, { rotY: R(rotDeg), collider: true, ...extra });

/* ------------------------------------------------------------------ room presets */
const HANOK = [1.222, 1.204], MANSION = [1.145, 0.809];
const presets = {
  start: [
    ...floorObjects("start"),
    facade("start", "n", "gs8-building-01"), facade("start", "e", "gs8-building-05"), facade("start", "s", "gs8-building-04"), facade("start", "w", "gs8-building-02"),
    corner("start", "ne", "gs8-building-02"), corner("start", "nw", "gs8-building-05"), corner("start", "se", "gs8-building-03"), corner("start", "sw", "gs8-building-05"),
    prop("start", "handcart", "gs8-handcart", [-7.5, 0, 7.5], 30), prop("start", "crates", "gs8-baskets-crates", [7.8, 0, 8], -20),
  ],
  rescue: [
    ...floorObjects("rescue"),
    facade("rescue", "n", "gs8-building-06"), facade("rescue", "e", "gs8-building-03"), facade("rescue", "s", "gs8-building-05"), facade("rescue", "w", "gs8-building-04"),
    corner("rescue", "ne", "gs8-building-05"), corner("rescue", "nw", "gs8-building-02"), builtinCorner("rescue", "se", "gs-hanok", 14, HANOK), corner("rescue", "sw", "gs8-building-03"),
    prop("rescue", "stall", "gs8-market-stall", [-8, 0, -8], 45), prop("rescue", "jars", "gs8-jars", [8.2, 0, -8.2], -40), prop("rescue", "basket", "gs8-baskets-crates", [-8.5, 0, 8.2], 160),
  ],
  event: [
    ...floorObjects("event"),
    facade("event", "n", "gs8-building-04"), facade("event", "e", "gs8-building-02"), facade("event", "s", "gs8-building-01"), facade("event", "w", "gs8-building-05"),
    corner("event", "ne", "gs8-building-03"), corner("event", "nw", "gs8-building-05"), corner("event", "se", "gs8-building-02"), builtinCorner("event", "sw", "gs-mansion", 19, MANSION),
    prop("event", "fountain", "gs8-fountain", [8.4, 0, -8.4], -45), prop("event", "wall", "gs8-brick-wall", [-8.6, 0, -8.6], 45), prop("event", "jar", "gs8-jar-large", [-8.5, 0, 8.3], 0),
  ],
  final: [
    ...floorObjects("final"),
    facade("final", "n", "gs8-building-07", { scale: 0.7 }), facade("final", "e", "gs8-building-08", { scale: 0.62 }), facade("final", "s", "gs8-building-03"), facade("final", "w", "gs8-building-08", { scale: 0.62 }),
    corner("final", "ne", "gs8-building-04"), corner("final", "nw", "gs8-building-04"), corner("final", "se", "gs8-building-05"), corner("final", "sw", "gs8-building-02"),
    prop("final", "tree-a", "gs8-tree", [-8.2, 0, -8.6], 20), prop("final", "tree-b", "gs8-tree", [8.4, 0, -8.2], -150), prop("final", "post-a", "gs8-stone-post", [-9.6, 0, 8.6]), prop("final", "post-b", "gs8-stone-post", [9.6, 0, 8.6]),
  ],
  combat: [
    ...floorObjects("combat"),
    facade("combat", "n", "gs8-building-03"), facade("combat", "e", "gs8-building-01"), facade("combat", "s", "gs8-building-02"), facade("combat", "w", "gs8-building-04"),
    builtinCorner("combat", "ne", "gs-hanok", 14, HANOK), corner("combat", "nw", "gs8-building-05"), corner("combat", "se", "gs8-building-05"), corner("combat", "sw", "gs8-building-03"),
    prop("combat", "crate-a", "gs8-crate", [-9, 0, -8.6], 15), prop("combat", "crate-b", "gs8-crate", [-7.7, 0, -9.3], -25), prop("combat", "bicycle", "gs8-bicycle", [9.2, 0, 7.6], 80),
  ],
  elite: [
    ...floorObjects("elite"),
    facade("elite", "n", "gs8-building-02"), facade("elite", "e", "gs8-building-06"), facade("elite", "s", "gs8-building-05"), facade("elite", "w", "gs8-building-03"),
    corner("elite", "ne", "gs8-building-04"), corner("elite", "nw", "gs8-building-01"), corner("elite", "se", "gs8-building-02"), corner("elite", "sw", "gs8-building-05"),
    prop("elite", "oxcart", "gs8-ox-cart", [-7.2, 0, 8.6], 0), prop("elite", "jars", "gs8-jars", [8.4, 0, -8.4], 200),
  ],
  empty: [
    ...floorObjects("empty"),
    facade("empty", "n", "gs8-building-08", { scale: 0.62 }), facade("empty", "e", "gs8-building-04"), facade("empty", "s", "gs8-building-01"), facade("empty", "w", "gs8-building-05"),
    corner("empty", "ne", "gs8-building-03"), builtinCorner("empty", "nw", "gs-mansion", 19, MANSION), corner("empty", "se", "gs8-building-04"), corner("empty", "sw", "gs8-building-02"),
    prop("empty", "bicycle", "gs8-bicycle", [-8.8, 0, -8.2], 30), prop("empty", "jar", "gs8-jar-large", [8.8, 0, 8.6], 0),
  ],
};

/* ------------------------------------------------------------------ corridor preset (+Z = along the street, 0 = middle) */
const sideBuilding = (id, asset, side) => {
  const { d } = sizeOf(asset);
  const x = (PLAZA + 0.6 + d / 2) * (side === "r" ? 1 : -1);
  return object(id, asset, [x, 0, 0], { repeat: 24, rotY: side === "r" ? R(-90) : R(90), name: `${NAMES[asset]} · 길 ${side === "r" ? "오른쪽" : "왼쪽"}` });
};
presets.street = [
  object("street-floor", "gs8-road-2x2", [0, 0, 0], { tiling: { size: [18, 1], step: [3, 3] }, stretch: true, name: "통로 포석 바닥" }),
  object("street-pavement", "gs8-road-2x2", [0, -0.08, 0], { tiling: { size: [48, 1], step: [3, 3] }, stretch: true, name: "통로 보도" }),
  object("street-curb-r", "gs8-curb-2x1", [9.75, 0.02, 0], { tiling: { size: [1.5, 1], step: [1.5, 3] }, stretch: true, name: "연석 (오른쪽)" }),
  object("street-curb-l", "gs8-curb-2x1", [-9.75, 0.02, 0], { tiling: { size: [1.5, 1], step: [1.5, 3] }, stretch: true, name: "연석 (왼쪽)" }),
  object("street-lamp-r", "gs8-pole", [10.9, 0, 0], { repeat: 24, rotY: R(180), name: "가로등 (오른쪽)", collider: true }),
  object("street-lamp-l", "gs8-pole", [-10.9, 0, 12], { repeat: 24, rotY: 0, name: "가로등 (왼쪽)", collider: true }),
  sideBuilding("street-building-r", "gs8-building-02", "r"),
  sideBuilding("street-building-l", "gs8-building-05", "l"),
];

/* ------------------------------------------------------------------ environment (sunset) */
const environment = {
  sky: "sunset",
  skyTop: "#5d6aa6", skyMid: "#d08fa2", skyHorizon: "#f2a86e", sunGlow: "#ffcf86",
  sunAzimuth: 255, sunElevation: 14,
  ambientColor: "#ffe6d6", ambientGroundColor: "#6e5a64", ambientIntensity: 2.15,
  sunColor: "#ffc993", sunIntensity: 1.75,
  fogColor: "#c6a9b4", fogNear: 70, fogFar: 235,
  groundColor: "#6f6660",
};

const data = { schemaVersion: 2, dungeonId: "unit3-floor-8", streetMode: "data", assets, presets, instanceOverrides: {}, modelReplacements: {}, environment };
fs.writeFileSync(path.join(folder, "dungeon.json"), `${JSON.stringify(data, null, 2)}\n`);
console.log(`dungeon.json: ${assets.length} assets, ${Object.values(presets).flat().length} preset objects, textures ${[...usedTextures].join(", ")}`);
