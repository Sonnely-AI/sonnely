import { textLinkClass } from "@repo/ui";

// spec/app/site/index.md, "Story: Check the service status"
export const siteContainer = "mx-auto w-[min(1320px,calc(100%-96px))] [@media(width<=1120px)]:w-[calc(100%-64px)] [@media(width<=720px)]:w-[calc(100%-34px)]";
export const caption = "text-[13px] text-muted-foreground [&_a]:underline [&_a]:underline-offset-3";
export const textLink = textLinkClass + " text-link";
export const sectionHead = "section-head flex justify-between items-center gap-3.5 items-end mb-[25px] [&_h2]:text-[clamp(36px,_5vw,_62px)] [&_h2]:tracking-[-0.064em] motion-safe:[@supports(animation-timeline:view())]:[[data-site-shell][data-motion='on']_&:is(.section-head,_[data-reveal])]:animate-site-reveal motion-safe:[@supports(animation-timeline:view())]:[[data-site-shell][data-motion='on']_&:is(.section-head,_[data-reveal])]:[animation-timeline:view()] motion-safe:[@supports(animation-timeline:view())]:[[data-site-shell][data-motion='on']_&:is(.section-head,_[data-reveal])]:[animation-range:entry_0%_entry_76%] motion-safe:[@supports(animation-timeline:view())]:[[data-site-shell][data-motion='on']_&:is(.section-head,_[data-reveal]):focus-within]:[animation:none] [@media(width<=720px)]:items-start [@media(width<=720px)]:flex-wrap [[data-home-quickstart]_&]:flex-wrap [[data-home-quickstart]_&]:items-end [[data-home-quickstart]_&]:[gap:12px_30px] [[data-home-quickstart]_&]:[margin-bottom:clamp(22px,_3.2vw,_40px)] [:is(.home,[data-home])_&]:flex-nowrap [:is(.home,[data-home])_&]:items-end [:is(.home,[data-home])_&]:[gap:10px_28px] [:is(.home,[data-home])_&]:[margin-bottom:clamp(25px,_3.65vw,_47px)] [:is(.home,[data-home])_&_h2]:text-[length:var(--home-title)] [:is(.home,[data-home])_&_h2]:font-[660] [:is(.home,[data-home])_&_h2]:leading-[1.04] [:is(.home,[data-home])_&_h2]:tracking-[-0.055em] [:is(.home,[data-home])_&_h2]:[text-wrap:balance] [:is(.home,[data-home])_&_>_.text-link]:min-h-9 [:is(.home,[data-home])_&_>_.text-link]:[flex:0_0_auto] [:is(.home,[data-home])_&_>_.text-link]:text-ring [@media(width<=780px)]:[[data-home-capabilities]_&]:grid [@media(width<=780px)]:[[data-home-capabilities]_&]:gap-[9px] [@media(width<=780px)]:[:is(.home,[data-home])_&_>_.text-link]:min-h-11 [@media(width<=600px)]:[:is(.home,[data-home])_&]:flex-wrap [@media(width<=600px)]:[:is(.home,[data-home])_&]:items-start [[data-home-capabilities]_&_>_p]:max-w-[33ch] [[data-home-capabilities]_&_>_p]:text-muted-foreground [[data-home-capabilities]_&_>_p]:text-[length:var(--home-copy)] [[data-home-capabilities]_&_>_p]:leading-[1.55] motion-safe:[@supports(animation-timeline:view())_and_(view-timeline-name:--home-artwork)]:[[data-site-shell][data-motion='on']_.home_&]:[--site-reveal-shift:18px]";
export const eyebrow = "eyebrow inline-flex items-center gap-2 font-mono text-[11px] font-[550] tracking-[0.095em] uppercase [.section-head_&]:text-muted-foreground [.section-head_&]:mb-2.5 [:is([data-site-intro])_&]:mb-3 [:is([data-site-intro])_&]:text-ring [[data-home-capabilities]_&]:mb-2.5 [[data-home-capabilities]_&]:text-ring";
export const modelMark = "model-mark [:is([data-home-model-identity])_&]:[flex:0_0_auto] inline-grid place-items-center w-[39px] h-[39px] rounded-sm [font:600_17px_var(--font-mono)] shrink-0 [&.pearl]:text-foreground [&.pearl]:bg-secondary [&.signal-mark]:text-ring [&.signal-mark]:bg-accent [&.smoke]:text-foreground [&.smoke]:bg-model-mark-smoke [[data-home-model-row]_&]:w-8 [[data-home-model-row]_&]:h-8 [[data-home-model-row]_&]:rounded-compact [[data-home-model-row]_&]:text-[14px]";
export const markColors: Record<string, string> = {
  pearl: "pearl",
  "signal-mark": "signal-mark",
  smoke: "smoke",
};
export const monoSm = "mono font-mono";
export const cardLinkArrow = "ms-auto text-muted-foreground";

