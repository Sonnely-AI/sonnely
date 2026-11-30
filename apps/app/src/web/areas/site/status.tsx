import { browserJson } from "../../browser-transport.vibe";
import { cn, Button } from "@repo/ui";
// spec/app/site/index.md, "Story: Check the service status"
import { ArrowUpRight, CircleAlert, CircleCheck, Clock, RefreshCw, Activity } from "lucide-react";
import { useState } from "react";
import { overall, routingUp } from "../../../../gen/app__site.effect.vibe";
import type { ProbeState, Report } from "../../../../gen/app__site.ts";
import { useRemote } from "../../remote.ts";
import { useSession } from "../../session.ts";
import { CorrespondenceHero, correspondenceAction, correspondenceHeading, correspondenceLabel, correspondenceNotes, correspondencePage, correspondenceSheet, correspondenceSheetHeading, correspondenceStamp } from "./CorrespondenceHero.tsx";
import { caption, textLink } from "./ui.ts";

const statusProbe = "flex flex-wrap gap-2 m-0 p-0 list-none";

const checkExplanations: Record<string, string> = {
  "Account service": "The workspace store behind sign-in, API keys, and billing records.",
  "Inference routing": "Connectivity to each provider's model catalog, checked with provider credentials.",
  "Mainnet USDC": "Solana mainnet payment configuration for checkout and credit settlement.",
  "Deposit recovery": "The watcher that credits payments sent while a checkout session was closed.",
};

const stateExplanations: Record<ProbeState, [string, string]> = {
  Ok: ["Reachable", "The provider answered the catalog check within the timeout."],
  Down: ["Down", "The provider did not answer the catalog check within four seconds."],
  Pending: ["Pending", "The check has not completed yet."],
  Disabled: [
    "Disabled",
    "No API key is configured for this provider in this deployment, or an operator paused it. This is configuration, not an outage.",
  ],
};

const recoveryLabels = {
  Pending: "Check pending",
  Ok: "Running",
  Down: "Unavailable",
  Disabled: "Disabled",
} satisfies Record<ProbeState, string>;

function services(report: Report) {
  const probes = report.probes.map((probe) => probe.state);
  const up = routingUp(report);
  const disabledCount = probes.filter((state) => state === "Disabled").length;
  const routingLabel = up
    ? disabledCount > 0
      ? `Operational · ${disabledCount} disabled`
      : "Operational"
    : probes.some((state) => state === "Ok")
      ? "Degraded"
      : probes.some((state) => state === "Down")
        ? "Unavailable"
        : "Check pending";
  return [
    ["Account service", report.accountUp, "Connected", "Unavailable"],
    ["Inference routing", up, routingLabel, routingLabel],
    ["Mainnet USDC", report.mainnetUp, "Configured", "Unavailable"],
    ["Deposit recovery", report.recovery === "Ok", "Running", recoveryLabels[report.recovery]],
  ] as const;
}

const checkedAtFormat = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZoneName: "short",
});

