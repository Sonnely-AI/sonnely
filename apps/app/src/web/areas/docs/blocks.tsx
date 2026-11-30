// spec/app/docs/index.md, "Story: Read the documentation"
import { browserRequest } from "../../browser-transport.vibe";
import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
import { CopyButton } from "../../../components/CopyButton.tsx";
import {
  ArrowDown,
  ArrowUpRight,
  Box,
  Braces,
  ChevronDown,
  Fingerprint,
  LifeBuoy,
  Play,
  Rocket,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { isValidElement, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { defaultComponents, type Components } from "streamdown";
import { Button, Input, Textarea } from "@repo/ui";
import { apiEndpoints, type Endpoint } from "../../../../gen/app__docs.ts";
import { apiBasePath, apiOrigin, slugify, type Block } from "../../../docs.ts";
import { HighlightedCode, MarkdownContent } from "../../syntax.tsx";

const ICONS: Record<string, typeof Box> = {
  terminal: Terminal,
  box: Box,
  fingerprint: Fingerprint,
  shieldcheck: ShieldCheck,
  rocket: Rocket,
  lifebuoy: LifeBuoy,
};

const tryLinkClass = "inline-flex items-center gap-1 text-[13px] font-semibold whitespace-nowrap text-ring hover:underline focus-visible:underline underline-offset-3";

const guideGridClass = "mt-5 grid grid-cols-2 gap-4 [@media(width<=820px)]:grid-cols-1";
const orderedBoxClass = "my-5 rounded-lg border border-border bg-card px-[clamp(12px,2.8vw,20px)] py-0.75";
const boxClass = new Map([
  ["start", "mt-[18px] mb-11 grid grid-cols-[minmax(0,1.17fr)_repeat(2,minmax(0,1fr))] gap-3.5 [@media(width<=820px)]:grid-cols-1"],
  ["facts", "my-[18px]"],
  ["sequence", orderedBoxClass],
  ["procedure", orderedBoxClass],
]);

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {keyedBlocks(blocks).map(({ key, block }) => (
        <Block_ key={key} block={block} />
      ))}
    </>
  );
}

function keyedBlocks(blocks: Block[]): { key: string; block: Block }[] {
  const occurrences = new Map<string, number>();
  return blocks.map((block) => {
    const base = `${block.kind}-${fingerprint(JSON.stringify(block))}`;
    const occurrence = occurrences.get(base) ?? 0;
    occurrences.set(base, occurrence + 1);
    return { key: `${base}-${occurrence}`, block };
  });
}

function fingerprint(text: string): string {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 1_000_000_007;
  }
  return hash.toString(36);
}

