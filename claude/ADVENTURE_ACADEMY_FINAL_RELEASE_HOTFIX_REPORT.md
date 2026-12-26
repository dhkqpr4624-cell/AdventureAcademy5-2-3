# Adventure Academy 5-2-3 — Final Release Hotfix Report

- Repository: dhkqpr4624-cell/AdventureAcademy5-2-3 (fresh clone of `main`)
- Remote HEAD at start: `68bae0c9532e6e8bc36d8c0978f200696c43c63a` ("hotfix-final2")
- Remote HEAD at end: `68bae0c9532e6e8bc36d8c0978f200696c43c63a` (unchanged — nothing committed or pushed; push URL disabled locally)
- Included history verified: Phase 11 hotfixes 1–4, Final Hotfix, Final Dialogue Correction (all present in `68bae0c`; their checks still pass).
- Work: local only, uncommitted.

## Root causes and changes (20 items)

### A. NPC dialogue / quest acceptance
1. **Waiting dialogue** — Root cause: every camp NPC's "talk" story was a verbatim copy of the quest offer/complete lines, so talking to a non-giver or an already-accepted giver replayed the acceptance scene. New `src/data/chapter3/campIdleStories.ts` holds dedicated Korean lines per NPC (데네브·카이든·카프·루나·아론·테오) × state (giver waiting / accepted / report pending / done / final floor). No spoilers, no progress change; shop/inventory buttons unchanged.
2. **Only the giver accepts** — Root cause: in Chapter3BaseCampScreen the Floor 1–2 branch opened 데네브's offer from 카이든 when the quest was not yet accepted. Replaced the branch with `pickUnit3CampTalk({target, questGiver, questPhase, …})`, which compares the clicked NPC ID with the floor's giver ID for Floors 1–10; an accepted quest can't be accepted again (offer is only returned in the `notAccepted` phase).

### B. Questions, score, hope
3. **Exactly 10 scored questions per attempt (Floors 1–9)** — Root causes: (a) the 3D-floor allocator distributed questions per room type (combat 2 / elite 3 / treasure·trap 1) without a total, giving 8–20 per run; (b) story rooms already resolved by flags on retry still took questions out of the plan; (c) Floor 4 defense used 12. Fix: `planUnit3RoomQuestionCounts` targets `UNIT3_SCORED_QUESTIONS_PER_ATTEMPT = 10` (shrinks optional rooms first, keeps elites ≥1, combats ≥1, treasure/trap fixed 1), rooms resolved at attempt start get 0; combat resolvers accept the actual count; Floor 4 total 12 → 10. Floor 7 already 10. Floor 10 awards no hope.
4. **Answer forms** — `questionGrading.ts` expands accepted answers: year ↔ year+"년" (all years), name ↔ name+title (윤봉길 의사, 김좌진 장군, 유관순 열사; also 안중근 의사, 이봉창 의사, 홍범도 장군). Whitespace normalised as before; exact match only (no substring/fuzzy); existing alternatives kept.
5. **No duplicate questions per attempt** — New `questionIdentity.ts` (`questionTextKey` = normalised prompt + options; `uniqueQuestions`). All Unit 3 pools are de-duplicated and drawn without replacement, shared across normal/elite/event rooms; preserved on resume; Floor 10 across its 3 phases (25 questions). Banks are all large enough (see verification); nothing was invented.
6. **Floor buttons show best score** — "N층 / x/10" (0/10 unattempted; only improves because it reads the stored best); Floor 10 shows "최종 결전" instead of n/10. aria-label "… 최고 기록 x/10".
7. **Hope gauge markers** — Markers at 45 / 72 / 90 read from `FLOOR10_CONFIG.endings` (bMin, cMin, dMin), positioned proportionally to 90, `is-passed` state, value labels; the Floor 10 depletion animation untouched.

