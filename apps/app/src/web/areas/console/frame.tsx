// spec/app/console/index.md, "Story: Set up the workspace profile"
import { Fragment, createContext, use, useCallback, useRef, useState, type ReactNode, type Ref } from "react";
import { Button, textLinkClass } from "@repo/ui";
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  CircleHelp,
  Cpu,
  Files,
  KeyRound,
  LifeBuoy,
  List,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import type { Section } from "../../../../gen/app__nav.ts";
import type { Console as ConsoleSettings, Theme as ConsoleTheme } from "../../../../gen/app__console.ts";
import { balanceOf, type Ledger } from "../../../../gen/app__billing__ledger.ts";
import type { Referrals as ReferralState } from "../../../../gen/app__admin__referrals.ts";
import type { Crm } from "../../../../gen/app__admin__crm.ts";
import { useRemote, type Remote } from "../../remote.ts";
import { useSession, type SessionSnapshot, type WorkspaceSession } from "../../session.ts";
import { Brand, ThemeSwitch, setTheme as applyTheme, useAmbientMotion, useTheme, type Theme } from "../site/chrome.tsx";
import { AmbientVisualizer } from "../site/motion.tsx";
import { creditBalance, shorten } from "./bits.tsx";
import { CommandMenu } from "./command-menu.tsx";
import { Onboarding } from "./onboarding.tsx";
import { TermsAcceptance, termsVersion } from "./terms-acceptance.tsx";
import { useBillingCluster, WalletControl } from "./wallet.tsx";
import { browserJson } from "../../browser-transport.vibe";
import "./console.css";

export type { WorkspaceSession };

const groups = [
  {
    label: "Inference",
    items: [
      { section: "Chat" as Section, id: "chat", title: "Playground", path: "/console/chat", Icon: MessageSquare },
      { section: "Catalog" as Section, id: "models", title: "Models", path: "/console/models", Icon: Cpu },
      { section: "Keys" as Section, id: "keys", title: "API keys", path: "/console/keys", Icon: KeyRound },
      { section: "Usage" as Section, id: "usage", title: "Usage", path: "/console/usage", Icon: Activity },
      { section: "Logs" as Section, id: "logs", title: "Request logs", path: "/console/logs", Icon: List },
      { section: "Batch" as Section, id: "batch", title: "Batch", path: "/console/batch", Icon: Files },
    ],
  },
  {
    label: "Workspace",
    items: [
      { section: "Billing" as Section, id: "billing", title: "Billing", path: "/console/billing", Icon: Wallet },
      { section: "Teams" as Section, id: "teams", title: "Teams", path: "/console/teams", Icon: Users },
      { section: "Referrals" as Section, id: "referrals", title: "Referrals", path: "/console/referrals", Icon: Users },
      { section: "Support" as Section, id: "support", title: "Support", path: "/console/support", Icon: LifeBuoy },
      { section: "Admin" as Section, id: "admin", title: "Admin", path: "/console/admin", Icon: ShieldCheck },
      { section: "Settings" as Section, id: "settings", title: "Settings", path: "/console/settings", Icon: Settings },
    ],
  },
];

const all = groups.flatMap((group) => group.items);

function walletBalance(ledger: Ledger | undefined, wallet: string) {
  return ledger ? balanceOf(ledger, wallet) : 0;
}

const referralCookie = "sonnely_referral";

function readReferralCookie() {
  const prefix = referralCookie + "=";
  try {
    const entry = document.cookie.split(";").map((value) => value.trimStart()).find((value) => value.startsWith(prefix));
    return entry ? decodeURIComponent(entry.slice(prefix.length)) : "";
  } catch {
    return "";
  }
}

// spec/app/admin/referrals.md, "Story: Invite a wallet"
function pendingInvite() {
  const url = new URL(window.location.href);
  const incoming = url.searchParams.get("ref");
  const parked = readReferralCookie();
  const code = incoming || parked;
  if (!code) return "";
  if (code !== parked) {
    const secure = url.protocol === "https:" ? "; Secure" : "";
    try {
      document.cookie = `${referralCookie}=${encodeURIComponent(code)}; Path=/; SameSite=Lax${secure}`;
    } catch {
      return "";
    }
    if (readReferralCookie() !== code) return "";
  }
  if (incoming) {
    url.searchParams.delete("ref");
    window.history.replaceState(window.history.state, "", url);
  }
  return code;
}

function machineTheme(theme: Theme): ConsoleTheme {
  return theme === "light" ? "Light" : theme === "system" ? "System" : "Dark";
}

const operatorRoles = { Admin: "admin", Support: "support", Finance: "finance", Member: "member" } as const;