function Block_({ block }: { block: Block }) {
  switch (block.kind) {
    case "md":
      return <Markdown lines={block.lines} />;
    case "box": {
      const content = <Blocks blocks={block.children} />;
      if (block.box === "guidegrid" || block.box === "next") {
        return (
          <nav data-docs-box={block.box} className={block.box === "guidegrid" ? guideGridClass : "mt-[clamp(28px,4vw,45px)]"} aria-label={block.label}>
            {content}
          </nav>
        );
      }
      if (block.box === "support") {
        return (
          <aside data-docs-box={block.box} className="mt-5 rounded-lg border border-border px-4 py-3 text-muted-foreground" aria-label={block.label}>
            {content}
          </aside>
        );
      }
      return (
        <div
          data-docs-box={block.box}
          className={boxClass.get(block.box)}
        >
          {content}
        </div>
      );
    }
    case "card": {
      const Icon = ICONS[block.icon] ?? Box;
      return (
        <a data-docs-part="start-card" className="group/start-card relative grid min-h-33 min-w-0 content-start gap-[9px] rounded-md border border-border bg-card/90 p-[18px] text-foreground shadow-sm hover:border-ring/45 focus-visible:border-ring/45 data-[docs-primary]:row-span-2 data-[docs-primary]:min-h-[278px] data-[docs-primary]:content-end data-[docs-primary]:border-ring/45 [@media(width<=820px)]:data-[docs-primary]:min-h-[230px]" data-docs-primary={block.primary ? "" : undefined} href={block.href}>
          <Icon size={20} aria-hidden="true" className="size-[34px] rounded-sm bg-accent p-2 text-ring" />
          <ArrowUpRight size={15} aria-hidden="true" className="absolute top-[15px] right-[15px] text-ring" />
          <span data-docs-part="start-card-title" className="text-[17px]/[1.2] font-[650]">{block.title}</span>
          <span data-docs-part="start-card-description" className="text-sm/[1.45] text-muted-foreground group-data-[docs-primary]/start-card:text-foreground/85">{block.description}</span>
        </a>
      );
    }
    case "group": {
      const Icon = ICONS[block.icon];
      return (
        <section data-docs-part="guide-group" className="min-w-0 rounded-md border border-border bg-card/85 p-[18px] [&_a]:flex [&_a]:min-h-[38px] [&_a]:items-center [&_a]:justify-between [&_a]:rounded-compact [&_a]:px-1.5 [&_a]:py-1.25 [&_a]:text-sm [&_a]:text-foreground [&_a]:no-underline [&_a]:after:text-xl [&_a]:after:text-ring [&_a]:after:content-['›'] [&_a:is(:hover,:focus-visible)]:bg-accent [&_a:is(:hover,:focus-visible)]:text-ring">
          <h3 id={block.id} className="mb-3 flex items-center gap-2 text-[17px]">
            {Icon && <Icon size={16} aria-hidden="true" className="text-ring" />} {block.title}
          </h3>
          <ul className="m-0 grid list-none gap-0.5 p-0">
            {keyedBlocks(block.children).map(({ key, block: child }) => (
              <li key={key} className="not-first:border-t not-first:border-border/65">
                <Block_ block={child} />
              </li>
            ))}
          </ul>
        </section>
      );
    }
    case "link":
      return (
        <a id={block.id === "" ? undefined : block.id} href={block.href}>
          {block.title}
        </a>
      );
    case "steps":
      return (
        <div data-docs-part="steps" className="relative mt-7 mb-[34px] ml-3.5 grid gap-[30px] border-l border-border pl-[30px] [counter-reset:docs-step]">
          <Blocks blocks={block.children.filter((step): step is Block & { kind: "step" } => step.kind === "step")} />
        </div>
      );
    case "step":
      return (
        <div data-docs-part="step" className="relative min-w-0 [counter-increment:docs-step] before:absolute before:top-0.5 before:-left-[46px] before:grid before:size-[31px] before:place-items-center before:rounded-full before:bg-accent before:font-[650] before:text-ring before:content-[counter(docs-step)]">
          <Blocks blocks={block.children} />
        </div>
      );
    case "tabs":
      return <Tabs block={block} />;
    case "tab":
      return null;
    case "apiref":
      return <ApiReference />;
  }
}

function Tabs({ block }: { block: Block & { kind: "tabs" } }) {
  const tabs = block.children.filter((c): c is Block & { kind: "tab" } => c.kind === "tab");
  const [active, setActive] = useState(0);
  const tabRef = useRef<HTMLButtonElement[]>([]);
  const tab = tabs[active] ?? tabs[0];
  const id = useId();
  const tabId = (index: number) => `${id}-tab-${index}`;
  const panelId = (index: number) => `${id}-panel-${index}`;
  const activate = (index: number) => {
    setActive(index);
    tabRef.current[index]?.focus();
  };
  return (
    <div data-docs-part="tabs" className="my-[18px] overflow-hidden rounded-md border border-border bg-card">
      <div data-docs-part="tabs-list" className="flex gap-1 border-b border-border bg-secondary p-[7px]" role="tablist">
        {tabs.map((t, i) => (
          <Button variant="ghost" size="auto"
            key={t.label}
            type="button"
            role="tab"
            className="min-h-[34px] rounded-compact px-2.5 py-1.25 text-muted-foreground focus-visible:bg-accent focus-visible:text-foreground aria-selected:bg-accent aria-selected:text-foreground"
            id={tabId(i)}
            aria-selected={i === active}
            aria-controls={panelId(i)}
            ref={(element) => {
              if (element) tabRef.current[i] = element;
            }}
            onClick={() => setActive(i)}
            onKeyDown={(event) => {
              const offset = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (offset === 0) return;
              event.preventDefault();
              activate((active + offset + tabs.length) % tabs.length);
            }}
          >
            {t.label}
          </Button>
        ))}
      </div>
      {tab && (
        <div
          data-docs-part="tab-panel"
          className="px-3.5 pt-1 pb-3.5 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-ring"
          role="tabpanel"
          id={panelId(active)}
          aria-labelledby={tabId(active)}
          tabIndex={0}
        >
          <Blocks blocks={tab.children} />
        </div>
      )}
    </div>
  );
}

const TRYIT_KEY_STORAGE = "sonnely.docs.tryit.key";

