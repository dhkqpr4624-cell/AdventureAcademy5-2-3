import * as THREE from "three";
import { applySaveDataToGameState, createSaveDataFromGameState, migrateRetiredFloor5Rifle, type GameSaveState } from "./save/saveStateAdapter";
import { createDungeonRun } from "./game/dungeon/generation/floor1DungeonRuntime";
import { getItemDefinition } from "./game/inventory/itemDefinitions";
import { calculatePlayerMaxHp } from "./game/inventory/inventoryState";
import { findCartRoomId } from "./game/chapter3/unit3Floor1";
import { UNIT3_FLOOR5_ID, UNIT3_FLOOR5_QUEST_ID, UNIT3_FLOOR5_TITLE } from "./game/chapter3/unit3Floor5";
import {
  UNIT3_FLOOR6_ACHIEVEMENT, UNIT3_FLOOR6_FLAGS, UNIT3_FLOOR6_ID, UNIT3_FLOOR6_MONSTER_IDS, UNIT3_FLOOR6_PLAIN_DEAD_END_ID,
  UNIT3_FLOOR6_REWARD, UNIT3_FLOOR6_STORY_ROOM_IDS, UNIT3_FLOOR6_TITLE, acceptUnit3Floor6Quest, completeUnit3Floor6Quest, finishUnit3Floor6Run,
  getUnit3Floor6NextStoryIndex, getUnit3Floor6QuestPhase, getUnit3Floor6RoomCompletionFlags, getUnit3Floor6StoryGate, isUnit3Floor6EventRoomDone,
} from "./game/chapter3/unit3Floor6";
import { getUnit3StoryFloor } from "./game/chapter3/unit3StoryFloors";
import { canEnterFinalRoomAfterFullExploration, getUnexploredRoomIds } from "./game/dungeon/dungeonExplorationResolver";
import { getUnit3FloorAchievement } from "./game/chapter3/unit3Achievements";
import { UNIT3_FLOOR6_QUESTIONS_ARE_INTERIM } from "./data/chapter3/floor6Questions";
import { FLOOR_QUESTION_POOLS } from "./data/floorQuestionPools";
import { DUNGEON_FLOOR_TITLES } from "./data/DungeonFloorTitles";
import { UNIT3_FLOOR6_ACTORS, UNIT3_FLOOR6_ALL_STORIES, UNIT3_FLOOR6_MAP_SEGMENTS, UNIT3_FLOOR6_STORY_ROOM_STORIES } from "./data/chapter3/floor6Stories";
import { UNIT3_FLOOR5_FINAL_STORY } from "./data/chapter3/floor5Stories";
import { createUnit3DebugStart } from "./debug/unit3DebugStart";
import { getMonsterVisualDefinition } from "./game/monster/monsterDefinitions";
import { HIDEOUT_LAYOUT, HIDEOUT_MAP, HIDEOUT_PARTY_SOURCE_RATIO, HIDEOUT_PILLAR_SPAN, HIDEOUT_POSES, HIDEOUT_RESTING, hideoutRestingBox } from "./game/chapter3/eventMap/provisionalGovernmentHideout";
import { poseWidth } from "./game/chapter3/eventMap/eventMapActor";
import { createToonShading, createToonGradientTexture, isToonableMaterial } from "./three/toon/toonShading";
import { getUnit3MonsterAttackVfx } from "./game/chapter3/Unit3MonsterAttackVfx";
import { getHopeFloorBestCorrect, getHopeTotal, HOPE_TARGET_QUESTIONS, recordUnit3HopeClear } from "./game/hope/hopeSystem";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`[chapter3Phase7Checks] ${message}`);
}
const steps = (sequence: { scenes: { steps: unknown[] }[] }) => sequence.scenes.flatMap((scene) => scene.steps) as Array<{ type: string; speakerId?: string; text?: string; phase?: string }>;

