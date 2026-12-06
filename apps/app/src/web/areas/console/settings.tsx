// spec/app/console/index.md, "Story: Set up the workspace profile"; spec/app/console/index.md, "Story: Choose how this device shows the console"; spec/app/console/index.md, "Story: Choose whether the workspace keeps chat history"; spec/app/console/chat.md, "Story: Erase what the workspace keeps"; spec/app/session.md, "Story: Sign in with a wallet"
import { FailureNotice } from "../../../components/FailureNotice.tsx";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { useState, type FormEvent, type ReactNode } from "react";
import { CircleHelp, Code2, FileText, MonitorSmartphone, Settings, Shield, Trash2 } from "lucide-react";
import { Button, Card, Checkbox, Input, Label } from "@repo/ui";
import type { Console } from "../../../../gen/app__console.ts";
import { useRemote, type Remote } from "../../remote.ts";
import { revokeSession, useSession, type SessionSnapshot } from "../../session.ts";
import { ThemeSwitch, type Theme } from "../site/chrome.tsx";
import { MotionSwitch } from "../site/motion.tsx";
import { WorkspaceHeading, date, shorten } from "./bits.tsx";
import { workspacePreferences } from "./workspace-preferences.vibe";

const usernameHelp = "Use 3–24 letters, numbers, or underscores. Start with a letter.";
const fieldValue = (fields: FormData, name: string) => {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
};
const rowClass = "flex flex-wrap items-center justify-between gap-3 border-t border-border py-3";
const captionClass = "text-sm text-muted-foreground";

function PreferenceCopy({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-w-56 flex-1">
      <strong className="text-sm font-medium">{title}</strong>
      <p className={captionClass}>{children}</p>
    </div>
  );
}

function PreferencesPanel({ settings, chooseTheme }: { settings: Remote<Console>; chooseTheme: (theme: Theme) => Promise<boolean> }) {
  const state = settings.state;
  return (
    <Card asChild>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Preferences</h2>
          <Code2 size={20} aria-hidden />
        </div>
        <div className={rowClass}>
          <PreferenceCopy title="Appearance">Choose the console theme.</PreferenceCopy>
          <ThemeSwitch choose={(theme) => void chooseTheme(theme)} />
        </div>
        <div className={rowClass}>
          <PreferenceCopy title="Ambient motion">Animate the workspace and homepage backgrounds.</PreferenceCopy>
          <MotionSwitch />
        </div>
        <div className={rowClass}>
          <PreferenceCopy title="Plain writing">Ask the chat model for concise, clear language.</PreferenceCopy>
          <Checkbox
            aria-label="Plain writing"
            checked={state?.plain ?? true}
            onCheckedChange={(checked) => void settings.send({ type: "setPlain", on: checked === true })}
          />
        </div>
        <div className={rowClass}>
          <PreferenceCopy title="Chat history">
            Save conversations and recent gallery media under your wallet. Turning this off keeps new conversations
            in this browser and hides the gallery. Previously saved items remain until you clear them or they expire.
          </PreferenceCopy>
          <Checkbox
            aria-label="Chat history"
            checked={state?.history ?? true}
            onCheckedChange={(checked) => void settings.send({ type: "setHistory", on: checked === true })}
          />
        </div>
      </section>
    </Card>
  );
}

type ClearHistoryView =
  | { kind: "idle"; message: string }
  | { kind: "confirming"; message: string }
  | { kind: "clearing" };

function ClearHistoryPanel({ chatDigest }: { chatDigest: string | undefined }) {
  const chat = useRemote("console__chat", chatDigest);
  const [view, setView] = useState<ClearHistoryView>({ kind: "idle", message: "" });
  const threads = chat.state?.threads.length ?? 0;
  const busy = view.kind === "clearing";

  async function clear() {
    setView({ kind: "clearing" });
    const cleared = await chat.send({ type: "clearAll" });
    setView(
      cleared
        ? { kind: "idle", message: "Chat history and gallery cleared." }
        : { kind: "confirming", message: "The workspace refused to clear the history." },
    );
  }

  return (
    <Card asChild>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Chat history</h2>
          <Trash2 size={20} aria-hidden />
        </div>
        <div className={rowClass}>
          <PreferenceCopy title="Clear chat history">
            Erase this wallet’s saved conversations and gallery. Export any transcripts or media you want to keep first.
          </PreferenceCopy>
          {view.kind === "idle" && (
            <Button variant="outline" disabled={!chatDigest} onClick={() => setView({ kind: "confirming", message: "" })}>
              Clear history
            </Button>
          )}
        </div>
        {view.kind !== "idle" && (
          <div className={rowClass}>
            <PreferenceCopy title="Clear this wallet’s saved history?">
              This erases {threads ? `${threads} saved conversations and` : ""} your gallery. Videos already in progress can still finish.
            </PreferenceCopy>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setView({ kind: "idle", message: "" })}>
                Keep history
              </Button>
              <Button variant="destructive" loading={busy} onClick={() => void clear()}>
                Clear everything
              </Button>
            </div>
          </div>
        )}
        {view.kind !== "clearing" && view.message && (
          <p className={captionClass} role="status">
            {view.message}
          </p>
        )}
      </section>
    </Card>
  );
}

type SessionRevocationView =
  | { kind: "idle"; message: string }
  | { kind: "confirming"; digest: string; message: string }
  | { kind: "revoking"; digest: string };

