// spec/app/console/index.md, "Story: Set up the workspace profile"
import { Fragment, createContext, use, useCallback, useRef, useState, type ReactNode, type Ref } from "react";
import { cn, Button, textLinkClass } from "@repo/ui";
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
import { siteShell, siteSkipLink, workspaceScene } from "../site/ui.ts";
import { AmbientVisualizer } from "../site/motion.tsx";
import { creditBalance, shorten } from "./bits.tsx";
import { CommandMenu } from "./command-menu.tsx";
import { Onboarding } from "./onboarding.tsx";
import { TermsAcceptance, termsVersion } from "./terms-acceptance.tsx";
import { useBillingCluster, WalletControl } from "./wallet.tsx";
import { browserJson } from "../../browser-transport.vibe";

const workspaceRailClass = cn(([
  "flex flex-col sticky top-3 [height:calc(100dvh_-_24px)] [padding:19px_13px_13px] rounded-panel overflow-auto border border-border",
  "motion-safe:data-[console-rail-open]:animate-surface-enter",
  "[@media(width<=720px)]:[inset:auto_10px_calc(80px_+_env(safe-area-inset-bottom))] [@media(width<=720px)]:[max-height:calc(100dvh_-_158px_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] [@media(width<=720px)]:w-auto [@media(width<=720px)]:max-w-115 [@media(width<=720px)]:[margin-inline:auto]",
].join(" ")), ([
  "[backdrop-filter:none] shadow-none",
  "bg-background rounded-none",
  "[@media(width>720px)]:top-2 [@media(width>720px)]:[height:calc(100dvh_-_16px)] [@media(width>720px)]:[padding:15px_12px_12px] [@media(width>720px)]:border-0 [@media(width>720px)]:bg-transparent",
  "[@media(width<=720px)]:hidden [@media(width<=720px)]:fixed [@media(width<=720px)]:z-10 [@media(width<=720px)]:[inset:auto_10px_calc(80px_+_env(safe-area-inset-bottom))] [@media(width<=720px)]:w-auto [@media(width<=720px)]:max-w-115 [@media(width<=720px)]:h-auto [@media(width<=720px)]:[max-height:calc(100dvh_-_158px_-_env(safe-area-inset-top)_-_env(safe-area-inset-bottom))] [@media(width<=720px)]:[margin-inline:auto] [@media(width<=720px)]:[overscroll-behavior:contain] [@media(width<=720px)]:bg-popover",
  "[@media(width<=720px)]:data-[console-rail-open]:flex",
].join(" ")));

const railTopClass = cn(cn("px-2.5 pb-[0.9rem]", "[&_[data-chrome-part='brand']]:text-[19px]"), ([
  "[border-bottom:1px_solid_var(--border)]",
  "[@media(width<=720px)]:hidden",
].join(" ")));

const railIdentityClass = [
  "grid grid-cols-[32px_minmax(0,_1fr)] items-center gap-[9px] min-h-13.5 mt-2.5 p-2",
  "border border-border rounded-control bg-card/78 hover:bg-secondary",
  "[@media(width<=720px)]:mt-0.5",
].join(" ");

const railLinkClass = [
  "my-px flex items-center gap-2.5 min-h-10 rounded-compact border border-transparent px-[11px] py-2 text-[14px]",
  "[transition:background-color_0.16s,_border-color_0.16s,_color_0.16s,_transform_0.18s_var(--ease-standard)]",
  "[@media(width<=720px)]:min-h-11",
].join(" ");

const railFooterLinkClass = "flex items-center gap-2.5 min-h-10 rounded-control px-[11px] py-2 text-[14px] text-muted-foreground hover:bg-secondary hover:text-foreground";

const balanceClass = [
  "grid gap-1 bg-card border border-border rounded-sm mt-3 p-3 hover:bg-secondary hover:text-foreground",
  "[@media(width>720px)]:hidden",
  "[@media(width<=930px)]:grid",
].join(" ");

