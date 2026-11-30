import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
import { browserRequest } from "../../browser-transport.vibe";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Effect, Exit } from "effect";
import { createPortal } from "react-dom";
import { useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  BadgeCheck,
  Download,
  FileText,
  Fingerprint,
  History,
  KeyRound,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Square,
  Trash2,
  Wallet,
} from "lucide-react";
import { cn, Alert, Button, Checkbox, Label, Textarea } from "@repo/ui";
import { Machine } from "../../../../gen/app__console__chat.effect.vibe";
import { useMachine } from "../../../../gen/app__console__chat.react.ts";
import type { Chat, Event as ChatEvent, Message, Thread } from "../../../../gen/app__console__chat.ts";
import { MarkdownContent } from "../../syntax.tsx";
import { SearchField } from "../../search.tsx";
import { useRemote } from "../../remote.ts";
import type { PrivateChatSession } from "../../session.ts";
import { useConsoleShell, useWorkspaceSession } from "./frame.tsx";
import { readReceiptEnvelope, type ReceiptEnvelope } from "../site/receipt.ts";
import { Playground, usePlaygroundControls } from "./playground.tsx";
import { models, providerIds, providerNames, providerRoute, type ProviderId } from "./playground-data.ts";
import { PlaygroundRoute } from "./playground-route.tsx";
import { readPlaygroundReply } from "./playground-stream.ts";
import "./playground.css";

const entryClass = cn("shrink-0", ([
  "[[data-console-part='console'][data-motion='on']_&:is([data-console-part='console-content']_>_*,_[data-chat-part='entry'],_[data-playground-entry])]:animate-workspace-content-in",
  "[[data-console-part='console'][data-motion='off']_&:is([data-console-part='console-content']_>_*,_[data-chat-part='entry'],_[data-playground-entry])]:animate-none",
].join(" ")));

const conversationLayoutClass = cn("flex min-h-0 flex-1 flex-col", ([
  "bg-background/36 [border-radius:var(--radius)]",
  "[@media(prefers-reduced-transparency:reduce),_(prefers-contrast:more)]:[&:is([data-console-part='console-bar'],_[data-chat-part='layout'])]:bg-background",
].join(" ")));

const nameOf = (model: string) => models.find((entry) => entry.id === model)?.name ?? model;

function transcript(thread: Thread, format: "md" | "txt") {
  const head = ["Sonnely chat", "Model: " + nameOf(thread.model), "Exported: " + new Date().toLocaleString(), ""];
  const body = thread.messages.flatMap((message) => [
    (format === "md" ? "## " : "") + (message.role === "User" ? "You" : nameOf(message.model)) + (format === "txt" ? ":" : ""),
    "",
    message.content,
    "",
  ]);
  return [...head, ...body].join("\n");
}

const samples = [
  {
    icon: Fingerprint,
    title: "Private inference",
    prompt: "What is a trusted execution environment?",
    reply:
      "A trusted execution environment (TEE) is an isolated part of a computer designed to protect data while it’s being processed. An attestation report can help a client check what software and hardware are running inside it. In Sonnely’s setup, the confidential enclave that runs the model and the Sonnely gateway are separate trust boundaries.",
  },
  {
    icon: KeyRound,
    title: "Key budgets",
    prompt: "Show a simple API key budget example.",
    reply:
      "If a key has a $5 daily limit and a $30 lifetime limit, requests stop when either budget would be exceeded. The gateway reserves an estimate before running each request, then releases the remainder after usage settles.",
  },
  {
    icon: Wallet,
    title: "Wallet sign-in",
    prompt: "How does a wallet sign-in work?",
    reply:
      "Your wallet signs a message tied to this site and a one-time challenge. The server checks the signature against your public Solana address and opens a session. Signing in does not send a transaction or move your funds.",
  },
];

type Sample = (typeof samples)[number];

type ChatView = { state: Chat | undefined; send: (event: ChatEvent) => Promise<boolean> };

type LocalChat = { login: PrivateChatSession; view: ChatView };

const emptyChat: ChatView = { state: undefined, send: () => Promise.resolve(false) };

async function privateThreadMessages(login: PrivateChatSession, id: string) {
  const state = await login.runtime.runPromise(Effect.flatMap(Machine, (machine) => machine.get()));
  const found = state.threads.find((thread) => thread.id === id);
  if (!found) throw new Error("This private chat is unavailable. Start a new chat to continue.");
  return found.messages.map((message) => ({ role: message.role === "User" ? "user" : "assistant", content: message.content }));
}