function SessionsPanel({ session }: { session: SessionSnapshot }) {
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  const sessions = session.state?.tag === "SignedIn" ? (session.state.sessions ?? []).filter((item) => item.state === "LoginActive") : [];
  const [view, setView] = useState<SessionRevocationView>({ kind: "idle", message: "" });

  async function revoke(digest: string) {
    setView({ kind: "revoking", digest });
    const result = await revokeSession(digest);
    setView(result.ok ? { kind: "idle", message: "Session revoked." } : { kind: "confirming", digest, message: result.error });
  }

  return (
    <Card asChild>
      <section>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Active sessions</h2>
          <MonitorSmartphone size={20} aria-hidden />
        </div>
        {wallet && sessions.length ? (
          sessions.map((item) => {
            const confirming = view.kind === "confirming" && view.digest === item.digest;
            const revoking = view.kind === "revoking" && view.digest === item.digest;
            return (
              <div className={rowClass} key={item.digest}>
                <div className="min-w-56 flex-1">
                  <strong className="text-sm font-medium">
                    {item.current ? "This session" : confirming ? "Revoke this session?" : "Signed in " + date(item.createdAt)}
                  </strong>
                  <p className={captionClass}>
                    {confirming ? "The other device or browser loses access. This device stays signed in." : "Expires " + date(item.expiresAt) + " UTC"}
                  </p>
                </div>
                {item.current ? (
                  <span className="inline-flex rounded-full border border-border bg-secondary px-2.5 py-1 font-mono text-xs text-secondary-foreground">
                    Current
                  </span>
                ) : confirming || revoking ? (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" disabled={revoking} onClick={() => setView({ kind: "idle", message: "" })}>
                      Keep session
                    </Button>
                    <Button variant="destructive" size="sm" loading={revoking} onClick={() => void revoke(item.digest)}>
                      Revoke session
                    </Button>
                  </div>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setView({ kind: "confirming", digest: item.digest, message: "" })}>
                    Revoke
                  </Button>
                )}
              </div>
            );
          })
        ) : (
          <p className={captionClass} role="status">
            {!wallet ? "Connect a wallet to see active sessions." : "No active sessions."}
          </p>
        )}
        {view.kind !== "revoking" && view.message && (
          <p className={captionClass} role={view.kind === "confirming" ? "alert" : "status"}>
            {view.message}
          </p>
        )}
        <p className={captionClass}>Sign out this device from the wallet control in the console header.</p>
      </section>
    </Card>
  );
}

function SettingsContent() {
  const session = useSession();
  const settings = useRemote("console");
  const crm = useRemote("admin-crm");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const state = settings.state;
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  const { saveProfile, chooseTheme } = workspacePreferences({ wallet: wallet ?? "", settings, crm });

  async function rename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    const ok = await saveProfile(fieldValue(fields, "name"), fieldValue(fields, "username"));
    if (ok) setNotice("Profile saved.");
    else setError("The profile could not be saved.");
    setBusy(false);
  }

  return (
    <>
      <WorkspaceHeading
        icon={Settings}
        title="Settings"
        description="Edit your profile and choose how this device displays the console."
      />
      <FailureNotice className="break-words" message={error || settings.error || session.error || ""} />
      {notice && (
        <p role="status" className="text-sm text-primary">
          {notice}
        </p>
      )}
      <Card asChild>
        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Workspace identity</h2>
            <Shield size={20} aria-hidden />
          </div>
          <div className={rowClass}>
            <PreferenceCopy title="Solana wallet">
              {wallet ? shorten(wallet) : "Connect a wallet to manage your account."}
            </PreferenceCopy>
            {wallet && <CopyButton variant="ghost" value={wallet} label="Copy address" />}
          </div>
          {wallet && (
            <form className="grid gap-4" onSubmit={(event) => void rename(event)} key={wallet + (state?.name ?? "") + (state?.username ?? "")}>
              <div className="grid gap-2">
                <Label htmlFor="settings-name">Display name</Label>
                <Input id="settings-name" name="name" maxLength={60} defaultValue={state?.name ?? ""} placeholder="Your name" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="settings-username">Username</Label>
                <Input
                  id="settings-username"
                  name="username"
                  aria-describedby="username-help"
                  maxLength={24}
                  pattern="[A-Za-z][A-Za-z0-9_]{2,23}"
                  title={usernameHelp}
                  defaultValue={state?.username ?? ""}
                  placeholder="your_username"
                  autoCapitalize="none"
                  spellCheck={false}
                />
                <p id="username-help" className={captionClass}>
                  {usernameHelp} Shown in referral activity.
                </p>
              </div>
              <div>
                <Button type="submit" variant="outline" loading={busy}>
                  Save profile
                </Button>
              </div>
            </form>
          )}
        </section>
      </Card>
      <PreferencesPanel settings={settings} chooseTheme={chooseTheme} />
      {wallet && <ClearHistoryPanel chatDigest={session.privateChat?.digest} />}
      <SessionsPanel session={session} />
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a href="/docs/attestation#data-handling">
            <FileText size={17} aria-hidden /> Data handling
          </a>
        </Button>
        <Button asChild variant="outline">
          <a href="/contact">
            <CircleHelp size={17} aria-hidden /> Account support
          </a>
        </Button>
      </div>
    </>
  );
}

/**
 * @model spec/app/console/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function SettingsSection() {
  return (
    <div className="grid min-w-0 gap-4 pb-7">
      <SettingsContent />
    </div>
  );
}
