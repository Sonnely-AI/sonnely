import type { Console as ConsoleSettings, Theme as ConsoleTheme } from "../../../../gen/app__console.ts";
import type { Crm } from "../../../../gen/app__admin__crm.ts";
import type { Remote } from "../../remote.ts";
import type { SessionSnapshot } from "../../session.ts";
import { setTheme as applyTheme, type Theme } from "../../shell/theme.tsx";
import { termsVersion } from "./terms-acceptance.tsx";

type CrmProfile = Crm["profiles"][number] | undefined;

function machineTheme(theme: Theme): ConsoleTheme {
  return theme === "light" ? "Light" : theme === "system" ? "System" : "Dark";
}

export function useConsoleActions({
  session,
  settings,
  crm,
  signedIn,
  crmProfile,
}: {
  session: SessionSnapshot;
  settings: Remote<ConsoleSettings>;
  crm: Remote<Crm>;
  signedIn: string;
  crmProfile: CrmProfile;
}) {
  async function signIn(wallet: string) {
    const state = await session.refresh();
    return state?.tag === "SignedIn" && state.wallet === wallet;
  }

  async function signOut() {
    return session.send({ type: "signOut" });
  }

  async function saveCrmProfile(fields: Partial<{ name: string; username: string; onboarding: string; termsVersion: string; termsAcceptedAt: number }>) {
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
  }

  async function saveProfile(name: string, username: string) {
    const deviceChanged = name !== settings.state?.name || username !== settings.state?.username;
    if (deviceChanged && !(await settings.send({ type: "saveProfile", name, username }))) return false;
    const crmChanged = name !== (crmProfile?.name ?? "") || username !== (crmProfile?.username ?? "");
    return !crmChanged || saveCrmProfile({ name, username });
  }

  async function acceptTerms() {
    if (crmProfile?.termsVersion === termsVersion) return true;
    return saveCrmProfile({ termsVersion, termsAcceptedAt: Date.now() });
  }

  async function finishOnboarding(funding: "fund" | "later") {
    return saveCrmProfile({ onboarding: funding });
  }

  async function chooseTheme(next: Theme) {
    applyTheme(next);
    const changed = settings.state?.theme !== machineTheme(next);
    return !changed || settings.send({ type: "chooseTheme", theme: machineTheme(next) });
  }

  return { signIn, signOut, saveProfile, acceptTerms, finishOnboarding, chooseTheme };
}

