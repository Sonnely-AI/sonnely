// spec/app/site/index.md, "Story: Check the service status"
import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
import {
  ArrowUpRight,
  MonitorSmartphone,
  Moon,
  Sun,
} from "lucide-react";
import { Select, Button, cn } from "@repo/ui";
import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { footerGroups, footerUtilityLinks, headerLinks } from "./content.ts";
import "./appearance.ts";
import { AmbientVisualizer, MotionSwitch } from "./motion.tsx";
import { HeaderAccount } from "./HeaderBalance.tsx";
import { chromeGlass, siteBrandIcon, siteContainer, siteShell, siteSkipLink, siteWordmark, workspaceScene } from "./ui.ts";

export const themeKey = "sonnely.theme";
const themeChangeEvent = "sonnely:theme";
export const motionKey = "sonnely.ambient-motion";
export const motionChangeEvent = "sonnely:ambient-motion";
export const reducedQuery = "(prefers-reduced-motion: reduce)";
let motionPaused = false;
export function setMotionPaused(value: boolean) {
  motionPaused = value;
}

const themes = ["light", "dark", "system"] as const;
export type Theme = (typeof themes)[number];

export function readTheme(): Theme {
  try {
    const stored = readDeviceValue(themeKey);
    if (stored === "light" || stored === "system") return stored;
  } catch {
    return "dark";
  }
  return "dark";
}

function applyTheme(theme: Theme) {
  const root = document.documentElement.classList;
  root.toggle("dark", theme === "dark");
  root.toggle("light", theme === "light");
}

applyTheme(readTheme());

function subscribeTheme(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(themeChangeEvent, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(themeChangeEvent, onChange);
  };
}

export function useTheme() {
  return useSyncExternalStore(subscribeTheme, readTheme, () => "dark" as const);
}

export function setTheme(theme: Theme) {
  try {
    writeDeviceValue(themeKey, theme);
  } catch {
    applyTheme(theme);
  }
  applyTheme(theme);
  window.dispatchEvent(new Event(themeChangeEvent));
}

const systemLight = () => matchMedia("(prefers-color-scheme: light)").matches;
const reducedMotion = () => matchMedia(reducedQuery).matches;

function subscribeMotion(update: () => void) {
  const media = matchMedia(reducedQuery);
  media.addEventListener("change", update);
  window.addEventListener("storage", update);
  window.addEventListener(motionChangeEvent, update);
  return () => {
    media.removeEventListener("change", update);
    window.removeEventListener("storage", update);
    window.removeEventListener(motionChangeEvent, update);
  };
}

function motionEnabled() {
  if (reducedMotion()) return false;
  try {
    return readDeviceValue(motionKey) !== "off";
  } catch {
    return !motionPaused;
  }
}

export function useAmbientMotion() {
  return useSyncExternalStore(subscribeMotion, motionEnabled, () => true);
}

function subscribeSystemLight(update: () => void) {
  const media = matchMedia("(prefers-color-scheme: light)");
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}

const nextTheme: Record<Theme, Theme> = { dark: "system", system: "light", light: "dark" };
const themeLabel: Record<Theme, string> = { light: "Light", dark: "Dark", system: "System" };

type ThemeControlProps = { theme: Theme; choose: (theme: Theme) => void };

const themeIcon = { light: Sun, dark: Moon, system: MonitorSmartphone };
const themePositions = [
  { theme: "dark", marker: "moon", size: 16 },
  { theme: "system", marker: "system", size: 15 },
  { theme: "light", marker: "sun", size: 17 },
] as const;
const themeThumbPosition = {
  dark: "",
  system: "[transform:translateX(100%)]",
  light: "[transform:translateX(200%)]",
};

