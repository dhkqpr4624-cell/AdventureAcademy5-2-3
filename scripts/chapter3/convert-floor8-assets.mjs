// Art pipeline (offline, run once) — Phase 9 Hotfix 1: Dungeon 8 assets ("Architecture.zip", "StreetPropsHD.zip").
//   node scripts/chapter3/convert-floor8-assets.mjs <three-root> <unzipped-root> <outDir> <texmeans.json>
// <three-root> is a three r181 folder (build/ + examples/jsm/). No browser needed.
//
// Every FBX (cm, Y-up) becomes
//   <outDir>/models/<id>/<id>.glb       — the full mesh, one primitive per material, welded, KHR_mesh_quantization
//                                          (int16 positions / int8 normals), metres; textured materials point at the
//                                          shared ../../textures/<Kind>.jpg (BaseColor only — the game uses simple lit
//                                          shading, so ORM / Height / Normal maps are not shipped)
//   <outDir>/models/<id>/<id>-far.glb   — a distant LOD: vertex-clustered (~6–12 % of the triangles), one material,
//                                          vertex colours = the material colour / texture mean
// Materials follow the asset README: "<Kind>_<hex>" uses textures/<Kind>_BaseColor (the hex is only Blender's viewport
// colour, so the texture is not tinted), "Paint_<hex>" is a plain colour. Metallic is dropped (no environment map in
// the dungeon — metallic paint would render black).
import fs from "node:fs";
import path from "node:path";

const [threeRoot, srcRoot, outDir, meansPath] = process.argv.slice(2);
if (!threeRoot || !srcRoot || !outDir || !meansPath) throw new Error("usage: convert-floor8-assets.mjs <three-root> <src-root> <outDir> <texmeans.json>");
const THREE = await import(path.join(threeRoot, "build/three.module.js"));
const { FBXLoader } = await import(path.join(threeRoot, "examples/jsm/loaders/FBXLoader.js"));
const MEANS = JSON.parse(fs.readFileSync(meansPath, "utf8"));
const TEXTURED = new Set(Object.keys(MEANS));

export const JOBS = [
  ...["01", "02", "03", "04", "05", "06", "07", "08"].map((n) => ({ id: `gs8-building-${n}`, fbx: `arch/FBX/${n}.fbx` })),
  ...[
    ["pole", "01_Pole"], ["wires", "02_Wires"], ["road-2x2", "03_Road_2x2"], ["curb-2x1", "04_Curb_2x1"],
    ["sign-barber", "05_Barber"], ["sign-bookshop", "05_Bookshop"], ["sign-general-store", "05_GeneralStore"], ["sign-haircut", "05_Haircut"],
    ["bicycle", "06_Bicycle"], ["handcart", "06_Handcart"], ["ox-cart", "07_Set"], ["market-stall", "08_Market"],
    ["jars", "09_Set"], ["jar-large", "09_Jar1"], ["baskets-crates", "10_Set"], ["crate", "10_Crate2"],
    ["fountain", "11_Fountain"], ["stone-post", "11_StonePost"], ["brick-wall", "12_BrickWall"], ["tree", "12_Tree"],
  ].map(([id, file]) => ({ id: `gs8-${id}`, fbx: `props/FBX/${file}.fbx` })),
];

const manager = new THREE.LoadingManager();
manager.setURLModifier(() => "data:,");
THREE.TextureLoader.prototype.load = function load() { return new THREE.Texture(); };
const loader = new FBXLoader(manager);

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexRgb = (hex) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const kindOf = (name) => { const [kind, hex] = name.split("_"); return { kind: TEXTURED.has(kind) ? kind : "Paint", hex: (hex ?? "888888").slice(0, 6) }; };

/** world-space triangles grouped by material name: { name → { pos: number[], nrm: number[], uv: number[] } } */
function collect(object) {
  object.updateMatrixWorld(true);
  const groups = new Map();
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  object.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const ranges = g.groups.length ? g.groups : [{ start: 0, count: g.index ? g.index.count : g.attributes.position.count, materialIndex: 0 }];
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (const range of ranges) {
      const name = materials[range.materialIndex ?? 0]?.name ?? "Paint_888888";
      if (!groups.has(name)) groups.set(name, { pos: [], nrm: [], uv: [] });
      const out = groups.get(name);
      for (let k = range.start; k < range.start + range.count; k += 1) {
        const i = g.index ? g.index.getX(k) : k;
        p.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld).multiplyScalar(0.01); // cm → m
        out.pos.push(p.x, p.y, p.z);
        if (N) { n.fromBufferAttribute(N, i).applyMatrix3(normalMatrix).normalize(); out.nrm.push(n.x, n.y, n.z); } else out.nrm.push(0, 1, 0);
        out.uv.push(U ? U.getX(i) : 0, U ? 1 - U.getY(i) : 0); // glTF uv origin: top-left
      }
    }
  });
  return groups;
}

