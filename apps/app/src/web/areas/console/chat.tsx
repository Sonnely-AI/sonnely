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

const conversationHistoryClass = cn(cn("[padding:19px_13px]", "bg-card/58"), ([
  "[[data-console-playground]_&]:[border-right:1px_solid_var(--border)] [[data-console-playground]_&]:bg-transparent",
  "[[data-console-playground]_&_strong]:text-[13px]",
  "[[data-console-playground]_&_input]:[margin:16px_0_10px] [[data-console-playground]_&_input]:text-[13px]",
  "[[data-console-playground]_&_>_span]:text-[12px] [[data-console-playground]_&_>_span]:mt-2",
  "[[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout']_&]:hidden",
  "[[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:block [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:absolute [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:z-4 [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:[inset-block-start:.625rem] [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:[inset-inline-end:.625rem] [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:[inline-size:min(19rem,_calc(100%_-_1.25rem))] [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:[max-block-size:min(28rem,_65vh)] [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:overflow-auto [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:border [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:border-border [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:rounded-md [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:bg-card [[data-console-playground]_[data-playground-canvas]_[data-chat-part='layout'][data-history='open']_&]:shadow-sm",
].join(" ")));

const threadItemClass = cn("my-1.5 grid grid-cols-[minmax(0,1fr)_auto] gap-1", ([
  "[[data-console-playground]_&]:grid [[data-console-playground]_&]:grid-cols-[minmax(0,_1fr)_28px] [[data-console-playground]_&]:gap-1 [[data-console-playground]_&]:[margin:5px_0]",
  "[[data-console-playground]_&_>_button:first-of-type]:border-0 [[data-console-playground]_&_>_button:first-of-type]:bg-transparent [[data-console-playground]_&_>_button:first-of-type]:[text-overflow:ellipsis] [[data-console-playground]_&_>_button:first-of-type]:overflow-hidden [[data-console-playground]_&_>_button:first-of-type]:whitespace-nowrap [[data-console-playground]_&_>_button:first-of-type]:text-left [[data-console-playground]_&_>_button:first-of-type]:p-[5px] [[data-console-playground]_&_>_button:first-of-type]:text-[13px] [[data-console-playground]_&_>_button:first-of-type]:rounded-compact",
  "[[data-console-playground]_&_>_button[aria-current='true']]:bg-secondary",
  "[[data-console-playground]_&_>_button:last-of-type]:w-7 [[data-console-playground]_&_>_button:last-of-type]:h-7",
  "[[data-console-playground]_[data-playground-canvas]_&_button:first-child_time]:block [[data-console-playground]_[data-playground-canvas]_&_button:first-child_time]:[margin-block-start:.15rem] [[data-console-playground]_[data-playground-canvas]_&_button:first-child_time]:text-muted-foreground [[data-console-playground]_[data-playground-canvas]_&_button:first-child_time]:text-[.75rem]",
].join(" ")));

const controlsClass = cn("flex flex-1 items-center flex-wrap gap-2 [min-inline-size:0]", ([
  "[[data-console-playground]_&_button]:[min-block-size:2.75rem]",
  "[@media(width<=700px)]:[[data-console-playground]_&]:grid [@media(width<=700px)]:[[data-console-playground]_&]:grid-cols-[minmax(0,_1fr)_auto]",
].join(" ")));

const toolsClass = cn("flex justify-end ms-auto flex-wrap", ([
  "[[data-console-playground]_&]:gap-2",
  "[[data-console-playground]_[data-chat-part='controls']_&]:[gap:.375rem]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&]:[margin-inline-start:0]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&]:flex-nowrap",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&_button]:[inline-size:2.75rem] [@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&_button]:[padding-inline:0]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&_button_span]:hidden",
].join(" ")));

const messageStampClass = cn("text-xs text-muted-foreground", ([
  "[[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[0.72rem]",
  "[[data-console-playground]_&:empty]:hidden",
].join(" ")));

