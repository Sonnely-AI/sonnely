import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Search, Sparkles, Wallet } from "lucide-react";
import type { Section } from "../../../../gen/app__nav.ts";
import type { Console as ConsoleSettings } from "../../../../gen/app__console.ts";
import type { Ledger } from "../../../../gen/app__billing__ledger.ts";
import type { Referrals as ReferralState } from "../../../../gen/app__admin__referrals.ts";
import type { Crm } from "../../../../gen/app__admin__crm.ts";
import { useRemote, type Remote } from "../../remote.ts";
import { useSession, type SessionSnapshot } from "../../session.ts";
import { Button } from "@repo/ui";
import { Brand } from "../../shell/brand.tsx";
import { CommandMenu } from "../../shell/command-menu.tsx";
import { MobileDock } from "../../shell/dock.tsx";
import { MobileMenuButton, useNavDisclosure } from "../../shell/navigation.tsx";
import { ShellSurface } from "../../shell/surface.tsx";
import { ThemeSwitch, useTheme, type Theme } from "../../shell/theme.tsx";
import { useBillingCluster, WalletControl } from "../../shell/wallet.tsx";
import { creditBalance, walletBalance } from "./bits.tsx";
import { all, ConsoleRail, groups, type ConsoleProfile } from "./rail.tsx";
import { useConsoleActions } from "./use-console-actions.ts";
import { Onboarding } from "./onboarding.tsx";
import { TermsAcceptance, termsVersion } from "./terms-acceptance.tsx";
import "./console.css";


export type WorkspaceSessionRemote = SessionSnapshot;

export interface ConsoleShell {
  session: WorkspaceSessionRemote;
  settings: Remote<ConsoleSettings>;
  ledger: Remote<Ledger>;
  referrals: Remote<ReferralState>;
  crm: Remote<Crm>;
  profile: ConsoleProfile | null;
  termsRequired: boolean;
  theme: Theme;
  signIn: (wallet: string) => Promise<boolean>;
  signOut: () => Promise<boolean>;
  saveProfile: (name: string, username: string) => Promise<boolean>;
  acceptTerms: () => Promise<boolean>;
  finishOnboarding: (funding: "fund" | "later") => Promise<boolean>;
  chooseTheme: (theme: Theme) => Promise<boolean>;
}

export const ConsoleShellContext = createContext<ConsoleShell | null>(null);

export function useConsoleShell() {
  const shell = useContext(ConsoleShellContext);
  if (!shell) throw new Error("console shell surfaces render inside ConsoleFrame");
  return shell;
}

