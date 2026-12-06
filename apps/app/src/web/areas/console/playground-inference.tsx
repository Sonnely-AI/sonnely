import { Effect } from "effect";
import { multipartFileLimitLabel } from "../../../api/gateway/specialized-contract.ts";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { createPortal } from "react-dom";
import { ArrowRight, FileUp, History } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type Ref } from "react";
import { Alert, Attachment, Button, Input, InputGroup, InputGroupTextarea, cn } from "@repo/ui";
import { GenerationElapsed } from "../consumer/GenerationElapsed.tsx";
import { generationStartedAt } from "../consumer/generation-clock.vibe";
import { ModelSelector } from "../../ModelSelector.tsx";
import { providerIds, providerNames, specializedRoutes } from "./playground-data.ts";
import { PlaygroundResultContent } from "./playground-result-content.tsx";
import { performPlaygroundRequest, workloadOptions, type Result, type Workload } from "./playground-request.vibe";

export { workloadOptions, type Workload } from "./playground-request.vibe";

const playgroundRunHistoryClass = cn("relative self-center", ([
  "[[data-console-playground]_&_summary]:cursor-pointer [[data-console-playground]_&_summary]:[list-style:none]",
  "[[data-console-playground]_&_summary::-webkit-details-marker]:hidden",
  "[@media(width<=480px)]:[[data-console-playground]_&]:static",
].join(" ")));

const playgroundRunListClass = cn("absolute z-3 mt-1 grid min-w-[min(16rem,calc(100vw-2rem))] gap-1 p-1.5", ([
  "[[data-console-playground]_&_p]:text-muted-foreground [[data-console-playground]_&_p]:text-[.8125rem]",
  "[[data-console-playground]_&_button]:flex [[data-console-playground]_&_button]:items-baseline [[data-console-playground]_&_button]:flex-wrap [[data-console-playground]_&_button]:gap-x-2 [[data-console-playground]_&_button]:gap-y-0.5 [[data-console-playground]_&_button]:justify-between [[data-console-playground]_&_button]:min-h-11 md:[[data-console-playground]_&_button]:min-h-9 pointer-coarse:[[data-console-playground]_&_button]:min-h-11 [[data-console-playground]_&_button]:px-2 [[data-console-playground]_&_button]:py-1 [[data-console-playground]_&_button]:border [[data-console-playground]_&_button]:border-border [[data-console-playground]_&_button]:rounded-control [[data-console-playground]_&_button]:bg-background [[data-console-playground]_&_button]:wrap-anywhere [[data-console-playground]_&_button]:text-start",
  "[[data-console-playground]_&_button[aria-pressed='true']]:border-ring [[data-console-playground]_&_button[aria-pressed='true']]:bg-accent",
  "[[data-console-playground]_&]:[inset-inline-end:0] [[data-console-playground]_&]:[inset-block-start:100%] [[data-console-playground]_&]:border [[data-console-playground]_&]:border-border [[data-console-playground]_&]:rounded-sm [[data-console-playground]_&]:bg-card [[data-console-playground]_&]:shadow-sm",
].join(" ")));

const playgroundFileClass = cn("grid gap-1.5 p-2", ([
  "[[data-console-playground]_&_p]:text-muted-foreground",
  "[[data-console-playground]_&]:[border:1px_dashed_var(--border)] [[data-console-playground]_&]:rounded-sm",
  "[[data-console-playground]_&_p]:text-[.875rem] [[data-console-playground]_&_p]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&_label_span]:flex [[data-console-playground]_&_label_span]:items-center [[data-console-playground]_&_label_span]:[gap:.5rem]",
].join(" ")));