export const siteShell = [
  "isolate m-0 min-h-dvh bg-background font-sans text-[15px] leading-[1.5] text-foreground [:where(&)]:[background-image:radial-gradient(ellipse_78%_38%_at_68%_12%,var(--effect-haze),transparent)]",
  "[--site-header-height:88px] [--site-mobile-header-height:calc(72px+env(safe-area-inset-top))] [--site-section-gap:clamp(46px,7vw,100px)] [--site-anchor-offset:24px] [--market-inset:clamp(15px,2.5vw,32px)] [--workspace-scene-opacity:0.46]",
  "[--field-focus-edge:var(--control-focus-edge)] [--field-focus-glow:--alpha(var(--ring)_/_15%)] [--primary-hover:var(--primary-over)]",
  "[--effect-glass:--alpha(var(--effect-glass-tone)_/_84%)] dark:[--effect-glass:--alpha(var(--effect-glass-tone)_/_82%)]",
  "[--effect-rim:--alpha(var(--effect-rim-tone)_/_95%)] dark:[--effect-rim:--alpha(var(--effect-rim-tone)_/_13%)]",
  "[--effect-shadow:--alpha(var(--effect-shadow-tone)_/_12%)] dark:[--effect-shadow:--alpha(var(--effect-shadow-tone)_/_42%)]",
  "[--effect-haze:--alpha(var(--effect-haze-tone)_/_26%)] dark:[--effect-haze:--alpha(var(--effect-haze-tone)_/_21%)]",
  "[--workspace-scene-tint:var(--effect-haze)] dark:[--workspace-scene-tint:--alpha(var(--effect-haze-tone)_/_13%)]",
  "[--home-gap:clamp(76px,_10vw,_150px)] [--home-title:clamp(32px,_4.2vw,_60px)] [--home-card-title:clamp(17px,_1.7vw,_23px)] [--home-copy:clamp(0.9375rem,_1.25vw,_1.0625rem)] [--home-elevation:var(--shadow-home-elevation)] [--home-inset:clamp(14px,_2.1vw,_28px)] [--home-collection-gap:clamp(12px,_1.65vw,_22px)]",
  "scheme-dark data-[theme=light]:scheme-light [@media(prefers-color-scheme:light)]:data-[theme=system]:scheme-light",
  "[html[data-initial-theme='light']:not(.dark)_&]:scheme-light [@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']:not(.dark)_&]:scheme-light",
  "[--art-day:url(/forest-day.webp)] [--art-night:url(/forest-night.webp)] [--feature-day:url(/sanctuary-day.webp)] [--feature-night:url(/sanctuary-night.webp)] [--art:var(--art-night)] [--feature-art:var(--feature-night)] [--brand-art:url(/brand/sonnely-crimson.svg)]",
  "[html[data-season='winter']_&]:[--art-day:url(/winter-day.webp)] [html[data-season='winter']_&]:[--art-night:url(/winter-night.webp)] [html[data-season='winter']_&]:[--feature-day:url(/winter-sanctuary-day.webp)] [html[data-season='winter']_&]:[--feature-night:url(/winter-sanctuary-night.webp)]",
  "data-[theme=light]:[--art:var(--art-day)] data-[theme=light]:[--feature-art:var(--feature-day)] data-[theme=light]:[--brand-art:url(/brand/sonnely-blue.svg)]",
  "[@media(prefers-color-scheme:light)]:data-[theme=system]:[--art:var(--art-day)] [@media(prefers-color-scheme:light)]:data-[theme=system]:[--feature-art:var(--feature-day)] [@media(prefers-color-scheme:light)]:data-[theme=system]:[--brand-art:url(/brand/sonnely-blue.svg)]",
  "[html[data-initial-theme='light']:not(.dark)_&]:[--art:var(--art-day)] [html[data-initial-theme='light']:not(.dark)_&]:[--feature-art:var(--feature-day)] [html[data-initial-theme='light']:not(.dark)_&]:[--brand-art:url(/brand/sonnely-blue.svg)]",
  "[@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']:not(.dark)_&]:[--art:var(--art-day)] [@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']:not(.dark)_&]:[--feature-art:var(--feature-day)] [@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']:not(.dark)_&]:[--brand-art:url(/brand/sonnely-blue.svg)]",
  "forced-colors:[--shell-focus-color:Highlight] forced-colors:[--shell-control-border:ButtonText] [@media(width<=820px)]:[--site-anchor-offset:20px]",
  "[:where(&)_:is(h1,h2,h3,p,dl,dd,pre)]:m-0 [:where(&)_:is(h1,h2,h3)]:leading-[1.12] [:where(&)_:is(h1,h2,h3)]:font-[570] [:where(&)_:is(h1,h2,h3)]:tracking-[-0.035em] [:where(&)_p]:leading-[1.55]",
  "[:where(&)_svg]:shrink-0 [:where(&)_svg]:align-middle [:where(&)_:is(code,pre)]:font-mono [:where(&)_img]:max-w-full",
  "[:where(&)_:focus-visible]:[outline:2px_solid_var(--shell-focus-color,var(--ring))] [:where(&)_:focus-visible]:[outline-offset:4px] [&_:where(#content_[id])]:[scroll-margin-block-start:var(--site-anchor-offset)]",
  "[:where(&)_form_label:not([data-search-field])]:grid [:where(&)_form_label:not([data-search-field])]:gap-1.5 [:where(&)_form_label:not([data-search-field])]:min-w-0 [:where(&)_form_label:not([data-search-field])]:text-[13px]",
].join(" ");