function SiteThemeCycle({ theme, choose }: ThemeControlProps) {
  const Icon = themeIcon[theme];
  const next = nextTheme[theme];
  return (
    <Button
      size="touch"
      variant="outline"
      className={cn(
        "size-11 shrink-0 rounded-full border-border bg-card p-0 text-foreground hover:border-ring/45",
        "[@media(width>1120px)_and_(pointer:fine)]:size-9 [@media(width>1120px)_and_(pointer:fine)]:min-h-9",
        "[@media(width<=1120px)]:w-full [@media(width<=1120px)]:justify-between [@media(width<=1120px)]:rounded-control [@media(width<=1120px)]:px-2.5 [@media(width<=1120px)]:text-sm",
      )}
      data-chrome-part="site-theme-cycle"
      data-theme-pos={theme}
      aria-label={`Color theme ${themeLabel[theme]}`}
      aria-description={`Activate for ${themeLabel[next]}.`}
      title={`${themeLabel[theme]} theme`}
      onClick={() => choose(next)}
    >
      <span className="[@media(width>1120px)]:hidden" aria-hidden="true">Color theme</span>{" "}
      <span className="inline-flex items-center gap-2" aria-hidden="true">
        <span className="text-xs text-muted-foreground [@media(width>1120px)]:hidden">{themeLabel[theme]}</span>
        <Icon className="text-ring" size={18} />
      </span>
    </Button>
  );
}

function ThemePicker({ theme, choose }: ThemeControlProps) {
  return (
    <Select
      data-chrome-part="theme-picker"
      aria-label="Color theme"
      className="h-11 w-auto min-w-20 shrink-0 px-2 text-base font-medium [@media(width>820px)]:hidden"
      value={theme}
      onChange={({ currentTarget }) => {
        const selected = themes.find((option) => option === currentTarget.value);
        if (selected) choose(selected);
      }}
    >
      {themes.map((option) => <option key={option} value={option}>{themeLabel[option]}</option>)}
    </Select>
  );
}

function ThemeCycle({ theme, choose }: ThemeControlProps) {
  const light = useSyncExternalStore(subscribeSystemLight, systemLight, () => false);
  const on = theme === "light" || (theme === "system" && light);
  return (
    <Button variant="ghost" size="auto"
      className={cn(
        "relative isolate hidden grid-cols-3 place-items-center [@media(width>820px)]:grid",
        "group [--switch-edge:4px] flex-none w-24.5 h-11 [padding:var(--switch-edge)] border border-border rounded-pill [background:linear-gradient(180deg,_var(--background),_var(--card))] text-muted-foreground shadow-theme-switch cursor-pointer",
        on
          ? "[--switch-glow:var(--theme-switch-active-glow)] [--switch-metal:var(--theme-switch-active-metal)] [--switch-core:var(--theme-switch-active-core)] [--switch-lit:var(--ring)]"
          : "[--switch-glow:var(--theme-switch-glow)] [--switch-metal:var(--theme-switch-metal)] [--switch-core:var(--theme-switch-core)] [--switch-lit:var(--theme-switch-lit)]",
        "[&:hover]:border-theme-switch-hover",
        "focus-visible:[outline:2px_solid_var(--ring)] focus-visible:[outline-offset:3px]",
      )} data-chrome-part="theme-switch"
      type="button"
      aria-label={`Color theme: ${theme}. Activate for ${nextTheme[theme]}.`}
      data-light={on}
      data-theme-pos={theme}
      onClick={() => choose(nextTheme[theme])}
    >
      <span className={cn(
        "absolute [inset:var(--switch-edge)_auto_var(--switch-edge)_var(--switch-edge)] -z-1 [width:calc((100%_-_2_*_var(--switch-edge))_/_3)] [border:1px_solid_--alpha(var(--switch-glow)_/_76%)] rounded-full [background:radial-gradient(circle_at_32%_10%,_var(--switch-metal),_var(--switch-core)_76%)]",
        themeThumbPosition[theme],
        on ? "shadow-theme-switch-active-lamp" : "shadow-theme-switch-lamp",
        "motion-safe:[transition:transform_240ms_var(--ease-standard),_box-shadow_180ms_ease] motion-safe:group-active:[scale:0.9]",
      )} data-chrome-part="theme-switch-thumb" aria-hidden="true" />
      {themePositions.map(({ theme: option, marker, size }) => {
        const Icon = themeIcon[option];
        return (
          <span className={cn(
            "grid place-items-center leading-[0]",
            option === theme && "[color:var(--switch-lit)]",
            option === theme && (on ? "drop-shadow-theme-switch-active-icon" : "drop-shadow-theme-switch-icon"),
          )} key={option} data-chrome-part="theme-switch-icon" data-theme-icon={marker} aria-hidden="true">
            <Icon size={size} />
          </span>
        );
      })}
    </Button>
  );
}

