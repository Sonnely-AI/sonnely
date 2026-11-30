// spec/app/admin/crm.md, "Story: Review customers"
import { Card } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import { useCallback, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useSession } from "../../../../session.ts";
import { shorten } from "../lib/models.ts";
import { request, type Customer, type Ticket, type Trace } from "../wallet.tsx";

export type { Customer, CustomerDetail, OperatorOption, Task, Thread, Ticket, Trace } from "../wallet.tsx";

export type CrmView = "customers" | "support" | "traces";
export type CrmPage = {
  page: (Customer | Ticket | Trace)[];
  isDone: boolean;
  continueCursor: string;
};
export type Segment = { id: string; name: string; definition: string };

export const localTime = (date: number) => new Date(date).toLocaleString();
export const ticketStates = { open: "Open", in_progress: "In progress", resolved: "Resolved" } as const;
export const traceStates = {
  pending: "Pending",
  complete: "Completed",
  failed: "Failed",
  unreported: "Unreported",
} as const;
export const outcomes: Record<string, string> = {
  complete: "Completed",
  upstream_http: "Provider HTTP error",
  upstream_transport: "Provider transport error",
  invalid_usage: "Invalid provider response",
  stream_incomplete: "Stream ended without terminal usage",
  phala_unavailable: "Phala receipt unavailable",
  phala_payload_mismatch: "Phala receipt payload mismatch",
  phala_route_mismatch: "Phala serving route mismatch",
};

type CrmRead<T> = { route: string; revision: number; data?: T; error?: string; readAt?: number };

function crmReadStore<T>(route: string) {
  let snapshot: CrmRead<T> | undefined;
  return {
    read: () => snapshot,
    subscribe(revision: number, notify: () => void) {
      let active = true;
      const publish = (next: CrmRead<T>) => {
        if (!active) return;
        snapshot = next;
        notify();
      };
      void request<T>(route).then(
        (data) => publish({ route, revision, data, readAt: Date.now() }),
        (error: unknown) => publish({ route, revision, error: error instanceof Error ? error.message : "CRM read failed" }),
      );
      return () => {
        active = false;
      };
    },
  };
}

export function useCrm<T>(route: string, revision: number) {
  const { state: session } = useSession();
  const digest = session?.tag === "SignedIn" ? session.sessions?.find((login) => login.current)?.digest : undefined;
  const store = useMemo(() => digest && route ? crmReadStore<T>(route) : undefined, [digest, route]);
  const subscribe = useCallback((notify: () => void) => store?.subscribe(revision, notify) ?? (() => {}), [store, revision]);
  const read = useCallback(() => store?.read(), [store]);
  return useSyncExternalStore(subscribe, read, read);
}

export function Identity({
  customer,
}: {
  customer: { name: string; username?: string; wallet: string };
}) {
  return (
    <span className="grid min-w-0 gap-0.5 [overflow-wrap:anywhere]">
      <strong>
        {customer.name || (customer.username ? "@" + customer.username : shorten(customer.wallet))}
      </strong>
      <span className="text-sm text-muted-foreground">
        {customer.name && customer.username ? "@" + customer.username + " · " : ""}
        {shorten(customer.wallet)}
      </span>
    </span>
  );
}

export function CrmSection({
  title,
  children,
  open = true,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <Card asChild className="group grid min-w-0 gap-3 p-4">
      <details open={open}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
          <h2 className="m-0">{title}</h2>
          <ChevronDown size={14} className="shrink-0 text-muted-foreground group-open:rotate-180" aria-hidden />
        </summary>
        {children}
      </details>
    </Card>
  );
}
