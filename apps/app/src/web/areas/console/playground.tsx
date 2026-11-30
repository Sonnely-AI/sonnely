import { cn, Select } from "@repo/ui";
import { createContext, use, useRef, useState, type ReactNode } from "react";
import { useConsoleShell } from "./frame.tsx";
import { PlaygroundInference, workloadOptions, type Workload } from "./playground-inference.tsx";

const requestToolbarClass = "flex shrink-0 flex-wrap items-center gap-2.5 border-b border-border [padding:.625rem_clamp(.75rem,_2vw,_1.25rem)]";

const compactToolbarClass = [
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:grid [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:grid-cols-[minmax(0,_1fr)_auto] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[gap:.375rem_.625rem] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:py-1.5",
  "[@media(width<=420px)]:grid [@media(width<=420px)]:grid-cols-[minmax(0,_1fr)] [@media(width<=420px)]:gap-1.5 [@media(width<=420px)]:py-1.5",
].join(" ");

const toolbarControlsClass = "flex flex-1 items-center flex-wrap gap-2 min-w-0 min-h-12 [@media(width<=700px)]:basis-full";

const compactControlsClass = "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:row-start-2 [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:col-span-full [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:min-h-0";

const routePathClass = "ms-auto text-muted-foreground text-[.75rem] [overflow-wrap:anywhere] [@media(width<=680px)]:ms-0";

const compactRoutePathClass = [
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:row-start-1 [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:col-start-2 [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:ms-0 [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:text-[.6875rem]",
  "[@media(width<=420px)]:row-start-3 [@media(width<=420px)]:col-start-1 [@media(width<=420px)]:whitespace-normal",
].join(" ");

const playgroundModeClass = "motion-safe:[&:not([hidden])]:animate-playground-content-in";

const groups = {
  Text: ["responses", "embeddings", "rerank", "systemone"],
  Audio: ["audio/transcriptions", "realtime", "audio/translations", "audio/speech"],
  Documents: ["convert/file", "redact"],
  Images: ["images/generations", "images/edits"],
} satisfies Record<string, Workload[]>;

const PlaygroundControlsContext = createContext<{
  mount: HTMLDivElement | null;
  chat: boolean;
  select: (endpoint: Workload) => void;
}>({
  mount: null,
  chat: false,
  select: () => {},
});

export function usePlaygroundControls() {
  return use(PlaygroundControlsContext);
}

export function Playground({ children, signedIn }: { children: ReactNode; signedIn: boolean }) {
  const { playgroundNotices } = useConsoleShell();
  const [endpoint, setEndpoint] = useState<Workload | "chat">("chat");
  const [visited, setVisited] = useState<Workload[]>([]);
  const [controls, setControls] = useState<HTMLDivElement | null>(null);
  const endpointPickerRef = useRef<HTMLSelectElement>(null);
  const [running, setRunning] = useState(false);

  function choose(next: Workload | "chat") {
    if (next === endpoint || running) return;
    if (next !== "chat") setVisited((current) => (current.includes(next) ? current : [...current, next]));
    setEndpoint(next);
  }

  const chat = endpoint === "chat";
  const route = chat ? "POST /chat/completions" : endpoint === "realtime" ? "WS /realtime" : "POST /" + endpoint;

  return (
    <div data-playground-canvas data-playground-chat={chat ? "" : undefined} className={chat ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0"}>
      <div data-playground-request-toolbar className={cn(requestToolbarClass, chat && compactToolbarClass)}>
        <label data-playground-endpoint-picker className="flex min-w-0 max-w-full flex-initial flex-wrap items-center gap-x-3 gap-y-1.5 text-[.875rem] font-[550] [@media(width<=680px)]:w-full">
          <span className="sr-only">Endpoint</span>
          <Select
            className="min-h-11 w-[min(19.5rem,_100%)] max-w-full [[data-playground-endpoint-picker]_&]:[font:inherit] [@media(width<=700px)]:w-full"
            ref={endpointPickerRef}
            value={endpoint}
            disabled={running}
            onChange={(event) => {
              choose(event.currentTarget.value as Workload | "chat");
            }}
          >
            <option value="chat">Chat Completions</option>
            {Object.entries(groups).map(([label, endpoints]) => (
              <optgroup key={label} label={label}>
                {endpoints.map((id) => (
                  <option key={id} value={id}>
                    {workloadOptions[id].label}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </label>
        <div data-playground-toolbar-controls className={cn(toolbarControlsClass, chat && compactControlsClass)} ref={setControls} />
        <code data-playground-route-path className={cn(routePathClass, chat && compactRoutePathClass)}>{route}</code>
      </div>
      <PlaygroundControlsContext
        value={{
          mount: controls,
          chat,
          select: (next) => {
            choose(next);
            endpointPickerRef.current?.focus();
          },
        }}
      >
        <div data-playground-stage className={chat ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0 [min-block-size:clamp(30rem,_calc(100dvh_-_9rem),_49rem)]"}>
          {!chat && playgroundNotices}
          <div data-playground-mode className={cn(playgroundModeClass, chat && "flex min-h-0 flex-1 flex-col")} hidden={!chat}>
            {children}
          </div>
          {visited.map((id) => (
            <div className={playgroundModeClass} data-playground-mode key={id} hidden={endpoint !== id}>
              <PlaygroundInference
                endpoint={id}
                signedIn={signedIn}
                onRunningChange={setRunning}
                controls={endpoint === id ? controls : null}
              />
            </div>
          ))}
        </div>
      </PlaygroundControlsContext>
    </div>
  );
}
