import { blobDataUrl, browserRequest } from "../../browser-transport.vibe";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { createPortal } from "react-dom";
import { ArrowRight, FileUp, History } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type Ref } from "react";
import { z } from "zod";
import { cn, Select, Alert, Button, Input, Textarea } from "@repo/ui";
import { providerIds, providerNames, specializedRoutes } from "./playground-data.ts";
import { PlaygroundResultContent } from "./playground-result-content.tsx";
import { transcribeRealtime } from "./realtime.vibe";

const playgroundRunHistoryClass = cn("relative self-center", ([
  "[[data-console-playground]_&_summary]:cursor-pointer [[data-console-playground]_&_summary]:[list-style:none]",
  "[[data-console-playground]_&_summary::-webkit-details-marker]:hidden",
  "[@media(width<=480px)]:[[data-console-playground]_&]:static",
].join(" ")));

const playgroundRunListClass = cn("grid gap-1.5 [margin-block-start:.5rem] absolute z-3 [min-inline-size:min(16rem,_calc(100vw_-_3rem))] p-2.5", ([
  "[[data-console-playground]_&_p]:text-muted-foreground [[data-console-playground]_&_p]:text-[.8125rem]",
  "[[data-console-playground]_&_button]:flex [[data-console-playground]_&_button]:items-baseline [[data-console-playground]_&_button]:flex-wrap [[data-console-playground]_&_button]:[gap:.25rem_.625rem] [[data-console-playground]_&_button]:justify-between [[data-console-playground]_&_button]:[min-block-size:2.75rem] [[data-console-playground]_&_button]:[padding:.5rem_.625rem] [[data-console-playground]_&_button]:border [[data-console-playground]_&_button]:border-border [[data-console-playground]_&_button]:rounded-control [[data-console-playground]_&_button]:bg-background [[data-console-playground]_&_button]:[overflow-wrap:anywhere] [[data-console-playground]_&_button]:[text-align:start]",
  "[[data-console-playground]_&_button[aria-pressed='true']]:border-ring [[data-console-playground]_&_button[aria-pressed='true']]:bg-accent",
  "[[data-console-playground]_&]:[inset-inline-end:0] [[data-console-playground]_&]:[inset-block-start:100%] [[data-console-playground]_&]:border [[data-console-playground]_&]:border-border [[data-console-playground]_&]:rounded-sm [[data-console-playground]_&]:bg-card [[data-console-playground]_&]:shadow-sm",
].join(" ")));

const playgroundFileClass = cn("grid gap-2 p-3.5", ([
  "[[data-console-playground]_&_p]:text-muted-foreground",
  "[[data-console-playground]_&]:[border:1px_dashed_var(--border)] [[data-console-playground]_&]:rounded-sm",
  "[[data-console-playground]_&_p]:text-[.875rem] [[data-console-playground]_&_p]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&_label_span]:flex [[data-console-playground]_&_label_span]:items-center [[data-console-playground]_&_label_span]:[gap:.5rem]",
].join(" ")));

const playgroundRequestClass = cn(cn("grid content-start gap-4 [padding:1rem_clamp(.875rem,_2vw,_1.375rem)] [min-inline-size:0]", ([
  "[[data-console-part='console'][data-motion='on']_&:is([data-console-part='console-content']_>_*,_[data-chat-part='entry'],_[data-playground-entry])]:animate-workspace-content-in",
  "[[data-console-part='console'][data-motion='off']_&:is([data-console-part='console-content']_>_*,_[data-chat-part='entry'],_[data-playground-entry])]:animate-none",
].join(" "))), ([
  "[[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry']):has([data-chat-part='composer']):focus-within]:[border-color:var(--field-focus-edge)] [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry']):has([data-chat-part='composer']):focus-within]:shadow-sm",
  "[[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:bg-card [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:border [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:border-border [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:rounded-xl [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:shadow-sm",
  "[[data-console-playground]_[data-playground-editor]_&]:p-0 [[data-console-playground]_[data-playground-editor]_&]:border-0 [[data-console-playground]_[data-playground-editor]_&]:rounded-none [[data-console-playground]_[data-playground-editor]_&]:bg-transparent [[data-console-playground]_[data-playground-editor]_&]:shadow-none",
  "[[data-console-playground]_[data-playground-editor]_&:has(textarea:focus-visible)]:[outline:none]",
  "[[data-console-playground]_[data-playground-editor]_&_textarea]:rounded-sm [[data-console-playground]_[data-playground-editor]_&_textarea]:[min-block-size:6rem]",
].join(" ")));