const workspaceHeaderClass = cn(([
  "sticky top-3 z-6 h-[63px] flex items-center justify-between gap-2 [padding:0_15px_0_20px] rounded-xl border border-border",
  "[@media(width<=365px)]:gap-[5px] [@media(width<=365px)]:[padding-inline:7px]",
  "[@media(width<=720px)]:[padding-inline:11px] [@media(width<=720px)]:h-14.5 [@media(width<=720px)]:top-2",
].join(" ")), ([
  "[backdrop-filter:none] shadow-none",
  "bg-background/78",
  "[@media(prefers-reduced-transparency:reduce),_(prefers-contrast:more)]:bg-background",
  "[@media(width>720px)]:top-2 [@media(width>720px)]:h-[55px] [@media(width>720px)]:border-0 [@media(width>720px)]:[border-bottom:1px_solid_var(--border)] [@media(width>720px)]:[border-radius:var(--radius-md)_var(--radius-md)_0_0]",
  "[@media(width<=720px)]:gap-2 [@media(width<=720px)]:[padding-inline:9px]",
  "[@media(width<=720px)]:[padding-inline:11px] [@media(width<=720px)]:h-14.5 [@media(width<=720px)]:top-2",
].join(" ")));

const desktopCrumb = "[@media(width<=720px)]:hidden";

const compactBrandClass = cn(([
  "hidden text-muted-foreground",
  "[@media(width<=720px)]:[[data-console-part='crumb']_&]:inline-flex",
  "[@media(width<=720px)]:[&_[data-chrome-part='brand-icon']]:grid [@media(width<=720px)]:[&_[data-chrome-part='brand-icon']]:w-[29px] [@media(width<=720px)]:[&_[data-chrome-part='brand-icon']]:h-[29px]",
  "[@media(width<=720px)]:[&_[data-chrome-part='brand']]:gap-1.5 [@media(width<=720px)]:[&_[data-chrome-part='brand']]:text-[17px]",
  "[@media(width<=365px)]:[&_[data-chrome-part='brand-icon']]:w-[25px] [@media(width<=365px)]:[&_[data-chrome-part='brand-icon']]:h-[25px]",
  "[@media(width<=620px)]:[&_[data-chrome-part='brand-wordmark']]:w-17.5",
].join(" ")), ([
  "[@media(width<=820px)]:[&_[data-chrome-part='brand-wordmark']]:w-17.5",
  "[@media(width<=720px)]:[[data-console-part='crumb']_&]:inline-flex",
  "[@media(width<=720px)]:[&_[data-chrome-part='brand-icon']]:grid [@media(width<=720px)]:[&_[data-chrome-part='brand-icon']]:w-[29px] [@media(width<=720px)]:[&_[data-chrome-part='brand-icon']]:h-[29px]",
  "[@media(width<=720px)]:[&_[data-chrome-part='brand']]:gap-1.5 [@media(width<=720px)]:[&_[data-chrome-part='brand']]:text-[17px]",
].join(" ")));

const consoleCreditClass = [
  "inline-flex items-center gap-2 min-h-9.5 px-2.5 border border-border rounded-control text-muted-foreground bg-card hover:bg-secondary",
  "[@media(width<=930px)]:hidden",
].join(" ");

const commandToggleClass = [
  "[@media(width<=720px)]:grid [@media(width<=720px)]:place-items-center [@media(width<=720px)]:w-11",
  "[@media(width<=720px)]:min-h-11 [@media(width<=720px)]:p-0 [@media(721px<=width<=930px)]:[padding-inline:10px]",
].join(" ");

const commandTextClass = "[@media(width<=720px),_(721px<=width<=930px)]:hidden";

const consoleMenuToggleClass = [
  "hidden [@media(width<=720px)]:grid place-items-center w-11 h-11 flex-none p-0",
  "border border-border rounded-md [background:linear-gradient(160deg,_var(--secondary),_var(--card)_70%)] text-foreground shadow-sm",
  "active:bg-accent",
].join(" ");

const mobileMenuStrokeClass = "absolute top-[7px] h-0.5 rounded-pill bg-current [forced-color-adjust:none] motion-safe:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease]";

const workspaceDockClass = cn("hidden border border-border", ([
  "[backdrop-filter:none] shadow-none",
  "[@media(width<=720px)]:bg-background",
  "[@media(width<=720px)]:grid [@media(width<=720px)]:grid-cols-[repeat(4,_minmax(0,_1fr))] [@media(width<=720px)]:gap-[3px] [@media(width<=720px)]:fixed [@media(width<=720px)]:z-11 [@media(width<=720px)]:[inset:auto_9px_calc(9px_+_env(safe-area-inset-bottom))] [@media(width<=720px)]:w-auto [@media(width<=720px)]:max-w-115 [@media(width<=720px)]:[margin-inline:auto] [@media(width<=720px)]:p-[5px] [@media(width<=720px)]:rounded-xl",
].join(" ")));

