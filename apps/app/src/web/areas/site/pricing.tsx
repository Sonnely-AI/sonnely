// spec/app/models.md, "Story: Filter the catalog"
import { ArrowDown, ArrowRight, ArrowUpRight, Calculator, Fingerprint, KeyRound, Plus, ReceiptText, Terminal, Wallet } from "lucide-react";
import { useId, useState } from "react";
import { Button, Input, Label, Select, cn } from "@repo/ui";
import { creditBalance, formatRate, limits, requestCharge, routeRates } from "./data.ts";
import { canonicalGroups, chatModels, chatModelRoute, liveStatuses, useLiveAvailability } from "./catalog-data.ts";
import { CatalogCards } from "./catalog-cards.tsx";
import { eyebrow, gatewayTile, previewBody, previewHero, siteContainer, siteIntro, sitePreview, siteQuestion, siteQuestionAnswer, siteQuestionSummary, siteQuestions, siteReveal, siteSplit, terminal, terminalCaret, terminalChrome, terminalPath, textLink } from "./ui.ts";

const pricingSection = "mt-[clamp(64px,8vw,112px)]";
const pricingHeading = "mb-[clamp(24px,3.4vw,44px)] flex flex-wrap items-end justify-between gap-x-7.5 gap-y-3";
const pricingHeadingText = "text-(length:--home-title) font-[660] leading-[1.04] tracking-[-0.055em] text-balance";
const pricingField = "grid gap-1.75";
const pricingLabel = "font-mono text-[11px] font-[550] leading-3.5 tracking-[0.05em] text-muted-foreground";

const tokenPriced = (group: (typeof canonicalGroups)[number]) =>
  group.entries.some((entry) =>
    entry.routes.some((route) =>
      route.rates.some((rate) => rate.kind === "input" || rate.kind === "output"),
    ),
  );

const pricedGroups = canonicalGroups
  .filter((group) => !group.catalogOnly)
  .sort((a, b) => Number(!tokenPriced(a)) - Number(!tokenPriced(b)));

function tokens(value: string, maximum: number) {
  const count = Number(value);
  return value !== "" && Number.isSafeInteger(count) && count >= 0 && count <= maximum
    ? count
    : null;
}