function floor6Checks() {
  // titles: Floor 5 fixed, Floor 6 = the same + (2)
  assert(UNIT3_FLOOR5_TITLE === "3·1 운동 이후 통치 방식 변화와 달라진 사회 및 생활" && UNIT3_FLOOR6_TITLE === `${UNIT3_FLOOR5_TITLE}(2)`, "floor 5 / 6 titles");
  assert(DUNGEON_FLOOR_TITLES.find((t) => t.floorId === UNIT3_FLOOR5_ID)?.subtitle === UNIT3_FLOOR5_TITLE
    && DUNGEON_FLOOR_TITLES.find((t) => t.floorId === UNIT3_FLOOR6_ID)?.subtitle === UNIT3_FLOOR6_TITLE, "entry titles");
  // monsters + VFX
  assert(getMonsterVisualDefinition(UNIT3_FLOOR6_MONSTER_IDS.register).name === "창씨개명 명부" && getMonsterVisualDefinition(UNIT3_FLOOR6_MONSTER_IDS.enforcer).name === "민족 말살 집행자", "floor 6 monsters");
  assert(getUnit3MonsterAttackVfx(UNIT3_FLOOR6_MONSTER_IDS.register) === "floor1/vfx/ink-splash", "명부 attack = ink");
  // questions: interim, own pool id, 10 for 소망
  assert(!UNIT3_FLOOR6_QUESTIONS_ARE_INTERIM && (FLOOR_QUESTION_POOLS as Record<string, readonly unknown[]>)[UNIT3_FLOOR6_ID]?.length === 16 && HOPE_TARGET_QUESTIONS[UNIT3_FLOOR6_ID] === 10, "floor 6 questions (supplied bank, hotfix 4) / hope 10");

  const floor = getUnit3StoryFloor(UNIT3_FLOOR6_ID)!;
  assert(floor && floor.storyRoomCombat?.[0] && !floor.storyRoomCombat?.[1] && floor.renderFinal && floor.flags.postEventTalk === UNIT3_FLOOR6_FLAGS.story2, "floor 6 registry: event 1 fight, event 2 dialogue, event map final");
  for (let n = 0; n < 6; n += 1) {
    const run = createDungeonRun(UNIT3_FLOOR6_ID, `p7-${n}`);
    const map = floor.prepareMap(run.map, run.seed);
    const room = (id: string) => map.rooms.find((r) => r.id === id)!;
    assert(UNIT3_FLOOR6_STORY_ROOM_IDS.every((id) => room(id).type === "elite" && room(id).eliteConfig?.monsterId === UNIT3_FLOOR6_MONSTER_IDS.enforcer), "event rooms carry the enforcer fight + quiz assignment");
    assert(room(findCartRoomId(map)).combatConfig?.monsterId === UNIT3_FLOOR6_MONSTER_IDS.register && room(UNIT3_FLOOR6_PLAIN_DEAD_END_ID).type === "combat", "rescue fight / plain dead end");
    // dead ends: each event room has exactly one connection (never on the way to anything)
    assert(UNIT3_FLOOR6_STORY_ROOM_IDS.every((id) => map.connections.filter((c) => c.fromRoomId === id || c.toRoomId === id).length === 1), "event rooms are dead ends");
    // full exploration rule (Hotfix 2) opens the final room only after everything
    const final = map.rooms.find((r) => r.isFinalQuestRoom)!;
    const all = Object.fromEntries(map.rooms.map((r) => [r.id, { roomId: r.id, eventCompleted: r.id !== final.id }]));
    assert(canEnterFinalRoomAfterFullExploration(map, all) && !canEnterFinalRoomAfterFullExploration(map, { ...all, [UNIT3_FLOOR6_STORY_ROOM_IDS[1]]: { roomId: UNIT3_FLOOR6_STORY_ROOM_IDS[1], eventCompleted: false } }), "final gate");
  }
  // events in any physical order: B then A → event 1, event 2; no replay; rescue first
  assert(getUnit3Floor6StoryGate(0, {}) !== null && getUnit3Floor6StoryGate(0, { [UNIT3_FLOOR6_FLAGS.researcherRescue]: true }) === null, "rescue before the events");
  const flags: Record<string, boolean> = { [UNIT3_FLOOR6_FLAGS.researcherRescue]: true };
  const visit = (roomIndex: number) => {
    if (isUnit3Floor6EventRoomDone(flags, roomIndex)) return -1;
    const story = getUnit3Floor6NextStoryIndex(flags);
    getUnit3Floor6RoomCompletionFlags(flags, roomIndex).forEach((flag) => { flags[flag] = true; });
    flags[story === 0 ? UNIT3_FLOOR6_FLAGS.story1 : UNIT3_FLOOR6_FLAGS.story2] = true;
    return story;
  };
  assert(visit(1) === 0 && visit(1) === -1 && visit(0) === 1 && getUnit3Floor6NextStoryIndex(flags) === -1 && isUnit3Floor6EventRoomDone(flags, 2), "B → A plays event 1 → event 2, no replay, third dead end not an event room");
  // minimap: one "?" marker for both, "!" for the researcher, no order numbers
  const run = createDungeonRun(UNIT3_FLOOR6_ID, "p7-markers");
  const map = floor.prepareMap(run.map, run.seed);
  const markers = floor.minimapMarkers!(map, {}, {});
  assert(UNIT3_FLOOR6_STORY_ROOM_IDS.every((id) => markers[id].label === "?") && markers[findCartRoomId(map)].label === "!" && !Object.values(markers).some((m) => /\d/.test(m.label)), "minimap markers");

  // quest + rewards (once) + 아론·테오 not rescued / no camp NPC flags
  const debugEarly = createUnit3DebugStart(UNIT3_FLOOR6_ID, "early").state;
  assert(debugEarly.questState[UNIT3_FLOOR5_QUEST_ID] === "completed" && getUnit3Floor6QuestPhase(debugEarly) === "notAccepted", "6층 초반: from the offer");
  assert(getItemQuantity(debugEarly, "armor-independence-uniform") === 1 && getItemQuantity(debugEarly, "weapon-independence-rifle") === 0, "6층 초반: Floor 5 gave the uniform");
  let state = acceptUnit3Floor6Quest(debugEarly);
  assert(getUnit3Floor6QuestPhase(state) === "active" && state.floorUnlockState.unlockedFloorIds.includes(UNIT3_FLOOR6_ID), "accepted / unlocked");
  state = finishUnit3Floor6Run(state);
  const gold = state.playerState.gold;
  const done = completeUnit3Floor6Quest(state);
  assert(done.playerState.gold === gold + 10 && done.achievementReceived[UNIT3_FLOOR6_ACHIEVEMENT.id] && completeUnit3Floor6Quest(done) === done, "rewards once");
  assert(!Object.keys(done.firstObjectiveEventSeen).some((key) => /aron|theo|rescued/i.test(key)), "아론·테오 never marked rescued / joined");
  assert(UNIT3_FLOOR6_ACHIEVEMENT.description === "강제 동원 피해 주민과 소중한 기록을 지키고 아론과 테오를 찾아냈다.", "achievement text");
  const bomb = getItemDefinition(UNIT3_FLOOR6_REWARD.weaponItemId)!;
  assert(bomb.name === "윤봉길의 도시락 폭탄" && bomb.type === "weaponSkin" && !bomb.equipmentStats && bomb.description === "독립운동가 윤봉길이 의거에 사용한 도시락 폭탄."
    && getUnit3FloorAchievement(UNIT3_FLOOR6_ID)?.rewardItemId === bomb.id, "도시락 폭탄: weapon, no stats, special reward");
  // 6층 후반: everything explored except the final room; ready for the door + event map
  const late = createUnit3DebugStart(UNIT3_FLOOR6_ID, "late");
  const lateMap = floor.prepareMap(createDungeonRun(UNIT3_FLOOR6_ID, late.floorRun!.seed).map, late.floorRun!.seed);
  const applied = floor.applyProgress(lateMap, late.floorRun!.roomProgress, late.state.firstObjectiveEventSeen);
  assert(getUnexploredRoomIds(lateMap, applied).length === 0 && !late.state.firstObjectiveEventSeen[UNIT3_FLOOR6_FLAGS.finalStory], "6층 후반: final room open, not seen");
  // hope: Floor 6 adds its own best (max 10), only improvements count
  const cleared = { ...state, clearedFloorIds: [...state.clearedFloorIds, UNIT3_FLOOR6_ID] };
  const before = getHopeTotal(cleared);
  const first = recordUnit3HopeClear(cleared, UNIT3_FLOOR6_ID, 8);
  const lower = recordUnit3HopeClear(first, UNIT3_FLOOR6_ID, 6);
  const capped = recordUnit3HopeClear(lower, UNIT3_FLOOR6_ID, 14);
  assert(getHopeTotal(first) === before + 8 && getHopeTotal(lower) === before + 8 && getHopeTotal(capped) === before + 10 && getHopeFloorBestCorrect(capped, UNIT3_FLOOR6_ID) === 10, "floor 6 소망: +8, lower ignored, capped at 10");
}

