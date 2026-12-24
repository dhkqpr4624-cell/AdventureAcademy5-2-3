import { readFileSync } from "node:fs";
import { dungeonDialogue } from "./game/dungeon/dungeonDialogue";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { migrateLegacyUnit3Save } from "./save/SaveManager";
import { LEGACY_MIGRATION_DONE_KEY, LEGACY_UNIT3_SAVE_STORAGE_KEYS, SAVE_STORAGE_KEYS, UNIT2_SAVE_STORAGE_KEYS } from "./save/saveConstants";

/**
 * Final hotfix (release stabilization): the two approved dialogue corrections, the equipped weapon's name in the
 * attack narration, the number-only floor grid, the Floor 10 weapon HUD's on-demand rendering, the Unit 3 camp's
 * full-width fit on narrow screens, the portrait hint, Korean word-wrapping, and that opening the title on a first
 * launch writes nothing to storage.
 */
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3FinalHotfixChecks] ${message}`);
}
const src = (path: string) => readFileSync(`${process.cwd()}/src/${path}`, "utf8");

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(key: string) { return this.map.has(key) ? this.map.get(key)! : null; }
  key(index: number) { return [...this.map.keys()][index] ?? null; }
  removeItem(key: string) { this.map.delete(key); }
  setItem(key: string, value: string) { this.map.set(key, String(value)); }
  keys() { return [...this.map.keys()].sort(); }
}

export function runChapter3FinalHotfixChecks() {
  /* 6.1 the two approved corrections — and nothing else in those lines */
  const floor1 = src("data/chapter3/floor1Stories.ts");
  assert(floor1.includes("가지고 있는 출입증을 다시 봐라. 그것은 분명 이 시대의 물건이 아니다."), "Kaiden's line uses 「가지고 있는 출입증」");
  assert(!floor1.includes("가지고 계신 출입증"), "the old 「가지고 계신」 wording is gone");
  assert(floor1.includes("얼마 전에 갈색머리 여성 의병에게 도움을 받은 적이 있습니다."), "Minsu's line uses 「갈색머리」");
  assert(!floor1.includes("갈 색머리"), "the 「갈 색머리」 typo is gone");

  /* 5 weapon name in the attack narration (particle by the name's last syllable) */
  const swing = (actor: string, weaponId: string | null) => dungeonDialogue.swingSword(actor, weaponId ? getItemDefinition(weaponId)?.name ?? null : null);
  assert(dungeonDialogue.swingSword("민수", "의병의 환도") === "민수가 의병의 환도를 휘두른다.", "vowel-final player + consonant-final weapon");
  assert(dungeonDialogue.swingSword("백란", "제헌헌법 법봉") === "백란이 제헌헌법 법봉을 휘두른다.", "consonant-final player");
  assert(dungeonDialogue.swingSword("하루", "애국계몽 만년필") === "하루가 애국계몽 만년필을 휘두른다.", "weapon ending in 필");
  assert(dungeonDialogue.swingSword("하루", null) === "하루가 지팡이를 휘두른다." && dungeonDialogue.swingSword("하루", "  ") === "하루가 지팡이를 휘두른다.", "no weapon → the old 지팡이 line");
  assert(swing("하루", "weapon-uibyeong-hwando") === "하루가 의병의 환도를 휘두른다.", "an item id resolves to its Korean display name");
  assert(swing("하루", "no-such-item") === "하루가 지팡이를 휘두른다.", "unknown item → 지팡이");
  const dungeon = src("screens/DungeonScreen/DungeonScreen.tsx");
  assert(/equippedItemIds\.weaponSkin[\s\S]{0,200}getItemDefinition\(swingWeaponId\)\?\.name[\s\S]{0,200}swingSword\(playerState\.name \|\| DEFAULT_PLAYER_NAME, swingWeaponName\)/.test(dungeon), "the dungeon passes the equipped weapon's display name");
  assert(!/swingSword\(playerState\.name \|\| DEFAULT_PLAYER_NAME\)\)/.test(dungeon), "no call left without the weapon name");

  /* 4 floor select: number-only grid, full title in the info line + aria-label */
  const camp = src("screens/Chapter3BaseCamp/Chapter3BaseCampScreen.tsx");
  assert(camp.includes('className="chapter3-floor-select-list is-number-grid"'), "floor list is the number grid");
  assert(camp.includes('label.replace(/^던전\\s*/, "")') || /replace\(\/\^던전\\s\*\/, ""\)/.test(camp), "buttons show 「N층」 only");
  assert(camp.includes("aria-label={`${CAMP_FLOOR_INFO[floorId].label} · ${CAMP_FLOOR_INFO[floorId].title}`}"), "full name stays in the accessible name");
  assert(camp.includes('className="chapter3-floor-select-info" aria-live="polite"'), "info line under the grid");
  const css = src("styles/chapter3.css");
  assert(/\.chapter3-floor-select-list\.is-number-grid\s*\{[^}]*grid-template-columns:\s*repeat\(5, minmax\(0, 1fr\)\)/.test(css), "5 columns");
  assert(/min-height:\s*52px/.test(css), "touch-sized buttons");

  /* 2 narrow screens: Unit 3 camp fits the full world width, Unit 1/2 camps unchanged */
  const viewport = src("screens/BaseCampScreen/BaseCampViewport.tsx");
  assert(/if \(fitWorldWidth\) return viewport\.width \/ map\.worldWidth;/.test(viewport) && /Math\.max\(viewport\.width \/ map\.worldWidth, viewport\.height \/ map\.worldHeight\)/.test(viewport), "cover by default, full width when asked");
  assert(camp.includes("fitWorldWidth") && camp.includes('letterboxColor="rgb(36, 126, 218)"'), "Unit 3 camp opts in");
  assert(!src("game/story/BaseCampStoryAdapter.tsx").includes("fitWorldWidth"), "Unit 1/2 story camp does not");
  assert(src("app/App.tsx").includes("<OrientationHint />") && /@media \(orientation: portrait\) and \(max-width: 1024px\)/.test(css), "portrait hint only on portrait screens");
  assert(!/screen\.orientation\.lock|requestFullscreen/.test(src("components/OrientationHint.tsx")), "no orientation lock / fullscreen");
  assert(/\.question-screen \.question-option,[\s\S]{0,120}word-break: keep-all/.test(css), "Korean options wrap between words");

  /* 1 Floor 10 weapon HUD renders on demand */
  const parts = src("game/chapter3/floor10/Floor10Parts.tsx");
  assert(/if \(weapon\.isPlaying \|\| r > 0\) busyFrames = 12;/.test(parts) && /if \(busyFrames > 0 \|\| idleTick % 15 === 0\) \{ renderer\.render\(scene, camera\)/.test(parts), "idle weapon HUD is not redrawn every frame");
  assert(/try \{ renderer = new THREE\.WebGLRenderer\([^)]*\); \} catch \{ return; \}/.test(parts), "no WebGL → the Floor 10 battle goes on without the weapon overlay");
  const boundary = src("components/ErrorBoundary.tsx");
  assert(boundary.includes("canCreateWebGLContext()") && boundary.includes("3D 화면(WebGL)을 켤 수 없습니다"), "the error screen names a missing WebGL");
  assert(parts.indexOf("let busyFrames") < parts.indexOf("const resize = () =>"), "busyFrames declared before resize uses it");

  /* 3 first launch: opening the title writes nothing; old data handling unchanged */
  const fresh = new MemoryStorage();
  migrateLegacyUnit3Save(fresh);
  assert(fresh.length === 0, "a first launch with no old data leaves storage empty");
  const withUnit2 = new MemoryStorage();
  UNIT2_SAVE_STORAGE_KEYS.forEach((key) => withUnit2.setItem(key, "{\"unit\":2}"));
  migrateLegacyUnit3Save(withUnit2);
  assert(withUnit2.keys().join() === [...UNIT2_SAVE_STORAGE_KEYS].sort().join(), "Unit 2 keys alone: nothing written, nothing changed");
  const legacyOther = new MemoryStorage();
  legacyOther.setItem(LEGACY_UNIT3_SAVE_STORAGE_KEYS.main, JSON.stringify({ unit: 2 }));
  migrateLegacyUnit3Save(legacyOther);
  assert(legacyOther.getItem(SAVE_STORAGE_KEYS.main) === null && legacyOther.getItem(LEGACY_MIGRATION_DONE_KEY) === "1", "non-Unit-3 data under the old keys is never copied (marker set as before)");
  assert(legacyOther.getItem(LEGACY_UNIT3_SAVE_STORAGE_KEYS.main) === JSON.stringify({ unit: 2 }), "old keys untouched");
}
