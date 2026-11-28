import type { ReactNode } from "react";
import { AmbientVisualizer } from "./motion.tsx";
import { useAmbientMotion, useTheme, type Theme } from "./theme.tsx";

export interface ShellSurfaceProps {
  area: "site" | "console";
  skipHref: string;
  skipLabel?: string;
  className?: string;
  children: ReactNode;
}

export function ShellSurface({ area, skipHref, skipLabel, className = "", children }: ShellSurfaceProps) {
  const theme: Theme = useTheme();
  const motion = useAmbientMotion();
  return (
    <div data-shell="" data-area={area} data-theme={theme} data-motion={motion ? "on" : "off"} className={className || undefined}>
      <a data-shell-skip href={skipHref}>
        {skipLabel ?? (area === "console" ? "Skip to workspace" : "Skip to content")}
      </a>
      <div data-shell-scene aria-hidden="true" />
      {children}
      <AmbientVisualizer motion={motion} theme={theme} />
    </div>
  );
}