const conversationMessageClass = cn("[padding:14px_18px] max-w-[94%] [overflow-wrap:anywhere] whitespace-pre-wrap", ([
  "[[data-console-playground]_&]:border [[data-console-playground]_&]:border-border [[data-console-playground]_&]:rounded-md",
  "[[data-console-playground]_[data-chat-part='message']&[data-chat-role='user']]:[justify-self:end] [[data-console-playground]_[data-chat-part='message']&[data-chat-role='user']]:bg-secondary [[data-console-playground]_[data-chat-part='message']&[data-chat-role='user']]:[min-width:min(250px,_100%)]",
  "[[data-console-playground]_[data-chat-part='message']&[data-chat-role='assistant']]:bg-card [[data-console-playground]_[data-chat-part='message']&[data-chat-role='assistant']]:[justify-self:start]",
  "[[data-console-playground]_&_>_div:first-child]:text-[11px] [[data-console-playground]_&_>_div:first-child]:text-muted-foreground [[data-console-playground]_&_>_div:first-child]:mb-[7px]",
].join(" ")));

const markdownClass = ([
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])]:text-[1rem] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])]:leading-[1.65] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_:is(pre,_table)]:[max-inline-size:100%] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_:is(pre,_table)]:overflow-auto",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block']]:max-w-full [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block']]:border-border [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block']]:bg-card",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-header']]:[border-bottom:1px_solid_var(--border)] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-header']]:[padding-inline:10px] [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-header']]:text-muted-foreground",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']]:border-border [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']]:bg-background [[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']]:[scrollbar-width:thin]",
  "[[data-console-playground]_&:is([data-playground-markdown],[data-chat-part='markdown'])_[data-streamdown='code-block-body']_pre]:bg-transparent",
].join(" "));

const streamStateClass = cn("flex items-center gap-2", ([
  "[[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[.8125rem]",
  "[[data-console-playground]_&_span]:[inline-size:.5rem] [[data-console-playground]_&_span]:[block-size:.5rem] [[data-console-playground]_&_span]:rounded-full [[data-console-playground]_&_span]:bg-ring",
].join(" ")));

const historySaveClass = cn("underline underline-offset-4", ([
  "[[data-console-playground]_&]:[padding:0_3px] [[data-console-playground]_&]:border-0 [[data-console-playground]_&]:min-h-6.5 [[data-console-playground]_&]:bg-transparent [[data-console-playground]_&]:text-ring [[data-console-playground]_&]:underline [[data-console-playground]_&]:[text-underline-offset:3px]",
  "[[data-console-playground]_&:not(:disabled)]:cursor-pointer",
  "[@media(width<=720px)]:[[data-console-playground]_&]:min-h-11",
].join(" ")));

const conversationComposerClass = cn(cn("m-0 p-0", "[&:is([data-chat-part='composer'],_[data-admin-access],_[data-wallet-pop])]:shadow-none"), ([
  "[[data-console-playground]_&_textarea]:block [[data-console-playground]_&_textarea]:bg-transparent [[data-console-playground]_&_textarea]:border-0 [[data-console-playground]_&_textarea]:[outline:none] [[data-console-playground]_&_textarea]:min-h-24 [[data-console-playground]_&_textarea]:max-h-60 [[data-console-playground]_&_textarea]:[padding:16px_17px_9px] [[data-console-playground]_&_textarea]:text-[1rem]",
  "[[data-console-playground]_&_textarea:focus-visible]:[outline:none] [[data-console-playground]_&_textarea:focus-visible]:shadow-none",
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&_textarea]:[min-block-size:3rem] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&_textarea]:[block-size:clamp(3rem,_11dvh,_6rem)] [@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&_textarea]:[max-block-size:22dvh]",
].join(" ")));

const composerControlsClass = cn("flex items-center justify-between gap-2 p-2", ([
  "[[data-console-playground]_&]:[border-top:1px_solid_var(--border)] [[data-console-playground]_&]:bg-card/60 [[data-console-playground]_&]:[border-radius:0_0_var(--radius-lg)_var(--radius-lg)]",
  "[[data-console-playground]_[data-playground-canvas]_&]:justify-end [[data-console-playground]_[data-playground-canvas]_&]:[border-block-start:0] [[data-console-playground]_[data-playground-canvas]_&]:bg-transparent",
].join(" ")));

const startersClass = cn("mt-5 grid gap-2", ([
  "[[data-console-playground]_&]:grid [[data-console-playground]_&]:gap-[9px] [[data-console-playground]_&]:mt-5.5",
  "[[data-console-playground]_&_h2]:text-muted-foreground [[data-console-playground]_&_h2]:text-[0.78rem] [[data-console-playground]_&_h2]:font-[590]",
].join(" ")));

