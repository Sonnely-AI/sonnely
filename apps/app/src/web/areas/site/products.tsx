// spec/app/site/index.md, "Story: Check the service status"
import { Button, cn } from "@repo/ui";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Terminal } from "lucide-react";
import { useState, type ReactNode } from "react";
import { HighlightedCode } from "../../syntax.tsx";
import { apiBasePath } from "./data.ts";
import { entryActions, pages, platformLinks, traceStages } from "./content.ts";
import { ProductIcon } from "./icons.tsx";
import { Scene } from "./scene.tsx";
import { gatewayTraceBar, gatewayTraceDot, gatewayTraceHead, gatewayTraceLabel, gatewayTraceOutcome, gatewayTraceScan, gatewayTraceSegment, previewBody, sectionHead, siteContainer, sitePreview, siteReveal, terminal, terminalCaret, terminalChrome, terminalPath, textLink } from "./ui.ts";

const gatewayTraceSegmentKey = (name: string) => name.split(" ")[0].toLowerCase();

const directoryLink = [
  "group relative grid h-full min-h-0 grid-cols-1 content-start gap-3.25 overflow-hidden rounded-lg border border-border bg-card px-(--home-inset) pb-(--home-inset) text-foreground shadow-home-panel transition-colors",
  "before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-linear-to-r before:from-transparent before:via-ring/65 before:to-transparent",
  "hover:border-ring/55 hover:bg-secondary motion-reduce:transition-none",
].join(" ");