export const siteSkipLink = "fixed left-[15px] top-[15px] z-100 rounded-control bg-primary px-5 py-3 text-primary-foreground -translate-y-[200%] focus:translate-y-0";

export const workspaceScene = [
  "pointer-events-none fixed inset-0 -z-1 [background:var(--art)_center_55%_/_cover] [opacity:var(--workspace-scene-opacity,0.29)] [mask-image:radial-gradient(ellipse_78%_60%_at_83%_5%,var(--art-black)_13%,transparent_85%)]",
  "motion-safe:[:is([data-site-shell],[data-docs-part='backdrop'])[data-motion='on']_&]:animate-workspace-scene",
  "after:absolute after:inset-0 after:[background:linear-gradient(180deg,var(--workspace-scene-tint,var(--effect-haze)),var(--background))] after:content-['']",
  "[@media(width<=720px)]:[background-position:64%_22%] [@media(prefers-reduced-transparency:reduce),_(prefers-contrast:more)]:hidden",
].join(" ");

export const chromeGlass = "border border-border [background:var(--effect-glass)] [backdrop-filter:blur(19px)_saturate(1.3)] shadow-chrome-glass [@media(prefers-reduced-transparency:reduce),_(prefers-contrast:more)]:bg-popover [@media(prefers-reduced-transparency:reduce),_(prefers-contrast:more)]:[backdrop-filter:none]";

export const siteBrandIcon = "mr-[3px] grid size-[38px] shrink-0 place-items-center [background:var(--brand-art,url(/brand/sonnely-crimson.svg))_center_/_contain_no-repeat]";
export const siteWordmark = "block w-25 shrink-0 aspect-[180/47] bg-gradient-wordmark [[data-onboarding-part=scene]_&]:bg-gradient-onboarding-wordmark [mask:url(/brand/sonnely-wordmark.svg?v=2)_center_/_contain_no-repeat] forced-colors:[background:LinkText] forced-colors:[forced-color-adjust:none]";

export const siteQuestions = "grid min-w-0 gap-[9px]";
export const siteQuestion = "rounded-sm border border-border bg-card [padding-inline:var(--home-inset,clamp(14px,2.1vw,28px))] shadow-edge-highlight open:border-expanded-question-edge";
export const siteQuestionSummary = "flex cursor-pointer list-none items-center justify-between gap-3 py-3.5 font-[550] [&::-webkit-details-marker]:hidden [&::marker]:content-none";
export const siteQuestionAnswer = "mb-[13px] mr-[26px] text-[14px] text-muted-foreground [&_a]:underline [&_a]:underline-offset-3";

