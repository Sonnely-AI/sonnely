// spec/app/admin/crm.md, "Story: Review customers"
import { CopyButton } from "../../../../components/CopyButton.tsx";
import { Table, Select, Button, Checkbox, Input, cn } from "@repo/ui";
import type { FormEvent } from "react";
import { ChevronRight, Download } from "lucide-react";
import { creditBalance, creditDecimal } from "../../billing/shared.tsx";
import { EmptyState, Pill } from "../ui.tsx";
import { Identity, type Customer, type Segment } from "./shared.tsx";

export type CustomerSort = "recent" | "spend" | "balance";

const avatarTones = [
  "bg-primary/10 text-primary",
  "bg-ok/10 text-ok",
  "bg-warn/10 text-warn",
  "bg-info/10 text-info",
  "bg-accent text-accent-foreground",
];
const controlRowClass = "flex flex-wrap items-end gap-2";
const searchRowClass = "flex flex-wrap items-end gap-2";
const errorClass = "text-sm text-destructive";

export function customerAvatarTone(seed: string) {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return avatarTones[hash % avatarTones.length];
}

function initials(customer: Pick<Customer, "name" | "username" | "wallet">) {
  const source = (customer.name || customer.username || customer.wallet).trim();
  const words = source.split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : source.slice(0, 2)).toUpperCase();
}

function sortValue(value: string): CustomerSort {
  return value === "spend" || value === "balance" ? value : "recent";
}

export function CustomerFilters({
  flag,
  onFlagChange,
  funded,
  onFundingChange,
  activeOnly,
  onActiveChange,
  sort,
  onSortChange,
  segmentId,
  onSegmentChange,
  segments,
  flagOptions,
  onApplySegment,
  onDeleteView,
  onSaveView,
  segmentError,
  onResetPage,
}: {
  flag: string;
  onFlagChange: (flag: string) => void;
  funded: string;
  onFundingChange: (funded: string) => void;
  activeOnly: boolean;
  onActiveChange: (active: boolean) => void;
  sort: CustomerSort;
  onSortChange: (sort: CustomerSort) => void;
  segmentId: string;
  onSegmentChange: (id: string) => void;
  segments: { data?: Segment[] } | undefined;
  flagOptions: { data?: string[] } | undefined;
  onApplySegment: (segment: Segment) => void;
  onDeleteView: () => Promise<void>;
  onSaveView: (name: string) => Promise<boolean>;
  segmentError: string;
  onResetPage: () => void;
}) {
  async function submitSavedView(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const value = new FormData(form).get("view-name");
    const name = typeof value === "string" ? value.trim() : "";
    if (name && await onSaveView(name)) form.reset();
  }

  return (
    <>
      <Select
        aria-label="Flag filter"
        className="max-w-full px-2"
        value={flag}
        onChange={(event) => {
          onFlagChange(event.target.value);
          onResetPage();
        }}
      >
        <option value="">Any flag</option>
        {(flagOptions?.data ?? []).map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        {flag && !(flagOptions?.data ?? []).includes(flag) && <option value={flag}>{flag}</option>}
      </Select>
      <Select
        aria-label="Funding filter"
        className="max-w-full px-2"
        value={funded}
        onChange={(event) => {
          onFundingChange(event.target.value);
          onResetPage();
        }}
      >
        <option value="any">Any funding</option>
        <option value="funded">Funded</option>
        <option value="unfunded">Unfunded</option>
      </Select>
      <label className="inline-flex items-center gap-2 text-sm whitespace-nowrap text-muted-foreground">
        <Checkbox
          aria-label="Active 30d"
          checked={activeOnly}
          onCheckedChange={(checked) => {
            onActiveChange(checked === true);
            onResetPage();
          }}
        />
        Active 30d
      </label>
      <Select
        aria-label="Sort customers"
        className="max-w-full px-2"
        value={sort}
        onChange={(event) => {
          onSortChange(sortValue(event.target.value));
          onResetPage();
        }}
      >
        <option value="recent">Newest</option>
        <option value="spend">Top spenders</option>
        <option value="balance">Highest balance</option>
      </Select>
      <Select
        aria-label="Saved views"
        className="max-w-full px-2"
        value={segmentId}
        onChange={(event) => {
          const segment = segments?.data?.find((item) => item.id === event.target.value);
          if (segment) onApplySegment(segment);
          else onSegmentChange("");
        }}
      >
        <option value="">Saved views…</option>
        {(segments?.data ?? []).map((segment) => (
          <option key={segment.id} value={segment.id}>
            {segment.name}
          </option>
        ))}
      </Select>
      {segmentId && (
        <Button type="button" variant="outline" size="sm" onClick={() => void onDeleteView()}>
          Delete view
        </Button>
      )}
      <form className={searchRowClass} onSubmit={(event) => void submitSavedView(event)}>
        <div className="w-44 max-w-full">
          <Input
            name="view-name"
            type="text"
            maxLength={40}
            required
            placeholder="Name this view"
            aria-label="Name this view"
          />
        </div>
        <Button type="submit" variant="outline" size="sm">
          Save view
        </Button>
      </form>
      {segmentError && (
        <p role="alert" className={errorClass}>
          {segmentError}
        </p>
      )}
    </>
  );
}

export function SegmentChips({
  segments,
  segmentId,
  onSegmentChange,
  onApplySegment,
}: {
  segments: { data?: Segment[] } | undefined;
  segmentId: string;
  onSegmentChange: (id: string) => void;
  onApplySegment: (segment: Segment) => void;
}) {
  const items = segments?.data ?? [];
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Saved views">
      {items.map((segment) => {
        const selected = segment.id === segmentId;
        return (
          <Button variant="ghost" size="auto"
            key={segment.id}
            type="button"
            className={cn(
              "rounded-full border px-3 py-1 font-mono text-xs font-medium transition-colors",
              selected
                ? "border-primary/60 bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-muted-foreground hover:text-foreground",
            )}
            aria-pressed={selected}
            onClick={() => (selected ? onSegmentChange("") : onApplySegment(segment))}
          >
            {segment.name}
          </Button>
        );
      })}
    </div>
  );
}

