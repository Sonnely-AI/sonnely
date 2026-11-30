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
import { footerGroups, headerLinks } from "./content.ts";
import "./appearance.ts";
import { AmbientVisualizer, MotionSwitch } from "./motion.tsx";
import { ProductIcon } from "./icons.tsx";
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

function MobileThemeCycle({ theme, choose }: ThemeControlProps) {
  const Icon = themeIcon[theme];
  const next = nextTheme[theme];
  return (
    <Button
      size="icon"
      variant="outline"
      className="ms-auto size-11 shrink-0 [@media(width>820px)]:hidden"
      data-chrome-part="mobile-theme-cycle"
      data-theme-pos={theme}
      aria-label={`Color theme: ${themeLabel[theme]}. Activate for ${themeLabel[next]}.`}
      onClick={() => choose(next)}
    >
      <Icon size={20} aria-hidden="true" />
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
        "[--switch-edge:4px] [--switch-glow:var(--theme-switch-glow)] [--switch-metal:var(--theme-switch-metal)] [--switch-core:var(--theme-switch-core)] [--switch-lit:var(--theme-switch-lit)] [flex:0_0_auto] w-24.5 h-11 [padding:var(--switch-edge)] border border-border rounded-pill [background:linear-gradient(180deg,_var(--background),_var(--card))] text-muted-foreground shadow-theme-switch cursor-pointer",
        "[[data-chrome-part='theme-switch']&[data-light='true']]:[--switch-glow:var(--theme-switch-active-glow)] [[data-chrome-part='theme-switch']&[data-light='true']]:[--switch-metal:var(--theme-switch-active-metal)] [[data-chrome-part='theme-switch']&[data-light='true']]:[--switch-core:var(--theme-switch-active-core)] [[data-chrome-part='theme-switch']&[data-light='true']]:[--switch-lit:var(--ring)]",
        "[&:hover]:border-theme-switch-hover",
        "focus-visible:[outline:2px_solid_var(--ring)] focus-visible:[outline-offset:3px]",
        "rounded-pill",
      )} data-chrome-part="theme-switch"
      type="button"
      aria-label={`Color theme: ${theme}. Activate for ${nextTheme[theme]}.`}
      data-light={on}
      data-theme-pos={theme}
      onClick={() => choose(nextTheme[theme])}
    >
      <span className={cn(
        "absolute",
        "[inset:var(--switch-edge)_auto_var(--switch-edge)_var(--switch-edge)] [z-index:-1] [width:calc((100%_-_2_*_var(--switch-edge))_/_3)] [border:1px_solid_--alpha(var(--switch-glow)_/_76%)] rounded-full [background:radial-gradient(circle_at_32%_10%,_var(--switch-metal),_var(--switch-core)_76%)] shadow-theme-switch-lamp [[data-chrome-part=theme-switch][data-light=true]_&]:shadow-theme-switch-active-lamp",
        "[[data-chrome-part='theme-switch'][data-theme-pos='system']_&]:[transform:translateX(100%)]",
        "[[data-chrome-part='theme-switch'][data-theme-pos='light']_&]:[transform:translateX(200%)]",
        "motion-safe:[transition:transform_240ms_var(--ease-standard),_box-shadow_180ms_ease]",
        "motion-safe:[[data-chrome-part='theme-switch']:active_&]:[scale:0.9]",
      )} data-chrome-part="theme-switch-thumb" aria-hidden="true" />
      <span className={cn(
        "grid place-items-center",
        "leading-[0]",
        "[[data-chrome-part='theme-switch'][data-theme-pos='dark']_&]:[color:var(--switch-lit)] [[data-chrome-part='theme-switch'][data-theme-pos='dark']_&]:drop-shadow-theme-switch-icon [[data-chrome-part='theme-switch'][data-light=true][data-theme-pos='dark']_&]:drop-shadow-theme-switch-active-icon",
      )} data-chrome-part="theme-switch-icon" data-theme-icon="moon" aria-hidden="true">
        <Moon size={16} />
      </span>
      <span className={cn(
        "grid place-items-center",
        "leading-[0]",
        "[[data-chrome-part='theme-switch'][data-theme-pos='system']_&]:[color:var(--switch-lit)] [[data-chrome-part='theme-switch'][data-theme-pos='system']_&]:drop-shadow-theme-switch-icon [[data-chrome-part='theme-switch'][data-light=true][data-theme-pos='system']_&]:drop-shadow-theme-switch-active-icon",
      )} data-chrome-part="theme-switch-icon" data-theme-icon="system" aria-hidden="true">
        <MonitorSmartphone size={15} />
      </span>
      <span className={cn(
        "grid place-items-center",
        "leading-[0]",
        "[[data-chrome-part='theme-switch'][data-theme-pos='light']_&]:[color:var(--switch-lit)] [[data-chrome-part='theme-switch'][data-theme-pos='light']_&]:drop-shadow-theme-switch-icon [[data-chrome-part='theme-switch'][data-light=true][data-theme-pos='light']_&]:drop-shadow-theme-switch-active-icon",
      )} data-chrome-part="theme-switch-icon" data-theme-icon="sun" aria-hidden="true">
        <Sun size={17} />
      </span>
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
      "text-[21px] tracking-[-0.065em] font-[690] whitespace-nowrap",
      "[[data-console-part='rail-top']_&]:text-[19px]",
      "[@media(width<=720px)]:[[data-console-part='compact-brand']_&]:gap-1.5 [@media(width<=720px)]:[[data-console-part='compact-brand']_&]:text-[17px]",
      "[@media(width<=820px)]:[[data-chrome-part='site-nav']_&]:text-[18px]",
      "[@media(width<=350px)]:[[data-chrome-part='site-nav']_&]:gap-[5px]",
      "[@media(width<=820px)]:[[data-chrome-part='site-nav']_>_&]:[min-block-size:44px]",
    )} href={href} data-chrome-part="brand" aria-label="Sonnely" onClick={onClick}>
      <span className={cn(
        siteBrandIcon,
        "[@media(width<=720px)]:[[data-console-part='compact-brand']_&]:grid [@media(width<=720px)]:[[data-console-part='compact-brand']_&]:w-[29px] [@media(width<=720px)]:[[data-console-part='compact-brand']_&]:h-[29px]",
        "[@media(width<=365px)]:[[data-console-part='compact-brand']_&]:w-[25px] [@media(width<=365px)]:[[data-console-part='compact-brand']_&]:h-[25px]",
        "[@media(350px<width<=820px)]:[[data-chrome-part='site-nav']_&]:w-7.5 [@media(350px<width<=820px)]:[[data-chrome-part='site-nav']_&]:h-7.5",
        "[@media(width<=350px)]:[[data-chrome-part='site-nav']_&]:w-[25px] [@media(width<=350px)]:[[data-chrome-part='site-nav']_&]:h-[25px] [@media(width<=350px)]:[[data-chrome-part='site-nav']_&]:mr-0",
      )} data-chrome-part="brand-icon" aria-hidden="true" />
      <span className={cn(
        siteWordmark,
        "[@media(width<=620px)]:[[data-console-part='compact-brand']_&]:w-17.5",
        "[@media(width<=620px)]:[[data-chrome-part='site-header']_&]:w-18.5",
      )} data-chrome-part="brand-wordmark" aria-hidden="true" />
    </a>
  );
}