export const terminal = [
  "relative overflow-hidden rounded-lg border border-border [background:linear-gradient(155deg,var(--card),var(--secondary))] shadow-home-panel",
  "before:pointer-events-none before:absolute before:[inset:0_0_auto] before:z-1 before:h-px before:bg-gradient-terminal-edge before:content-['']",
  "data-[scan]:after:pointer-events-none data-[scan]:after:absolute data-[scan]:after:inset-0 data-[scan]:after:z-1 data-[scan]:after:bg-gradient-terminal-scan data-[scan]:after:[translate:-115%_0] data-[scan]:after:content-['']",
  "motion-safe:[[data-site-shell][data-motion='on']_&[data-scan]]:after:animate-terminal-scan",
].join(" ");
export const terminalChrome = "relative flex flex-wrap items-center [gap:7px_14px] [padding:10px_clamp(13px,1.8vw,20px)] border-b border-border bg-secondary bg-gradient-terminal-toolbar text-muted-foreground font-mono text-[11.5px] leading-[normal] font-medium tracking-[0.05em]";
export const terminalPath = "inline-flex min-w-0 items-center gap-[7px] whitespace-nowrap [&_svg]:shrink-0 [&_svg]:text-ring [&_svg]:opacity-85";
export const terminalCaret = "inline-block h-[13px] w-[7px] shrink-0 bg-ring opacity-80 motion-safe:[[data-site-shell][data-motion='on']_&]:animate-terminal-cursor";

export const siteReveal = [
  "motion-safe:supports-[animation-timeline:view()]:[[data-site-shell][data-motion='on']_&]:animate-site-reveal",
  "motion-safe:supports-[animation-timeline:view()]:[[data-site-shell][data-motion='on']_&]:[animation-timeline:view()]",
  "motion-safe:supports-[animation-timeline:view()]:[[data-site-shell][data-motion='on']_&]:[animation-range:entry_0%_entry_76%]",
  "motion-safe:supports-[animation-timeline:view()]:[[data-site-shell][data-motion='on']_&:focus-within]:animate-none",
  "data-[reveal=fade]:[--site-reveal-shift:0px]",
].join(" ");

export const sitePreview = [
  "grid m-0 w-full overflow-hidden rounded-sm border border-border bg-workspace-preview-hover shadow-workspace-preview-depth",
  "[&_figcaption]:flex [&_figcaption]:flex-wrap [&_figcaption]:items-center [&_figcaption]:gap-[7px] [&_figcaption]:border-b [&_figcaption]:border-border [&_figcaption]:bg-gradient-workspace-preview-edge [&_figcaption]:[padding:10px_clamp(13px,1.8vw,20px)] [&_figcaption]:font-mono [&_figcaption]:text-[11.5px] [&_figcaption]:leading-[normal] [&_figcaption]:font-medium [&_figcaption]:tracking-[0.045em] [&_figcaption]:lowercase",
  "[&_figcaption_small]:ms-auto [&_figcaption_small]:text-muted-foreground [&_figcaption_svg]:text-ring",
  "[&_dl]:m-0 [&_dl]:grid [&_dl]:content-start [&_dl]:font-mono [&_dl]:text-xs [&_dl]:font-medium [&_dl]:tracking-[0.02em]",
  "[&_dl_div]:flex [&_dl_div]:flex-wrap [&_dl_div]:items-baseline [&_dl_div]:justify-between [&_dl_div]:gap-x-3 [&_dl_div]:gap-y-1 [&_dl_div]:py-[7.5px] [&_dl_div+div]:border-t [&_dl_div+div]:border-border/66",
  "[&_dt]:text-muted-foreground [&_dd]:m-0 [&_dd]:inline-flex [&_dd]:items-center [&_dd]:gap-1 [&_dd]:text-end [&_dd]:font-[560] [&_dd]:text-foreground [&_dd]:tabular-nums [&_dd_svg]:text-ring",
].join(" ");
export const previewBody = "grid content-start gap-[clamp(13px,1.8vw,18px)] [padding:clamp(14px,2vw,22px)_clamp(13px,1.8vw,20px)] [@media(width>=860px)]:[&:not([data-preview-layout='facts'])]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] [@media(width>=860px)]:[&:not([data-preview-layout='facts'])]:items-start";
export const previewHero = "grid min-w-0 content-start gap-1 [&_strong]:font-mono [&_strong]:text-[clamp(26px,2.9vw,38px)] [&_strong]:leading-[1.05] [&_strong]:font-[550] [&_strong]:tracking-[-0.02em] [&_strong]:text-foreground [&_strong]:tabular-nums [&_span]:font-mono [&_span]:text-[11.5px] [&_span]:font-medium [&_span]:tracking-[0.045em] [&_span]:text-muted-foreground [&_span]:lowercase";

