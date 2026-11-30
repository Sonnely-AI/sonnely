// spec/app/console/index.md, "Story: Set up the workspace profile"
import { cn, Button, Input } from "@repo/ui";
import { Activity, ArrowLeft, ArrowRight, Check, KeyRound, MessageSquare, Wallet, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { Console } from "../../../../gen/app__console.ts";
import { siteBrandIcon, siteWordmark } from "../site/ui.ts";
import { ThemeSwitch, type Theme } from "../site/chrome.tsx";
import { TermsAcceptance } from "./terms-acceptance.tsx";
import { WalletControl } from "./wallet.tsx";

const onboardingDialogClass = cn("p-0 w-[min(920px,_calc(100vw_-_2rem))] max-h-[calc(100dvh_-_2rem)] m-auto overflow-auto", ([
  "[&[open]]:animate-workspace-onboarding-enter",
  "[&::backdrop]:bg-console-dialog-scrim/55 [&::backdrop]:[backdrop-filter:blur(7px)]",
  "text-foreground bg-card border border-border rounded-panel shadow-lg",
  "motion-reduce:[&[open]]:animate-none",
  "[&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:grid [&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:gap-1.5 [&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:min-w-0 [&:is([data-onboarding-part='dialog'],_[data-terms='banner'])_form_label]:text-[13px]",
].join(" ")));

const onboardingSceneClass = cn("flex flex-col justify-between min-h-full relative isolate overflow-hidden p-[1.6rem]", ([
  "text-onboarding-scene-ink [background-image:var(--gradient-onboarding-scene),var(--art)] bg-cover [background-position:center_42%]",
  "[@media(width<=690px)]:min-h-27.5 [@media(width<=690px)]:[padding:1rem] [@media(width<=690px)]:justify-center",
].join(" ")));

const onboardingBrandClass = cn("pointer-events-none w-fit", ([
  "[@media(width<=690px)]:hidden",
  "[@media(width>=691px)]:[--wordmark-ink:var(--onboarding-scene-ink)] [@media(width>=691px)]:flex [@media(width>=691px)]:items-center [@media(width>=691px)]:[gap:0.65rem]",
].join(" ")));

const onboardingOrbitClass = [
  "relative isolate grid w-38 aspect-square place-items-center justify-self-center rounded-full border border-dashed border-onboarding-scene-rim/42 bg-radial from-onboarding-scene-orbit/32 to-transparent to-68%",
  "[@media(width<=690px)]:w-[3.9rem]",
].join(" ");

const onboardingOrbitCoreClass = [
  "grid w-[4.9rem] aspect-square place-items-center rounded-panel border border-onboarding-scene-rim/42 bg-onboarding-scene-core/94 text-onboarding-scene-core-ink shadow-lg",
  "[@media(width<=690px)]:w-[3.2rem] [@media(width<=690px)]:rounded-lg",
].join(" ");

const onboardingNodeClass = [
  "flex items-center [gap:0.65rem] rounded-sm border [padding:0.55rem_0.65rem] text-[0.84rem]",
  "motion-safe:[transition:background_180ms,_border-color_180ms]",
  "[@media(width<=690px)]:p-[0.35rem] [@media(width<=690px)]:text-[0.7rem]",
].join(" ");

const onboardingProgressClass = [
  "m-0 flex list-none flex-wrap items-center [gap:0.35rem_0.8rem] p-0 text-[0.72rem] font-650 text-muted-foreground",
  "[@media(width<=360px)]:[gap:0.2rem_0.45rem]",
].join(" ");

const onboardingStepClass = [
  "my-auto grid gap-4 [padding-block:1.6rem_0.75rem]",
  "[&_h2]:text-foreground [&_h2]:m-0 [&_h2]:text-[clamp(1.9rem,_4vw,_3.2rem)] [&_h2]:tracking-display-heading [&_h2]:leading-[1.03] [&_h2]:[outline:none] [&_h2]:[text-wrap:balance]",
  "[&_p]:m-0 [&_p]:text-muted-foreground",
  "motion-safe:animate-workspace-onboarding-step",
  "[@media(width<=690px)]:[padding-block:1.1rem_0.35rem]",
].join(" ");

const tourButtonClass = "inline-flex min-h-11 items-center gap-[0.35rem] rounded-sm border [padding:0.45rem_0.6rem] text-[0.8rem] leading-[calc(10/7)] text-foreground hover:text-foreground";

const tour = [
  { name: "Playground", detail: "Compare models and send a private inference request.", href: "/console/chat", Icon: MessageSquare },
  { name: "Usage", detail: "See tokens, charges, and request references.", href: "/console/usage", Icon: Activity },
  { name: "API keys", detail: "Connect your app with a key and a budget.", href: "/console/keys", Icon: KeyRound },
] as const;

function focusHeading(element: HTMLHeadingElement | null) {
  element?.focus();
}

/**
 * @model spec/app/admin/crm.md
 * @design packages/design-system/design.md#layout-and-effects
 */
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
  onClose,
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
  onClose: () => void;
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
    onClose();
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
      data-onboarding-part="dialog" className={onboardingDialogClass}
      aria-labelledby="onboarding-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <div data-onboarding-part="shell" className={cn("grid grid-cols-[minmax(260px,_0.9fr)_minmax(0,_1.1fr)] min-h-109.5", "[@media(width<=690px)]:grid-cols-[minmax(0,_1fr)] [@media(width<=690px)]:min-h-0")}>
        <aside data-onboarding-part="scene" className={onboardingSceneClass} aria-hidden="true">
          <div data-onboarding-part="brand" className={onboardingBrandClass}>
            <span className={cn(siteBrandIcon, "size-10.5 mr-0")} data-onboarding-part="brand-icon" />
            <span className={siteWordmark} data-onboarding-part="brand-wordmark" />
          </div>
          <div data-onboarding-part="stage" className={cn("grid gap-6 [padding-block:1rem_0]", "[@media(width<=690px)]:grid-cols-[auto_minmax(0,_1fr)] [@media(width<=690px)]:items-center [@media(width<=690px)]:[gap:0.5rem] [@media(width<=690px)]:p-0")}>
            <div data-onboarding-part="orbit" className={onboardingOrbitClass}>
              <span className="absolute -inset-px [border-radius:inherit] border border-transparent border-r-onboarding-scene-accent/26 border-t-onboarding-scene-accent motion-safe:animate-workspace-onboarding-orbit" />
              <div data-onboarding-part="orbit-core" className={onboardingOrbitCoreClass}>
                <ActiveIcon className="[@media(width<=690px)]:w-[23px]" size={36} strokeWidth={1.4} />
              </div>
            </div>
            <div data-onboarding-part="nodes" className="grid gap-[0.3rem] [@media(width<=690px)]:flex [@media(width<=690px)]:flex-wrap [@media(width<=690px)]:justify-center">
              {tour.map(({ name, Icon }, index) => {
                const current = index === page;
                return (
                  <div key={name} data-current={current} className={cn(onboardingNodeClass, current ? "border-onboarding-scene-rim/42 bg-onboarding-scene-current/85 text-onboarding-scene-ink" : "border-transparent text-onboarding-scene-muted")}>
                    <Icon size={15} />
                    <span className={current ? undefined : "[@media(width<=690px)]:hidden"}>{name}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
        <div data-onboarding-part="content" className={cn("flex flex-col min-w-0 p-[clamp(1.25rem,_4vw,_2.65rem)]", "bg-radial-[ellipse_at_top_right] from-ring/9 to-transparent to-70%")}>
          <header data-onboarding-part="toolbar" className={cn("flex justify-between items-center gap-[0.65rem]", "[@media(width<=360px)]:items-start [@media(width<=360px)]:[gap:0.5rem]")}>
            <ol aria-label="Setup progress" data-onboarding-part="progress" className={onboardingProgressClass}>
              {["Connect", "Profile", "Get started"].map((label, index) => (
                <li className={cn("inline-flex items-center gap-1", index === progress && "text-foreground underline underline-offset-[0.35rem] decoration-ring")} key={label} aria-current={index === progress ? "step" : undefined} data-done={index < progress}>
                  {index < progress && <Check size={12} className="text-ring" aria-hidden />}
                  {label}
                </li>
              ))}
            </ol>
            <div data-onboarding-part="toolbar-controls" className="flex items-center flex-none gap-[0.45rem]">
              <ThemeSwitch choose={(next) => void onChooseTheme(next)} />
              <Button variant="ghost" size="auto" data-onboarding-part="close" className="grid min-h-11 min-w-11 place-items-center rounded-sm border border-border [background-color:var(--effect-glass)] text-muted-foreground hover:bg-secondary hover:text-foreground" type="button" onClick={() => onClose()} disabled={busy} aria-label="Close setup">
                <X size={19} />
              </Button>
            </div>
          </header>
          <div data-onboarding-part="step" className={onboardingStepClass} key={step}>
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
                <TermsAcceptance onAccept={onAcceptTerms} inSetup />
              </>
            )}
            {step === "profile" && (
              <form data-onboarding-part="form" className="grid gap-4" onSubmit={(event) => void saveProfile(event)}>
                <p>Give your console a personal touch. You can change this anytime in Settings.</p>
                <label className="grid gap-[0.6rem]">
                  Display name <span className="text-sm text-muted-foreground">Optional</span>
                  <Input className="h-auto w-full" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoComplete="nickname" placeholder="Your name" />
                </label>
                <Button className="justify-self-start" type="submit" size="touch" disabled={busy}>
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
                <p className="motion-safe:animate-workspace-onboarding-note" key={page} data-onboarding-part="tour-note">
                  {active.detail}
                </p>
                <div data-onboarding-part="tour-nav" className="flex flex-wrap gap-[0.4rem]" aria-label="Tour stops">
                  {tour.map(({ name, Icon }, index) => (
                    <Button variant="ghost" size="auto" key={name} type="button" className={cn(tourButtonClass, index === page ? "border-ring bg-ring/14 hover:bg-ring/14" : "border-border [background-color:var(--effect-glass)] hover:[background-color:var(--effect-glass)]")} aria-pressed={index === page} onClick={() => setPage(index)}>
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
              <p className="rounded-control border border-destructive/42 bg-destructive/13 px-3.5 py-[11px] wrap-anywhere [&[role]]:text-destructive" data-onboarding-part="error" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
