import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import tokens from "@repo/design-system/tokens.json" with { type: "json" };

export const cnFor = (groups: Record<string, unknown>) => {
  const names = (group: string) => Object.keys(groups[group] ?? {});
  const twMerge = extendTailwindMerge({
    extend: {
      theme: {
        text: names("text"), radius: names("rounded"), shadow: names("shadow"), blur: names("blur"), animate: names("animate"),
        "font-weight": names("weight"), leading: names("leading"), tracking: names("tracking"),
      },
      classGroups: { z: [{ z: names("z") }] },
    },
  });
  return (...inputs: ClassValue[]) => twMerge(clsx(inputs));
};

export const cn = cnFor(tokens);

export const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2";

export const fieldFocus = "outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 forced-colors:focus-visible:outline-solid forced-colors:focus-visible:outline-2 forced-colors:focus-visible:outline-offset-2";

export const fieldSurface = cn(
  fieldFocus,
  "w-full rounded-control border border-input bg-card text-sm text-foreground transition-colors placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive [@media(width<=720px)]:text-base",
);

export const textLinkClass = "inline-flex min-h-6 items-center gap-[7px] text-[0.8125rem] font-[560] underline-offset-4 hover:underline";