const dockItemClass = "grid place-items-center content-center gap-[3px] min-w-0 min-h-13 p-0.5 border rounded-md text-[11px] leading-[1.15] text-center";
const dockSelectedClass = "text-foreground bg-accent border-border";
const dockIdleClass = "text-muted-foreground bg-transparent border-transparent";

const workspaceSetupInviteClass = cn("flex flex-wrap items-center [gap:0.4rem_0.65rem] [padding:0.65rem_0.9rem]", ([
  "[&_>_svg]:text-ring",
  "[&_button]:p-0 [&_button]:[background:none] [&_button]:border-0 [&_button]:min-h-8.5",
  "text-[0.82rem] text-muted-foreground",
].join(" ")));

const workspaceFrameClass = cn(cn("contents", ([
  "relative isolate min-h-dvh grid grid-cols-[232px_minmax(0,_1fr)] grid-rows-[minmax(0,_1fr)] gap-3.5 p-3",
  "[&_[data-ambient-visualizer]]:opacity-42",
  "[@media(width<=720px)]:[padding-bottom:calc(88px_+_env(safe-area-inset-bottom))]",
  "[@media(width<=930px)]:grid-cols-[176px_minmax(0,_1fr)]",
  "[@media(width<=720px)]:block [@media(width<=720px)]:p-2",
].join(" "))), ([
  "[--console-control-size:2.75rem] [--console-text:1rem] [--console-caption:0.875rem]  [--workspace-scene-opacity:0.46]",
  "[@media(width>720px)]:gap-0 [@media(width>720px)]:p-2",
  "[&_:is(form_label)]:text-[length:var(--console-caption)]",
  "[@media(width<=720px)]:block [@media(width<=720px)]:p-2 [@media(width<=720px)]:[padding-bottom:calc(88px_+_env(safe-area-inset-bottom))]",
].join(" ")));

const consoleViewportClass = cn(workspaceFrameClass, "[&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:[block-size:max(100dvh,_23rem)]",
  "[@media(width<=720px)]:[&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:flex [@media(width<=720px)]:[&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:flex-col [@media(width<=720px)]:[&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:[block-size:max(100dvh,_calc(27.5rem_+_env(safe-area-inset-bottom)))]");

const workspaceSceneClass = cn(workspaceScene, "[mask-image:radial-gradient(ellipse_96%_85%_at_77%_12%,currentcolor_18%,transparent_91%)]");