export function BulkFlagBar({
  selectedCount,
  onClear,
  bulkFlag,
  onFlagChange,
  flagOptions,
  bulkBusy,
  bulkError,
  onFlagSelected,
}: {
  selectedCount: number;
  onClear: () => void;
  bulkFlag: string;
  onFlagChange: (flag: string) => void;
  flagOptions: { data?: string[] } | undefined;
  bulkBusy: boolean;
  bulkError: string;
  onFlagSelected: () => Promise<void>;
}) {
  return (
    <form
      className={controlRowClass}
      onSubmit={(event) => {
        event.preventDefault();
        void onFlagSelected();
      }}
    >
      <Pill>{selectedCount} selected</Pill>
      <div className="w-44">
        <Input
          type="text"
          list="crm-flag-list"
          value={bulkFlag}
          onChange={(event) => onFlagChange(event.target.value)}
          maxLength={24}
          required
          placeholder="flag-name"
          aria-label="Flag to apply"
        />
      </div>
      <datalist id="crm-flag-list">
        {(flagOptions?.data ?? []).map((option) => (
          <option key={option} value={option} />
        ))}
      </datalist>
      <Button type="submit" variant="outline" size="sm" disabled={bulkBusy}>
        {bulkBusy ? "Flagging…" : "Flag selected"}
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={() => onClear()}>
        Clear
      </Button>
      {bulkError && (
        <p role="alert" className={errorClass}>
          {bulkError}
        </p>
      )}
    </form>
  );
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

type CustomerExportRow = Pick<Customer, "wallet" | "username" | "flags" | "balance" | "joined" | "funded" | "active">;

function exportCsv(rows: readonly CustomerExportRow[]) {
  const lines = rows.map((row) =>
    [
      row.wallet,
      row.username ?? "",
      row.flags.join("|"),
      creditDecimal(row.balance),
      new Date(row.joined).toISOString(),
      String(row.funded),
      String(row.active),
    ]
      .map(csvCell)
      .join(","),
  );
  const blob = new Blob(
    ["wallet,username,flags,balance,joined,funded,active\n" + lines.join("\n") + "\n"],
    { type: "text/csv" },
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sonnely-customers-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function ExportCustomers({ rows }: { rows: readonly CustomerExportRow[] }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => rows.length && exportCsv(rows)}
      disabled={!rows.length}
      title="Export this page as CSV"
    >
      <Download size={14} /> Export CSV
    </Button>
  );
}

export function CustomersTable({
  rows,
  selected,
  onSelectionChange,
  onOpenCustomer,
}: {
  rows: Customer[];
  selected: Customer["id"][];
  onSelectionChange: (ids: Customer["id"][]) => void;
  onOpenCustomer: (id: string) => void;
}) {
  if (!rows.length)
    return (
      <EmptyState
        title="No customers match"
        hint="Clear the search, flag, or funding filters to widen the list."
      />
    );
  return (
    <div
      className="overflow-x-auto rounded-md border border-border [@media(width<=720px)]:overflow-visible [@media(width<=720px)]:border-0 [@media(width<=720px)]:bg-transparent [@media(width<=720px)]:p-0"
      role="region"
      aria-label="Customer table"
      tabIndex={0}
    >
      <Table className="w-full" mobileCards>
        <thead>
          <tr>
            <th>
              <Checkbox
                aria-label="Select all customers on this page"
                checked={rows.every((row) => selected.includes(row.id))}
                onCheckedChange={(checked) => {
                  const ids = rows.map((row) => row.id);
                  onSelectionChange(
                    checked === true
                      ? [...new Set([...selected, ...ids])]
                      : selected.filter((id) => !ids.includes(id)),
                  );
                }}
              />
            </th>
            <th>Customer</th>
            <th>Status</th>
            <th>Joined</th>
            <th className="text-right tabular-nums">Balance</th>
            <th>Role</th>
            <th scope="col"><span className="sr-only">Row actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const seed = row.name || row.username || row.wallet;
            return (
              <tr key={row.id}>
                <td>
                  <Checkbox
                    aria-label="Select customer"
                    checked={selected.includes(row.id)}
                    onCheckedChange={(checked) =>
                      onSelectionChange(
                        checked === true
                          ? [...selected, row.id]
                          : selected.filter((id) => id !== row.id),
                      )
                    }
                  />
                </td>
                <th scope="row">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold tracking-wide",
                        customerAvatarTone(seed),
                      )}
                      aria-hidden="true"
                    >
                      {initials(row)}
                    </span>
                    <Identity customer={row} />
                  </span>
                  {row.flags.length > 0 && (
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {row.flags.map((flag) => (
                        <Pill key={flag}>{flag}</Pill>
                      ))}
                    </span>
                  )}
                </th>
                <td data-label="Status">
                  <span className="flex flex-wrap gap-1">
                    {row.funded ? (
                      <Pill tone="ok">Funded</Pill>
                    ) : (
                      <span className="text-sm text-muted-foreground">Unfunded</span>
                    )}
                    {row.active ? (
                      <Pill tone="ok">Active</Pill>
                    ) : (
                      <span className="text-sm text-muted-foreground">Inactive</span>
                    )}
                  </span>
                </td>
                <td data-label="Joined">{new Date(row.joined).toLocaleDateString()}</td>
                <td className="text-right font-mono tabular-nums" data-label="Balance">
                  {creditBalance(row.balance)}
                </td>
                <td data-label="Role">{row.role}</td>
                <td data-label="Actions">
                  <span className="flex items-center justify-end gap-1">
                    <CopyButton value={row.wallet} label="Copy wallet" text="" />
                    <Button type="button" variant="outline" size="sm" onClick={() => onOpenCustomer(row.id)}>
                      View <ChevronRight size={14} />
                    </Button>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}
