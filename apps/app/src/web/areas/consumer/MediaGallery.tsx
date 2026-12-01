// spec/app/nav.md, "Story: Reopen my generated media"
import { ArrowUpRight, Download, Images, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useCallback, useId, useState, type ReactNode } from "react";
import { Button, Dialog, DialogContent, DialogTitle, DialogTrigger, cn } from "@repo/ui";
import { dateTime } from "../console/bits.tsx";
import { galleryImage, watchGallery, type GalleryEntry, type GallerySnapshot } from "./gallery-client.vibe";
import { videoMedia } from "./video-client.vibe";

type MediaGalleryProps = { history: boolean | undefined; refreshKey: string; children: ReactNode };
type GalleryContentsProps = { history: boolean | undefined; snapshot: GallerySnapshot | undefined; retry: () => void };
const touchControl = "min-h-11 md:min-h-9 pointer-coarse:min-h-11";

function GalleryItem({ entry }: { entry: GalleryEntry }) {
  const kind = entry.kind === "image" ? "Image" : "Video";
  const source = entry.kind === "image" ? galleryImage(entry) : videoMedia(entry.ref);
  const title = entry.kind === "image" ? "Open image" : "Open video in Chat";
  const href = entry.kind === "image" ? source : `/chat?mode=video&job=${encodeURIComponent(entry.ref)}`;
  return (
    <li className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground">
      {entry.kind === "image" ? (
        <a href={href} target="_blank" rel="noreferrer" aria-label={title} className="block focus-visible:outline-offset-[-2px]">
          <img src={source} loading="lazy" alt="Generated image" className="aspect-video w-full bg-background object-cover" />
        </a>
      ) : (
        <video src={source} controls preload="none" playsInline aria-label="Generated video preview" className="aspect-video w-full bg-background">
          <a href={source} download="sonnely-video.mp4">Download video</a>
        </video>
      )}
      <div className="flex min-w-0 items-center gap-1 px-2 py-0.5">
        <div className="min-w-0 grow py-1">
          <p className="text-xs font-medium">{kind}</p>
          <time className="block truncate text-xs text-muted-foreground" dateTime={new Date(entry.startedAt).toISOString()}>{dateTime(entry.startedAt)}</time>
        </div>
        {entry.kind === "video" && (
          <Button asChild variant="ghost" size="icon" className="size-8 pointer-coarse:size-11">
            <a href={href} aria-label={title} title={title}><ArrowUpRight size={15} aria-hidden="true" /></a>
          </Button>
        )}
        <Button asChild variant="ghost" size="icon" className="size-8 pointer-coarse:size-11">
          <a href={source} download={entry.kind === "image" ? `sonnely-image.${entry.format}` : "sonnely-video.mp4"} aria-label={`Download ${kind.toLowerCase()}`} title={`Download ${kind.toLowerCase()}`}>
            <Download size={15} aria-hidden="true" />
          </a>
        </Button>
      </div>
    </li>
  );
}

function GalleryContents({ history, snapshot, retry }: GalleryContentsProps) {
  if (history === false) return (
    <p role="status" className="px-2 py-3 text-xs text-muted-foreground">
      Chat history is off. <a href="/console/settings" className="underline underline-offset-4">Settings</a>
    </p>
  );
  if (snapshot === undefined) return <p role="status" className="px-2 py-3 text-xs text-muted-foreground">Loading gallery…</p>;
  if (snapshot.status === "unavailable") return (
    <div className="grid justify-items-start gap-1 px-2 py-3">
      <p role="status" className="text-xs text-muted-foreground">Gallery is unavailable.</p>
      <Button variant="outline" size="sm" className={touchControl} onClick={retry}>Retry</Button>
    </div>
  );
  if (snapshot.entries.length === 0) return <p role="status" className="px-2 py-3 text-xs text-muted-foreground">New images and videos will appear here when they finish.</p>;
  return <ul className="grid gap-2 p-1">{snapshot.entries.map((entry) => <GalleryItem key={`${entry.kind}:${entry.ref}:${entry.startedAt}`} entry={entry} />)}</ul>;
}

export function MediaGallery({ history, refreshKey, children }: MediaGalleryProps) {
  const desktopId = useId();
  const [expanded, setExpanded] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [load, setLoad] = useState<{ refreshKey: string; retryCount: number; snapshot: GallerySnapshot }>();
  const attach = useCallback((node: HTMLDivElement | null) => {
    if (node === null) return;
    setLoad(undefined);
    if (history !== true) return;
    const controller = new AbortController();
    const { signal } = controller;
    const publish = (snapshot: GallerySnapshot) => {
      if (!signal.aborted) setLoad({ refreshKey, retryCount, snapshot });
    };
    void watchGallery(signal, publish).catch(() => publish({ status: "unavailable" }));
    return () => controller.abort();
  }, [history, refreshKey, retryCount]);
  const snapshot = history === true && load?.refreshKey === refreshKey && load.retryCount === retryCount ? load.snapshot : undefined;
  const contents = { history, snapshot, retry: () => setRetryCount((value) => value + 1) };
  return (
    <div ref={attach} className="mx-auto flex min-h-0 w-full max-w-screen-2xl flex-1 gap-2">
      <aside aria-label="Media gallery" className={cn("hidden min-h-0 shrink-0 flex-col border-r border-border md:flex", expanded ? "w-56 lg:w-64" : "w-11")}>
        <div className="flex shrink-0 items-center justify-between gap-1 px-1 py-1">
          {expanded && <h2 className="px-1 text-sm font-semibold">Gallery</h2>}
          <Button variant="ghost" size="icon" aria-expanded={expanded} aria-controls={desktopId} aria-label={expanded ? "Collapse gallery" : "Expand gallery"} onClick={() => setExpanded((value) => !value)}>
            {expanded ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
          </Button>
        </div>
        <div id={desktopId} hidden={!expanded} className="min-h-0 flex-1 overflow-y-auto px-1 pb-3">
          {expanded && <GalleryContents {...contents} />}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="px-2 md:hidden">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" className={touchControl}><Images size={16} aria-hidden="true" /> Gallery</Button>
            </DialogTrigger>
            <DialogContent closeLabel="Close gallery" className="top-0 left-0 z-100 h-dvh w-72 max-w-full translate-0 gap-2 rounded-none rounded-e-lg p-3">
              <DialogTitle className="my-1 p-1">Gallery</DialogTitle>
              <div className="min-h-0 flex-1 overflow-y-auto"><GalleryContents {...contents} /></div>
            </DialogContent>
          </Dialog>
        </div>
        {children}
      </div>
    </div>
  );
}
