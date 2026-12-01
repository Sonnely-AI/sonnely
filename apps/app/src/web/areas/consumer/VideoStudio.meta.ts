import { fn } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { VideoStudioProps } from "./VideoStudio.tsx";

const onPromptChange = fn();
const onConsentChange = fn();
const onGenerate = fn();

export const meta: ComponentMeta<VideoStudioProps> = {
  args: {
    kind: "live",
    prompt: "A lighthouse beam sweeping over the sea at dusk",
    quoteMicros: 240_000,
    creditBalanceMicros: 2_500_000,
    authenticated: true,
    consent: false,
    onPromptChange,
    onConsentChange,
    onGenerate,
  },
  examples: {
    Pending: { kind: "pending", consent: true },
    Ready: {
      kind: "ready",
      consent: true,
      videoUrl: "/samples/consumer-video.mp4",
    },
    Error: {
      kind: "error",
      consent: true,
      message: "The provider did not finish the video. No credits were charged.",
    },
    Unavailable: {
      kind: "unavailable",
      reason: "Video generation is offline while the provider recovers.",
    },
    "Awaiting quote": { quoteMicros: null },
    "Sign-in required": { authenticated: false, creditBalanceMicros: null },
    "Insufficient credits": { creditBalanceMicros: 100_000 },
  },
};