const playgroundRunActionsClass = cn("flex flex-wrap justify-end items-center gap-2", ([
  "[[data-console-playground]_&_p]:text-muted-foreground",
  "[[data-console-playground]_&_p]:[flex-basis:100%] [[data-console-playground]_&_p]:[text-align:end]",
  "[[data-console-playground]_&_>_button]:[min-block-size:2.75rem]",
  "[[data-console-playground]_[data-playground-editor]_&]:items-center [[data-console-playground]_[data-playground-editor]_&]:[padding-block-start:.75rem] [[data-console-playground]_[data-playground-editor]_&]:[border-block-start:1px_solid_var(--border)]",
].join(" ")));

const playgroundRouteSummaryClass = cn("flex flex-wrap justify-between [gap:.25rem_.75rem]", ([
  "[[data-console-playground]_&]:text-muted-foreground",
  "[[data-console-playground]_&]:text-[.8125rem]",
  "[[data-console-playground]_&_a]:underline [[data-console-playground]_&_a]:[text-underline-offset:.18em]",
  "[[data-console-playground]_[data-playground-editor]_&]:[flex:1_1_12rem] [[data-console-playground]_[data-playground-editor]_&]:justify-start [[data-console-playground]_[data-playground-editor]_&]:items-center",
].join(" ")));

const playgroundPaneHeaderClass = cn("flex items-center justify-between flex-wrap gap-3 [min-block-size:3.25rem] [padding:.75rem_clamp(.875rem,_2vw,_1.375rem)]", ([
  "[[data-console-playground]_&]:[border-block-end:1px_solid_var(--border)]",
  "[[data-console-playground]_&_h2]:text-[1.125rem] [[data-console-playground]_&_h2]:tracking-[-.025em]",
  "[[data-console-playground]_[data-playground-editor]_&]:[padding-inline:0]",
].join(" ")));

const playgroundResultClass = cn("grid content-start gap-4 [padding:1rem_clamp(.875rem,_2vw,_1.375rem)] [min-inline-size:0] flex-1", ([
  "[[data-console-playground]_&_pre]:m-0 [[data-console-playground]_&_pre]:[padding:.875rem] [[data-console-playground]_&_pre]:[max-block-size:26rem] [[data-console-playground]_&_pre]:overflow-auto [[data-console-playground]_&_pre]:whitespace-pre-wrap [[data-console-playground]_&_pre]:[overflow-wrap:anywhere] [[data-console-playground]_&_pre]:bg-background [[data-console-playground]_&_pre]:border [[data-console-playground]_&_pre]:border-border [[data-console-playground]_&_pre]:rounded-sm [[data-console-playground]_&_pre]:text-[.875rem]",
  "[[data-console-playground]_&_img]:block [[data-console-playground]_&_img]:[max-inline-size:100%]",
  "[[data-console-playground]_&_audio]:block [[data-console-playground]_&_audio]:[max-inline-size:100%]",
  "[[data-console-playground]_&_img]:rounded-sm",
  "[[data-console-playground]_[data-playground-editor]_&]:[padding-inline:0]",
  "[[data-console-playground]_[data-playground-editor]_[data-playground-output][data-idle]_&]:p-0",
].join(" ")));

const playgroundResultFooterClass = cn("flex items-center justify-between flex-wrap gap-3 [padding:.75rem_1rem]", ([
  "[[data-console-playground]_&_code]:text-muted-foreground [[data-console-playground]_&_code]:text-[.75rem] [[data-console-playground]_&_code]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&]:text-[.8125rem]",
  "[[data-console-playground]_&_a]:underline [[data-console-playground]_&_a]:[text-underline-offset:.18em]",
  "[[data-console-playground]_&]:[border-block-start:1px_solid_var(--border)]",
  "[[data-console-playground]_&_>_div]:grid [[data-console-playground]_&_>_div]:[min-inline-size:0]",
  "[[data-console-playground]_[data-playground-editor]_&]:[padding-inline:0]",
].join(" ")));