### C. Navigation / items
8. **Minimap** — unvisited rooms neutral dark fill, visited filled, current outlined with a dot; event rooms not pre-filled (visited state is tracked per attempt).
9. **Tap-to-move on minimap** — adjacent rooms only, via the existing `moveToConnectedRoom`; disabled while moving / in combat / events / locked states; hover/pressed feedback; keyboard (Enter/Space). Three synchronous clicks produced exactly one move.
10. **Direction pad** — CSS grid: 앞으로 top, 왼쪽으로 left, 오른쪽으로 right, 뒤로 bottom (relative to facing); empty cells when unavailable.
11. **빼앗긴 땅문서** — Root cause: the Phase 4 definition was decorative and had no `equipmentStats`. Now `maxHpBonus: getArmorMaxHpBonusForFloor(3)` = **최대 체력 +5** (same rule as other floor-3 armour; floors 5/7/9 give 10/15/20). Description updated.

### D. Audio / VFX removals
12. **정재용 voice SFX** — removed the two cues from Floor 4 (`declaration-01/02`); text and portraits kept. Both files were used only there → deleted (see DELETED_FILES.txt).
13. **Floor 4 final-room portal VFX** — removed the record-door portal (`door: true`, right side x≈1620) only in the Floor 4 final alley event map.
14. **"또로롱~" during boss disappearance** — removed the `nameRise` cue played after the sky turn in the common ending part; the shared asset and its later use (names scene) kept.

### E. Save / progress
15. **Floor 10 Phase 3 checkpoint** — New `floor10Checkpoint.ts` (version 1). Saved when Phase 3 starts: HP, max HP, revives used, last revive ally, answered/correct totals, potions, question IDs, hope, equipment. Defeat or refresh in P1/P2 → restart from P1 (no checkpoint). In P3 → "다시 도전" and Continue resume at P3 start with the saved state. Potions are written to the inventory at the checkpoint, so they can't be duplicated by retrying. Normal revival still continues the battle. Cleared on success and on new game.
16. **Skip viewed story events on retry** — flags `unit3-floor-7:start-story-seen` and `unit3-floor-10:encounter-seen` set only after the scene ends naturally (partial views are not marked); combat, questions, quest updates and rewards never skipped; reset on new game. (3D floors already skipped resolved story rooms via existing flags.)
17. **Save integrity** — Root cause found: on a fresh title load the pageHide/visibility auto-save wrote an empty save, which enabled 이어하기. `requestSave` now ignores interval/visibilityHidden/pageHide when there is no player name and no valid save. Continue disabled without a valid save; new fields optional and validated; namespace `adventure-academy-5-2-3:*` only; no `localStorage.clear()`.

### F. Presentation
18. **Credits wrapping** — `word-break: keep-all`, `overflow-wrap`, `text-wrap: balance` on credit/title/thanks/world/caption/bubble text; line breaks, C/D split layout, timing and no-skip preserved.
19. **Headphone notice** — New Game only: black screen, centred "더 나은 플레이 경험을 위해 이어폰 또는 헤드폰 착용을 권장합니다.", fade in 0.9 s, hold 3 s, fade out 0.9 s, then the story. Not on Continue. Readable on mobile.
20. **Global mute** — New `audioMaster.ts` (central): HTMLMediaElement `muted` + a master gain per AudioContext; BGM is not restarted; volumes restored on unmute. Pref key `adventure-academy-5-2-3:audio-prefs` (separate from progress, survives new game/reload). `SoundToggle` speaker icon in the upper-right HUD on title, camp, dungeon and stage screens; mouse/touch/keyboard.

## Question-count verification
Seeded simulation (`allocateDungeonRunQuestions` + room plan), 300 runs per floor and mode (first attempt / replay with resolved story rooms):

| Floor | Before | After | Duplicate runs after |
|---|---|---|---|
| 1, 2, 5, 8, 9 | 10–12 | 10 | 0 |
| 3 | 8–10 | 10 | 0 |
| 6 | 17–20 (duplicates every run, bank 16) | 10 | 0 |
| 4 (defense) | 12 | 10 | 0 |
| 7 (escort) | 10 | 10 | 0 |

Unique bank sizes: F1 15, F2 16, F3 17, F4 19, F5 21, F6 16, F7 18, F8 20, F9 21 — all ≥ 10. Floor 10 uses 25 unique. Only cross-floor same prompt: u3f2-q16 / u3f6-q16 (different options; never in the same attempt).