export interface ConsoleProfile {
  wallet: string;
  name: string;
  username: string;
  balance: number;
  referral: string;
  role: "member" | "admin" | "support" | "finance";
}

export type WorkspaceSessionRemote = SessionSnapshot;

export interface ConsoleShell {
  session: WorkspaceSessionRemote;
  settings: Remote<ConsoleSettings>;
  ledger: Remote<Ledger>;
  referrals: Remote<ReferralState>;
  crm: Remote<Crm>;
  profile: ConsoleProfile | null;
  termsRequired: boolean;
  playgroundNotices: ReactNode;
  theme: Theme;
  motion: boolean;
  signIn: (wallet: string) => Promise<boolean>;
  signOut: () => Promise<boolean>;
  saveProfile: (name: string, username: string) => Promise<boolean>;
  acceptTerms: () => Promise<boolean>;
  finishOnboarding: (funding: "fund" | "later") => Promise<boolean>;
  chooseTheme: (theme: Theme) => Promise<boolean>;
}

const ConsoleShellContext = createContext<ConsoleShell | null>(null);

export function useConsoleShell() {
  const shell = use(ConsoleShellContext);
  if (!shell) throw new Error("console shell surfaces render inside ConsoleFrame");
  return shell;
}

type ConsoleDestination = (typeof all)[number];

function ConsoleRail({
  attachNavigation, navOpen, visibleGroups, selected, profile, serviceEnabled, dismissNavigation, chooseTheme, openSetup,
}: {
  attachNavigation: Ref<HTMLElement>;
  navOpen: boolean;
  visibleGroups: typeof groups;
  selected: ConsoleDestination;
  profile: ConsoleProfile | null;
  serviceEnabled: boolean;
  dismissNavigation: () => void;
  chooseTheme: ConsoleShell["chooseTheme"];
  openSetup: () => void;
}) {
  const sidebar = (items: typeof all) =>
    items.map(({ id, title, path, Icon }) => (
      <a key={id} href={path} onClick={dismissNavigation} aria-current={id === selected.id ? "page" : undefined}>
        <Icon size={18} aria-hidden="true" />
        <span>{title}</span>
      </a>
    ));
  return (
    <aside ref={attachNavigation} id="console-navigation" data-console-part="rail" data-console-glass="" data-console-rail-open={navOpen ? "" : undefined}>
      <div data-console-part="rail-top" className="px-2.5 pb-[0.9rem]">
        <Brand onClick={dismissNavigation} />
        <p className="font-mono" data-console-part="rail-caption">Developer console</p>
      </div>
      <a data-console-part="rail-identity" className="grid grid-cols-[32px_minmax(0,_1fr)] gap-[9px] items-center min-h-13.5 mt-2.5 p-2" href="/console/settings" onClick={dismissNavigation}>
        <span data-console-part="rail-identity-icon" className="grid place-items-center aspect-square">
          <Wallet size={17} aria-hidden="true" />
        </span>
        <span>
          <strong>{profile ? profile.name || shorten(profile.wallet) : "Your workspace"}</strong>
          <small>{profile?.role === "admin" ? "Administrator" : profile ? "Solana wallet connected" : "Solana wallet access"}</small>
        </span>
      </a>
      <nav aria-label="Workspace navigation" data-console-part="rail-nav" className="mt-[0.3rem]">
        {visibleGroups.map((group) => (
          <Fragment key={group.label}>
            <p className="font-mono" data-console-part="rail-group-label">{group.label}</p>
            {sidebar(group.items)}
          </Fragment>
        ))}
      </nav>
      <div data-console-part="rail-bottom">
        <span data-console-part="rail-theme">
          <ThemeSwitch choose={(next) => void chooseTheme(next)} />
        </span>
        {serviceEnabled && (
          <Button type="button" variant="outline" size="sm" data-console-part="rail-setup" onClick={() => {
            dismissNavigation();
            openSetup();
          }}>
            <Sparkles size={16} aria-hidden /> Workspace setup
          </Button>
        )}
        <a href="/docs" onClick={dismissNavigation}>
          <BookOpen size={17} /> Documentation <ArrowUpRight size={13} />
        </a>
        <a href="/contact" onClick={dismissNavigation}>
          <CircleHelp size={17} /> Contact us <ArrowUpRight size={13} />
        </a>
        <a data-console-part="balance" href="/console/billing" onClick={dismissNavigation}>
          <span>Credit balance</span>
          <b>{profile ? creditBalance(profile.balance) : "—"}</b>
        </a>
      </div>
    </aside>
  );
}