async function streamReply({
  id,
  model,
  digest,
  signal,
  includeReceipt,
  provider,
  fallbacks,
  messages,
  onText,
}: {
  id: string;
  model: string;
  digest: string;
  signal: AbortSignal;
  includeReceipt: boolean;
  provider: ProviderId;
  fallbacks: ProviderId[];
  messages?: { role: string; content: string }[];
  onText: (text: string) => void;
}) {
  const response = await browserRequest("/api/console/chat/stream", {
    method: "POST",
    headers: { "content-type": "application/json", "x-sonnely-chat-session": digest, ...(includeReceipt ? { "X-Sonnely-Receipt": "v1" } : {}) },
    body: JSON.stringify({ id, model, provider, fallbacks, ...(messages ? { messages } : {}) }),
    cache: "no-store",
    signal,
  });
  if (!response.ok || !response.body || !response.headers.get("content-type")?.startsWith("text/event-stream")) {
    const payload = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
    throw new Error(payload?.error ?? payload?.message ?? "The request did not return a stream.");
  }
  let envelope: ReceiptEnvelope | undefined;
  let content = "";
  const captureReceipt = includeReceipt
    ? (receipt: unknown) => {
        envelope = readReceiptEnvelope({
          sonnely_receipt: receipt,
          sonnely_request_id: response.headers.get("X-Sonnely-Request-Id"),
        });
      }
    : undefined;
  for await (const text of readPlaygroundReply(response.body, captureReceipt)) {
    content = text;
    onText(text);
  }
  return { content, envelope };
}

type Selection = { provider: ProviderId; fallbacks: ProviderId[]; receipt: boolean };

function readSelection(): Selection {
  try {
    const parsed = JSON.parse(readDeviceValue("sonnely.playground.selection") ?? "") as Partial<Selection>;
    return {
      provider: providerIds.includes(parsed.provider as ProviderId) ? (parsed.provider as ProviderId) : "near-ai",
      fallbacks: Array.isArray(parsed.fallbacks) ? parsed.fallbacks.filter((id): id is ProviderId => providerIds.includes(id)) : [],
      receipt: parsed.receipt === true,
    };
  } catch {
    return { provider: "near-ai", fallbacks: [], receipt: false };
  }
}

function hashText(text: string) {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  return hash.toString(36);
}

function conversationTooLong({
  current,
  model,
  prompt,
  selection,
}: {
  current: Thread | undefined;
  model: string;
  prompt: string;
  selection: Selection;
}) {
  const history = [...(current?.messages ?? []), { role: "User" as const, content: prompt, model }]
    .map((message) => ({ role: message.role.toLowerCase(), content: message.content }));
  const input = {
    model,
    messages: [{ role: "system", content: "Use concise, clear language." }, ...history.slice(-31)],
    max_tokens: 1024,
    stream: true,
    provider: { only: [selection.provider, ...selection.fallbacks], ...(selection.fallbacks.length ? { allow_fallbacks: true } : {}) },
  };
  return new TextEncoder().encode(JSON.stringify(input)).byteLength > 36_000;
}

async function finishStream({
  chat,
  controller,
  historyOn,
  id,
  login,
  onLive,
  onReceipt,
  runModel,
  selection,
}: {
  chat: ChatView;
  controller: AbortController;
  historyOn: boolean;
  id: string;
  login: PrivateChatSession;
  onLive: (live: { id: string; model: string; text: string }) => void;
  onReceipt: (receipt: { thread: string; envelope: ReceiptEnvelope }) => void;
  runModel: string;
  selection: Selection;
}) {
  let streamed = "";
  const signal = AbortSignal.any([controller.signal, login.signal]);
  try {
    signal.throwIfAborted();
    if (!login.digest) throw new Error("Sign in again to continue this chat.");
    const messages = historyOn ? undefined : await privateThreadMessages(login, id);
    const result = await streamReply({
      id,
      model: runModel,
      digest: login.digest,
      signal,
      includeReceipt: selection.receipt,
      provider: selection.provider,
      fallbacks: selection.fallbacks,
      messages,
      onText: (next) => {
        if (login.signal.aborted) return;
        streamed = next;
        onLive({ id, model: runModel, text: next });
      },
    });
    signal.throwIfAborted();
    streamed = result.content;
    await chat.send({ type: "reply", id, model: runModel, text: result.content || "The model returned no text." });
    if (login.signal.aborted) return { streamed: "", stopped: true };
    if (result.envelope) onReceipt({ thread: id, envelope: result.envelope });
    return { streamed, stopped: false };
  } catch (failure) {
    if (login.signal.aborted) return { streamed: "", stopped: true };
    if (controller.signal.aborted) {
      if (streamed) await chat.send({ type: "reply", id, model: runModel, text: streamed });
      return { streamed, stopped: true };
    }
    throw failure;
  }
}