function scriptChecks() {
  const all = UNIT3_FLOOR6_ALL_STORIES.flatMap(steps);
  const texts = all.map((step) => step.text ?? "");
  // 카프's duplicated thanks: once
  assert(texts.filter((t) => t.startsWith("그런가요…!")).length === 1, "카프 thanks once");
  // 기록 보관인 before the name, 전형필 after
  const story2 = steps(UNIT3_FLOOR6_STORY_ROOM_STORIES[1]);
  const nameAt = story2.findIndex((s) => s.text?.startsWith("제 이름은 전형필입니다"));
  assert(story2.slice(0, nameAt).every((s) => s.speakerId !== "jeon") && story2.slice(nameAt).every((s) => s.speakerId !== "archivist") && story2[nameAt].speakerId === "jeon", "기록 보관인 → 전형필");
  assert(UNIT3_FLOOR6_ACTORS.theo.portraits.default?.imageUrl?.endsWith("theo-period.png") && UNIT3_FLOOR6_ACTORS.aron.portraits.default?.imageUrl?.endsWith("aron-period.png"), "아론·테오 period portraits");
  assert(!Object.values(UNIT3_FLOOR6_ACTORS).some((a) => a.portraits.default?.imageUrl?.endsWith("/porter.png")), "민수 never reused");
  assert(!texts.some((t) => /창작|가상 인물|※/.test(t)), "no production notice in play");
  assert(UNIT3_FLOOR6_MAP_SEGMENTS.stop.scenes[0].steps.length === 1 && steps(UNIT3_FLOOR6_MAP_SEGMENTS.stop)[0].speakerId === "theo"
    && steps(UNIT3_FLOOR6_MAP_SEGMENTS.stop)[0].text === "잠깐만요, 더 가까이 오지 마십시오!", "테오 stops 루나 (automatic line)");
  // Hotfix 1 script
  assert(texts.includes("우리 민족의 말과 문화, 우리가 누구인지에 대한 생각까지 없애려는 거예요.") && !texts.some((t) => t.includes("민족 말살 통치라고 해요")), "1-1 데네브 line");
  const rescue = all;
  const conceal = rescue.findIndex((s) => s.text === "저희를 경계하시는 것을 이해해요.");
  const recordAt = rescue.findIndex((s) => s.phase === "researcher-record");
  assert(conceal > 0 && rescue[conceal + 1]?.text === "그렇지만 이것을 보고 판단해주시겠어요?" && recordAt === conceal + 2
    && rescue[recordAt + 1]?.text === "만주로 보급품을 보내던 연락원이 준 확인서예요.", "1-2 record appears after 데네브's two lines");
  assert(texts.includes("알겠소, 아직 당신들을 믿을 수는 없지만...") && texts.includes("…우선 나는 이 서적을 맡기러 가야 하오.")
    && !rescue.slice(conceal, rescue.findIndex((s) => s.text === "그곳까지 함께 가 봅시다.")).some((s) => s.text?.includes("전형필")), "1-3 researcher lines, 전형필 not named");
  assert(texts.includes("감사해요. 도움이 되었어요.") && !texts.some((t) => t.includes("알려 주셔서 감사해요")), "1-4 카프 thanks");
  // Floor 5 final now shows 연락원의 확인 기록
  assert(steps(UNIT3_FLOOR5_FINAL_STORY).some((s) => s.phase === "confirm-record"), "floor 5 confirmation record shown");
}