export function SiteHeader({ current }: { current: string }) {
  return (
    <header className={cn(
      "sticky top-0 z-8 [padding-block:12px] pointer-events-none",
      "[@media(width<=820px)]:[padding-block:calc(8px_+_env(safe-area-inset-top))_8px] [@media(width<=820px)]:[padding-inline:env(safe-area-inset-left)_env(safe-area-inset-right)]",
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
  const consoleAction = (
    <Button asChild size="touch" className={cn(
      "rounded-full",
      "[@media(820px<width<=930px)]:[[data-chrome-part='site-actions']_&]:[padding-inline:12px]",
      "[@media(width<=820px)]:[[data-chrome-part='site-actions']_>_&]:hidden",
    )} data-chrome-action="accent">
      <a href="/console/chat" onClick={() => setMobileOpen(false)}>
        Open console <ArrowUpRight size={15} aria-hidden="true" />
      </a>
    </Button>
  );

  function dismissMobile() {
    setMobileOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  return (
    <>
      {mobileOpen && (
        <Button variant="ghost" size="auto"
          className={cn(
            "pointer-events-auto fixed p-0 [@media(width>820px)]:hidden",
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
          "[&_nav_a[aria-current='page']]:bg-accent [&_nav_a[aria-current='page']]:text-foreground",
          "flex items-center justify-between gap-6 min-h-16 [padding:9px_12px_9px_20px] rounded-panel pointer-events-auto",
          "[&_nav]:flex [&_nav]:gap-6.5 [&_nav]:items-center [&_nav]:text-[14px] [&_nav]:font-[520]",
          "[&_nav_a]:inline-flex [&_nav_a]:items-center [&_nav_a]:min-h-8",
          "[&_nav_a:hover]:underline [&_nav_a:hover]:[text-underline-offset:4px]",
          chromeGlass,
          "[@media(820px<width<=930px)]:gap-3 [@media(820px<width<=930px)]:[padding-inline:12px]",
          "[@media(820px<width<=930px)]:[&_nav]:gap-3",
          "[@media(width<=820px)]:relative [@media(width<=820px)]:min-h-14 [@media(width<=820px)]:[padding:5px_8px_5px_12px] [@media(width<=820px)]:gap-2 [@media(width<=820px)]:rounded-xl",
          "[@media(width<=820px)]:[&_nav]:hidden [@media(width<=820px)]:[&_nav]:absolute [@media(width<=820px)]:[&_nav]:[inset:calc(100%_+_7px)_0_auto] [@media(width<=820px)]:[&_nav]:gap-0.5 [@media(width<=820px)]:[&_nav]:min-w-0 [@media(width<=820px)]:[&_nav]:[max-height:calc(100dvh_-_var(--site-mobile-header-height)_-_16px_-_env(safe-area-inset-bottom))] [@media(width<=820px)]:[&_nav]:overflow-auto [@media(width<=820px)]:[&_nav]:[overscroll-behavior:contain] [@media(width<=820px)]:[&_nav]:p-2 [@media(width<=820px)]:[&_nav]:border [@media(width<=820px)]:[&_nav]:border-border [@media(width<=820px)]:[&_nav]:rounded-lg [@media(width<=820px)]:[&_nav]:bg-popover [@media(width<=820px)]:[&_nav]:shadow-mobile-navigation",
          "[[data-site-shell]:has(>_#content_>_:is(.hero,[data-home-hero]))_&]:shadow-edge-highlight",
          "[@media(width<=720px)]:[[data-site-shell]:has(>_#content_>_:is(.hero,[data-home-hero]))_&]:[background:--alpha(var(--popover)_/_94%)]",
          "[@media(width<=820px)]:[&_nav_>_a]:flex [@media(width<=820px)]:[&_nav_>_a]:items-center [@media(width<=820px)]:[&_nav_>_a]:min-h-11 [@media(width<=820px)]:[&_nav_>_a]:[padding:6px_11px] [@media(width<=820px)]:[&_nav_>_a]:rounded-control [@media(width<=820px)]:[&_nav_>_a]:text-[0.94rem]",
          "[&_nav]:z-1",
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
        <MobileThemeCycle theme={theme} choose={setTheme} />
        <Button variant="ghost" size="auto"
          ref={triggerRef}
          className={cn(
            "hidden",
            "[@media(width<=820px)]:grid [@media(width<=820px)]:place-items-center [@media(width<=820px)]:w-11 [@media(width<=820px)]:h-11 [@media(width<=820px)]:[flex:0_0_auto] [@media(width<=820px)]:p-0 [@media(width<=820px)]:border [@media(width<=820px)]:border-border [@media(width<=820px)]:rounded-md [@media(width<=820px)]:[background:linear-gradient(160deg,_var(--secondary),_var(--card)_70%)] [@media(width<=820px)]:text-foreground [@media(width<=820px)]:shadow-menu-control",
            "[@media(width<=820px)]:aria-[expanded=true]:border-menu-active-edge [@media(width<=820px)]:aria-[expanded=true]:[background:linear-gradient(160deg,_var(--accent),_var(--card)_85%)] [@media(width<=820px)]:aria-[expanded=true]:text-ring",
            "[@media(width<=820px)]:[&:active]:bg-accent",
          )}
          data-chrome-part="mobile-menu-control"
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls={navigationId}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <span className={cn(
            "[@media(width<=820px)]:relative [@media(width<=820px)]:w-5 [@media(width<=820px)]:h-4",
            "[@media(width<=820px)]:before:content-[''] [@media(width<=820px)]:before:absolute [@media(width<=820px)]:before:[inset:7px_1px_auto] [@media(width<=820px)]:before:h-0.5 [@media(width<=820px)]:before:rounded-pill [@media(width<=820px)]:before:bg-current [@media(width<=820px)]:before:[forced-color-adjust:none]",
            "[@media(width<=820px)]:after:content-[''] [@media(width<=820px)]:after:absolute [@media(width<=820px)]:after:[inset:7px_1px_auto] [@media(width<=820px)]:after:h-0.5 [@media(width<=820px)]:after:rounded-pill [@media(width<=820px)]:after:bg-current [@media(width<=820px)]:after:[forced-color-adjust:none]",
            "[@media(width<=820px)]:[&_>_span]:content-[''] [@media(width<=820px)]:[&_>_span]:absolute [@media(width<=820px)]:[&_>_span]:[inset:7px_1px_auto] [@media(width<=820px)]:[&_>_span]:h-0.5 [@media(width<=820px)]:[&_>_span]:rounded-pill [@media(width<=820px)]:[&_>_span]:bg-current [@media(width<=820px)]:[&_>_span]:[forced-color-adjust:none]",
            "[@media(width<=820px)]:before:[transform:translateY(-5px)]",
            "[@media(width<=820px)]:after:[transform:translateY(5px)]",
            "[@media(width<=820px)]:[&_>_span]:[inset-inline:3px]",
            "[@media(width<=820px)]:[[data-chrome-part='mobile-menu-control'][aria-expanded='true']_&::before]:[transform:rotate(45deg)]",
            "[@media(width<=820px)]:[[data-chrome-part='mobile-menu-control'][aria-expanded='true']_&::after]:[transform:rotate(-45deg)]",
            "[@media(width<=820px)]:[[data-chrome-part='mobile-menu-control'][aria-expanded='true']_&_>_span]:opacity-0 [@media(width<=820px)]:[[data-chrome-part='mobile-menu-control'][aria-expanded='true']_&_>_span]:[transform:scaleX(0.5)]",
            "[@media(width<=820px)_and_(prefers-reduced-motion:no-preference)]:before:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease]",
            "[@media(width<=820px)_and_(prefers-reduced-motion:no-preference)]:after:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease]",
            "[@media(width<=820px)_and_(prefers-reduced-motion:no-preference)]:[&_>_span]:[transition:transform_180ms_var(--ease-standard),_opacity_120ms_ease]",
          )} data-chrome-part="mobile-menu-glyph" aria-hidden="true">
            <span />
          </span>
        </Button>
        <nav className={"[@media(width<=820px)]:[[data-chrome-part='site-nav']_nav&[data-mobile-open]]:grid"} id={navigationId} aria-label="Main navigation" data-mobile-open={mobileOpen || undefined}>
          {headerLinks.map(([href, label]) => (
            <a
              key={href}
              href={href}
              aria-current={current === href || current.startsWith(href + "/") ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              {label}
            </a>
          ))}
          <div className={cn(
            "hidden",
            "[@media(width<=820px)]:block [@media(width<=820px)]:mt-1 [@media(width<=820px)]:pt-2 [@media(width<=820px)]:[border-top:1px_solid_var(--border)]",
            "[@media(width<=820px)]:[&_a]:w-full [@media(width<=820px)]:[&_a]:min-h-11",
          )} data-chrome-part="nav-mobile-console">
            {consoleAction}
          </div>
        </nav>
        <div className={cn(
          "relative",
          "flex gap-2 items-center",
          "[@media(width<=820px)]:gap-[7px]",
          "[@media(width<=820px)]:[[data-chrome-part='site-nav']_>_&]:hidden",
          "z-1",
        )} data-chrome-part="site-actions">
          <ThemeCycle theme={theme} choose={setTheme} />
          {consoleAction}
        </div>
      </div>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer className={cn(
      "relative [padding-block:clamp(22px,_4vw,_48px)_25px]",
      "before:content-[''] before:absolute before:[inset:0_0_auto] before:h-[1px] before:bg-gradient-footer-divider",
      "[[data-site-shell]:has(>_#content_>_.home)_&::before]:[content:none]",
      "[[data-site-shell]:has(>_#content_>_.home)_&]:[padding-block:clamp(38px,_6vw,_76px)_max(28px,_env(safe-area-inset-bottom))] [[data-site-shell]:has(>_#content_>_.home)_&]:[border-block-start:0] [[data-site-shell]:has(>_#content_>_.home)_&]:[background:linear-gradient(180deg,_var(--secondary),_transparent)]",
    )} data-chrome-part="site-footer">
      <div className={cn(
        `${siteContainer} grid items-start`,
        "grid-cols-[minmax(180px,_0.75fr)_minmax(0,_2fr)] [gap:clamp(20px,_3.4vw,_44px)_clamp(14px,_3.1vw,_46px)]",
        "[&_nav]:grid [&_nav]:grid-cols-[repeat(4,_minmax(0,_1fr))] [&_nav]:gap-4.5",
        "[&_p]:text-muted-foreground [&_p]:text-[13px]",
        "[&_nav_a:hover]:underline [&_nav_a:hover]:[text-underline-offset:4px]",
        "[@media(width<=860px)]:grid-cols-[minmax(0,_1fr)]",
        "[@media(width<=560px)]:[&_nav]:grid-cols-[repeat(2,_minmax(0,_1fr))] [@media(width<=560px)]:[&_nav]:gap-4",
        "[[data-site-shell]:has(>_#content_>_.home)_&_nav]:[gap:clamp(16px,_2.5vw,_36px)]",
      )} data-chrome-part="footer-inner">
        <div className={cn(
          "relative flex items-center justify-between flex-wrap",
          "[grid-column:1_/_-1] overflow-hidden [gap:8px_20px] [padding:11px_16px] border border-border rounded-sm bg-footer-proof-surface [font:500_11.5px_var(--font-mono)] tracking-[0.045em]",
          "after:content-[''] after:absolute after:inset-0 after:pointer-events-none after:bg-gradient-footer-scan after:[translate:-115%_0]",
          "motion-safe:[[data-site-shell][data-motion='on']_&::after]:animate-footer-scan",
        )} data-chrome-part="footer-proof">
          <div className={cn(
            "flex items-center flex-wrap min-w-0",
            "[gap:8px_22px] m-0 text-muted-foreground",
          )} data-chrome-part="footer-proof-readout" aria-hidden="true">
            <span className={cn(
              "inline-flex items-center",
              "gap-[7px] whitespace-nowrap",
              "[&_svg]:text-ring [&_svg]:opacity-75",
            )} data-chrome-part="footer-proof-segment">
              <i className={cn(
                "w-1.5 h-1.5 rounded-full bg-ring",
                "motion-safe:[[data-site-shell][data-motion='on']_&]:animate-terminal-pulse",
              )} data-chrome-part="footer-proof-dot" />
              <ProductIcon name="Cpu" size={13} /> inference · tee enclave
            </span>
            <span className={cn(
              "inline-flex items-center",
              "gap-[7px] whitespace-nowrap",
              "[&_svg]:text-ring [&_svg]:opacity-75",
            )} data-chrome-part="footer-proof-segment">
              <ProductIcon name="Fingerprint" size={13} /> attestation · verifiable
            </span>
            <span className={cn(
              "inline-flex items-center",
              "gap-[7px] whitespace-nowrap",
              "[&_svg]:text-ring [&_svg]:opacity-75",
            )} data-chrome-part="footer-proof-segment">
              <ProductIcon name="ReceiptText" size={13} /> settlement · solana
            </span>
            <span className={cn(
              "w-[7px] h-[13px] bg-ring opacity-80",
              "motion-safe:[[data-site-shell][data-motion='on']_&]:animate-terminal-cursor",
            )} data-chrome-part="footer-proof-cursor" />
          </div>
          <a className={cn(
            "inline-flex items-center",
            "gap-[5px] whitespace-nowrap text-ring [font:inherit] tracking-[inherit]",
            "[&:hover]:underline [&:hover]:[text-underline-offset:4px]",
          )} href="/verify" data-chrome-part="footer-proof-link">
            Verify a receipt <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
        <div className="grid justify-items-start gap-2.5" data-chrome-part="footer-brand">
          <Brand />
          <p>Confidential AI inference, routed and verified on Solana.</p>
          <div className={cn(
            "flex items-center gap-3.5",
            "[font:550_11.5px_var(--font-mono)] tracking-[0.06em] uppercase",
            "[&_a]:inline-flex [&_a]:items-center [&_a]:gap-1 [&_a]:min-h-8 [&_a]:text-muted-foreground",
            "[&_a:hover]:text-ring [&_a:hover]:no-underline",
            "[&_a_svg]:text-ring [&_a_svg]:opacity-75",
          )} data-chrome-part="footer-social" aria-label="Sonnely elsewhere">
            <a href="https://github.com/Sonnely-AI" aria-label="Sonnely on GitHub">
              GitHub <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href="https://x.com/sonnelyai" aria-label="Sonnely on X">
              X <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
        <nav data-chrome-part="footer-nav" aria-label="Footer">
          {footerGroups.map(({ title, links }) => (
            <section className={cn(
              "min-w-0 grid justify-items-start content-start gap-1.5",
              "text-[13px]",
              "[&_h2]:text-foreground [&_h2]:[font:560_12px_var(--font-mono)] [&_h2]:tracking-[0.03em] [&_h2]:lowercase [&_h2]:mb-1",
              "[&_h2::before]:[content:'~/'] [&_h2::before]:text-ring [&_h2::before]:opacity-75",
              "[&_a]:inline-flex [&_a]:min-h-[31px] [&_a]:items-center [&_a]:text-muted-foreground",
              "[&_a_svg]:[vertical-align:-1px]",
              "[&_a:focus-visible]:[border-radius:var(--radius-detail)]",
              "[@media(width<=560px)]:gap-0.5",
              "[@media(width<=560px)]:[&_a]:block [@media(width<=560px)]:[&_a]:[padding:7px_0]",
              "[@media(width<=820px)]:[&_a]:min-h-11",
              "[[data-site-shell]:has(>_#content_>_.home)_&_h2]:pb-1.5",
            )} data-chrome-part="footer-group" key={title} aria-labelledby={`footer-${title.toLowerCase()}`}>
              <h2 id={`footer-${title.toLowerCase()}`}>{title}</h2>
              <ul>
                {links.map(([href, label]) => (
                  <li key={href}>
                    <a href={href}>{label}</a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <div className={cn(
          "flex items-center justify-end flex-wrap",
          "[grid-column:1_/_-1] [gap:8px_18px] [border-top:1px_solid_var(--border)] pt-[17px] [font:500_12px_var(--font-mono)] tracking-[0.03em]",
          "[&_>_:first-child]:mr-auto",
          "[&_a]:inline-flex [&_a]:items-center [&_a]:gap-[5px] [&_a]:text-foreground",
          "[&_p]:m-0 [&_p]:[font:inherit] [&_p]:tracking-[inherit]",
        )} data-chrome-part="footer-meta">
          <a href="/docs/quickstart">API quickstart <ArrowUpRight size={13} aria-hidden="true" /></a>
          <MotionSwitch icon />
          <p>© Sonnely</p>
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

export function ThemeSurface({ current, children }: { current: string; children: ReactNode }) {
  const theme = useTheme();
  const motion = useAmbientMotion();
  return (
    <div className={cn(siteShell, current === "/" && homeSurface)}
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
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
      <AmbientVisualizer motion={motion} theme={theme} />
    </div>
  );
}
