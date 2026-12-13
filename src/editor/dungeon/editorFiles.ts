import * as fflateModule from "three/examples/jsm/libs/fflate.module.js";
import {
  DEFAULT_IMPORT_TRANSFORM, dungeonDataRepoPath, parseDungeonVisualOverride, serializeDungeonVisualOverride,
  type DungeonEditorAsset, type DungeonEditorTarget, type DungeonVisualOverride, type EditorCategory, type ModelFormat,
} from "../../three/dungeon/editor/dungeonEditorData";

/**
 * Phase 9B · Dungeon Editor file handling: staging imported files (file picker, folder, drag & drop, ZIP), turning
 * them into assets, and the Export ZIP (repository paths) / its re-import. ZIP = fflate (bundled with three's
 * examples — no extra dependency). Paths are kept relative to the import so FBX / GLTF references still resolve;
 * Windows "\" separators are normalised; every model of one import shares the import folder (no duplicates).
 */
export type StagedFile = { path: string; blob: Blob };

/** The few fflate calls used (typed here: three re-exports fflate, whose own types may not be installed). */
type Zippable = Record<string, Uint8Array | [Uint8Array, { level: number }]>;
type Fflate = {
  zipSync: (data: Zippable) => Uint8Array;
  unzipSync: (data: Uint8Array) => Record<string, Uint8Array>;
  strToU8: (text: string) => Uint8Array;
  strFromU8: (data: Uint8Array) => string;
};
const { zipSync, unzipSync, strToU8 } = fflateModule as unknown as Fflate;
export const MODEL_EXTENSIONS = /\.(fbx|glb|gltf)$/i;
export const IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|tga|gif|bmp|tif|tiff|dds|psd|ktx2?)$/i;

