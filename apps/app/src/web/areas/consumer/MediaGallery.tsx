// spec/app/nav.md, "Story: Reopen my generated media"
import { Download, Images, PanelLeftClose, PanelLeftOpen, Play } from "lucide-react";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { Button, Dialog, DialogContent, DialogTitle, DialogTrigger, cn } from "@repo/ui";
import { dateTime } from "../console/bits.tsx";
import { galleryImage, readGalleryPreview, watchGallery, type GalleryEntry, type GalleryPreview, type GallerySnapshot } from "./gallery-client.vibe";
import { videoMedia } from "./video-client.vibe";

type Conversations = (onNavigate?: () => void) => ReactNode;
type MediaGalleryProps = {
  signedIn: boolean;
  history: boolean | undefined;
  refreshKey: string;
  conversations: Conversations;
  children: ReactNode;
};
type GalleryContentsProps = { signedIn: boolean; history: boolean | undefined; snapshot: GallerySnapshot | undefined; retry: () => void };
type SidebarTab = "chats" | "gallery";
const sidebarTabs = [{ id: "chats", label: "Chats" }, { id: "gallery", label: "Gallery" }] as const;
const touchControl = "min-h-11 md:min-h-9 pointer-coarse:min-h-11";

function GalleryPreviewPanel({ entry, source }: { entry: GalleryEntry; source: string }) {
  const [preview, setPreview] = useState<GalleryPreview>();
  const load = useCallback((node: HTMLDivElement | null) => {
    if (node === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    void readGalleryPreview(entry.ref, signal).then((snapshot) => {
      if (!signal.aborted) setPreview(snapshot);
    }).catch(() => {
      if (!signal.aborted) setPreview({ status: "unavailable" });
    });
    return () => controller.abort();
  }, [entry.ref]);
  const kind = entry.kind === "image" ? "Image" : "Video";
  return (
    <div ref={load} className="grid min-w-0 gap-3">
      {preview?.status !== "ready" ? (
        <p role="status" className="text-sm text-muted-foreground">
          {preview?.status === "missing" ? "This gallery item is no longer available."
            : preview?.status === "unavailable" ? "The preview could not load. Close it and try again."
              : "Loading media…"}
        </p>
      ) : (
        <>
          {entry.kind === "image"
            ? <img src={source} alt="Generated image" className="max-h-[55dvh] w-full rounded-md bg-background object-contain" />
            : <video src={source} controls preload="metadata" playsInline aria-label="Generated video" className="max-h-[55dvh] w-full rounded-md bg-background" />}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <div><dt className="text-xs text-muted-foreground">Type</dt><dd>{kind}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Generated</dt>
              <dd><time dateTime={new Date(entry.startedAt).toISOString()}>{dateTime(entry.startedAt)}</time></dd></div>
            {preview.details?.model && (
              <div className="min-w-0"><dt className="text-xs text-muted-foreground">Model</dt><dd className="wrap-anywhere">{preview.details.model}</dd></div>
            )}
            {preview.details?.seconds !== undefined && (
              <div><dt className="text-xs text-muted-foreground">Clip length</dt><dd>{preview.details.seconds} seconds</dd></div>
            )}
            {preview.details?.prompt && (
              <div className="col-span-full"><dt className="text-xs text-muted-foreground">Prompt</dt><dd className="wrap-anywhere whitespace-pre-wrap">{preview.details.prompt}</dd></div>
            )}
          </dl>
          <Button asChild variant="outline" size="sm" className={cn(touchControl, "justify-self-start")}>
            <a href={source} download={entry.kind === "image" ? `sonnely-image.${entry.format}` : "sonnely-video.mp4"}>
              <Download size={15} aria-hidden="true" /> Download {kind.toLowerCase()}
            </a>
          </Button>
        </>
      )}
    </div>
  );
}

function GalleryItem({ entry }: { entry: GalleryEntry }) {
  const kind = entry.kind === "image" ? "Image" : "Video";
  const source = entry.kind === "image" ? galleryImage(entry) : videoMedia(entry.ref);
  return (
    <li>
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" className="block w-full cursor-pointer overflow-hidden rounded-lg border border-border bg-card text-start text-card-foreground hover:border-ring focus-visible:outline-2 focus-visible:outline-ring">
            {entry.kind === "image"
              ? <img src={source} loading="lazy" alt="" className="aspect-video w-full bg-background object-cover" />
              : <span className="grid aspect-video w-full place-items-center bg-background"><Play size={24} aria-hidden="true" /></span>}
            <span className="flex min-w-0 flex-col gap-0.5 px-2 py-1.5">
              <span className="text-xs font-medium">{kind}</span>
              <time className="truncate text-xs text-muted-foreground" dateTime={new Date(entry.startedAt).toISOString()}>{dateTime(entry.startedAt)}</time>
            </span>
          </button>
        </DialogTrigger>
        <DialogContent closeLabel="Close media preview" className="z-100 max-h-[calc(100dvh-1rem)] w-[min(44rem,calc(100%_-_1rem))] max-w-none gap-3 overflow-y-auto p-4">
          <DialogTitle className="me-10">{kind} preview</DialogTitle>
          <GalleryPreviewPanel entry={entry} source={source} />
        </DialogContent>
      </Dialog>
    </li>
  );
}

function GalleryContents({ signedIn, history, snapshot, retry }: GalleryContentsProps) {
  if (!signedIn) return <p role="status" className="px-2 py-3 text-xs text-muted-foreground">Connect a wallet to see your generated media.</p>;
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
  return <ul className="grid gap-2 p-1">{snapshot.entries.map((entry) => <GalleryItem key={entry.ref} entry={entry} />)}</ul>;
}

function SidebarTabs({ tab, onTab, chats, gallery }: { tab: SidebarTab; onTab: (tab: SidebarTab) => void; chats: ReactNode; gallery: ReactNode }) {
  const id = useId();
  const buttonsRef = useRef<Partial<Record<SidebarTab, HTMLButtonElement | null>>>({});
  const panelId = (name: SidebarTab) => `${id}-panel-${name}`;
  const tabId = (name: SidebarTab) => `${id}-tab-${name}`;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="tablist" aria-label="Chat workspace" className="grid shrink-0 grid-cols-2 gap-1 px-1">
        {sidebarTabs.map(({ id: item, label }) => (
          <Button key={item} type="button" role="tab" variant={tab === item ? "secondary" : "ghost"} size="sm" className={touchControl}
            id={tabId(item)} aria-selected={tab === item} aria-controls={panelId(item)} tabIndex={tab === item ? 0 : -1}
            ref={(button) => { buttonsRef.current[item] = button; }}
            onClick={() => onTab(item)}
            onKeyDown={(event) => {
              const next = event.key === "Home" ? "chats" : event.key === "End" ? "gallery"
                : event.key === "ArrowLeft" || event.key === "ArrowRight" ? (tab === "chats" ? "gallery" : "chats") : undefined;
              if (next === undefined) return;
              event.preventDefault();
              onTab(next);
              buttonsRef.current[next]?.focus();
            }}>{label}</Button>
        ))}
      </div>
      <div id={panelId("chats")} aria-labelledby={tabId("chats")} role="tabpanel" hidden={tab !== "chats"} className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {tab === "chats" && chats}
      </div>
      <div id={panelId("gallery")} aria-labelledby={tabId("gallery")} role="tabpanel" hidden={tab !== "gallery"} className="min-h-0 flex-1 overflow-y-auto px-1 pb-3">
        {tab === "gallery" && gallery}
      </div>
    </div>
  );
}

