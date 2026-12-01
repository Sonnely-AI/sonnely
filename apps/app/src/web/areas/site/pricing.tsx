// spec/app/models.md, "Story: Filter the catalog"
import { ArrowUpRight, Calculator, Fingerprint, KeyRound, Plus, Wallet } from "lucide-react";
import { useId, useState } from "react";
import { Input, Label, Select, cn } from "@repo/ui";
import { creditBalance, formatRate, limits, modelDetailHref, providerNames, requestCharge, routeRates } from "./data.ts";
import { chatModels, chatModelRoute } from "./catalog-data.ts";
import { siteQuestion, siteQuestionAnswer, siteQuestionSummary, siteQuestions, siteSplit, textLink } from "./ui.ts";
import { PreviewFigure, PreviewFacts, PreviewMetric, splitPreviewBody } from "./preview.tsx";

const pricingField = "grid min-w-0 gap-1.5";
const pricingLabel = "text-sm font-medium text-muted-foreground";

const estimateRoutes = chatModels.flatMap((entry) => {
  const route = chatModelRoute(entry);
  return route ? [{
    value: modelDetailHref(entry),
    label: `${entry.name} · ${providerNames[entry.provider]}`,
    rates: routeRates(route),
  }] : [];
});

function tokens(value: string, maximum: number) {
  const count = Number(value);
  return value !== "" && Number.isSafeInteger(count) && count >= 0 && count <= maximum
    ? count
    : null;
}

function CostExample() {
  const fieldId = useId();
  const [routeValue, setRouteValue] = useState(estimateRoutes[0]?.value ?? "");
  const [input, setInput] = useState("10000");
  const [output, setOutput] = useState("1000");
  const route = estimateRoutes.find(({ value }) => value === routeValue);
  const rates = route?.rates ?? {};
  const inputTokens = tokens(input, limits.bodyBytes);
  const outputTokens = tokens(output, limits.maxOutputTokens);
  const estimate =
    inputTokens === null || outputTokens === null
      ? null
      : requestCharge(rates, inputTokens, 0, outputTokens);

  return (
    <section className="grid gap-4" id="estimate" aria-labelledby="pricing-estimate-title">
      <h3 className="text-xl font-semibold tracking-tight sm:text-2xl" id="pricing-estimate-title">Estimate a request</h3>
      <div
        className="grid items-start gap-4 rounded-lg border border-border bg-card p-3 sm:p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]"
        data-pricing="estimate-grid"
      >
        <div className="grid min-w-0 content-start gap-3.5" data-pricing="estimate-inputs">
          <div className={pricingField}>
            <Label className={pricingLabel} htmlFor={fieldId + "-model"}>Model</Label>
            <Select id={fieldId + "-model"} className="bg-background" value={routeValue} onChange={(event) => setRouteValue(event.target.value)}>
              {estimateRoutes.map(({ value, label }) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
          </div>
          <div className={pricingField}>
            <Label className={pricingLabel} htmlFor={fieldId + "-input"}>Input tokens</Label>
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
            <Label className={pricingLabel} htmlFor={fieldId + "-output"}>Output tokens</Label>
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
        <PreviewFigure className="self-start" data-pricing="invoice" aria-label="Estimated charge"
          icon={<Calculator className="text-ring" size={14} aria-hidden="true" />} title="estimated charge" note="uncached text request">
          <div className={splitPreviewBody} data-preview-part="body">
            <PreviewMetric
              value={<output className="[font:inherit]" aria-live="polite">{estimate === null ? "Check token counts" : creditBalance(estimate)}</output>}
              label="per request"
            />
            <PreviewFacts label="Rates per million tokens" rows={[
              ["input / 1M tokens", formatRate(rates.Input ?? 0)],
              ...(rates.Cached !== undefined && rates.Cached >= 0 ? [["cached input / 1M tokens", formatRate(rates.Cached)] as const] : []),
              ["output / 1M tokens", formatRate(rates.Output ?? 0)],
            ]} />
            <small className="text-xs leading-normal text-muted-foreground" data-pricing="invoice-note">
              Actual charges use reported usage, including cached input.
            </small>
          </div>
        </PreviewFigure>
      </div>
    </section>
  );
}

const billingEssentials = [
  {
    title: "Prepaid credits",
    Icon: Wallet,
    copy: "Where checkout is available, buy credits with USDC or SOL. Your credits post when the Solana transfer finalizes.",
    href: "/console/billing",
    link: "Billing console",
  },
  {
    title: "Final rates",
    Icon: Fingerprint,
    copy: "Token endpoints charge per million tokens. File and media endpoints use their listed per-request rates.",
    href: "#available-models",
    link: "Compare model rates",
  },
  {
    title: "Key budgets",
    Icon: KeyRound,
    copy: "Set daily and lifetime spending limits, choose an expiration, and revoke a key at any time.",
    href: "/console/keys",
    link: "Manage API keys",
  },
] as const;

function PricingEssentials() {
  return (
    <section className="grid gap-4" aria-labelledby="pricing-essentials-title">
      <h3 className="text-xl font-semibold tracking-tight sm:text-2xl" id="pricing-essentials-title">Credits and budgets</h3>
      <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-3" data-pricing="terms-grid">
        {billingEssentials.map(({ title, Icon, copy, href, link }) => (
          <li className="grid min-w-0 gap-3 rounded-lg border border-border bg-card p-4" key={title}>
            <h4 className="m-0 flex items-center gap-2 text-base font-semibold">
              <Icon size={17} className="text-ring" aria-hidden="true" /> {title}
            </h4>
            <p className="text-sm text-muted-foreground">{copy}</p>
            <a href={href} className={cn(textLink, "min-h-9 self-end justify-self-start")}>
              {link} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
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
    <section className={siteSplit} data-site-split data-site-faq data-pricing="faq" aria-labelledby="pricing-questions-title">
      <div className="grid gap-2.5">
        <h3 className="text-xl font-semibold tracking-tight sm:text-2xl" id="pricing-questions-title">Billing questions</h3>
        <a className={cn(textLink, "min-h-9 justify-self-start")} href="/docs/billing">
          Credits and checkout <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
      <div className={siteQuestions} data-site-questions>
        {questions.map(([question, answer]) => (
          <details className={siteQuestion} name="pricing-questions" key={question}>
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

export function PricingSection() {
  return (
    <section className="mt-16 grid gap-8 border-t border-border pt-8 sm:gap-10" id="pricing" aria-labelledby="model-pricing-title">
      <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl" id="model-pricing-title">Pricing</h2>
      <CostExample />
      <PricingEssentials />
      <PricingQuestions />
    </section>
  );
}
