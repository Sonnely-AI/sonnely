import { Fragment, type RefObject } from "react";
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
  MessageSquare,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Button } from "@repo/ui";
import type { Section } from "../../../../gen/app__nav.ts";
import { Brand } from "../../shell/brand.tsx";
import { ThemeSwitch, type Theme } from "../../shell/theme.tsx";
import { creditBalance, shorten } from "./bits.tsx";

export const groups = [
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

export const all = groups.flatMap((group) => group.items);

export interface ConsoleProfile {
  wallet: string;
  name: string;
  username: string;
  balance: number;
  referral: string;
  role: "member" | "admin" | "support" | "finance";
}

export function ConsoleRail({
  panelRef,
  open,
  profile,
  groups: railGroups,
  selectedId,
  serviceEnabled,
  onNavigate,
  onChooseTheme,
  onOpenSetup,
}: {
  panelRef: RefObject<HTMLElement | null>;
  open: boolean;
  profile: ConsoleProfile | null;
  groups: typeof groups;
  selectedId: string;
  serviceEnabled: boolean;
  onNavigate: () => void;
  onChooseTheme: (next: Theme) => Promise<boolean>;
  onOpenSetup: () => void;
}) {
  const sidebar = (items: typeof all) =>
    items.map(({ id, title, path, Icon }) => (
      <a key={id} href={path} onClick={onNavigate} aria-current={id === selectedId ? "page" : undefined}>
        <Icon size={18} aria-hidden="true" />
        <span>{title}</span>
      </a>
    ));
  return (
      <aside ref={panelRef} id="console-navigation" data-glass data-console-rail data-open={open ? "true" : undefined}>
        <div data-rail-top>
          <Brand />
          <p data-rail-caption className="font-mono">Developer console</p>
        </div>
        <a data-rail-identity href="/console/settings" onClick={onNavigate}>
          <span data-rail-identity-icon>
            <Wallet size={17} aria-hidden="true" />
          </span>
          <span>
            <strong>{profile ? profile.name || shorten(profile.wallet) : "Your workspace"}</strong>
            <small>{profile?.role === "admin" ? "Administrator" : profile ? "Solana wallet connected" : "Solana wallet access"}</small>
          </span>
        </a>
        <nav aria-label="Workspace navigation" data-rail-nav>
          {railGroups.map((group) => (
            <Fragment key={group.label}>
              <p className="font-mono">{group.label}</p>
              {sidebar(group.items)}
            </Fragment>
          ))}
        </nav>
        <div data-rail-bottom>
          <span data-rail-theme>
            <ThemeSwitch choose={(next) => void onChooseTheme(next)} />
          </span>
          {serviceEnabled && (
            <Button variant="outline" size="sm" onClick={onOpenSetup}>
              <Sparkles size={16} aria-hidden /> Workspace setup
            </Button>
          )}
          <a href="/docs">
            <BookOpen size={17} /> Documentation <ArrowUpRight size={13} />
          </a>
          <a href="/contact">
            <CircleHelp size={17} /> Contact us <ArrowUpRight size={13} />
          </a>
          <a data-rail-balance href="/console/billing">
            <span>Credit balance</span>
            <b>{profile ? creditBalance(profile.balance) : "—"}</b>
          </a>
        </div>
      </aside>
  );
}

