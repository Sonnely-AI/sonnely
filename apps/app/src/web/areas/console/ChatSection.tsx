// spec/app/console/chat.md, "Story: Converse with a model"
import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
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
  Image as ImageIcon,
  KeyRound,
  MessageSquare,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Video,
  Wallet,
  X,
} from "lucide-react";
import {
  Alert, Bubble, BubbleContent, Button, Checkbox, InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea, Label, Message as MessageFrame,
  MessageContent, MessageFooter, MessageHeader, MessageScroller, MessageScrollerButton,
  MessageScrollerContent, MessageScrollerItem, MessageScrollerViewport,
  Suggestion, cn,
} from "@repo/ui";
import { Machine } from "../../../../gen/app__console__chat.effect.vibe";
import { useMachine } from "../../../../gen/app__console__chat.react.ts";
import type { Chat, Event as ChatEvent, Message, Thread } from "../../../../gen/app__console__chat.ts";
import { MarkdownContent } from "../../syntax.tsx";
import { SearchField } from "../../search.tsx";
import { useRemote } from "../../remote.ts";
import { chatPath } from "../../routes.ts";
import type { ChatComposer } from "../consumer/composer-tool.ts";
import { useSession, type PrivateChatSession } from "../../session.ts";
import type { ReceiptEnvelope } from "../site/receipt.ts";
import { Playground, usePlaygroundControls } from "./playground.tsx";
import { models, providerIds, providerNames, providerRoute, type ProviderId } from "./playground-data.ts";
import { PlaygroundRoute } from "./PlaygroundRoute.tsx";
import { streamReply } from "./playground-stream.vibe";

const conversationHistoryClass = "absolute end-2 top-2 z-4 max-h-[min(28rem,_65vh)] w-[min(19rem,_calc(100%_-_1.25rem))] overflow-auto rounded-md border border-border bg-card p-3 shadow-sm";

const chatControlClass = "min-h-9 max-md:min-h-11 pointer-coarse:min-h-11";
const chatIconControlClass = "size-9 max-md:size-11 pointer-coarse:size-11";
const toolsButtonClass = cn(chatControlClass, "max-md:w-11 max-md:px-0");

const markdownClass = [
  "text-base leading-normal wrap-anywhere",
  "[&_:is(pre,_table)]:max-w-full [&_:is(pre,_table)]:overflow-auto",
  "[&_[data-streamdown='code-block']]:max-w-full [&_[data-streamdown='code-block']]:border-border [&_[data-streamdown='code-block']]:bg-card",
  "[&_[data-streamdown='code-block-header']]:border-b [&_[data-streamdown='code-block-header']]:border-border [&_[data-streamdown='code-block-header']]:px-2.5 [&_[data-streamdown='code-block-header']]:text-muted-foreground",
  "[&_[data-streamdown='code-block-body']]:border-border [&_[data-streamdown='code-block-body']]:bg-background [&_[data-streamdown='code-block-body']]:[scrollbar-width:thin]",
  "[&_[data-streamdown='code-block-body']_pre]:bg-transparent",
].join(" ");

const historySaveClass = cn(chatControlClass, "border-0 bg-transparent px-1 text-ring underline underline-offset-3 enabled:cursor-pointer");

const compactMessageFieldClass = cn(chatControlClass, "block max-h-[min(8rem,24dvh)] px-2.5 py-1.5 text-base");

const welcomeHeadingClass = "text-[clamp(1.75rem,_4vw,_3rem)] [[data-chat-part='welcome']_&]:mb-[5px] [[data-chat-part='welcome']_&]:leading-[1.1] [[data-chat-part='welcome']_&]:font-560 [[data-chat-part='welcome']_&]:tracking-page-heading";

const mainClass = "m-auto flex min-h-0 w-[min(53rem,_100%)] flex-1 flex-col px-1.5 py-2 sm:px-4 md:py-4 [@media(height<=42rem)]:py-2";

