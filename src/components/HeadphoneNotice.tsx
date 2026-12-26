import { useEffect, useState } from "react";

/**
 * Final release hotfix: shown once after 「새로 시작하기」 (never for 「이어하기」) — a black screen with a centred line,
 * fading in, held ~3 s, fading out, then the opening story starts by itself (no button). Click-through is blocked
 * while it is up so nothing underneath is pressed by accident.
 */
export const HEADPHONE_NOTICE_TEXT = "더 나은 플레이 경험을 위해 이어폰 또는 헤드폰 착용을 권장합니다.";
export const HEADPHONE_NOTICE_TIMING = { fadeInMs: 900, holdMs: 3000, fadeOutMs: 900 } as const;

export function HeadphoneNotice({ onDone }: { onDone: () => void }) {
  const [stage, setStage] = useState<"in" | "hold" | "out">("in");
  useEffect(() => {
    const T = HEADPHONE_NOTICE_TIMING;
    const timers = [
      window.setTimeout(() => setStage("hold"), 40),
      window.setTimeout(() => setStage("out"), 40 + T.fadeInMs + T.holdMs),
      window.setTimeout(onDone, 40 + T.fadeInMs + T.holdMs + T.fadeOutMs + 120),
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
    // onDone once, when it ends
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="headphone-notice" role="status" aria-live="polite" data-testid="headphone-notice" data-stage={stage}>
      <p className={stage === "hold" ? "is-shown" : ""}
        style={{ transitionDuration: `${stage === "out" ? HEADPHONE_NOTICE_TIMING.fadeOutMs : HEADPHONE_NOTICE_TIMING.fadeInMs}ms` }}>
        {HEADPHONE_NOTICE_TEXT}
      </p>
    </div>
  );
}
