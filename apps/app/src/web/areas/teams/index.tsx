// spec/app/teams.md, "Story: Form a team"; spec/app/keys.md, "Story: Issue a key"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Activity, KeyRound, UsersRound } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Table, Select, Alert, Button, Card, Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger, EmptyState, Input } from "@repo/ui";
import type { Page } from "../../../../gen/app__nav.ts";
import { useSession } from "../../session.ts";
import type { Project, Role, Team } from "../../../../gen/app__teams.ts";
import type { Key } from "../../../../gen/app__keys.ts";
import type { Row, Status } from "../../../../gen/app__usage.ts";
import { reconnectMachine, useRemote } from "../../remote.ts";
import { ConsoleFrame } from "../console/frame.tsx";
import { WorkspaceHeading, creditBalance, creditDecimal, date, dateTime, day, parseCreditAmount, shorten } from "../console/bits.tsx";
import "./teams.css";

const roles: Record<Role, string> = { Owner: "Owner", Admin: "Admin", Member: "Member" };
const usageStatuses: Record<Status, string> = {
  Complete: "Charged",
  Failed: "Released",
  Pending: "Reserved",
  Unreported: "Under review",
};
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
    <Card asChild data-teams-part="panel" className="grid min-w-0 content-start gap-4 p-[clamp(1rem,_2vw,_1.35rem)]" data-layout={layout}>
      <section aria-label={title}>
        <div data-teams-part="panel-head" className="flex flex-wrap items-center justify-between [gap:0.6rem_1rem] min-h-[1.9rem]">
          <h2>{title}</h2>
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
}: {
  submit: (data: FormData) => void;
  pending: boolean;
  label: string;
  children: ReactNode;
}) {
  function handle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submit(new FormData(event.currentTarget));
  }
  return (
    <form data-teams-part="form" className="min-w-0 my-0" onSubmit={handle}>
      <fieldset disabled={pending}>
        <legend className="sr-only">{label}</legend>
        {children}
        <Button type="submit" size="sm">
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
    <label>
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
      <label>
        Project name
        <Input name="name" defaultValue={project?.name} maxLength={60} required />
      </label>
      <MoneyInput label="Lifetime budget in USD" name="budget" initial={project?.budget} required />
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
    if (!name || cap === null || dailyCap === null) return;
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
        scopes: ["inference"],
        cap,
        dailyCap,
        expiresAt: expiresOn ? Date.parse(expiresOn + "T23:59:59Z") : 0,
        now: Date.now(),
      },
      () => setNewKey(full),
      "Could not create the project key.",
    );
  }

  return (
    <div data-teams-part="stack" className="grid gap-[clamp(1rem,_1.7vw,_1.35rem)]">
      <Section
        title={project.name}
        aside={
          project.archived && (
            <span data-teams-part="status" className="inline-flex items-center w-max [padding:4px_9px] whitespace-nowrap" data-status="Archived">Archived</span>
          )
        }
      >
        <dl data-teams-part="metrics" className="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_8.5rem),_1fr))] gap-3">
          <div><dt>Budget</dt><dd>{creditBalance(project.budget)}</dd></div>
          <div><dt>Used and held</dt><dd>{creditBalance(project.spent)}</dd></div>
          <div><dt>Budget remaining</dt><dd>{creditBalance(Math.max(project.budget - project.spent, 0))}</dd></div>
        </dl>
        <div
          data-teams-part="budget-meter" className="h-[0.55rem] overflow-hidden"
          data-state={budgetState}
          role="meter"
          aria-label="Project budget used and held"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(Math.min(budgetRatio, 1) * 100)}
        >
          <span style={{ width: `${budgetPercent}%` }} />
        </div>
        {canManage && (
          <details data-teams-part="disclosure" className="min-w-0 overflow-clip">
            <summary>Project settings</summary>
            <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem]">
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
          {canManage && (
            <details data-teams-part="disclosure" className="min-w-0 overflow-clip">
              <summary>New project key</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem]">
                <FieldForm label="Create project key" pending={pending} submit={(fields) => void createKey(fields)}>
                  <label>
                    Key name
                    <Input name="name" maxLength={60} required />
                  </label>
                  <MoneyInput label="Lifetime key cap in USD" name="cap" />
                  <MoneyInput label="Daily key cap in USD" name="dailyCap" />
                  <label>
                    Expires at end of day UTC
                    <Input name="expiresOn" type="date" min={day(now)} />
                  </label>
                </FieldForm>
              </div>
            </details>
          )}
          {newKey && canManage && (
            <div data-teams-part="new-key" className="grid gap-[0.72rem] p-[0.9rem]">
              <p role="status">Copy the new key now. This is its only display.</p>
              <code>{newKey}</code>
              <div data-teams-part="row">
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
            <div data-teams-part="table-wrap" className="overflow-x-auto w-full" tabIndex={0} aria-label="Project key table" role="region">
              <Table>
                <thead>
                  <tr>
                    <th scope="col">Key</th>
                    <th scope="col">Usage</th>
                    <th scope="col">Limits</th>
                    {canManage && <th scope="col" data-teams-part="actions-head">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {projectKeys.map((key) => (
                    <tr key={key.id}>
                      <th scope="row">
                        <div data-teams-part="key-title" className="grid gap-[0.28rem]">
                          <strong>{key.label}</strong>
                          <code>{key.prefix}…</code>
                        </div>
                      </th>
                      <td data-label="Used and held" data-teams-part="number">{creditBalance(key.spent)}</td>
                      <td data-label="Limits">
                        <div data-teams-part="key-limits" className="grid gap-1 whitespace-normal">
                          <div>{key.cap === 0 ? "No lifetime cap" : creditBalance(key.cap) + " lifetime"}</div>
                          {key.dailyCap !== 0 && <div>{creditBalance(key.dailyCap)} daily</div>}
                          {key.expiresAt !== 0 && <div>Expires {date(key.expiresAt)}</div>}
                        </div>
                      </td>
                      {canManage && (
                        <td data-label="Actions" data-span data-teams-part="table-actions">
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
        <p data-teams-part="caption">Teammates can review every request made with this project's keys.</p>
        {requests.length === 0 ? (
          <EmptyState title="No requests yet" icon={<Activity size={22} />}>
            <p>Requests will appear here.</p>
          </EmptyState>
        ) : (
          <div data-teams-part="table-wrap" className="overflow-x-auto w-full" tabIndex={0} aria-label="Project request table" role="region">
            <Table>
              <thead>
                <tr>
                  <th scope="col">Request</th>
                  <th scope="col">Key</th>
                  <th scope="col">Billing</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" data-teams-part="request">
                      <div>{row.model}</div>
                      <p data-teams-part="caption" className="my-1">{dateTime(row.time)}</p>
                      <code data-teams-part="reference">{row.id}</code>
                    </th>
                    <td data-label="Key">{row.keyName}</td>
                    <td data-label="Billing" data-span>
                      <div data-teams-part="billing" className="flex flex-wrap items-center gap-[0.55rem]">
                        <span data-teams-part="status" className="inline-flex items-center w-max [padding:4px_9px] whitespace-nowrap" data-status={row.status}>{usageStatuses[row.status]}</span>
                        {row.status !== "Failed" && <span data-teams-part="number">{creditBalance(row.cost)}</span>}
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
  const role = team.members.find((member) => member.wallet === wallet)?.role ?? "Member";
  const canManage = role !== "Member";
  const projects = team.projects;
  const project = projects.find((entry) => entry.id === selectedProject) ?? projects[0];
  const invites = team.invites.filter((invite) => invite.expiresAt > now);

  return (
    <>
      <div data-teams-part="columns" className="grid grid-cols-2 items-start gap-[clamp(1rem,_1.7vw,_1.35rem)]">
        <Section title="Projects">
          <p data-teams-part="caption">Project requests spend the credits of the wallet that created the key.</p>
          {projects.length > 0 && (
            <label>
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
          {!projects.length && <p data-teams-part="caption">No projects yet.</p>}
          {canManage && (
            <details data-teams-part="disclosure" className="min-w-0 overflow-clip" open={projects.length === 0}>
              <summary>New project</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem]">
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
                <li key={member.wallet}>
                  <div data-teams-part="member-identity" className="flex flex-wrap items-center [gap:0.35rem_0.65rem]">
                    <span data-teams-part="wallet" title={member.wallet}>{shorten(member.wallet)}</span>
                    <span data-teams-part="caption">{roles[member.role]}</span>
                    {self && <span data-teams-part="self" className="inline-flex items-center w-max [padding:4px_9px] whitespace-nowrap">You</span>}
                  </div>
                  <div data-teams-part="row">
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
            <details data-teams-part="disclosure" className="min-w-0 overflow-clip">
              <summary>Invite a wallet</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem]">
                <FieldForm
                  label="Send invitation"
                  pending={pending}
                  submit={(fields) => {
                    const invitedAt = Date.now();
                    run(
                      teamsSend,
                      {
                        type: "invite",
                        teamId: team.id,
                        actor: wallet,
                        wallet: field(fields, "wallet").trim(),
                        role: field(fields, "role") === "admin" ? "Admin" : "Member",
                        expiresAt: invitedAt + sevenDays,
                        now: invitedAt,
                      },
                      undefined,
                      "Could not send the invitation.",
                    );
                  }}
                >
                  <label>
                    Solana wallet address
                    <Input name="wallet" maxLength={44} required autoComplete="off" />
                  </label>
                  <label>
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
              <h3>Pending invitations</h3>
              <ul data-teams-part="list" className="grid gap-2.5 m-0 p-0 list-none">
                {invites.map((invite) => (
                  <li key={invite.wallet}>
                    <div data-teams-part="member-identity" className="flex flex-wrap items-center [gap:0.35rem_0.65rem]">
                      <span data-teams-part="wallet" title={invite.wallet}>{shorten(invite.wallet)}</span>
                      <span data-teams-part="caption">{roles[invite.role]}</span>
                      <span data-teams-part="caption">Expires {date(invite.expiresAt)}</span>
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
        <div data-teams-part="row">
          <p role="alert">{teams.error}</p>
          <Button variant="outline" size="sm" onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      {!teams.state && !teams.error && <p role="status">Loading teams…</p>}
      <p role="status" aria-live="polite" data-teams-part={notice ? "caption" : undefined}
        className={notice ? undefined : "sr-only"}>
        {notice}
      </p>
      {failure && <Alert variant="destructive">{failure}</Alert>}
      {teams.state && (
        <>
          <Section title="Your teams" layout={team ? "overview" : "overview-empty"}>
            {team && (
              <label>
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
            <details data-teams-part="disclosure" className="min-w-0 overflow-clip" open={!team}>
              <summary>New team</summary>
              <div data-teams-part="disclosure-body" className="grid gap-[0.85rem] p-[0.9rem]">
                <FieldForm label="Create team" pending={pending} submit={createTeam}>
                  <label>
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
                  <li key={invite.teamId}>
                    <div data-teams-part="member-identity" className="flex flex-wrap items-center [gap:0.35rem_0.65rem]">
                      <strong>{invite.teamName}</strong>
                      <span data-teams-part="caption">{roles[invite.role]}</span>
                      <span data-teams-part="caption">Expires {date(invite.expiresAt)}</span>
                    </div>
                    <div data-teams-part="row">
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

export function TeamsWorkspace() {
  return (
    <div data-teams-root className="grid gap-4.5 min-w-0 isolate">
      <TeamsSession />
    </div>
  );
}