function hideoutChecks() {
  const width = (id: keyof typeof HIDEOUT_POSES) => poseWidth(HIDEOUT_POSES[id]);
  const clear = (group: Record<string, number>, label: string) => {
    const sorted = Object.entries(group).sort((a, b) => a[1] - b[1]);
    for (let i = 1; i < sorted.length; i += 1) {
      const [a, xa] = sorted[i - 1], [b, xb] = sorted[i];
      assert(xb - xa >= (width(a as never) + width(b as never)) / 2, `${label}: ${a} / ${b} do not overlap`);
    }
  };
  clear(HIDEOUT_LAYOUT.entrance, "entrance");
  clear(HIDEOUT_LAYOUT.patriots, "patriots");
  clear(HIDEOUT_LAYOUT.room, "room");
  const p = HIDEOUT_LAYOUT.patriots;
  assert(p.kimgu + width("kimgu") / 2 - (p.luna - width("luna") / 2) <= HIDEOUT_MAP.screenWidth && Math.abs(HIDEOUT_LAYOUT.patriotsCamera - (p.luna + p.kimgu) / 2) < 200, "all eight in one screen");
  const bed = hideoutRestingBox();
  const bedLeft = bed.left + 59 * HIDEOUT_RESTING.scale;
  const T = HIDEOUT_LAYOUT.treatment;
  assert(T.deneb + width("deneb") / 2 < bedLeft && HIDEOUT_LAYOUT.lunaTowardTheo + width("luna") / 2 <= T.deneb - width("deneb") / 2 + 1
    && HIDEOUT_LAYOUT.lunaStop - width("luna") / 2 >= HIDEOUT_LAYOUT.room.guard + width("guard") / 2 - 1, "루나's stop range clear of the guard, 데네브's spot and the bed");
  assert(HIDEOUT_LAYOUT.lunaAutoLineAt < HIDEOUT_LAYOUT.lunaAutoLineClose && HIDEOUT_LAYOUT.lunaStop <= HIDEOUT_LAYOUT.lunaAutoLineClose && HIDEOUT_LAYOUT.lunaAutoLineClose < HIDEOUT_LAYOUT.lunaTowardTheo
    && Math.abs((HIDEOUT_LAYOUT.lunaAutoLineClose - HIDEOUT_LAYOUT.lunaAutoLineAt) / HIDEOUT_LAYOUT.lunaSpeed - 1.75) <= 0.25, "테오's automatic line: shown while 루나 walks, ~1.5–2 s, she stops clear of the guard");
  // resting PNG at the party's source px ratio (not a box fit)
  const ratio = (id: "luna" | "kaiden" | "kaf" | "deneb") => HIDEOUT_POSES[id].visibleH / (HIDEOUT_POSES[id].bottom - HIDEOUT_POSES[id].top);
  assert(Math.abs(HIDEOUT_RESTING.scale - HIDEOUT_PARTY_SOURCE_RATIO) < 1e-9 && (["luna", "kaiden", "kaf", "deneb"] as const).every((id) => Math.abs(ratio(id) - HIDEOUT_RESTING.scale) < 0.03)
    && Math.abs(bed.width / bed.height - HIDEOUT_RESTING.w / HIDEOUT_RESTING.h) < 1e-6, "resting PNG uses the party source ratio, aspect kept");
  const room = HIDEOUT_LAYOUT.room;
  const right = (id: string, x: number) => x - width(id as never) / 2 >= HIDEOUT_PILLAR_SPAN.right;
  assert(Object.entries(room).every(([id, x]) => right(id, x)), "all five stop right of the pillar in the room");
  assert(room.luna < room.kaiden && room.kaiden < room.kaf && room.kaf < room.deneb && room.deneb < room.guard, "room order 루나 → 카이든 → 카프 → 데네브 → 경비");
  // treatment: everyone right of the pillar, no overlaps with 루나 anywhere in her stop range
  assert(right("guard", T.guard) && right("kaiden", T.kaiden), "treatment spots right of the pillar");
  clear({ guard: T.guard, kaiden: T.kaiden, kaf: T.kaf, luna: HIDEOUT_LAYOUT.lunaStop, deneb: T.deneb }, "treatment (luna nearest)");
  clear({ guard: T.guard, kaiden: T.kaiden, kaf: T.kaf, luna: HIDEOUT_LAYOUT.lunaTowardTheo, deneb: T.deneb }, "treatment (luna farthest)");
  assert(bed.left + bed.width <= HIDEOUT_MAP.width && HIDEOUT_LAYOUT.roomCamera - HIDEOUT_MAP.screenWidth / 2 <= room.luna - width("luna") / 2, "room screen holds the bed and everyone");
}

