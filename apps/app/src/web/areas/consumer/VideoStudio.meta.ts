import type { ComponentMeta } from "vibestack/stories";
import type { VideoStudioProps } from "./VideoStudio.tsx";

export const meta: ComponentMeta<VideoStudioProps> = {
  args: { kind: "pending" },
  examples: {
    Resuming: { kind: "pending", resumable: true },
    Ready: {
      kind: "ready",
      videoUrl: "/samples/consumer-video.mp4",
      reopenUrl: "/samples/consumer-video.mp4",
    },
    Error: {
      kind: "error",
      message: "The provider did not finish the video. No credits were charged.",
    },
  },
};