const consolePlaygroundClass = ([
  "text-foreground bg-background font-sans text-[15px] leading-[1.5]",
  "[&_h1]:m-0",
  "[&_h2]:m-0",
  "[&_h3]:m-0",
  "[&_p]:m-0",
  "[&_dl]:m-0",
  "[&_dd]:m-0",
  "[&_pre]:m-0",
  "[&_h1]:leading-[1.12] [&_h1]:font-570 [&_h1]:tracking-section-heading",
  "[&_h2]:leading-[1.12] [&_h2]:font-570 [&_h2]:tracking-section-heading",
  "[&_h3]:leading-[1.12] [&_h3]:font-570 [&_h3]:tracking-section-heading",
  "[&_p]:leading-[1.55]",
  "[&_svg]:shrink-0 [&_svg]:[vertical-align:middle]",
  "[&_code]:font-mono",
  "[&_pre]:font-mono",
  "[&_.mono]:font-mono",
  "[&_img]:max-w-full",
  "[&_form_label]:grid [&_form_label]:gap-1.5 [&_form_label]:min-w-0 [&_form_label]:text-[13px]",
  "[&_.error]:border [&_.error]:border-solid [&_.error]:border-destructive/42 [&_.error]:[padding:11px_14px] [&_.error]:rounded-control [&_.error]:[overflow-wrap:anywhere] [&_.error]:text-destructive [&_.error]:bg-destructive/12",
  "[&_[data-chat-part='title']]:gap-[9px]",
  "[&:not([hidden]):has([data-playground-chat])]:flex [&:not([hidden]):has([data-playground-chat])]:flex-col [&:not([hidden]):has([data-playground-chat])]:[min-block-size:0] [&:not([hidden]):has([data-playground-chat])]:[flex:1]",
].join(" "));

const entryClass = [
  "w-full shrink-0 rounded-xl border-border bg-card shadow-sm",
  "focus-within:[border-color:var(--field-focus-edge)]",
  "[[data-console-part='console'][data-motion='on']_&]:animate-workspace-content-in",
].join(" ");

const conversationLayoutClass = "relative m-0 flex min-h-0 flex-1 flex-col rounded-lg border-0 bg-transparent";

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

const developerSamples = [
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

type Sample = (typeof developerSamples)[number];

const consumerSamples: Sample[] = [
  {
    icon: MapPin,
    title: "Plan a day out",
    prompt: "Plan a relaxed Saturday in a new city.",
    reply: "Start with a neighborhood café, walk to a local market, and leave the afternoon open for a museum or a long lunch. Pick one thing to book, so the rest of the day can stay spontaneous.",
  },
  {
    icon: Pencil,
    title: "Write a friendly note",
    prompt: "Help me thank a friend who checked in on me.",
    reply: "Hey, thanks for checking in. It meant a lot to know you were thinking of me. I’d love to catch up soon.",
  },
  {
    icon: Sparkles,
    title: "Try a story idea",
    prompt: "Give me an opening for a short mystery set on a train.",
    reply: "At the last stop, everyone got off except a woman who insisted the train had one more station. When the conductor checked his watch, its hands were turning backward.",
  },
];

type ChatSurface = "consumer" | "developer";

type ChatView = { state: Chat | undefined; send: (event: ChatEvent) => Promise<boolean> };

type LocalChat = { login: PrivateChatSession; view: ChatView };

const emptyChat: ChatView = { state: undefined, send: () => Promise.resolve(false) };

async function privateThreadMessages(login: PrivateChatSession, id: string) {
  const state = await login.runtime.runPromise(Effect.flatMap(Machine, (machine) => machine.get()));
  const found = state.threads.find((thread) => thread.id === id);
  if (!found) throw new Error("This private chat is unavailable. Start a new chat to continue.");
  return found.messages.map((message) => ({ role: message.role === "User" ? "user" : "assistant", content: message.content }));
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

function focusHistoryPanel(panel: HTMLElement | null) {
  panel?.focus({ preventScroll: true });
}

type HistoryContentsProps = {
  activeId: string | undefined;
  busy: boolean;
  current: Thread | undefined;
  historyOn: boolean;
  onOpen: (id: string) => void;
  onNavigate?: () => void;
  onRemove: (id: string) => void;
  onSearch: (value: string) => void;
  search: string;
  surface: ChatSurface;
  threads: Thread[];
  signedIn: boolean;
};

function HistoryContents({ activeId, busy, current, historyOn, onOpen, onNavigate, onRemove, onSearch, search, surface, threads, signedIn }: HistoryContentsProps) {
  return (
    <>
      <SearchField
        className="my-2"
        inputClassName={cn(chatControlClass, "text-sm")}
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
              <div data-chat-part="thread-item" className="my-1 grid grid-cols-[minmax(0,_1fr)_auto] gap-1" key={thread.id}>
                <Button
                  type="button"
                  variant={thread.id === activeId ? "secondary" : "ghost"}
                  className={cn(chatControlClass, "h-auto justify-start truncate rounded-compact border-0 px-2 text-left text-sm font-normal", thread.id === activeId ? "bg-secondary" : "bg-transparent")}
                  disabled={busy}
                  aria-label={title}
                  aria-current={thread.id === activeId ? "true" : undefined}
                  onClick={() => {
                    onNavigate?.();
                    onOpen(thread.id);
                  }}
                >
                  <span className="truncate">{title}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={chatIconControlClass}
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
          {surface === "consumer" && !signedIn ? "Connect a wallet to see your conversations." : historyOn
            ? surface === "consumer"
              ? "Your conversations appear here. History is saved to your workspace."
              : "Your conversations appear here. History is kept server-side in this workspace."
            : "Your conversations appear here. With chat history off they last only for this browser session."}
        </p>
      )}
      {!!current?.messages.length && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button variant="outline" size="sm" type="button" className={chatControlClass} onClick={() => downloadTranscript(current)} disabled={busy}>
            <Download size={16} aria-hidden="true" /> Export
          </Button>
          <CopyButton value={transcript(current, "txt")} label="Copy transcript" className={chatControlClass} />
        </div>
      )}
      {surface === "developer" && (
        <a data-chat-link className={cn(chatControlClass, "mt-2 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline")} href="/console/keys">
          <KeyRound size={15} /> Set up API access
        </a>
      )}
    </>
  );
}