export const siteSplit = "grid grid-cols-[minmax(245px,0.85fr)_minmax(0,1.9fr)] items-start gap-[clamp(14px,5.5vw,86px)] [@media(width<=780px)]:grid-cols-[minmax(0,1fr)] [@media(width<=780px)]:gap-3.5";
export const siteIntro = "[&_.eyebrow]:mb-3 [&_.eyebrow]:text-ring [&>_.text-link]:mt-2 [&>_.text-link]:min-h-10 [&>_.text-link]:text-ring [&>p:not(.eyebrow)]:mt-3.5 [&>p:not(.eyebrow)]:max-w-[34ch] [&>p:not(.eyebrow)]:text-[length:var(--home-copy)] [&>p:not(.eyebrow)]:leading-[1.6] [&>p:not(.eyebrow)]:text-muted-foreground";
export const gatewayTile = [
  "relative grid min-w-0 grid-rows-[auto_1fr] gap-[clamp(12px,1.45vw,18px)] rounded-lg border border-border bg-linear-[145deg,var(--card),var(--popover)] p-[var(--home-inset)] shadow-home-panel",
  "has-[[data-gateway-sample]]:grid-rows-[auto_1fr_auto] [@media(width<=720px)]:gap-2.5",
  "before:absolute before:[inset:0_0_auto] before:h-px before:rounded-line before:bg-gradient-section-divider before:opacity-0 before:transition-opacity before:duration-180 before:content-['']",
  "has-[.text-link:is(:hover,:focus-visible)]:border-[var(--shell-control-border,var(--input))] has-[.text-link:is(:hover,:focus-visible)]:before:opacity-100",
  "[&_.text-link]:justify-self-start [&_.text-link]:text-ring [&_.text-link]:after:absolute [&_.text-link]:after:inset-0 [&_.text-link]:after:rounded-lg [&_.text-link]:after:content-[''] [&_.text-link:focus-visible]:after:[outline:2px_solid_var(--shell-focus-color,var(--ring))] [&_.text-link:focus-visible]:after:outline-offset-[-2px]",
  "[&_h3]:text-[length:var(--home-card-title)] [&_h3]:leading-[1.2] [&_h3]:tracking-[-0.032em] [&_h3]:font-[660]",
].join(" ");

export const gatewayTraceHead = "flex flex-wrap items-center justify-between gap-x-3.5 gap-y-1.5 font-mono text-[11.5px] font-medium tracking-[0.045em]";
export const gatewayTraceLabel = "inline-flex items-center gap-2 text-muted-foreground";
export const gatewayTraceDot = "size-1.5 rounded-full bg-ring motion-safe:[[data-site-shell][data-motion='on']_&]:animate-terminal-pulse";
export const gatewayTraceOutcome = "inline-flex items-center gap-[5px] text-ring lowercase";
export const gatewayTraceBar = "relative flex h-[7px] rounded-compact bg-border/52";
export const gatewayTraceSegment = "absolute inset-y-0 rounded-compact data-[gateway-trace-segment=reserve]:bg-muted-foreground/58 data-[gateway-trace-segment=inference]:bg-gradient-trace-signal data-[gateway-trace-segment=verify]:bg-trace-progress data-[gateway-trace-segment=write]:bg-trace-active";
export const gatewayTraceScan = "absolute inset-y-[-2.5px] w-[9px] rounded-full bg-ring opacity-0 shadow-route-glow motion-safe:[[data-site-shell][data-motion='on']_&]:animate-gateway-trace";
