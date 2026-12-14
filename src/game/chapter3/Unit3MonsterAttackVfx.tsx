import { useEffect, useRef } from "react";
import { UNIT3_MONSTER_IDS } from "./unit3Floor1";
import { UNIT3_FLOOR2_MONSTER_IDS } from "./unit3Floor2";
import { UNIT3_FLOOR3_MONSTER_IDS } from "./unit3Floor3";
import { UNIT3_FLOOR5_MONSTER_IDS } from "./unit3Floor5";
import { UNIT3_FLOOR6_MONSTER_IDS } from "./unit3Floor6";
import { UNIT3_FLOOR8_MONSTER_IDS } from "./unit3Floor8";
import { UNIT3_FLOOR9_MONSTER_IDS } from "./unit3Floor9";

/**
 * Unit 3 monster VFX: 8-frame one-shot strips played over the combat view.
 * - Floor 1 attack sheets: scripts/chapter3/make_floor1_monster_vfx.py (Phase 2).
 * - Floor 2 attack + defeat sheets and Floor 3 attack sheets (Phase 4): rendered with PixelFX and packed by scripts/chapter3/pack_pixelfx_sheets.py
 *   (Phase 3); each PNG has a JSON sidecar with the PixelFX effect, options and frames used.
 * Attack VFX start right before the existing monster "attack" animation; combat logic, damage and the timing
 * of the hit are unchanged. The defeat smoke plays alongside the existing "defeat" animation.
 */
const base = `${import.meta.env.BASE_URL}assets/chapter3`;
const VFX_BY_MONSTER: Record<string, string> = {
  [UNIT3_MONSTER_IDS.normalA]: "floor1/vfx/ink-splash",
  [UNIT3_MONSTER_IDS.normalB]: "floor1/vfx/shadow-lantern",
  [UNIT3_MONSTER_IDS.elite]: "floor1/vfx/sabre-slash",
  [UNIT3_FLOOR2_MONSTER_IDS.sycophant]: "floor2/vfx/sycophant-dark-burst",
  [UNIT3_FLOOR2_MONSTER_IDS.informer]: "floor2/vfx/informer-shadow-fog",
  [UNIT3_FLOOR2_MONSTER_IDS.elite]: "floor2/vfx/ito-phantom-dark-blast",
  // Phase 4 (Floor 3): PixelFX melee/double-slash (steel / khaki) and shadow/hex-sigil (cold watching sigil)
  [UNIT3_FLOOR3_MONSTER_IDS.kenpei]: "floor3/vfx/kenpei-saber-slash",
  [UNIT3_FLOOR3_MONSTER_IDS.watcher]: "floor3/vfx/watcher-surveillance-sigil",
  // Phase 6 (Floor 5): existing sheets reused (no new monster PixelFX) — ink splash / saber slash / sabre slash
  [UNIT3_FLOOR5_MONSTER_IDS.ink]: "floor1/vfx/ink-splash",
  [UNIT3_FLOOR5_MONSTER_IDS.sunsa]: "floor3/vfx/kenpei-saber-slash",
  [UNIT3_FLOOR5_MONSTER_IDS.pursuer]: "floor1/vfx/sabre-slash",
  // Phase 7 (Floor 6): existing sheets reused — 창씨개명 명부 blots names out with black ink (ink splash);
  // 민족 말살 집행자 strikes with the dark burst of the Floor 2 elite (oppression).
  [UNIT3_FLOOR6_MONSTER_IDS.register]: "floor1/vfx/ink-splash",
  [UNIT3_FLOOR6_MONSTER_IDS.enforcer]: "floor2/vfx/ito-phantom-dark-blast",
  // Phase 9 (Floor 8): existing sheets reused — 신탁통치의 손길 grabs with a dark burst (Floor 2), 38도선 strikes
  // with the dark blast of the Floor 2 elite (no new monster PixelFX).
  [UNIT3_FLOOR8_MONSTER_IDS.hand]: "floor2/vfx/sycophant-dark-burst",
  [UNIT3_FLOOR8_MONSTER_IDS.parallel]: "floor2/vfx/ito-phantom-dark-blast",
  // Phase 10 (Floor 9): existing sheets reused — 총을 든 검은 형체 → dark burst, 포화의 그림자 → dark blast.
  [UNIT3_FLOOR9_MONSTER_IDS.armed]: "floor2/vfx/sycophant-dark-burst",
  [UNIT3_FLOOR9_MONSTER_IDS.shellfire]: "floor2/vfx/ito-phantom-dark-blast",
};
/** 처치 연출: 아부쟁이 친일파 scatters into black smoke (no suitable existing smoke VFX existed). */
const DEFEAT_VFX_BY_MONSTER: Record<string, string> = {
  [UNIT3_FLOOR2_MONSTER_IDS.sycophant]: "floor2/vfx/sycophant-black-smoke",
};
export const UNIT3_MONSTER_ATTACK_VFX_MS = 640;
/** The monster's own attack animation starts this long after the VFX begins. */
export const UNIT3_MONSTER_ATTACK_LEAD_MS = 220;

export function getUnit3MonsterAttackVfx(monsterId: string): string | null {
  return VFX_BY_MONSTER[monsterId] ?? null;
}

export function getUnit3MonsterDefeatVfx(monsterId: string): string | null {
  return DEFEAT_VFX_BY_MONSTER[monsterId] ?? null;
}

/**
 * Phase 10 hotfix: the strip is removed once — when its CSS animation ends, or by the timer (whichever comes first).
 * The timer used to depend on `onDone`, a new function on every DungeonScreen render, so each combat re-render
 * (HP, floating text, messages) restarted it and the last frame could stay up until "무엇을 할까?". The timer now
 * starts once per strip; DungeonScreen also clears the strip whenever the command menu opens.
 */
export function Unit3MonsterAttackVfx({ vfxId, onDone }: { vfxId: string; onDone: () => void }) {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    const timer = window.setTimeout(() => onDoneRef.current(), UNIT3_MONSTER_ATTACK_VFX_MS + 60);
    return () => window.clearTimeout(timer);
  }, [vfxId]);
  const name = vfxId.split("/").pop();
  return (
    <div
      className={`unit3-monster-vfx vfx-${name}`}
      data-vfx={vfxId}
      style={{ backgroundImage: `url(${base}/${vfxId}.png)`, animationDuration: `${UNIT3_MONSTER_ATTACK_VFX_MS}ms` }}
      onAnimationEnd={() => onDoneRef.current()}
      aria-hidden="true"
    />
  );
}