function toonChecks() {
  const toon = createToonShading();
  const texture = new THREE.Texture();
  const shared = new THREE.MeshLambertMaterial({ color: 0x336699, map: texture, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.3 });
  const basic = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5 });
  const marked = new THREE.MeshLambertMaterial(); marked.userData.noToon = true;
  const root = new THREE.Group();
  const meshes = [shared, shared, basic, glass, marked].map((material) => new THREE.Mesh(new THREE.BoxGeometry(), material));
  meshes.forEach((mesh) => root.add(mesh));
  root.add(new THREE.Sprite(new THREE.SpriteMaterial()));
  toon.apply(root);
  const a = meshes[0].material as unknown as THREE.MeshToonMaterial;
  assert(a instanceof THREE.MeshToonMaterial && (a as unknown) === meshes[1].material, "lit material → one shared toon material");
  assert(a.map === texture && a.vertexColors && a.side === THREE.DoubleSide && a.alphaTest === 0.3 && a.color.getHex() === 0x336699 && a.gradientMap, "toon keeps map / color / vertexColors / side / alphaTest");
  assert(meshes[2].material === basic && meshes[3].material === glass && meshes[4].material === marked, "basic / transparent / marked untouched");
  toon.apply(root);
  assert(toon.stats().converted === 1, "no re-creation on later sweeps");
  const gradient = createToonGradientTexture();
  assert(gradient.minFilter === THREE.NearestFilter && gradient.magFilter === THREE.NearestFilter && !gradient.generateMipmaps && gradient.image.width === 3, "3-step gradient, nearest");
  assert(!isToonableMaterial(new THREE.ShaderMaterial()) && !isToonableMaterial(new THREE.MeshToonMaterial()), "shader / toon not converted");
  toon.dispose();
}

