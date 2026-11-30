// spec/app/site/index.md, "Story: Check the service status"
import {
  ArrowUpRight,
  Check,
  Copy,
  MonitorSmartphone,
  Moon,
  Sun,
} from "lucide-react";
import { Button } from "@repo/ui";
import { useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { footerGroups, headerLinks } from "./content.ts";
import "./appearance.ts";
import { AmbientVisualizer, MotionSwitch } from "./motion.tsx";
import { ProductIcon } from "./icons.tsx";
import { siteContainer } from "./ui.ts";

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
    const stored = localStorage.getItem(themeKey);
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
    localStorage.setItem(themeKey, theme);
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
    return localStorage.getItem(motionKey) !== "off";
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
    <select
      data-chrome-part="theme-picker"
      aria-label="Color theme"
      className="h-11 min-w-20 shrink-0 rounded-md border border-input bg-card px-2 text-base font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [@media(width>820px)]:hidden"
      value={theme}
      onChange={({ currentTarget }) => {
        const selected = themes.find((option) => option === currentTarget.value);
        if (selected) choose(selected);
      }}
    >
      {themes.map((option) => <option key={option} value={option}>{themeLabel[option]}</option>)}
    </select>
  );
}

function ThemeCycle({ theme, choose }: ThemeControlProps) {
  const light = useSyncExternalStore(subscribeSystemLight, systemLight, () => false);
  const on = theme === "light" || (theme === "system" && light);
  return (
    <button
      className="relative isolate hidden grid-cols-3 place-items-center [@media(width>820px)]:grid" data-chrome-part="theme-switch"
      type="button"
      aria-label={`Color theme: ${theme}. Activate for ${nextTheme[theme]}.`}
      data-light={on}
      data-theme-pos={theme}
      onClick={() => choose(nextTheme[theme])}
    >
      <span className="absolute" data-chrome-part="theme-switch-thumb" aria-hidden="true" />
      <span className="grid place-items-center" data-chrome-part="theme-switch-icon" data-theme-icon="moon" aria-hidden="true">
        <Moon size={16} />
      </span>
      <span className="grid place-items-center" data-chrome-part="theme-switch-icon" data-theme-icon="system" aria-hidden="true">
        <MonitorSmartphone size={15} />
      </span>
      <span className="grid place-items-center" data-chrome-part="theme-switch-icon" data-theme-icon="sun" aria-hidden="true">
        <Sun size={17} />
      </span>
    </button>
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
    <a className="inline-flex items-center gap-2" href={href} data-chrome-part="brand" aria-label="Sonnely" onClick={onClick}>
      <span data-chrome-part="brand-icon" aria-hidden="true" />
      <span data-chrome-part="brand-wordmark" aria-hidden="true" />
    </a>
  );
}

export function SiteHeader({ current }: { current: string }) {
  return (
    <header data-chrome-part="site-header" aria-label="Sonnely">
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
    <Button asChild data-chrome-action="accent">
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
        <button
          className="pointer-events-auto fixed p-0 [@media(width>820px)]:hidden"
          type="button"
          data-chrome-part="nav-dismiss"
          tabIndex={-1}
          aria-hidden="true"
          onPointerDown={(event) => event.preventDefault()}
          onClick={dismissMobile}
        />
      )}
      <div
        className={`${siteContainer} relative z-1`}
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
        <button
          ref={triggerRef}
          className="hidden"
          data-chrome-part="mobile-menu-control"
          type="button"
          aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={mobileOpen}
          aria-controls={navigationId}
          onClick={() => setMobileOpen(!mobileOpen)}
        >
          <span data-chrome-part="mobile-menu-glyph" aria-hidden="true">
            <span />
          </span>
        </button>
        <nav id={navigationId} aria-label="Main navigation" data-mobile-open={mobileOpen || undefined}>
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
          <div className="hidden" data-chrome-part="nav-mobile-console">
            {consoleAction}
          </div>
        </nav>
        <div className="relative" data-chrome-part="site-actions">
          <ThemeCycle theme={theme} choose={setTheme} />
          {consoleAction}
        </div>
      </div>
    </>
  );
}

