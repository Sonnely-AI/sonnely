// spec/app/teams.md, "Story: Form a team"; spec/app/keys.md, "Story: Issue a key"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Activity, KeyRound, UsersRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { cn, Table, Select, Alert, Button, Card, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger, EmptyState, Input } from "@repo/ui";
import type { Page } from "../../../../gen/app__nav.ts";
import { useSession } from "../../session.ts";
import type { Project, Role, Team } from "../../../../gen/app__teams.ts";
import type { Key } from "../../../../gen/app__keys.ts";
import type { Row, Status } from "../../../../gen/app__usage.ts";
import { reconnectMachine, useRemote } from "../../remote.ts";
import { ConsoleFrame } from "../console/frame.tsx";
import { KeyScopeFields, WorkspaceHeading, creditBalance, creditDecimal, date, dateTime, day, parseCreditAmount, shorten } from "../console/bits.tsx";
import { isSolanaWalletAddress, solanaWalletAddressError } from "../../../solana-wallet.ts";

const roles: Record<Role, string> = { Owner: "Owner", Admin: "Admin", Member: "Member" };
const usageStatuses: Record<Status, string> = {
  Complete: "Charged",
  Failed: "Released",
  Pending: "Reserved",
  Unreported: "Under review",
};

const teamCaption = "text-[length:var(--console-caption)] text-muted-foreground";
const teamLabel = "grid min-w-0 gap-[0.42rem] text-[length:var(--console-caption)] font-560 text-muted-foreground";
const teamRow = "flex flex-wrap items-center gap-[0.55rem]";
const teamListItem = "flex flex-wrap items-center justify-between gap-[0.55rem] border-b border-border px-[0.15rem] py-[0.78rem] last:border-b-0 [&>div]:min-w-0 [&>div]:[overflow-wrap:anywhere] [@media(width<=720px)]:items-stretch [@media(width<=720px)]:rounded-sm [@media(width<=720px)]:border-[1px] [@media(width<=720px)]:bg-secondary/40 [@media(width<=720px)]:px-[0.8rem] [@media(width<=720px)]:py-3 [@media(width<=720px)]:last:border-b [@media(width<=720px)]:[&_[data-teams-part=row]]:w-full [@media(width<=720px)]:[&_[data-teams-part=row]_button]:flex-[1_1_8rem]";
const teamWallet = "font-mono text-[0.83rem] font-620 tracking-summary-heading";
const teamDisclosure = "group/disclosure min-w-0 overflow-clip rounded-sm border border-border bg-secondary/40";
const teamSummary = "flex min-h-11 cursor-pointer list-none items-center px-[0.9rem] py-[0.68rem] font-620 after:ml-auto after:font-mono after:text-base/none after:font-620 after:text-ring after:content-['+'] group-open/disclosure:border-b group-open/disclosure:border-border group-open/disclosure:after:content-['−'] [&::-webkit-details-marker]:hidden";
const teamMetric = "grid min-w-0 content-start gap-[0.35rem] rounded-sm border border-border bg-secondary/35 p-[0.9rem]";
const teamMetricLabel = "font-mono text-[0.67rem]/[1.4] font-610 tracking-table-caption text-muted-foreground uppercase";
const teamMetricValue = "m-0 text-[clamp(1.35rem,1.7vw,1.85rem)] font-630 tracking-page-heading tabular-nums";
const readonlyKey = "font-mono text-[0.72rem] font-medium text-muted-foreground [overflow-wrap:anywhere]";
const statusPill = "inline-flex w-max items-center rounded-pill border border-border bg-secondary px-[9px] py-1 font-mono text-[11px] font-medium whitespace-nowrap text-muted-foreground";
const statuses = {
  Complete: "border-ok/42 bg-ok/9 text-ok",
  Failed: "border-destructive/42 bg-destructive/9 text-destructive",
  Pending: "border-info/42 bg-info/9 text-info",
  Unreported: "border-warn/48 bg-warn/10 text-warn",
} satisfies Record<Status, string>;
const tableRegion = "w-full overflow-x-auto focus-visible:rounded-detail focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [@media(width<=720px)]:overflow-x-visible";
const teamTable = "text-left text-[0.82rem] [&_:is(th,td)]:py-[0.86rem] [&_thead_th]:py-[0.72rem] [@media(width<=720px)]:block [@media(width<=720px)]:[&_tbody_tr_:is(th,td)]:p-0";
const teamTableHead = "[@media(width<=720px)]:sr-only";
const teamTableBody = "[@media(width<=720px)]:block [@media(width<=720px)]:w-full";
const teamTableRow = [
  "transition-colors duration-[160ms] [@media(width>720px)]:[&:hover]:bg-accent/30",
  "[@media(width<=720px)]:my-2.5 [@media(width<=720px)]:grid [@media(width<=720px)]:grid-cols-2 [@media(width<=720px)]:gap-x-3.5 [@media(width<=720px)]:gap-y-[11px] [@media(width<=720px)]:rounded-sm [@media(width<=720px)]:border [@media(width<=720px)]:border-border [@media(width<=720px)]:bg-card [@media(width<=720px)]:px-3.5 [@media(width<=720px)]:py-[13px]",
].join(" ");
const teamTableCell = "align-top [@media(width<=720px)]:min-w-0 [@media(width<=720px)]:border-0 [@media(width<=720px)]:wrap-anywhere [@media(width<=720px)]:whitespace-normal";
const teamRowHeading = cn(teamTableCell, "[@media(width<=720px)]:col-span-full [@media(width<=720px)]:font-550");
const teamLabeledCell = cn(
  teamTableCell,
  "[@media(width<=720px)]:data-[span]:col-span-full [@media(width<=720px)]:grid [@media(width<=720px)]:content-start [@media(width<=720px)]:justify-items-start [@media(width<=720px)]:gap-[3px]",
  "[@media(width<=720px)]:before:font-mono [@media(width<=720px)]:before:text-[10.5px] [@media(width<=720px)]:before:font-540 [@media(width<=720px)]:before:tracking-table-heading [@media(width<=720px)]:before:text-muted-foreground [@media(width<=720px)]:before:uppercase [@media(width<=720px)]:before:content-[attr(data-label)]",
);