/**
 * Near-LOD reduction by vertex clustering inside (material, normal bucket): these models are box-mapped (the UVs are
 * world-projected per face axis), so corners of one bucket that fall in the same small cell share their position, UV
 * and normal without stretching the texture. Removes sub-centimetre detail (bolts, mouldings) only.
 */
function clusterNear(group, cell) {
  if (!cell) return group;
  const out = { pos: [], nrm: [], uv: [] };
  const cells = new Map(); const acc = [];
  const count = group.pos.length / 3;
  const ids = new Int32Array(count);
  for (let i = 0; i < count; i += 1) {
    const nx = group.nrm[i * 3], ny = group.nrm[i * 3 + 1], nz = group.nrm[i * 3 + 2];
    const bucket = [nx, ny, nz].map((v) => (v > 0.5 ? 1 : v < -0.5 ? -1 : 0)).join("");
    const k = `${Math.floor(group.pos[i * 3] / cell)},${Math.floor(group.pos[i * 3 + 1] / cell)},${Math.floor(group.pos[i * 3 + 2] / cell)}|${bucket}`;
    let v = cells.get(k);
    if (v === undefined) { v = acc.length; cells.set(k, v); acc.push([0, 0, 0, 0, 0, 0, 0, 0, 0]); }
    const a = acc[v];
    a[0] += group.pos[i * 3]; a[1] += group.pos[i * 3 + 1]; a[2] += group.pos[i * 3 + 2];
    a[3] += nx; a[4] += ny; a[5] += nz; a[6] += group.uv[i * 2]; a[7] += group.uv[i * 2 + 1]; a[8] += 1;
    ids[i] = v;
  }
  const seen = new Set();
  for (let t = 0; t < count / 3; t += 1) {
    const [a, b, c] = [ids[t * 3], ids[t * 3 + 1], ids[t * 3 + 2]];
    if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(",");
    if (seen.has(key)) continue; seen.add(key);
    for (const v of [a, b, c]) {
      const s = acc[v]; const l = Math.hypot(s[3], s[4], s[5]) || 1;
      out.pos.push(s[0] / s[8], s[1] / s[8], s[2] / s[8]); out.nrm.push(s[3] / l, s[4] / l, s[5] / l); out.uv.push(s[6] / s[8], s[7] / s[8]);
    }
  }
  return out;
}

/** welds identical corners (quantised key) → indexed primitive */
function weld(group) {
  const map = new Map(); const pos = [], nrm = [], uv = [], index = [];
  const count = group.pos.length / 3;
  for (let i = 0; i < count; i += 1) {
    const k = [
      Math.round(group.pos[i * 3] * 2000), Math.round(group.pos[i * 3 + 1] * 2000), Math.round(group.pos[i * 3 + 2] * 2000),
      Math.round(group.nrm[i * 3] * 100), Math.round(group.nrm[i * 3 + 1] * 100), Math.round(group.nrm[i * 3 + 2] * 100),
      Math.round(group.uv[i * 2] * 4000), Math.round(group.uv[i * 2 + 1] * 4000),
    ].join(",");
    let v = map.get(k);
    if (v === undefined) {
      v = pos.length / 3; map.set(k, v);
      pos.push(group.pos[i * 3], group.pos[i * 3 + 1], group.pos[i * 3 + 2]);
      nrm.push(group.nrm[i * 3], group.nrm[i * 3 + 1], group.nrm[i * 3 + 2]);
      uv.push(group.uv[i * 2], group.uv[i * 2 + 1]);
    }
    index.push(v);
  }
  return { pos, nrm, uv, index };
}

const bounds = (arrays) => {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const array of arrays) for (let i = 0; i < array.length; i += 1) { const a = i % 3; if (array[i] < min[a]) min[a] = array[i]; if (array[i] > max[a]) max[a] = array[i]; }
  return { min, max };
};

