import { cn, Select } from "@repo/ui";
import { createContext, use, useRef, useState, type ReactNode } from "react";
import { PlaygroundInference, workloadOptions, type Workload } from "./playground-inference.tsx";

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
  notices?: ReactNode;
  select: (endpoint: Workload) => void;
}>({
  mount: null,
  chat: false,
  select: () => {},
});

export function usePlaygroundControls() {
  return use(PlaygroundControlsContext);
}

export function Playground({ children, signedIn, notices }: { children: ReactNode; signedIn: boolean; notices?: ReactNode }) {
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
      <div data-playground-request-toolbar className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border-b border-border px-2 py-1 md:flex md:flex-wrap md:px-3 md:py-1.5">
        <label data-playground-endpoint-picker className="block min-w-0 md:max-w-56">
          <span className="sr-only">Endpoint</span>
          <Select
            className="min-h-11 w-full max-w-full px-2.5 text-base font-550 md:min-h-9 md:text-sm pointer-coarse:min-h-11"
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
        <div data-playground-toolbar-controls className="col-span-full row-start-2 flex min-w-0 flex-1 flex-wrap items-center gap-1 empty:hidden" ref={setControls} />
        <code data-playground-route-path className="col-start-2 row-start-1 max-w-28 wrap-anywhere text-end text-xs text-muted-foreground md:ms-auto md:max-w-none">{route}</code>
      </div>
      <PlaygroundControlsContext
        value={{
          mount: controls,
          chat,
          notices,
          select: (next) => {
            choose(next);
            endpointPickerRef.current?.focus();
          },
        }}
      >
        <div data-playground-stage className={cn("min-w-0", chat && "flex min-h-0 flex-1 flex-col")}>
          {!chat && notices}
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