export function ThemeSwitch({ choose = setTheme }: { choose?: (theme: Theme) => void }) {
  const theme = useTheme();
  return (
    <>
      <ThemePicker theme={theme} choose={choose} />
      <ThemeCycle theme={theme} choose={choose} />
    </>
  );
}

export function Brand({ href = "/", onClick }: { href?: string; onClick?: () => void }) {
  return (
    <a className={cn(
      "inline-flex items-center gap-2",
      "text-[21px] tracking-wordmark font-690 whitespace-nowrap",
      "[[data-console-part='rail-top']_&]:text-[19px]",
      "[@media(width<=720px)]:[[data-console-part='compact-brand']_&]:gap-1.5 [@media(width<=720px)]:[[data-console-part='compact-brand']_&]:text-[17px]",
      "[[data-chrome-part='site-nav']_>_&]:min-h-11 [[data-chrome-part='site-nav']_>_&]:shrink-0 [[data-chrome-part='site-nav']_>_&]:gap-1.5",
    )} href={href} data-chrome-part="brand" aria-label="Sonnely" onClick={onClick}>
      <span className={cn(
        siteBrandIcon,
        "[@media(width<=720px)]:[[data-console-part='compact-brand']_&]:grid [@media(width<=720px)]:[[data-console-part='compact-brand']_&]:w-[29px] [@media(width<=720px)]:[[data-console-part='compact-brand']_&]:h-[29px]",
        "[@media(width<=365px)]:[[data-console-part='compact-brand']_&]:w-[25px] [@media(width<=365px)]:[[data-console-part='compact-brand']_&]:h-[25px]",
        "[[data-chrome-part='site-nav']_&]:mr-0 [[data-chrome-part='site-nav']_&]:size-8 [@media(width<=1120px)]:[[data-chrome-part='site-nav']_&]:size-7.5 [@media(width<=350px)]:[[data-chrome-part='site-nav']_&]:size-6.5",
      )} data-chrome-part="brand-icon" aria-hidden="true" />
      <span className={cn(
        siteWordmark,
        "[@media(width<=620px)]:[[data-console-part='compact-brand']_&]:w-17.5",
        "[[data-chrome-part='site-nav']_&]:w-22 [@media(width<=620px)]:[[data-chrome-part='site-nav']_&]:w-18.5",
        "[@media(width<=440px)]:[[data-console-part='console-bar']:has([data-header-balance])_&]:hidden",
      )} data-chrome-part="brand-wordmark" aria-hidden="true" />
    </a>
  );
}

export function SiteHeader({ current }: { current: string }) {
  return (
    <header className={cn(
      "sticky top-0 z-8 shrink-0 py-2 pointer-events-none",
      "[@media(width<=1120px)]:[padding-block:calc(6px_+_env(safe-area-inset-top))_6px] [@media(width<=1120px)]:[padding-inline:env(safe-area-inset-left)_env(safe-area-inset-right)]",
    )} data-chrome-part="site-header" aria-label="Sonnely">
      <SiteNavigation key={current} current={current} />
    </header>
  );
}

