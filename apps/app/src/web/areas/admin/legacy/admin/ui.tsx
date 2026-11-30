import { SearchX } from "lucide-react";
import {
  EmptyState as UiEmptyState,
  Skeleton as UiSkeleton,
  Spinner as UiSpinner,
  cn,
} from "@repo/ui";
import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { scheduleRetry } from "../../../../retry-delay.vibe";

const pillTones = {
  ok: "border-ok/40 text-ok",
  warn: "border-warn/40 text-warn",
  error: "border-destructive/40 text-destructive",
  info: "border-info/40 text-info",
  muted: "border-border text-muted-foreground",
};

export function Pill({
  tone = "muted",
  children,
}: {
  tone?: keyof typeof pillTones;
  children: ReactNode;
}) {
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-xs", pillTones[tone])}>
      {children}
    </span>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <UiEmptyState
      title={title}
      icon={<SearchX size={20} />}
      className="gap-1.5 px-4 py-[34px]"
    >
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      {action}
    </UiEmptyState>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  const slots = Array.from({ length: rows }, (_, number) => "placeholder-" + number);
  return (
    <div className="grid gap-2 py-2.5" aria-hidden="true">
      {slots.map((slot) => <UiSkeleton key={slot} className="h-[34px]" />)}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <p className="flex items-center gap-2 py-2.5 text-muted-foreground" role="status">
      <UiSpinner aria-hidden="true" /> {label}
    </p>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div data-admin-toolbar className="flex min-w-0 flex-wrap items-center gap-x-[9px] gap-y-2 *:min-w-0 [&>input]:w-auto [&>input]:max-w-full [&>select]:w-auto [&>select]:max-w-full">
      {children}
    </div>
  );
}

function pollingSnapshot() {
  let clock = { revision: 0, at: 0 };

  return {
    read: () => clock,
    subscribe(ms: number, notify: () => void) {
      let cancel = scheduleRetry(ms, tick);

      function tick() {
        cancel = scheduleRetry(ms, tick);
        clock = { revision: clock.revision + 1, at: Date.now() };
        notify();
      }

      return () => cancel();
    },
  };
}

export function usePollingSnapshot(ms: number, enabled = true) {
  const [snapshot] = useState(pollingSnapshot);
  const subscribe = useCallback(
    (notify: () => void) => enabled ? snapshot.subscribe(ms, notify) : () => {},
    [enabled, ms, snapshot],
  );
  return useSyncExternalStore(subscribe, snapshot.read, snapshot.read);
}

export function usePolling(ms: number, enabled = true) {
  return usePollingSnapshot(ms, enabled).revision;
}