function HistorySidebar({
  history,
  historyButtonRef,
  onClose,
  onNew,
  open,
}: {
  history: HistoryContentsProps;
  historyButtonRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onNew: () => void;
  open: boolean;
}) {
  function dismiss() {
    onClose();
    historyButtonRef.current?.focus({ preventScroll: true });
  }

  return (
    <aside
      id="playground-history"
      ref={open ? focusHistoryPanel : undefined}
      tabIndex={-1}
      data-chat-part="sessions" className={conversationHistoryClass}
      hidden={!open}
      aria-label="Conversation history"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          dismiss();
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <strong className="text-[13px] leading-[calc(10/7)]">Conversations</strong>
        <div className="flex items-center gap-1">
          <Button type="button" variant="outline" size="icon" className={chatIconControlClass} aria-label="New chat" onClick={onNew} disabled={history.busy}>
            <Plus size={18} aria-hidden="true" />
          </Button>
          <Button type="button" variant="ghost" size="icon" className={chatIconControlClass} aria-label="Close history" onClick={dismiss}>
            <X size={18} aria-hidden="true" />
          </Button>
        </div>
      </div>
      <HistoryContents {...history} />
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
  historyOpen,
  historyButtonRef,
  onHistory,
  onNew,
  separateHistory,
  surface,
}: {
  busy: boolean;
  controls: { mount: HTMLDivElement | null; chat: boolean };
  historyOpen: boolean;
  historyButtonRef: RefObject<HTMLButtonElement | null>;
  onHistory: () => void;
  onNew: () => void;
  separateHistory: boolean;
  surface: ChatSurface;
}) {
  const tools = (
    <div data-chat-part="tools" className="flex shrink-0 justify-end gap-1.5">
      {separateHistory && <Button
        variant="outline"
        size="sm"
        type="button"
        onClick={onHistory}
        ref={historyButtonRef}
        aria-label="History"
        className={toolsButtonClass}
        aria-expanded={historyOpen}
        aria-controls="playground-history"
      >
        <History size={16} aria-hidden="true" /> <span className="max-md:hidden">History</span>
      </Button>}
      <Button variant="outline" size="sm" type="button" className={toolsButtonClass} aria-label="New chat" onClick={onNew} disabled={busy}>
        <Plus size={16} aria-hidden="true" /> <span className="max-md:hidden">New chat</span>
      </Button>
    </div>
  );
  const toolbar = (
    <div data-chat-part="controls" className={cn(
      "flex min-w-0 items-center justify-end",
      surface === "consumer" ? "mb-2" : "flex-1",
    )}>
      {tools}
    </div>
  );
  if (surface === "consumer") return toolbar;
  return controls.chat && controls.mount ? createPortal(toolbar, controls.mount) : null;
}