const playgroundRequestClass = cn(cn("grid min-w-0 content-start gap-2.5 px-3 py-2", ([
  "[[data-console-part='console'][data-motion='on']_&:is([data-console-part='console-content']_>_*,_[data-chat-part='entry'],_[data-playground-entry])]:animate-workspace-content-in",
  "[[data-console-part='console'][data-motion='off']_&:is([data-console-part='console-content']_>_*,_[data-chat-part='entry'],_[data-playground-entry])]:animate-none",
].join(" "))), ([
  "[[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry']):has([data-chat-part='composer']):focus-within]:[border-color:var(--field-focus-edge)] [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry']):has([data-chat-part='composer']):focus-within]:shadow-sm",
  "[[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:bg-card [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:border [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:border-border [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:rounded-xl [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:shadow-sm",
  "[[data-console-playground]_[data-playground-editor]_&]:p-0 [[data-console-playground]_[data-playground-editor]_&]:border-0 [[data-console-playground]_[data-playground-editor]_&]:rounded-none [[data-console-playground]_[data-playground-editor]_&]:bg-transparent [[data-console-playground]_[data-playground-editor]_&]:shadow-none",
  "[[data-console-playground]_[data-playground-editor]_&:has(textarea:focus-visible)]:[outline:none]",
  "[[data-console-playground]_[data-playground-editor]_&_textarea]:rounded-sm [[data-console-playground]_[data-playground-editor]_&_textarea]:min-h-12",
].join(" ")));

const playgroundRunActionsClass = cn("flex flex-wrap items-center justify-end gap-1.5", ([
  "[[data-console-playground]_&_p]:text-muted-foreground",
  "[[data-console-playground]_&_p]:[flex-basis:100%] [[data-console-playground]_&_p]:[text-align:end]",
  "[[data-console-playground]_[data-playground-editor]_&]:items-center [[data-console-playground]_[data-playground-editor]_&]:border-t [[data-console-playground]_[data-playground-editor]_&]:border-border [[data-console-playground]_[data-playground-editor]_&]:pt-2",
].join(" ")));

const playgroundRouteSummaryClass = cn("flex flex-wrap justify-between [gap:.25rem_.75rem]", ([
  "[[data-console-playground]_&]:text-muted-foreground",
  "[[data-console-playground]_&]:text-[.8125rem]",
  "[[data-console-playground]_&_a]:underline [[data-console-playground]_&_a]:[text-underline-offset:.18em]",
  "[[data-console-playground]_[data-playground-editor]_&]:[flex:1_1_12rem] [[data-console-playground]_[data-playground-editor]_&]:justify-start [[data-console-playground]_[data-playground-editor]_&]:items-center",
].join(" ")));

const playgroundPaneHeaderClass = cn("flex min-h-10 flex-wrap items-center justify-between gap-1.5 px-3 py-1.5", ([
  "[[data-console-playground]_&]:[border-block-end:1px_solid_var(--border)]",
  "[[data-console-playground]_&_h2]:text-base [[data-console-playground]_&_h2]:tracking-tight",
  "[[data-console-playground]_[data-playground-editor]_&]:[padding-inline:0]",
].join(" ")));

const playgroundResultClass = cn("grid min-w-0 flex-1 content-start gap-2 px-3 py-2", ([
  "[[data-console-playground]_&_pre]:m-0 [[data-console-playground]_&_pre]:p-2 [[data-console-playground]_&_pre]:[max-block-size:26rem] [[data-console-playground]_&_pre]:overflow-auto [[data-console-playground]_&_pre]:whitespace-pre-wrap [[data-console-playground]_&_pre]:wrap-anywhere [[data-console-playground]_&_pre]:bg-background [[data-console-playground]_&_pre]:border [[data-console-playground]_&_pre]:border-border [[data-console-playground]_&_pre]:rounded-sm [[data-console-playground]_&_pre]:text-sm",
  "[[data-console-playground]_&_img]:block [[data-console-playground]_&_img]:[max-inline-size:100%]",
  "[[data-console-playground]_&_audio]:block [[data-console-playground]_&_audio]:[max-inline-size:100%]",
  "[[data-console-playground]_&_img]:rounded-sm",
  "[[data-console-playground]_[data-playground-editor]_&]:[padding-inline:0]",
  "[[data-console-playground]_[data-playground-editor]_[data-playground-output][data-idle]_&]:p-0",
].join(" ")));