const consolePartClass = cn(([
  "[&[data-console-part='console-content']]:max-w-360 [&[data-console-part='console-content']]:[margin:0_auto] [&[data-console-part='console-content']]:[padding:40px_clamp(14px,_3vw,_38px)] [&[data-console-part='console-content']]:grid-cols-[minmax(0,_1fr)] [&[data-console-part='console-content']]:grid [&[data-console-part='console-content']]:gap-[17px]",
  "[&[data-console-part='console-content']_>_:not(.console-title)]:animate-workspace-enter",
  "[&[data-console-part='console-content']_>_:nth-child(n_+_2)]:[animation-delay:0.04s]",
  "[&[data-console-part='console-content']_>_:nth-child(n_+_3)]:[animation-delay:0.08s]",
  "[@media(width<=720px)]:[&[data-console-part='console-content']]:[padding:24px_13px]",
  "[@media(width<=720px)]:[&[data-console-part='console-content']]:[padding-inline:8px]",
].join(" ")), ([
  "[&[data-console-part='console-content']]:max-w-395",
  "[@media(width<=720px)]:[&[data-console-part='console-content']]:[padding:24px_8px]",
].join(" ")));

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
    items.map(({ id, title, path, Icon }) => {
      const active = id === selected.id;
      return (
        <a
          key={id}
          href={path}
          onClick={dismissNavigation}
          aria-current={active ? "page" : undefined}
          className={cn(railLinkClass, active ? "border-ring/42 bg-accent font-610 text-foreground hover:bg-accent" : "text-muted-foreground hover:bg-secondary hover:text-foreground")}
        >
          <Icon size={18} className={active ? "text-ring" : undefined} aria-hidden="true" />
          <span>{title}</span>
        </a>
      );
    });
  return (
    <aside className={workspaceRailClass} ref={attachNavigation} id="console-navigation" data-console-part="rail" data-console-glass="" data-console-rail-open={navOpen ? "" : undefined}>
      <div data-console-part="rail-top" className={railTopClass}>
        <Brand onClick={dismissNavigation} />
        <p className={cn("font-mono", "text-muted-foreground text-[11px] mt-2.5")} data-console-part="rail-caption">Developer console</p>
      </div>
      <a data-console-part="rail-identity" className={railIdentityClass} href="/console/settings" onClick={dismissNavigation}>
        <span data-console-part="rail-identity-icon" className={cn("grid place-items-center aspect-square", "rounded-control text-ring bg-accent")}>
          <Wallet size={17} aria-hidden="true" />
        </span>
        <span>
          <strong className="block truncate text-[0.83rem] font-630">{profile ? profile.name || shorten(profile.wallet) : "Your workspace"}</strong>
          <small className="block truncate text-[0.7rem] text-muted-foreground">{profile?.role === "admin" ? "Administrator" : profile ? "Solana wallet connected" : "Solana wallet access"}</small>
        </span>
      </a>
      <nav aria-label="Workspace navigation" data-console-part="rail-nav" className="mt-[0.3rem] [@media(width<=720px)]:grid [@media(width<=720px)]:grid-cols-[repeat(2,_1fr)]">
        {visibleGroups.map((group) => (
          <Fragment key={group.label}>
            <p className="mt-[9px] px-[11px] pt-2 pb-[5px] font-mono text-[10px] uppercase tracking-section-label text-muted-foreground [@media(width<=720px)]:col-span-full" data-console-part="rail-group-label">{group.label}</p>
            {sidebar(group.items)}
          </Fragment>
        ))}
      </nav>
      <div className="mt-auto pt-[25px] [@media(width<=720px)]:pt-2" data-console-part="rail-bottom">
        <span className="hidden [@media(width<=820px)]:inline-flex" data-console-part="rail-theme">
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
        <a className={railFooterLinkClass} href="/docs" onClick={dismissNavigation}>
          <BookOpen size={17} /> Documentation <ArrowUpRight className="ml-auto" size={13} />
        </a>
        <a className={railFooterLinkClass} href="/contact" onClick={dismissNavigation}>
          <CircleHelp size={17} /> Contact us <ArrowUpRight className="ml-auto" size={13} />
        </a>
        <a className={balanceClass} data-console-part="balance" href="/console/billing" onClick={dismissNavigation}>
          <span className="text-muted-foreground text-[12px]">Credit balance</span>
          <b className="font-mono text-[18px] font-520">{profile ? creditBalance(profile.balance) : "—"}</b>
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
    <header className={cn(workspaceHeaderClass, "[[data-console-part='console-stage']:has([data-console-playground]:not([hidden])_[data-playground-chat])_>_&]:shrink-0")} data-console-part="console-bar" data-console-glass="">
      <div data-console-part="crumb" className="min-w-0 flex items-center gap-2.5 text-[13px]" inert={navOpen}>
        <span className={compactBrandClass} data-console-part="compact-brand">
          <Brand />
        </span>
        <span className={cn(desktopCrumb, "text-muted-foreground")}>Workspace</span>
        <span className={cn(desktopCrumb, "opacity-50")} data-console-part="slash">/</span>
        <strong data-console-part="crumb-page" className={cn(desktopCrumb, "min-w-0 inline-flex items-center gap-[7px]")}>
          <PageIcon className="flex-none text-ring [@media(width<=600px)]:hidden" size={15} aria-hidden="true" /> {selected.title}
        </strong>
      </div>
      <div className="flex items-center gap-2.5 text-[13px] [@media(width<=720px)]:gap-[5px]" data-console-part="bar-controls">
        <div className="contents" inert={navOpen}>
          {profile && (
            <a href="/console/billing" data-console-part="console-credit" className={consoleCreditClass}>
              <Wallet size={16} aria-hidden="true" />
              <span>Credits</span>
              <strong className="text-foreground tabular-nums">{creditBalance(profile.balance)}</strong>
            </a>
          )}
          <Button className={commandToggleClass}
            type="button"
            variant="outline"
            size="sm"
            data-console-part="command-toggle"
            onClick={showPalette}
            aria-label="Jump to ⌘ K"
            aria-keyshortcuts="Meta+K Control+K"
          >
            <Search size={16} />
            <span className={commandTextClass}>Jump to</span>
            <kbd className={commandTextClass} aria-hidden="true">⌘ K</kbd>
          </Button>
          <span className="inline-flex [@media(width<=820px)]:hidden" data-console-part="console-theme">
            <ThemeSwitch choose={(next) => void chooseTheme(next)} />
          </span>
          <WalletControl wallet={signedIn || undefined} cluster={cluster} checkingAccount={checkingAccount} onSignIn={signIn} onSignOut={signOut} />
        </div>
        <Button variant="ghost" size="auto"
          type="button"
          data-console-part="console-menu-toggle" className={cn(consoleMenuToggleClass, navOpen && "border-ring/42 [background:linear-gradient(160deg,_var(--accent),_var(--card)_85%)] text-ring")} data-console-menu-control=""
          aria-expanded={navOpen}
          aria-controls="console-navigation"
          aria-label={navOpen ? "Close workspace menu" : "Open workspace menu"}
          onClick={(event) => toggleNavigation(event.currentTarget)}
        >
          <span className="relative w-5 h-4" data-console-part="mobile-menu-glyph" aria-hidden="true">
            <span className={cn(mobileMenuStrokeClass, "inset-x-px", navOpen ? "[transform:rotate(45deg)]" : "[transform:translateY(-5px)]")} />
            <span className={cn(mobileMenuStrokeClass, "inset-x-[3px]", navOpen && "opacity-0 [transform:scaleX(0.5)]")} />
            <span className={cn(mobileMenuStrokeClass, "inset-x-px", navOpen ? "[transform:rotate(-45deg)]" : "[transform:translateY(5px)]")} />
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
    <nav className={workspaceDockClass} data-console-part="mobile-dock" data-console-glass="" aria-label="Quick workspace navigation">
      {all
        .filter(({ id }) => ["chat", "models", "usage"].includes(id))
        .map(({ id, path, Icon, title }) => (
          <a className={cn(dockItemClass, id === selected.id ? dockSelectedClass : dockIdleClass)} key={id} href={path} data-console-part="dock-item" aria-current={id === selected.id ? "page" : undefined} onClick={dismissNavigation}>
            <Icon size={20} aria-hidden />
            <span>{title}</span>
          </a>
        ))}
      <Button className={cn(dockItemClass, navOpen ? cn(dockSelectedClass, "hover:text-foreground") : dockIdleClass)} variant="ghost" size="auto" data-console-part="dock-item" type="button" aria-expanded={navOpen} aria-controls="console-navigation" onClick={(event) => toggleNavigation(event.currentTarget)}>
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

/**
 * @model spec/app/console/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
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
        <div data-console-part="workspace-setup-invite" className={workspaceSetupInviteClass}>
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
    <div className={siteShell} ref={attachConsole} data-site-shell="" data-area="console" data-theme={theme} data-motion={motion ? "on" : "off"}>
      <div data-console-part="console" className={consoleViewportClass}>
      <a className={siteSkipLink} href="#console-content" data-console-part="skip" inert={navOpen}>
        Skip to workspace
      </a>
      <div className={workspaceSceneClass} data-console-part="workspace-scene" aria-hidden="true" />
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
      {navOpen && <Button className={cn("hidden", "[@media(width<=720px)]:block [@media(width<=720px)]:fixed [@media(width<=720px)]:z-5 [@media(width<=720px)]:inset-0 [@media(width<=720px)]:[border:none] [@media(width<=720px)]:[touch-action:none] [@media(width<=720px)]:bg-console-dialog-scrim/54")} variant="ghost" size="auto" type="button" data-console-part="nav-scrim" tabIndex={-1} aria-hidden="true" onPointerDown={(event) => event.preventDefault()} onClick={closeNavigation} />}
      <div className={cn(cn("min-w-0", "[@media(width>720px)]:border [@media(width>720px)]:border-border [@media(width>720px)]:rounded-lg"), "[&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:flex [&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:flex-col [&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:[min-block-size:0] [&:has([data-console-playground]:not([hidden])_[data-playground-chat])]:[flex:1]")} ref={attachStage} data-console-part="console-stage">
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
        <main className={cn(consolePartClass, "[&[data-console-part='console-chat']:has([data-console-playground]:not([hidden])_[data-playground-chat])]:flex [&[data-console-part='console-chat']:has([data-console-playground]:not([hidden])_[data-playground-chat])]:flex-col [&[data-console-part='console-chat']:has([data-console-playground]:not([hidden])_[data-playground-chat])]:[min-block-size:0] [&[data-console-part='console-chat']:has([data-console-playground]:not([hidden])_[data-playground-chat])]:[flex:1]")} id="console-content" tabIndex={-1} data-console-part={selected.id === "chat" ? "console-chat" : "console-content"} inert={navOpen}>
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