function ChatMessageActions({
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
  surface,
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
  surface: ChatSurface;
}) {
  if (activeSample) return message.role === "Assistant" ? (
    <MessageFooter><CopyButton value={message.content} label="Copy response" variant="ghost" className={chatControlClass} /></MessageFooter>
  ) : null;
  return (
    <MessageFooter data-chat-part="message-footer" className="gap-x-2">
      <span data-chat-part="message-stamp" className="shrink-0 whitespace-nowrap empty:hidden">
        {stopped && isLast ? "Stopped" : ""}
        {surface === "developer" ? (stopped && isLast ? " · " : "") + providerName : ""}
      </span>
      <span data-chat-part="message-actions" className="flex min-w-0 flex-wrap items-center gap-1">
        {message.role === "Assistant" && !(busy && isLast) && <CopyButton value={message.content} label="Copy response" variant="ghost" className={chatControlClass} />}
        {surface === "developer" && message.role === "Assistant" && lastReceipt && lastReceipt.thread === currentId && isLast && (
          <>
            <Button variant="ghost" size="sm" type="button" className={chatControlClass} onClick={() => downloadReceipt(lastReceipt.envelope)}>
              <Download size={14} aria-hidden="true" /> Download receipt
            </Button>
            <Button asChild variant="ghost" size="sm" className={chatControlClass}>
              <a href="/verify">
                Inspect receipt <ArrowUpRight size={13} aria-hidden="true" />
              </a>
            </Button>
          </>
        )}
        {message.role === "User" && (
          <Button type="button" variant="ghost" size="sm" className={chatControlClass} disabled={busy} onClick={() => onEdit(index)}>
            <Pencil size={13} aria-hidden="true" /> Edit
          </Button>
        )}
        {isLast && ready && (
          <Button type="button" variant="ghost" size="sm" className={chatControlClass} disabled={busy} onClick={onRetry}>
            <RotateCcw size={13} aria-hidden="true" /> Retry
          </Button>
        )}
      </span>
    </MessageFooter>
  );
}