const sevenDays = 7 * 86_400_000;
const budgetWarningRatio = 0.8;

type SendEvent = (input: unknown) => Promise<boolean>;
type RunAction = (send: SendEvent, event: object, success?: () => void, message?: string) => void;

export function render(page: Page): ReactNode {
  if (page.tag !== "Console" || page.section !== "Teams") return null;
  return (
    <ConsoleFrame section="Teams">
      <TeamsWorkspace />
    </ConsoleFrame>
  );
}

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value : "";
}

function money(data: FormData, name: string) {
  const value = field(data, name).trim();
  return value ? parseCreditAmount(value) : 0;
}

function budget(data: FormData) {
  return parseCreditAmount(field(data, "budget")) ?? -1;
}

const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-";

function secret() {
  const bytes = crypto.getRandomValues(new Uint8Array(43));
  return "sonnely_live_" + Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function Section({
  title,
  aside,
  layout,
  children,
}: {
  title: string;
  aside?: ReactNode;
  layout?: "overview" | "overview-empty";
  children: ReactNode;
}) {
  return (
    <Card asChild data-teams-part="panel" className="grid min-w-0 content-start gap-4 p-[clamp(1rem,2vw,1.35rem)] [&_:is(h2,h3,p,dl)]:my-0 [&_input:not([type=checkbox],[type=radio])]:min-w-0 [&_select]:min-w-0 [@media(width<=720px)]:p-[0.95rem] [@media(width>720px)]:data-[layout=overview]:grid-cols-2 [@media(width>720px)]:data-[layout=overview]:items-end [@media(width>720px)]:data-[layout=overview]:[&>[data-teams-part=panel-head]]:col-span-full" data-layout={layout}>
      <section aria-label={title}>
        <div data-teams-part="panel-head" className="flex flex-wrap items-center justify-between [gap:0.6rem_1rem] min-h-[1.9rem]">
          <h2 className="text-[1.04rem] font-640 tracking-detail-heading">{title}</h2>
          {aside}
        </div>
        {children}
      </section>
    </Card>
  );
}

function FieldForm({
  submit,
  pending,
  label,
  children,
  noValidate,
}: {
  submit: (data: FormData) => void;
  pending: boolean;
  label: string;
  children: ReactNode;
  noValidate?: boolean;
}) {
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(new FormData(event.currentTarget));
  }
  return (
    <form data-teams-part="form" className="min-w-0 my-0" onSubmit={handle} noValidate={noValidate}>
      <fieldset disabled={pending} className="m-0 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] items-end gap-3 border-0 p-0 [@media(width>720px)]:[&>label:first-of-type]:col-span-2">
        <legend className="sr-only">{label}</legend>
        {children}
        <Button type="submit" size="sm" className="min-w-max justify-self-start">
          {label}
        </Button>
      </fieldset>
    </form>
  );
}

