// spec/app/admin/index.md, "Story: Grant and revoke access"
import { cn } from "@repo/ui";
import { ShieldCheck } from "lucide-react";
import { WorkspaceHeading } from "../console/bits.tsx";
import { adminTabs, type AdminTab } from "./tabs.tsx";
import type { AdminArea } from "./areas.ts";
import { AdminCrm } from "./crm/index.tsx";
import { AdminPayouts } from "./payouts.tsx";
import { AdminOverview, useNavBadges } from "./overview.tsx";

const descriptions: Record<string, string> = {
  overview: "What needs action first, then platform activity, treasury, and inference.",
  customers: "Find a wallet and review its account, referrals, payments, requests, and support history.",
  support: "Triage the queue, assign ownership, and reply without losing your place.",
  traces: "Inspect request metadata, provider outcomes, and settlement amounts.",
  operators: "Admin, support, and finance wallets for this deployment.",
  incidents: "Open and update the incident history published on the status page.",
  keys: "",
  payouts: "Ledger-derived margin, unsigned treasury payout preparation, and execution verification.",
  analytics: "Platform requests, spend, signups, and deposits by UTC day.",
  logs: "Privileged admin actions recorded across the workspace.",
};

function badgeFor(id: AdminArea, badges: { openTickets: number; overdueTasks: number } | undefined) {
  if (id === "support") return badges?.openTickets;
  if (id === "overview") return badges?.overdueTasks;
  return undefined;
}

function tabHref(id: AdminArea) {
  return id === "overview" ? "/console/admin" : "/console/admin/" + id;
}

export function AdminTabs({
  area,
  badges,
}: {
  area: AdminArea;
  badges: { openTickets: number; overdueTasks: number } | undefined;
}) {
  return (
    <nav data-admin-tabs="" className="mt-3.5 mb-[18px] flex flex-wrap gap-0.5 rounded-md border border-border bg-card p-1" aria-label="Admin sections">
      {adminTabs.map(({ id, label, Icon }) => {
        const badge = badgeFor(id, badges);
        return (
          <a
            key={id}
            href={tabHref(id)}
            className="group flex min-h-10 items-center gap-[7px] rounded-sm px-3 py-[7px] text-[13px]/[1.3] whitespace-nowrap text-muted-foreground hover:bg-secondary hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
            aria-current={area === id ? "page" : undefined}
          >
            <Icon className="group-aria-[current=page]:text-ring group-aria-[current=page]:opacity-100" size={15} aria-hidden="true" />
            <span>{label}</span>
            {badge ? <span className="shrink-0 rounded-full bg-ring px-[7px] py-px text-[11px]/[1.45] font-semibold text-primary-foreground">{badge > 99 ? "99+" : badge}</span> : null}
          </a>
        );
      })}
    </nav>
  );
}

function areaContent(area: AdminArea, wallet: string, badges: { openTickets: number; overdueTasks: number } | undefined) {
  if (area === "overview") return <AdminOverview wallet={wallet} badges={badges} />;
  const tab: AdminTab | undefined = adminTabs.find((item) => item.id === area);
  return tab?.render?.(wallet) ?? null;
}

/**
 * @model spec/app/admin/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function AdminWorkspace({ area, wallet, role }: { area: AdminArea; wallet: string; role: string }) {
  const authorized = role === "admin";
  const badges = useNavBadges(authorized);

  if (role === "support" || role === "finance") {
    return (
      <>
        <WorkspaceHeading
          icon={ShieldCheck}
          title={role === "support" ? "Support workspace" : "Finance workspace"}
          description={
            role === "support"
              ? "Review and assign support requests."
              : "Prepare and verify treasury payouts from ledger-derived margin."
          }
        />
        {role === "support" ? (
          <AdminCrm view="support" key={wallet} canOpenCustomer={false} />
        ) : (
          <AdminPayouts />
        )}
      </>
    );
  }

  if (!authorized) {
    return (
      <>
        <WorkspaceHeading
          icon={ShieldCheck}
          title="Admin"
          description="Manage customers, support, request traces, and treasury operations."
        />
        <section className={cn(([
          "[&:is([data-admin-access])_h2]:text-[21px]",
          "p-5 grid gap-3 [align-content:start]",
          "[&:is([data-admin-access],_[data-wallet-pop])]:bg-card [&:is([data-admin-access],_[data-wallet-pop])]:border [&:is([data-admin-access],_[data-wallet-pop])]:border-border [&:is([data-admin-access],_[data-wallet-pop])]:[border-radius:var(--radius)] [&:is([data-admin-access],_[data-wallet-pop])]:[box-shadow:inset_0_1px_0_var(--effect-rim),_0_7px_24px_var(--effect-shadow)]",
        ].join(" ")), ([
          "[&:is([data-chat-part='composer'],_[data-admin-access],_[data-wallet-pop])]:[box-shadow:none]",
          "[&:is([data-admin-access])_svg]:shrink-0 [&:is([data-admin-access])_svg]:text-ring",
        ].join(" ")))} data-admin-access="">
          <ShieldCheck size={21} aria-hidden="true" />
          <h2>Administrator access required</h2>
          <p>Connect an authorized Solana wallet to view this workspace.</p>
        </section>
      </>
    );
  }

  const tab = adminTabs.find((item) => item.id === area);
  return (
    <>
      <WorkspaceHeading
        icon={tab?.Icon ?? ShieldCheck}
        title={tab?.label ?? "Admin"}
        description={descriptions[area] ?? "Manage customers, support, request traces, and treasury operations."}
      />
      <AdminTabs area={area} badges={badges} />
      <div data-admin-area="" className="grid min-w-0 gap-[18px] [@media(width<=720px)]:pb-3">{areaContent(area, wallet, badges)}</div>
    </>
  );
}