const promptsClass = cn("grid w-full gap-2 sm:grid-cols-3", ([
  "[[data-console-playground]_&]:flex [[data-console-playground]_&]:items-center [[data-console-playground]_&]:justify-center [[data-console-playground]_&]:flex-wrap [[data-console-playground]_&]:gap-[7px] [[data-console-playground]_&]:mt-[21px]",
  "[[data-console-playground]_[data-chat-part='starters']_&]:w-full [[data-console-playground]_[data-chat-part='starters']_&]:m-0 [[data-console-playground]_[data-chat-part='starters']_&]:gap-2 [[data-console-playground]_[data-chat-part='starters']_&]:grid [[data-console-playground]_[data-chat-part='starters']_&]:grid-cols-[repeat(3,_minmax(0,_1fr))]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='starters']_&]:grid-cols-[minmax(0,_1fr)]",
].join(" ")));

const promptClass = cn("h-auto min-h-11 justify-start gap-2 rounded-md px-2.5 py-2 text-left", ([
  "[[data-console-playground]_&]:border [[data-console-playground]_&]:border-border [[data-console-playground]_&]:bg-card [[data-console-playground]_&]:min-h-[37px] [[data-console-playground]_&]:[padding-block:6px]",
  "[[data-console-playground]_&:hover]:bg-secondary",
  "[[data-console-playground]_[data-chat-part='starters']_&]:min-h-11 [[data-console-playground]_[data-chat-part='starters']_&]:gap-2 [[data-console-playground]_[data-chat-part='starters']_&]:[padding:8px_10px] [[data-console-playground]_[data-chat-part='starters']_&]:rounded-control",
  "[[data-console-playground]_[data-chat-part='starters']_&:hover]:bg-secondary",
].join(" ")));

const workloadShortcutsClass = cn("mt-4 flex flex-wrap gap-2", ([
  "[[data-console-playground]_&]:flex [[data-console-playground]_&]:flex-wrap [[data-console-playground]_&]:[gap:.5rem] [[data-console-playground]_&]:[margin-block:1.125rem_0]",
  "[[data-console-playground]_&_button]:[min-block-size:2.75rem] [[data-console-playground]_&_button]:[padding-inline:.875rem] [[data-console-playground]_&_button]:rounded-pill",
  "[[data-console-playground]_&_svg]:text-ring",
].join(" ")));

const noteClass = cn("mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground", ([
  "[[data-console-playground]_&]:mt-[13px] [[data-console-playground]_&]:text-center [[data-console-playground]_&]:flex [[data-console-playground]_&]:gap-1.5 [[data-console-playground]_&]:justify-center [[data-console-playground]_&]:items-center [[data-console-playground]_&]:text-[12px] [[data-console-playground]_&]:text-muted-foreground",
  "[[data-console-playground]_[data-console-part='console']_&]:justify-start [[data-console-playground]_[data-console-part='console']_&]:flex-wrap [[data-console-playground]_[data-console-part='console']_&]:[margin:9px_3px_0] [[data-console-playground]_[data-console-part='console']_&]:[text-align:start]",
  "[[data-console-playground]_&_svg]:[flex:none]",
].join(" ")));

const mainClass = cn("flex min-h-0 flex-1 flex-col", ([
  "[[data-console-playground]_&]:[width:min(860px,_100%)] [[data-console-playground]_&]:[margin:auto] [[data-console-playground]_&]:[padding:24px_34px_28px]",
  "[[data-console-playground]_[data-console-part='console']_&]:[width:min(900px,_100%)] [[data-console-playground]_[data-console-part='console']_&]:[margin:0_auto] [[data-console-playground]_[data-console-part='console']_&]:[padding:18px_clamp(14px,_3vw,_36px)_26px]",
  "[@media(width<=720px)]:[[data-console-playground]_[data-console-part='console']_&]:[padding:12px_10px_22px]",
  "[[data-console-playground]_[data-playground-canvas]_&]:[min-block-size:0]",
  "[[data-console-playground]_[data-playground-canvas]_&]:[width:min(53rem,_100%)] [[data-console-playground]_[data-playground-canvas]_&]:[margin-inline:auto] [[data-console-playground]_[data-playground-canvas]_&]:[padding:clamp(2.25rem,_6vh,_4rem)_clamp(1rem,_4vw,_2rem)_1.5rem]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-playground-canvas]_&]:[padding-block-start:1.625rem]",
  "[@media(height<=42rem),_(width<=720px)_and_(height<=48rem)]:[[data-console-playground]_[data-playground-chat]_&]:[padding-block:.625rem]",
].join(" ")));