const playgroundEditorClass = ([
  "[[data-console-playground]_&]:[width:min(53rem,_100%)] [[data-console-playground]_&]:[margin-inline:auto] [[data-console-playground]_&]:[padding:clamp(2.25rem,_6vh,_4rem)_clamp(1rem,_4vw,_2rem)_1.5rem]",
  "[@media(width<=700px)]:[[data-console-playground]_&]:[padding-block-start:1.625rem]",
].join(" "));

const playgroundEditorTitleClass = cn("[margin:0_0_1.25rem] flex items-baseline justify-between flex-wrap gap-2.5", ([
  "[[data-console-playground]_&_h2]:text-[clamp(1.5rem,_3vw,_2.375rem)] [[data-console-playground]_&_h2]:font-[560] [[data-console-playground]_&_h2]:leading-[1.12] [[data-console-playground]_&_h2]:tracking-[-.04em]",
  "[@media(width<=480px)]:[[data-console-playground]_&]:items-start",
  "[@media(width<=480px)]:[[data-console-playground]_&:has([data-playground-run-history])]:relative",
].join(" ")));

const playgroundPaneClass = cn("[min-inline-size:0] flex flex-col [min-block-size:26rem]", ([
  "[[data-console-playground]_&_label]:grid [[data-console-playground]_&_label]:[gap:.375rem] [[data-console-playground]_&_label]:font-[550]",
  "[[data-console-playground]_&_select]:[inline-size:100%] [[data-console-playground]_&_select]:[min-inline-size:0] [[data-console-playground]_&_select]:[min-block-size:2.75rem] [[data-console-playground]_&_select]:[font:inherit] [[data-console-playground]_&_select]:font-normal",
  "[[data-console-playground]_&_textarea]:[inline-size:100%] [[data-console-playground]_&_textarea]:[min-inline-size:0] [[data-console-playground]_&_textarea]:[min-block-size:2.75rem] [[data-console-playground]_&_textarea]:[font:inherit] [[data-console-playground]_&_textarea]:font-normal",
  "[[data-console-playground]_&_input]:[inline-size:100%] [[data-console-playground]_&_input]:[min-inline-size:0] [[data-console-playground]_&_input]:[min-block-size:2.75rem] [[data-console-playground]_&_input]:[font:inherit] [[data-console-playground]_&_input]:font-normal",
  "[[data-console-playground]_&_textarea]:[resize:vertical]",
  "[@media(width<=680px)]:[[data-console-playground]_&]:[min-block-size:0]",
  "[[data-console-playground]_[data-playground-editor]_&]:[min-block-size:0]",
].join(" ")));

export const workloadOptions = {
  responses: { label: "Text response", field: "input", example: "Explain what a Solana transaction fee covers." },
  redact: { label: "PII redaction", field: "text", example: "Contact the sample customer at alice@example.com." },
  embeddings: { label: "Text embeddings", field: "input", example: "Solana transaction" },
  rerank: { label: "Rerank documents", field: "query", example: "Solana network fees" },
  systemone: { label: "System One decisions", field: "state", example: "The request asks about billing." },
  "images/generations": {
    label: "Generate an image",
    field: "prompt",
    example: "A watercolor painting of a quiet harbor at dawn",
  },
  "images/edits": {
    label: "Edit an image",
    field: "prompt",
    example: "Change the lighting to sunset",
    upload: "image",
    accept: "image/png,image/jpeg,image/webp",
  },
  "audio/transcriptions": {
    label: "Transcribe audio",
    upload: "file",
    accept: ".wav,.mp3,.mp4,.webm,.ogg,.flac",
  },
  "audio/translations": {
    label: "Translate audio to English",
    upload: "file",
    accept: ".wav",
    hint: "Use up to 30 seconds of mono 16 kHz PCM16 WAV.",
  },
  "audio/speech": { label: "Synthesize speech", field: "input", example: "Welcome to Sonnely." },
  "convert/file": {
    label: "Convert PDF to Markdown",
    upload: "files",
    accept: "application/pdf",
    hint: "Upload one PDF up to 2 MB.",
  },
  realtime: {
    label: "Realtime transcription",
    upload: "file",
    accept: ".wav",
    hint: "Stream up to 30 seconds of mono 16 kHz PCM16 WAV.",
  },
} as const;

