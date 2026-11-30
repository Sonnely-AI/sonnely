import { textLinkClass } from "@repo/ui";

// spec/app/site/index.md, "Story: Check the service status"
export const siteContainer = "mx-auto w-[min(1320px,calc(100%-96px))] [@media(width<=1120px)]:w-[calc(100%-64px)] [@media(width<=720px)]:w-[calc(100%-34px)]";
export const caption = "text-[13px] text-muted-foreground [&_a]:underline [&_a]:underline-offset-3";
export const textLink = textLinkClass + " text-link";
export const sectionHead = "section-head";
export const eyebrow = "eyebrow";
export const modelMark = "model-mark";
export const markColors: Record<string, string> = {
  pearl: "pearl",
  "signal-mark": "signal-mark",
  smoke: "smoke",
};
export const monoSm = "mono";
export const cardLinkArrow = "ms-auto text-muted-foreground";
