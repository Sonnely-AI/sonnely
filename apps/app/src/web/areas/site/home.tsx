import { CopyButton } from "../../../components/CopyButton.tsx";
import { Button } from "@repo/ui";
// spec/app/site/index.md, "Story: Check the service status"
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Braces,
  Check,
  Code2,
  FileText,
  Fingerprint,
  KeyRound,
  Pause,
  Play,
  Plus,
  ScanLine,
  Server,
  Terminal,
  Wallet,
} from "lucide-react";
import { useCallback, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { catalog } from "../../../../gen/app__models.ts";
import type { CatalogEntry, Route } from "../../../../gen/app__models.ts";
import { useAmbientMotion } from "./chrome.tsx";
import { HighlightedCode, sourceLines, SyntaxTokens, useSyntaxHighlight, type SyntaxLanguage } from "../../syntax.tsx";
import { Scene } from "./scene.tsx";
import {
  apiBasePath,
  featuredTypes,
  featuredUpstreamIds,
  formatRate,
  limits,
  modelPlaygroundHref,
  routeLabels,
  routeRates,
} from "./data.ts";
import {
  demoExamples,
  demoLanguages,
  requestCode,
  requestPathPoints,
  requestPathSteps,
  traceStages,
  type DemoLanguage,
} from "./content.ts";
import { articles } from "./journal.ts";
import { PlatformLinks } from "./products.tsx";
import { ProductIcon } from "./icons.tsx";
import {
  cardLinkArrow,
  eyebrow,
  markColors,
  modelMark,
  sectionHead,
  textLink,
  siteContainer,
} from "./ui.ts";

const featured = (id: string): CatalogEntry | undefined =>
  catalog.find((entry) => entry.provider === "NearAI" && entry.upstreamId === id);
const chatRoute = (entry: CatalogEntry | undefined): Route | undefined =>
  entry?.routes.find((route) => route.endpoint === "ChatCompletions");
const featuredEntries = featuredUpstreamIds
  .map((id) => featured(id))
  .filter((entry): entry is CatalogEntry => entry !== undefined);
const demoModels = featuredEntries.slice(0, 3);
const demoSyntaxLanguages = {
  cURL: "bash",
  Python: "python",
  JavaScript: "javascript",
} as const satisfies Record<DemoLanguage, SyntaxLanguage>;

const track = `polygon(${[
  ...requestPathPoints.map(([x, y]) => `${x}% ${y}%`),
  ...[...requestPathPoints].reverse().map(([x, y]) => `${x}% calc(${y}% + 1.5px)`),
].join(", ")})`;

function RequestPath() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const motion = useAmbientMotion();
  const [visible, setVisible] = useState(false);
  const looping = motion && !paused && visible;
  const observeVisibility = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    let intersects = false;
    const sync = () => setVisible(intersects && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting;
      sync();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", sync);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  const pulseRef = useRef<HTMLSpanElement>(null);
  const pulseAnimationRef = useRef<Animation | undefined>(undefined);
  const step = requestPathSteps[active];
  const [x, y] = requestPathPoints[step.point];

  function travel(fromIndex: number, toIndex: number) {
    const from = requestPathSteps[fromIndex].point;
    const to = requestPathSteps[toIndex].point;
    if (!motion || from === to) return;
    const path =
      from < to
        ? requestPathPoints.slice(from, to + 1)
        : requestPathPoints.slice(to, from + 1).reverse();
    const frames = path.map(([x, y]) => ({ left: `${x}%`, top: `${y}%`, opacity: 1 }));
    frames[0].opacity = 0;
    frames[frames.length - 1].opacity = 0;
    pulseAnimationRef.current?.cancel();
    pulseAnimationRef.current = pulseRef.current?.animate(frames, {
      duration: 185 * Math.abs(to - from),
      easing: "linear",
    });
  }

  function activate(index: number, pause = true) {
    if (pause) setPaused(true);
    if (index === active) return;
    travel(active, index);
    setActive(index);
  }

  return (
    <section
      className="relative mx-auto" ref={observeVisibility}
      data-request-landscape=""
      id="request-path"
      aria-labelledby="request-path-title"
    >
      {looping && (
        <span
          className="absolute" data-request-ticker=""
          aria-hidden="true"
          onAnimationIteration={() => activate((active + 1) % requestPathSteps.length, false)}
        />
      )}
      <div
        className="relative isolate w-full" data-request-stage=""
        data-step={active}
        style={
          {
            "--route-shape": track,
            "--track-remaining": `${100 - x}%`,
            "--station-x": `${x}%`,
            "--station-y": `${y}%`,
          } as CSSProperties
        }
      >
        <div role="img" aria-label="Illustration of a Japanese forest village">
          <Scene variant="hero" />
        </div>
        <div data-request-track="" aria-hidden="true">
          <div data-request-track-line="" />
          <div data-request-track-progress="">
            <div data-request-track-line="" />
          </div>
          <span className="absolute" data-request-pulse="" ref={pulseRef} />
        </div>
        <div data-request-stations="" role="group" aria-labelledby="request-path-title">
          {requestPathSteps.map(({ point, label, short, icon }, index) => (
            <Button variant="ghost" size="auto"
              className="absolute grid place-items-center p-0" type="button"
              data-request-station=""
              key={label}
              style={{
                left: `${requestPathPoints[point][0]}%`,
                top: `${requestPathPoints[point][1]}%`,
              }}
              aria-label={`${short}: ${label}`}
              aria-pressed={active === index}
              aria-controls="request-path-detail"
              onClick={() => activate(index)}
            >
              <span className="grid place-items-center" data-request-station-icon="">
                <ProductIcon name={icon} size={16} />
              </span>
              <span className="absolute content-center" data-request-station-label="">{short}</span>
            </Button>
          ))}
        </div>
      </div>
      <div className="grid items-center" data-request-caption="">
        <div className="grid gap-1" data-request-caption-heading="">
          <h2 id="request-path-title">Follow the request</h2>
          <span data-request-step-count="">
            Step {active + 1} of {requestPathSteps.length}
          </span>
        </div>
        <div data-request-caption-copy="">
          <div data-request-caption-measure="" aria-hidden="true">
            {requestPathSteps.map(({ label, description }) => (
              <p key={label}>
                <strong>{label}.</strong> {description}
              </p>
            ))}
          </div>
          <div id="request-path-detail" aria-live={looping ? "off" : "polite"} aria-atomic="true">
            <p key={step.label}>
              <strong>{step.label}.</strong> {step.description}
            </p>
          </div>
        </div>
        <div className="grid items-center" data-request-caption-actions="">
          <a href={step.link} className={textLink}>
            <span>{step.action}</span> <ArrowUpRight size={15} />
          </a>
          <Button
            type="button"
            variant="outline" size="touch"
            data-request-tour-button=""
            disabled={!motion}
            onClick={() => setPaused(!paused)}
          >
            {looping ? <Pause size={15} /> : <Play size={15} />}
            {!motion ? "Motion off" : looping ? "Pause trace" : "Resume trace"}
          </Button>
        </div>
      </div>
    </section>
  );
}

function HomeDemo() {
  const [active, setActive] = useState(0);
  const [language, setLanguage] = useState<DemoLanguage>("cURL");
  const [showJson, setShowJson] = useState(false);
  const example = demoExamples[active];
  const model = demoModels[active] ?? featuredEntries[0];
  const modelId = model ? (chatRoute(model)?.modelId ?? model.upstreamId) : "";
  const source = requestCode(language, modelId, example.instruction + "\n\n" + example.input).join("\n");
  const lines = sourceLines(source);
  const highlighted = useSyntaxHighlight(source, demoSyntaxLanguages[language]);
  const sampleResponse = {
    model: modelId,
    choices: [{ index: 0, message: { role: "assistant", content: example.output } }],
  };

  return (
    <section data-home-quickstart="" id="quickstart" aria-labelledby="home-quickstart-heading">
      <div className={sectionHead} data-reveal="rise">
        <div>
          <h2 id="home-quickstart-heading">Your first API request.</h2>
        </div>
        <div className="grid justify-items-start gap-1" data-home-quickstart-aside="">
          <p>
            <a href="/console/keys">Create an API key</a> and export it as{" "}
            <code>SONNELY_API_KEY</code>. Pick a language, then copy the example into your terminal
            or app.
          </p>
          <div className="flex flex-wrap" data-home-quickstart-links="">
            <a href="/docs/quickstart" className={textLink}>
              Read the quickstart <ArrowRight size={16} aria-hidden="true" />
            </a>
            <a href="/docs/sdks" className={textLink}>
              SDKs <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
      <div data-term="" data-home-quickstart-term="" data-scan data-reveal="fade">
        <div data-term-chrome="">
          <span data-term-path="">
            <Terminal size={13} aria-hidden="true" /> ~/quickstart
            <span data-term-caret="" aria-hidden="true" />
          </span>
          <span data-quickstart-endpoint="">
            <span data-quickstart-method="">post</span>
            <code>{apiBasePath}/chat/completions</code>
          </span>
        </div>
        <div data-quickstart-toolbar="">
          <span data-quickstart-toolbar-label="" id="home-api-example-label">
            example
          </span>
          <div
            className="relative isolate grid grid-cols-3" data-home-api-segments=""
            role="group"
            aria-labelledby="home-api-example-label"
            style={{ "--segment": active } as CSSProperties}
          >
            {demoExamples.map(({ label }, index) => (
              <Button variant="ghost" size="auto"
                type="button"
                key={label}
                aria-pressed={active === index}
                onClick={() => setActive(index)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        <div data-quickstart-panes="">
          <div data-quickstart-request="">
            <div data-quickstart-pane-head="">
              <span data-quickstart-pane-label="">
                <i aria-hidden="true">→</i> request
              </span>
              <div
                className="relative isolate grid grid-cols-3" data-home-api-segments=""
                role="group"
                aria-label="Request language"
                style={{ "--segment": demoLanguages.indexOf(language) } as CSSProperties}
              >
                {demoLanguages.map((option) => (
                  <Button variant="ghost" size="auto"
                    type="button"
                    key={option}
                    aria-pressed={language === option}
                    onClick={() => setLanguage(option)}
                  >
                    {option}
                  </Button>
                ))}
              </div>
              <CopyButton variant="ghost" className="h-8.5 rounded-compact px-2.5 font-mono text-xs [@media(width<=780px)]:min-h-11" key={language + active} value={source} label="Copy request" />
            </div>
            <pre data-home-api-code="" aria-label={language + " request"}>
              <code>
                {lines.map((line, index) => (
                  <span className="grid" data-home-api-line="" key={line.offset}>
                    <span aria-hidden="true">{index + 1}</span>
                    <span>{highlighted ? <SyntaxTokens line={highlighted.tokens[index] ?? [line]} /> : line.content}</span>
                  </span>
                ))}
              </code>
            </pre>
          </div>
          <div data-quickstart-response="">
            <div data-quickstart-pane-head="">
              <span data-quickstart-pane-label="">
                <i aria-hidden="true">←</i> response · sample
              </span>
              <Button
                variant="ghost" size="sm" className="h-8.5 rounded-compact px-2.5 font-mono text-xs aria-pressed:bg-accent aria-pressed:text-ring [@media(width<=780px)]:min-h-11"
                type="button"
                aria-pressed={showJson}
                onClick={() => setShowJson(!showJson)}
              >
                json
              </Button>
            </div>
            <div data-quickstart-result="" aria-live="polite">
              {showJson ? (
                <pre key={active} aria-label="Sample response JSON">
                  <HighlightedCode source={JSON.stringify(sampleResponse, null, 2)} language="json" />
                </pre>
              ) : (
                <p key={active}>
                  {example.output}
                  <span data-term-caret="" aria-hidden="true" />
                </p>
              )}
            </div>
            <div data-quickstart-response-foot="">
              <span>
                <i data-term-dot="" aria-hidden="true" /> {model?.name}
              </span>
              {model && (
                <a
                  className={textLink}
                  href={modelPlaygroundHref(modelId, model.provider)}
                  aria-label={"Open in playground: " + model.name}
                >
                  Open in playground <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function RouteSample() {
  return (
    <div data-gateway-sample="" data-gateway-route="">
      <p>Example route</p>
      <ul>
        <li data-selected="">
          <Server size={15} aria-hidden="true" /> <strong>Confidential TEE</strong>
          <span>
            <Check size={13} aria-hidden="true" /> Selected
          </span>
        </li>
      </ul>
    </div>
  );
}

function EndpointSample() {
  return (
    <div data-gateway-sample="" data-gateway-endpoint="">
      <p>Typed clients</p>
      <dl>
        <div>
          <dt>typescript</dt>
          <dd>
            <code>new Sonnely(…)</code>
          </dd>
        </div>
        <div>
          <dt>python</dt>
          <dd>
            <code>Sonnely(…)</code>
          </dd>
        </div>
      </dl>
    </div>
  );
}

function BudgetSample() {
  return (
    <div data-gateway-sample="" data-gateway-budget="">
      <p>Example key budget</p>
      <dl>
        <div>
          <dt>Daily limit</dt>
          <dd>$5.00</dd>
        </div>
        <div>
          <dt>Lifetime limit</dt>
          <dd>$75.00</dd>
        </div>
      </dl>
    </div>
  );
}

function FundingPath() {
  return (
    <div data-gateway-sample="" data-gateway-funding="">
      <span>USDC or SOL</span>
      <ArrowRight size={16} aria-hidden="true" />
      <span>Compute credits</span>
    </div>
  );
}

const traceTotal = traceStages[traceStages.length - 1].end;

function GatewayTrace() {
  return (
    <figure data-gateway-trace="" data-reveal="fade">
      <figcaption data-gateway-trace-head="">
        <span data-gateway-trace-label="">
          <i data-gateway-trace-dot="" aria-hidden="true" /> example trace ·{" "}
          {(traceTotal / 1000).toFixed(1)} s
        </span>
        <span data-gateway-trace-outcome="">
          <Check size={12} aria-hidden="true" /> settled
        </span>
      </figcaption>
      <div data-gateway-trace-bar="" aria-hidden="true">
        {traceStages.map(({ name, start, end }) => (
          <span
            key={name}
            data-gateway-trace-segment={name.split(" ")[0].toLowerCase()}
            style={{
              insetInlineStart: (start / traceTotal) * 100 + "%",
              width: ((end - start) / traceTotal) * 100 + "%",
            }}
          />
        ))}
        <span data-gateway-trace-scan="" />
      </div>
      <ol data-gateway-trace-stages="">
        {traceStages.map(({ name, start, end, icon }) => (
          <li key={name}>
            <ProductIcon name={icon} size={13} />
            <span data-gateway-trace-name="">{name}</span>
            <span data-gateway-trace-ms="">{end - start} ms</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}

const capabilities = [
  {
    id: "api",
    stage: "request",
    icon: Braces,
    title: "Sonnely SDKs",
    body: "Use the typed TypeScript or Python client for completions, streams, receipts, and request references.",
    href: "/docs/sdks",
    action: "Install an SDK",
    Sample: EndpointSample,
  },
  {
    id: "budget",
    stage: "limit",
    icon: KeyRound,
    title: "A budget for each key",
    body: "Set daily and lifetime limits for each key. See what each request cost in Usage.",
    href: "/docs/keys",
    action: "Set up API keys",
    Sample: BudgetSample,
  },
  {
    id: "route",
    stage: "execute",
    icon: Fingerprint,
    title: "Confidential inference",
    body: "Run models on confidential compute and check the evidence published for each request.",
    href: "/inference#evidence",
    action: "Verify the attestation",
    Sample: RouteSample,
  },
  {
    id: "funding",
    stage: "settle",
    icon: Wallet,
    title: "Solana sign-in and funding",
    body: "Sign in with your Solana wallet. When checkout is available, top up with USDC or SOL.",
    href: "/docs/billing",
    action: "See how funding works",
    Sample: FundingPath,
  },
] as const;

function HomeCapabilities() {
  return (
    <section data-site-section="" data-home-capabilities="" aria-labelledby="capabilities-heading">
      <header className={sectionHead}>
        <div>
          <p className={eyebrow}>The gateway</p>
          <h2 id="capabilities-heading">From request to receipt.</h2>
        </div>
        <p>Send a request, set a limit, and see what you were charged.</p>
      </header>
      <GatewayTrace />
      <ul data-gateway-grid="" role="list">
        {capabilities.map(({ id, stage, icon: Icon, title, body, href, action, Sample }, index) => (
          <li
            key={id}
            data-gateway-tile=""
            data-reveal={id === "route" ? "fade" : "rise"}
          >
            <div data-gateway-part="copy">
              <span data-gateway-part="icon">
                <Icon size={19} aria-hidden="true" />
              </span>
              <div>
                <p data-gateway-part="stage" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")} · {stage}
                </p>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </div>
            <Sample />
            <a href={href} className={textLink}>
              {action} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function HomeModelList() {
  return (
    <section data-site-section="" data-home-models="" aria-labelledby="home-models-heading">
      <div className={sectionHead}>
        <h2 id="home-models-heading">Choose your model.</h2>
        <a href="/models#available-models" className={textLink}>
          Compare models and pricing <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
      <div data-home-model-catalog="" data-reveal="fade">
        <div data-home-model-columns="" aria-hidden="true">
          <span>Model</span>
          <span>Privacy route</span>
          <span>Context window</span>
          <span>Input / output per 1M tokens</span>
        </div>
        <ul className="grid" data-home-model-list="" role="list">
          {featuredEntries.map((model) => {
            const route = chatRoute(model);
            const rates = route ? routeRates(route) : {};
            const featuredType = featuredTypes[model.upstreamId];
            return (
              <li key={model.upstreamId}>
                <a
                  href={route ? modelPlaygroundHref(route.modelId, model.provider) : "/console/chat"}
                  data-home-model-row=""
                >
                  <div data-home-model-identity="">
                    <span
                      className={modelMark + " " + (markColors[model.color] ?? markColors.smoke)}
                      aria-hidden="true"
                    >
                      {model.mark || (model.name.match(/[a-z0-9]/i)?.[0].toUpperCase() ?? "•")}
                    </span>
                    <div>
                      <h3>{model.name}</h3>
                      <p>{model.summary}</p>
                    </div>
                  </div>
                  <span className="justify-self-start" data-home-model-route="">{routeLabels[model.privacy]}</span>
                  <span data-home-model-context="">
                    {featuredType?.context ?? "—"} <span>tokens</span>
                  </span>
                  <span data-home-model-rates="">
                    {formatRate(rates.Input ?? 0)} <span>/</span> {formatRate(rates.Output ?? 0)}
                    <small>input / output per 1M</small>
                  </span>
                  <span className="inline-flex justify-end items-center gap-1" data-home-model-action="">
                    Try <ArrowUpRight size={15} aria-hidden="true" />
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

const workloads = [
  {
    icon: FileText,
    slug: "notes",
    title: "Make sense of messy notes",
    prompt: "What did we decide, and what’s still open?",
    model: 0,
  },
  {
    icon: ScanLine,
    slug: "handoff",
    title: "Pull out the details",
    prompt: "Find the owner and due date in this handoff.",
    model: 1,
  },
  {
    icon: Code2,
    slug: "retry",
    title: "Read unfamiliar code",
    prompt: "Explain how this retry delay changes after each failure.",
    model: 2,
  },
] as const;

function HomeWorkloads() {
  return (
    <section data-site-section="" data-home-workloads="" aria-labelledby="workloads-heading">
      <div className={sectionHead}>
        <h2 id="workloads-heading">Start with a real task.</h2>
      </div>
      <div className="grid grid-cols-3" data-home-workload-grid="">
        {workloads.map(({ icon: Icon, slug, title, prompt, model }, index) => {
          const entry = featuredEntries[model];
          const route = entry ? chatRoute(entry) : undefined;
          return (
            <article className="relative grid items-start" data-workload-card="" key={title} data-reveal="rise">
              <header className="flex items-center gap-2" data-workload-card-head="">
                <Icon size={14} aria-hidden="true" />
                <span>
                  task/{String(index + 1).padStart(2, "0")} · {slug}
                </span>
              </header>
              <h3>{title}</h3>
              <blockquote className="flex items-start gap-2.5 self-stretch" data-workload-prompt="">
                <span data-workload-prompt-mark="" aria-hidden="true">
                  ›
                </span>
                <span>
                  {prompt}
                  <span className="inline-block" data-workload-caret="" aria-hidden="true" />
                </span>
              </blockquote>
              {entry && route && (
                <a className={textLink} href={modelPlaygroundHref(route.modelId, entry.provider)}>
                  Try {entry.name} <ArrowUpRight size={14} aria-hidden="true" />
                </a>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

function KeyPreview() {
  return (
    <>
      <div data-preview-part="hero">
        <strong>$5.00</strong>
        <span>daily cap</span>
      </div>
      <dl>
        <div>
          <dt>key</dt>
          <dd>docs-assistant</dd>
        </div>
        <div>
          <dt>lifetime cap</dt>
          <dd>$75.00</dd>
        </div>
        <div>
          <dt>expiry</dt>
          <dd>30 days</dd>
        </div>
      </dl>
    </>
  );
}

function UsagePreview() {
  return (
    <>
      <div data-preview-part="hero">
        <strong>$0.000193</strong>
        <span>charge · glm 5.3 flash</span>
        <div data-preview-usage-bar="" aria-hidden="true">
          <span />
          <span />
        </div>
      </div>
      <dl>
        <div>
          <dt>input tokens</dt>
          <dd>1,240</dd>
        </div>
        <div>
          <dt>output tokens</dt>
          <dd>186</dd>
        </div>
      </dl>
    </>
  );
}

function PaymentPreview() {
  return (
    <>
      <div data-preview-part="hero">
        <strong>+$5.00</strong>
        <span>compute credits</span>
      </div>
      <dl>
        <div>
          <dt>payment</dt>
          <dd>5.00 usdc</dd>
        </div>
        <div>
          <dt>network</dt>
          <dd>solana mainnet</dd>
        </div>
        <div>
          <dt>status</dt>
          <dd>
            finalized <Check size={12} aria-hidden="true" />
          </dd>
        </div>
      </dl>
    </>
  );
}

const workspaceCards = [
  {
    id: "keys",
    label: "API keys",
    previewTitle: "API key",
    icon: KeyRound,
    title: "Give each app its own key",
    description:
      "Set daily and lifetime caps, choose an expiry, and revoke keys from the workspace.",
    link: "/console/keys",
    action: "Manage keys",
    Preview: KeyPreview,
  },
  {
    id: "usage",
    label: "Usage",
    previewTitle: "Request ledger",
    icon: Activity,
    title: "See what a request cost",
    description:
      "Look up a request to see which model and key ran it, how many tokens it used, and what you paid.",
    link: "/console/usage",
    action: "View usage",
    Preview: UsagePreview,
  },
  {
    id: "funding",
    label: "Funding",
    previewTitle: "Solana Pay receipt",
    icon: Wallet,
    title: "Fund from a Solana wallet",
    description:
      "When checkout is enabled, fund credits with USDC and verify the finalized transfer.",
    link: "/docs/billing",
    action: "See how settlement works",
    Preview: PaymentPreview,
  },
] as const;

function WorkspacePreview() {
  const [active, setActive] = useState(0);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowUp":
        next = (index + workspaceCards.length - 1) % workspaceCards.length;
        break;
      case "ArrowDown":
        next = (index + 1) % workspaceCards.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = workspaceCards.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setActive(next);
    event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
  }

  return (
    <section data-site-section="" data-home-workspace="" aria-labelledby="workspace-title">
      <div className={sectionHead}>
        <h2 id="workspace-title">Keys, usage, and credits.</h2>
        <a className={textLink} href="/pricing">
          See pricing <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
      <div
        data-workspace-showcase=""
        data-reveal="fade"
        className="grid grid-cols-[minmax(0,1fr)] gap-[clamp(14px,2.5vw,36px)] rounded-md border border-border p-(--home-inset) min-[741px]:grid-cols-[minmax(172px,0.42fr)_minmax(0,1.58fr)]"
      >
        <div
          data-workspace-tabs=""
          className="grid content-start gap-1.75"
          role="tablist"
          aria-orientation="vertical"
          aria-label="Workspace preview"
        >
          {workspaceCards.map(({ id, label, icon: Icon }, index) => (
            <Button variant="ghost" size="auto"
              className="relative min-h-[46px] justify-start gap-2.5 rounded-control border border-transparent px-3.5 py-2 text-start font-mono text-[12.5px] tracking-[0.04em] text-muted-foreground lowercase hover:bg-secondary aria-selected:border-border aria-selected:bg-accent aria-selected:text-foreground aria-selected:[&_svg]:text-ring"
              id={"workspace-tab-" + id}
              type="button"
              role="tab"
              key={id}
              aria-selected={active === index}
              aria-controls={"workspace-panel-" + id}
              tabIndex={active === index ? 0 : -1}
              onClick={() => setActive(index)}
              onKeyDown={(event) => navigate(event, index)}
            >
              <span data-workspace-tab-index="" className="text-[10.5px] text-ring" aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <Icon size={18} aria-hidden="true" /> {label}
            </Button>
          ))}
        </div>
        {workspaceCards.map(
          ({ id, previewTitle, icon: Icon, title, description, link, action, Preview }, index) => (
            <div
              data-workspace-preview=""
              className="min-w-0"
              id={"workspace-panel-" + id}
              role="tabpanel"
              aria-labelledby={"workspace-tab-" + id}
              hidden={index !== active}
              tabIndex={0}
              key={id}
            >
              {index === active && (
                <>
                  <div data-workspace-visual="" className="min-w-0">
                    <figure data-site-preview="">
                      <figcaption>
                        <Icon size={15} aria-hidden="true" /> <strong>{previewTitle}</strong>
                        <small>example</small>
                      </figcaption>
                      <div data-preview-part="body">
                        <Preview />
                      </div>
                    </figure>
                  </div>
                  <div data-workspace-preview-copy="" className="px-0.5 pt-4.5">
                    <h3 className="[margin-bottom:6px] text-[clamp(19px,1.8vw,25px)]">{title}</h3>
                    <p className="text-muted-foreground">{description}</p>
                    <a className={`${textLink} min-h-11 text-ring`} href={link}>
                      {action} <ArrowUpRight size={16} aria-hidden="true" />
                    </a>
                  </div>
                </>
              )}
            </div>
          ),
        )}
      </div>
    </section>
  );
}

const featuredArticles = ["read-a-gateway-trace", "choose-a-model", "credits-and-quotes"];

function HomeResources() {
  return (
    <>
      <section data-site-section="" data-home-guides="" aria-labelledby="guides-heading">
        <div className={sectionHead}>
          <h2 id="guides-heading">Practical guides.</h2>
          <a className={textLink} href="/blog">
            Read the journal <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className="grid" data-home-resources="">
          {featuredArticles.map((slug) => {
            const article = articles.find((item) => item.slug === slug)!;
            return (
              <a href={"/blog/" + slug} data-resource-row="" key={slug} data-reveal="rise">
                <span>{article.category}</span>
                <div>
                  <h3>{article.title}</h3>
                  <p>{article.summary}</p>
                </div>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            );
          })}
        </div>
      </section>
      <section data-site-section="" data-site-split="" data-site-faq="" aria-labelledby="questions-heading">
        <div data-site-intro="" data-reveal="rise">
          <h2 id="questions-heading">Good to know.</h2>
          <a className={textLink} href="/contact">
            Contact Sonnely <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div data-site-questions="">
          <details name="home-questions" data-reveal="fade">
            <summary>
              What can I try without a wallet? <Plus size={17} aria-hidden="true" />
            </summary>
            <p>
              Explore the model catalog or try a sample in the playground. To send a live request,
              connect an eligible wallet and add credits.
            </p>
          </details>
          <details name="home-questions" data-reveal="fade">
            <summary>
              What can I send through the API? <Plus size={17} aria-hidden="true" />
            </summary>
            <p>
              Send text Chat Completions requests with up to {limits.messages} messages and request
              up to {limits.maxOutputTokens.toLocaleString("en-US")} output tokens. See{" "}
              <a href="/docs/api#request-limits" aria-label="Request limits in the API reference">request limits</a> for the JSON size cap.
            </p>
          </details>
          <details name="home-questions" data-reveal="fade">
            <summary>
              What does the usage ledger store? <Plus size={17} aria-hidden="true" />
            </summary>
            <p>
              It records the model, key label, token counts, request status, and charge. The gateway
              reads prompt text during forwarding. Playground chat history is kept server-side under
              your wallet, and Settings can turn it off or erase it.{" "}
              <a href="/docs/attestation#data-handling" aria-label="Data handling in the attestation guide">Read about data handling</a>.
            </p>
          </details>
          <details name="home-questions" data-reveal="fade">
            <summary>
              Can I use a Solana Seeker? <Plus size={17} aria-hidden="true" />
            </summary>
            <p>
              Open Sonnely in Chrome on Seeker and choose Solana mobile wallet when connecting. At
              checkout, you can also open a Solana Pay link or scan its QR code with a compatible
              wallet. <a href="/docs/billing" aria-label="Mobile checkout steps in the billing guide">See the mobile checkout steps</a>.
            </p>
          </details>
        </div>
      </section>
    </>
  );
}

export function Home() {
  return (
    <>
      <section data-home-hero="" aria-labelledby="home-hero-heading">
        <div className={siteContainer} data-hero-intro="">
          <h1 id="home-hero-heading">
            Private AI<span>.</span>
          </h1>
          <div data-hero-content="">
            <p data-hero-description="">
              Confidential inference for your apps through one OpenAI-compatible API.
            </p>
            <div data-site-actions="">
              <Button asChild size="touch" className="min-h-11.5 rounded-full [@media(width<=360px)]:gap-1.5 [@media(width<=360px)]:px-3">
                <a href="/console/chat">
                  Open console <ArrowUpRight size={17} aria-hidden="true" />
                </a>
              </Button>
              <Button asChild variant="outline" size="touch" className="min-h-11.5 rounded-full [@media(width<=360px)]:gap-1.5 [@media(width<=360px)]:px-3">
                <a href="#quickstart">
                  API quickstart <ArrowDown size={16} aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
        </div>
        <RequestPath />
      </section>
      <div className={siteContainer} data-home="">
        <HomeDemo />
        <nav className="grid grid-cols-3 gap-0" data-home-platform="" data-reveal="fade" aria-label="Platform integrations">
          <a href="/docs/billing">
            <span className="grid place-items-center" data-home-platform-icon="">
              <Wallet size={18} aria-hidden="true" />
            </span>
            <span>
              <strong>Solana</strong>
              <small>Wallet sign-in and USDC funding</small>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" className={cardLinkArrow} />
          </a>
          <a href="/inference#routing">
            <span className="grid place-items-center" data-home-platform-icon="">
              <Fingerprint size={18} aria-hidden="true" />
            </span>
            <span>
              <strong>Confidential compute</strong>
              <small>Hardware-isolated execution</small>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" className={cardLinkArrow} />
          </a>
          <a href="/docs/api">
            <span className="grid place-items-center" data-home-platform-icon="">
              <Terminal size={18} aria-hidden="true" />
            </span>
            <span>
              <strong>OpenAI-compatible API</strong>
              <small>Chat Completions</small>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" className={cardLinkArrow} />
          </a>
        </nav>
        <HomeCapabilities />
        <HomeModelList />
        <HomeWorkloads />
        <WorkspacePreview />
        <PlatformLinks />
        <HomeResources />
        <section
          className="items-end" data-home-closing=""
          aria-labelledby="home-closing-heading"
          data-reveal="fade"
        >
          <Scene />
          <div>
            <h2 id="home-closing-heading">Start in the console.</h2>
            <p>
              Try a sample in the playground. When you’re ready to run a live request, connect your
              Solana wallet.
            </p>
          </div>
          <div data-site-actions="">
            <Button asChild size="touch" className="rounded-full">
              <a href="/console/chat">
                Open console <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="outline" size="touch" className="rounded-full">
              <a href="/docs/sdks">
                SDKs <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </Button>
          </div>
        </section>
      </div>
    </>
  );
}