function keyedMessages(messages: Message[]) {
  const repeatedPrompts = new Map<string, number>();
  let turn = "";
  return messages.map((message) => {
    if (message.role === "User") {
      const prompt = [message.model, message.content.length, hashText(message.content)].join(":");
      const occurrence = repeatedPrompts.get(prompt) ?? 0;
      repeatedPrompts.set(prompt, occurrence + 1);
      turn = prompt + ":" + occurrence;
    }
    return { key: turn + ":" + message.role, message };
  });
}

function HistorySidebar({
  activeId,
  busy,
  current,
  historyOn,
  historyButtonRef,
  onClose,
  onNew,
  onOpen,
  onRemove,
  onSearch,
  search,
  threads,
}: {
  activeId: string | undefined;
  busy: boolean;
  current: Thread | undefined;
  historyOn: boolean;
  historyButtonRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onSearch: (value: string) => void;
  search: string;
  threads: Thread[];
}) {
  return (
    <aside
      id="playground-history"
      data-chat-part="sessions" className={cn("[padding:19px_13px]", "bg-card/58")}
      aria-label="Conversation history"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
          historyButtonRef.current?.focus();
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <strong className="text-sm">Conversations</strong>
        <Button type="button" variant="outline" size="icon" className="size-7" aria-label="New chat" onClick={onNew} disabled={busy}>
          <Plus size={18} />
        </Button>
      </div>
      <SearchField
        className="mt-4 mb-2.5"
        aria-label="Search conversations"
        placeholder="Search conversations"
        value={search}
        onChange={(event) => onSearch(event.target.value)}
      />
      {threads.length ? (
        threads
          .filter((thread) => thread.messages[0]?.content.toLowerCase().includes(search.toLowerCase()))
          .map((thread) => {
            const title = thread.messages[0]?.content || "Untitled chat";
            return (
              <div data-chat-part="thread-item" className="my-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-1" key={thread.id}>
                <Button
                  type="button"
                  variant={thread.id === activeId ? "secondary" : "ghost"}
                  className="h-auto min-h-0 justify-start overflow-hidden rounded-sm px-1.5 py-1 text-left text-[13px] font-normal"
                  disabled={busy}
                  aria-label={title}
                  aria-current={thread.id === activeId ? "true" : undefined}
                  onClick={() => onOpen(thread.id)}
                >
                  <span className="truncate">{title}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  aria-label={"Delete " + title}
                  disabled={busy}
                  onClick={() => onRemove(thread.id)}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            );
          })
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          {historyOn
            ? "Your conversations appear here. History is kept server-side in this workspace."
            : "Your conversations appear here. With chat history off they last only for this browser session."}
        </p>
      )}
      {!!current?.messages.length && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button variant="outline" size="sm" type="button" onClick={() => downloadTranscript(current)} disabled={busy}>
            <Download size={16} aria-hidden="true" /> Export
          </Button>
          <CopyButton value={transcript(current, "txt")} label="Copy transcript" />
        </div>
      )}
      <a data-chat-link className="mt-7 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline" href="/console/keys">
        <KeyRound size={15} /> Set up API access
      </a>
    </aside>
  );
}