const UV_RANGE = 32;
/* ------------------------------------------------------------------ GLB writer (quantised) */
function writeGlb(file, prims, materials, images) {
  // shared quantisation frame for the node: int16 normalized positions, node scale/translation dequantise
  const { min, max } = bounds(prims.map((prim) => prim.pos));
  const center = min.map((v, a) => (v + max[a]) / 2);
  const half = min.map((v, a) => Math.max(1e-4, (max[a] - v) / 2));
  const chunks = []; let byteLength = 0;
  const bufferViews = [], accessors = [];
  const push = (bytes, target, byteStride) => {
    const pad = (4 - (byteLength % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); byteLength += pad; }
    bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length, ...(target ? { target } : {}), ...(byteStride ? { byteStride } : {}) });
    chunks.push(bytes); byteLength += bytes.length;
    return bufferViews.length - 1;
  };
  const meshPrims = prims.map((prim) => {
    const n = prim.pos.length / 3;
    const P = Buffer.alloc(n * 8), N = Buffer.alloc(n * 4);
    const qmin = [32767, 32767, 32767], qmax = [-32767, -32767, -32767];
    for (let i = 0; i < n; i += 1) {
      for (let a = 0; a < 3; a += 1) {
        const q = Math.max(-32767, Math.min(32767, Math.round(((prim.pos[i * 3 + a] - center[a]) / half[a]) * 32767)));
        P.writeInt16LE(q, i * 8 + a * 2); qmin[a] = Math.min(qmin[a], q); qmax[a] = Math.max(qmax[a], q);
        N.writeInt8(Math.max(-127, Math.min(127, Math.round((prim.nrm?.[i * 3 + a] ?? 0) * 127))), i * 4 + a);
      }
    }
    const attributes = {};
    accessors.push({ bufferView: push(P, 34962, 8), componentType: 5122, normalized: true, count: n, type: "VEC3", min: qmin, max: qmax });
    attributes.POSITION = accessors.length - 1;
    if (prim.nrm) { accessors.push({ bufferView: push(N, 34962, 4), componentType: 5120, normalized: true, count: n, type: "VEC3" }); attributes.NORMAL = accessors.length - 1; }
    if (prim.uv) {
      // int16 normalized UVs; materials scale them back with KHR_texture_transform (UV_RANGE)
      const U = Buffer.alloc(n * 4); prim.uv.forEach((v, i) => U.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round((v / UV_RANGE) * 32767))), i * 2));
      accessors.push({ bufferView: push(U, 34962, 4), componentType: 5122, normalized: true, count: n, type: "VEC2" }); attributes.TEXCOORD_0 = accessors.length - 1;
    }
    if (prim.color) {
      const C = Buffer.alloc(n * 8); for (let i = 0; i < n; i += 1) for (let a = 0; a < 3; a += 1) C.writeUInt16LE(Math.round(prim.color[i * 3 + a] * 65535), i * 8 + a * 2);
      accessors.push({ bufferView: push(C, 34962, 8), componentType: 5123, normalized: true, count: n, type: "VEC3" }); attributes.COLOR_0 = accessors.length - 1;
    }
    const big = n > 65535;
    const I = Buffer.alloc(prim.index.length * (big ? 4 : 2));
    prim.index.forEach((v, i) => (big ? I.writeUInt32LE(v, i * 4) : I.writeUInt16LE(v, i * 2)));
    accessors.push({ bufferView: push(I, 34963), componentType: big ? 5125 : 5123, count: prim.index.length, type: "SCALAR" });
    return { attributes, indices: accessors.length - 1, material: prim.material };
  });
  const json = {
    asset: { version: "2.0", generator: "AdventureAcademy convert-floor8-assets" },
    extensionsUsed: ["KHR_mesh_quantization", ...(images.length ? ["KHR_texture_transform"] : [])], extensionsRequired: ["KHR_mesh_quantization"],
    scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: path.basename(file, ".glb"), mesh: 0, translation: center, scale: half }],
    meshes: [{ primitives: meshPrims }],
    materials, buffers: [{ byteLength }], bufferViews, accessors,
    ...(images.length ? { images: images.map((uri) => ({ uri })), samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }], textures: images.map((_, i) => ({ sampler: 0, source: i })) } : {}),
  };
  const bin = Buffer.concat(chunks);
  let jsonBuf = Buffer.from(JSON.stringify(json)); jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc((4 - (jsonBuf.length % 4)) % 4, 0x20)]);
  const binBuf = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const header = Buffer.alloc(12); header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + binBuf.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonBuf.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(binBuf.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  fs.writeFileSync(file, Buffer.concat([header, jh, jsonBuf, bh, binBuf]));
  return { min, max };
}