function ChatTranscript({ children, error, hasMessages, notices, privacy, results }: {
  children: ReactNode;
  error: string;
  hasMessages: boolean;
  notices: ReactNode;
  privacy: ReactNode;
  results?: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const notice = notices != null && <MessageScrollerItem messageId="workspace-notices">{notices}</MessageScrollerItem>;
  const hasContent = hasMessages || results != null;
  return (
    <MessageScroller
      className="relative min-h-0 min-w-0 flex-1"
      scrollOptions={{ autoScroll: true, scrollEdgeThreshold: 24, defaultScrollPosition: hasMessages ? "last-anchor" : "start" }}
    >
      <MessageScrollerViewport
        ref={viewportRef}
        data-chat-part="transcript"
        className="absolute inset-0 overscroll-y-contain focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <MessageScrollerContent data-chat-part="messages" aria-label="Conversation" aria-live="off" className="py-2">
          {!hasContent && notice}
          {children}
          {results != null && <MessageScrollerItem messageId="tool-results" className="empty:hidden">{results}</MessageScrollerItem>}
          <MessageScrollerItem messageId="privacy">{privacy}</MessageScrollerItem>
          {error && <MessageScrollerItem messageId="chat-error"><Alert variant="destructive">{error}</Alert></MessageScrollerItem>}
          {hasContent && notice}
        </MessageScrollerContent>
      </MessageScrollerViewport>
      {hasContent && <MessageScrollerButton direction="end" size="sm" variant="outline"
        className="z-1"
        onClick={() => viewportRef.current?.focus({ preventScroll: true })} />}
    </MessageScroller>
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
  surface,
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
  surface: ChatSurface;
}) {
  return (
    <>
      {activeSample && (
        <MessageScrollerItem messageId="sample-note">
          <p data-chat-part="sample-note" className="text-muted-foreground text-xs font-590">Sample transcript</p>
        </MessageScrollerItem>
      )}
      {keyedMessages(messages).map(({ key, message }, index) => (
        <MessageScrollerItem key={key} messageId={key} scrollAnchor={message.role === "User"}>
          <MessageFrame data-chat-part="message" data-chat-role={message.role.toLowerCase()}
            align={message.role === "User" ? "end" : "start"}>
            <MessageContent>
              <MessageHeader className="font-mono">
                {message.role === "User" ? "You" : activeSample ? "Sonnely sample" : surface === "consumer" ? "Assistant" : nameOf(message.model || fallbackModel)}
              </MessageHeader>
              {message.role === "Assistant" ? (
                <div className={markdownClass} data-chat-part="markdown">
                  <MarkdownContent mode={busy && index === messages.length - 1 ? "streaming" : "static"}
                    disallowedElements={["img", "video", "audio", "source", "iframe"]} controls={false}>
                    {message.content}
                  </MarkdownContent>
                </div>
              ) : (
                <Bubble align="end" variant="muted" className="max-w-full">
                  <BubbleContent className="whitespace-pre-wrap wrap-anywhere">{message.content}</BubbleContent>
                </Bubble>
              )}
              <ChatMessageActions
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
                surface={surface}
              />
            </MessageContent>
          </MessageFrame>
        </MessageScrollerItem>
      ))}
      {busy && (
        <MessageScrollerItem messageId="stream-status">
          <p data-chat-part="stream-state" className="flex items-center gap-2 text-muted-foreground text-sm" aria-hidden="true">
            <span className="size-2 rounded-full bg-ring" /> {messages.at(-1)?.role === "Assistant" ? "Streaming response…" : surface === "consumer" ? "Waiting…" : "Waiting for model…"}
          </p>
        </MessageScrollerItem>
      )}
    </>
  );
}

const composerModes = [
  { mode: "Text", label: "Chat", Icon: MessageSquare },
  { mode: "Image", label: "Image", Icon: ImageIcon },
  { mode: "Video", label: "Video", Icon: Video },
] as const;

function ComposerModes({ mode }: Pick<ChatComposer, "mode">) {
  return (
    <nav aria-label="Composer mode" className="flex min-w-0 flex-wrap items-center">
      {composerModes.map(({ mode: value, label, Icon }) => (
        <Button asChild key={value} size="sm" variant={mode === value ? "secondary" : "ghost"} className={cn(chatControlClass, "gap-1 px-2 text-sm max-[360px]:px-1.5")}>
          <a href={chatPath(value)} aria-current={mode === value ? "page" : undefined}><Icon size={14} aria-hidden="true" />{label}</a>
        </Button>
      ))}
    </nav>
  );
}

function ComposerPanel({
  abortRef,
  busy,
  children,
  composer,
  composerRef,
  editing,
  modelPicker,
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
  composer?: ChatComposer;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
  editing: boolean;
  modelPicker: ReactNode;
  onCancelEdit: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onText: (value: string) => void;
  ready: boolean;
  routeReady: boolean;
  text: string;
}) {
  const tool = composer?.selected;
  const draft = text.trim();
  const canSend = !busy && Boolean(draft) && (tool ? tool.canSubmit(draft) : ready && routeReady);
  const cancel = tool?.cancel;
  const action = tool?.actionLabel ?? "Send message";
  const placeholder = composer?.mode === "Image" ? "Describe the image…" : composer?.mode === "Video" ? "Describe the video…"
    : tool ? "Search docs…" : "Message Sonnely…";

  async function submit(event: FormEvent<HTMLFormElement>) {
    if (!tool) return onSubmit(event);
    event.preventDefault();
    if (canSend && await tool.submit(draft) && composerRef.current?.value === text) {
      onCancelEdit();
      onText("");
    }
  }

  const submitAction = busy || cancel ? (
    <InputGroupButton
      variant="outline"
      size="icon"
      type="button"
      data-chat-part="send"
      className={cn(chatIconControlClass, "shrink-0")}
      onClick={() => {
        composerRef.current?.focus({ preventScroll: true });
        if (cancel && !busy) cancel();
        else abortRef.current?.abort();
      }}
      aria-label={busy ? "Stop response" : "Cancel tool"}
    >
      <Square size={13} aria-hidden="true" />
    </InputGroupButton>
  ) : (
    <InputGroupButton
      variant="primary"
      size="icon"
      type="submit"
      data-chat-part="send"
      className={cn(chatIconControlClass, "shrink-0")}
      aria-label={action}
      disabled={!canSend}
    >
      <ArrowUp size={17} aria-hidden="true" />
    </InputGroupButton>
  );

  return (
    <form data-chat-part="composer" className="min-w-0 shrink-0" onSubmit={(event) => void submit(event)}>
      <InputGroup data-chat-part="entry" className={entryClass}>
        {editing && !tool && (
          <p data-chat-part="editing" className={cn("flex items-center justify-between gap-2 m-0 px-2.5 py-1", "[[data-console-playground]_&]:[border-bottom:1px_solid_var(--border)] [[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[0.78rem]")} role="status">
            <span>Editing an earlier message. Sending replaces it and anything after it.</span>
            <Button type="button" variant="ghost" size="sm" data-chat-part="history-save" className={historySaveClass} onClick={onCancelEdit}>
              Cancel
            </Button>
          </p>
        )}
        <InputGroupTextarea
          ref={composerRef}
          rows={1}
          value={text}
          onChange={(event) => onText(event.target.value)}
          maxLength={tool?.maxLength ?? 12000}
          aria-label="Message"
          enterKeyHint="send"
          placeholder={placeholder}
          data-chat-part="composer-field"
          className={compactMessageFieldClass}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && canSend) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        {tool?.controls != null && <div className="px-2.5 pb-1 empty:hidden">{tool.controls}</div>}
        <InputGroupAddon align="block-end" role="group" aria-label="Message controls" data-chat-part="composer-controls"
          className="flex flex-wrap items-center justify-between gap-1 px-1 pb-1">
          {composer && <><ComposerModes mode={composer.mode} />{composer.options}</>}
          {children}
          <div className="ms-auto flex min-w-0 max-w-full items-center justify-end gap-1">
            {modelPicker}
            {submitAction}
          </div>
        </InputGroupAddon>
      </InputGroup>
    </form>
  );
}