const playgroundResultFooterClass = cn("flex flex-wrap items-center justify-between gap-1.5 px-3 py-1.5", ([
  "[[data-console-playground]_&_code]:text-muted-foreground [[data-console-playground]_&_code]:text-[.75rem] [[data-console-playground]_&_code]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&]:text-[.8125rem]",
  "[[data-console-playground]_&_a]:underline [[data-console-playground]_&_a]:[text-underline-offset:.18em]",
  "[[data-console-playground]_&]:[border-block-start:1px_solid_var(--border)]",
  "[[data-console-playground]_&_>_div]:grid [[data-console-playground]_&_>_div]:[min-inline-size:0]",
  "[[data-console-playground]_[data-playground-editor]_&]:[padding-inline:0]",
].join(" ")));

const playgroundEditorClass = "mx-auto w-full max-w-4xl px-3 py-3 md:px-5 md:py-5";

const playgroundEditorTitleClass = cn("mb-2.5 flex flex-wrap items-center justify-between gap-1.5", ([
  "[[data-console-playground]_&_h2]:text-xl md:[[data-console-playground]_&_h2]:text-2xl [[data-console-playground]_&_h2]:font-560 [[data-console-playground]_&_h2]:leading-tight [[data-console-playground]_&_h2]:tracking-compact-heading",
  "[@media(width<=480px)]:[[data-console-playground]_&]:items-start",
  "[@media(width<=480px)]:[[data-console-playground]_&:has([data-playground-run-history])]:relative",
].join(" ")));

const playgroundPaneClass = cn("[min-inline-size:0] flex flex-col [min-block-size:26rem]", ([
  "[[data-console-playground]_&_label]:grid [[data-console-playground]_&_label]:gap-1 [[data-console-playground]_&_label]:font-550",
  "[[data-console-playground]_&_textarea]:[inline-size:100%] [[data-console-playground]_&_textarea]:[min-inline-size:0] [[data-console-playground]_&_textarea]:[min-block-size:2.75rem] [[data-console-playground]_&_textarea]:[font:inherit] [[data-console-playground]_&_textarea]:font-normal",
  "[[data-console-playground]_&_textarea]:[resize:vertical]",
  "[@media(width<=680px)]:[[data-console-playground]_&]:[min-block-size:0]",
  "[[data-console-playground]_[data-playground-editor]_&]:[min-block-size:0]",
].join(" ")));

type Run = { id: string; model: string; provider: string; at: number; title: string; result: Result };
type WorkloadOption = (typeof workloadOptions)[Workload];

const requestControlClass = "min-h-11 md:min-h-9 pointer-coarse:min-h-11";
const requestTextareaClass = "rounded-md px-2.5 py-1.5 text-base font-normal";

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
      <Button ref={triggerRef} type="button" variant="outline" size="sm" className={requestControlClass} aria-expanded={open} onClick={() => setOpen((current) => !current)}>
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
  const uploadRef = useRef<HTMLInputElement>(null);
  return (
    <>
      {"field" in workload && (
        <label>
          {workload.field === "query" ? "Search query" : workload.field === "state" ? "State" : workload.field === "prompt" ? "Image prompt" : "Input text"}
          <InputGroup>
            <InputGroupTextarea name={workload.field} rows={endpoint === "rerank" || endpoint === "systemone" ? 2 : 4} required disabled={busy} defaultValue={workload.example} className={requestTextareaClass} />
          </InputGroup>
        </label>
      )}
      {endpoint === "rerank" && (
        <label>
          Documents, one per line
          <InputGroup>
            <InputGroupTextarea name="documents" rows={3} required disabled={busy} defaultValue={"A guide to transaction fees\nHow to resize an image"} className={requestTextareaClass} />
          </InputGroup>
        </label>
      )}
      {endpoint === "systemone" && (
        <label>
          Decision question
          <InputGroup>
            <InputGroupTextarea name="question" rows={2} required disabled={busy} defaultValue="Does this request concern billing?" className={requestTextareaClass} />
          </InputGroup>
        </label>
      )}
      {"upload" in workload && (
        <div data-playground-file className={playgroundFileClass}>
          <label className={cn("relative cursor-pointer items-center rounded-control border border-border bg-background px-2.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring", requestControlClass)}>
            <span>
              <FileUp size={16} aria-hidden="true" /> Upload file
            </span>
            <Input
              className="absolute inset-0 size-full cursor-pointer opacity-0"
              ref={uploadRef}
              type="file"
              name={workload.upload}
              accept={workload.accept}
              required
              disabled={busy}
              aria-describedby={fileHintId}
              onChange={(event) => onFileName(event.currentTarget.files?.[0]?.name ?? "")}
            />
          </label>
          <p id={fileHintId}>{"hint" in workload ? workload.hint : `Maximum file size ${multipartFileLimitLabel}.`}</p>
          {fileName && <Attachment filename={fileName} data-playground-file-name="" onRemove={busy ? undefined : () => {
            const input = uploadRef.current;
            if (input) {
              input.value = "";
              input.focus({ preventScroll: true });
            }
            onFileName("");
          }} />}
        </div>
      )}
    </>
  );
}