function ConsoleHeader({
  selected, profile, chooseTheme, signedIn, cluster, checkingAccount, signIn, signOut, navOpen, toggleNavigation, showPalette,
}: {
  selected: ConsoleDestination;
  profile: ConsoleProfile | null;
  chooseTheme: ConsoleShell["chooseTheme"];
  signedIn: string;
  cluster: ReturnType<typeof useBillingCluster>;
  checkingAccount: boolean;
  signIn: ConsoleShell["signIn"];
  signOut: ConsoleShell["signOut"];
  navOpen: boolean;
  toggleNavigation: (trigger: HTMLButtonElement) => void;
  showPalette: () => void;
}) {
  const PageIcon = selected.Icon;
  return (
    <header data-console-part="console-bar" data-console-glass="">
      <div data-console-part="crumb" className="min-w-0" inert={navOpen}>
        <span data-console-part="compact-brand">
          <Brand />
        </span>
        <span>Workspace</span>
        <span data-console-part="slash">/</span>
        <strong data-console-part="crumb-page" className="min-w-0 inline-flex items-center gap-[7px]">
          <PageIcon size={15} aria-hidden="true" /> {selected.title}
        </strong>
      </div>
      <div data-console-part="bar-controls">
        <div className="contents" inert={navOpen}>
          {profile && (
            <a href="/console/billing" data-console-part="console-credit" className="inline-flex items-center gap-2 min-h-9.5 px-2.5">
              <Wallet size={16} aria-hidden="true" />
              <span>Credits</span>
              <strong>{creditBalance(profile.balance)}</strong>
            </a>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-console-part="command-toggle"
            onClick={showPalette}
            aria-label="Jump to ⌘ K"
            aria-keyshortcuts="Meta+K Control+K"
          >
            <Search size={16} />
            <span>Jump to</span>
            <kbd aria-hidden="true">⌘ K</kbd>
          </Button>
          <span data-console-part="console-theme">
            <ThemeSwitch choose={(next) => void chooseTheme(next)} />
          </span>
          <WalletControl wallet={signedIn || undefined} cluster={cluster} checkingAccount={checkingAccount} onSignIn={signIn} onSignOut={signOut} />
        </div>
        <Button variant="ghost" size="auto"
          type="button"
          data-console-part="console-menu-toggle" className="hidden" data-console-menu-control=""
          aria-expanded={navOpen}
          aria-controls="console-navigation"
          aria-label={navOpen ? "Close workspace menu" : "Open workspace menu"}
          onClick={(event) => toggleNavigation(event.currentTarget)}
        >
          <span data-console-part="mobile-menu-glyph" aria-hidden="true">
            <span />
          </span>
        </Button>
      </div>
    </header>
  );
}

function ConsoleDock({
  selected, navOpen, dismissNavigation, toggleNavigation,
}: {
  selected: ConsoleDestination;
  navOpen: boolean;
  dismissNavigation: () => void;
  toggleNavigation: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <nav data-console-part="mobile-dock" data-console-glass="" aria-label="Quick workspace navigation">
      {all
        .filter(({ id }) => ["chat", "models", "usage"].includes(id))
        .map(({ id, path, Icon, title }) => (
          <a key={id} href={path} data-console-part="dock-item" aria-current={id === selected.id ? "page" : undefined} onClick={dismissNavigation}>
            <Icon size={20} aria-hidden />
            <span>{title}</span>
          </a>
        ))}
      <Button variant="ghost" size="auto" data-console-part="dock-item" type="button" aria-expanded={navOpen} aria-controls="console-navigation" onClick={(event) => toggleNavigation(event.currentTarget)}>
        <Menu size={20} aria-hidden />
        <span>All pages</span>
      </Button>
    </nav>
  );
}

function useInviteCapture(signedIn: string) {
  const inFlightRef = useRef(new Set<string>());
  return useCallback((stage: HTMLDivElement | null) => {
    if (!stage) return;
    const code = pendingInvite();
    if (!signedIn || !code) return;
    const request = JSON.stringify([signedIn, code]);
    if (inFlightRef.current.has(request)) return;
    inFlightRef.current.add(request);
    void browserJson("/api/session/referral", { method: "POST", value: {} })
      .catch(() => undefined)
      .finally(() => inFlightRef.current.delete(request));
  }, [signedIn]);
}

export function ConsoleFrame({ section, children }: { section: Section; children: ReactNode }) {
  const session = useSession();
  const settings = useRemote("console");
  const ledger = useRemote("billing-ledger");
  const referrals = useRemote("admin-referrals");
  const admin = useRemote("admin");
  const crm = useRemote("admin-crm");
  const theme = useTheme();
  const motion = useAmbientMotion();
  const [palette, setPalette] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [dismissedWallet, setDismissedWallet] = useState<string>();
  const navToggleRef = useRef<HTMLButtonElement>(null);
  const selected = all.find((item) => item.section === section) ?? all[0];
  const signedIn = session.state?.tag === "SignedIn" ? session.state.wallet : "";
  const referral = signedIn ? referrals.state?.codes.find((code) => code.owner === signedIn)?.code ?? "" : "";
  const roster = admin.state?.ops.roster;
  const operator = signedIn ? roster?.find((row) => row.wallet === signedIn) : undefined;
  const bootstrapOperator = Boolean(signedIn && admin.state && roster?.length === 0);
  const role: ConsoleProfile["role"] = operator ? operatorRoles[operator.role] : bootstrapOperator ? "admin" : "member";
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

  const attachConsole = useCallback((root: HTMLDivElement | null) => {
    if (!root) return;
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (!navOpen) setPalette((isOpen) => !isOpen);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [navOpen]);

  const attachStage = useInviteCapture(signedIn);

  const closeNavigation = useCallback(() => {
    setNavOpen(false);
    navToggleRef.current?.focus({ preventScroll: true });
  }, []);

  const attachNavigation = useCallback((panel: HTMLElement | null) => {
    if (!navOpen || !panel) return;
    const navigation = panel;
    const drawerViewport = matchMedia("(width <= 720px)");
    (navigation.querySelector<HTMLAnchorElement>("[aria-current='page']") ?? navigation.querySelector<HTMLAnchorElement>("nav a"))?.focus();
    function handleNavigationKey(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeNavigation();
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...navigation.querySelectorAll<HTMLElement>("a[href], :is(button, select):not([disabled])")].filter((element) => element.checkVisibility());
      if (focusable.length === 0) return;
      const current = focusable.findIndex((element) => element === document.activeElement);
      const next = event.shiftKey
        ? (current <= 0 ? focusable.length - 1 : current - 1)
        : (current + 1) % focusable.length;
      event.preventDefault();
      focusable[next]?.focus();
    }
    function handleViewportChange({ matches }: MediaQueryListEvent) {
      if (!matches) setNavOpen(false);
    }
    document.addEventListener("keydown", handleNavigationKey);
    drawerViewport.addEventListener("change", handleViewportChange);
    return () => {
      document.removeEventListener("keydown", handleNavigationKey);
      drawerViewport.removeEventListener("change", handleViewportChange);
    };
  }, [closeNavigation, navOpen]);

  function toggleNavigation(trigger: HTMLButtonElement) {
    navToggleRef.current = trigger;
    if (navOpen) closeNavigation();
    else setNavOpen(true);
  }

  async function signIn(wallet: string) {
    const state = await session.refresh();
    return state?.tag === "SignedIn" && state.wallet === wallet;
  }

  async function signOut() {
    return session.send({ type: "signOut" });
  }

  const saveCrmProfile = useCallback(async (fields: Partial<{ name: string; username: string; onboarding: string; termsVersion: string; termsAcceptedAt: number }>) => {
    if (!signedIn) return false;
    const now = Date.now();
    return crm.send({
      type: "saveProfile",
      wallet: signedIn,
      name: fields.name ?? crmProfile?.name ?? "",
      username: fields.username ?? crmProfile?.username ?? "",
      joined: crmProfile?.joined ?? now,
      onboarding: fields.onboarding ?? crmProfile?.onboarding ?? "pending",
      termsVersion: fields.termsVersion ?? crmProfile?.termsVersion ?? "",
      termsAcceptedAt: fields.termsAcceptedAt ?? crmProfile?.termsAcceptedAt ?? 0,
      inviter: crmProfile?.inviter ?? "",
      now,
    });
  }, [crm, crmProfile, signedIn]);

  async function saveProfile(name: string, username: string) {
    const deviceChanged = name !== settings.state?.name || username !== settings.state?.username;
    if (deviceChanged && !(await settings.send({ type: "saveProfile", name, username }))) return false;
    const crmChanged = name !== (crmProfile?.name ?? "") || username !== (crmProfile?.username ?? "");
    return !crmChanged || saveCrmProfile({ name, username });
  }

  const acceptTerms = useCallback(async () => {
    if (crmProfile?.termsVersion === termsVersion) return true;
    return saveCrmProfile({ termsVersion, termsAcceptedAt: Date.now() });
  }, [crmProfile, saveCrmProfile]);

  async function finishOnboarding(funding: "fund" | "later") {
    return saveCrmProfile({ onboarding: funding });
  }

  async function chooseTheme(next: Theme) {
    applyTheme(next);
    const changed = settings.state?.theme !== machineTheme(next);
    return !changed || settings.send({ type: "chooseTheme", theme: machineTheme(next) });
  }

  const showSetup = Boolean(serviceEnabled && (setupOpen || (signedIn && crmProfile?.onboarding === "pending" && signedIn !== dismissedWallet)));
  const notices = (
    <>
      {session.error && <p role="alert" className="text-sm text-destructive">{session.error}</p>}
      {serviceEnabled && !profile && selected.id === "chat" && (
        <div data-console-part="workspace-setup-invite" className="flex flex-wrap items-center [gap:0.4rem_0.65rem] [padding:0.65rem_0.9rem]">
          <Sparkles size={16} aria-hidden />
          <span>New to Sonnely?</span>
          <Button variant="ghost" size="auto" type="button" className={textLinkClass} data-console-part="text-link" onClick={() => setSetupOpen(true)}>
            Set up your workspace <ArrowUpRight size={14} aria-hidden />
          </Button>
        </div>
      )}
      {termsRequired && !showSetup && <TermsAcceptance accept={acceptTerms} />}
    </>
  );
  const shell: ConsoleShell = {
    session,
    settings,
    ledger,
    referrals,
    crm,
    profile,
    termsRequired,
    playgroundNotices: selected.id === "chat" ? notices : null,
    theme,
    motion,
    signIn,
    signOut,
    saveProfile,
    acceptTerms,
    finishOnboarding,
    chooseTheme,
  };
  const visibleGroups = groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.id !== "admin" || (profile?.role ?? "member") !== "member"),
    }))
    .filter((group) => group.items.length > 0);
  const visibleItems = visibleGroups.flatMap((group) => group.items);
  const inviteUrl = profile?.referral ? `${window.location.origin}/console?ref=${profile.referral}` : undefined;
  return (
    <div ref={attachConsole} data-site-shell="" data-area="console" data-theme={theme} data-motion={motion ? "on" : "off"}>
      <div data-console-part="console" className="contents">
      <a href="#console-content" data-console-part="skip" inert={navOpen}>
        Skip to workspace
      </a>
      <div data-console-part="workspace-scene" aria-hidden="true" />
      <ConsoleRail
        attachNavigation={attachNavigation}
        navOpen={navOpen}
        visibleGroups={visibleGroups}
        selected={selected}
        profile={profile}
        serviceEnabled={serviceEnabled}
        dismissNavigation={() => setNavOpen(false)}
        chooseTheme={chooseTheme}
        openSetup={() => setSetupOpen(true)}
      />
      {navOpen && <Button variant="ghost" size="auto" type="button" data-console-part="nav-scrim" tabIndex={-1} aria-hidden="true" onPointerDown={(event) => event.preventDefault()} onClick={closeNavigation} />}
      <div ref={attachStage} data-console-part="console-stage">
        <ConsoleHeader
          selected={selected}
          profile={profile}
          chooseTheme={chooseTheme}
          signedIn={signedIn}
          cluster={cluster}
          checkingAccount={checkingAccount}
          signIn={signIn}
          signOut={signOut}
          navOpen={navOpen}
          toggleNavigation={toggleNavigation}
          showPalette={() => setPalette(true)}
        />
        <CommandMenu
          open={palette}
          onClose={() => setPalette(false)}
          pages={visibleItems}
          onToggleTheme={() => {
            const cycle: Theme[] = ["light", "dark", "system"];
            void chooseTheme(cycle[(cycle.indexOf(theme) + 1) % cycle.length]);
          }}
          inviteUrl={inviteUrl}
        />
        <main id="console-content" tabIndex={-1} data-console-part={selected.id === "chat" ? "console-chat" : "console-content"} inert={navOpen}>
          <ConsoleShellContext value={shell}>
            <SessionContext value={session}>
              {selected.id !== "chat" && notices}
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
            </SessionContext>
          </ConsoleShellContext>
        </main>
      </div>
      <ConsoleDock selected={selected} navOpen={navOpen} dismissNavigation={() => setNavOpen(false)} toggleNavigation={toggleNavigation} />
      <AmbientVisualizer motion={motion} theme={theme} />
      </div>
    </div>
  );
}

const SessionContext = createContext<WorkspaceSessionRemote | null>(null);

export function useWorkspaceSession() {
  const session = use(SessionContext);
  if (!session) throw new Error("console sections render inside ConsoleFrame");
  return session;
}
