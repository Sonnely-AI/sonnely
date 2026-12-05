import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  KeyRound,
  LayoutDashboard,
  Landmark,
  LifeBuoy,
  ListTree,
  ScrollText,
  Siren,
  UserCog,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AdminArea } from "./areas.ts";
import { AdminAnalytics } from "./analytics.tsx";
import { AdminCrm } from "./crm/index.tsx";
import { AdminLogs } from "./audit.tsx";
import { AdminOperators } from "./operators.tsx";
import { AdminPayouts } from "./payouts.tsx";
import { AdminKeys } from "./keys.tsx";
import { AdminIncidents } from "./incidents.tsx";

export type AdminTab = {
  id: AdminArea;
  label: string;
  group?: "Customers" | "Operations" | "Insights";
  Icon: LucideIcon;
  render?: (wallet: string) => ReactNode;
};

export const adminTabs: AdminTab[] = [
  { id: "overview", label: "Overview", Icon: LayoutDashboard },
  {
    id: "customers",
    label: "Customers",
    group: "Customers",
    Icon: Users,
    render: (wallet) => <AdminCrm view="customers" key={wallet + ":customers"} />,
  },
  {
    id: "support",
    label: "Support",
    group: "Customers",
    Icon: LifeBuoy,
    render: (wallet) => <AdminCrm view="support" key={wallet + ":support"} />,
  },
  {
    id: "traces",
    label: "Traces",
    group: "Customers",
    Icon: ListTree,
    render: (wallet) => <AdminCrm view="traces" key={wallet + ":traces"} />,
  },
  {
    id: "operators",
    label: "Operators",
    group: "Operations",
    Icon: UserCog,
    render: (wallet) => <AdminOperators key={wallet} />,
  },
  {
    id: "incidents",
    label: "Incidents",
    group: "Operations",
    Icon: Siren,
    render: () => <AdminIncidents />,
  },
  {
    id: "keys",
    label: "Keys",
    group: "Operations",
    Icon: KeyRound,
    render: () => <AdminKeys />,
  },
  {
    id: "payouts",
    label: "Payouts",
    group: "Operations",
    Icon: Landmark,
    render: () => <AdminPayouts />,
  },
  {
    id: "analytics",
    label: "Analytics",
    group: "Insights",
    Icon: BarChart3,
    render: (wallet) => <AdminAnalytics key={wallet} />,
  },
  {
    id: "logs",
    label: "Logs",
    group: "Insights",
    Icon: ScrollText,
    render: (wallet) => <AdminLogs key={wallet} />,
  },
];
