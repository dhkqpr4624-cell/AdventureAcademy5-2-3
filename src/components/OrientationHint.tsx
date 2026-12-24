import { useState } from "react";

/**
 * Final hotfix: the game is laid out for landscape screens. On a portrait phone / tablet this small banner suggests
 * turning the device. It never locks the orientation or forces fullscreen, can be closed, and is hidden by CSS
 * (`.orientation-hint`) everywhere except portrait screens up to 1024px wide.
 */
export function OrientationHint() {
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  return (
    <div className="orientation-hint" role="note" data-testid="orientation-hint">
      <span>화면을 가로로 돌리면 더 편하게 플레이할 수 있어요.</span>
      <button type="button" onClick={() => setClosed(true)} aria-label="가로 화면 안내 닫기">닫기</button>
    </div>
  );
}
