import { CopyButton } from "../../../components/CopyButton.tsx";
import { Button, cn } from "@repo/ui";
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
  sitePreview,
  previewBody,
  siteQuestions,
  siteQuestion,
  siteQuestionSummary,
  siteQuestionAnswer,
  siteReveal,
  terminal,
  terminalChrome,
  terminalPath,
  terminalCaret,
  gatewayTraceHead,
  gatewayTraceLabel,
  gatewayTraceDot,
  gatewayTraceOutcome,
  gatewayTraceBar,
  gatewayTraceSegment,
  gatewayTraceScan,
  siteSplit,
  siteIntro,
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
      className={cn(
        "relative mx-auto",
        "[width:min(1540px,_calc(100%_-_48px))]",
        "[@media(width<=780px)]:[width:calc(100%_-_24px)]",
      )} ref={observeVisibility}
      data-request-landscape=""
      id="request-path"
      aria-labelledby="request-path-title"
    >
      {looping && (
        <span
          className={cn(
            "absolute",
            "w-[1px] h-[1px] opacity-0 pointer-events-none animate-request-ticker",
          )} data-request-ticker=""
          aria-hidden="true"
          onAnimationIteration={() => activate((active + 1) % requestPathSteps.length, false)}
        />
      )}
      <div
        className={cn(
          "relative isolate w-full",
          "[--route:var(--art-route)] overflow-hidden min-h-[325px] max-h-135 [aspect-ratio:3.08] border border-border [border-radius:var(--radius-compact)_var(--radius-compact)_0_0] bg-art-stage",
          "after:absolute after:[z-index:-1] after:inset-0 after:content-[''] after:[background:radial-gradient(ellipse_24%_41%_at_var(--station-x)_var(--station-y),--alpha(var(--art-scrim)_/_1%),--alpha(var(--art-scrim)_/_18%)),var(--gradient-request-veil)] after:shadow-request-frame after:pointer-events-none",
          "[@media(width<=780px)]:min-h-70 [@media(width<570px)]:[aspect-ratio:1.26]",
          "[@media(width>=570px)_and_(width<=780px)]:[aspect-ratio:2.1]",
        )} data-request-stage=""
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
        <div className={"[[data-request-stage]_>_&]:absolute [[data-request-stage]_>_&]:[z-index:-2] [[data-request-stage]_>_&]:inset-0"} role="img" aria-label="Illustration of a Japanese forest village">
          <Scene variant="hero" />
        </div>
        <div className={cn(
          "absolute inset-0",
          "pointer-events-none drop-shadow-request-track",
        )} data-request-track="" aria-hidden="true">
          <div className={cn(
            "absolute inset-0",
            "[background:--alpha(var(--art-track)_/_58%)] [clip-path:var(--route-shape)]",
            "[[data-request-track-progress]_&]:[background:var(--route)]",
          )} data-request-track-line="" />
          <div className={cn(
            "absolute inset-0",
            "[clip-path:inset(0_var(--track-remaining)_0_0)] [transition:clip-path_660ms_var(--ease-standard)]",
          )} data-request-track-progress="">
            <div className={cn(
              "absolute inset-0",
              "[background:--alpha(var(--art-track)_/_58%)] [clip-path:var(--route-shape)]",
              "[[data-request-track-progress]_&]:[background:var(--route)]",
            )} data-request-track-line="" />
          </div>
          <span className={cn(
            "absolute",
            "z-1 w-2 h-2 rounded-full opacity-0 bg-art-pure shadow-request-pulse [transform:translate(-50%,_-50%)] pointer-events-none",
            "motion-reduce:hidden",
          )} data-request-pulse="" ref={pulseRef} />
        </div>
        <div className={"absolute inset-0"} data-request-stations="" role="group" aria-labelledby="request-path-title">
          {requestPathSteps.map(({ point, label, short, icon }, index) => (
            <Button variant="ghost" size="auto"
              className={cn(
                "absolute grid place-items-center p-0",
                "w-11 h-11 [transform:translate(-50%,_-50%)] border-0 rounded-full bg-transparent text-art-pure",
                "focus-visible:[outline-color:var(--art-pure)] focus-visible:[outline-offset:1px]",
              )} type="button"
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
              <span className={cn(
                "grid place-items-center",
                "[border:1px_solid_--alpha(var(--art-pure)_/_58%)] [background:--alpha(var(--art-station)_/_84%)] shadow-station-control",
                "w-8.5 h-8.5 rounded-full [transition:box-shadow_200ms,_background_200ms]",
                "[[data-request-station][aria-pressed='true']_&]:[border-color:var(--route)] [[data-request-station][aria-pressed='true']_&]:bg-primary [[data-request-station][aria-pressed='true']_&]:shadow-station-selected",
                "motion-safe:[[data-request-station][aria-pressed='true']_&::after]:absolute motion-safe:[[data-request-station][aria-pressed='true']_&::after]:inset-[3px] motion-safe:[[data-request-station][aria-pressed='true']_&::after]:[border:1px_solid_var(--route)] motion-safe:[[data-request-station][aria-pressed='true']_&::after]:rounded-full motion-safe:[[data-request-station][aria-pressed='true']_&::after]:content-[''] motion-safe:[[data-request-station][aria-pressed='true']_&::after]:pointer-events-none motion-safe:[[data-request-station][aria-pressed='true']_&::after]:animate-request-ripple",
              )} data-request-station-icon="">
                <ProductIcon name={icon} size={16} />
              </span>
              <span className={cn(
                "absolute content-center",
                "[border:1px_solid_--alpha(var(--art-pure)_/_58%)] [background:--alpha(var(--art-station)_/_84%)] shadow-station-control",
                "[left:calc(100%_+_1px)] min-h-7 [padding:3px_8px] rounded-compact text-[12px] font-[570] whitespace-nowrap",
                "[[data-request-station]:last-child_&]:left-auto [[data-request-station]:last-child_&]:[right:calc(100%_+_1px)]",
                "[[data-request-station]:hover_&]:bg-art-station-hover",
                "[@media(width<=360px)]:min-h-[23px] [@media(width<=360px)]:[padding-inline:5px] [@media(width<=360px)]:text-[10px]",
              )} data-request-station-label="">{short}</span>
            </Button>
          ))}
        </div>
      </div>
      <div className={cn(
        "grid items-center",
        "grid-cols-[minmax(138px,_0.48fr)_minmax(0,_1.65fr)_minmax(264px,_0.9fr)] [gap:12px_clamp(12px,_2.5vw,_38px)] min-h-22 [padding:15px_clamp(14px,_2vw,_27px)] border border-border [border-top:0] [border-radius:0_0_var(--radius-xl)_var(--radius-xl)] [background:linear-gradient(180deg,_var(--popover),_var(--card))] shadow-request-caption",
        "[&_h2]:text-foreground [&_h2]:text-[14px] [&_h2]:font-[620] [&_h2]:tracking-[-0.01em]",
        "[&_p]:text-muted-foreground [&_p]:text-[14px]",
        "[&_strong]:text-foreground [&_strong]:font-[580]",
        "[&_a]:min-h-9",
        "[@media(width<=780px)]:min-h-41 [@media(width<=780px)]:grid-cols-[minmax(0,_1fr)] [@media(width<=780px)]:[align-content:start] [@media(width<=780px)]:gap-2 [@media(width<=780px)]:[padding-block:13px]",
        "[@media(width<=780px)]:[&_a]:min-h-11",
        "[&_a_svg]:[flex:none]",
      )} data-request-caption="">
        <div className={cn(
          "grid gap-1",
          "[@media(width<=780px)]:grid-cols-[1fr_auto] [@media(width<=780px)]:items-baseline",
        )} data-request-caption-heading="">
          <h2 id="request-path-title">Follow the request</h2>
          <span className={"text-muted-foreground [font:500_11px_var(--font-mono)]"} data-request-step-count="">
            Step {active + 1} of {requestPathSteps.length}
          </span>
        </div>
        <div className={cn(
          "grid items-center",
          "[&_>_*]:[grid-area:1_/_1]",
        )} data-request-caption-copy="">
          <div className={cn(
            "grid items-center",
            "[&_>_p]:[grid-area:1_/_1]",
            "[visibility:hidden] [user-select:none]",
          )} data-request-caption-measure="" aria-hidden="true">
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
        <div className={cn(
          "grid items-center",
          "grid-cols-[minmax(0,_1fr)_auto] [gap:clamp(6px,_1.2vw,_16px)]",
        )} data-request-caption-actions="">
          <a href={step.link} className={textLink}>
            <span>{step.action}</span> <ArrowUpRight size={15} />
          </a>
          <Button className={cn(
            "[&:is([data-motion-toggle='switch'],_[data-request-tour-button]):disabled]:opacity-48 [&:is([data-motion-toggle='switch'],_[data-request-tour-button]):disabled]:saturate-30",
            "[[data-request-caption]_&]:min-h-11 [[data-request-caption]_&]:min-w-33 [[data-request-caption]_&]:[padding-inline:11px]",
          )}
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
    <section className={"[padding-block:clamp(30px,_4.6vw,_64px)_clamp(34px,_4.5vw,_60px)]"} data-home-quickstart="" id="quickstart" aria-labelledby="home-quickstart-heading">
      <div className={cn(
        sectionHead,
        siteReveal,
      )} data-reveal="rise">
        <div>
          <h2 id="home-quickstart-heading">Your first API request.</h2>
        </div>
        <div className={cn(
          "grid justify-items-start gap-1",
          "max-w-[42ch]",
          "[&_>_p]:text-muted-foreground [&_>_p]:text-[0.9375rem] [&_>_p]:leading-[1.6]",
          "[&_>_p_code]:text-foreground [&_>_p_code]:text-[0.86em] [&_>_p_code]:[overflow-wrap:anywhere]",
          "[&_>_p_a]:text-foreground [&_>_p_a]:underline [&_>_p_a]:[text-decoration-color:var(--border)] [&_>_p_a]:[text-underline-offset:3px]",
          "[&_>_p_a:hover]:[text-decoration-color:var(--ring)]",
        )} data-home-quickstart-aside="">
          <p>
            <a href="/console/keys">Create an API key</a> and export it as{" "}
            <code>SONNELY_API_KEY</code>. Pick a language, then copy the example into your terminal
            or app.
          </p>
          <div className={cn(
            "flex flex-wrap",
            "[gap:0_16px]",
            "[&_.text-link]:min-h-10 [&_.text-link]:text-ring",
          )} data-home-quickstart-links="">
            <a href="/docs/quickstart" className={textLink}>
              Read the quickstart <ArrowRight size={16} aria-hidden="true" />
            </a>
            <a href="/docs/sdks" className={textLink}>
              SDKs <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
      <div className={cn(terminal, siteReveal)} data-term="" data-home-quickstart-term="" data-scan data-reveal="fade">
        <div className={terminalChrome} data-term-chrome="">
          <span className={terminalPath} data-term-path="">
            <Terminal size={13} aria-hidden="true" /> ~/quickstart
            <span className={cn(terminalCaret, "[[data-quickstart-result]_&]:ms-[5px] [[data-quickstart-result]_&]:[translate:0_2.5px]")} data-term-caret="" aria-hidden="true" />
          </span>
          <span className={cn(
            "inline-flex items-center gap-2 min-w-0 [margin-inline-start:auto]",
            "[&_code]:text-foreground [&_code]:[overflow-wrap:anywhere]",
            "[@media(width<=480px)]:[margin-inline-start:0] [@media(width<=480px)]:[flex-basis:100%]",
          )} data-quickstart-endpoint="">
            <span className={"[padding:2.5px_6px] rounded-compact bg-accent text-api-method-foreground font-[650] lowercase"} data-quickstart-method="">post</span>
            <code>{apiBasePath}/chat/completions</code>
          </span>
        </div>
        <div className={"flex items-center flex-wrap [gap:8px_14px] [padding:9px_clamp(13px,_1.8vw,_20px)] [border-bottom:1px_solid_--alpha(var(--border)_/_66%)]"} data-quickstart-toolbar="">
          <span className={"text-muted-foreground [font:500_11.5px_var(--font-mono)] tracking-[0.05em]"} data-quickstart-toolbar-label="" id="home-api-example-label">
            example
          </span>
          <div
            className={cn(
              "relative isolate grid grid-cols-3",
              "p-[3px] [border:1px_solid_--alpha(var(--border)_/_72%)] rounded-control bg-secondary",
              "before:content-[''] before:absolute before:[inset:3px_auto_3px_3px] before:[z-index:-1] before:[width:calc((100%_-_6px)_/_3)] before:rounded-compact before:bg-card before:shadow-segment-selected before:[transform:translateX(calc(var(--segment)_*_100%))]",
              "[&_button]:min-h-8.5 [&_button]:[padding:3px_clamp(6px,_1vw,_13px)] [&_button]:border-0 [&_button]:rounded-compact [&_button]:bg-transparent [&_button]:text-muted-foreground [&_button]:[font:560_12px_var(--font-mono)] [&_button]:tracking-[0.02em] [&_button]:whitespace-nowrap",
              "motion-safe:before:[transition:transform_230ms_var(--ease-standard)]",
              "[@media(width<=780px)]:[&_button]:min-h-11",
              "[@media(width<=405px)]:[&_button]:[padding-inline:7px]",
              "[&_button:hover]:text-foreground",
              "[&_button[aria-pressed='true']]:text-ring",
              "[[data-quickstart-request]_&_button]:min-h-7.5 [[data-quickstart-request]_&_button]:text-[11.5px]",
            )} data-home-api-segments=""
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
        <div className={cn(
          "grid grid-cols-[minmax(0,_1.65fr)_minmax(0,_1fr)]",
          "[@media(width<=900px)]:grid-cols-[minmax(0,_1fr)]",
        )} data-quickstart-panes="">
          <div className={"min-w-0"} data-quickstart-request="">
            <div className={cn(
              "flex items-center flex-wrap [gap:6px_10px] min-h-13 [padding:7px_clamp(12px,_1.7vw,_18px)] [border-bottom:1px_solid_--alpha(var(--border)_/_55%)]",
              "[@media(width<=405px)]:[gap:4px_8px]",
            )} data-quickstart-pane-head="">
              <span className={cn(
                "inline-flex items-center gap-[7px] [margin-inline-end:auto] text-muted-foreground [font:500_11.5px_var(--font-mono)] tracking-[0.05em] whitespace-nowrap",
                "[&_>_i]:[font-style:normal] [&_>_i]:text-ring",
                "[@media(width<=405px)]:[flex-basis:100%]",
              )} data-quickstart-pane-label="">
                <i aria-hidden="true">→</i> request
              </span>
              <div
                className={cn(
                  "relative isolate grid grid-cols-3",
                  "p-[3px] [border:1px_solid_--alpha(var(--border)_/_72%)] rounded-control bg-secondary",
                  "before:content-[''] before:absolute before:[inset:3px_auto_3px_3px] before:[z-index:-1] before:[width:calc((100%_-_6px)_/_3)] before:rounded-compact before:bg-card before:shadow-segment-selected before:[transform:translateX(calc(var(--segment)_*_100%))]",
                  "[&_button]:min-h-8.5 [&_button]:[padding:3px_clamp(6px,_1vw,_13px)] [&_button]:border-0 [&_button]:rounded-compact [&_button]:bg-transparent [&_button]:text-muted-foreground [&_button]:[font:560_12px_var(--font-mono)] [&_button]:tracking-[0.02em] [&_button]:whitespace-nowrap",
                  "motion-safe:before:[transition:transform_230ms_var(--ease-standard)]",
                  "[@media(width<=780px)]:[&_button]:min-h-11",
                  "[@media(width<=405px)]:[&_button]:[padding-inline:7px]",
                  "[&_button:hover]:text-foreground",
                  "[&_button[aria-pressed='true']]:text-ring",
                  "[[data-quickstart-request]_&_button]:min-h-7.5 [[data-quickstart-request]_&_button]:text-[11.5px]",
                )} data-home-api-segments=""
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
            <pre className={"[--api-gutter:clamp(12px,_1.7vw,_20px)] min-h-60.5 m-0 [padding:15px_var(--api-gutter)_20px] text-foreground text-[clamp(12px,_1.05vw,_13px)] leading-[1.75]"} data-home-api-code="" aria-label={language + " request"}>
              <code>
                {lines.map((line, index) => (
                  <span className={cn(
                    "grid",
                    "grid-cols-[2ch_minmax(0,_1fr)] [gap:clamp(9px,_1.2vw,_18px)] min-h-[1.75em]",
                    "[&_>_:first-child]:text-muted-foreground [&_>_:first-child]:[font-variant-numeric:tabular-nums] [&_>_:first-child]:opacity-72 [&_>_:first-child]:text-right [&_>_:first-child]:[user-select:none]",
                    "[&_>_:last-child]:whitespace-pre-wrap [&_>_:last-child]:[overflow-wrap:anywhere]",
                  )} data-home-api-line="" key={line.offset}>
                    <span aria-hidden="true">{index + 1}</span>
                    <span>{highlighted ? <SyntaxTokens line={highlighted.tokens[index] ?? [line]} /> : line.content}</span>
                  </span>
                ))}
              </code>
            </pre>
          </div>
          <div className={cn(
            "flex min-w-0 flex-col [border-inline-start:1px_solid_--alpha(var(--border)_/_66%)] [background:--alpha(var(--secondary)_/_55%)]",
            "[@media(width<=900px)]:[border-inline-start:0] [@media(width<=900px)]:[border-top:1px_solid_--alpha(var(--border)_/_66%)]",
          )} data-quickstart-response="">
            <div className={cn(
              "flex items-center flex-wrap [gap:6px_10px] min-h-13 [padding:7px_clamp(12px,_1.7vw,_18px)] [border-bottom:1px_solid_--alpha(var(--border)_/_55%)]",
              "[@media(width<=405px)]:[gap:4px_8px]",
            )} data-quickstart-pane-head="">
              <span className={cn(
                "inline-flex items-center gap-[7px] [margin-inline-end:auto] text-muted-foreground [font:500_11.5px_var(--font-mono)] tracking-[0.05em] whitespace-nowrap",
                "[&_>_i]:[font-style:normal] [&_>_i]:text-ring",
                "[@media(width<=405px)]:[flex-basis:100%]",
              )} data-quickstart-pane-label="">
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
            <div className={cn(
              "[flex:1] [min-height:calc(2lh_+_8px)] [padding:14px_clamp(12px,_1.7vw,_18px)] text-foreground [font:480_13px_/_1.7_var(--font-mono)] [overflow-wrap:anywhere]",
              "[&_pre]:text-[12px] [&_pre]:leading-[1.65] [&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]",
              "motion-safe:[[data-site-shell][data-motion='on']_&_>_:is(p,_pre)]:animate-site-response",
            )} data-quickstart-result="" aria-live="polite">
              {showJson ? (
                <pre key={active} aria-label="Sample response JSON">
                  <HighlightedCode source={JSON.stringify(sampleResponse, null, 2)} language="json" />
                </pre>
              ) : (
                <p key={active}>
                  {example.output}
                  <span className={cn(terminalCaret, "[[data-quickstart-result]_&]:ms-[5px] [[data-quickstart-result]_&]:[translate:0_2.5px]")} data-term-caret="" aria-hidden="true" />
                </p>
              )}
            </div>
            <div className={cn(
              "flex items-center flex-wrap [gap:5px_12px] mt-auto [padding:9px_clamp(12px,_1.7vw,_18px)] [border-top:1px_solid_--alpha(var(--border)_/_55%)] text-muted-foreground [font:500_11.5px_var(--font-mono)] tracking-[0.045em]",
              "[&_>_span]:inline-flex [&_>_span]:items-center [&_>_span]:gap-[7px] [&_>_span]:min-w-0",
              "[&_.text-link]:min-h-8.5 [&_.text-link]:[margin-inline-start:auto] [&_.text-link]:text-ring [&_.text-link]:font-mono [&_.text-link]:text-[11.5px] [&_.text-link]:tracking-[0.045em]",
              "[@media(width<=780px)]:[&_.text-link]:min-h-11",
            )} data-quickstart-response-foot="">
              <span>
                <i className={cn(
                  "w-1.5 h-1.5 [flex:none] rounded-full bg-ring",
                  "motion-safe:[[data-site-shell][data-motion='on']_&]:animate-terminal-pulse",
                )} data-term-dot="" aria-hidden="true" /> {model?.name}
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
    <div className={cn(
      "grid [align-content:center] min-w-0 [align-self:stretch] [padding:10px_12px] border border-border rounded-control bg-quiet-surface font-mono text-[12px]",
      "[&_>_p]:text-muted-foreground [&_>_p]:text-[11px]",
      "[&_dt]:text-muted-foreground [&_dt]:text-[11px]",
      "[padding:clamp(10px,_2vw,_16px)]",
      "[&_ul]:grid [&_ul]:gap-[5px] [&_ul]:[margin:10px_0_0] [&_ul]:p-0 [&_ul]:[list-style:none]",
      "[&_li]:flex [&_li]:items-center [&_li]:flex-wrap [&_li]:gap-2 [&_li]:[padding:6px_9px] [&_li]:rounded-compact [&_li]:text-muted-foreground",
      "[&_li_>_span]:inline-flex [&_li_>_span]:items-center [&_li_>_span]:gap-1 [&_li_>_span]:ml-auto [&_li_>_span]:text-ring [&_li_>_span]:text-[11px]",
    )} data-gateway-sample="" data-gateway-route="">
      <p>Example route</p>
      <ul>
        <li className={"[[data-gateway-route]_li&]:bg-accent [[data-gateway-route]_li&]:text-foreground"} data-selected="">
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
    <div className={cn(
      "grid [align-content:center] min-w-0 [align-self:stretch] [padding:10px_12px] border border-border rounded-control bg-quiet-surface font-mono text-[12px]",
      "[&_>_p]:text-muted-foreground [&_>_p]:text-[11px]",
      "[&_dt]:text-muted-foreground [&_dt]:text-[11px]",
      "grid gap-2",
      "[&_dl]:grid [&_dl]:gap-1.5 [&_dl]:m-0",
      "[&_dl_div]:flex [&_dl_div]:items-baseline [&_dl_div]:justify-between [&_dl_div]:flex-wrap [&_dl_div]:[gap:3px_10px]",
      "[&_dd]:m-0 [&_dd]:text-foreground",
      "[&_code]:[overflow-wrap:anywhere]",
    )} data-gateway-sample="" data-gateway-endpoint="">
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
    <div className={cn(
      "grid [align-content:center] min-w-0 [align-self:stretch] [padding:10px_12px] border border-border rounded-control bg-quiet-surface font-mono text-[12px]",
      "[&_>_p]:text-muted-foreground [&_>_p]:text-[11px]",
      "[&_dt]:text-muted-foreground [&_dt]:text-[11px]",
      "[&_dl]:grid [&_dl]:grid-cols-[repeat(2,_minmax(0,_1fr))] [&_dl]:gap-2 [&_dl]:[margin:7px_0_0]",
      "[&_dd]:[margin:2px_0_0] [&_dd]:text-[15px] [&_dd]:[overflow-wrap:anywhere]",
    )} data-gateway-sample="" data-gateway-budget="">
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
    <div className={cn(
      "grid [align-content:center] min-w-0 [align-self:stretch] [padding:10px_12px] border border-border rounded-control bg-quiet-surface font-mono text-[12px]",
      "[&_>_p]:text-muted-foreground [&_>_p]:text-[11px]",
      "[&_dt]:text-muted-foreground [&_dt]:text-[11px]",
      "flex items-center justify-center flex-wrap [gap:5px_9px]",
      "[&_>_svg]:text-ring",
    )} data-gateway-sample="" data-gateway-funding="">
      <span>USDC or SOL</span>
      <ArrowRight size={16} aria-hidden="true" />
      <span>Compute credits</span>
    </div>
  );
}

