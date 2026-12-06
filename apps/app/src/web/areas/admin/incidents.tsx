// spec/app/site/index.md, "Story: Publish operator-reviewed incidents"
import { Button, Input, Select, Textarea } from "@repo/ui";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { latestOf } from "../../../../gen/app__site.effect.vibe";
import type { Incident, IncidentStatus } from "../../../../gen/app__site.ts";
import { browserJson } from "../../browser-transport.vibe";
import { useRemote } from "../../remote.ts";
import { dateTime } from "../console/bits.tsx";
import { EmptyState, Pill, adminErrorClass, adminGridClass, adminPanelClass } from "./ui.tsx";

const answerSchema = z.object({
  ok: z.boolean(),
  error: z.string().optional(),
});

const statuses = ["Investigating", "Identified", "Monitoring", "Resolved"] as const;
const statusSchema = z.enum(statuses);

async function postIncident(path: string, value: unknown) {
  const response = await browserJson(path, { method: "POST", value });
  const answer = answerSchema.safeParse(response.value);
  const refusal = answer.success ? answer.data?.error ?? "The incident request was refused." : "The incident request was refused.";
  if (!response.ok || !answer.success || !answer.data?.ok) throw new Error(refusal);
}

function statusTone(status: IncidentStatus): "ok" | "warn" | "info" {
  if (status === "Resolved") return "ok";
  if (status === "Investigating") return "warn";
  return "info";
}

function latest(incident: Incident) {
  return latestOf(incident);
}

/**
 * @model spec/app/site/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function AdminIncidents() {
  const incidents = useRemote("site-incidents");
  const [title, setTitle] = useState("");
  const [openingText, setOpeningText] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [status, setStatus] = useState<IncidentStatus>("Identified");
  const [updateText, setUpdateText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const rows = incidents.state ? [...incidents.state.incidents].sort((a, b) => b.startedAt - a.startedAt) : [];
  const openRows = rows.filter((incident) => latest(incident).status !== "Resolved");
  const selectedOpen = openRows.some((incident) => incident.id === selectedId);
  const updateId = selectedOpen ? selectedId : openRows[0]?.id || "";

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice(await action());
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The incident request failed.");
    } finally {
      setBusy(false);
    }
  }

  function submitOpen(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await postIncident("/api/admin/incidents/open", {
        id: crypto.randomUUID(),
        title,
        text: openingText,
      });
      setTitle("");
      setOpeningText("");
      return "Incident published.";
    });
  }

  function submitUpdate(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await postIncident("/api/admin/incidents/update", { id: updateId, status, text: updateText });
      setUpdateText("");
      if (status === "Resolved") setSelectedId("");
      setStatus("Identified");
      return status === "Resolved" ? "Incident resolved." : "Incident update published.";
    });
  }

  return (
    <div className="grid gap-4">
      <div className={adminGridClass}>
        <section className={adminPanelClass}>
          <h2>Open an incident</h2>
          <p className="text-sm text-muted-foreground">Publish only what customers should read on the public status page.</p>
          <form className="grid gap-3" onSubmit={submitOpen}>
            <label className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">Title</span>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Provider routing degraded" />
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">First public update</span>
              <Textarea rows={4} value={openingText} onChange={(event) => setOpeningText(event.target.value)} placeholder="Investigating elevated inference errors." />
            </label>
            <div>
              <Button type="submit" disabled={busy || !title.trim() || !openingText.trim()}>Publish incident</Button>
            </div>
          </form>
        </section>

        <section className={adminPanelClass}>
          <h2>Post an update</h2>
          <p className="text-sm text-muted-foreground">Updates append to the public timeline. Resolving closes the incident permanently.</p>
          <form className="grid gap-3" onSubmit={submitUpdate}>
            <label className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">Incident</span>
              <Select value={updateId} onChange={(event) => setSelectedId(event.target.value)} disabled={openRows.length === 0}>
                {openRows.length === 0 ? <option value="">No open incidents</option> : openRows.map((incident) => (
                  <option key={incident.id} value={incident.id}>{incident.title}</option>
                ))}
              </Select>
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">Status</span>
              <Select value={status} onChange={(event) => setStatus(statusSchema.parse(event.target.value))} disabled={openRows.length === 0}>
                {statuses.map((value) => <option key={value} value={value}>{value}</option>)}
              </Select>
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm text-muted-foreground">Public update</span>
              <Textarea rows={4} value={updateText} onChange={(event) => setUpdateText(event.target.value)} placeholder="Routing recovered and errors stopped." />
            </label>
            <div>
              <Button type="submit" disabled={busy || !updateId || !updateText.trim()}>Publish update</Button>
            </div>
          </form>
        </section>
      </div>

      <section className={adminPanelClass}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2>Published incident history</h2>
            <p className="text-sm text-muted-foreground">The same read-only record appears on /status.</p>
          </div>
          <span className="text-sm text-muted-foreground">{openRows.length} open</span>
        </div>
        {(error || incidents.error) && <p className={adminErrorClass} role="alert">{error || incidents.error}</p>}
        {notice && <p role="status">{notice}</p>}
        {!incidents.state ? (
          <p role="status">Loading incident history…</p>
        ) : rows.length === 0 ? (
          <EmptyState title="No published incidents" hint="Open an incident only when operators have reviewed it for publication." />
        ) : (
          <ol className="m-0 grid list-none gap-3 p-0">
            {rows.map((incident) => {
              const current = latest(incident);
              return (
                <li className="grid gap-3 rounded-md border border-border p-4" key={incident.id}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold">{incident.title}</h3>
                      <p className="text-sm text-muted-foreground">Started {dateTime(incident.startedAt)}</p>
                    </div>
                    <Pill tone={statusTone(current.status)}>{current.status}</Pill>
                  </div>
                  <ol className="m-0 grid list-none gap-2 border-l border-border pl-4">
                    {Array.from(incident.updates.entries()).reverse().map(([sequence, update]) => (
                      <li className="grid gap-0.5" key={sequence}>
                        <p className="text-xs text-muted-foreground">{dateTime(update.at)} · {update.status}</p>
                        <p className="text-sm">{update.text}</p>
                      </li>
                    ))}
                  </ol>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}