export type Workload = keyof typeof workloadOptions;

type Result = {
  text?: string;
  audioUrl?: string;
  image?: string;
  requestId?: string | null;
  data?: unknown;
  documents?: string[];
};
type Run = { id: string; model: string; provider: string; at: number; title: string; result: Result };
type WorkloadOption = (typeof workloadOptions)[Workload];

const requestTextareaClass = "min-h-24 rounded-md font-normal";

const responseSchema = z.looseObject({
  error: z.looseObject({ message: z.string().optional() }).optional(),
  output: z
    .array(
      z.looseObject({
        type: z.string(),
        content: z.array(z.looseObject({ type: z.string(), text: z.string().optional() })).optional(),
      }),
    )
    .optional(),
  data: z.array(z.looseObject({ b64_json: z.string().optional(), embedding: z.array(z.number()).optional(), index: z.number().optional() })).optional(),
  results: z.array(z.looseObject({ index: z.number(), relevance_score: z.number() })).optional(),
  answers: z.record(z.string(), z.looseObject({ noul: z.number() })).optional(),
  redacted_text: z.string().optional(),
  document: z.looseObject({ md_content: z.string().optional() }).optional(),
  text: z.string().optional(),
});

function isMultipart(endpoint: Workload) {
  return endpoint === "audio/transcriptions" || endpoint === "audio/translations" || endpoint === "images/edits" || endpoint === "convert/file";
}

function formText(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value : "";
}