function downloadTranscript(current: Thread) {
  const url = URL.createObjectURL(new Blob([transcript(current, "md")], { type: "text/markdown" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sonnely-chat-" + current.id.slice(0, 8) + ".md";
  link.click();
  URL.revokeObjectURL(url);
}

function downloadReceipt(envelope: ReceiptEnvelope) {
  const data = {
    sonnely_receipt: envelope.receipt,
    ...(envelope.requestId ? { sonnely_request_id: envelope.requestId } : {}),
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + "\n"], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "sonnely-receipt.json";
  link.click();
  URL.revokeObjectURL(url);
}

function ChatToolbar({
  busy,
  controls,
  fallbacks,
  historyOpen,
  historyButtonRef,
  model,
  onHistory,
  onNew,
  onRoute,
  provider,
}: {
  busy: boolean;
  controls: { mount: HTMLDivElement | null; chat: boolean };
  fallbacks: ProviderId[];
  historyOpen: boolean;
  historyButtonRef: RefObject<HTMLButtonElement | null>;
  model: string;
  onHistory: () => void;
  onNew: () => void;
  onRoute: (model: string, provider: ProviderId, fallbacks: ProviderId[]) => void;
  provider: ProviderId;
}) {
  if (!controls.chat || !controls.mount) return null;
  return createPortal(
    <div data-chat-part="controls" className="flex flex-1 items-center flex-wrap gap-2 [min-inline-size:0]">
      <PlaygroundRoute
        model={model}
        provider={provider}
        fallbacks={fallbacks}
        availableProviders={[...providerIds]}
        disabled={busy}
        onChange={onRoute}
      />
      <div data-chat-part="tools" className="flex justify-end ms-auto flex-wrap">
        <Button
          variant="outline"
          size="sm"
          type="button"
          onClick={onHistory}
          ref={historyButtonRef}
          aria-label="History"
          aria-expanded={historyOpen}
          aria-controls="playground-history"
        >
          <History size={16} aria-hidden="true" /> <span className="max-md:hidden">History</span>
        </Button>
        <Button variant="outline" size="sm" type="button" aria-label="New chat" onClick={onNew} disabled={busy}>
          <Plus size={16} aria-hidden="true" /> <span className="max-md:hidden">New chat</span>
        </Button>
      </div>
    </div>,
    controls.mount,
  );
}

function MessageFooter({
  activeSample,
  busy,
  currentId,
  index,
  isLast,
  lastReceipt,
  message,
  onEdit,
  onRetry,
  providerName,
  ready,
  stopped,
}: {
  activeSample: boolean;
  busy: boolean;
  currentId: string | undefined;
  index: number;
  isLast: boolean;
  lastReceipt: { thread: string; envelope: ReceiptEnvelope } | null;
  message: Message;
  onEdit: (index: number) => void;
  onRetry: () => void;
  providerName: string;
  ready: boolean;
  stopped: boolean;
}) {
  if (activeSample) return message.role === "Assistant" ? <CopyButton value={message.content} label="Copy response" /> : null;
  return (
    <div data-chat-part="message-footer" className="mt-2.5 flex items-center justify-between gap-2.5">
      <span data-chat-part="message-stamp" className="text-xs text-muted-foreground">
        {stopped && isLast ? "Stopped · " : ""}
        {providerName}
      </span>
      <span data-chat-part="message-actions" className="ms-auto flex items-center gap-1">
        {message.role === "Assistant" && !(busy && isLast) && <CopyButton value={message.content} label="Copy response" />}
        {message.role === "Assistant" && lastReceipt && lastReceipt.thread === currentId && isLast && (
          <>
            <Button variant="outline" size="sm" type="button" onClick={() => downloadReceipt(lastReceipt.envelope)}>
              <Download size={14} aria-hidden="true" /> Download receipt
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="/verify">
                Inspect receipt <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </Button>
          </>
        )}
        {message.role === "User" && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onEdit(index)}>
            <Pencil size={13} aria-hidden="true" /> Edit
          </Button>
        )}
        {isLast && ready && (
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onRetry}>
            <RotateCcw size={13} aria-hidden="true" /> Retry
          </Button>
        )}
      </span>
    </div>
  );
}

function attachTranscript(viewport: HTMLDivElement | null) {
  const content = viewport?.firstElementChild;
  if (!viewport || !content) return;
  let followingLatest = true;
  let transcriptHeight = viewport.scrollHeight;
  let viewportHeight = viewport.clientHeight;
  const recordPosition = () => {
    if (viewport.scrollHeight !== transcriptHeight || viewport.clientHeight !== viewportHeight) return;
    followingLatest = transcriptHeight - viewport.scrollTop - viewportHeight <= 24;
  };
  const observer = new ResizeObserver(() => {
    transcriptHeight = viewport.scrollHeight;
    viewportHeight = viewport.clientHeight;
    if (followingLatest) viewport.scrollTop = transcriptHeight;
  });
  viewport.addEventListener("scroll", recordPosition, { passive: true });
  observer.observe(content);
  observer.observe(viewport);
  return () => {
    observer.disconnect();
    viewport.removeEventListener("scroll", recordPosition);
  };
}