function EmptyPrompts({ options, onSelect }: { options: readonly Sample[]; onSelect: (index: number) => void }) {
  return (
    <section data-chat-part="starters" className="mt-3 grid gap-1.5" aria-labelledby="playground-starters-title">
      <h2 id="playground-starters-title" className="text-sm font-medium text-muted-foreground">
        Try a sample
      </h2>
      <div data-chat-part="prompts" className="grid w-full grid-cols-3 gap-1.5 [@media(width<=700px)]:grid-cols-1">
        {options.map(({ prompt, title, icon: Icon }, index) => (
          <Suggestion
            type="button"
            variant="outline"
            key={prompt}
            suggestion={title}
            aria-description={prompt}
            data-chat-part="prompt"
            className={cn(chatControlClass, "h-auto justify-start gap-1.5 rounded-control border border-border bg-card px-2.5 py-1 text-left whitespace-normal hover:bg-secondary")}
            onClick={() => onSelect(index)}
          >
            <Icon size={17} className="text-primary" aria-hidden="true" />
            <strong>{title}</strong>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Suggestion>
        ))}
      </div>
    </section>
  );
}

function WorkloadShortcuts({ select }: { select: (endpoint: "audio/transcriptions" | "convert/file" | "redact") => void }) {
  return (
    <div data-chat-part="workload-shortcuts" className="mt-3 flex flex-wrap gap-1.5" aria-label="Other inference tasks" role="group">
      <Button type="button" variant="outline" className={cn(chatControlClass, "rounded-pill px-3")} onClick={() => select("audio/transcriptions")}>
        <AudioLines size={17} className="text-ring" aria-hidden="true" /> Transcribe audio
      </Button>
      <Button type="button" variant="outline" className={cn(chatControlClass, "rounded-pill px-3")} onClick={() => select("convert/file")}>
        <FileText size={17} className="text-ring" aria-hidden="true" /> Convert a PDF
      </Button>
      <Button type="button" variant="outline" className={cn(chatControlClass, "rounded-pill px-3")} onClick={() => select("redact")}>
        <ShieldCheck size={17} className="text-ring" aria-hidden="true" /> Redact text
      </Button>
    </div>
  );
}

function ChatWelcome({ consumer, mode, onPrompt, onSample, ready, select }: { consumer: boolean; mode?: ChatComposer["mode"]; onPrompt: (prompt: string) => void; onSample: (index: number) => void; ready: boolean; select: (endpoint: "audio/transcriptions" | "convert/file" | "redact") => void }) {
  if (mode === "Image" || mode === "Video") {
    const prompt = mode === "Image" ? "Riverside rooftops at dawn in watercolor" : "A slow camera glide along a misty riverside at dawn";
    return (
      <div data-chat-part="welcome" className="grid justify-items-center gap-3 py-5 text-center sm:py-8">
        <h2 className={welcomeHeadingClass}>{mode === "Image" ? "Create an image" : "Create a video"}</h2>
        <Button type="button" size="auto" variant="outline" className={cn(chatControlClass, "max-w-full whitespace-normal px-2.5 py-1 text-sm")} onClick={() => onPrompt(prompt)}>
          {prompt}
        </Button>
      </div>
    );
  }
  return (
    <div data-chat-part="welcome" className="mt-3 mb-2.5 md:mt-8">
      <h2 className={welcomeHeadingClass}>{consumer ? "What’s on your mind?" : "What are you working on?"}</h2>
      {ready ? (!consumer && <WorkloadShortcuts select={select} />) : <EmptyPrompts options={consumer ? consumerSamples : developerSamples} onSelect={onSample} />}
    </div>
  );
}