const traceTotal = traceStages[traceStages.length - 1].end;

function GatewayTrace() {
  return (
    <figure className={cn(
      siteReveal,
      "relative overflow-hidden grid gap-3 [margin:0_0_var(--home-collection-gap)] [padding:clamp(13px,_1.8vw,_20px)_clamp(15px,_2vw,_24px)] border border-border [border-radius:var(--radius)] [background:linear-gradient(145deg,_var(--card),_var(--popover))] shadow-home-panel",
      "after:content-[''] after:absolute after:inset-0 after:pointer-events-none after:bg-gradient-terminal-scan after:[translate:-115%_0]",
      "motion-safe:[[data-site-shell][data-motion='on']_&::after]:animate-terminal-scan",
    )} data-gateway-trace="" data-reveal="fade">
      <figcaption className={gatewayTraceHead} data-gateway-trace-head="">
        <span className={gatewayTraceLabel} data-gateway-trace-label="">
          <i className={gatewayTraceDot} data-gateway-trace-dot="" aria-hidden="true" /> example trace ·{" "}
          {(traceTotal / 1000).toFixed(1)} s
        </span>
        <span className={gatewayTraceOutcome} data-gateway-trace-outcome="">
          <Check size={12} aria-hidden="true" /> settled
        </span>
      </figcaption>
      <div className={gatewayTraceBar} data-gateway-trace-bar="" aria-hidden="true">
        {traceStages.map(({ name, start, end }) => (
          <span className={gatewayTraceSegment} key={name} data-gateway-trace-segment={name.split(" ")[0].toLowerCase()}
            style={{
              insetInlineStart: (start / traceTotal) * 100 + "%",
              width: ((end - start) / traceTotal) * 100 + "%",
            }}
          />
        ))}
        <span className={gatewayTraceScan} data-gateway-trace-scan="" />
      </div>
      <ol className={cn(
        "grid grid-cols-[repeat(4,_minmax(0,_1fr))] [gap:8px_14px] m-0 p-0 [list-style:none]",
        "[@media(width<=640px)]:grid-cols-[repeat(2,_minmax(0,_1fr))]",
        "[&_li]:flex [&_li]:items-baseline [&_li]:gap-[7px] [&_li]:min-w-0 [&_li]:[font:500_11.5px_var(--font-mono)] [&_li]:tracking-[0.045em]",
        "[&_svg]:[align-self:center] [&_svg]:text-ring [&_svg]:opacity-80",
      )} data-gateway-trace-stages="">
        {traceStages.map(({ name, start, end, icon }) => (
          <li key={name}>
            <ProductIcon name={icon} size={13} />
            <span className={"text-foreground lowercase whitespace-nowrap overflow-hidden [text-overflow:ellipsis]"} data-gateway-trace-name="">{name}</span>
            <span className={"[margin-inline-start:auto] text-muted-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap"} data-gateway-trace-ms="">{end - start} ms</span>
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
    <section className={cn(
      "[padding:85px_0_0]",
      "[@media(width<=930px)]:pt-16",
      "[:is(.home,[data-home])_>_&]:[--home-section-gap:var(--home-gap)] [:is(.home,[data-home])_>_&]:relative [:is(.home,[data-home])_>_&]:pt-0 [:is(.home,[data-home])_>_&]:[margin-top:var(--home-section-gap)]",
    )} data-site-section="" data-home-capabilities="" aria-labelledby="capabilities-heading">
      <header className={sectionHead}>
        <div>
          <p className={eyebrow}>The gateway</p>
          <h2 id="capabilities-heading">From request to receipt.</h2>
        </div>
        <p>Send a request, set a limit, and see what you were charged.</p>
      </header>
      <GatewayTrace />
      <ul className={cn(
        "m-0 p-0 [list-style:none]",
        "grid grid-cols-[repeat(4,_minmax(0,_1fr))] [gap:var(--home-collection-gap)]",
        "[@media(width<=1180px)]:grid-cols-[repeat(2,_minmax(0,_1fr))]",
        "[@media(width<=720px)]:flex [@media(width<=720px)]:flex-col",
      )} data-gateway-grid="" role="list">
        {capabilities.map(({ id, stage, icon: Icon, title, body, href, action, Sample }, index) => (
          <li className={cn(
            siteReveal,
            "motion-safe:[@supports(animation-timeline:view())]:[[data-site-shell][data-motion='on']_&:nth-child(2n)]:[animation-range:entry_6%_entry_88%]",
            "[&_h3]:text-[length:var(--home-card-title)] [&_h3]:font-[660] [&_h3]:leading-[1.2] [&_h3]:tracking-[-0.032em]",
            "relative grid grid-rows-[auto_1fr] [gap:clamp(12px,_1.45vw,_18px)] [padding:var(--home-inset)] min-w-0 border border-border [border-radius:var(--radius)] [background:linear-gradient(145deg,_var(--card),_var(--popover))] shadow-home-panel",
            "[&:has([data-gateway-sample])]:grid-rows-[auto_1fr_auto]",
            "before:content-[''] before:absolute before:[inset:0_0_auto] before:h-[1px] before:[border-radius:var(--radius-line)] before:bg-gradient-section-divider before:opacity-0 before:[transition:opacity_180ms]",
            "[&_.text-link::after]:content-[''] [&_.text-link::after]:absolute [&_.text-link::after]:inset-0 [&_.text-link::after]:[border-radius:var(--radius)]",
            "[&:has(.text-link:is(:hover,_:focus-visible))]:[border-color:var(--shell-control-border,_var(--input))]",
            "[&:has(.text-link:is(:hover,_:focus-visible))::before]:opacity-100",
            "[&_.text-link:focus-visible::after]:[outline:2px_solid_var(--shell-focus-color,_var(--ring))] [&_.text-link:focus-visible::after]:[outline-offset:-2px]",
            "[&_.text-link]:[justify-self:start] [&_.text-link]:text-ring",
            "[@media(width<=720px)]:gap-2.5",
          )}
            key={id}
            data-gateway-tile=""
            data-reveal={id === "route" ? "fade" : "rise"}
          >
            <div className={cn(
              "flex items-start [gap:clamp(9px,_1.25vw,_14px)]",
              "[&_p]:max-w-[46ch] [&_p]:mt-[5px] [&_p]:text-muted-foreground [&_p]:text-[0.875rem] [&_p]:leading-[1.55]",
            )} data-gateway-part="copy">
              <span className={"grid place-items-center w-9.5 h-9.5 [flex:0_0_auto] border border-border rounded-sm bg-secondary text-ring"} data-gateway-part="icon">
                <Icon size={19} aria-hidden="true" />
              </span>
              <div>
                <p className={cn(
                  "mb-1.5 text-ring [font:550_11px_var(--font-mono)] tracking-[0.05em] lowercase opacity-85",
                  "[:is([data-gateway-part='copy'])_&]:mt-0",
                )} data-gateway-part="stage" aria-hidden="true">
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
    <section className={cn(
      "[padding:85px_0_0]",
      "[@media(width<=930px)]:pt-16",
      "[:is(.home,[data-home])_>_&]:[--home-section-gap:var(--home-gap)] [:is(.home,[data-home])_>_&]:relative [:is(.home,[data-home])_>_&]:pt-0 [:is(.home,[data-home])_>_&]:[margin-top:var(--home-section-gap)]",
    )} data-site-section="" data-home-models="" aria-labelledby="home-models-heading">
      <div className={sectionHead}>
        <h2 id="home-models-heading">Choose your model.</h2>
        <a href="/models#available-models" className={textLink}>
          Compare models and pricing <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
      <div className={cn(
        siteReveal,
        "[border:1px_solid_var(--home-model-frame,_var(--border))] [border-radius:var(--radius)] [background:var(--home-model-frame,_var(--card))] shadow-home-elevation",
      )} data-home-model-catalog="" data-reveal="fade">
        <div className={cn(
          "grid grid-cols-[minmax(0,_1fr)_minmax(92px,_0.22fr)_minmax(96px,_0.22fr)_minmax(132px,_0.29fr)_46px] items-center [gap:clamp(7px,_1.6vw,_23px)] [padding-inline:var(--home-inset)]",
          "min-h-11.5 [border-bottom:1px_solid_var(--home-model-frame,_var(--border))] [border-radius:calc(var(--radius)_-_1px)_calc(var(--radius)_-_1px)_0_0] [background:var(--home-model-frame,_var(--secondary))] text-muted-foreground [font:550_11px_var(--font-mono)]",
          "[@media(width<=720px)]:hidden",
        )} data-home-model-columns="" aria-hidden="true">
          <span>Model</span>
          <span>Privacy route</span>
          <span>Context window</span>
          <span>Input / output per 1M tokens</span>
        </div>
        <ul className={cn(
          "grid",
          "m-0 p-0 [list-style:none]",
          "[&_li_+_li]:[border-top:1px_solid_var(--home-model-frame,_var(--border))]",
          "[gap:var(--home-model-row-gap,_0)]",
        )} data-home-model-list="" role="list">
          {featuredEntries.map((model) => {
            const route = chatRoute(model);
            const rates = route ? routeRates(route) : {};
            const featuredType = featuredTypes[model.upstreamId];
            return (
              <li key={model.upstreamId}>
                <a className={cn(
                  "grid grid-cols-[minmax(0,_1fr)_minmax(92px,_0.22fr)_minmax(96px,_0.22fr)_minmax(132px,_0.29fr)_46px] items-center [gap:clamp(7px,_1.6vw,_23px)] [padding-inline:var(--home-inset)]",
                  "[padding-block:11px] min-h-17 [border:1px_solid_var(--home-model-row-outline,_transparent)] [border-radius:var(--radius)] bg-card",
                  "[&:hover]:bg-model-hover",
                  "focus-visible:bg-model-hover",
                  "focus-visible:[outline-offset:-2px]",
                  "[@media(width<=720px)]:grid-cols-[minmax(0,_0.85fr)_minmax(0,_0.85fr)_minmax(0,_1fr)_auto] [@media(width<=720px)]:[gap:7px_8px]",
                )}
                  href={route ? modelPlaygroundHref(route.modelId, model.provider) : "/console/chat"}
                  data-home-model-row=""
                >
                  <div className={cn(
                    "flex gap-[9px] items-center",
                    "[&_>_div]:min-w-0",
                    "[&_h3]:text-[15px] [&_h3]:[overflow-wrap:anywhere]",
                    "[&_p]:text-muted-foreground [&_p]:font-normal [&_p]:text-[13px] [&_p]:mt-[3px] [&_p]:max-w-[42ch]",
                    "[[data-home-model-row]_&]:gap-2.5",
                    "[@media(width<=720px)]:[[data-home-model-row]_&]:[grid-column:1_/_4] [@media(width<=720px)]:[[data-home-model-row]_&]:items-start [@media(width<=720px)]:[[data-home-model-row]_&]:pb-0.5",
                    "[[data-home-model-row]_&_p]:max-w-[none] [[data-home-model-row]_&_p]:mt-[1px] [[data-home-model-row]_&_p]:leading-[1.4]",
                  )} data-home-model-identity="">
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
                  <span className={cn(
                    "justify-self-start",
                    "[padding:4px_7px] rounded-compact [background:--alpha(var(--accent)_/_73%)] text-[11px] font-[630] text-ring",
                    "[@media(width<=720px)]:text-[11px] [@media(width<=720px)]:[align-self:start]",
                  )} data-home-model-route="">{routeLabels[model.privacy]}</span>
                  <span className={cn(
                    "[font:520_12px_var(--font-mono)] [font-variant-numeric:tabular-nums]",
                    "[&_>_span]:text-muted-foreground",
                    "[@media(width<=720px)]:[&_>_span]:static [@media(width<=720px)]:[&_>_span]:block [@media(width<=720px)]:[&_>_span]:w-auto [@media(width<=720px)]:[&_>_span]:h-auto [@media(width<=720px)]:[&_>_span]:[clip-path:none] [@media(width<=720px)]:[&_>_span]:text-[9px] [@media(width<=720px)]:[&_>_span]:whitespace-normal",
                    "[@media(width<=720px)]:text-[11px] [@media(width<=720px)]:[align-self:start]",
                  )} data-home-model-context="">
                    {featuredType?.context ?? "—"} <span>tokens</span>
                  </span>
                  <span className={cn(
                    "[font:520_12px_var(--font-mono)] [font-variant-numeric:tabular-nums]",
                    "[&_>_:is(span,_small)]:text-muted-foreground",
                    "[&_small]:absolute [&_small]:w-[1px] [&_small]:h-[1px] [&_small]:overflow-hidden [&_small]:[clip-path:inset(50%)] [&_small]:whitespace-nowrap",
                    "[@media(width<=720px)]:[grid-column:3_/_5]",
                    "[@media(width<=720px)]:[&_small]:static [@media(width<=720px)]:[&_small]:block [@media(width<=720px)]:[&_small]:w-auto [@media(width<=720px)]:[&_small]:h-auto [@media(width<=720px)]:[&_small]:[clip-path:none] [@media(width<=720px)]:[&_small]:text-[9px] [@media(width<=720px)]:[&_small]:whitespace-normal",
                    "[@media(width<=720px)]:text-[11px] [@media(width<=720px)]:[align-self:start]",
                  )} data-home-model-rates="">
                    {formatRate(rates.Input ?? 0)} <span>/</span> {formatRate(rates.Output ?? 0)}
                    <small>input / output per 1M</small>
                  </span>
                  <span className={cn(
                    "inline-flex justify-end items-center gap-1",
                    "text-[13px] font-[560]",
                    "[[data-home-model-row]:hover_&]:text-ring",
                    "[@media(width<=720px)]:[grid-column:4] [@media(width<=720px)]:[grid-row:1] [@media(width<=720px)]:[align-self:start] [@media(width<=720px)]:min-h-8",
                  )} data-home-model-action="">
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
    <section className={cn(
      "[padding:85px_0_0]",
      "[@media(width<=930px)]:pt-16",
      "[:is(.home,[data-home])_>_&]:[--home-section-gap:var(--home-gap)] [:is(.home,[data-home])_>_&]:relative [:is(.home,[data-home])_>_&]:pt-0 [:is(.home,[data-home])_>_&]:[margin-top:var(--home-section-gap)]",
      "[:is(.home,[data-home])_>_&]:[--home-section-gap:clamp(64px,_8vw,_116px)]",
    )} data-site-section="" data-home-workloads="" aria-labelledby="workloads-heading">
      <div className={sectionHead}>
        <h2 id="workloads-heading">Start with a real task.</h2>
      </div>
      <div className={cn(
        "grid grid-cols-3",
        "[gap:var(--home-collection-gap)]",
        "[@media(width<=600px)]:grid-cols-[minmax(0,_1fr)] [@media(width<=600px)]:gap-[13px]",
      )} data-home-workload-grid="">
        {workloads.map(({ icon: Icon, slug, title, prompt, model }, index) => {
          const entry = featuredEntries[model];
          const route = entry ? chatRoute(entry) : undefined;
          return (
            <article className={cn(
              "relative grid items-start",
              siteReveal,
              "grid-rows-[auto_auto_1fr_auto] [gap:clamp(13px,_1.6vw,_18px)] [padding:0_var(--home-inset)_var(--home-inset)] border border-border [border-radius:var(--radius)] [background:linear-gradient(155deg,_var(--card),_var(--secondary))] shadow-home-panel",
              "[&_>_h3]:text-[length:var(--home-card-title)] [&_>_h3]:font-[650] [&_>_h3]:leading-[1.2]",
              "[&_a]:min-h-10 [&_a]:[justify-self:start] [&_a]:text-ring",
            )} data-workload-card="" key={title} data-reveal="rise">
              <header className={cn(
                "flex items-center gap-2",
                "[margin-inline:calc(var(--home-inset)_*_-1)] [padding:10px_var(--home-inset)] [border-bottom:1px_solid_var(--border)] [border-radius:calc(var(--radius)_-_1px)_calc(var(--radius)_-_1px)_0_0] bg-secondary bg-gradient-terminal-toolbar text-muted-foreground [font:500_11.5px_var(--font-mono)] tracking-[0.05em] lowercase",
                "[&_svg]:text-ring [&_svg]:opacity-85",
              )} data-workload-card-head="">
                <Icon size={14} aria-hidden="true" />
                <span>
                  task/{String(index + 1).padStart(2, "0")} · {slug}
                </span>
              </header>
              <h3>{title}</h3>
              <blockquote className={cn(
                "flex items-start gap-2.5 self-stretch",
                "m-0 [padding:13px_14px] border border-border rounded-control bg-quiet-surface text-foreground [font:480_13px_/_1.65_var(--font-mono)]",
              )} data-workload-prompt="">
                <span className={"text-ring font-semibold"} data-workload-prompt-mark="" aria-hidden="true">
                  ›
                </span>
                <span>
                  {prompt}
                  <span className={cn(
                    "inline-block",
                    "w-[7px] h-[13px] [margin-inline-start:5px] [translate:0_2.5px] bg-ring opacity-80",
                    "motion-safe:[[data-site-shell][data-motion='on']_&]:animate-terminal-cursor",
                    "motion-safe:[[data-site-shell][data-motion='on']_[data-workload-card]:nth-child(2)_&]:[animation-delay:380ms]",
                    "motion-safe:[[data-site-shell][data-motion='on']_[data-workload-card]:nth-child(3)_&]:[animation-delay:760ms]",
                  )} data-workload-caret="" aria-hidden="true" />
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
      <div className={cn(
        "grid gap-1 [align-content:start] min-w-0",
        "[&_strong]:text-foreground [&_strong]:[font:550_clamp(26px,_2.9vw,_38px)_/_1.05_var(--font-mono)] [&_strong]:[font-variant-numeric:tabular-nums] [&_strong]:tracking-[-0.02em]",
        "[&_span]:text-muted-foreground [&_span]:[font:500_11.5px_var(--font-mono)] [&_span]:tracking-[0.045em] [&_span]:lowercase",
        "[@media(width>=860px)]:[padding-block:6px]",
      )} data-preview-part="hero">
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
      <div className={cn(
        "grid gap-1 [align-content:start] min-w-0",
        "[&_strong]:text-foreground [&_strong]:[font:550_clamp(26px,_2.9vw,_38px)_/_1.05_var(--font-mono)] [&_strong]:[font-variant-numeric:tabular-nums] [&_strong]:tracking-[-0.02em]",
        "[&_span]:text-muted-foreground [&_span]:[font:500_11.5px_var(--font-mono)] [&_span]:tracking-[0.045em] [&_span]:lowercase",
        "[@media(width>=860px)]:[padding-block:6px]",
      )} data-preview-part="hero">
        <strong>$0.000193</strong>
        <span>charge · glm 5.3 flash</span>
        <div className={cn(
          "flex gap-[3px] min-h-1.5 mt-3",
          "[&_span]:rounded-compact [&_span]:[background:--alpha(var(--border)_/_62%)] [&_span]:[flex:1]",
          "[&_span:first-child]:[flex:0_0_87%] [&_span:first-child]:bg-gradient-route-signal",
        )} data-preview-usage-bar="" aria-hidden="true">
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
      <div className={cn(
        "grid gap-1 [align-content:start] min-w-0",
        "[&_strong]:text-foreground [&_strong]:[font:550_clamp(26px,_2.9vw,_38px)_/_1.05_var(--font-mono)] [&_strong]:[font-variant-numeric:tabular-nums] [&_strong]:tracking-[-0.02em]",
        "[&_span]:text-muted-foreground [&_span]:[font:500_11.5px_var(--font-mono)] [&_span]:tracking-[0.045em] [&_span]:lowercase",
        "[@media(width>=860px)]:[padding-block:6px]",
      )} data-preview-part="hero">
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
    <section className={cn(
      "[padding:85px_0_0]",
      "[@media(width<=930px)]:pt-16",
      "[:is(.home,[data-home])_>_&]:[--home-section-gap:var(--home-gap)] [:is(.home,[data-home])_>_&]:relative [:is(.home,[data-home])_>_&]:pt-0 [:is(.home,[data-home])_>_&]:[margin-top:var(--home-section-gap)]",
    )} data-site-section="" data-home-workspace="" aria-labelledby="workspace-title">
      <div className={sectionHead}>
        <h2 id="workspace-title">Keys, usage, and credits.</h2>
        <a className={textLink} href="/pricing">
          See pricing <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </div>
      <div
        data-workspace-showcase=""
        data-reveal="fade"
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] gap-[clamp(14px,2.5vw,36px)] rounded-md border border-border p-(--home-inset) min-[741px]:grid-cols-[minmax(172px,0.42fr)_minmax(0,1.58fr)]",
          siteReveal,
          "[background:linear-gradient(135deg,_var(--card),_var(--secondary))]",
        )}
      >
        <div
          data-workspace-tabs=""
          className={cn(
            "grid content-start gap-1.75",
            "[&_button[aria-selected='true']::before]:absolute [&_button[aria-selected='true']::before]:[inset-block:1px] [&_button[aria-selected='true']::before]:[inset-inline-start:0] [&_button[aria-selected='true']::before]:w-[3px] [&_button[aria-selected='true']::before]:[border-radius:var(--radius-control)_0_0_var(--radius-control)] [&_button[aria-selected='true']::before]:bg-ring [&_button[aria-selected='true']::before]:content-['']",
          )}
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
                    <figure className={sitePreview} data-site-preview="">
                      <figcaption>
                        <Icon size={15} aria-hidden="true" /> <strong>{previewTitle}</strong>
                        <small>example</small>
                      </figcaption>
                      <div className={previewBody} data-preview-part="body">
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
      <section className={cn(
        "[padding:85px_0_0]",
        "[@media(width<=930px)]:pt-16",
        "[:is(.home,[data-home])_>_&]:[--home-section-gap:var(--home-gap)] [:is(.home,[data-home])_>_&]:relative [:is(.home,[data-home])_>_&]:pt-0 [:is(.home,[data-home])_>_&]:[margin-top:var(--home-section-gap)]",
        "[:is(.home,[data-home])_>_&]:[--home-section-gap:clamp(64px,_8vw,_116px)]",
      )} data-site-section="" data-home-guides="" aria-labelledby="guides-heading">
        <div className={sectionHead}>
          <h2 id="guides-heading">Practical guides.</h2>
          <a className={textLink} href="/blog">
            Read the journal <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className={cn(
          "grid",
          "grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] [gap:var(--home-collection-gap)]",
          "[@media(width<=780px)]:grid-cols-[minmax(0,_1fr)]",
        )} data-home-resources="">
          {featuredArticles.map((slug) => {
            const article = articles.find((item) => item.slug === slug)!;
            return (
              <a className={cn(
                siteReveal,
                "[&_>_svg]:text-muted-foreground",
                "[&_h3]:text-[length:var(--home-card-title)] [&_h3]:font-[660] [&_h3]:leading-[1.2] [&_h3]:tracking-[-0.032em]",
                "[&_p]:mt-[5px] [&_p]:text-muted-foreground [&_p]:text-[0.875rem] [&_p]:leading-[1.55]",
                "min-w-0 grid items-center [gap:10px_clamp(10px,_1.55vw,_19px)] grid-cols-[minmax(0,_1fr)_auto] [align-content:center] [padding:var(--home-inset)] border border-border [border-radius:var(--radius)] bg-card",
                "[&:hover]:[background:--alpha(var(--accent)_/_55%)]",
                "focus-visible:[background:--alpha(var(--accent)_/_55%)]",
                "focus-visible:[outline-offset:-2px]",
                "[&:first-child]:relative [&:first-child]:isolate [&:first-child]:overflow-hidden [&:first-child]:[grid-row:span_2] [&:first-child]:grid-cols-[minmax(0,_1fr)_auto] [&:first-child]:[align-content:end] [&:first-child]:[min-height:clamp(225px,_23vw,_312px)] [&:first-child]:shadow-home-elevation",
                "[&:first-child::before]:content-[''] [&:first-child::before]:absolute [&:first-child::before]:[inset:0_0_38%] [&:first-child::before]:[z-index:-1] [&:first-child::before]:[background:linear-gradient(0deg,_var(--card)_5%,_transparent_83%),_url(/homepage/quickstart.webp)_center_48%_/_cover] [&:first-child::before]:opacity-80",
                "[&_>_span]:[grid-column:1_/_-1] [&_>_span]:text-ring [&_>_span]:[font:550_11px_var(--font-mono)]",
                "[@media(hover:hover)_and_(pointer:fine)_and_(prefers-reduced-motion:no-preference)]:[[data-site-shell][data-motion='on']_&_>_svg:last-child]:[transition:translate_180ms_var(--ease-standard),_color_180ms]",
                "[@media(hover:hover)_and_(pointer:fine)_and_(prefers-reduced-motion:no-preference)]:[[data-site-shell][data-motion='on']_&:hover_>_svg:last-child]:[translate:2px_-2px]",
                "[@media(width<=600px)]:grid-cols-[minmax(0,_1fr)_auto] [@media(width<=600px)]:[gap:4px_9px]",
                "[@media(width<=600px)]:[&_>_span]:[grid-column:1_/_-1]",
                "[&:hover_>_svg]:text-ring",
                "[&:first-child_h3]:text-[clamp(18px,_2vw,_27px)]",
              )} href={"/blog/" + slug} data-resource-row="" key={slug} data-reveal="rise">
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
      <section className={cn(
        "[padding:85px_0_0]",
        "[@media(width<=930px)]:pt-16",
        "[:is(.home,[data-home])_>_&]:[--home-section-gap:var(--home-gap)] [:is(.home,[data-home])_>_&]:relative [:is(.home,[data-home])_>_&]:pt-0 [:is(.home,[data-home])_>_&]:[margin-top:var(--home-section-gap)]",
        siteSplit,
        "[&_summary]:min-h-[55px] [&_summary]:flex [&_summary]:items-center [&_summary]:justify-between [&_summary]:gap-[9px] [&_summary]:[padding-block:7px] [&_summary]:font-[620] [&_summary]:[list-style:none]",
        "[&_summary::-webkit-details-marker]:hidden",
        "[&_summary_>_svg]:text-muted-foreground [&_summary_>_svg]:[flex:0_0_auto]",
        "motion-safe:[&_summary_>_svg]:[transition:transform_180ms_var(--ease-standard)]",
        "[&_details[open]_summary_>_svg]:text-ring [&_details[open]_summary_>_svg]:[transform:rotate(45deg)]",
      )} data-site-section="" data-site-split="" data-site-faq="" aria-labelledby="questions-heading">
        <div className={cn(
          siteReveal,
          siteIntro,
          "[:is(.home,[data-home])_&_h2]:text-[length:var(--home-title)] [:is(.home,[data-home])_&_h2]:font-[660] [:is(.home,[data-home])_&_h2]:leading-[1.04] [:is(.home,[data-home])_&_h2]:tracking-[-0.055em] [:is(.home,[data-home])_&_h2]:[text-wrap:balance]",
        )} data-site-intro="" data-reveal="rise">
          <h2 id="questions-heading">Good to know.</h2>
          <a className={textLink} href="/contact">
            Contact Sonnely <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
        <div className={siteQuestions} data-site-questions="">
          <details className={cn(siteQuestion, siteReveal, "open:bg-expanded-question")} name="home-questions" data-reveal="fade">
            <summary className={siteQuestionSummary}>
              What can I try without a wallet? <Plus size={17} aria-hidden="true" />
            </summary>
            <p className={siteQuestionAnswer}>
              Explore the model catalog or try a sample in the playground. To send a live request,
              connect an eligible wallet and add credits.
            </p>
          </details>
          <details className={cn(siteQuestion, siteReveal, "open:bg-expanded-question")} name="home-questions" data-reveal="fade">
            <summary className={siteQuestionSummary}>
              What can I send through the API? <Plus size={17} aria-hidden="true" />
            </summary>
            <p className={siteQuestionAnswer}>
              Send text Chat Completions requests with up to {limits.messages} messages and request
              up to {limits.maxOutputTokens.toLocaleString("en-US")} output tokens. See{" "}
              <a href="/docs/api#request-limits" aria-label="Request limits in the API reference">request limits</a> for the JSON size cap.
            </p>
          </details>
          <details className={cn(siteQuestion, siteReveal, "open:bg-expanded-question")} name="home-questions" data-reveal="fade">
            <summary className={siteQuestionSummary}>
              What does the usage ledger store? <Plus size={17} aria-hidden="true" />
            </summary>
            <p className={siteQuestionAnswer}>
              It records the model, key label, token counts, request status, and charge. The gateway
              reads prompt text during forwarding. Playground chat history is kept server-side under
              your wallet, and Settings can turn it off or erase it.{" "}
              <a href="/docs/attestation#data-handling" aria-label="Data handling in the attestation guide">Read about data handling</a>.
            </p>
          </details>
          <details className={cn(siteQuestion, siteReveal, "open:bg-expanded-question")} name="home-questions" data-reveal="fade">
            <summary className={siteQuestionSummary}>
              Can I use a Solana Seeker? <Plus size={17} aria-hidden="true" />
            </summary>
            <p className={siteQuestionAnswer}>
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
      <section className={cn(
        "[padding-block:clamp(36px,_4.9vw,_74px)_clamp(40px,_6vw,_90px)]",
        "[&_h1]:text-[clamp(80px,_11.4vw,_174px)] [&_h1]:font-[650] [&_h1]:leading-[0.84] [&_h1]:tracking-[-0.062em] [&_h1]:[word-spacing:0.055em] [&_h1]:[overflow-wrap:anywhere] [&_h1]:animate-home-heading",
        "[@media(780px<width<=960px)]:[&_h1]:text-[clamp(76px,_11vw,_112px)]",
        "[@media(width<=780px)]:[padding-block:35px_46px]",
        "[@media(width<=780px)]:[&_h1]:text-[clamp(66px,_17vw,_99px)]",
        "[&_h1_span]:text-ring",
      )} data-home-hero="" aria-labelledby="home-hero-heading">
        <div className={cn(
          siteContainer,
          "grid grid-cols-[minmax(0,_1fr)_minmax(315px,_385px)] items-end [gap:22px_clamp(20px,_4vw,_62px)] [padding-bottom:clamp(27px,_3.6vw,_53px)]",
          "[@media(780px<width<=960px)]:grid-cols-[minmax(0,_1fr)_clamp(298px,_37vw,_330px)]",
          "[@media(width<=780px)]:grid-cols-[minmax(0,_1fr)] [@media(width<=780px)]:gap-[17px] [@media(width<=780px)]:pb-6",
        )} data-hero-intro="">
          <h1 id="home-hero-heading">
            Private AI<span>.</span>
          </h1>
          <div className={"pb-0.5 animate-home-intro"} data-hero-content="">
            <p className={"text-muted-foreground text-[clamp(16px,_1.4vw,_19px)] leading-[1.55] max-w-[38ch]"} data-hero-description="">
              Confidential inference for your apps through one OpenAI-compatible API.
            </p>
            <div className={cn(
              "flex items-center flex-wrap gap-2.5",
              "[:is(.hero,[data-home-hero])_&]:mt-4.5",
              "[@media(width<=780px)]:[:is(.hero,[data-home-hero])_&]:mt-[15px]",
              "[@media(width<=360px)]:[:is(.hero,[data-home-hero])_&]:gap-[7px]",
              "[[data-home-closing]_&]:m-0",
            )} data-site-actions="">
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
      <div className={cn(
        siteContainer,
        "[[data-site-shell][data-theme='light']_&]:[--home-model-frame:transparent] [[data-site-shell][data-theme='light']_&]:[--home-model-row-gap:6px] [[data-site-shell][data-theme='light']_&]:[--home-model-row-outline:var(--border)]",
        "[html[data-initial-theme='light']_[data-site-shell]_&]:[--home-model-frame:transparent] [html[data-initial-theme='light']_[data-site-shell]_&]:[--home-model-row-gap:6px] [html[data-initial-theme='light']_[data-site-shell]_&]:[--home-model-row-outline:var(--border)]",
        "[@media(prefers-color-scheme:light)]:[[data-site-shell][data-theme='system']_&]:[--home-model-frame:transparent] [@media(prefers-color-scheme:light)]:[[data-site-shell][data-theme='system']_&]:[--home-model-row-gap:6px] [@media(prefers-color-scheme:light)]:[[data-site-shell][data-theme='system']_&]:[--home-model-row-outline:var(--border)]",
        "[@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']_[data-site-shell]_&]:[--home-model-frame:transparent] [@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']_[data-site-shell]_&]:[--home-model-row-gap:6px] [@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']_[data-site-shell]_&]:[--home-model-row-outline:var(--border)]",
        "[&_>_:is([data-product-index])]:grid [&_>_:is([data-product-index])]:[gap:clamp(16px,_2.8vw,_34px)]",
      )} data-home="">
        <HomeDemo />
        <nav className={cn(
          "grid grid-cols-3 gap-0",
          siteReveal,
          "p-[5px] [border-radius:var(--radius)] bg-card shadow-home-elevation",
          "[&_a]:min-w-0 [&_a]:grid [&_a]:items-center [&_a]:[gap:10px_clamp(10px,_1.55vw,_19px)] [&_a]:grid-cols-[34px_minmax(0,_1fr)_auto] [&_a]:[padding:12px_clamp(12px,_2vw,_26px)] [&_a]:min-h-17 [&_a]:rounded-control",
          "[&_strong]:block",
          "[&_small]:block",
          "[&_strong]:text-foreground [&_strong]:text-[0.875rem] [&_strong]:font-[650]",
          "[&_small]:mt-0.5 [&_small]:text-muted-foreground [&_small]:text-[0.8125rem] [&_small]:leading-[1.4]",
          "[&_a_+_a]:shadow-platform-inline-divider",
          "[&_a:hover]:[background:--alpha(var(--accent)_/_55%)]",
          "[&_a:focus-visible]:[background:--alpha(var(--accent)_/_55%)]",
          "[&_a:focus-visible]:[outline-offset:-2px]",
          "[@media(width<=720px)]:grid-cols-[minmax(0,_1fr)] [@media(width<=720px)]:gap-0",
          "[@media(width<=720px)]:[&_a]:[padding-inline:12px] [@media(width<=720px)]:[&_a]:min-h-14.5",
          "[@media(width<=720px)]:[&_a_+_a]:shadow-platform-block-divider",
          "[&_a_>_svg:last-child]:text-muted-foreground",
          "[&_a:hover_>_svg:last-child]:text-ring",
        )} data-home-platform="" data-reveal="fade" aria-label="Platform integrations">
          <a href="/docs/billing">
            <span className={cn(
              "grid place-items-center",
              "w-8.5 h-8.5 text-ring bg-accent rounded-control",
            )} data-home-platform-icon="">
              <Wallet size={18} aria-hidden="true" />
            </span>
            <span>
              <strong>Solana</strong>
              <small>Wallet sign-in and USDC funding</small>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" className={cardLinkArrow} />
          </a>
          <a href="/inference#routing">
            <span className={cn(
              "grid place-items-center",
              "w-8.5 h-8.5 text-ring bg-accent rounded-control",
            )} data-home-platform-icon="">
              <Fingerprint size={18} aria-hidden="true" />
            </span>
            <span>
              <strong>Confidential compute</strong>
              <small>Hardware-isolated execution</small>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" className={cardLinkArrow} />
          </a>
          <a href="/docs/api">
            <span className={cn(
              "grid place-items-center",
              "w-8.5 h-8.5 text-ring bg-accent rounded-control",
            )} data-home-platform-icon="">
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
          className={cn(
            siteReveal,
            "relative isolate flex min-h-[clamp(230px,23vw,320px)] items-end justify-between gap-5.5 overflow-hidden border border-border bg-card text-foreground [border-radius:clamp(12px,1.8vw,24px)] [margin-block:var(--home-gap)_clamp(26px,4vw,52px)] p-[clamp(18px,3.2vw,44px)]",
            "[&_h2]:text-[length:var(--home-title)] [&_h2]:font-[660] [&_h2]:tracking-[-0.064em]",
            "[&_p]:mt-3.5 [&_p]:max-w-[42ch] [&_p]:text-[length:var(--home-copy)] [&_p]:leading-[1.55] [&_p]:text-muted-foreground",
            "after:absolute after:inset-0 after:-z-1 after:bg-gradient-inference-banner after:content-['']",
            "[@media(width<=720px)]:flex-wrap [@media(width<=600px)]:min-h-55.5 [@media(width<=600px)]:flex-col [@media(width<=600px)]:items-start [@media(width<=600px)]:justify-end [@media(width<=600px)]:after:bg-gradient-inference-banner-mobile",
          )} data-home-closing=""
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
          <div className={cn(
            "flex items-center flex-wrap gap-2.5",
            "[:is(.hero,[data-home-hero])_&]:mt-4.5",
            "[@media(width<=780px)]:[:is(.hero,[data-home-hero])_&]:mt-[15px]",
            "[@media(width<=360px)]:[:is(.hero,[data-home-hero])_&]:gap-[7px]",
            "[[data-home-closing]_&]:m-0",
          )} data-site-actions="">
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
