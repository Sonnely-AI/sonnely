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

function ThemeIconCycle({ theme, choose, compact = false }: ThemeControlProps & { compact?: boolean }) {
  const Icon = themeIcon[theme];
  const next = nextTheme[theme];
  return (
    <Button
      size="icon"
      variant="outline"
      className={cn("size-11 shrink-0", !compact && "ms-auto [@media(width>820px)]:hidden")}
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

export function ThemeSwitch({ choose = setTheme, compact = false }: { choose?: (theme: Theme) => void; compact?: boolean }) {
  const theme = useTheme();
  if (compact) return <ThemeIconCycle theme={theme} choose={choose} compact />;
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
        "[@media(width<=440px)]:[:is([data-chrome-part='site-nav'],[data-console-part='console-bar']):has([data-header-balance])_&]:hidden",
      )} data-chrome-part="brand-wordmark" aria-hidden="true" />
    </a>
  );
}

export function SiteHeader({ current }: { current: string }) {
  return (
    <header className={cn(
      "sticky top-0 z-8 shrink-0 [padding-block:12px] pointer-events-none",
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
      "[@media(width<=1280px)]:[padding-inline:12px] [@media(width<=1120px)]:w-full",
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
          "flex items-center justify-between gap-6 min-h-16 [padding:9px_12px_9px_20px] rounded-panel pointer-events-auto",
          chromeGlass,
          "[@media(width<=1280px)]:gap-3 [@media(width<=1280px)]:[padding-inline:12px]",
          "[@media(width<=1120px)]:min-h-14 [@media(width<=1120px)]:[padding:5px_8px_5px_12px] [@media(width<=1120px)]:gap-2 [@media(width<=1120px)]:rounded-xl",
          "[@media(width<=440px)]:gap-1",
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
        <div className="ms-auto shrink-0 [@media(width>1120px)]:hidden">
          <ThemeIconCycle theme={theme} choose={setTheme} compact />
        </div>
        <Button variant="ghost" size="auto"
          ref={triggerRef}
          className={cn(
            "hidden [@media(width<=1120px)]:grid place-items-center size-11 flex-none p-0 border rounded-md text-foreground shadow-menu-control [&:active]:bg-accent",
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
        <nav className={cn(
          "z-1 flex items-center gap-6.5 text-[14px] font-520 [@media(width<=1280px)]:gap-3",
          "[@media(width<=1120px)]:absolute [@media(width<=1120px)]:[inset:calc(100%_+_7px)_0_auto] [@media(width<=1120px)]:gap-0.5 [@media(width<=1120px)]:min-w-0 [@media(width<=1120px)]:[max-height:calc(100dvh_-_var(--site-mobile-header-height)_-_16px_-_env(safe-area-inset-bottom))] [@media(width<=1120px)]:overflow-auto [@media(width<=1120px)]:overscroll-contain [@media(width<=1120px)]:p-2 [@media(width<=1120px)]:border [@media(width<=1120px)]:border-border [@media(width<=1120px)]:rounded-lg [@media(width<=1120px)]:bg-popover [@media(width<=1120px)]:shadow-mobile-navigation",
          mobileOpen ? "[@media(width<=1120px)]:grid" : "[@media(width<=1120px)]:hidden",
        )} id={navigationId} aria-label="Main navigation" data-mobile-open={mobileOpen || undefined}>
          {headerLinks.map(([href, label]) => (
            <a
              key={href}
              href={href}
              className={cn(
                "inline-flex items-center min-h-8 [&:hover]:underline [&:hover]:underline-offset-4",
                "aria-[current=page]:bg-accent aria-[current=page]:text-foreground",
                "[@media(width<=1120px)]:flex [@media(width<=1120px)]:min-h-11 [@media(width<=1120px)]:[padding:6px_11px] [@media(width<=1120px)]:rounded-control [@media(width<=1120px)]:text-[0.94rem]",
              )}
              aria-current={current === href || current.startsWith(href + "/") ? "page" : undefined}
              onClick={() => setMobileOpen(false)}
            >
              {label}
            </a>
          ))}
          <div className="[@media(width<=1120px)]:mt-1 [@media(width<=1120px)]:border-t [@media(width<=1120px)]:border-border [@media(width<=1120px)]:pt-2">
            {consoleAction}
          </div>
        </nav>
        <div className="relative z-1 flex min-w-0 items-center gap-2" data-chrome-part="site-actions">
          <div className="[@media(width<=1120px)]:hidden"><ThemeCycle theme={theme} choose={setTheme} /></div>
          <HeaderAccount />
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
      "[[data-site-shell]:has(>_#content_>_[data-home-hero])_&::before]:[content:none]",
      "[[data-site-shell]:has(>_#content_>_[data-home-hero])_&]:[padding-block:clamp(38px,_6vw,_76px)_max(28px,_env(safe-area-inset-bottom))] [[data-site-shell]:has(>_#content_>_[data-home-hero])_&]:[border-block-start:0] [[data-site-shell]:has(>_#content_>_[data-home-hero])_&]:[background:linear-gradient(180deg,_var(--secondary),_transparent)]",
    )} data-chrome-part="site-footer">
      <div className={cn(
        `${siteContainer} grid items-start`,
        "grid-cols-[minmax(180px,_0.75fr)_minmax(0,_2fr)] [gap:clamp(20px,_3.4vw,_44px)_clamp(14px,_3.1vw,_46px)]",
        "[&_nav]:grid [&_nav]:grid-cols-[repeat(4,_minmax(0,_1fr))] [&_nav]:gap-4.5",
        "[&_p]:text-muted-foreground [&_p]:text-[13px]",
        "[&_nav_a:hover]:underline [&_nav_a:hover]:[text-underline-offset:4px]",
        "[@media(width<=860px)]:grid-cols-[minmax(0,_1fr)]",
        "[@media(width<=560px)]:[&_nav]:grid-cols-[repeat(2,_minmax(0,_1fr))] [@media(width<=560px)]:[&_nav]:gap-4",
        "[[data-site-shell]:has(>_#content_>_[data-home-hero])_&_nav]:[gap:clamp(16px,_2.5vw,_36px)]",
      )} data-chrome-part="footer-inner">
        <div className={cn(
          "relative flex items-center justify-between flex-wrap",
          "[grid-column:1_/_-1] overflow-hidden [gap:8px_20px] [padding:11px_16px] border border-border rounded-sm bg-footer-proof-surface [font:var(--font-weight-medium)_11.5px_var(--font-mono)] tracking-caption",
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
            "gap-[5px] whitespace-nowrap text-ring [font:inherit]",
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
            "[font:var(--font-weight-550)_11.5px_var(--font-mono)] tracking-eyebrow uppercase",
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
              "[&_h2]:text-foreground [&_h2]:[font:var(--font-weight-560)_12px_var(--font-mono)] [&_h2]:tracking-footer-meta [&_h2]:lowercase [&_h2]:mb-1",
              "[&_h2::before]:[content:'~/'] [&_h2::before]:text-ring [&_h2::before]:opacity-75",
              "[&_a]:inline-flex [&_a]:min-h-[31px] [&_a]:items-center [&_a]:text-muted-foreground",
              "[&_a_svg]:[vertical-align:-1px]",
              "[&_a:focus-visible]:[border-radius:var(--radius-detail)]",
              "[@media(width<=560px)]:gap-0.5",
              "[@media(width<=560px)]:[&_a]:block [@media(width<=560px)]:[&_a]:[padding:7px_0]",
              "[@media(width<=820px)]:[&_a]:min-h-11",
              "[[data-site-shell]:has(>_#content_>_[data-home-hero])_&_h2]:pb-1.5",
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
          "[grid-column:1_/_-1] [gap:8px_18px] [border-top:1px_solid_var(--border)] pt-[17px] [font:var(--font-weight-medium)_12px_var(--font-mono)] tracking-footer-meta",
          "[&_>_:first-child]:mr-auto",
          "[&_a]:inline-flex [&_a]:items-center [&_a]:gap-[5px] [&_a]:text-foreground",
          "[&_p]:m-0 [&_p]:[font:inherit]",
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

function ConversationFooter() {
  const link = "inline-flex min-h-11 items-center hover:text-foreground hover:underline";
  return (
    <footer className={cn(
      siteContainer,
      "flex shrink-0 items-center justify-between gap-2 border-t border-border pt-1 pb-[max(4px,env(safe-area-inset-bottom))]",
    )}>
      <nav aria-label="Sonnely information" className="flex items-center gap-3 text-sm text-muted-foreground">
        <a className={link} href="/privacy">Privacy</a>
        <a className={link} href="/terms">Terms</a>
        <a className={link} href="/contact">Support</a>
        <a className={cn(link, "[@media(width<=820px)]:hidden")} href="/console/chat">Developer console</a>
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
