import { createContext, useRef, useState, type ReactNode } from "react";
import { Terminal } from "lucide-react";
import { useConsoleShell } from "./frame.tsx";
import { PlaygroundInference, workloadOptions, type Workload } from "./playground-inference.tsx";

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

export const PlaygroundControls = PlaygroundControlsContext;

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
      <div data-playground-request-toolbar className="flex shrink-0 flex-wrap items-center gap-2.5 [padding:.625rem_clamp(.75rem,_2vw,_1.25rem)]">
        <label data-playground-endpoint-picker className="relative [min-inline-size:0]">
          <Terminal size={17} aria-hidden="true" />
          <span className="sr-only">Endpoint</span>
          <select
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
          </select>
        </label>
        <div data-playground-toolbar-controls className="flex flex-1 items-center flex-wrap gap-2 [min-inline-size:0] [min-block-size:3rem]" ref={setControls} />
        <code data-playground-route-path className="ms-[auto]">{route}</code>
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
          <div data-playground-mode className={chat ? "flex min-h-0 flex-1 flex-col" : undefined} hidden={!chat}>
            {children}
          </div>
          {visited.map((id) => (
            <div data-playground-mode key={id} hidden={endpoint !== id}>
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