/**
 * @model spec/app/site/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function StatusPage() {
  const { state, error, receivedAt } = useRemote("site");
  const session = useSession();
  const admin = useRemote("admin");
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : "";
  const isOperator = Boolean(wallet && admin.state?.ops.roster.some((row) => row.wallet === wallet));
  const report = state?.tag === "Live" ? state.report : undefined;
  const healthy = report ? overall(report) === "Healthy" : undefined;
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");

  async function runCheck() {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshError("");
    try {
      const response = await browserJson("/api/site/status", { method: "POST" });
      if (!response.ok) setRefreshError("The check request was not accepted.");
    } catch {
      setRefreshError("Could not reach the gateway for a fresh check.");
    } finally {
      setRefreshing(false);
    }
  }

  const upCount = report ? services(report).filter(([, ok]) => ok).length : 0;

  return (
    <div className={correspondencePage} data-cor-page="">
      <CorrespondenceHero
        eyebrow="Service status · Sonnely"
        title="Live checks, on the record."
        description="What the gateway last measured of its account store, inference routing, payment configuration and deposit recovery."
        brief={{
          title: "Latest report",
          rows: [
            ["Board", healthy === undefined ? "Check pending" : healthy ? "Healthy" : "Needs attention"],
            ["Checks up", report ? `${upCount} of 4` : "—"],
            ["Providers", report ? `${report.probes.filter((probe) => probe.state === "Ok").length} reachable` : "—"],
          ],
        }}
        actionsLabel="Status actions"
        asideLabel="Latest report"
      >
        <a className={correspondenceAction} href="/api/health">
          Health endpoint <ArrowUpRight size={15} aria-hidden="true" />
        </a>
        <a className={correspondenceAction} href="/docs/troubleshooting">
          Errors and recovery <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </CorrespondenceHero>

      <section className={cn(correspondenceSheet, "[&>*:not(:is(_[data-cor-sheet-head]))]:mx-[clamp(18px,3vw,26px)] [&>*:last-child]:mb-[clamp(18px,3vw,26px)] [&>*:first-of-type:not(:is(_[data-cor-sheet-head]))]:mt-[clamp(16px,2.4vw,24px)]")} data-cor-sheet="" data-cor-status-board="" aria-labelledby="status-checks">
        <header className={correspondenceSheetHeading} data-cor-sheet-head="">
          <div className="grid gap-1.5">
            <span className={correspondenceLabel}>Workspace checks</span>
            <h2 className={correspondenceHeading} id="status-checks">What the board measures</h2>
          </div>
          <span className={correspondenceStamp} data-cor-stamp="" aria-hidden="true"><Activity size={20} /></span>
        </header>
        <dl className="my-0">
          {(report ? services(report) : []).map(([name, ok, ready, unavailable]) => (
            <div className="flex min-h-11.5 items-center justify-between gap-2 border-b border-border" key={name}>
              <dt>
                {name}
                <small className="block text-[0.78rem]/[1.45] font-normal text-muted-foreground">{checkExplanations[name]}</small>
              </dt>
              <dd className="m-0 inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                {ok ? (
                  <CircleCheck size={17} aria-hidden="true" className="text-ring" />
                ) : (
                  <CircleAlert size={17} aria-hidden="true" className="text-ring" />
                )}
                {ok ? ready : unavailable}
              </dd>
            </div>
          ))}
        </dl>
        {report && (
          <>
            <h3 className="[margin:8px_0_0] text-[0.85rem] font-640" data-status-subhead="">Provider connectivity</h3>
            <ul className={statusProbe} data-status-probes="" role="list" aria-label="Provider connectivity">
              {report.probes.map((probe) => (
                <li className="inline-flex items-center [border:1px_solid_currentcolor] rounded-pill [padding:2px_9px] text-[12px] font-560 leading-[1.5] data-[state=Ok]:bg-ok/10 data-[state=Ok]:text-ok data-[state=Down]:bg-warn/10 data-[state=Down]:text-warn [&:is([data-state=Pending],[data-state=Disabled])]:bg-accent/45 [&:is([data-state=Pending],[data-state=Disabled])]:text-muted-foreground" key={probe.provider} data-state={probe.state} data-status-probe="">
                  {probe.label} · {probe.state === "Ok" ? "Reachable" : probe.state}
                </li>
              ))}
            </ul>
            <ul className="grid gap-2.5 m-0 p-0 list-none [&_li]:grid [&_li]:grid-cols-[max-content_minmax(0,1fr)] [&_li]:[gap:4px_12px] [&_li]:items-center [&_p]:m-0 [&_p]:text-muted-foreground [&_p]:text-[0.8rem] [&_p]:leading-[1.5]" data-status-legend="" role="list" aria-label="What the provider states mean">
              {(Object.keys(stateExplanations) as ProbeState[]).map((state) => (
                <li key={state}>
                  <span className="inline-flex items-center [border:1px_solid_currentcolor] rounded-pill [padding:2px_9px] text-[12px] font-560 leading-[1.5] data-[state=Ok]:bg-ok/10 data-[state=Ok]:text-ok data-[state=Down]:bg-warn/10 data-[state=Down]:text-warn [&:is([data-state=Pending],[data-state=Disabled])]:bg-accent/45 [&:is([data-state=Pending],[data-state=Disabled])]:text-muted-foreground" data-state={state} data-status-probe="">
                    {stateExplanations[state][0]}
                  </span>
                  <p>{stateExplanations[state][1]}</p>
                </li>
              ))}
            </ul>
          </>
        )}
        <footer className="flex flex-wrap [gap:8px_16px] items-center justify-between [border-top:1px_solid_var(--border)] pt-3 [&_p]:inline-flex [&_p]:gap-1.5 [&_p]:items-center [&_p]:m-0 [&_svg]:flex-none" data-status-meta="">
          <p className={caption}>
            <Clock size={13} aria-hidden="true" />
            {report && receivedAt !== undefined
              ? "This report reached your browser at " +
                checkedAtFormat.format(new Date(receivedAt)) +
                ". The board shows the most recent check the gateway recorded."
              : "Waiting for the first report."}
          </p>
          {isOperator && (
            <Button
              type="button"
              data-status-refresh=""
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={() => void runCheck()}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {refreshing ? "Checking…" : "Run a fresh check"}
            </Button>
          )}
        </footer>
        <p className={caption}>
          Provider catalog checks measure connectivity with a four-second timeout. They do not
          send billable requests.
        </p>
        {(error || refreshError) && <p className={caption}>{error || refreshError}</p>}
      </section>

      <section className={correspondenceNotes.root} data-cor-terms="" aria-labelledby="status-notes">
        <header className={correspondenceNotes.header}>
          <span className={correspondenceLabel}>Reading this page</span>
          <h2 className={correspondenceHeading} id="status-notes">Notes on checks</h2>
        </header>
        <div className={correspondenceNotes.cards}>
          <article className={correspondenceNotes.card}>
            <h3 className={correspondenceNotes.title}>Incident history</h3>
            <p className={correspondenceNotes.copy}>
              This board reports live checks only; it does not yet publish an incident timeline.
              Scheduled inference alerts flag request errors, high latency, and pending billing
              recovery for operators, who review open and resolved incidents in the operations
              console.
            </p>
            <p className={correspondenceNotes.copy}>
              If a check you depend on looks wrong, include the state you see and the approximate
              time in a support request.
            </p>
            <a className={cn(textLink, correspondenceAction)} href="/contact">
              Report a problem <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </article>
          <article className={correspondenceNotes.card}>
            <h3 className={correspondenceNotes.title}>Configuration, not outage</h3>
            <p className={correspondenceNotes.copy}>
              Workspace checks cover the account store, inference routing, payment configuration,
              and deposit recovery. A deployment can intentionally disable providers or payment
              recovery, so a disabled state reflects configuration rather than a failure.
            </p>
            <p className={correspondenceNotes.copy}>
              Your browser receives updates over a live stream while this page is open. Reloading
              the page shows the most recent stored report.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