const welcomeClass = cn("mb-5", ([
  "[[data-console-playground]_[data-console-part='console']_&]:[margin:clamp(35px,_11svh,_115px)_0_20px] [[data-console-playground]_[data-console-part='console']_&]:p-0 [[data-console-playground]_[data-console-part='console']_&]:[text-align:start]",
  "[[data-console-playground]_&_h2]:mb-[5px] [[data-console-playground]_&_h2]:text-[clamp(25px,_4.2vw,_43px)] [[data-console-playground]_&_h2]:font-[620] [[data-console-playground]_&_h2]:tracking-[-0.052em] [[data-console-playground]_&_h2]:leading-[1.1]",
  "[@media(width<=720px)]:[[data-console-playground]_[data-console-part='console']_&]:[margin:clamp(26px,_6svh,_50px)_0_15px]",
  "[[data-console-playground]_[data-playground-canvas]_&]:[margin:clamp(1rem,_9vh,_5rem)_0_1.25rem]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-playground-canvas]_&]:[margin-block-start:1rem]",
  "[[data-console-playground]_[data-playground-canvas]_&_h2]:font-[560] [[data-console-playground]_[data-playground-canvas]_&_h2]:text-[clamp(1.75rem,_4vw,_3rem)] [[data-console-playground]_[data-playground-canvas]_&_h2]:tracking-[-.045em]",
].join(" ")));

const receiptOptInClass = cn("me-auto min-h-8 text-xs font-normal text-muted-foreground", ([
  "[[data-console-playground]_&]:flex [[data-console-playground]_&]:items-center [[data-console-playground]_&]:gap-2 [[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[0.8rem] [[data-console-playground]_&]:min-h-8 [[data-console-playground]_&]:[width:fit-content]",
  "[[data-console-playground]_&_input]:[flex:none] [[data-console-playground]_&_input]:min-h-0 [[data-console-playground]_&_input]:w-4 [[data-console-playground]_&_input]:h-4 [[data-console-playground]_&_input]:p-0 [[data-console-playground]_&_input]:[accent-color:var(--ring)]",
].join(" ")));

