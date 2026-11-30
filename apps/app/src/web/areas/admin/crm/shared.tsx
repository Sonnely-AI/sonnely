// spec/app/admin/crm.md, "Story: Review customers"
import { Card } from "@repo/ui";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { shorten } from "../../console/bits.tsx";

export type { Customer, CustomerDetail, OperatorOption, Task, Thread, Ticket, Trace } from "../api.ts";

export type CrmView = "customers" | "support" | "traces";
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