function ChatPrivacyNote({ historyOn, signedIn, surface }: { historyOn: boolean; signedIn: boolean; surface: ChatSurface }) {
  return (
    <p data-chat-part="note" className="flex flex-wrap items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
      <BadgeCheck size={15} className="flex-none" />
      {!signedIn
        ? surface === "consumer"
          ? "Connect a wallet to start a private chat."
          : "Connect a wallet to run live inference."
        : historyOn
          ? surface === "consumer"
            ? "Chat history is saved to your workspace. Turn it off or clear it in Settings."
            : "History is kept server-side in this workspace. Turn it off or clear it in Settings."
          : "Chat history is off: this conversation lives in this browser session only and is never written to the server."}
    </p>
  );
}

type ChatLayout = (content: ReactNode, conversations: (onNavigate?: () => void) => ReactNode) => ReactNode;
type ChatPlaygroundProps = { notices?: ReactNode; surface: ChatSurface; composer?: ChatComposer; workspaceLayout?: ChatLayout };

function playgroundHandoff(search: string) {
  const params = new URLSearchParams(search);
  const wanted = params.get("model");
  if (!wanted) return undefined;
  const provider = params.get("provider");
  const model = models.find((entry) => entry.id === wanted);
  const route = model?.routes.find((entry) => entry.provider === provider);
  params.delete("model");
  params.delete("provider");
  const remaining = params.toString();
  const unavailable = provider !== null && route === undefined;
  return { model: unavailable ? undefined : model?.id, provider: route?.provider, unavailable, search: remaining ? "?" + remaining : "" };
}

