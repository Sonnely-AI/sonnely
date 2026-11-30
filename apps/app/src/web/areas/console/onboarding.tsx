// spec/app/console/index.md, "Story: Set up the workspace profile"
import { Button, Input } from "@repo/ui";
import { Activity, ArrowLeft, ArrowRight, Check, KeyRound, MessageSquare, Wallet, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { Console } from "../../../../gen/app__console.ts";
import { ThemeSwitch, type Theme } from "../site/chrome.tsx";
import { TermsAcceptance } from "./terms-acceptance.tsx";
import { WalletControl } from "./wallet.tsx";

const tour = [
  { name: "Playground", detail: "Compare models and send a private inference request.", href: "/console/chat", Icon: MessageSquare },
  { name: "Usage", detail: "See tokens, charges, and request references.", href: "/console/usage", Icon: Activity },
  { name: "API keys", detail: "Connect your app with a key and a budget.", href: "/console/keys", Icon: KeyRound },
] as const;

function focusHeading(element: HTMLHeadingElement | null) {
  element?.focus();
}

export function Onboarding({
  wallet,
  settings,
  cluster,
  canFund,
  termsRequired = false,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onAcceptTerms,
  onFinish,
  onChooseTheme,
  close,
}: {
  wallet?: string;
  settings: Console | undefined;
  cluster: "mainnet" | "devnet";
  canFund: boolean;
  termsRequired?: boolean;
  onSignIn: (wallet: string) => Promise<boolean>;
  onSignOut: () => Promise<boolean>;
  onSaveProfile: (name: string, username: string) => Promise<boolean>;
  onAcceptTerms: () => Promise<boolean>;
  onFinish: (funding: "fund" | "later") => Promise<boolean>;
  onChooseTheme: (theme: Theme) => Promise<boolean>;
  close: () => void;
}) {
  const [screen, setScreen] = useState<"profile" | "funding" | "tour">("profile");
  const [page, setPage] = useState(0);
  const [name, setName] = useState(settings?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const step = !wallet ? "wallet" : termsRequired ? "terms" : screen;
  const progress = step === "wallet" || step === "terms" ? 0 : step === "profile" ? 1 : 2;
  const active = tour[page];
  const ActiveIcon = active.Icon;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const trimmed = name.trim();
      if (trimmed && trimmed !== settings?.name && !(await onSaveProfile(trimmed, settings?.username ?? ""))) {
        throw new Error("Could not save your profile.");
      }
      setScreen("funding");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  async function finish(funding: "fund" | "later", href: string) {
    setBusy(true);
    setError("");
    const finished = await onFinish(funding);
    if (!finished) {
      setBusy(false);
      setError("Could not save your setup choice. Check your connection and try again.");
      return;
    }
    close();
    window.location.assign(href);
  }

  const heading = {
    wallet: "Set up your workspace",
    terms: "Review the terms",
    profile: "What should we call you?",
    funding: canFund ? "Add your first credits" : "You’re ready to explore",
    tour: active.name,
  }[step];

  return (
    <dialog
      ref={(element) => {
        if (element && !element.open) element.showModal();
      }}
      data-onboarding-part="dialog" className="p-0 w-[min(920px,_calc(100vw_-_2rem))] max-h-[calc(100dvh_-_2rem)] m-auto overflow-auto"
      aria-labelledby="onboarding-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <div data-onboarding-part="shell" className="grid grid-cols-[minmax(260px,_0.9fr)_minmax(0,_1.1fr)] min-h-109.5">
        <aside data-onboarding-part="scene" className="flex flex-col justify-between min-h-full relative isolate overflow-hidden p-[1.6rem]" aria-hidden="true">
          <div data-onboarding-part="brand" className="pointer-events-none w-fit">
            <span data-onboarding-part="brand-icon" />
            <span data-onboarding-part="brand-wordmark" />
          </div>
          <div data-onboarding-part="stage" className="grid gap-6 [padding-block:1rem_0]">
            <div data-onboarding-part="orbit" className="grid place-items-center justify-self-center w-38 aspect-square relative isolate">
              <div data-onboarding-part="orbit-core" className="grid place-items-center w-[4.9rem] aspect-square">
                <ActiveIcon size={36} strokeWidth={1.4} />
              </div>
            </div>
            <div data-onboarding-part="nodes" className="grid gap-[0.3rem]">
              {tour.map(({ name, Icon }, index) => (
                <div key={name} data-current={index === page}>
                  <Icon size={15} />
                  <span>{name}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>
        <div data-onboarding-part="content" className="flex flex-col min-w-0 p-[clamp(1.25rem,_4vw,_2.65rem)]">
          <header data-onboarding-part="toolbar" className="flex justify-between items-center gap-[0.65rem]">
            <ol aria-label="Setup progress" data-onboarding-part="progress" className="m-0 p-0 flex flex-wrap items-center [gap:0.35rem_0.8rem] list-none">
              {["Connect", "Profile", "Get started"].map((label, index) => (
                <li key={label} aria-current={index === progress ? "step" : undefined} data-done={index < progress}>
                  {index < progress && <Check size={12} aria-hidden />}
                  {label}
                </li>
              ))}
            </ol>
            <div data-onboarding-part="toolbar-controls" className="flex items-center flex-none gap-[0.45rem]">
              <ThemeSwitch choose={(next) => void onChooseTheme(next)} />
              <Button variant="ghost" size="auto" data-onboarding-part="close" className="grid place-items-center min-w-11 min-h-11" type="button" onClick={close} disabled={busy} aria-label="Close setup">
                <X size={19} />
              </Button>
            </div>
          </header>
          <div data-onboarding-part="step" className="my-auto [padding-block:1.6rem_0.75rem] grid gap-4" key={step}>
            <h2
              id="onboarding-title"
              tabIndex={-1}
              ref={focusHeading}
            >
              {heading}
            </h2>
            {step === "wallet" && (
              <>
                <p>A Solana wallet signs you in. You can try a sample before buying credits.</p>
                <WalletControl cluster={cluster} onSignIn={onSignIn} onSignOut={onSignOut} />
              </>
            )}
            {step === "terms" && (
              <>
                <p>Accept the current terms to fund your balance and run live inference.</p>
                <TermsAcceptance accept={onAcceptTerms} inSetup />
              </>
            )}
            {step === "profile" && (
              <form data-onboarding-part="form" className="gap-4" onSubmit={(event) => void saveProfile(event)}>
                <p>Give your console a personal touch. You can change this anytime in Settings.</p>
                <label>
                  Display name <span className="text-sm text-muted-foreground">Optional</span>
                  <Input className="h-auto" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoComplete="nickname" placeholder="Your name" />
                </label>
                <Button type="submit" size="touch" disabled={busy}>
                  {busy ? "Saving…" : "Continue"} <ArrowRight size={16} aria-hidden />
                </Button>
              </form>
            )}
            {step === "funding" && (
              <>
                <p>
                  {canFund
                    ? "Choose a credit amount in Billing. You’ll review the asset, amount, and network before signing in your wallet."
                    : "Open the Playground to try a model, then create a budgeted key when you’re ready to build."}
                </p>
                <div data-onboarding-part="actions" className="flex flex-wrap gap-[0.55rem]">
                  {canFund && (
                    <Button size="touch" type="button" disabled={busy} onClick={() => void finish("fund", "/console/billing#buy-credits")}>
                      <Wallet size={16} aria-hidden /> Add credits
                    </Button>
                  )}
                  <Button size="touch" variant={canFund ? "outline" : "primary"} type="button" disabled={busy} onClick={() => setScreen("tour")}>
                    {canFund ? "Explore first" : "Take the tour"} <ArrowRight size={16} aria-hidden />
                  </Button>
                </div>
              </>
            )}
            {step === "tour" && (
              <>
                <p key={page} data-onboarding-part="tour-note">
                  {active.detail}
                </p>
                <div data-onboarding-part="tour-nav" className="flex flex-wrap gap-[0.4rem]" aria-label="Tour stops">
                  {tour.map(({ name, Icon }, index) => (
                    <Button variant="ghost" size="auto" key={name} type="button" aria-pressed={index === page} onClick={() => setPage(index)}>
                      <Icon size={16} aria-hidden /> {name}
                    </Button>
                  ))}
                </div>
                <div data-onboarding-part="actions" className="flex flex-wrap gap-[0.55rem]">
                  <Button size="touch" type="button" disabled={busy} onClick={() => void finish("later", active.href)}>
                    Open {active.name} <ArrowRight size={16} aria-hidden />
                  </Button>
                  {canFund && (
                    <Button size="touch" variant="outline" type="button" onClick={() => setScreen("funding")}>
                      <ArrowLeft size={16} aria-hidden /> Back
                    </Button>
                  )}
                </div>
              </>
            )}
            {error && (
              <p data-onboarding-part="error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