**Perfect score:** 9 floors × 10 = **90/90** (`getHopeTotal` with every floor perfect = 90 = dMin, ending D reachable). A floor can't exceed 10 (clamped by target).

## Save migration / checkpoint
- Old saves load unchanged; missing new fields → defaults (no checkpoint, no viewed flags).
- Floor 4 legacy best (12-question scale): shown as floor(raw × 10 / 12) until a new clear writes the scale marker. Example: 12/12 → 10/10, 9/12 → 7/10. No scores invented for floors never played.
- Unrecoverable data: none found; legacy Floor 4 rounding down can lose up to 0.8 point at most until replayed.
- Continue with a Phase 3 checkpoint opens Floor 10 directly at Phase 3.

## Performance (headless Chromium, SwiftShader software GL, 1280×720, 6 s windows)
Measured, not estimated. Old = `68bae0c` build, New = this hotfix.

| Scene | FPS old → new | p95 frame ms | Task ms/s | Heap MB |
|---|---|---|---|---|
| Camp | 59.3 → 59.2 | 16.8 → 16.8 | 56 → 66 | 7.9 → 7.6 |
| Floor 10 P1 | 42.2 → 43.5 | 33.4 → 33.4 | 92 → 83 | 7.1 → 7.4 |
| White space | 59.7 → 59.7 | 16.8 → 16.8 | 14 → 15 | 6.6 → 6.7 |
| Epilogue | 56.7 → 55.5 | 16.8 → 16.8 | 68 → 88 | 6.5 → 6.6 |
| 3D Floor 1 | 2.2 → 2.3 | 533 → 467 | 1021 → 1059 | 15.1 → 12.3 |

No regression beyond run-to-run noise. 3D floors are slow only because SwiftShader renders WebGL on the CPU; real GPU numbers were not measured. Initial load: 48 requests / 4.0 MB (largest: title image 2.8 MB, unchanged). No new optimisation was applied because no new bottleneck was measured; the audio master adds one gain node per AudioContext.

## Cross-device (Chromium emulation only — no physical devices)
Tested 1920×1080, 1366×768, 1280×720, 1024×768, 768×1024, 844×390, 390×844: title (Continue disabled, no save keys), camp story, camp HUD (sound toggle doesn't overlap gauge/quest panel), floor-select with scores, Floor 10 command/question, credits at 844×390. No layout issues in landscape. Portrait (768×1024, 390×844): Floor 10 question panel exceeds the letterboxed stage (same as before this hotfix); the existing rotation recommendation covers it.

## Tests
- `tsc -b`: OK
- `node scripts/run-final-checks.mjs`: 101 suites PASS (new `chapter3FinalReleaseHotfixChecks.ts`; 6 older checks updated to the intentional new behaviour: 10 questions, Floor 4 10, deed +5, P3 BGM, checkpoint question state, floor-button aria-label)
- Build: OK (`local-esbuild-build`, base `/AdventureAcademy5-2-3/`); no reference to the deleted files.
- Browser regression: first launch, mute (persist, separate key), headphone notice, quest givers/waiting lines, gauge markers, floor scores, Floor 10 checkpoint (Continue → P3, defeat → retry → P3, reload → P3), minimap, D-pad, credits; no page errors or missing assets.

## Decisions made without explicit instruction
- Extra titles accepted: 안중근 의사, 이봉창 의사, 홍범도 장군 (same rule as the three listed).
- Floor 4: 12 → 10 questions; event timing kept at questions 3 and 6; special reward condition unchanged.
- Elite/normal fights may ask 1–4 questions so the attempt totals 10; on Floor 6 replays, resolved story fights ask nothing and their questions move to other rooms.
- "Portal VFX" interpreted as the record-door portal in the Floor 4 final alley; "또로롱" interpreted as the `nameRise` cue.
- Potions used in Phase 3 are written to the inventory at the checkpoint (prevents duplication).
- The white space scene never replays after the checkpoint.
- Sound toggle placed at the top right, left of existing buttons (e.g. 처음 화면).

## Limitations
- No physical-device testing; emulation only. FPS from software rendering.
- Portrait Floor 10 remains landscape-first (rotation hint), unchanged.
- Viewed-scene flags start empty for old saves (scenes play once more).