export function ConsoleFrame({ section, children }: { section: Section; children: ReactNode }) {
  const session = useSession();
  const settings = useRemote<ConsoleSettings>("console");
  const ledger = useRemote<Ledger>("billing-ledger");
  const referrals = useRemote<ReferralState>("admin-referrals");
  const crm = useRemote<Crm>("admin-crm");
  const theme = useTheme();
  const [palette, setPalette] = useState(false);
  const nav = useNavDisclosure({ contain: true });
  const [setupOpen, setSetupOpen] = useState(false);
  const [dismissedWallet, setDismissedWallet] = useState<string>();
  const paletteTriggerRef = useRef<HTMLButtonElement>(null);
  const selected = all.find((item) => item.section === section) ?? all[0];
  const signedIn = session.state?.tag === "SignedIn" ? session.state.wallet : "";
  const referral = signedIn ? referrals.state?.codes.find((code) => code.owner === signedIn)?.code ?? "" : "";
  const role: ConsoleProfile["role"] = session.state?.tag === "SignedIn" ? session.state.operatorRole ?? "member" : "member";
  const crmProfile = signedIn ? crm.state?.profiles.find((row) => row.wallet === signedIn) : undefined;
  const termsRequired = Boolean(signedIn) && crm.state !== undefined && crmProfile?.termsVersion !== termsVersion;
  const profile: ConsoleProfile | null = signedIn
    ? {
        wallet: signedIn,
        name: settings.state?.name ?? "",
        username: settings.state?.username ?? "",
        balance: walletBalance(ledger.state, signedIn),
        referral,
        role,
      }
    : null;
  const serviceEnabled = session.state !== undefined;
  const checkingAccount = session.state === undefined && !session.error;
  const cluster = useBillingCluster();

  const actions = useConsoleActions({ session, settings, crm, signedIn, crmProfile });
  const { signIn, signOut, saveProfile, acceptTerms, finishOnboarding, chooseTheme } = actions;

  function onFrameKeyDown(event: Parameters<typeof nav.onKeyDown>[0]) {
    nav.onKeyDown(event);
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      setPalette((isOpen) => !isOpen);
    }
  }

  const shell: ConsoleShell = {
    session,
    settings,
    ledger,
    referrals,
    crm,
    profile,
    termsRequired,
    theme,
    ...actions,
  };
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.id !== "admin" || (profile?.role ?? "member") !== "member"),
    }))
    .filter((group) => group.items.length > 0);
  const visibleItems = visibleGroups.flatMap((group) => group.items);
  const PageIcon = selected.Icon;
  const inviteUrl = profile?.referral ? `${window.location.origin}/console?ref=${profile.referral}` : undefined;
  const showSetup = Boolean(serviceEnabled && (setupOpen || (signedIn && crmProfile?.onboarding === "pending" && signedIn !== dismissedWallet)));

  return (
    <ShellSurface area="console" skipHref="#console-content">
      <div data-console="" onKeyDown={onFrameKeyDown}>
      <ConsoleRail
        panelRef={nav.panelRef}
        open={nav.open}
        profile={profile}
        groups={visibleGroups}
        selectedId={selected.id}
        serviceEnabled={serviceEnabled}
        onNavigate={() => nav.setOpen(false)}
        onChooseTheme={chooseTheme}
        onOpenSetup={() => setSetupOpen(true)}
      />
      {nav.open && <button type="button" data-shell-scrim tabIndex={-1} aria-label="Close navigation" onClick={nav.close} />}
      <div data-console-stage="" >
        <header data-console-bar="" data-glass >
          <div data-crumb="" >
            <span data-compact-brand="" >
              <Brand />
            </span>
            <span>Workspace</span>
            <span data-slash="" >/</span>
            <strong data-crumb-page="" >
              <PageIcon size={15} aria-hidden="true" /> {selected.title}
            </strong>
          </div>
          <div data-bar-controls="" >
            {profile && (
              <a data-console-credit="" href="/console/billing" >
                <Wallet size={16} aria-hidden="true" />
                <span>Credits</span>
                <strong>{creditBalance(profile.balance)}</strong>
              </a>
            )}
            <Button data-command-toggle=""
 variant="outline"
 size="sm"
 ref={paletteTriggerRef}

 onClick={() => setPalette(true)}
 aria-label="Jump to ⌘ K"
 aria-keyshortcuts="Meta+K Control+K"
 >
              <Search size={16} />
              <span>Jump to</span>
              <kbd aria-hidden="true">⌘ K</kbd>
            </Button>
            <span data-console-theme="" >
              <ThemeSwitch choose={(next) => void chooseTheme(next)} />
            </span>
            <WalletControl wallet={signedIn || undefined} cluster={cluster} checkingAccount={checkingAccount} onSignIn={signIn} onSignOut={signOut} />
            <MobileMenuButton
              open={nav.open}
              controls="console-navigation"
              label="workspace menu"
              onClick={nav.toggle}
            />
          </div>
        </header>
        <CommandMenu
          open={palette}
          onClose={() => setPalette(false)}
          pages={visibleItems}
          onToggleTheme={() => {
            const cycle: Theme[] = ["light", "dark", "system"];
            void chooseTheme(cycle[(cycle.indexOf(theme) + 1) % cycle.length]);
          }}
          inviteUrl={inviteUrl}
          returnFocusRef={paletteTriggerRef}
        />
        <main id="console-content" tabIndex={-1} data-console-chat={selected.id === "chat" ? "" : undefined}
          data-console-content={selected.id === "chat" ? undefined : ""}>
          <ConsoleShellContext.Provider value={shell}>
            <SessionContext.Provider value={session}>
              {session.error && (
                <p data-error="" role="alert" >
                  {session.error}
                </p>
              )}
              {serviceEnabled && !profile && selected.id === "chat" && (
                <div data-workspace-setup-invite="" >
                  <Sparkles size={16} aria-hidden />
                  <span>New to Sonnely?</span>
                  <Button variant="ghost" size="sm" className="h-auto min-h-8 px-1 font-medium" onClick={() => setSetupOpen(true)}>
                    Set up your workspace <ArrowUpRight size={14} aria-hidden />
                  </Button>
                </div>
              )}
              {termsRequired && !showSetup && <TermsAcceptance accept={acceptTerms} />}
              {showSetup && (
                <Onboarding
                  wallet={signedIn || undefined}
                  settings={settings.state}
                  cluster={cluster}
                  canFund
                  termsRequired={termsRequired}
                  onSignIn={signIn}
                  onSignOut={signOut}
                  onSaveProfile={saveProfile}
                  onAcceptTerms={acceptTerms}
                  onFinish={finishOnboarding}
                  onChooseTheme={chooseTheme}
                  close={() => {
                    setSetupOpen(false);
                    setDismissedWallet(signedIn || undefined);
                  }}
                />
              )}
              {children}
            </SessionContext.Provider>
          </ConsoleShellContext.Provider>
        </main>
      </div>
      <MobileDock
        items={all.filter(({ id }) => ["chat", "models", "usage"].includes(id))}
        current={selected.id}
        menuOpen={nav.open}
        controls="console-navigation"
        onNavigate={() => nav.setOpen(false)}
        onToggleMenu={nav.toggle}
      />
      </div>
    </ShellSurface>
  );
}

export const SessionContext = createContext<WorkspaceSessionRemote | null>(null);

export function useWorkspaceSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error("console sections render inside ConsoleFrame");
  return session;
}