export function SiteFooter() {
  return (
    <footer data-chrome-part="site-footer">
      <div className={`${siteContainer} grid items-start`} data-chrome-part="footer-inner">
        <div className="relative flex items-center justify-between flex-wrap" data-chrome-part="footer-proof">
          <div className="flex items-center flex-wrap min-w-0" data-chrome-part="footer-proof-readout" aria-hidden="true">
            <span className="inline-flex items-center" data-chrome-part="footer-proof-segment">
              <i data-chrome-part="footer-proof-dot" />
              <ProductIcon name="Cpu" size={13} /> inference · tee enclave
            </span>
            <span className="inline-flex items-center" data-chrome-part="footer-proof-segment">
              <ProductIcon name="Fingerprint" size={13} /> attestation · verifiable
            </span>
            <span className="inline-flex items-center" data-chrome-part="footer-proof-segment">
              <ProductIcon name="ReceiptText" size={13} /> settlement · solana
            </span>
            <span data-chrome-part="footer-proof-cursor" />
          </div>
          <a className="inline-flex items-center" href="/verify" data-chrome-part="footer-proof-link">
            Verify a receipt <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
        <div className="grid justify-items-start gap-2.5" data-chrome-part="footer-brand">
          <Brand />
          <p>Confidential AI inference, routed and verified on Solana.</p>
          <div className="flex items-center gap-3.5" data-chrome-part="footer-social" aria-label="Sonnely elsewhere">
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
            <section className="min-w-0 grid justify-items-start content-start gap-1.5" data-chrome-part="footer-group" key={title} aria-labelledby={`footer-${title.toLowerCase()}`}>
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
        <div className="flex items-center justify-end flex-wrap" data-chrome-part="footer-meta">
          <a href="/docs/quickstart">API quickstart <ArrowUpRight size={13} aria-hidden="true" /></a>
          <MotionSwitch icon />
          <p>© Sonnely</p>
        </div>
      </div>
    </footer>
  );
}

export function ThemeSurface({ current, children }: { current: string; children: ReactNode }) {
  const theme = useTheme();
  const motion = useAmbientMotion();
  return (
    <div
      data-site-shell=""
      data-area="site"
      data-theme={theme}
      data-motion={motion ? "on" : "off"}
    >
      <a href="#content" data-chrome-part="skip">
        Skip to content
      </a>
      <div data-chrome-part="workspace-scene" aria-hidden="true" />
      <SiteHeader current={current} />
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
      <AmbientVisualizer motion={motion} theme={theme} />
    </div>
  );
}

export interface SiteBrief {
  title: string;
  rows: readonly (readonly [label: string, value: string])[];
}

export function CorrespondenceHero({
  eyebrow,
  title,
  description,
  brief,
  actionsLabel = "Page actions",
  asideLabel = brief.title,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  brief: SiteBrief;
  actionsLabel?: string;
  asideLabel?: string;
  children: ReactNode;
}) {
  return (
    <header className="relative grid items-end" data-correspondence-hero="">
      <div>
        <span>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{description}</p>
        <nav aria-label={actionsLabel}>{children}</nav>
      </div>
      <aside aria-label={asideLabel}>
        <span>{brief.title}</span>
        <dl>
          {brief.rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </header>
  );
}

export function CopyButton({
  value,
  label = "Copy",
  text = label,
}: {
  value: string;
  label?: string;
  text?: string;
}) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
  }
  return (
    <Button
      variant="outline"
      size="sm"
      data-chrome-action="copy"
      onClick={() => void copy()}
      onBlur={() => setStatus("")}
      onPointerLeave={() => setStatus("")}
      aria-label={status || label}
    >
      {status === "Copied" ? <Check size={15} /> : <Copy size={15} />}
      <span>{status || text}</span>
    </Button>
  );
}
