// spec/app/admin/referrals.md, "Story: Invite a wallet"
import { FailureNotice } from "../../../components/FailureNotice.tsx";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { useCallback, useRef, useState } from "react";
import { Users } from "lucide-react";
import { Table, Button, Card } from "@repo/ui";
import { useConsoleShell } from "./frame.tsx";
import { WorkspaceHeading, dateTime, shorten } from "./bits.tsx";

const codeChars = "abcdefghijklmnopqrstuvwxyz0123456789";
const captionClass = "text-sm text-muted-foreground";

function inviteCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (byte) => codeChars[byte % codeChars.length]).join("");
}

function ReferralStage({ complete, children }: { complete: boolean; children: string }) {
  return (
    <span
      className={
        complete
          ? "inline-flex rounded-full border border-border bg-primary/10 px-2.5 py-1 font-mono text-xs text-primary"
          : "inline-flex rounded-full border border-border bg-secondary px-2.5 py-1 font-mono text-xs text-secondary-foreground"
      }
    >
      {children}
    </span>
  );
}

export function Referrals() {
  const shell = useConsoleShell();
  const wallet = shell.session.state?.tag === "SignedIn" ? shell.session.state.wallet : "";
  const referrals = shell.referrals;
  const loaded = referrals.state !== undefined;
  const code = wallet ? referrals.state?.codes.find(invite => invite.owner === wallet)?.code ?? "" : "";
  const attemptedWalletRef = useRef("");
  const [pendingWallet, setPendingWallet] = useState("");
  const [failedWallet, setFailedWallet] = useState("");
  const waiting = wallet !== "" && pendingWallet === wallet;
  const failed = wallet !== "" && failedWallet === wallet;

  const issueInvite = useCallback(async () => {
    if (!wallet) return;
    attemptedWalletRef.current = wallet;
    setFailedWallet("");
    setPendingWallet(wallet);
    try {
      const issued = await referrals.send({ type: "issueCode", wallet, code: inviteCode() });
      if (!issued) setFailedWallet(wallet);
    } finally {
      setPendingWallet(pending => pending === wallet ? "" : pending);
    }
  }, [referrals, wallet]);

  const prepareInvite = useCallback((element: HTMLElement | null) => {
    if (element && wallet && loaded && !code && attemptedWalletRef.current !== wallet) void issueInvite();
  }, [wallet, loaded, code, issueInvite]);
  const url = code ? `${window.location.origin}/console?ref=${code}` : "";
  const rows = code ? shell.referrals.state?.signups.filter((signup) => signup.code === code) ?? [] : [];

  return (
    <div className="grid min-w-0 gap-4 pb-7">
      <WorkspaceHeading icon={Users} title="Referrals" description="Track invitations from wallet sign-up through funding and first paid request." />
      <FailureNotice className="break-words" message={shell.referrals.error ?? ""} />
      <Card asChild>
        <section className="gap-5" ref={prepareInvite}>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="grid min-w-64 flex-1 gap-2">
              <span className="grid size-10 place-items-center rounded-full border border-border bg-secondary text-secondary-foreground">
                <Users size={22} aria-hidden />
              </span>
              <h2 className="text-base font-semibold">Your invite link</h2>
              {wallet && code ? (
                <>
                  <p className={captionClass}>
                    {shell.profile?.username ? "@" + shell.profile.username : "Add a username in Settings so referrals can recognize you."}
                  </p>
                  <code className="block overflow-x-auto rounded-md border border-border bg-muted px-3 py-2 font-mono text-sm break-all whitespace-normal">
                    {url}
                  </code>
                </>
              ) : wallet ? (
                <p className={captionClass}>{failed ? "Your invite link could not be prepared." : "Preparing your invite link…"}</p>
              ) : (
                <p className={captionClass}>Connect a Solana wallet to get your personal invite link.</p>
              )}
            </div>
            {wallet && (
              <div className="flex flex-wrap gap-2">
                {code ? (
                  <>
                    <CopyButton variant="ghost" value={url} label="Copy invite link" />
                    <Button asChild variant="outline">
                      <a href="/console/settings">{shell.profile?.username ? "Edit username" : "Set username"}</a>
                    </Button>
                  </>
                ) : failed && (
                  <Button loading={waiting} onClick={() => void issueInvite()}>
                    Retry invite link
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>
      </Card>
      <Card asChild>
        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Referral activity</h2>
          </div>
          {!!rows.length && (
            <>
              <p className={captionClass}>
                Showing {rows.length} sign-ups · {rows.filter((row) => row.stage !== "SignedUp").length} funded ·{" "}
                {rows.filter((row) => row.stage === "Active").length} active
              </p>
              <div data-referral-rows className="w-full overflow-x-auto rounded-md border border-border">
                <Table className="w-full border-collapse text-sm">
                  <thead className="bg-muted text-left text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Account</th>
                      <th className="px-3 py-2 font-medium">Joined (UTC)</th>
                      <th className="px-3 py-2 font-medium">Mainnet funding</th>
                      <th className="px-3 py-2 font-medium">Paid inference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => (
                      <tr className="border-t border-border" key={item.joined + ":" + item.wallet}>
                        <th scope="row" className="px-3 py-3 text-left font-medium">
                          <span className="flex items-center gap-2">
                            <span className="font-mono" title={item.wallet}>{shorten(item.wallet)}</span>
                            <CopyButton variant="ghost" value={item.wallet} label="Copy wallet" />
                          </span>
                        </th>
                        <td className="px-3 py-3" data-label="Joined (UTC)">{dateTime(item.joined)}</td>
                        <td className="px-3 py-3" data-label="Mainnet funding">
                          <ReferralStage complete={item.stage !== "SignedUp"}>
                            {item.stage === "SignedUp" ? "Pending" : "Funded"}
                          </ReferralStage>
                        </td>
                        <td className="px-3 py-3" data-label="Paid inference">
                          <ReferralStage complete={item.stage === "Active"}>
                            {item.stage === "Active" ? "Active" : "Pending"}
                          </ReferralStage>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </div>
            </>
          )}
          {!rows.length && (
            <p className={captionClass} role="status">
              {!wallet ? "Sign in to view referrals." : "No verified sign-ups yet."}
            </p>
          )}
          <p className={captionClass}>An invite is recorded when a wallet signs in for the first time through your link.</p>
        </section>
      </Card>
    </div>
  );
}