const JSON_EXAMPLES: Record<string, Record<string, unknown>> = {
  "/chat/completions": {
    model: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
    messages: [{ role: "user", content: "Summarize this request in one sentence." }],
    max_tokens: 64,
  },
  "/embeddings": { model: "Qwen/Qwen3-Embedding-0.6B", input: "Solana transaction" },
  "/rerank": {
    model: "Qwen/Qwen3-Reranker-0.6B",
    query: "Solana network fees",
    documents: ["Solana charges a small fee per transaction.", "The sky is blue."],
  },
  "/images/generations": { model: "black-forest-labs/FLUX.2-klein-4B", prompt: "A watercolor painting of a quiet harbor at dawn" },
  "/systemone": {
    model: "levanto/sage-2",
    state: "The request asks about billing.",
    questions: { decision: { type: "noul", instructions: "Is this about billing?" } },
  },
  "/responses": { model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", input: "Explain what a Solana transaction fee covers.", stream: false, store: false },
  "/redact": { model: "pii-filter", text: "Contact the sample customer at alice@example.com." },
  "/audio/speech": { model: "voxtral-tts", input: "Welcome to Sonnely." },
};

const UPLOAD_ENDPOINTS: Record<string, string> = {
  "/images/edits": "a multipart image upload",
  "/audio/transcriptions": "a multipart audio upload",
  "/audio/translations": "a multipart WAV upload",
  "/convert/file": "a multipart PDF upload",
  "/realtime": "a WebSocket session",
};

function ApiReference() {
  const rows: Endpoint[] = apiEndpoints;
  const baseUrl = apiOrigin + apiBasePath;
  const [open, setOpen] = useState("");
  const [apiKey, setApiKey] = useState(() => {
    try {
      return readDeviceValue(TRYIT_KEY_STORAGE) ?? "";
    } catch {
      return "";
    }
  });
  const rememberApiKey = (key: string) => {
    setApiKey(key);
    try {
      writeDeviceValue(TRYIT_KEY_STORAGE, key);
    } catch {
      return;
    }
  };
  return (
    <div data-docs-part="api-entry" className="mb-[22px]">
      <div data-docs-part="api-base" className="mb-[11px] flex flex-wrap items-center justify-between gap-x-[18px] gap-y-3 rounded-lg border border-border bg-secondary px-[18px] py-[17px]">
        <div className="grid min-w-0 gap-[7px]">
          <span className="flex items-center gap-[7px] font-mono text-xs font-[650] text-ring">
            <Braces size={16} aria-hidden="true" /> Base URL
          </span>
          <code className="inline-block max-w-full rounded-compact border border-border bg-background px-2 py-1.25 text-sm wrap-anywhere">{baseUrl}</code>
        </div>
        <CopyButton variant="secondary" data-docs-part="copy-base" className="min-h-9 gap-[7px] rounded-control border border-border bg-accent px-3 py-[7px] text-[13px]" value={baseUrl} label="Copy base URL" />
      </div>
      <div data-docs-part="endpoints" className="grid gap-[9px]" role="list" aria-label="API endpoints">
        {rows.map((endpoint) => {
          const expanded = open === endpoint.path;
          return (
            <div data-docs-part="endpoint" className="overflow-hidden rounded-sm border border-border bg-card/90 data-[open]:border-ring/45 hover:border-ring" key={endpoint.path} data-open={expanded ? "" : undefined} role="listitem">
              <Button variant="ghost" size="auto"
                type="button"
                data-docs-part="endpoint-row"
                className="group/endpoint grid min-h-18 w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-2.5 px-4 py-[11px] text-start text-foreground hover:bg-accent/45 focus-visible:bg-accent/45"
                aria-expanded={expanded}
                aria-controls={`tryit-${endpoint.path.replaceAll("/", "-")}`}
                onClick={() => setOpen(expanded ? "" : endpoint.path)}
              >
                <span className="inline-grid h-6 min-w-[34px] place-items-center rounded-compact bg-accent px-[7px] font-mono text-xs font-bold text-ring data-[method=GET]:bg-ok/15 data-[method=GET]:text-foreground" data-method={endpoint.method}>
                  {endpoint.method}
                </span>
                <span className="grid min-w-0 gap-1">
                  <code className="max-w-full rounded-compact bg-secondary px-1.25 py-0.5 text-sm wrap-anywhere">{endpoint.path}</code>
                  <small className="text-[13px] text-muted-foreground">{endpoint.description}</small>
                </span>
                <ChevronDown size={16} aria-hidden="true" className="text-ring transition-transform duration-150 group-aria-expanded/endpoint:rotate-180" />
              </Button>
              {expanded && <TryPanel endpoint={endpoint} apiKey={apiKey} onKeyChange={rememberApiKey} baseUrl={baseUrl} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TryPanel({
  endpoint,
  apiKey,
  onKeyChange,
  baseUrl,
}: {
  endpoint: Endpoint;
  apiKey: string;
  onKeyChange: (key: string) => void;
  baseUrl: string;
}) {
  const example = JSON_EXAMPLES[endpoint.path];
  const upload = UPLOAD_ENDPOINTS[endpoint.path];
  const testable = example !== undefined || (endpoint.method === "GET" && upload === undefined);
  const isPublic = endpoint.method === "GET" && (endpoint.path === "/models" || endpoint.path === "/provider-models");
  const [body, setBody] = useState(() => (example ? JSON.stringify(example, null, 2) : ""));
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ status: number; ok: boolean; text: string; json: boolean } | null>(null);
  const [bodyError, setBodyError] = useState("");

  const send = async () => {
    let parsed: string | undefined;
    if (example !== undefined) {
      try {
        parsed = JSON.stringify(JSON.parse(body));
        setBodyError("");
      } catch {
        setBodyError("The body is not valid JSON.");
        return;
      }
    }
    setSending(true);
    setResult(null);
    try {
      const headers: Record<string, string> = {};
      if (parsed !== undefined) headers["Content-Type"] = "application/json";
      if (apiKey.trim() !== "") headers.Authorization = `Bearer ${apiKey.trim()}`;
      const response = await browserRequest(apiBasePath + endpoint.path, {
        method: endpoint.method === "POST" ? "POST" : "GET",
        headers,
        body: parsed,
      });
      const type = response.headers.get("content-type") ?? "";
      let text: string;
      if (type.includes("json")) {
        text = JSON.stringify(await response.json(), null, 2);
      } else if (type.startsWith("audio/") || type.includes("octet-stream")) {
        const bytes = await response.arrayBuffer();
        text = `Binary ${type || "response"} — ${bytes.byteLength.toLocaleString()} bytes. File responses download in the Playground or your client.`;
      } else {
        text = await response.text();
      }
      setResult({ status: response.status, ok: response.ok, text: text.slice(0, 4000), json: type.includes("json") });
    } catch (cause) {
      setResult({ status: 0, ok: false, text: cause instanceof Error ? cause.message : "The request failed to reach the gateway.", json: false });
    } finally {
      setSending(false);
    }
  };

  return (
    <div data-docs-part="tryit" className="grid gap-[13px] border-t border-border bg-secondary/62 px-4 pt-3.5 pb-4" id={`tryit-${endpoint.path.replaceAll("/", "-")}`}>
      <div data-docs-part="tryit-url" className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
        <code className="min-w-[min(100%,260px)] flex-1 rounded-compact border border-border bg-background px-2 py-1.25 text-[12.5px] wrap-anywhere">
          {endpoint.method} {baseUrl + endpoint.path}
        </code>
        <a href={endpoint.anchor} data-docs-part="tryit-link" className={tryLinkClass}>
          Reference <ArrowDown size={12} aria-hidden="true" />
        </a>
        <a href="/console/chat" data-docs-part="tryit-link" className={tryLinkClass}>
          Playground <ArrowUpRight size={12} aria-hidden="true" />
        </a>
      </div>
      {!isPublic && testable && (
        <label data-docs-part="tryit-key" className="grid gap-1.5">
          <span className="font-mono text-xs font-[650] tracking-[0.06em] text-muted-foreground uppercase">API key</span>
          <Input
            type="password"
            className="min-h-[38px] w-[min(100%,380px)] px-3 py-0 font-mono text-[13px]"
            value={apiKey}
            onChange={(event) => onKeyChange(event.target.value)}
            placeholder="Paste a workspace key"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      )}
      {example !== undefined && (
        <label data-docs-part="tryit-body" className="grid gap-1.5">
          <span className="font-mono text-xs font-[650] tracking-[0.06em] text-muted-foreground uppercase">JSON body</span>
          <Textarea className="w-full resize-y px-3 py-2.5 font-mono text-[12.5px]/[1.55] [scrollbar-width:thin]" value={body} onChange={(event) => setBody(event.target.value)} rows={Math.min(12, body.split("\n").length + 1)} spellCheck={false} />
        </label>
      )}
      {bodyError !== "" && <p data-docs-part="tryit-error" className="text-[13px] text-destructive">{bodyError}</p>}
      {testable ? (
        <div data-docs-part="tryit-actions" className="flex flex-wrap items-center gap-x-3.5 gap-y-2">
          <Button variant="ghost" size="auto" type="button" data-docs-part="tryit-send" className="min-h-[38px] gap-[7px] rounded-control border border-ring/45 bg-accent px-3.5 py-[7px] text-[13.5px] font-[650] text-ring hover:border-ring focus-visible:border-ring disabled:cursor-progress disabled:opacity-60" disabled={sending} onClick={() => void send()}>
            <Play size={13} aria-hidden="true" /> {sending ? "Sending…" : `Send ${endpoint.method}`}
          </Button>
          {endpoint.method !== "GET" && apiKey.trim() === "" && <small className="text-[12.5px] text-muted-foreground">Without a key the gateway answers 401 — itself a live response.</small>}
        </div>
      ) : (
        <p data-docs-part="tryit-note" className="text-[13.5px]/[1.55] text-muted-foreground">
          This endpoint needs {upload ?? "a file upload"}. Try it in the <a href="/console/chat">console Playground</a> with your signed-in
          workspace.
        </p>
      )}
      {result !== null && (
        <div data-docs-part="tryit-result" className="overflow-hidden rounded-sm border border-border bg-background" data-ok={result.ok ? "" : undefined}>
          <span data-docs-part="tryit-status" className="flex min-h-[34px] items-center border-b border-border bg-destructive/15 px-3 py-1.25 font-mono text-xs font-bold tracking-[0.04em] text-destructive data-[ok]:bg-ok/15 data-[ok]:text-foreground" data-ok={result.ok ? "" : undefined}>
            {result.status === 0 ? "Network error" : `HTTP ${result.status}`}
          </span>
          <pre tabIndex={0} aria-label="API response" className="max-h-[340px] overflow-auto p-3 text-[12.5px]/[1.55] [scrollbar-width:thin]">{result.json ? <HighlightedCode source={result.text} language="json" /> : result.text}</pre>
        </div>
      )}
    </div>
  );
}

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return textOf(node.props.children);
  }
  return "";
}

const DefaultCode = defaultComponents.code;

function DocsCode(props: ComponentProps<typeof DefaultCode>) {
  const metastring = props.node?.properties?.metastring;
  const title =
    typeof metastring === "string" ? /(?:^|\s)title="([^"]+)"/.exec(metastring)?.[1] : undefined;
  if (title === undefined || props.className?.includes("language-") !== true) {
    return <DefaultCode {...props} />;
  }
  return (
    <div data-docs-part="titled-code" className="relative max-w-full [&_[data-streamdown=code-block-header]>span]:invisible">
      <DefaultCode {...props} />
      <div data-docs-part="code-title" className="pointer-events-none absolute top-0 left-3.5 z-1 flex h-10 items-center font-mono text-xs text-muted-foreground">{title}</div>
    </div>
  );
}

const mdComponents: Components = {
  code: DocsCode,
  h2: ({ children }) => <h2 id={slugify(textOf(children))}>{children}</h2>,
  h3: ({ children }) => <h3 id={slugify(textOf(children))}>{children}</h3>,
  a: ({ href = "", children }) => (
    <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noreferrer" : undefined}>
      {children}
    </a>
  ),
};

function dedentMarkdown(text: string) {
  let fence = "";
  return text
    .split("\n")
    .map((line) => {
      const marker = /^ {0,3}(```+|~~~+)/.exec(line)?.[1];
      if (fence !== "") {
        if (marker?.startsWith(fence[0])) fence = "";
        return line;
      }
      if (marker) {
        fence = marker[0];
        return line;
      }
      return line.startsWith("    ") ? line.slice(4) : line;
    })
    .join("\n");
}

export function Markdown({ lines }: { lines: string[] }) {
  const text = lines
    .join("\n")
    .trim()
    .replace(/\n(?=\d+\. \*\*)/g, "\n\n");
  if (text === "") return null;
  const dedented = dedentMarkdown(text);
  return (
    <div data-docs-part="prose">
      <MarkdownContent
        components={mdComponents}
        mode="static"
        normalizeHtmlIndentation
        lineNumbers={false}
        controls={{ code: { copy: true, download: false }, table: false, image: false }}
      >
        {dedented}
      </MarkdownContent>
    </div>
  );
}
