// spec/app/nav.md, "Story: Create from one composer"
import { useMemo, useSyncExternalStore } from "react";
import { generationClock } from "./generation-clock.vibe";

export function GenerationElapsed({ startedAt }: { startedAt: number }) {
  const clock = useMemo(() => generationClock(startedAt), [startedAt]);
  const elapsed = useSyncExternalStore(clock.subscribe, clock.read, clock.read);
  const minutes = Math.floor(elapsed / 60);
  const seconds = String(elapsed % 60).padStart(2, "0");
  return <time className="shrink-0 font-mono text-xs tabular-nums" dateTime={`PT${elapsed}S`} title="Elapsed generation time">{minutes}:{seconds}</time>;
}