function SiteNavigation({ current }: { current: string }) {
  const theme = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const navigationId = useId();

  function dismissMobile() {
    setMobileOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return (
    <>
      {mobileOpen && (
        <Button variant="ghost" size="auto"
          className={cn(
            "pointer-events-auto fixed p-0 [@media(width>1120px)]:hidden",
            "inset-0 z-0 border-0 bg-transparent",
          )}
          type="button"
          data-chrome-part="nav-dismiss"
          tabIndex={-1}
          aria-hidden="true"
          onPointerDown={(event) => event.preventDefault()}
          onClick={dismissMobile}
        />
      )}
      <div
        className={cn(
          `${siteContainer} relative z-1`,
          "flex min-h-13 items-center gap-3 rounded-panel px-3 py-0.75 pointer-events-auto",
          chromeGlass,
          "[@media(width<=1120px)]:gap-1 [@media(width<=1120px)]:rounded-xl [@media(width<=1120px)]:px-2",
          current === "/" && "shadow-edge-highlight [@media(width<=720px)]:[background:--alpha(var(--popover)_/_94%)]",
        )}
        data-chrome-part="site-nav"
        data-chrome-glass=""
        onBlur={({ currentTarget, relatedTarget }) => {
          if (mobileOpen && relatedTarget && !currentTarget.contains(relatedTarget)) setMobileOpen(false);
        }}
        onKeyDown={(event) => {
          if (mobileOpen && event.key === "Escape") {
            event.stopPropagation();
            dismissMobile();
          }
        }}
      >
        <Brand onClick={() => setMobileOpen(false)} />
        <Button variant="ghost" size="auto"
          ref={triggerRef}
          className={cn(
            "ms-auto hidden [@media(width<=1120px)]:grid place-items-center size-11 flex-none p-0 border rounded-md text-foreground shadow-menu-control [&:active]:bg-accent",
            mobileOpen
              ? "border-menu-active-edge [background:linear-gradient(160deg,_var(--accent),_var(--card)_85%)] text-ring"
              : "border-border [background:linear-gradient(160deg,_var(--secondary),_var(--card)_70%)]",
          )}
          data-chrome-part="mobile-menu-control"
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls={navigationId}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <span className={cn(
            "relative w-5 h-4",
            "before:content-[''] before:absolute before:[inset:7px_1px_auto] before:h-0.5 before:rounded-pill before:bg-current before:[forced-color-adjust:none]",
            "after:content-[''] after:absolute after:[inset:7px_1px_auto] after:h-0.5 after:rounded-pill after:bg-current after:[forced-color-adjust:none]",
            mobileOpen
              ? "before:[transform:rotate(45deg)] after:[transform:rotate(-45deg)]"
              : "before:[transform:translateY(-5px)] after:[transform:translateY(5px)]",
            "motion-safe:before:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease] motion-safe:after:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease]",
          )} data-chrome-part="mobile-menu-glyph" aria-hidden="true">
            <span className={cn(
              "absolute [inset:7px_3px_auto] h-0.5 rounded-pill bg-current [forced-color-adjust:none] motion-safe:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease]",
              mobileOpen && "opacity-0 [transform:scaleX(0.5)]",
            )} />
          </span>
        </Button>
        <div className={cn(
          "flex min-w-0 flex-1 items-center gap-2",
          "[@media(width<=1120px)]:absolute [@media(width<=1120px)]:[inset:calc(100%_+_7px)_0_auto] [@media(width<=1120px)]:items-stretch [@media(width<=1120px)]:[max-height:calc(100dvh_-_var(--site-header-height)_-_16px_-_env(safe-area-inset-bottom))] [@media(width<=1120px)]:overflow-auto [@media(width<=1120px)]:overscroll-contain [@media(width<=1120px)]:scroll-p-2 [@media(width<=1120px)]:p-2 [@media(width<=1120px)]:border [@media(width<=1120px)]:border-border [@media(width<=1120px)]:rounded-lg [@media(width<=1120px)]:bg-popover [@media(width<=1120px)]:shadow-mobile-navigation",
          mobileOpen ? "[@media(width<=1120px)]:grid" : "[@media(width<=1120px)]:hidden",
        )} id={navigationId} data-mobile-open={mobileOpen || undefined}>
          <nav className="flex items-center gap-0.5 text-sm font-520 [@media(width<=1120px)]:grid [@media(width<=1120px)]:items-stretch" aria-label="Main navigation">
            {headerLinks.map(([href, label]) => (
              <a
                key={href}
                href={href}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-control px-2.5 hover:bg-accent hover:text-foreground",
                  "aria-[current=page]:bg-accent aria-[current=page]:text-foreground",
                  "[@media(width<=1120px)]:min-h-11",
                )}
                aria-current={current === href || current.startsWith(href + "/") ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className={cn(
            "ms-auto flex items-center gap-1.5 [&_[data-header-account]]:gap-1.5",
            "[&_[data-header-balance]]:flex-row [&_[data-header-balance]]:gap-1.5 [&_[data-header-balance]]:px-2.5 [&_[data-header-balance]>span]:text-sm [&_[data-header-balance]>svg]:hidden",
            "[@media(width>1120px)_and_(pointer:fine)]:[&_[data-header-account]]:gap-1 [@media(width>1120px)_and_(pointer:fine)]:[&_:is([data-header-balance],_[data-wallet-button])]:min-h-9",
            "[@media(width>1120px)_and_(pointer:fine)]:[&_[data-header-balance]]:gap-1 [@media(width>1120px)_and_(pointer:fine)]:[&_[data-header-balance]]:px-2",
            "[@media(width>1120px)_and_(pointer:fine)]:[&_[data-wallet-button]]:gap-1.5 [@media(width>1120px)_and_(pointer:fine)]:[&_[data-wallet-button]]:px-2.5 [@media(width>1120px)_and_(pointer:fine)]:[&_[data-wallet-button]]:py-0",
            "[@media(width<=1120px)]:ms-0 [@media(width<=1120px)]:grid [@media(width<=1120px)]:border-t [@media(width<=1120px)]:border-border [@media(width<=1120px)]:pt-2 [@media(width<=1120px)]:[&_[data-header-account]]:grid [@media(width<=1120px)]:[&_[data-header-balance]]:justify-between",
            "[@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]]:w-full [@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]]:justify-start [@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]]:rounded-control [@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]]:px-2.5",
            "[@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]>[data-wallet-button-label]]:inline [@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]>[data-wallet-button-chevron]]:block [@media(width<=1120px)]:[&_[data-header-account]_[data-wallet-button]>[data-wallet-button-chevron]]:ms-auto",
            "[@media(width<=1120px)]:[&_[data-wallet-pop]]:static [@media(width<=1120px)]:[&_[data-wallet-pop]]:mt-1 [@media(width<=1120px)]:[&_[data-wallet-pop]]:w-full",
          )} data-chrome-part="site-actions">
            <HeaderAccount />
          </div>
          <SiteThemeCycle theme={theme} choose={setTheme} />
          <Button asChild size="touch" className={cn(
            "rounded-full px-3 [@media(width<=1120px)]:w-full",
            "[@media(width>1120px)_and_(pointer:fine)]:min-h-9 [@media(width>1120px)_and_(pointer:fine)]:gap-1.5 [@media(width>1120px)_and_(pointer:fine)]:px-2.5 [@media(width>1120px)_and_(pointer:fine)]:py-0",
          )} data-chrome-action="accent">
            <a href="/console/chat" onClick={() => setMobileOpen(false)}>
              Open console <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </Button>
        </div>
      </div>
    </>
  );
}

const footerLink = "inline-flex min-h-8 items-center rounded-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";

export function SiteFooter() {
  return (
    <footer className="border-t border-border pt-4 pb-[max(8px,env(safe-area-inset-bottom))]" data-chrome-part="site-footer">
      <div className={cn(
        siteContainer,
        "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-8 gap-y-3 [@media(width<=860px)]:grid-cols-1",
      )} data-chrome-part="footer-inner">
        <div className="flex flex-wrap items-center gap-x-4" data-chrome-part="footer-brand">
          <Brand />
          <div className="flex items-center gap-3 text-xs" data-chrome-part="footer-social">
            <a className={cn(footerLink, "gap-1")} href="https://github.com/Sonnely-AI" aria-label="Sonnely on GitHub">
              GitHub <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a className={cn(footerLink, "gap-1")} href="https://x.com/sonnelyai" aria-label="Sonnely on X">
              X <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
        <nav className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 [@media(width<=560px)]:grid-cols-2" data-chrome-part="footer-nav" aria-label="Footer">
          {footerGroups.map(({ title, links }) => (
            <section className="min-w-0 text-sm" data-chrome-part="footer-group" key={title} aria-labelledby={`footer-${title.toLowerCase()}`}>
              <h2 className="text-xs font-medium text-foreground" id={`footer-${title.toLowerCase()}`}>{title}</h2>
              <ul className="flex flex-wrap gap-x-4 [@media(width<=560px)]:grid">
                {links.map(([href, label]) => (
                  <li key={href}>
                    <a className={footerLink} href={href}>{label}</a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className="col-span-full flex flex-wrap items-center justify-between gap-x-4 border-t border-border pt-1 text-xs text-muted-foreground" data-chrome-part="footer-meta">
          <nav aria-label="Sonnely information" className="flex flex-wrap gap-x-4">
            {footerUtilityLinks.map(([href, label]) => (
              <a className={footerLink} key={href} href={href}>{label}</a>
            ))}
          </nav>
          <div className="flex items-center gap-4 [@media(width<=360px)]:w-full [@media(width<=360px)]:justify-between">
            <p>© Sonnely</p>
            <MotionSwitch icon />
          </div>
        </div>
      </div>
    </footer>
  );
}

const homeSurface = [
  "[[data-site-shell]&[data-theme='light']:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-art:var(--signal-day)]",
  "[&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-night:url(/homepage/signal-night.webp)] [&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-day:url(/homepage/signal-day.webp)] [&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-art:var(--signal-night)] [background-image:linear-gradient(var(--card),_var(--background)_1050px)]",
  "[html[data-season='winter']_&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-night:url(/homepage/signal-night-winter.webp)] [html[data-season='winter']_&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-day:url(/homepage/signal-day-winter.webp)]",
  "[html[data-initial-theme='light']_&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-art:var(--signal-day)]",
  "[@media(prefers-color-scheme:light)]:[html[data-initial-theme='system']_&:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-art:var(--signal-day)]",
  "[@media(prefers-color-scheme:light)]:[[data-site-shell]&[data-theme='system']:has(>_#content_>_:is(.hero,[data-home-hero]))]:[--signal-art:var(--signal-day)]",
].join(" ");

function ConversationFooter() {
  return (
    <footer className={cn(
      siteContainer,
      "flex shrink-0 items-center justify-between gap-2 border-t border-border pb-[env(safe-area-inset-bottom)]",
    )}>
      <nav aria-label="Sonnely information" className="flex flex-wrap items-center gap-x-3 text-xs [@media(width<=360px)]:gap-x-2">
        {footerUtilityLinks.map(([href, label]) => (
          <a className={footerLink} key={href} href={href}>{label}</a>
        ))}
        <a className={cn(footerLink, "[@media(width<=820px)]:hidden")} href="/console/chat">Developer console</a>
      </nav>
      <MotionSwitch icon />
    </footer>
  );
}

export function ThemeSurface({ current, children, conversation = false }: {
  current: string;
  children: ReactNode;
  conversation?: boolean;
}) {
  const theme = useTheme();
  const motion = useAmbientMotion();
  return (
    <div className={cn(siteShell, current === "/" && homeSurface, conversation && "flex h-dvh flex-col")}
      data-site-shell=""
      data-area="site"
      data-theme={theme}
      data-motion={motion ? "on" : "off"}
    >
      <a className={siteSkipLink} href="#content" data-chrome-part="skip">
        Skip to content
      </a>
      <div className={cn(workspaceScene, "[&[data-chrome-part]]:[mask-image:radial-gradient(ellipse_94%_78%_at_77%_10%,var(--art-black)_16%,transparent_90%)]")} data-chrome-part="workspace-scene" aria-hidden="true" />
      <SiteHeader current={current} />
      <main id="content" tabIndex={-1} className={conversation ? "flex min-h-0 min-w-0 flex-1 flex-col [&_[data-console-playground]]:bg-transparent" : undefined}>
        {children}
      </main>
      {conversation ? <ConversationFooter /> : <SiteFooter />}
      <AmbientVisualizer key={conversation ? "chat" : "site"} motion={motion} theme={theme} />
    </div>
  );
}