export function MediaGallery({ signedIn, history, refreshKey, conversations, children }: MediaGalleryProps) {
  const desktopId = useId();
  const [tab, setTab] = useState<SidebarTab>("chats");
  const [expanded, setExpanded] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [load, setLoad] = useState<{ refreshKey: string; retryCount: number; snapshot: GallerySnapshot }>();
  const attach = useCallback((node: HTMLDivElement | null) => {
    if (node === null) return;
    setLoad(undefined);
    if (!signedIn || history !== true || tab !== "gallery") return;
    const controller = new AbortController();
    const { signal } = controller;
    const publish = (snapshot: GallerySnapshot) => {
      if (!signal.aborted) setLoad({ refreshKey, retryCount, snapshot });
    };
    void watchGallery(signal, publish).catch(() => publish({ status: "unavailable" }));
    return () => controller.abort();
  }, [signedIn, history, tab, refreshKey, retryCount]);
  const snapshot = history === true && load?.refreshKey === refreshKey && load.retryCount === retryCount ? load.snapshot : undefined;
  const gallery = <GalleryContents signedIn={signedIn} history={history} snapshot={snapshot} retry={() => setRetryCount((value) => value + 1)} />;
  return (
    <div ref={attach} className="mx-auto flex min-h-0 w-full max-w-screen-2xl flex-1 gap-2">
      <aside aria-label="Chats and gallery" className={cn("hidden min-h-0 shrink-0 flex-col border-r border-border md:flex", expanded ? "w-56 lg:w-64" : "w-11")}>
        <div className="flex shrink-0 justify-end px-1 py-1">
          <Button variant="ghost" size="icon" aria-expanded={expanded} aria-controls={desktopId} aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"} onClick={() => setExpanded((value) => !value)}>
            {expanded ? <PanelLeftClose size={16} aria-hidden="true" /> : <PanelLeftOpen size={16} aria-hidden="true" />}
          </Button>
        </div>
        <div id={desktopId} hidden={!expanded} className={expanded ? "flex min-h-0 flex-1 flex-col" : undefined}>
          {expanded && <SidebarTabs tab={tab} onTab={setTab} chats={conversations()} gallery={gallery} />}
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="px-2 md:hidden">
          <Dialog open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm" className={touchControl}><Images size={16} aria-hidden="true" /> Chats &amp; Gallery</Button>
            </DialogTrigger>
            <DialogContent closeLabel="Close sidebar" className="top-0 left-0 z-100 h-dvh w-72 max-w-full translate-0 gap-2 rounded-none rounded-e-lg p-3">
              <DialogTitle className="my-1 p-1">Chats &amp; Gallery</DialogTitle>
              <SidebarTabs tab={tab} onTab={setTab} chats={conversations(() => setDrawerOpen(false))} gallery={gallery} />
            </DialogContent>
          </Dialog>
        </div>
        {children}
      </div>
    </div>
  );
}