const cleanPath = (path: string) => path.replace(/\\/g, "/").replace(/^\.?\//, "").split("/").filter((part) => part && part !== "." && part !== "..").join("/");
const safeSegment = (segment: string) => segment.replace(/[<>:"|?*\u0000-\u001f]/g, "_").slice(0, 120) || "_";
export const safePath = (path: string) => cleanPath(path).split("/").map(safeSegment).join("/");

export function stageFiles(files: readonly File[]): StagedFile[] {
  return files.map((file) => ({ path: safePath((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name), blob: file }));
}

/** Reads a dropped / picked ZIP. Directory entries and macOS metadata are skipped. */
export async function readZip(file: Blob): Promise<StagedFile[]> {
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()));
  return Object.entries(entries)
    .filter(([path, data]) => !path.endsWith("/") && !path.startsWith("__MACOSX/") && !path.split("/").pop()!.startsWith("._") && data.length > 0)
    .map(([path, data]) => ({ path: safePath(path), blob: new Blob([data.slice().buffer as ArrayBuffer]) }));
}

/** Drops a single common top folder ("house/house.fbx", "house/tex.png" → "house.fbx", "tex.png" keeps folders below). */
export function stripCommonRoot(files: StagedFile[]): StagedFile[] {
  const roots = new Set(files.map((file) => file.path.split("/")[0]));
  if (roots.size !== 1 || files.some((file) => !file.path.includes("/"))) return files;
  return files.map((file) => ({ ...file, path: file.path.split("/").slice(1).join("/") }));
}

const formatOf = (path: string): ModelFormat => /\.glb$/i.test(path) ? "glb" : /\.gltf$/i.test(path) ? "gltf" : "fbx";
const slug = (name: string) => name.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "model";

/** Registers the chosen model files of one import as assets (shared import folder `models/<importId>/`). */
export function createAssetsFromImport(
  staged: StagedFile[], modelPaths: readonly string[], existingIds: ReadonlySet<string>, category: EditorCategory = "building",
): { assets: DungeonEditorAsset[]; files: Map<string, Blob> } {
  const used = new Set(existingIds);
  const unique = (base: string) => { let id = base; for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`; used.add(id); return id; };
  const importId = unique(`import-${slug(modelPaths[0] ?? "model")}`);
  const folder = `models/${importId}`;
  const files = new Map(staged.map((file) => [`${folder}/${file.path}`, file.blob] as const));
  const allPaths = [...files.keys()];
  const assets = modelPaths.map((modelPath): DungeonEditorAsset => {
    const name = modelPath.split("/").pop()!.replace(/\.[^.]+$/, "");
    const format = formatOf(modelPath);
    // a GLB / FBX with embedded data needs only itself; GLTF / FBX with external files get every file of the import
    const entry = `${folder}/${modelPath}`;
    const filesOfAsset = format === "glb" ? [entry, ...allPaths.filter((path) => path !== entry && IMAGE_EXTENSIONS.test(path))] : allPaths;
    return { id: unique(slug(name)), name, category, format, entry, files: filesOfAsset, importTransform: { ...DEFAULT_IMPORT_TRANSFORM } };
  });
  return { assets, files };
}

/* ------------------------------------------------------------------ export / re-import */
export type ExportResult = { blob: Blob; paths: string[]; skipped: string[] };

/**
 * Export Dungeon ZIP: paths are the repository's own (`public/<folder>/dungeon.json`, `public/<folder>/models/…`),
 * so unzipping at the repository root and committing applies it (Vite copies public/ as is; the game resolves
 * the files with the Pages base path). Only this dungeon's folder is written. Files that came from the deployed
 * project and were not changed are left out (`skipped`) unless `includeUnchanged`.
 */
export function buildExportZip(
  target: DungeonEditorTarget, data: DungeonVisualOverride,
  files: ReadonlyMap<string, { bytes: Uint8Array | null; origin: "imported" | "server" }>, includeUnchanged: boolean,
): ExportResult {
  const zip: Zippable = {};
  const paths: string[] = [];
  const skipped: string[] = [];
  const referenced = new Set(data.assets.flatMap((asset) => asset.files));
  const dataPath = dungeonDataRepoPath(target);
  zip[dataPath] = strToU8(serializeDungeonVisualOverride(data));
  paths.push(dataPath);
  for (const path of [...referenced].sort()) {
    const file = files.get(path);
    const repoPath = `public/${target.folder}/${path}`;
    if (!file || !file.bytes || (file.origin === "server" && !includeUnchanged)) { skipped.push(repoPath); continue; }
    zip[repoPath] = [file.bytes, { level: /\.(png|jpe?g|webp|glb|ktx2?)$/i.test(path) ? 0 : 6 }];
    paths.push(repoPath);
  }
  zip["CHANGED_FILES.txt"] = strToU8(`${paths.join("\n")}\n`);
  zip["README_DUNGEON_EDITOR_EXPORT.md"] = strToU8([
    `# ${target.label} — Dungeon Editor Export`,
    "",
    `생성: ${new Date().toLocaleString("ko-KR")}`,
    "",
    "## 적용 방법",
    "1. 이 ZIP을 풉니다.",
    "2. `public/` 폴더를 저장소 루트의 `public/` 위에 그대로 올립니다 (같은 경로에 덮어쓰기).",
    "   GitHub 웹에서는 저장소 → Add file → Upload files 로 `public` 폴더째 끌어다 놓으면 경로가 유지됩니다.",
    "3. 커밋하면 GitHub Pages 빌드가 다시 실행되고, 게임은 던전 입장 시 이 데이터를 자동으로 읽습니다.",
    "   (TypeScript 코드 수정 필요 없음)",
    "",
    "## 포함된 파일",
    ...paths.map((path) => `- ${path}`),
    ...(skipped.length ? ["", "## 포함하지 않은 파일 (이미 배포된 원본과 같음)", ...skipped.map((path) => `- ${path}`)] : []),
    "",
    "이 ZIP은 에디터의 Import ZIP으로 다시 불러와 편집을 이어갈 수 있습니다.",
    "",
  ].join("\n"));
  const bytes = zipSync(zip);
  return { blob: new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/zip" }), paths, skipped };
}

/** Recognises an Export ZIP (or a project backup) of `target` among staged ZIP entries (null = not one). */
export async function readExportedProject(staged: StagedFile[], target: DungeonEditorTarget): Promise<{ data: DungeonVisualOverride; files: Map<string, Blob> } | { error: string } | null> {
  const marker = `${target.folder}/dungeon.json`;
  const dataFile = staged.find((file) => file.path === `public/${marker}` || file.path.endsWith(`/${marker}`) || file.path === marker || file.path === "dungeon.json");
  if (!dataFile) return null;
  const prefix = dataFile.path.slice(0, dataFile.path.length - "dungeon.json".length);
  let raw: unknown;
  try { raw = JSON.parse(await dataFile.blob.text()); } catch { return { error: "dungeon.json을 읽을 수 없습니다." }; }
  const parsed = parseDungeonVisualOverride(raw, target.dungeonId);
  if (!parsed.ok) return { error: parsed.errors.join("\n") };
  const files = new Map<string, Blob>();
  for (const file of staged) if (file.path.startsWith(prefix) && file.path !== dataFile.path) files.set(file.path.slice(prefix.length), file.blob);
  return { data: parsed.data, files };
}

