// spec/app/nav.md, "Story: Move around"
import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
import { copyText } from "../../clipboard.vibe";
import { Effect } from "effect";
import { useCallback, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  Cpu,
  CreditCard,
  Files,
  History,
  KeyRound,
  LifeBuoy,
  Link2,
  List,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  SunMoon,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button, Input } from "@repo/ui";
import { scheduleAfter } from "../../schedule.vibe";

export const consolePageIcons = {
  chat: MessageSquare,
  models: Cpu,
  keys: KeyRound,
  usage: Activity,
  logs: List,
  batch: Files,
  billing: Wallet,
  teams: Users,
  referrals: Users,
  support: LifeBuoy,
  admin: ShieldCheck,
  settings: Settings,
};

const recentKey = "sonnely.palette.recent";
type Recent = { title: string; path: string };
export type ConsolePage = Recent & { id: keyof typeof consolePageIcons };
type Command = { kind: "navigate"; path: string } | { kind: "theme" } | { kind: "copy" };
type CommandAction = { title: string; Icon: LucideIcon; done?: boolean; command: Command };
type CommandMenuProps = {
  open: boolean;
  onClose: () => void;
  pages: readonly ConsolePage[];
  onToggleTheme?: () => void;
  inviteUrl?: string;
};

function isRecent(item: unknown): item is Recent {
  if (typeof item !== "object" || item === null) return false;
  const candidate = item as Record<"title" | "path", unknown>;
  return typeof candidate.title === "string" && typeof candidate.path === "string";
}

function readRecents(): Recent[] {
  try {
    const saved: unknown = JSON.parse(readDeviceValue(recentKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter(isRecent).slice(0, 5) : [];
  } catch {
    return [];
  }
}

function writeRecents(next: Recent[]) {
  try {
    writeDeviceValue(recentKey, JSON.stringify(next));
  } catch {
    return;
  }
}

function CommandGroup({ label, items, onRun }: { label: string; items: CommandAction[]; onRun: (command: Command, host: HTMLDialogElement) => void }) {
  return (
    <div className="mt-2 border-t border-border pt-2 first:mt-0 first:border-t-0 first:pt-0" role="group" aria-label={label}>
      <p className="px-3 pt-1 pb-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      {items.map(({ title, Icon, done, command }) => (
        <Button
          variant="ghost"
          key={command.kind === "navigate" ? command.path : command.kind}
          className="h-11 w-full justify-start gap-3 rounded-md px-3 font-normal"
          onClick={(event) => {
            const host = event.currentTarget.closest("dialog");
            if (host) onRun(command, host);
          }}
        >
          {done ? <Check size={17} aria-hidden /> : <Icon size={17} aria-hidden />}
          <span className="flex-1 text-left">{done ? "Copied" : title}</span>
          <ArrowRight size={15} aria-hidden className="text-muted-foreground" />
        </Button>
      ))}
    </div>
  );
}

export function CommandMenu({ open, ...props }: CommandMenuProps) {
  return open ? <OpenCommandMenu {...props} /> : null;
}

