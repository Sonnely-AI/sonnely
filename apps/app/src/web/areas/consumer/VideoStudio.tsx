// spec/app/gateway/index.md, "Story: Generate a private video with credits"
import { Download } from "lucide-react";
import { Alert, Button, Card, Spinner } from "@repo/ui";
import { GenerationElapsed } from "./GenerationElapsed.tsx";

export type VideoStudioProps =
  | { kind: "pending"; startedAt?: number; resumable?: boolean }
  | { kind: "ready"; videoUrl: string; reopenUrl: string }
  | { kind: "error"; message: string };

/**
 * @model spec/app/gateway/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function VideoStudio(state: VideoStudioProps) {
  switch (state.kind) {
    case "pending":
      return (
        <Card className="gap-1 px-2.5 py-2 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <Spinner aria-hidden="true" />
            <span>Generating video…</span>
            {state.startedAt !== undefined && <GenerationElapsed startedAt={state.startedAt} />}
          </div>
          <p>{state.resumable ? "This can take several minutes. You can leave and come back while your video generates." : "Video generation can take several minutes."}</p>
        </Card>
      );
    case "ready":
      return (
        <Card className="gap-1.5 p-1.5">
          <video className="aspect-video w-full rounded-control bg-background" controls preload="metadata" src={state.videoUrl} aria-label="Generated video">
            <a href={state.videoUrl}>Download the video</a>
          </video>
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
            <a href={state.reopenUrl} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground md:min-h-9 pointer-coarse:min-h-11">Open this video later</a>
            <Button asChild variant="outline" size="sm" className="min-h-11 md:min-h-9 pointer-coarse:min-h-11">
              <a href={state.videoUrl} download="sonnely-video.mp4">
                <Download size={16} aria-hidden="true" /> Download
              </a>
            </Button>
          </div>
        </Card>
      );
    case "error":
      return <Alert variant="destructive">{state.message}</Alert>;
    default: {
      const _exhaustive: never = state;
      return _exhaustive;
    }
  }
}
