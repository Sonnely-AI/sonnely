// spec/app/gateway/index.md, "Story: Generate a private video with credits"
import { Download } from "lucide-react";
import { Alert, Button, Card, Spinner } from "@repo/ui";

export type VideoStudioProps =
  | { kind: "pending" }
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
        <Card className="flex-row items-center gap-3 text-sm text-muted-foreground">
          <Spinner aria-hidden="true" />
          <span>Generating video</span>
        </Card>
      );
    case "ready":
      return (
        <Card className="gap-3">
          <video className="aspect-video w-full rounded-control bg-background" controls preload="metadata" src={state.videoUrl} aria-label="Generated video">
            <a href={state.videoUrl}>Download the video</a>
          </video>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a href={state.reopenUrl} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">Open this video later</a>
            <Button asChild variant="outline" size="sm">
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