const consolePlaygroundClass = ([
  "text-foreground bg-background font-sans text-[15px] leading-[1.5]",
  "[&_h1]:m-0",
  "[&_h2]:m-0",
  "[&_h3]:m-0",
  "[&_p]:m-0",
  "[&_dl]:m-0",
  "[&_dd]:m-0",
  "[&_pre]:m-0",
  "[&_h1]:leading-[1.12] [&_h1]:font-[570] [&_h1]:tracking-[-0.035em]",
  "[&_h2]:leading-[1.12] [&_h2]:font-[570] [&_h2]:tracking-[-0.035em]",
  "[&_h3]:leading-[1.12] [&_h3]:font-[570] [&_h3]:tracking-[-0.035em]",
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
      data-chat-part="sessions" className={conversationHistoryClass}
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
              <div data-chat-part="thread-item" className={threadItemClass} key={thread.id}>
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
      <a data-chat-link className={cn("mt-7 inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline", "[[data-console-playground]_[data-chat-part='sessions']_&]:mt-7")} href="/console/keys">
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
    <div data-chat-part="controls" className={controlsClass}>
      <PlaygroundRoute
        model={model}
        provider={provider}
        fallbacks={fallbacks}
        availableProviders={[...providerIds]}
        disabled={busy}
        onChange={onRoute}
      />
      <div data-chat-part="tools" className={toolsClass}>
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
    <div data-chat-part="message-footer" className={cn("mt-2.5 flex items-center justify-between gap-2.5", "[[data-console-playground]_[data-console-part='console']_&]:flex [[data-console-playground]_[data-console-part='console']_&]:items-center [[data-console-playground]_[data-console-part='console']_&]:justify-between [[data-console-playground]_[data-console-part='console']_&]:gap-2.5 [[data-console-playground]_[data-console-part='console']_&]:mt-2.5")}>
      <span data-chat-part="message-stamp" className={messageStampClass}>
        {stopped && isLast ? "Stopped · " : ""}
        {providerName}
      </span>
      <span data-chat-part="message-actions" className={cn("ms-auto flex items-center gap-1", "[[data-console-playground]_&]:flex [[data-console-playground]_&]:items-center [[data-console-playground]_&]:gap-1 [[data-console-playground]_&]:[margin-inline-start:auto]")}>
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
      {activeSample && <p data-chat-part="sample-note" className={cn("mb-2.5", "[[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[0.78rem] [[data-console-playground]_&]:font-[590]")}>Sample transcript</p>}
      {keyedMessages(messages).map(({ key, message }, index) => (
        <article data-chat-part="message" className={conversationMessageClass} data-chat-role={message.role.toLowerCase()} key={key}>
          <div className="mb-1.5 font-mono text-xs text-muted-foreground">
            {message.role === "User" ? "You" : activeSample ? "Sonnely sample" : nameOf(message.model || fallbackModel)}
          </div>
          {message.role === "Assistant" ? (
            <div className={markdownClass} data-chat-part="markdown">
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
        <p data-chat-part="stream-state" className={streamStateClass} aria-hidden="true">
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
    <div data-chat-part="entry" className={cn(entryClass, ([
      "[[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry']):has([data-chat-part='composer']):focus-within]:[border-color:var(--field-focus-edge)] [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry']):has([data-chat-part='composer']):focus-within]:shadow-sm",
      "[[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:bg-card [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:border [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:border-border [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:rounded-xl [[data-console-playground]_&:is([data-playground-entry],[data-chat-part='entry'])]:shadow-sm",
    ].join(" ")))}>
      {editing && (
        <p data-chat-part="editing" className={cn("flex items-center justify-between gap-2.5 m-0 [padding:8px_14px]", "[[data-console-playground]_&]:[border-bottom:1px_solid_var(--border)] [[data-console-playground]_&]:text-muted-foreground [[data-console-playground]_&]:text-[0.78rem]")} role="status">
          <span>Editing an earlier message. Sending replaces it and anything after it.</span>
          <Button type="button" variant="ghost" size="sm" data-chat-part="history-save" className={historySaveClass} onClick={onCancelEdit}>
            Cancel
          </Button>
        </p>
      )}
      <form id="playground-message-form" data-chat-part="composer" className={conversationComposerClass} onSubmit={onSubmit}>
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
      <div data-chat-part="composer-controls" className={composerControlsClass}>
        {children}
        {busy ? (
          <Button
            variant="outline"
            type="button"
            data-chat-part="send"
            className={cn("min-h-11 px-3.5", "[[data-console-playground]_&]:[flex:none] [[data-console-playground]_&]:min-h-11 [[data-console-playground]_&]:[padding-inline:13px]")}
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
            className={cn("min-h-11 px-3.5", "[[data-console-playground]_&]:[flex:none] [[data-console-playground]_&]:min-h-11 [[data-console-playground]_&]:[padding-inline:13px]")}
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
    <section data-chat-part="starters" className={startersClass} aria-labelledby="playground-starters-title">
      <h2 id="playground-starters-title" className="text-xs font-medium text-muted-foreground">
        Try a sample
      </h2>
      <div data-chat-part="prompts" className={promptsClass}>
        {samples.map(({ prompt, title, icon: Icon }, index) => (
          <Button
            type="button"
            variant="outline"
            key={prompt}
            aria-description={prompt}
            data-chat-part="prompt"
            className={promptClass}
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
    <div data-chat-part="workload-shortcuts" className={workloadShortcutsClass} aria-label="Other inference tasks" role="group">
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
    <p data-chat-part="note" className={noteClass}>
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
    <div ref={noteModelHandoff} data-chat-part="layout" className={cn(conversationLayoutClass, "[[data-console-playground]_[data-playground-canvas]_&]:m-0 [[data-console-playground]_[data-playground-canvas]_&]:border-0 [[data-console-playground]_[data-playground-canvas]_&]:bg-transparent [[data-console-playground]_[data-playground-canvas]_&]:relative")} data-history={showHistory ? "open" : undefined}>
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
      <section data-chat-part="main" className={mainClass}>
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
            <div data-chat-part="welcome" className={welcomeClass}>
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
            <Label data-chat-part="receipt-opt-in" className={receiptOptInClass}>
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
    <div className={consolePlaygroundClass} data-console-playground="" hidden={revalidating}>
      <Playground key={privateChat?.key} signedIn={privateChat !== undefined}>
        {privateChat ? <SignedChat login={privateChat} /> : <ChatPlayground />}
      </Playground>
    </div>
  );
}
