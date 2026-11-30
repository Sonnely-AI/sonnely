import { cn, Select } from "@repo/ui";
import { createContext, use, useRef, useState, type ReactNode } from "react";
import { useConsoleShell } from "./frame.tsx";
import { PlaygroundInference, workloadOptions, type Workload } from "./playground-inference.tsx";

const playgroundRequestToolbarClass = cn("flex shrink-0 flex-wrap items-center gap-2.5 [padding:.625rem_clamp(.75rem,_2vw,_1.25rem)]", ([
  "[[data-console-playground]_&_label]:flex [[data-console-playground]_&_label]:items-center [[data-console-playground]_&_label]:flex-wrap [[data-console-playground]_&_label]:[gap:.375rem_.75rem] [[data-console-playground]_&_label]:text-[.875rem] [[data-console-playground]_&_label]:font-[550] [[data-console-playground]_&_label]:[max-inline-size:100%]",
  "[[data-console-playground]_&_select]:[inline-size:clamp(15rem,_24vw,_20rem)] [[data-console-playground]_&_select]:[max-inline-size:100%] [[data-console-playground]_&_select]:[min-block-size:2.75rem] [[data-console-playground]_&_select]:[font:inherit]",
  "[@media(width<=680px)]:[[data-console-playground]_&_label]:[inline-size:100%]",
  "[@media(width<=680px)]:[[data-console-playground]_&_select]:[inline-size:100%]",
  "[[data-console-playground]_&]:[border-block-end:1px_solid_var(--border)]",
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:grid [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:grid-cols-[minmax(0,_1fr)_auto] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[gap:.375rem_.625rem] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[padding-block:.375rem]",
  "[@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:grid [@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:grid-cols-[minmax(0,_1fr)] [@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:[gap:.375rem] [@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:[padding-block:.375rem]",
].join(" ")));

const playgroundEndpointPickerClass = cn("min-w-0", ([
  "[[data-console-playground]_&]:[flex:0_1_auto]",
  "[[data-console-playground]_[data-playground-request-toolbar]_&_select]:[inline-size:min(19.5rem,_100%)]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-playground-request-toolbar]_&_select]:[inline-size:100%]",
].join(" ")));

const playgroundToolbarControlsClass = cn("flex flex-1 items-center flex-wrap gap-2 [min-inline-size:0] [min-block-size:3rem]", ([
  "[@media(width<=700px)]:[[data-console-playground]_&]:[flex-basis:100%]",
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[grid-row:2] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[grid-column:1_/_-1] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[min-block-size:0]",
].join(" ")));

const playgroundRoutePathClass = cn("ms-[auto]", ([
  "[[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[.75rem] [[data-console-playground]_&]:[overflow-wrap:anywhere]",
  "[@media(width<=680px)]:[[data-console-playground]_&]:[margin-inline-start:0]",
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[grid-row:1] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[grid-column:2] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[margin-inline-start:0] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:text-[.6875rem]",
  "[@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:[grid-row:3] [@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:[grid-column:1] [@media(width<=420px)]:[[data-console-playground]_[data-playground-chat]_&]:whitespace-normal",
].join(" ")));

const playgroundModeClass = ([
  "[[data-console-playground]_&:not([hidden])]:animate-playground-content-in",
  "motion-reduce:[[data-console-playground]_&:not([hidden])]:animate-none",
].join(" "));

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
      <div data-playground-request-toolbar className={playgroundRequestToolbarClass}>
        <label data-playground-endpoint-picker className={playgroundEndpointPickerClass}>
          <span className="sr-only">Endpoint</span>
          <Select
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
        <div data-playground-toolbar-controls className={playgroundToolbarControlsClass} ref={setControls} />
        <code data-playground-route-path className={playgroundRoutePathClass}>{route}</code>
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
          <div data-playground-mode className={cn(chat ? "flex min-h-0 flex-1 flex-col" : undefined, ([
            "[[data-console-playground]_&:not([hidden])]:animate-playground-content-in",
            "motion-reduce:[[data-console-playground]_&:not([hidden])]:animate-none",
          ].join(" ")))} hidden={!chat}>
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