/** vertex clustering far LOD (one primitive, vertex colours) */
function clusterLod(groups, cellsAcross) {
  const { min, max } = bounds([...groups.values()].map((g) => g.pos));
  const cell = Math.max(...max.map((v, a) => v - min[a])) / cellsAcross;
  const cells = new Map(); const index = [];
  const sum = []; // per output vertex: [x,y,z,r,g,b,count]
  for (const [name, g] of groups) {
    const { kind, hex } = kindOf(name);
    const rgb = hexRgb(kind === "Paint" ? hex : MEANS[kind]).map(srgbToLinear);
    const tri = g.pos.length / 9;
    for (let t = 0; t < tri; t += 1) {
      const ids = [];
      for (let c = 0; c < 3; c += 1) {
        const o = (t * 3 + c) * 3;
        const k = [0, 1, 2].map((a) => Math.floor((g.pos[o + a] - min[a]) / cell)).join(",") + `|${name}`;
        let v = cells.get(k);
        if (v === undefined) { v = sum.length; cells.set(k, v); sum.push([0, 0, 0, 0, 0, 0, 0]); }
        const s = sum[v]; s[0] += g.pos[o]; s[1] += g.pos[o + 1]; s[2] += g.pos[o + 2]; s[3] += rgb[0]; s[4] += rgb[1]; s[5] += rgb[2]; s[6] += 1;
        ids.push(v);
      }
      if (ids[0] !== ids[1] && ids[1] !== ids[2] && ids[0] !== ids[2]) index.push(...ids);
    }
  }
  // drop duplicate triangles (same vertex set)
  const seen = new Set(); const dedup = [];
  for (let i = 0; i < index.length; i += 3) { const key = index.slice(i, i + 3).sort((a, b) => a - b).join(","); if (seen.has(key)) continue; seen.add(key); dedup.push(index[i], index[i + 1], index[i + 2]); }
  const pos = sum.flatMap((s) => [s[0] / s[6], s[1] / s[6], s[2] / s[6]]);
  const color = sum.flatMap((s) => [s[3] / s[6], s[4] / s[6], s[5] / s[6]].map((c) => Math.min(1, c))); // linear (glTF COLOR_0)
  // flat-ish normals from the triangles
  const nrm = new Array(pos.length).fill(0);
  for (let i = 0; i < dedup.length; i += 3) {
    const [a, b, c] = dedup.slice(i, i + 3).map((v) => new THREE.Vector3(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]));
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    for (const v of dedup.slice(i, i + 3)) { nrm[v * 3] += n.x; nrm[v * 3 + 1] += n.y; nrm[v * 3 + 2] += n.z; }
  }
  for (let v = 0; v < nrm.length / 3; v += 1) { const l = Math.hypot(nrm[v * 3], nrm[v * 3 + 1], nrm[v * 3 + 2]) || 1; nrm[v * 3] /= l; nrm[v * 3 + 1] /= l; nrm[v * 3 + 2] /= l; }
  return { pos, nrm, color, index: dedup, material: 0 };
}

const report = {};
for (const job of JOBS) {
  const buffer = fs.readFileSync(path.join(srcRoot, job.fbx));
  const object = loader.parse(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length), "");
  const groups = collect(object);
  const images = []; const materials = []; const prims = [];
  for (const [name, group] of groups) {
    const { kind, hex } = kindOf(name);
    let material;
    if (kind === "Paint") {
      material = { name, pbrMetallicRoughness: { baseColorFactor: [...hexRgb(hex).map(srgbToLinear), 1], metallicFactor: 0, roughnessFactor: 0.8 } };
    } else {
      const uri = `../../textures/${kind}.jpg`;
      if (!images.includes(uri)) images.push(uri);
      material = { name, pbrMetallicRoughness: { baseColorTexture: { index: images.indexOf(uri), extensions: { KHR_texture_transform: { scale: [UV_RANGE, UV_RANGE] } } }, metallicFactor: 0, roughnessFactor: kind === "Glass" ? 0.35 : 0.82 } };
    }
    materials.push(material);
    prims.push({ ...weld(clusterNear(group, job.id.startsWith("gs8-building") ? Number(process.env.NEAR_CELL ?? 0.05) : 0.008)), material: materials.length - 1 });
  }
  const dir = path.join(outDir, "models", job.id);
  fs.mkdirSync(dir, { recursive: true });
  const nearFile = path.join(dir, `${job.id}.glb`);
  const { min, max } = writeGlb(nearFile, prims, materials, images);
  const nearTris = prims.reduce((s, p) => s + p.index.length / 3, 0);
  const isBuilding = job.id.startsWith("gs8-building");
  const triSource = [...groups.values()].reduce((s, g) => s + g.pos.length / 9, 0);
  let far = null;
  if (triSource > 2000) {
    const lod = clusterLod(groups, isBuilding ? 80 : 26);
    const farFile = path.join(dir, `${job.id}-far.glb`);
    writeGlb(farFile, [lod], [{ name: "far", pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.9 } }], []);
    far = { file: `${job.id}-far.glb`, triangles: lod.index.length / 3, bytes: fs.statSync(farFile).size };
  }
  report[job.id] = {
    source: job.fbx, triangles: nearTris, bytes: fs.statSync(nearFile).size, textures: images.map((uri) => path.basename(uri, ".jpg")),
    size: max.map((v, a) => +(v - min[a]).toFixed(3)), min: min.map((v) => +v.toFixed(3)), far,
  };
  console.log(job.id, JSON.stringify(report[job.id]));
}
fs.writeFileSync(path.join(outDir, "convert-report.json"), `${JSON.stringify(report, null, 1)}\n`);
