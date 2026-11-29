// spec/app/site/index.md, "Story: Check the service status"
import { AudioLines } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button, Switch } from "@repo/ui";
import { motionKey, motionChangeEvent, reducedQuery, useAmbientMotion, setMotionPaused } from "./theme.tsx";
import type { Theme } from "./theme.tsx";

const reduced = () => matchMedia(reducedQuery).matches;

function subscribeReduced(update: () => void) {
  const media = matchMedia(reducedQuery);
  media.addEventListener("change", update);
  window.addEventListener("storage", update);
  window.addEventListener(motionChangeEvent, update);
  return () => {
    media.removeEventListener("change", update);
    window.removeEventListener("storage", update);
    window.removeEventListener(motionChangeEvent, update);
  };
}

export function MotionSwitch({ icon = false }: { icon?: boolean }) {
  const motion = useAmbientMotion();
  const systemReduced = useSyncExternalStore(subscribeReduced, reduced, () => false);

  function toggle() {
    setMotionPaused(motion);
    try {
      localStorage.setItem(motionKey, motion ? "off" : "on");
    } catch {
      setMotionPaused(motion);
    }
    window.dispatchEvent(new Event(motionChangeEvent));
  }

  if (!icon) return <Switch aria-label="Ambient motion" checked={motion} disabled={systemReduced} title={systemReduced ? "Disabled by your device’s reduced-motion setting" : undefined} onCheckedChange={toggle} />;
  return (
    <Button
      variant="outline"
      size="sm"
      role="switch"
      aria-label="Ambient motion"
      aria-checked={motion}
      disabled={systemReduced}
      title={systemReduced ? "Disabled by your device’s reduced-motion setting" : undefined}
      data-motion-switch
      className="min-h-11 w-max shrink-0"
      onClick={toggle}
    >
      <AudioLines size={16} aria-hidden="true" /> Motion
    </Button>
  );
}

export function AmbientVisualizer({ motion, theme }: { motion: boolean; theme: Theme }) {
  return (
    <div data-shell-visualizer data-visualizer-theme={theme} data-motion={motion ? "on" : "off"} aria-hidden="true">
      <span data-visualizer-ribbon="" />
      <span data-visualizer-edges="" />
      <span data-visualizer-floor="" />
    </div>
  );
}