function RequestForm({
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
    <form data-playground-request className={playgroundRequestClass} data-playground-entry onSubmit={onSubmit}>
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
        <Button ref={runButtonRef} type="submit" size="sm" className={requestControlClass} disabled={Boolean(blocked)} aria-disabled={busy}>
          {busy ? "Running…" : "Run request"} <ArrowRight size={17} aria-hidden="true" />
        </Button>
        {busy && (
          <Button type="button" variant="outline" size="sm" className={requestControlClass} onClick={() => onStop()}>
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
  generationSince,
  result,
  selectedRun,
  partial,
  error,
  notice,
  imageUrl,
}: {
  endpoint: Workload;
  busy: boolean;
  generationSince?: number;
  result?: Result;
  selectedRun?: Run;
  partial: string;
  error: string;
  notice: string;
  imageUrl?: string;
}) {
  return (
    <section className="[&:not([data-idle])]:mt-2.5 [&:not([data-idle])]:border-t [&:not([data-idle])]:border-border" data-playground-output aria-label="Result" data-idle={(!busy && !result && !error && !notice) || undefined}>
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
        <p className={result || (!busy && !notice) ? "sr-only" : "text-muted-foreground"} data-playground-result-status={result ? undefined : ""} role="status">
          {busy ? "Running request…" : result ? "Request completed." : notice}
        </p>
        {busy && generationSince !== undefined && <GenerationElapsed startedAt={generationSince} />}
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
  const [generationSince, setGenerationSince] = useState<number>();
  const [notice, setNotice] = useState("");
  const [fileName, setFileName] = useState("");
  const workload = workloadOptions[endpoint];
  const routes = specializedRoutes(endpoint);
  const modelIds = [...new Set(routes.map((route) => route.modelId))];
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
    fields.set("model", model);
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
    setGenerationSince(endpoint.startsWith("images/") ? generationStartedAt() : undefined);
    onRunningChange(true);
    setNotice("");
    setError("");
    setPartial("");
    setSelectedRun(undefined);
    try {
      const request = performPlaygroundRequest({ endpoint, fields, signal: controller.signal, progress: setPartial });
      showResult(await Effect.runPromise(request, { signal: controller.signal }), title);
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
            <div className="min-w-0 max-w-64" data-playground-model-select>
              <ModelSelector label="Model" choices={modelIds.map((id) => ({ id, name: id }))} selected={model}
                disabled={busy} emptyLabel="No models available" pick={setSelectedModel} />
            </div>,
            controls,
          )}
        <RequestForm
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
      <ResultPane endpoint={endpoint} busy={busy} generationSince={generationSince} result={result} selectedRun={selectedRun} partial={partial} error={error} notice={notice} imageUrl={imageUrl} />
    </div>
  );
}