function ChatTranscript({ hasMessages, children }: { hasMessages: boolean; children: ReactNode }) {
  const { chat } = usePlaygroundControls();
  const { playgroundNotices } = useConsoleShell();
  const notices = chat ? playgroundNotices : null;
  return (
    <div
      ref={hasMessages ? attachTranscript : undefined}
      data-chat-part="transcript"
      className="relative min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-y-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      role="region"
      aria-label="Messages"
      tabIndex={0}
    >
      <div className="flow-root">
        {!hasMessages && notices}
        {children}
        {hasMessages && notices}
      </div>
    </div>
  );
}

function MessageList({
  activeSample,
  busy,
  currentId,
  fallbackModel,
  lastReceipt,
  messages,
  onEdit,
  onRetry,
  providerName,
  ready,
  stopped,
}: {
  activeSample: Sample | null;
  busy: boolean;
  currentId: string | undefined;
  fallbackModel: string;
  lastReceipt: { thread: string; envelope: ReceiptEnvelope } | null;
  messages: Message[];
  onEdit: (index: number) => void;
  onRetry: () => void;
  providerName: string;
  ready: boolean;
  stopped: boolean;
}) {
  return (
    <div data-chat-part="messages" className="grid gap-3 py-3">
      {activeSample && <p data-chat-part="sample-note" className="mb-2.5">Sample transcript</p>}
      {keyedMessages(messages).map(({ key, message }, index) => (
        <article data-chat-part="message" className="[padding:14px_18px] max-w-[94%] [overflow-wrap:anywhere] whitespace-pre-wrap" data-chat-role={message.role.toLowerCase()} key={key}>
          <div className="mb-1.5 font-mono text-xs text-muted-foreground">
            {message.role === "User" ? "You" : activeSample ? "Sonnely sample" : nameOf(message.model || fallbackModel)}
          </div>
          {message.role === "Assistant" ? (
            <div data-chat-part="markdown">
              <MarkdownContent mode="static" disallowedElements={["img", "video", "audio", "source", "iframe"]} controls={false}>
                {message.content}
              </MarkdownContent>
            </div>
          ) : (
            <p>{message.content}</p>
          )}
          <MessageFooter
            activeSample={activeSample !== null}
            busy={busy}
            currentId={currentId}
            index={index}
            isLast={index === messages.length - 1}
            lastReceipt={lastReceipt}
            message={message}
            onEdit={onEdit}
            onRetry={onRetry}
            providerName={providerName}
            ready={ready}
            stopped={stopped}
          />
        </article>
      ))}
      {busy && (
        <p data-chat-part="stream-state" className="flex items-center gap-2" aria-hidden="true">
          <span /> {messages.at(-1)?.role === "Assistant" ? "Streaming response…" : "Waiting for model…"}
        </p>
      )}
    </div>
  );
}