function getItemQuantity(state: GameSaveState, id: string) { return Math.max(0, state.inventoryState.items[id] ?? 0); }

function migrationChecks() {
  const base = createUnit3DebugStart(UNIT3_FLOOR6_ID, "early").state;
  // an old save: the rifle owned and equipped, another weapon + an armor kept, reward already claimed
  const old: GameSaveState = {
    ...base,
    inventoryState: {
      items: { ...base.inventoryState.items, "armor-independence-uniform": 0, "weapon-independence-rifle": 1, "weapon-taegeuk-flag": 1, "decor-taken-land-deed": 1 },
      equippedItemIds: { weaponSkin: "weapon-independence-rifle", armor: "decor-taken-land-deed" },
    },
  };
  const loaded = applySaveDataToGameState(createSaveDataFromGameState(old));
  const inv = loaded.inventoryState;
  assert(inv.items["weapon-independence-rifle"] === undefined && inv.items["armor-independence-uniform"] === 1, "rifle → uniform (one)");
  assert(inv.equippedItemIds.weaponSkin !== "weapon-independence-rifle" && inv.equippedItemIds.weaponSkin !== "armor-independence-uniform" && inv.equippedItemIds.weaponSkin !== null, "weapon slot fixed (never the uniform)");
  assert(inv.items["weapon-taegeuk-flag"] === 1 && inv.items["decor-taken-land-deed"] === 1 && inv.equippedItemIds.armor === "decor-taken-land-deed", "other weapons / armor kept");
  assert(loaded.rewardClaimed[`unit3-special-reward:${UNIT3_FLOOR5_ID}`] === old.rewardClaimed[`unit3-special-reward:${UNIT3_FLOOR5_ID}`], "claim record kept");
  const again = applySaveDataToGameState(createSaveDataFromGameState(loaded));
  assert(again.inventoryState.items["armor-independence-uniform"] === 1 && migrateRetiredFloor5Rifle(again.inventoryState) === again.inventoryState, "idempotent, no duplicate");
  // the uniform raises max HP by 10 through the existing armor slot
  const worn = { ...inv, equippedItemIds: { ...inv.equippedItemIds, armor: "armor-independence-uniform" } };
  assert(calculatePlayerMaxHp(worn) === calculatePlayerMaxHp({ ...inv, equippedItemIds: { ...inv.equippedItemIds, armor: null } }) + 10, "uniform +10 max HP");
}

export function runChapter3Phase7Checks() {
  floor6Checks();
  scriptChecks();
  hideoutChecks();
  toonChecks();
  migrationChecks();
}