export function PlatformLinks({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <section
      className={cn("grid min-w-0 gap-4", compact && "pt-[clamp(16px,2.5vw,28px)]", className)}
      data-product-index={compact ? undefined : ""}
      data-product-related={compact ? "" : undefined}
      data-site-section={compact ? undefined : ""}
      aria-labelledby="platform-links-heading"
    >
      <div
        className={cn("grid min-w-0 gap-[0.85rem]", !compact && "flex items-end justify-between gap-x-6 gap-y-2.5 [@media(width<=720px)]:grid [@media(width<=720px)]:gap-2", siteReveal)}
        data-product-index-intro=""
        data-reveal="rise"
      >
        {compact ? (
          <h2 className="text-[clamp(19px,2.1vw,27px)] tracking-[-0.02em]" id="platform-links-heading">Explore the platform</h2>
        ) : (
          <>
            <h2 className="max-w-[20ch] text-[clamp(1.7rem,3.25vw,3.2rem)] leading-[1.04] text-balance" id="platform-links-heading">Inference, from API to operations.</h2>
            <p className="max-w-[33ch] text-muted-foreground">Choose a model route and understand each request.</p>
          </>
        )}
      </div>
      <ul className="m-0 grid list-none grid-cols-2 gap-(--home-collection-gap) p-0 has-[>li:only-child]:grid-cols-1 [@media(width<=720px)]:grid-cols-1" data-directory-modules="" data-directory-compact={compact ? "" : undefined} role="list">
        {platformLinks.map(({ href, label, description, icon }) => {
          const brief = directoryBriefs[href];
          return (
            <li className="grid min-w-0" key={href}>
              <a className={directoryLink} href={href}>
                <span className="mx-[calc(var(--home-inset)*-1)] flex items-center justify-between gap-2.5 border-b border-border px-(--home-inset) py-2.75" data-directory-module-head="">
                  <span className="inline-flex min-w-0 items-center gap-1.75 font-mono text-[11.5px] font-medium tracking-[0.05em] text-muted-foreground [&_svg]:text-ring [&_svg]:opacity-80" data-directory-path="">
                    <ProductIcon name={icon} size={14} /> ~{href}
                  </span>
                  <ArrowUpRight className="text-muted-foreground transition-colors group-hover:text-ring" size={16} aria-hidden="true" />
                </span>
                <strong className="text-(length:--home-card-title) font-[660] tracking-[-0.032em] text-foreground">{label}</strong>
                <small className="max-w-[52ch] text-sm leading-[1.55] text-muted-foreground">{description}</small>
                <dl className="mt-1 grid border-t border-border/66 font-mono text-[11.5px] font-medium tracking-[0.03em] lowercase" data-directory-facts="">
                  {brief.rows.map(([fact, value]) => (
                    <div className="flex items-baseline justify-between gap-x-3.5 gap-y-2 border-border/45 py-[6.5px] not-first:border-t" key={fact}>
                      <dt className="text-muted-foreground">{fact}</dt>
                      <dd className="m-0 text-end text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const inferenceBriefRows = [
  ["Interface", "Chat Completions"],
  ["Routing", "Automatic"],
  ["Response", "Completion or stream"],
  ["Trace", "Every request"],
] as const;

const directoryBriefs = {
  "/inference": {
    title: "Inference API",
    rows: inferenceBriefRows,
  },
} as const;

function Hero() {
  const [title, description] = pages.inference;
  const entry = entryActions.inference;
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_minmax(300px,430px)] items-end gap-x-[clamp(24px,4vw,64px)] gap-y-6.5 pt-[clamp(38px,5.2vw,76px)] pb-[clamp(28px,3.6vw,50px)] [@media(width<=900px)]:grid-cols-1 [@media(width<=900px)]:items-start [@media(width<=720px)]:pt-7.5 [@media(width<=720px)]:pb-6" data-inference="hero">
      <div data-inference="hero-copy">
        <h1 className="max-w-[12ch] text-[clamp(52px,7.2vw,106px)] leading-[0.92] font-[650] tracking-[-0.062em] text-balance [@media(width<=720px)]:text-[clamp(44px,13vw,64px)]">
          {title}
          <span className="text-ring">.</span>
        </h1>
        <p className={cn("max-w-[44ch]", "mt-4.5 text-muted-foreground text-[clamp(16px,1.4vw,19px)] leading-[1.55]")} data-inference="hero-description">{description}</p>
        <div className="mt-5.5 flex flex-wrap items-center gap-2.5" data-site-actions="">
          <Button asChild size="touch" className="min-h-11.5 [@media(width<=720px)]:min-h-11">
            <a href={entry.section}>
              {entry.label} <ArrowDown size={16} aria-hidden="true" />
            </a>
          </Button>
          <Button asChild variant="outline" size="touch" className="min-h-11.5 [@media(width<=720px)]:min-h-11">
            <a href={entry.next}>
              {entry.action} <ArrowRight size={15} aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>
      <aside className={cn("self-end", "m-0 [@media(width<=900px)]:w-full", terminal)} data-term="" data-inference="brief" data-scan aria-label="Inference at a glance">
        <div className={terminalChrome} data-term-chrome="">
          <span className={terminalPath} data-term-path="">
            <Terminal size={13} aria-hidden="true" /> ~/inference
            <span className={terminalCaret} data-term-caret="" aria-hidden="true" />
          </span>
        </div>
        <dl className={cn("grid p-[9px_clamp(13px,_1.8vw,_20px)_13px]", "m-0 font-mono font-[500] text-[12px] leading-normal tracking-[0.02em] [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:items-baseline [&>div]:[gap:4px_12px] [&>div]:py-2.25 [&_dt]:text-muted-foreground [&_dt]:lowercase [&_dd]:m-0 [&_dd]:text-foreground [&_dd]:font-[560] [&_dd]:text-end [&>div+div]:border-t [&>div]:border-border/66")} data-inference="brief-rows">
          {inferenceBriefRows.map(([fact, value]) => (
            <div key={fact}>
              <dt>{fact}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </header>
  );
}

function Facts({ rows }: { rows: readonly (readonly [string, string])[] }) {
  return (
    <dl className={cn("grid w-full", "m-0 font-mono font-[500] text-[12px] leading-normal tracking-[0.02em] [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:items-baseline [&>div]:[gap:4px_12px] [&>div]:py-2 [&>div]:border-t [&>div]:border-border/66 [&_dt]:text-muted-foreground [&_dt]:lowercase [&_dd]:m-0 [&_dd]:text-foreground [&_dd]:font-[560] [&_dd]:text-end")} data-inference="facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function FactCard({
  path,
  icon,
  rows,
  label,
}: {
  path: string;
  icon: string;
  rows: readonly (readonly [string, string])[];
  label: string;
}) {
  return (
    <figure className={cn("min-w-0", "[&_[data-preview-part=body]_dl]:col-span-full", siteReveal, sitePreview)} data-site-preview="" data-inference="factcard" aria-label={label} data-reveal="fade">
      <figcaption>
        <ProductIcon name={icon} size={15} aria-hidden="true" /> <strong>{path}</strong>
      </figcaption>
      <div className={previewBody} data-preview-part="body">
        <dl>
          {rows.map(([fact, value]) => (
            <div key={fact}>
              <dt>{fact}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </figure>
  );
}

function CodeWindow({
  path,
  tag,
  source,
  language,
  label,
}: {
  path: string;
  tag: string;
  source: string;
  language: "http" | "json";
  label: string;
}) {
  return (
    <figure className={cn("min-w-0", "m-0 [&_[data-term-chrome]]:[gap:7px_12px]", terminal, siteReveal)} data-term="" data-inference="term" data-scan aria-label={label} data-reveal="fade">
      <div className={terminalChrome} data-term-chrome="">
        <span className={terminalPath} data-term-path="">
          <Terminal size={13} aria-hidden="true" /> {path}
          <span className={terminalCaret} data-term-caret="" aria-hidden="true" />
        </span>
        <span className="ms-[auto] text-muted-foreground wrap-anywhere" data-inference="term-tag" aria-hidden="true">
          {tag}
        </span>
      </div>
      <pre className={cn("p-[13px_clamp(13px,_1.8vw,_20px)_15px]", "m-0 overflow-x-auto [font:480_12.5px_/_1.75_var(--font-mono)] whitespace-pre")} data-inference="code">
        <HighlightedCode source={source} language={language} />
      </pre>
    </figure>
  );
}

function Section({
  id,
  index,
  icon,
  title,
  href,
  action,
  wide = false,
  children,
}: {
  id: string;
  index: string;
  icon: string;
  title: string;
  href: string;
  action: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="mt-[clamp(64px,8.5vw,120px)] [@media(width<=720px)]:mt-[clamp(54px,12vw,76px)]" id={id} data-site-section="" data-inference="section" aria-labelledby={id + "-heading"}>
      <header className={cn(
        sectionHead,
        "mb-[clamp(22px,3.2vw,40px)] flex-wrap items-end gap-x-7 gap-y-2.5",
        "[&_h2]:text-(length:--home-title) [&_h2]:leading-[1.04] [&_h2]:font-[660] [&_h2]:tracking-[-0.055em] [&_h2]:text-balance",
      )}>
        <div>
          <p className={cn("flex items-center gap-[7px]", "mb-2.5 text-ring font-mono font-[550] text-[11px] leading-normal tracking-[0.05em] lowercase opacity-85")} data-inference="stage">
            <ProductIcon name={icon} size={12} aria-hidden="true" /> {index} · {id}
          </p>
          <h2 id={id + "-heading"}>{title}</h2>
        </div>
        <a href={href} className={cn(textLink, "min-h-9 flex-none text-ring")}>
          {action} <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </header>
      <div className={wide ? "grid min-w-0" : "grid min-w-0 grid-cols-[minmax(0,1.05fr)_minmax(300px,0.95fr)] items-start gap-[clamp(16px,3vw,36px)] [@media(width<=900px)]:grid-cols-1"} data-inference={wide ? "wide" : "split"}>{children}</div>
    </section>
  );
}

const traceTotal = traceStages[traceStages.length - 1].end;

function TracePreview() {
  const [active, setActive] = useState(1);
  const selected = traceStages[active];
  return (
    <figure className={cn("relative grid gap-[13px] p-[clamp(13px,_1.8vw,_20px)_clamp(15px,_2vw,_24px)]", "m-0 border border-border rounded-lg bg-linear-145 from-card to-popover shadow-home-panel", siteReveal)} data-inference="trace" data-reveal="fade">
      <figcaption className={gatewayTraceHead} data-gateway-trace-head="">
        <span className={gatewayTraceLabel} data-gateway-trace-label="">
          <i className={gatewayTraceDot} data-gateway-trace-dot="" aria-hidden="true" /> example trace ·{" "}
          {(traceTotal / 1000).toFixed(1)} s
        </span>
        <span className="ms-[auto] text-muted-foreground [@media(width<=720px)]:w-full [@media(width<=720px)]:ms-0 [@media(width<=720px)]:[order:3]" data-inference="trace-firsttoken">first token 780 ms</span>
        <span className={gatewayTraceOutcome} data-gateway-trace-outcome="">
          <Check size={12} aria-hidden="true" /> settled
        </span>
      </figcaption>
      <div className={gatewayTraceBar} data-gateway-trace-bar="" aria-hidden="true">
        {traceStages.map(({ name, start, end }) => (
          <span className={gatewayTraceSegment}
            key={name}
            data-gateway-trace-segment={gatewayTraceSegmentKey(name)}
            style={{
              insetInlineStart: (start / traceTotal) * 100 + "%",
              width: ((end - start) / traceTotal) * 100 + "%",
            }}
          />
        ))}
        <span className={gatewayTraceScan} data-gateway-trace-scan="" />
      </div>
      <ol className="m-0 grid list-none grid-cols-4 gap-x-3.5 gap-y-2 p-0 [@media(width<=720px)]:grid-cols-1" data-inference="trace-stages">
        {traceStages.map(({ name, start, end, icon }, index) => (
          <li key={name}>
            <Button
              variant="ghost"
              size="auto"
              className="flex min-h-8.5 w-full min-w-0 items-baseline justify-start gap-1.75 rounded-compact border border-transparent bg-transparent px-1.75 py-1 text-start font-mono text-[11.5px] font-medium tracking-[0.045em] hover:bg-accent/55 focus-visible:bg-accent/55 aria-pressed:border-border/82 aria-pressed:bg-accent [&_svg]:flex-none [&_svg]:self-center [&_svg]:text-ring [&_svg]:opacity-80"
              type="button"
              aria-pressed={active === index}
              aria-controls="inference-trace-detail"
              onClick={() => setActive(index)}
            >
              <ProductIcon name={icon} size={13} aria-hidden="true" />
              <span className="text-foreground lowercase whitespace-nowrap overflow-hidden text-ellipsis" data-inference="trace-name">{name}</span>
              <span className="ms-[auto] text-muted-foreground tabular-nums whitespace-nowrap" data-inference="trace-ms">{end - start} ms</span>
            </Button>
          </li>
        ))}
      </ol>
      <div className="grid gap-1.25 border-t border-border/66 pt-3" data-inference="trace-detail" id="inference-trace-detail" aria-live="polite">
        <div className="flex items-baseline gap-2.25 font-mono text-[11.5px] font-medium tracking-[0.045em]">
          <strong className="font-semibold text-ring">{selected.name.toLowerCase()}</strong>{" "}
          <span className="text-muted-foreground tabular-nums">
            {selected.start.toLocaleString("en-US")}–{selected.end.toLocaleString("en-US")} ms
          </span>
        </div>
        <p className="m-0 text-sm leading-[1.55] text-muted-foreground motion-safe:animate-surface-enter">{selected.detail}</p>
      </div>
    </figure>
  );
}

const inferenceCopy = cn("grid gap-[clamp(14px,_1.8vw,_20px)] justify-items-start min-w-0", "[&>p]:max-w-[52ch] [&>p]:text-muted-foreground [&>p]:text-(length:--home-copy) [&>p]:leading-[1.6] [&>p_code]:text-foreground [&>p_code]:text-[0.86em] [&>p_code]:wrap-anywhere [&_[data-inference~=note]]:text-[0.875rem]");

function Inference() {
  return (
    <>
      <Section
        id="routing"
        index="01"
        icon="Radio"
        title="Sonnely picks the route."
        href="/models#available-models"
        action="Compare models and prices"
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            Every request runs on confidential compute selected by the gateway. Choose a model ID
            from the catalog; Sonnely routes it to an available attested execution environment and
            meters the tokens it reports back.
          </p>
          <Facts
            rows={[
              ["model", "catalog id"],
              ["route", "automatic confidential"],
              ["budget", "optional per-request cap"],
            ]}
          />
        </div>
        <CodeWindow
          path="~/inference/routing"
          tag={"post " + apiBasePath + "/chat/completions"}
          label="Chat Completions request and response"
          source={[
            '→ { "model": "deepseek-ai/DeepSeek-V4.1-Flash-1017",',
            '    "messages": [{ "role": "user", "content": "…" }] }',
            "",
            '← { "choices": [{ "message": { "content": "…" } }],',
            '    "usage": { "prompt_tokens": 18, "completion_tokens": 64 } }',
          ].join("\n")}
          language="http"
        />
      </Section>
      <Section
        id="streaming"
        index="02"
        icon="Activity"
        title="Stream with a budget."
        href="/docs/streaming"
        action="Read the streaming guide"
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            Use the Sonnely SDK or a Chat Completions client with streaming enabled. Ask for final
            usage when consuming the stream. Set a cap for one request with{" "}
            <code>max_cost_microusd</code>, alongside daily and lifetime limits on the API key.
          </p>
        </div>
        <CodeWindow
          path="~/inference/streaming"
          tag="json · stream options"
          label="Streaming request fragment"
          source={JSON.stringify(
            {
              stream: true,
              stream_options: { include_usage: true },
              max_cost_microusd: 500,
            },
            null,
            2,
          )}
          language="json"
        />
      </Section>
      <Section
        id="evidence"
        index="03"
        icon="Fingerprint"
        title="Know the privacy boundary."
        href="/docs/attestation"
        action="Review attestation evidence"
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            A trusted execution environment protects the model while it runs. Sonnely’s HTTPS
            gateway can read the request while forwarding it. Each route supplies its own evidence,
            so verify the claim in the optional Sonnely receipt before relying on a specific
            attestation guarantee.
          </p>
        </div>
        <FactCard
          path="~/inference/evidence"
          icon="Fingerprint"
          label="Privacy boundary roles"
          rows={[
            ["sonnely gateway", "validation, forwarding, settlement"],
            ["confidential tee", "model execution"],
            ["receipt", "route evidence"],
          ]}
        />
      </Section>
      <Section
        id="traces"
        index="04"
        icon="Radio"
        title="Follow the whole request."
        href="/docs/observability"
        action="Read the usage guide"
        wide
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            See where a request spent time, from reserving credits and executing the request to
            evidence verification and settlement. A pending billing hold stays visible while it is
            investigated.
          </p>
        </div>
        <TracePreview />
        <div className={inferenceCopy} data-inference="copy">
          <p data-inference="note">
            Trace data contains timing, route, and billing metadata — never prompt or response
            text. Your own tokens and charges are in Usage and Request logs; fleet-wide traces and
            provider compute costs stay with authorized operators.
          </p>
        </div>
      </Section>
      <Section
        id="usage"
        index="05"
        icon="Activity"
        title="Measure what you spend."
        href="/docs/observability"
        action="Read the usage guide"
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            Usage groups your workspace’s settled requests by model or UTC day: spend, tokens and
            request counts over the date range you choose. Export up to 100 settled requests as a
            batch for your own analytics, or download the loaded rows as CSV.
          </p>
        </div>
        <FactCard
          path="~/inference/usage"
          icon="Activity"
          label="Usage breakdown shape"
          rows={[
            ["breakdown", "by model · by key"],
            ["range", "utc date range"],
            ["export", "csv · usage batch"],
          ]}
        />
      </Section>
      <Section
        id="logs"
        index="06"
        icon="ReceiptText"
        title="Settle every request in the open."
        href="/docs/observability"
        action="Inspect request logs"
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            Every response carries an <code>X-Sonnely-Request-Id</code> header. Paste it into
            Request logs to see what the request was charged — charged, still reserved, or released
            after a failure — and filter your workspace history by date range or provider before
            exporting the rows.
          </p>
        </div>
        <CodeWindow
          path="~/inference/logs"
          tag="http · response headers"
          label="Response headers on every request"
          source={["x-sonnely-request-id: sr_9f2c…", "x-sonnely-provider: tinfoil"].join("\n")}
          language="http"
        />
      </Section>
      <Section
        id="batch"
        index="07"
        icon="Code2"
        title="Run inference in batch."
        href="/docs/batch"
        action="Read the batch guide"
      >
        <div className={inferenceCopy} data-inference="copy">
          <p>
            Upload up to 200 nonstreaming Chat Completions requests as JSONL and run them against
            your workspace credits, one at a time. The browser checkpoints progress, so an
            interrupted run resumes where it stopped, and completed responses export as JSONL.
          </p>
        </div>
        <FactCard
          path="~/inference/batch"
          icon="Code2"
          label="Batch run shape"
          rows={[
            ["rows", "up to 200 requests"],
            ["resume", "browser checkpoint"],
            ["results", "jsonl export"],
          ]}
        />
      </Section>
    </>
  );
}

const sections = [
  ["routing", "routing"],
  ["streaming", "streaming"],
  ["evidence", "privacy boundary"],
  ["traces", "traces"],
  ["usage", "usage"],
  ["logs", "request logs"],
  ["batch", "batch"],
] as const;

export function InferencePage() {
  return (
    <div className={cn(siteContainer, "pb-[clamp(30px,4vw,60px)]")} data-inference="page">
      <Hero />
      <nav className="sticky top-(--site-header-height) z-7 flex flex-wrap items-center gap-x-[clamp(12px,2vw,22px)] gap-y-1 border-y border-border/72 bg-popover/88 py-2.75 font-mono text-xs font-medium tracking-[0.03em] backdrop-blur-md [@media(width<=720px)]:static" data-inference="nav" aria-label="On this page">
        <span className={cn("inline-flex items-center gap-1.5", "me-[auto] text-muted-foreground [&_svg]:text-ring [&_svg]:opacity-85 [@media(width<=720px)]:w-full")} data-inference="nav-path" aria-hidden="true">
          <Terminal size={12} /> ~/inference
        </span>
        {sections.map(([id, label], position) => (
          <a className="inline-flex min-h-7.5 items-center gap-1.5 text-foreground lowercase hover:text-ring focus-visible:text-ring" key={id} href={"#" + id}>
            <span className="text-[10.5px] text-ring" aria-hidden="true">{String(position + 1).padStart(2, "0")}</span> {label}
          </a>
        ))}
      </nav>
      <Inference />
      <section className={cn(
        "relative isolate my-[clamp(76px,10vw,150px)_clamp(8px,1.5vw,20px)] flex min-h-[clamp(220px,22vw,300px)] items-end justify-between gap-5.5 overflow-hidden rounded-panel border border-border bg-card p-[clamp(18px,3.2vw,44px)] text-foreground",
        "after:absolute after:inset-0 after:-z-1 after:bg-gradient-inference-banner [&_[data-scene-part=image]]:[background-position:65%_53%]",
        "[@media(width<=720px)]:min-h-55.5 [@media(width<=720px)]:flex-col [@media(width<=720px)]:items-start [@media(width<=720px)]:justify-end [@media(width<=720px)]:rounded-lg [@media(width<=720px)]:after:bg-gradient-inference-banner-mobile",
      )} data-inference="closing" aria-labelledby="inference-closing-heading">
        <Scene />
        <div>
          <h2 className="text-(length:--home-title) leading-[1.04] font-[660] tracking-[-0.055em] text-balance" id="inference-closing-heading">Send your first request.</h2>
          <p className="mt-3 max-w-[42ch] text-(length:--home-copy) leading-[1.55]">
            Create an API key, pick a model from the catalog, and trace the call end to end.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5" data-site-actions="">
          <Button asChild size="touch" className="rounded-full">
            <a href="/console/keys">
              Create an API key <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </Button>
          <Button asChild variant="outline" size="touch" className="rounded-full">
            <a href="/docs/quickstart">
              Quickstart <ArrowRight size={15} aria-hidden="true" />
            </a>
          </Button>
        </div>
      </section>
    </div>
  );
}
