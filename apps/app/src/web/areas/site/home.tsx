// spec/app/nav.md, "Story: Move around"
import { ArrowRight, Image, Terminal, Video } from "lucide-react";
import { Button, cn } from "@repo/ui";
import { ProductIcon } from "./icons.tsx";
import { eyebrow, siteContainer, terminal, terminalCaret, terminalChrome, terminalPath, textLink } from "./ui.ts";

const actionClass = "min-h-12 rounded-full px-5 text-[0.9375rem] [@media(width<=560px)]:w-full";

type ProofStep = {
  readonly icon: string;
  readonly title: string;
  readonly copy: string;
  readonly link: {
    readonly href: string;
    readonly label: string;
  } | null;
};

const proofSteps = [
  {
    icon: "Wallet",
    title: "Fund on Solana",
    copy: "Finalized USDC or SOL payments post prepaid credits. No project token.",
    link: null,
  },
  {
    icon: "Cpu",
    title: "Run confidential inference",
    copy: "Choose a public model rate; the provider TEE meters reported tokens.",
    link: { href: "/models", label: "Model pricing" },
  },
  {
    icon: "Fingerprint",
    title: "Verify and settle",
    copy: "Inspect route evidence and hashes locally. Exact usage settles; unused holds release.",
    link: { href: "/verify", label: "Receipt verification" },
  },
] as const satisfies readonly ProofStep[];

function HomeProof() {
  return (
    <section
      className={cn(
        siteContainer,
        "grid grid-cols-[minmax(0,0.86fr)_minmax(340px,1fr)] items-start gap-[clamp(24px,4.5vw,72px)] pb-[clamp(64px,8vw,120px)] [@media(width<=900px)]:grid-cols-1",
      )}
      data-home-proof=""
      aria-labelledby="home-proof-heading"
    >
      <div className="grid content-start justify-items-start gap-4">
        <p className={eyebrow}>How it works</p>
        <h2 className="text-balance text-[clamp(34px,4.6vw,68px)] font-650 leading-[1.02] tracking-compact-heading" id="home-proof-heading">
          Evidence for every request<span className="text-ring">.</span>
        </h2>
        <p className="max-w-[54ch] text-[length:var(--home-copy)] leading-[1.6] text-muted-foreground">
          Solana-finalized USDC or SOL funds prepaid credits. Public rates price each request,
          confidential compute runs it, and receipts carry evidence you can inspect. Sonnely reads
          prompts at its HTTPS gateway; provider TEEs execute models.
        </p>
        <a className={cn(textLink, "mt-1 min-h-10 text-ring")} href="/docs/quickstart">
          Try the API quickstart <ArrowRight size={15} aria-hidden="true" />
        </a>
      </div>
      <aside className={cn("m-0 min-w-0", terminal)} data-term="" data-home-proof-panel="" data-scan aria-label="How a Sonnely request leaves evidence">
        <div className={terminalChrome} data-term-chrome="">
          <span className={terminalPath} data-term-path="">
            <Terminal size={13} aria-hidden="true" /> ~/request-evidence
            <span className={terminalCaret} data-term-caret="" aria-hidden="true" />
          </span>
        </div>
        <ol className="m-0 grid list-none p-0" role="list">
          {proofSteps.map((step, index) => (
            <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 px-[clamp(14px,1.8vw,22px)] py-4 not-first:border-t not-first:border-border/66" key={step.title}>
              <span className="mt-0.5 grid size-9 place-items-center rounded-full border border-border bg-secondary text-ring shadow-edge-highlight">
                <ProductIcon name={step.icon} size={15} />
              </span>
              <div className="grid min-w-0 gap-1.25">
                <div className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className="font-mono text-[11px] font-medium tracking-caption text-ring">{String(index + 1).padStart(2, "0")}</span>
                  <strong className="text-[15px] font-620 tracking-card-heading text-foreground">{step.title}</strong>
                </div>
                <p className="text-sm leading-[1.55] text-muted-foreground">{step.copy}</p>
                {step.link && (
                  <a className={cn(textLink, "min-h-8 justify-self-start text-[13px] text-ring")} href={step.link.href}>
                    {step.link.label} <ArrowRight size={14} aria-hidden="true" />
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>
      </aside>
    </section>
  );
}

export function Home() {
  return (
    <>
      <section className="relative overflow-hidden" data-home-hero="" aria-labelledby="home-hero-heading">
        <div className={cn(
          siteContainer,
          "grid justify-items-center pb-[clamp(48px,7vw,96px)] pt-[clamp(52px,8vw,112px)] text-center",
        )}>
          <div className="max-w-3xl">
            <h1
              className="text-balance text-[clamp(48px,7vw,92px)] font-650 leading-[0.96] tracking-compact-heading"
              id="home-hero-heading"
            >
              Private AI for chat and creation<span className="text-ring">.</span>
            </h1>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3 [@media(width<=560px)]:flex-col">
              <Button asChild size="touch" className={actionClass}>
                <a href="/chat">
                  Start chat <ArrowRight size={17} aria-hidden="true" />
                </a>
              </Button>
              <Button asChild variant="outline" size="touch" className={actionClass}>
                <a href="/chat?mode=image"><Image size={17} aria-hidden="true" /> Create image</a>
              </Button>
              <Button asChild variant="outline" size="touch" className={actionClass}>
                <a href="/chat?mode=video"><Video size={17} aria-hidden="true" /> Create video</a>
              </Button>
            </div>
          </div>
          <div className="mt-[clamp(42px,6vw,76px)] h-[clamp(220px,32vw,430px)] w-full rounded-lg border border-border [background:var(--signal-art)_center_/_cover] [@media(width<=640px)]:[background-position:62%_center]" aria-hidden="true" />
        </div>
      </section>
      <HomeProof />
    </>
  );
}