function ComposerPanel({
  abortRef,
  busy,
  children,
  composerRef,
  editing,
  onCancelEdit,
  onSubmit,
  onText,
  ready,
  routeReady,
  text,
}: {
  abortRef: React.RefObject<AbortController | null>;
  busy: boolean;
  children: ReactNode;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  editing: boolean;
  onCancelEdit: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onText: (value: string) => void;
  ready: boolean;
  routeReady: boolean;
  text: string;
}) {
  return (
    <div data-chat-part="entry" className={entryClass}>
      {editing && (
        <p data-chat-part="editing" className="flex items-center justify-between gap-2.5 m-0 [padding:8px_14px]" role="status">
          <span>Editing an earlier message. Sending replaces it and anything after it.</span>
          <Button type="button" variant="ghost" size="sm" data-chat-part="history-save" className="underline underline-offset-4" onClick={onCancelEdit}>
            Cancel
          </Button>
        </p>
      )}
      <form id="playground-message-form" data-chat-part="composer" className={cn("m-0 p-0", "[&:is([data-chat-part='composer'],_[data-admin-access],_[data-wallet-pop])]:shadow-none")} onSubmit={onSubmit}>
        <Textarea
          ref={composerRef}
          rows={3}
          value={text}
          onChange={(event) => onText(event.target.value)}
          maxLength={12000}
          aria-label="Message"
          enterKeyHint="send"
          placeholder="Ask a question or describe a task…"
          data-chat-part="composer-field"
          className="min-h-24 max-h-60 resize-y rounded-none border-0 bg-transparent px-4 pb-2 pt-4 text-base shadow-none focus-visible:border-transparent focus-visible:ring-0"
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && ready && text.trim() && !busy && routeReady) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
      </form>
      <div data-chat-part="composer-controls" className="flex items-center justify-between gap-2 p-2">
        {children}
        {busy ? (
          <Button
            variant="outline"
            type="button"
            data-chat-part="send"
            className="min-h-11 px-3.5"
            onClick={() => {
              composerRef.current?.focus({ preventScroll: true });
              abortRef.current?.abort();
            }}
            aria-label="Stop response"
          >
            <span>Stop</span>
            <Square size={13} aria-hidden="true" />
          </Button>
        ) : (
          <Button
            variant="primary"
            type="submit"
            form="playground-message-form"
            data-chat-part="send"
            className="min-h-11 px-3.5"
            aria-label="Send message"
            disabled={!ready || !text.trim() || !routeReady}
          >
            <span>Send</span>
            <ArrowUp size={17} aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

function EmptyPrompts({ onSelect }: { onSelect: (index: number) => void }) {
  return (
    <section data-chat-part="starters" className="mt-5 grid gap-2" aria-labelledby="playground-starters-title">
      <h2 id="playground-starters-title" className="text-xs font-medium text-muted-foreground">
        Try a sample
      </h2>
      <div data-chat-part="prompts" className="grid w-full gap-2 sm:grid-cols-3">
        {samples.map(({ prompt, title, icon: Icon }, index) => (
          <Button
            type="button"
            variant="outline"
            key={prompt}
            aria-description={prompt}
            data-chat-part="prompt"
            className="h-auto min-h-11 justify-start gap-2 rounded-md px-2.5 py-2 text-left"
            onClick={() => onSelect(index)}
          >
            <Icon size={17} className="text-primary" aria-hidden="true" />
            <strong>{title}</strong>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Button>
        ))}
      </div>
    </section>
  );
}

function WorkloadShortcuts({ select }: { select: (endpoint: "audio/transcriptions" | "convert/file" | "redact") => void }) {
  return (
    <div data-chat-part="workload-shortcuts" className="mt-4 flex flex-wrap gap-2" aria-label="Other inference tasks" role="group">
      <Button type="button" variant="outline" className="min-h-11 rounded-full px-3.5" onClick={() => select("audio/transcriptions")}>
        <AudioLines size={17} className="text-primary" aria-hidden="true" /> Transcribe audio
      </Button>
      <Button type="button" variant="outline" className="min-h-11 rounded-full px-3.5" onClick={() => select("convert/file")}>
        <FileText size={17} className="text-primary" aria-hidden="true" /> Convert a PDF
      </Button>
      <Button type="button" variant="outline" className="min-h-11 rounded-full px-3.5" onClick={() => select("redact")}>
        <ShieldCheck size={17} className="text-primary" aria-hidden="true" /> Redact text
      </Button>
    </div>
  );
}

function ChatPrivacyNote({ historyOn, signedIn }: { historyOn: boolean; signedIn: boolean }) {
  return (
    <p data-chat-part="note" className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
      <BadgeCheck size={15} className="shrink-0" />
      {!signedIn
        ? "Connect a wallet to run live inference."
        : historyOn
          ? "History is kept server-side in this workspace. Turn it off or clear it in Settings."
          : "Chat history is off: this conversation lives in this browser session only and is never written to the server."}
    </p>
  );
}

function ChatPlayground({ local }: { local?: LocalChat }) {
  const settings = useRemote("console");
  const remote = useRemote("console__chat", local?.login.digest);
  const historyOn = settings.state?.history ?? true;
  const chat: ChatView = historyOn ? remote : local?.view ?? emptyChat;
  const controls = usePlaygroundControls();
  const signedIn = local !== undefined;
  const state = chat.state;
  const [selection, setSelection] = useState(readSelection);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [sample, setSample] = useState<number | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [live, setLive] = useState<{ id: string; model: string; text: string } | null>(null);
  const [lastReceipt, setLastReceipt] = useState<{ thread: string; envelope: ReceiptEnvelope } | null>(null);
  const [stoppedThread, setStoppedThread] = useState("");
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const historyButtonRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const handoffSentRef = useRef(false);
  const activeSample = sample === null ? null : samples[sample];
  const current = state?.threads.find((thread) => thread.id === state.active);
  const storedMessages = current?.messages ?? [];
  const liveMessages =
    !activeSample && live && live.id === current?.id && storedMessages.at(-1)?.role === "User"
      ? [{ role: "Assistant" as const, content: live.text, model: live.model }]
      : [];
  const messages = activeSample
    ? [
        { role: "User" as const, content: activeSample.prompt, model: "" },
        { role: "Assistant" as const, content: activeSample.reply, model: "" },
      ]
    : [...storedMessages, ...liveMessages];
  const ready = signedIn && !local.login.signal.aborted && settings.state !== undefined && state !== undefined;
  const model = state?.model ?? models[0].id;
  const entry = models.find((item) => item.id === model) ?? models[0];
  const routeReady = Boolean(providerRoute(entry, selection.provider));
  const threads = state?.threads ?? [];

  function noteModelHandoff(node: HTMLDivElement | null) {
    if (!node || !ready || handoffSentRef.current) return;
    handoffSentRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get("model");
    if (!wanted) return;
    if (models.some((entry) => entry.id === wanted)) void chat.send({ type: "pickModel", model: wanted });
    params.delete("model");
    const searchText = params.toString();
    window.history.replaceState(window.history.state, "", window.location.pathname + (searchText ? "?" + searchText : "") + window.location.hash);
  }

  function rememberSelection(next: Selection) {
    setSelection(next);
    writeDeviceValue("sonnely.playground.selection", JSON.stringify(next));
  }

  function start() {
    void chat.send({ type: "newChat" });
    setShowHistory(false);
    setSample(null);
    setText("");
    setError("");
    setEditIndex(null);
    setLive(null);
  }

  const streamTurn = (id: string, runModel: string, controller: AbortController, login: PrivateChatSession) =>
    finishStream({ chat, controller, historyOn, id, login, onLive: setLive, onReceipt: setLastReceipt, runModel, selection });

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = text.trim();
    if (!prompt || !ready || busy || !state || !routeReady || !local) return;
    if (conversationTooLong({ current, model, prompt, selection })) {
      setError("This conversation is too long for the gateway. Start a new chat or shorten your message.");
      return;
    }
    const id = current?.id ?? crypto.randomUUID();
    const editing = editIndex;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setAnnouncement("Waiting for model response.");
    setError("");
    setSample(null);
    try {
      const sent =
        editing !== null && current
          ? await chat.send({ type: "edit", id, index: editing, text: prompt })
          : await chat.send({ type: "send", id, model, text: prompt });
      if (!sent) {
        setError("The rules refused that message. Finish the current answer first.");
        return;
      }
      setText("");
      setEditIndex(null);
      composerRef.current?.focus({ preventScroll: true });
      setLastReceipt(null);
      const finished = await streamTurn(id, model, controller, local.login);
      setStoppedThread(finished.stopped ? id : "");
      setAnnouncement(finished.stopped ? "Response stopped." : "Model response ready in Messages.");
    } catch (failure) {
      if (controller.signal.aborted) setAnnouncement("Response stopped.");
      else {
        setAnnouncement("");
        setText(prompt);
        setEditIndex(editing);
        setError(failure instanceof Error ? failure.message : "Could not complete request.");
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setLive(null);
    }
  }

  async function retry() {
    if (busy || !ready || !current || activeSample || !state || !local) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError("");
    setAnnouncement("Waiting for model response.");
    try {
      const index = current.messages.map((message) => message.role).lastIndexOf("User");
      const prompt = index >= 0 ? current.messages[index]?.content : "";
      if (index < 0 || !prompt) throw new Error("There is no user message to retry.");
      const sent = await chat.send({ type: "edit", id: current.id, index, text: prompt });
      if (!sent) throw new Error("The rules refused that retry.");
      setLastReceipt(null);
      const finished = await streamTurn(current.id, state.model, controller, local.login);
      setStoppedThread(finished.stopped ? current.id : "");
      setAnnouncement(finished.stopped ? "Response stopped." : "Model response ready in Messages.");
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not complete request.");
      setAnnouncement(controller.signal.aborted ? "Response stopped." : "");
    } finally {
      abortRef.current = null;
      setBusy(false);
      setLive(null);
    }
  }

  function edit(index: number) {
    const message = current?.messages[index];
    if (busy || !message || message.role !== "User") return;
    setEditIndex(index);
    setText(message.content);
    setError("");
    composerRef.current?.focus({ preventScroll: true });
  }

  function openThread(id: string) {
    void chat.send({ type: "open", id });
    setSample(null);
    setShowHistory(false);
    composerRef.current?.focus({ preventScroll: true });
    setError("");
    setEditIndex(null);
    setLive(null);
  }

  return (
    <div ref={noteModelHandoff} data-chat-part="layout" className={conversationLayoutClass} data-history={showHistory ? "open" : undefined}>
      <HistorySidebar
        activeId={state?.active}
        busy={busy}
        current={activeSample ? undefined : current}
        historyOn={historyOn}
        historyButtonRef={historyButtonRef}
        onClose={() => setShowHistory(false)}
        onNew={start}
        onOpen={openThread}
        onRemove={(id) => void chat.send({ type: "remove", id })}
        onSearch={setSearch}
        search={search}
        threads={threads}
      />
      <section data-chat-part="main" className="flex min-h-0 flex-1 flex-col">
        <ChatToolbar
          busy={busy}
          controls={controls}
          fallbacks={selection.fallbacks}
          historyOpen={showHistory}
          historyButtonRef={historyButtonRef}
          model={model}
          onHistory={() => setShowHistory(!showHistory)}
          onNew={start}
          onRoute={(nextModel, nextProvider, nextFallbacks) => {
            void chat.send({ type: "pickModel", model: nextModel });
            rememberSelection({ provider: nextProvider, fallbacks: nextFallbacks, receipt: selection.receipt });
            setError("");
          }}
          provider={selection.provider}
        />
        <ChatTranscript key={activeSample ? `sample:${sample}` : `thread:${current?.id ?? ""}`} hasMessages={messages.length > 0}>
          {messages.length ? (
            <MessageList
              activeSample={activeSample}
              busy={busy}
              currentId={current?.id}
              fallbackModel={current?.model || model}
              lastReceipt={lastReceipt}
              messages={messages}
              onEdit={edit}
              onRetry={() => void retry()}
              providerName={providerNames[selection.provider]}
              ready={ready}
              stopped={stoppedThread === current?.id}
            />
          ) : (
            <div data-chat-part="welcome" className="mb-5">
              <h2 className="text-4xl leading-tight font-medium tracking-tight">What are you working on?</h2>
              {ready ? <WorkloadShortcuts select={controls.select} /> : (
                <EmptyPrompts onSelect={(index) => {
                  setSample(index);
                  setError("");
                  setEditIndex(null);
                }} />
              )}
            </div>
          )}
          <ChatPrivacyNote historyOn={historyOn} signedIn={signedIn} />
          {error && <Alert variant="destructive">{error}</Alert>}
        </ChatTranscript>
        <div role="status" className="sr-only">
          {announcement}
        </div>
        <ComposerPanel
          abortRef={abortRef}
          busy={busy}
          composerRef={composerRef}
          editing={editIndex !== null}
          onCancelEdit={() => setEditIndex(null)}
          onSubmit={(event) => void sendMessage(event)}
          onText={setText}
          ready={ready}
          routeReady={routeReady}
          text={text}
        >
          {ready && (
            <Label data-chat-part="receipt-opt-in" className="me-auto min-h-8 text-xs font-normal text-muted-foreground">
              <Checkbox
                checked={selection.receipt}
                disabled={busy}
                onCheckedChange={(checked) => rememberSelection({ ...selection, receipt: checked === true })}
              />
              Include verification receipt
            </Label>
          )}
        </ComposerPanel>
      </section>
    </div>
  );
}

function SignedChat({ login }: { login: PrivateChatSession }) {
  const { state, send } = useMachine(login.runtime);
  const view: ChatView = { state, send: async (event) => Exit.isSuccess(await send(event)) };
  return <ChatPlayground local={{ login, view }} />;
}

export function ChatSection() {
  const { privateChat, revalidating } = useWorkspaceSession();
  return (
    <div data-console-playground="" hidden={revalidating}>
      <Playground key={privateChat?.key} signedIn={privateChat !== undefined}>
        {privateChat ? <SignedChat login={privateChat} /> : <ChatPlayground />}
      </Playground>
    </div>
  );
}