async function performPlaygroundRequest({
  endpoint,
  workload,
  fields,
  signal,
  progress,
}: {
  endpoint: Workload;
  workload: WorkloadOption;
  fields: FormData;
  signal: AbortSignal;
  progress: (text: string) => void;
}): Promise<Result> {
  if (endpoint === "realtime") {
    const file = fields.get("file");
    if (!(file instanceof File)) throw new Error("Choose a WAV file.");
    return transcribeRealtime(file, signal, progress);
  }

  const field = "field" in workload ? workload.field : undefined;
  const value = field ? formText(fields.get(field)) : "";
  const multipart = isMultipart(endpoint);
  const body: Record<string, unknown> = field ? { [field]: value } : {};
  let documents: string[] | undefined;
  if (endpoint === "rerank") {
    documents = formText(fields.get("documents"))
      .split(/\r?\n/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (!documents.length || documents.length > 16) throw new Error("Enter 1 to 16 documents, one per line.");
    body.documents = documents;
  }
  if (endpoint === "systemone") body.questions = { decision: { type: "noul", instructions: fields.get("question") } };
  if ("upload" in workload) {
    const file = fields.get(workload.upload);
    if (file instanceof File && file.size > 2_000_000) throw new Error("Upload a file under 2 MB.");
  }

  const response = await browserRequest("/api/console/playground/" + endpoint, {
    method: "POST",
    headers: multipart ? undefined : { "Content-Type": "application/json" },
    body: multipart ? fields : JSON.stringify({ ...body, model: fields.get("model") }),
    signal,
  });
  const requestId = response.headers.get("X-Sonnely-Request-Id");
  if (response.ok && endpoint === "audio/speech") return { audioUrl: await blobDataUrl(await response.blob(), signal), requestId };

  const parsed = responseSchema.safeParse(await response.json());
  if (!parsed.success) throw new SyntaxError("Unreadable response");
  const data = parsed.data;
  if (!response.ok) throw new Error(data.error?.message ?? "The request failed.");
  const image = endpoint.startsWith("images/") ? data.data?.[0]?.b64_json : undefined;
  const outputText =
    endpoint === "responses"
      ? data.output
          ?.filter((item) => item.type === "message")
          .flatMap((item) => item.content ?? [])
          .filter((part) => part.type === "output_text")
          .map((part) => part.text ?? "")
          .join("\n")
      : undefined;
  return {
    image,
    data: endpoint === "rerank" ? data.results : endpoint === "embeddings" ? data.data : endpoint === "systemone" ? data.answers : undefined,
    documents,
    requestId,
    text: image ? undefined : outputText || data.redacted_text || data.document?.md_content || data.text || JSON.stringify(data, null, 2),
  };
}

function RunHistory({
  runs,
  busy,
  selectedRun,
  onOpen,
}: {
  runs: Run[];
  busy: boolean;
  selectedRun?: Run;
  onOpen: (run: Run) => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  function choose(run: Run) {
    onOpen(run);
    setOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return (
    <div data-playground-run-history className={playgroundRunHistoryClass}>
      <Button ref={triggerRef} type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((current) => !current)}>
        <History size={16} aria-hidden="true" /> Recent runs
      </Button>
      {open && (
        <div data-playground-run-list className={playgroundRunListClass}>
          <p>Available in this session</p>
          {runs.map((run) => (
            <Button variant="ghost" size="auto" type="button" key={run.id} disabled={busy} aria-pressed={selectedRun?.id === run.id} onClick={() => choose(run)}>
              <strong>{run.title}</strong>
              <time dateTime={new Date(run.at).toISOString()}>{new Date(run.at).toLocaleTimeString()}</time>
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function RequestFields({
  endpoint,
  workload,
  busy,
  fileHintId,
  fileName,
  onFileName,
}: {
  endpoint: Workload;
  workload: WorkloadOption;
  busy: boolean;
  fileHintId: string;
  fileName: string;
  onFileName: (name: string) => void;
}) {
  return (
    <>
      {"field" in workload && (
        <label>
          {workload.field === "query" ? "Search query" : workload.field === "state" ? "State" : workload.field === "prompt" ? "Image prompt" : "Input text"}
          <Textarea name={workload.field} rows={endpoint === "rerank" || endpoint === "systemone" ? 2 : 6} required disabled={busy} defaultValue={workload.example} className={requestTextareaClass} />
        </label>
      )}
      {endpoint === "rerank" && (
        <label>
          Documents, one per line
          <Textarea name="documents" rows={4} required disabled={busy} defaultValue={"A guide to transaction fees\nHow to resize an image"} className={requestTextareaClass} />
        </label>
      )}
      {endpoint === "systemone" && (
        <label>
          Decision question
          <Textarea name="question" rows={3} required disabled={busy} defaultValue="Does this request concern billing?" className={requestTextareaClass} />
        </label>
      )}
      {"upload" in workload && (
        <div data-playground-file className={playgroundFileClass}>
          <label>
            <span>
              <FileUp size={18} aria-hidden="true" /> Upload file
            </span>
            <Input
              className="sr-only"
              type="file"
              name={workload.upload}
              accept={workload.accept}
              required
              disabled={busy}
              aria-describedby={fileHintId}
              onChange={(event) => onFileName(event.currentTarget.files?.[0]?.name ?? "")}
            />
          </label>
          <p id={fileHintId}>{"hint" in workload ? workload.hint : "Maximum file size 2 MB."}</p>
          {fileName && <p data-playground-file-name>{fileName}</p>}
        </div>
      )}
    </>
  );
}

function RequestForm({
  formId,
  endpoint,
  workload,
  busy,
  blocked,
  provider,
  requestPrice,
  fileHintId,
  fileName,
  runButtonRef,
  onFileName,
  onStop,
  onSubmit,
}: {
  formId: string;
  endpoint: Workload;
  workload: WorkloadOption;
  busy: boolean;
  blocked: string;
  provider: string;
  requestPrice: number | null;
  fileHintId: string;
  fileName: string;
  runButtonRef: Ref<HTMLButtonElement>;
  onFileName: (name: string) => void;
  onStop: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form id={formId} data-playground-request className={playgroundRequestClass} data-playground-entry onSubmit={onSubmit}>
      <RequestFields endpoint={endpoint} workload={workload} busy={busy} fileHintId={fileHintId} fileName={fileName} onFileName={onFileName} />
      <div data-playground-run-actions className={playgroundRunActionsClass}>
        <div data-playground-route-summary className={playgroundRouteSummaryClass}>
          <strong>{provider}</strong>
          <span>
            {requestPrice === null ? (
              <a href="/docs/providers">Usage-based pricing</a>
            ) : (
              new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 }).format(requestPrice) + " per completed request"
            )}
          </span>
        </div>
        <Button ref={runButtonRef} type="submit" disabled={Boolean(blocked)} aria-disabled={busy}>
          {busy ? "Running…" : "Run request"} <ArrowRight size={17} aria-hidden="true" />
        </Button>
        {busy && (
          <Button type="button" variant="outline" onClick={onStop}>
            Stop waiting
          </Button>
        )}
        {blocked && <p>{blocked}</p>}
      </div>
    </form>
  );
}

function ResultPane({
  endpoint,
  busy,
  result,
  selectedRun,
  partial,
  error,
  notice,
  imageUrl,
}: {
  endpoint: Workload;
  busy: boolean;
  result?: Result;
  selectedRun?: Run;
  partial: string;
  error: string;
  notice: string;
  imageUrl?: string;
}) {
  return (
    <section className={"[[data-console-playground]_[data-playground-editor]_&:not([data-idle])]:[margin-block-start:1.125rem] [[data-console-playground]_[data-playground-editor]_&:not([data-idle])]:[border-block-start:1px_solid_var(--border)]"} data-playground-output aria-label="Result" data-idle={(!busy && !result && !error && !notice) || undefined}>
      {(busy || result || error || notice) && (
        <header data-playground-pane-header className={playgroundPaneHeaderClass}>
          <div>
            <h2>Result</h2>
            {selectedRun && (
              <p data-playground-result-meta className={cn("[margin-block-start:.25rem] [overflow-wrap:anywhere]", "[[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[.8125rem]")}>
                {selectedRun.provider} · {selectedRun.model}
              </p>
            )}
          </div>
          {result?.text && <CopyButton value={result.text} label="Copy result" />}
        </header>
      )}
      <div data-playground-result className={playgroundResultClass}>
        <p className={cn(result ? "sr-only" : undefined, ([
          "[[data-console-playground]_&[data-playground-result-status]]:text-muted-foreground",
          "[[data-console-playground]_&[data-playground-result-status]:empty]:[margin-block-end:-1rem]",
        ].join(" ")))} data-playground-result-status={result ? undefined : ""} role="status">
          {busy ? "Running request…" : result ? "Request completed." : notice}
        </p>
        {error && (
          <Alert variant="destructive" data-playground-request-error>
            {error}
          </Alert>
        )}
        {partial && (
          <pre tabIndex={0} aria-label="Partial transcript">
            {partial}
          </pre>
        )}
        {result && <PlaygroundResultContent endpoint={endpoint} {...result} imageUrl={imageUrl} audioUrl={result.audioUrl} />}
      </div>
      {result?.requestId && (
        <footer data-playground-result-footer className={playgroundResultFooterClass}>
          <div>
            <span>Request reference</span>
            <code>{result.requestId}</code>
          </div>
          <a href="/console/usage#recent-request-references">View usage</a>
        </footer>
      )}
    </section>
  );
}

export function PlaygroundInference({
  endpoint,
  signedIn,
  onRunningChange,
  controls,
}: {
  endpoint: Workload;
  signedIn: boolean;
  onRunningChange: (value: boolean) => void;
  controls: HTMLDivElement | null;
}) {
  const id = useId();
  const formId = id + "-request";
  const fileHintId = id + "-file-hint";
  const pendingRef = useRef<AbortController | null>(null);
  const [selectedModel, setSelectedModel] = useState("");
  const runButtonRef = useRef<HTMLButtonElement>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [selectedRun, setSelectedRun] = useState<Run>();
  const result = selectedRun?.result;
  const [partial, setPartial] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [fileName, setFileName] = useState("");
  const workload = workloadOptions[endpoint];
  const routes = specializedRoutes(endpoint);
  const modelIds = routes.map((route) => route.modelId);
  const model = modelIds.includes(selectedModel) ? selectedModel : (modelIds[0] ?? "");
  const route = routes.find((item) => item.modelId === model);
  const requestPrice = route && route.request >= 0 ? route.request / 1_000_000 : route && route.session >= 0 ? route.session / 1_000_000 : null;
  const provider = route ? providerNames[route.provider] : "";
  const available = Boolean(route && providerIds.includes(route.provider));
  const blocked = !signedIn ? "Sign in with your Solana wallet to run this request." : !available ? "This route is currently unavailable." : "";
  const imageUrl = result?.image ? `data:image/png;base64,${result.image}` : undefined;

  function showResult(value: Result, title: string) {
    const completed = { id: crypto.randomUUID(), model, provider, at: Date.now(), title, result: value };
    setRuns((previous) => [completed, ...previous].slice(0, 5));
    setSelectedRun(completed);
    setPartial("");
  }

  function openRun(run: Run) {
    setSelectedRun(run);
    setPartial("");
    setError("");
    setNotice("");
  }

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || pendingRef.current) return;
    const fields = new FormData(event.currentTarget);
    const input = "field" in workload ? fields.get(workload.field) : null;
    const upload = "upload" in workload ? fields.get(workload.upload) : null;
    const title = (
      typeof input === "string" && input.trim()
        ? input.trim().replace(/\s+/g, " ")
        : upload instanceof File
          ? upload.name
          : workload.label
    ).slice(0, 100);
    const controller = new AbortController();
    pendingRef.current = controller;
    setBusy(true);
    onRunningChange(true);
    setNotice("");
    setError("");
    setPartial("");
    setSelectedRun(undefined);
    try {
      showResult(await performPlaygroundRequest({ endpoint, workload, fields, signal: controller.signal, progress: setPartial }), title);
    } catch (cause) {
      if (controller.signal.aborted) setNotice("Stopped waiting. Check Usage for settlement.");
      else setError(cause instanceof SyntaxError ? "The gateway returned an unreadable response." : cause instanceof Error ? cause.message : "The request failed.");
    } finally {
      pendingRef.current = null;
      setBusy(false);
      onRunningChange(false);
      if (document.activeElement === document.body && !controller.signal.aborted) runButtonRef.current?.focus();
    }
  }

  return (
    <div className={playgroundEditorClass} data-playground-editor>
      <div data-playground-editor-title className={playgroundEditorTitleClass} data-playground-run-title>
        <h2>{workload.label}</h2>
        {runs.length > 0 && <RunHistory runs={runs} busy={busy} selectedRun={selectedRun} onOpen={openRun} />}
      </div>
      <section data-playground-pane className={playgroundPaneClass} aria-label="Request">
        {controls &&
          createPortal(
            <div className={"[[data-console-playground]_[data-playground-request-toolbar]_&_select]:[inline-size:min(16rem,_100%)]"} data-playground-model-select>
              <label>
                <span className="sr-only">Model</span>
                <Select name="model" form={formId} value={model} disabled={busy} onChange={(event) => setSelectedModel(event.currentTarget.value)}>
                  {modelIds.map((id) => (
                    <option key={id}>{id}</option>
                  ))}
                </Select>
              </label>
            </div>,
            controls,
          )}
        <RequestForm
          formId={formId}
          endpoint={endpoint}
          workload={workload}
          busy={busy}
          blocked={blocked}
          provider={provider}
          requestPrice={requestPrice}
          fileHintId={fileHintId}
          fileName={fileName}
          runButtonRef={runButtonRef}
          onFileName={setFileName}
          onStop={() => pendingRef.current?.abort()}
          onSubmit={(event) => void run(event)}
        />
      </section>
      <ResultPane endpoint={endpoint} busy={busy} result={result} selectedRun={selectedRun} partial={partial} error={error} notice={notice} imageUrl={imageUrl} />
    </div>
  );
}