function ConfirmAction({
  label,
  message,
  action,
  pending,
  danger,
}: {
  label: string;
  message: string;
  action: () => void;
  pending: boolean;
  danger?: boolean;
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={pending}>
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{label}</DialogTitle>
        <p className="text-sm text-muted-foreground">{message}</p>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="outline" autoFocus>
              Cancel
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant={danger ? "destructive" : "primary"} disabled={pending} onClick={action}>
              {label}
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MoneyInput({
  label,
  name,
  initial,
  required,
}: {
  label: string;
  name: string;
  initial?: number;
  required?: boolean;
}) {
  return (
    <label className={teamLabel}>
      {label}
      <Input
        type="number"
        name={name}
        inputMode="decimal"
        min="0.01"
        max="100000"
        step="0.000001"
        defaultValue={initial === undefined || initial === 0 ? "" : creditDecimal(initial)}
        required={required}
      />
    </label>
  );
}

function ProjectBudgetFields({ project }: { project?: Project }) {
  return (
    <>
      <label className={teamLabel}>
        Project name
        <Input name="name" defaultValue={project?.name} maxLength={60} required />
      </label>
      <MoneyInput label="Lifetime budget in USD" name="budget" initial={project?.budget} required />
    </>
  );
}

function ProjectKeyFields({ now }: { now: number }) {
  return (
    <>
      <label className={teamLabel}>
        Key name
        <Input name="name" maxLength={60} required />
      </label>
      <MoneyInput label="Lifetime key cap in USD" name="cap" />
      <MoneyInput label="Daily key cap in USD" name="dailyCap" />
      <label className={teamLabel}>
        Expires at end of day UTC
        <Input name="expiresOn" type="date" min={day(now)} />
      </label>
      <KeyScopeFields />
    </>
  );
}

function ProjectWorkspace({
  project,
  actor,
  role,
  keys,
  entries,
  keysSend,
  teamsSend,
  pending,
  now,
  run,
}: {
  project: Project;
  actor: string;
  role: Role;
  keys: Key[];
  entries: Row[];
  keysSend: SendEvent;
  teamsSend: SendEvent;
  pending: boolean;
  now: number;
  run: RunAction;
}) {
  const [newKey, setNewKey] = useState<string>();
  const [keyFailure, setKeyFailure] = useState("");
  const [keyFormVersion, setKeyFormVersion] = useState(0);
  const canManage = role !== "Member" && !project.archived;
  const projectKeys = keys.filter((key) => key.project === project.id && key.status === "Active");
  const requests = entries.filter((entry) => entry.project === project.id).slice(0, 30);
  const budgetRatio = project.budget <= 0 ? 0 : project.spent / project.budget;
  const budgetPercent = Math.min(Math.max(budgetRatio, 0), 1) * 100;
  const budgetState = project.spent > project.budget ? "over" : budgetRatio >= budgetWarningRatio ? "warning" : "within";

  async function createKey(fields: FormData) {
    const name = field(fields, "name").trim();
    const cap = money(fields, "cap");
    const dailyCap = money(fields, "dailyCap");
    const expiresOn = field(fields, "expiresOn");
    const scopes = fields.getAll("scopes").filter((value): value is string => typeof value === "string");
    if (!name || cap === null || dailyCap === null) return;
    if (scopes.length === 0) {
      setKeyFailure("Choose at least one endpoint scope.");
      return;
    }
    setKeyFailure("");
    const full = secret();
    const hash = await sha256(full);
    run(
      keysSend,
      {
        type: "create",
        id: crypto.randomUUID(),
        label: name,
        prefix: full.slice(0, 20),
        hash,
        wallet: actor,
        project: project.id,
        scopes,
        cap,
        dailyCap,
        expiresAt: expiresOn ? Date.parse(expiresOn + "T23:59:59Z") : 0,
        now: Date.now(),
      },
      () => {
        setNewKey(full);
        setKeyFormVersion((version) => version + 1);
      },
      "Could not create the project key.",
    );
  }

  return (
    <div data-teams-part="stack" className="grid gap-[clamp(1rem,_1.7vw,_1.35rem)]">
      <Section
        title={project.name}
        aside={
          project.archived && (
            <span data-teams-part="status" className={cn(statusPill, statuses.Unreported)} data-status="Archived">Archived</span>
          )
        }
      >
        <dl data-teams-part="metrics" className="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_8.5rem),_1fr))] gap-3">
          <div className={teamMetric}><dt className={teamMetricLabel}>Budget</dt><dd className={teamMetricValue}>{creditBalance(project.budget)}</dd></div>
          <div className={teamMetric}><dt className={teamMetricLabel}>Used and held</dt><dd className={teamMetricValue}>{creditBalance(project.spent)}</dd></div>
          <div className={teamMetric}><dt className={teamMetricLabel}>Budget remaining</dt><dd className={teamMetricValue}>{creditBalance(Math.max(project.budget - project.spent, 0))}</dd></div>
        </dl>
        <div
          data-teams-part="budget-meter" className="h-[0.55rem] overflow-hidden rounded-pill border border-border bg-secondary"
          data-state={budgetState}
          role="meter"
          aria-label="Project budget used and held"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(budgetRatio, 1) * 100)}
        >
          <span className={cn("block h-full rounded-pill bg-ring", budgetState === "warning" && "bg-warn", budgetState === "over" && "bg-destructive")} style={{ width: `${budgetPercent}%` }} />
        </div>
        {canManage && (
          <details data-teams-part="disclosure" className={teamDisclosure}>
            <summary className={teamSummary}>Project settings</summary>
            <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem] [&>button]:justify-self-start">
              <FieldForm
                label="Save project"
                pending={pending}
                submit={(fields) => {
                  const amount = budget(fields);
                  if (amount < 10_000) return;
                  run(
                    teamsSend,
                    {
                      type: "updateProject",
                      projectId: project.id,
                      actor: actor,
                      name: field(fields, "name").trim(),
                      budget: amount,
                    },
                    undefined,
                    "Could not save the project.",
                  );
                }}
              >
                <ProjectBudgetFields key={project.name + ":" + project.budget} project={project} />
              </FieldForm>
              <ConfirmAction
                label="Archive project"
                message="Project keys will stop accepting new requests. Existing reservations can still settle."
                pending={pending}
                danger
                action={() => {
                  setNewKey(undefined);
                  run(teamsSend, { type: "archiveProject", projectId: project.id, actor: actor }, undefined, "Could not archive the project.");
                }}
              />
            </div>
          </details>
        )}
      </Section>
      {role !== "Member" && (
        <Section title="Project API keys">
          {keyFailure && <Alert variant="destructive">{keyFailure}</Alert>}
          {canManage && (
            <details key={keyFormVersion} data-teams-part="disclosure" className={teamDisclosure}>
              <summary className={teamSummary}>New project key</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem] [&>button]:justify-self-start">
                <FieldForm label="Create project key" pending={pending} submit={(fields) => void createKey(fields)}>
                  <ProjectKeyFields now={now} />
                </FieldForm>
              </div>
            </details>
          )}
          {newKey && canManage && (
            <div data-teams-part="new-key" className="grid gap-[0.72rem] rounded-sm border border-ring/40 bg-linear-145 from-ring/10 to-card to-70% p-[0.9rem]">
              <p role="status" className="font-semibold">Copy the new key now. This is its only display.</p>
              <code className="block rounded-control border border-border bg-secondary p-[0.78rem] font-mono text-[0.78rem]/[1.55] font-medium [overflow-wrap:anywhere]">{newKey}</code>
              <div data-teams-part="row" className={teamRow}>
                <CopyButton variant="ghost" value={newKey} label="Copy project API key" />
                <Button variant="outline" size="sm" onClick={() => setNewKey(undefined)}>Done</Button>
              </div>
            </div>
          )}
          {projectKeys.length === 0 ? (
            <EmptyState title="No keys yet" icon={<KeyRound size={22} />}>
              <p>Create a key to start project inference.</p>
            </EmptyState>
          ) : (
            <div data-teams-part="table-wrap" className={tableRegion} tabIndex={0} aria-label="Project key table" role="region">
              <Table className={teamTable}>
                <thead className={teamTableHead}>
                  <tr>
                    <th scope="col" className="align-top">Key</th>
                    <th scope="col" className="align-top">Usage</th>
                    <th scope="col" className="align-top">Limits</th>
                    {canManage && <th scope="col" data-teams-part="actions-head" className="text-right align-top [@media(width<=720px)]:text-left">Actions</th>}
                  </tr>
                </thead>
                <tbody className={teamTableBody}>
                  {projectKeys.map((key) => (
                    <tr className={teamTableRow} key={key.id}>
                      <th scope="row" className={teamRowHeading}>
                        <div data-teams-part="key-title" className="grid gap-[0.28rem] [@media(width>720px)]:min-w-44">
                          <strong className="font-620">{key.label}</strong>
                          <code className={readonlyKey}>{key.prefix}…</code>
                        </div>
                      </th>
                      <td data-label="Used and held" data-teams-part="number" className={cn(teamLabeledCell, "font-570 tabular-nums")}>{creditBalance(key.spent)}</td>
                      <td className={teamLabeledCell} data-label="Limits">
                        <div data-teams-part="key-limits" className="grid gap-1 text-[0.78rem] whitespace-normal text-muted-foreground [&>div:first-child]:text-foreground">
                          <div>{key.cap === 0 ? "No lifetime cap" : creditBalance(key.cap) + " lifetime"}</div>
                          {key.dailyCap !== 0 && <div>{creditBalance(key.dailyCap)} daily</div>}
                          {key.expiresAt !== 0 && <div>Expires {date(key.expiresAt)}</div>}
                        </div>
                      </td>
                      {canManage && (
                        <td data-label="Actions" data-span data-teams-part="table-actions" className={cn(teamLabeledCell, "text-right [@media(width<=720px)]:text-left")}>
                          <ConfirmAction
                            label="Revoke key"
                            message={`Revoke ${key.label} immediately?`}
                            pending={pending}
                            danger
                            action={() => run(keysSend, { type: "revoke", id: key.id }, undefined, "Could not revoke the key.")}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </Section>
      )}
      <Section title="Recent project requests">
        <p data-teams-part="caption" className={teamCaption}>Teammates can review every request made with this project's keys.</p>
        {requests.length === 0 ? (
          <EmptyState title="No requests yet" icon={<Activity size={22} />}>
            <p>Requests will appear here.</p>
          </EmptyState>
        ) : (
          <div data-teams-part="table-wrap" className={tableRegion} tabIndex={0} aria-label="Project request table" role="region">
            <Table className={teamTable}>
              <thead className={teamTableHead}>
                <tr>
                  <th scope="col" className="align-top">Request</th>
                  <th scope="col" className="align-top">Key</th>
                  <th scope="col" className="align-top">Billing</th>
                </tr>
              </thead>
              <tbody className={teamTableBody}>
                {requests.map((row) => (
                  <tr className={teamTableRow} key={row.id}>
                    <th scope="row" data-teams-part="request" className={cn(teamRowHeading, "[@media(width>720px)]:min-w-64")}>
                      <div className="font-570 [overflow-wrap:anywhere]">{row.model}</div>
                      <p data-teams-part="caption" className={teamCaption}>{dateTime(row.time)}</p>
                      <code data-teams-part="reference" className={readonlyKey}>{row.id}</code>
                    </th>
                    <td className={teamLabeledCell} data-label="Key">{row.keyName}</td>
                    <td className={teamLabeledCell} data-label="Billing" data-span>
                      <div data-teams-part="billing" className="flex flex-wrap items-center gap-[0.55rem] [@media(width<=720px)]:flex-col [@media(width<=720px)]:items-start [@media(width<=720px)]:gap-[0.35rem]">
                        <span data-teams-part="status" className={cn(statusPill, statuses[row.status])} data-status={row.status}>{usageStatuses[row.status]}</span>
                        {row.status !== "Failed" && <span data-teams-part="number" className="font-570 tabular-nums">{creditBalance(row.cost)}</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  );
}

function InviteWalletField({ error, clear }: { error: string; clear: () => void }) {
  return (
    <label className={teamLabel}>
      Solana wallet address
      <Input
        name="wallet"
        maxLength={44}
        required
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "invite-wallet-error" : undefined}
        onInput={clear}
      />
      {error && (
        <p id="invite-wallet-error" role="alert" className="text-[length:var(--console-caption)] text-destructive">
          {error}
        </p>
      )}
    </label>
  );
}

function TeamWorkspace({
  team,
  wallet,
  keys,
  entries,
  keysSend,
  teamsSend,
  pending,
  now,
  run,
}: {
  team: Team;
  wallet: string;
  keys: Key[];
  entries: Row[];
  keysSend: SendEvent;
  teamsSend: SendEvent;
  pending: boolean;
  now: number;
  run: RunAction;
}) {
  const [selectedProject, setSelectedProject] = useState("");
  const [inviteWalletError, setInviteWalletError] = useState("");
  const role = team.members.find((member) => member.wallet === wallet)?.role ?? "Member";
  const canManage = role !== "Member";
  const projects = team.projects;
  const project = projects.find((entry) => entry.id === selectedProject) ?? projects[0];
  const invites = team.invites.filter((invite) => invite.expiresAt > now);

  return (
    <>
      <div data-teams-part="columns" className="grid grid-cols-2 items-start gap-[clamp(1rem,1.7vw,1.35rem)] [@media(width<=850px)]:grid-cols-1">
        <Section title="Projects">
          <p data-teams-part="caption" className={teamCaption}>Project requests spend the credits of the wallet that created the key.</p>
          {projects.length > 0 && (
            <label className={teamLabel}>
              Project
              <Select value={project?.id ?? ""} onChange={(event) => setSelectedProject(event.target.value)}>
                {projects.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                    {entry.archived ? " (archived)" : ""}
                  </option>
                ))}
              </Select>
            </label>
          )}
          {!projects.length && <p data-teams-part="caption" className={teamCaption}>No projects yet.</p>}
          {canManage && (
            <details data-teams-part="disclosure" className={teamDisclosure} open={projects.length === 0}>
              <summary className={teamSummary}>New project</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem] [&>button]:justify-self-start">
                <FieldForm
                  label="Create project"
                  pending={pending}
                  submit={(fields) => {
                    const amount = budget(fields);
                    if (amount < 10_000) return;
                    const id = crypto.randomUUID();
                    run(
                      teamsSend,
                      {
                        type: "createProject",
                        teamId: team.id,
                        projectId: id,
                        actor: wallet,
                        name: field(fields, "name").trim(),
                        budget: amount,
                      },
                      () => setSelectedProject(id),
                      "Could not create the project.",
                    );
                  }}
                >
                  <ProjectBudgetFields />
                </FieldForm>
              </div>
            </details>
          )}
        </Section>
        <Section title="Members">
          <ul data-teams-part="list" className="grid gap-2.5 m-0 p-0 list-none">
            {team.members.map((member) => {
              const self = member.wallet === wallet;
              const removable =
                member.role !== "Owner" &&
                (self || role === "Owner" || (role === "Admin" && member.role === "Member"));
              return (
                <li key={member.wallet} className={teamListItem}>
                  <div data-teams-part="member-identity" className="flex flex-[1_1_12rem] flex-wrap items-center gap-x-[0.65rem] gap-y-[0.35rem]">
                    <span data-teams-part="wallet" className={teamWallet} title={member.wallet}>{shorten(member.wallet)}</span>
                    <span data-teams-part="caption" className={teamCaption}>{roles[member.role]}</span>
                    {self && <span data-teams-part="self" className={cn(statusPill, "border-ring/40 bg-ring/8 text-ring")}>You</span>}
                  </div>
                  <div data-teams-part="row" className={teamRow}>
                    {role === "Owner" && member.role !== "Owner" && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          run(
                            teamsSend,
                            {
                              type: "changeRole",
                              teamId: team.id,
                              actor: wallet,
                              wallet: member.wallet,
                              role: member.role === "Admin" ? "Member" : "Admin",
                            },
                            undefined,
                            "Could not change the role.",
                          )
                        }
                      >
                        {member.role === "Admin" ? "Make member" : "Make admin"}
                      </Button>
                    )}
                    {removable && (
                      <ConfirmAction
                        label={self ? "Leave team" : "Remove"}
                        message={
                          self
                            ? "Leave this team and lose access to its projects?"
                            : `Remove ${shorten(member.wallet)} from this team?`
                        }
                        pending={pending}
                        danger
                        action={() =>
                          run(
                            teamsSend,
                            { type: "removeMember", teamId: team.id, actor: wallet, wallet: member.wallet },
                            undefined,
                            self ? "Could not leave the team." : "Could not remove the member.",
                          )
                        }
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {canManage && (
            <details data-teams-part="disclosure" className={teamDisclosure}>
              <summary className={teamSummary}>Invite a wallet</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem] [&>button]:justify-self-start">
                <FieldForm
                  label="Send invitation"
                  pending={pending}
                  noValidate
                  submit={(fields) => {
                    const invitedWallet = field(fields, "wallet").trim();
                    if (!isSolanaWalletAddress(invitedWallet)) {
                      setInviteWalletError(solanaWalletAddressError);
                      return;
                    }
                    setInviteWalletError("");
                    const invitedAt = Date.now();
                    run(
                      teamsSend,
                      {
                        type: "invite",
                        teamId: team.id,
                        actor: wallet,
                        wallet: invitedWallet,
                        role: field(fields, "role") === "admin" ? "Admin" : "Member",
                        expiresAt: invitedAt + sevenDays,
                        now: invitedAt,
                      },
                      undefined,
                      "Could not send the invitation.",
                    );
                  }}
                >
                  <InviteWalletField error={inviteWalletError} clear={() => setInviteWalletError("")} />
                  <label className={teamLabel}>
                    Team role
                    <Select name="role">
                      <option value="member">Member</option>
                      {role === "Owner" && <option value="admin">Admin</option>}
                    </Select>
                  </label>
                </FieldForm>
              </div>
            </details>
          )}
          {invites.length > 0 && (
            <>
              <h3 className="font-mono text-[0.72rem] font-620 tracking-table-caption text-muted-foreground uppercase">Pending invitations</h3>
              <ul data-teams-part="list" className="grid gap-2.5 m-0 p-0 list-none">
                {invites.map((invite) => (
                  <li key={invite.wallet} className={teamListItem}>
                    <div data-teams-part="member-identity" className="flex flex-[1_1_12rem] flex-wrap items-center gap-x-[0.65rem] gap-y-[0.35rem]">
                      <span data-teams-part="wallet" className={teamWallet} title={invite.wallet}>{shorten(invite.wallet)}</span>
                      <span data-teams-part="caption" className={teamCaption}>{roles[invite.role]}</span>
                      <span data-teams-part="caption" className={teamCaption}>Expires {date(invite.expiresAt)}</span>
                    </div>
                    {(role === "Owner" || invite.role === "Member") && canManage && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          run(
                            teamsSend,
                            { type: "cancelInvite", teamId: team.id, actor: wallet, wallet: invite.wallet },
                            undefined,
                            "Could not cancel the invitation.",
                          )
                        }
                      >
                        Cancel invite
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Section>
      </div>
      {project && (
        <ProjectWorkspace
          key={project.id}
          project={project}
          actor={wallet}
          role={role}
          keys={keys}
          entries={entries}
          keysSend={keysSend}
          teamsSend={teamsSend}
          pending={pending}
          now={now}
          run={run}
        />
      )}
    </>
  );
}

function SignedInTeams({ wallet, retry }: { wallet: string; retry: () => void }) {
  const teams = useRemote("teams");
  const keys = useRemote("workspace-keys");
  const usage = useRemote("usage");
  const [selectedTeam, setSelectedTeam] = useState("");
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const all = teams.state?.teams ?? [];
  const team = all.find(({ id }) => id === selectedTeam) ?? all[0];
  const now = teams.receivedAt ?? 0;
  const invitations = all.flatMap((entry) =>
    entry.invites
      .filter((invite) => invite.wallet === wallet && invite.expiresAt > now)
      .map((invite) => ({ ...invite, teamName: entry.name, teamId: entry.id })),
  );
  const sendTeams: SendEvent = (input) => teams.send(input);
  const sendKeys: SendEvent = (input) => keys.send(input);

  const run: RunAction = (send, event, success, message = "The change was not allowed.") => {
    if (pending) return;
    setPending(true);
    setFailure("");
    setNotice("");
    void send(event)
      .then((ok) => {
        if (!ok) {
          setFailure(message);
          return;
        }
        success?.();
        setNotice("Changes saved.");
      })
      .finally(() => setPending(false));
  };

  function createTeam(fields: FormData) {
    const id = crypto.randomUUID();
    run(
      sendTeams,
      { type: "createTeam", id, name: field(fields, "name").trim(), actor: wallet, now: Date.now() },
      () => setSelectedTeam(id),
      "Could not create the team.",
    );
  }

  return (
    <div data-teams-part="stack" className="grid gap-[clamp(1rem,_1.7vw,_1.35rem)]">
      {teams.error && (
        <div data-teams-part="row" className={teamRow}>
          <p role="alert">{teams.error}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      {!teams.state && !teams.error && <p role="status">Loading teams…</p>}
      <p role="status" aria-live="polite" data-teams-part={notice ? "caption" : undefined}
        className={notice ? teamCaption : "sr-only"}>
        {notice}
      </p>
      {failure && <Alert variant="destructive">{failure}</Alert>}
      {teams.state && (
        <>
          <Section title="Your teams" layout={team ? "overview" : "overview-empty"}>
            {team && (
              <label className={cn(teamLabel, "max-w-[34rem]")}>
                Team
                <Select value={team.id} onChange={(event) => setSelectedTeam(event.target.value)}>
                  {all.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name} · {roles[entry.members.find((member) => member.wallet === wallet)?.role ?? "Member"]}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            <details data-teams-part="disclosure" className={cn(teamDisclosure, !team && "col-span-full")} open={!team}>
              <summary className={teamSummary}>New team</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem] [&>button]:justify-self-start">
                <FieldForm label="Create team" pending={pending} submit={createTeam}>
                  <label className={teamLabel}>
                    Team name
                    <Input name="name" maxLength={60} required />
                  </label>
                </FieldForm>
              </div>
            </details>
          </Section>
          {invitations.length > 0 && (
            <Section title="Team invitations">
              <ul data-teams-part="list" className="grid gap-2.5 m-0 p-0 list-none">
                {invitations.map((invite) => (
                  <li key={invite.teamId} className={teamListItem}>
                    <div data-teams-part="member-identity" className="flex flex-[1_1_12rem] flex-wrap items-center gap-x-[0.65rem] gap-y-[0.35rem]">
                      <strong>{invite.teamName}</strong>
                      <span data-teams-part="caption" className={teamCaption}>{roles[invite.role]}</span>
                      <span data-teams-part="caption" className={teamCaption}>Expires {date(invite.expiresAt)}</span>
                    </div>
                    <div data-teams-part="row" className={teamRow}>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          run(
                            sendTeams,
                            { type: "respond", teamId: invite.teamId, actor: wallet, accept: true, now: Date.now() },
                            () => setSelectedTeam(invite.teamId),
                            "Could not accept the invitation.",
                          )
                        }
                      >
                        Accept
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          run(
                            sendTeams,
                            { type: "respond", teamId: invite.teamId, actor: wallet, accept: false, now: Date.now() },
                            undefined,
                            "Could not decline the invitation.",
                          )
                        }
                      >
                        Decline
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {team && (
            <TeamWorkspace
              key={team.id}
              team={team}
              wallet={wallet}
              keys={keys.state?.keys ?? []}
              entries={usage.state?.rows ?? []}
              keysSend={sendKeys}
              teamsSend={sendTeams}
              pending={pending}
              now={now}
              run={run}
            />
          )}
        </>
      )}
    </div>
  );
}

function TeamsSession() {
  const session = useSession();
  const [revision, setRevision] = useState(0);
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  return (
    <>
      <WorkspaceHeading
        icon={UsersRound}
        title="Teams"
        description="Manage wallet access, project budgets, and scoped API keys."
      />
      {wallet ? (
        <SignedInTeams key={wallet + ":" + revision} wallet={wallet} retry={() => { reconnectMachine("teams"); setRevision((current) => current + 1); }} />
      ) : (
        <Section title="Wallet required">
          <p>Connect your Solana wallet to create a team or accept an invitation.</p>
        </Section>
      )}
    </>
  );
}

/**
 * @model spec/app/teams.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function TeamsWorkspace() {
  return (
    <div data-teams-root className="isolate grid min-w-0 gap-4.5 font-sans text-foreground [@media(width<=720px)]:pb-7">
      <TeamsSession />
    </div>
  );
}