function ChatPlayground({ local, notices, surface, composer, workspaceLayout }: ChatPlaygroundProps & { local?: LocalChat }) {
  const consumer = surface === "consumer";
  const settings = useRemote("console");
  const remote = useRemote("console__chat", local?.login.digest);
  const historyOn = settings.state?.history ?? true;
  const chat: ChatView = historyOn ? remote : local?.view ?? emptyChat;
  const controls = usePlaygroundControls();
  const signedIn = local !== undefined;
  const state = chat.state;
  const [selection, setSelection] = useState(readSelection);
  const [localText, setLocalText] = useState("");
  const text = composer?.draft.text ?? localText;
  const setText = composer?.draft.write ?? setLocalText;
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
  const activeSample = sample === null ? null : (consumer ? consumerSamples : developerSamples)[sample];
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

  function noteModelHandoff(node: HTMLDivElement | null) {
    if (!node || !ready || handoffSentRef.current) return;
    handoffSentRef.current = true;
    const handoff = playgroundHandoff(window.location.search);
    if (!handoff) return;
    if (handoff.model && handoff.model !== model) void chat.send({ type: "pickModel", model: handoff.model });
    if (handoff.provider) rememberSelection({ ...selection, provider: handoff.provider, fallbacks: [] });
    if (handoff.unavailable) setError("The requested model and provider route is unavailable. Choose a route in the model selector.");
    window.history.replaceState(window.history.state, "", window.location.pathname + handoff.search + window.location.hash);
  }

  function rememberSelection(next: Selection) {
    setSelection(next);
    writeDeviceValue("sonnely.playground.selection", JSON.stringify(next));
  }

  function resetThreadView() {
    setShowHistory(false);
    setSample(null);
    setError("");
    setEditIndex(null);
  }

  function start() {
    void chat.send({ type: "newChat" });
    resetThreadView();
    setText("");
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
    resetThreadView();
    composerRef.current?.focus({ preventScroll: true });
  }
  const history: HistoryContentsProps = {
    activeId: state?.active, current: activeSample ? undefined : current, threads: state?.threads ?? [],
    historyOn, busy, signedIn, surface,
    search, onSearch: setSearch, onOpen: openThread,
    onRemove: (id) => void chat.send({ type: "remove", id }),
  };
  const content = (
    <div ref={noteModelHandoff} data-chat-part="layout" className={conversationLayoutClass} data-history={showHistory ? "open" : undefined}>
      {!workspaceLayout && <HistorySidebar history={history} open={showHistory} historyButtonRef={historyButtonRef}
        onClose={() => setShowHistory(false)} onNew={start} />}
      <section data-chat-part="main" className={mainClass}>
        <h1 className="sr-only">Chat</h1>
        <ChatToolbar
          busy={busy}
          controls={controls}
          historyOpen={showHistory}
          historyButtonRef={historyButtonRef}
          onHistory={() => setShowHistory(!showHistory)}
          onNew={start}
          separateHistory={workspaceLayout === undefined}
          surface={surface}
        />
        <ChatTranscript key={activeSample ? `sample:${sample}` : `thread:${current?.id ?? ""}`}
          hasMessages={messages.length > 0} notices={consumer ? notices : controls.chat ? controls.notices : null}
          results={composer?.results} error={error} privacy={<ChatPrivacyNote historyOn={historyOn} signedIn={signedIn} surface={surface} />}>
          {messages.length ? <MessageList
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
              surface={surface}
            /> : (
            <MessageScrollerItem messageId="welcome">
              <ChatWelcome consumer={consumer} mode={composer?.mode} onPrompt={setText} ready={ready} select={controls.select} onSample={(index) => {
                setSample(index);
                setError("");
                setEditIndex(null);
              }} />
            </MessageScrollerItem>
          )}
        </ChatTranscript>
        <div role="status" className="sr-only">{announcement}</div>
        <ComposerPanel
          abortRef={abortRef}
          busy={busy}
          composerRef={composerRef}
          composer={composer}
          editing={editIndex !== null}
          modelPicker={composer && composer.mode !== "Text" ? composer.modelSelector : (
            <PlaygroundRoute model={model} provider={selection.provider} fallbacks={selection.fallbacks}
              availableProviders={[...providerIds]} disabled={busy}
              onChange={(nextModel, nextProvider, nextFallbacks) => {
                if (nextModel !== model) void chat.send({ type: "pickModel", model: nextModel });
                rememberSelection({ provider: nextProvider, fallbacks: nextFallbacks, receipt: selection.receipt });
                setError("");
              }} />
          )}
          onCancelEdit={() => setEditIndex(null)}
          onSubmit={(event) => void sendMessage(event)}
          onText={setText}
          ready={ready}
          routeReady={routeReady}
          text={text}
        >
          {ready && !consumer && (
            <Label data-chat-part="receipt-opt-in" className={cn(chatControlClass, "flex w-fit items-center gap-1.5 px-1 text-sm font-normal text-muted-foreground")}>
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
  return workspaceLayout
    ? workspaceLayout(content, (onNavigate) => <HistoryContents {...history} onNavigate={onNavigate} />)
    : content;
}

function SignedChat({ login, ...props }: ChatPlaygroundProps & { login: PrivateChatSession }) {
  const { state, send } = useMachine(login.runtime);
  const view: ChatView = { state, send: async (event) => Exit.isSuccess(await send(event)) };
  return <ChatPlayground local={{ login, view }} {...props} />;
}

export type ChatSectionProps = { notices?: ReactNode; composer?: ChatComposer | null; surface?: ChatSurface; workspaceLayout?: ChatLayout; className?: string };

/**
 * @design packages/design-system/design.md#layout-and-effects
 */
export function ChatSection({ notices, composer, surface = "developer", workspaceLayout, className }: ChatSectionProps) {
  const { privateChat, revalidating } = useSession();
  const workspace = { notices, surface, composer: composer ?? undefined, workspaceLayout: surface === "consumer" ? workspaceLayout : undefined };
  const chat = privateChat ? <SignedChat login={privateChat} {...workspace} />
    : <ChatPlayground {...workspace} />;
  if (surface === "consumer") {
    return (
      <div className={cn(consolePlaygroundClass, "flex min-h-0 min-w-0 flex-1 flex-col", className)} data-console-playground="" hidden={revalidating}>
        <div key={privateChat?.key} data-playground-chat="" className="flex min-h-0 min-w-0 flex-1 flex-col">
          {chat}
        </div>
      </div>
    );
  }
  return (
    <div className={cn(consolePlaygroundClass, className)} data-console-playground="" hidden={revalidating}>
      <Playground key={privateChat?.key} signedIn={privateChat !== undefined} notices={notices}>
        {chat}
      </Playground>
    </div>
  );
}