function OpenCommandMenu({ onClose, pages, onToggleTheme, inviteUrl }: Omit<CommandMenuProps, "open">) {
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const copyInFlightRef = useRef(false);
  const cancelDismissalRef = useRef<() => void>(undefined);
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);
  const [recents, setRecents] = useState<Recent[]>(readRecents);
  const workspacePages = pages.map(({ id, title, path }) => ({ title, path, Icon: consolePageIcons[id] }));
  const destinations = [...workspacePages, { title: "Documentation", path: "/docs", Icon: BookOpen }];
  const trimmed = query.trim().toLowerCase();
  const match = (title: string) => title.toLowerCase().includes(trimmed);
  const pageItems = workspacePages.filter(({ title }) => match(title));
  const recentItems = trimmed ? [] : recents;
  const titleFor = (path: string) => destinations.find((item) => item.path === path)?.title ?? path;

  const mountDialog = useCallback((element: HTMLDialogElement | null) => {
    if (!element) return;
    element.showModal();
    inputRef.current?.focus();
    return () => {
      cancelDismissalRef.current?.();
      cancelDismissalRef.current = undefined;
      if (element.open) element.close();
    };
  }, []);

  function go(path: string, host: HTMLDialogElement) {
    const next = [{ title: titleFor(path), path }, ...recents.filter((item) => item.path !== path)].slice(0, 5);
    setRecents(next);
    writeRecents(next);
    host.close();
    window.location.assign(path);
  }

  async function copyInvite(host: HTMLDialogElement) {
    if (!inviteUrl || copyInFlightRef.current) return;
    copyInFlightRef.current = true;
    try {
      await Effect.runPromise(copyText(inviteUrl));
      if (!host.isConnected || !host.open) return;
      setCopied(true);
      cancelDismissalRef.current = scheduleAfter(900, () => {
        if (host.isConnected && host.open) host.close();
      });
    } catch {
      copyInFlightRef.current = false;
    }
  }

  function run(command: Command, host: HTMLDialogElement) {
    switch (command.kind) {
      case "navigate":
        go(command.path, host);
        break;
      case "theme":
        onToggleTheme?.();
        host.close();
        break;
      case "copy":
        void copyInvite(host);
        break;
    }
  }

  const actions: CommandAction[] = [
    ...[
      { title: "New conversation", path: "/console", Icon: MessageSquare },
      { title: "Create API key", path: "/console/keys", Icon: KeyRound },
      { title: "Buy credits", path: "/console/billing", Icon: CreditCard },
      { title: "View usage", path: "/console/usage", Icon: Activity },
      { title: "Documentation", path: "/docs", Icon: BookOpen },
    ].map((action) => ({ title: action.title, Icon: action.Icon, command: { kind: "navigate" as const, path: action.path } })),
    ...(onToggleTheme ? [{ title: "Toggle theme", Icon: SunMoon, command: { kind: "theme" as const } }] : []),
    ...(inviteUrl ? [{ title: "Copy invite link", Icon: Link2, done: copied, command: { kind: "copy" as const } }] : []),
  ];
  const actionItems = actions.filter(({ title }) => match(title));
  const choices = [
    ...recentItems.map((item) => ({ kind: "navigate" as const, path: item.path })),
    ...pageItems.map((item) => ({ kind: "navigate" as const, path: item.path })),
    ...actionItems.map((item) => item.command),
  ];


  return (
    <dialog
      ref={mountDialog}
      data-command-menu=""
      className="m-auto w-[min(495px,calc(100vw_-_28px))] rounded-xl border border-border bg-popover p-2.5 text-popover-foreground shadow-lg backdrop:bg-console-dialog-scrim/67 motion-safe:open:animate-surface-enter"
      aria-label="Quick navigation"
      onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
          if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) event.currentTarget.close();
        }
      }}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          event.stopPropagation();
          event.currentTarget.close();
          return;
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const buttons = Array.from(resultsRef.current?.querySelectorAll("button") ?? []);
        if (buttons.length === 0) return;
        event.preventDefault();
        const index = buttons.findIndex((button) => button === document.activeElement);
        const next = event.key === "ArrowDown" ? index + 1 : index - 1;
        if (next < 0 || next >= buttons.length) inputRef.current?.focus();
        else buttons[next]?.focus();
      }}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-border px-3 pt-1.5 pb-3 text-muted-foreground transition-colors focus-within:border-ring focus-within:text-foreground">
        <Search size={20} aria-hidden />
        <Input
          ref={inputRef}
          type="search"
          aria-label="Find a workspace page"
          placeholder="Go to page…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-auto border-0 bg-transparent px-0 shadow-none focus-visible:border-transparent focus-visible:ring-0"
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              const host = event.currentTarget.closest("dialog");
              const command = choices[0];
              if (host && command) run(command, host);
            }
          }}
        />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Close"
          className="size-8 text-muted-foreground hover:text-foreground"
          onClick={(event) => event.currentTarget.closest("dialog")?.close()}
        >
          <X size={17} />
        </Button>
      </div>
      <div ref={resultsRef} className="max-h-[min(52dvh,400px)] overflow-y-auto pt-2">
        {!!recentItems.length && (
          <CommandGroup label="Recent" onRun={run} items={recentItems.map(({ title, path }) => ({
            title,
            Icon: destinations.find((item) => item.path === path)?.Icon ?? History,
            command: { kind: "navigate", path },
          }))} />
        )}
        {!!pageItems.length && (
          <CommandGroup label="Pages" onRun={run} items={pageItems.map(({ title, path, Icon }) => ({
            title, Icon, command: { kind: "navigate", path },
          }))} />
        )}
        {!!actionItems.length && <CommandGroup label="Actions" onRun={run} items={actionItems} />}
        {!choices.length && (
          <p className="p-3 text-sm text-muted-foreground" role="status">
            No matching pages or actions.
          </p>
        )}
      </div>
    </dialog>
  );
}