function CostExample() {
  const fieldId = useId();
  const [modelId, setModelId] = useState(() => chatModelRoute(chatModels[0])?.modelId ?? "");
  const [input, setInput] = useState("10000");
  const [output, setOutput] = useState("1000");
  const entry =
    chatModels.find((model) => chatModelRoute(model)?.modelId === modelId) ?? chatModels[0];
  const rates = entry ? routeRates(chatModelRoute(entry)!) : {};
  const inputTokens = tokens(input, limits.bodyBytes);
  const outputTokens = tokens(output, limits.maxOutputTokens);
  const estimate =
    inputTokens === null || outputTokens === null
      ? null
      : requestCharge(rates, inputTokens, 0, outputTokens);

  return (
    <section className={pricingSection} id="estimate" aria-labelledby="pricing-estimate-title">
      <div className={cn(pricingHeading, siteReveal)} data-reveal="rise">
        <div>
          <h2 className={pricingHeadingText} id="pricing-estimate-title">Estimate a request.</h2>
        </div>
        <a href="#inference-rates" className={cn(textLink, "min-h-9 self-end text-ring")}>
          Compare the full rate card <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <div className={cn(terminal, siteReveal)} data-term data-scan data-reveal="fade">
        <div className={terminalChrome} data-term-chrome="">
          <span className={terminalPath} data-term-path="">
            <Terminal size={13} aria-hidden="true" /> ~/pricing/estimate
            <span className={terminalCaret} data-term-caret="" aria-hidden="true" />
          </span>
          <span className="ms-auto text-muted-foreground" data-pricing="estimate-note">uncached text request · final token rates</span>
        </div>
        <div
          className="grid grid-cols-[minmax(0,1.05fr)_minmax(290px,0.95fr)] gap-[clamp(18px,2.6vw,34px)] px-(--home-inset) py-[clamp(16px,2.2vw,26px)] [@media(width<=900px)]:grid-cols-1"
          data-pricing="estimate-grid"
        >
          <div className="grid content-start gap-3.75" data-pricing="estimate-inputs">
            <div className={pricingField}>
              <Label className={pricingLabel} htmlFor={fieldId + "-model"}>model</Label>
              <Select id={fieldId + "-model"} className="bg-background" value={modelId} onChange={(event) => setModelId(event.target.value)}>
                {chatModels.map((model) => {
                  const route = chatModelRoute(model)!;
                  return (
                    <option key={model.provider + route.modelId} value={route.modelId}>
                      {model.name}
                    </option>
                  );
                })}
              </Select>
            </div>
            <div className={pricingField}>
              <Label className={pricingLabel} htmlFor={fieldId + "-input"}>input tokens</Label>
              <Input
                id={fieldId + "-input"}
                className="bg-background font-mono tabular-nums"
                type="number"
                inputMode="numeric"
                min={0}
                max={limits.bodyBytes}
                step={1}
                invalid={inputTokens === null}
                value={input}
                onChange={(event) => setInput(event.target.value)}
              />
            </div>
            <div className={pricingField}>
              <Label className={pricingLabel} htmlFor={fieldId + "-output"}>output tokens</Label>
              <Input
                id={fieldId + "-output"}
                className="bg-background font-mono tabular-nums"
                type="number"
                inputMode="numeric"
                min={0}
                max={limits.maxOutputTokens}
                step={1}
                invalid={outputTokens === null}
                value={output}
                onChange={(event) => setOutput(event.target.value)}
              />
            </div>
          </div>
          <figure className={cn("self-start", sitePreview)} data-site-preview data-pricing="invoice" aria-label="Estimated charge">
            <figcaption>
              <Calculator size={14} aria-hidden="true" /> <strong>estimated charge</strong>
            </figcaption>
            <div className={previewBody} data-preview-part="body">
              <div className={previewHero} data-preview-part="hero">
                <strong>
                  <output className="[font:inherit]" aria-live="polite">
                    {estimate === null ? "Check token counts" : creditBalance(estimate)}
                  </output>
                </strong>
                <span>per request · {entry?.name ?? "uncached text"}</span>
              </div>
              <dl aria-label="Rates per million tokens">
                <div>
                  <dt>input / 1M tokens</dt>
                  <dd>{formatRate(rates.Input ?? 0)}</dd>
                </div>
                {rates.Cached !== undefined && rates.Cached >= 0 && (
                  <div>
                    <dt>cached input / 1M tokens</dt>
                    <dd>{formatRate(rates.Cached)}</dd>
                  </div>
                )}
                <div>
                  <dt>output / 1M tokens</dt>
                  <dd>{formatRate(rates.Output ?? 0)}</dd>
                </div>
              </dl>
              <small className="text-xs leading-normal text-muted-foreground" data-pricing="invoice-note">
                Actual charges use reported usage and account for cached input.
              </small>
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}

function PricingEssentials() {
  const terms = [
    {
      title: "Prepaid credits",
      Icon: Wallet,
      stage: "fund",
      copy: "When checkout is available in this deployment, choose a credit amount and pay with USDC or SOL. Credits post automatically when the Solana transfer finalizes.",
      href: "/console/billing",
      link: "Billing console",
    },
    {
      title: "Final rates",
      Icon: Fingerprint,
      stage: "rates",
      copy: "Token endpoints are priced per million tokens. File and media endpoints use the listed per-request rate.",
      href: "#inference-rates",
      link: "Inference rates",
    },
    {
      title: "Key budgets",
      Icon: KeyRound,
      stage: "limits",
      copy: "Set daily and lifetime spend limits, choose an expiration and revoke a key immediately.",
      href: "/console/keys",
      link: "Manage keys",
    },
  ] as const;
  return (
    <section className={pricingSection} aria-labelledby="pricing-essentials-title">
      <div className={cn(pricingHeading, siteReveal)} data-reveal="rise">
        <div>
          <p className={cn(eyebrow, "pb-2.5 text-muted-foreground")}>Terms of account</p>
          <h2 className={pricingHeadingText} id="pricing-essentials-title">Before traffic starts.</h2>
        </div>
      </div>
      <ul className="m-0 grid list-none grid-cols-3 gap-(--home-collection-gap) p-0 [@media(width<=900px)]:grid-cols-1" data-pricing="terms-grid" role="list">
        {terms.map(({ title, Icon, stage, copy, href, link }, index) => (
          <li className={cn(siteReveal, gatewayTile)} key={title} data-gateway-tile data-reveal="rise">
            <div data-gateway-part="copy">
              <span data-gateway-part="icon">
                <Icon size={19} aria-hidden="true" />
              </span>
              <div>
                <p data-gateway-part="stage" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")} · {stage}
                </p>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
            </div>
            <a href={href} className={cn(textLink, "self-end")}>
              {link} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InferenceRates() {
  const live = useLiveAvailability();
  return (
    <section className={pricingSection} id="inference-rates" aria-labelledby="inference-rates-title">
      <div className={cn(pricingHeading, siteReveal)} data-reveal="rise">
        <div>
          <h2 className={pricingHeadingText} id="inference-rates-title">Inference rates.</h2>
          <p className="max-w-[62ch] pt-2.5 text-[0.9375rem] text-muted-foreground" data-pricing="rates-copy">
            Every rate comes from the same catalog the gateway uses. Open a model to compare
            provider routes and endpoint-specific fees.
          </p>
        </div>
        <a href="/models" className={cn(textLink, "min-h-9 self-end text-ring")}>
          Model catalog <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </div>
      <div className={siteReveal} data-reveal="fade">
        <CatalogCards groups={pricedGroups} filterSignature="pricing" statuses={liveStatuses(live)} />
      </div>
    </section>
  );
}

function PricingQuestions() {
  const questions = [
    ["What do I need to buy credits?", "Use a compatible Solana wallet with enough SOL for network fees. Sign in with the wallet that will pay, then choose SOL or USDC in Billing."],
    ["How does a request settle?", "Sonnely reserves the estimated maximum before sending a request, records the final usage charge, and releases the unused hold. Unreported usage can leave a reservation pending reconciliation."],
    ["What token categories are billed?", "Reported input, cached input, and output token counts determine the final token charge up to the reservation. Cached input uses the route’s cached rate when one is published."],
    ["Where can I see what a request cost?", "Open Usage in the console to review token counts, request status, and charges. Billing lists payment receipts separately."],
    ["Do devnet payments create credits?", "Devnet payments verify the checkout path. Spendable credits require a verified mainnet payment."],
  ] as const;
  return (
    <section className={cn(pricingSection, "mb-0", siteSplit)} data-site-split data-site-faq data-pricing="faq" aria-labelledby="pricing-questions-title">
      <div className={cn(siteReveal, siteIntro)} data-site-intro data-reveal="rise">
        <p className={eyebrow}>Notes on settlement</p>
        <h2 className={pricingHeadingText} id="pricing-questions-title">Pricing questions.</h2>
        <a className={textLink} href="/docs/billing">
          Credits and checkout <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
      <div className={siteQuestions} data-site-questions>
        {questions.map(([question, answer]) => (
          <details className={cn(siteQuestion, siteReveal)} name="pricing-questions" key={question} data-reveal="fade">
            <summary className={siteQuestionSummary}>
              {question} <Plus className="shrink-0 text-ring in-open:rotate-45" size={17} aria-hidden="true" />
            </summary>
            <p className={siteQuestionAnswer}>{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function PricingPage() {
  return (
    <div className={cn(siteContainer, "pt-[clamp(30px,4.4vw,64px)] pb-[clamp(72px,8.5vw,118px)]")} data-pricing="page">
      <header
        className="grid grid-cols-[minmax(0,1fr)_minmax(300px,390px)] items-end gap-x-[clamp(24px,4.5vw,70px)] gap-y-6.5 [@media(width<=780px)]:grid-cols-1 [@media(width<=780px)]:items-start [@media(width<=780px)]:gap-6"
        data-pricing="hero"
      >
        <div className="grid justify-items-start min-w-0" data-pricing="hero-copy">
          <p className={cn(eyebrow, "pb-3.5 text-ring")}>Rate card · Sonnely</p>
          <h1 className="max-w-[12ch] text-[clamp(46px,6.2vw,88px)] font-[660] leading-[0.96] tracking-[-0.06em] text-balance [@media(width<=780px)]:text-[clamp(40px,11.5vw,64px)]">
            Pay for what you use<span className="text-ring">.</span>
          </h1>
          <p className="max-w-[44ch] pt-4 text-[clamp(15px,1.35vw,18px)] text-muted-foreground" data-pricing="hero-description">
            Prepaid Solana credits, final inference rates and request charges that settle against
            real usage.
          </p>
          <div className="mt-5.5 flex flex-wrap items-center gap-2.5">
            <Button asChild size="touch" className="min-h-11.5">
              <a href="#estimate">
                Estimate a request <ArrowDown size={15} aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="outline" size="touch" className="min-h-11.5">
              <a href="#inference-rates">
                Browse rates <ArrowRight size={15} aria-hidden="true" />
              </a>
            </Button>
          </div>
        </div>
        <figure className={cn("self-end [@media(width<=780px)]:w-full", sitePreview)} data-site-preview data-pricing="hero-facts" aria-label="Pricing at a glance">
          <figcaption>
            <ReceiptText size={14} aria-hidden="true" /> <strong>account summary</strong>
          </figcaption>
          <div className={previewBody} data-preview-part="body" data-preview-layout="facts">
            <dl>
              <div>
                <dt>routable models</dt>
                <dd>{pricedGroups.length}</dd>
              </div>
              <div>
                <dt>token rates</dt>
                <dd>per 1M tokens</dd>
              </div>
              <div>
                <dt>billing</dt>
                <dd>USDC or SOL</dd>
              </div>
              <div>
                <dt>settlement</dt>
                <dd>reported usage</dd>
              </div>
            </dl>
          </div>
        </figure>
      </header>
      <PricingEssentials />
      <CostExample />
      <InferenceRates />
      <PricingQuestions />
    </div>
  );
}
