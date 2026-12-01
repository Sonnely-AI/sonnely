// spec/app/docs/index.md, "Story: Read the documentation"
import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
import { Button, cn } from "@repo/ui";
import { CopyButton } from "../../../components/CopyButton.tsx";
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Fingerprint,
  List,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Search,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { SearchField } from "../../search.tsx";
import { docAt, slugAfter, slugBefore } from "../../../../gen/app__docs.ts";
import {
  bodyLines,
  markdownUrl,
  pageMarkdown,
  parseBlocks,
  docsIn,
  sections,
  searchDocs,
  tocOf,
} from "../../../docs.ts";
import "../site/appearance.ts";
import { MotionSwitch, AmbientVisualizer } from "../site/motion.tsx";
import { SiteHeader, useAmbientMotion, useTheme } from "../site/chrome.tsx";
import { siteShell, siteSkipLink, workspaceScene } from "../site/ui.ts";
import { Blocks } from "./Blocks.tsx";

const sectionIcons = {
  "Get started": Rocket,
  Inference: Fingerprint,
  Support: CircleHelp,
} as const;

const sidebarKey = "sonnely.docs.sidebar";
const sidebarLinkClass = "group/sidebar-link flex min-h-7 items-center gap-[7px] rounded-control py-0.5 pr-[7px] pl-[9px] text-[13.5px]/[1.35] text-muted-foreground hover:bg-secondary hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-570 aria-[current=page]:text-foreground [@media(width<=820px)]:min-h-9";
const pagerCardClass = "grid min-h-24 content-center gap-1.25 rounded-lg border border-border bg-card px-4 py-3.5 text-foreground hover:border-ring/45 hover:bg-accent/30 focus-visible:border-ring/45 focus-visible:bg-accent/30";
const pagerLabelClass = "text-xs font-620 text-muted-foreground";
const sidebarControlClass = "grid place-items-center p-0 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground";
const sidebarChevronClass = "text-ring opacity-0 group-hover/sidebar-link:opacity-100 group-focus-visible/sidebar-link:opacity-100 group-aria-[current=page]/sidebar-link:opacity-100";
const footerLinkClass = "inline-flex items-center gap-0.5 [:is(:hover,:focus-visible)]:text-ring [:is(:hover,:focus-visible)]:underline [:is(:hover,:focus-visible)]:underline-offset-4";
const reducedMotionClass = "motion-reduce:delay-0! motion-reduce:duration-[0.01ms]!";
const expandedSidebarTransition = "[@media(width>820px)]:[transition:opacity_170ms_ease,transform_170ms_ease,padding-left_230ms_cubic-bezier(0.4,0,0.2,1),padding-right_230ms_cubic-bezier(0.4,0,0.2,1),border-color_170ms_ease,visibility_0s]";
const collapsedSidebarTransition = "[@media(width>820px)]:[transition:opacity_170ms_ease,transform_170ms_ease,padding-left_230ms_cubic-bezier(0.4,0,0.2,1),padding-right_230ms_cubic-bezier(0.4,0,0.2,1),border-color_170ms_ease,visibility_0s_linear_180ms]";

function readSidebarCollapsed(): boolean {
  try {
    return readDeviceValue(sidebarKey) === "collapsed";
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(next: boolean) {
  try {
    writeDeviceValue(sidebarKey, next ? "collapsed" : "expanded");
  } catch {
    return;
  }
}

function useSidebarCollapsed(): [boolean, (next: boolean) => void] {
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const set = (next: boolean) => {
    setCollapsed(next);
    writeSidebarCollapsed(next);
  };
  return [collapsed, set];
}

/**
 * @design packages/design-system/design.md#layout-and-effects
 */
export function DocsPage({ slug }: { slug: string }) {
  const doc = docAt(slug);
  const lines = useMemo(() => bodyLines(slug), [slug]);
  const blocks = useMemo(() => parseBlocks(lines), [lines]);
  const toc = useMemo(() => tocOf(lines), [lines]);
  const before = slugBefore(slug);
  const after = slugAfter(slug);
  const motion = useAmbientMotion();
  const theme = useTheme();
  const kind = slug === "index" ? "overview" : slug === "api" ? "api" : "guide";
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const focusAfterOpenRef = useRef<string | undefined>(undefined);
  const reopen = (focusId?: string) => {
    focusAfterOpenRef.current = focusId;
    setCollapsed(false);
  };
  const focusOpened = () => {
    const focusId = focusAfterOpenRef.current;
    if (focusId === undefined) return;
    focusAfterOpenRef.current = undefined;
    document.getElementById(focusId)?.focus();
  };

  return (
    <div data-site-shell="" data-docs-part="shell" className={cn(siteShell, "[--workspace-scene-opacity:0.29] motion-reduce:[&_*]:scroll-auto motion-reduce:[&_*]:[animation-duration:0.01ms] motion-reduce:[&_*]:[animation-iteration-count:1]")} data-theme={theme} data-motion={motion ? "on" : "off"} data-collapsed={collapsed ? "" : undefined}>
      <a href="#docs-page" data-docs-part="skip-link" className={siteSkipLink}>
        Skip to documentation
      </a>
      <div data-docs-part="backdrop" className="pointer-events-none fixed inset-0 -z-1 overflow-hidden [&_[data-ambient-visualizer]]:opacity-42 data-[motion=off]:[&_[data-ambient-visualizer]]:invisible" data-motion={motion ? "on" : "off"} aria-hidden="true">
        <div data-docs-part="scene" className={workspaceScene} />
        <AmbientVisualizer motion={motion} theme={theme} />
      </div>
      <SiteHeader current={slug === "index" ? "/docs" : `/docs/${slug}`} />
      <div data-docs-part="sidebar-pill" className={cn(
        "fixed top-[calc(var(--site-header-height)+14px)] left-3 z-35 hidden gap-0.5 rounded-full border border-border bg-popover/85 p-0.75 shadow-lg backdrop-blur-md [@media(width>820px)]:flex",
        collapsed
          ? "visible translate-none opacity-100 [transition:opacity_170ms_ease_150ms,transform_170ms_ease_150ms,visibility_0s_linear_150ms]"
          : "pointer-events-none invisible -translate-x-2 -translate-y-0.75 opacity-0 [transition:opacity_120ms_ease,transform_120ms_ease,visibility_0s_linear_120ms]",
        reducedMotionClass,
      )} role="group" aria-label="Sidebar actions">
        <Button variant="ghost" size="auto" type="button" className={`${sidebarControlClass} size-7 rounded-full`} aria-label="Open sidebar" onClick={() => reopen("docs-sidebar-collapse")}>
          <PanelLeftOpen size={15} aria-hidden="true" />
        </Button>
        <Button variant="ghost" size="auto" type="button" className={`${sidebarControlClass} size-7 rounded-full`} aria-label="Search documentation" onClick={() => reopen("docs-search-input")}>
          <Search size={15} aria-hidden="true" />
        </Button>
      </div>
      <div data-docs-part="layout" className={cn(
        "relative z-1 grid min-h-[calc(100dvh-var(--site-header-height))] [@media(width<=820px)]:block [@media(width>820px)]:[transition:grid-template-columns_230ms_cubic-bezier(0.4,0,0.2,1)]",
        collapsed
          ? "grid-cols-[0_minmax(0,1fr)_250px] [@media(width<=1180px)]:grid-cols-[0_minmax(0,1fr)]"
          : "grid-cols-[267px_minmax(0,1fr)_250px] [@media(width<=1180px)]:grid-cols-[240px_minmax(0,1fr)]",
        reducedMotionClass,
      )}>
        <Sidebar slug={slug} collapsed={collapsed} onCollapse={() => setCollapsed(true)} onOpenEnd={focusOpened} />
        <main id="docs-page" data-docs-part="main" className="min-w-0" tabIndex={-1}>
          <article data-docs-part="article" className="mx-auto w-[min(836px,calc(100%-34px))] pt-[57px] pb-[90px] [@media(width<=820px)]:w-[min(836px,calc(100%-28px))] [@media(width<=820px)]:pt-6">
            <header data-docs-part="article-header" data-docs-page={kind} className="mb-6 rounded-xl border border-border bg-linear-to-br from-accent/55 via-card via-52% to-card p-[clamp(24px,3.5vw,42px)] shadow-sm [@media(width<=820px)]:p-[22px]">
              <h1 className="max-w-[14ch] text-[clamp(42px,4.7vw,58px)]">{doc.title}</h1>
              <p data-docs-part="article-description" className="mt-3.5 max-w-[64ch] text-[clamp(15px,1.4vw,18px)] text-muted-foreground">{doc.description}</p>
              <div data-docs-part="page-actions" className="mt-[23px] flex flex-wrap items-center gap-x-[18px] gap-y-2.5">
                <CopyButton variant="secondary" data-docs-part="page-action" className="min-h-[34px] gap-[7px] rounded-control border border-border px-2.5 py-1.5 text-[13px] hover:text-ring" value={pageMarkdown(slug)} label="Copy Markdown" />
                <a data-docs-part="page-action" className="inline-flex min-h-[34px] items-center py-1.5 text-[13px] hover:text-ring" href={markdownUrl(slug)}>
                  View Markdown
                </a>
              </div>
            </header>
            {toc.length > 1 && (
              <details data-docs-part="minitoc" className="group/minitoc mb-[22px] hidden rounded-sm border border-border bg-card/90 shadow-sm [@media(width<=1180px)]:block">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3.5 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                  <List size={15} aria-hidden="true" className="text-ring" /> On this page
                  <span className="ml-auto text-xs font-medium text-muted-foreground">{toc.length} sections</span>
                  <ChevronDown size={13} aria-hidden="true" className="text-muted-foreground transition-transform duration-150 group-open/minitoc:rotate-180" />
                </summary>
                <nav className="grid max-h-[50dvh] gap-0.5 overflow-y-auto border-t border-border px-2 pt-1 pb-2.5 [scrollbar-width:thin]" aria-label="On this page">
                  {toc.map((h) => (
                    <a key={h.id} href={`#${h.id}`} className={cn("rounded-compact px-2 py-1.5 text-[13.5px] text-muted-foreground no-underline hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground", h.depth === 3 && "ml-[13px]")} data-docs-part={h.depth === 3 ? "toc-sub" : undefined}>
                      {h.title}
                    </a>
                  ))}
                </nav>
              </details>
            )}
            <div data-docs-part={kind === "guide" ? "guide" : undefined}>
              <Blocks blocks={blocks} />
            </div>
            <footer data-docs-part="prev-next" className="mt-[46px] grid grid-cols-2 gap-3 [@media(width<=820px)]:grid-cols-1" data-single={before === "" || after === "" ? "" : undefined}>
              {before === "" ? (
                <span />
              ) : (
                <a data-docs-part="pager-card" className={cn(pagerCardClass, after === "" && "col-span-full")} href={`/docs${before === "index" ? "" : `/${before}`}`}>
                  <span className={pagerLabelClass}>← Previous</span>
                  <strong className="text-[15px]">{docAt(before).title}</strong>
                  <small className="text-[13px]/[1.45] text-muted-foreground">{docAt(before).description}</small>
                </a>
              )}
              {after === "" ? (
                <span />
              ) : (
                <a data-docs-part="pager-card" className={cn(pagerCardClass, "[@media(width>820px)]:text-end", before === "" && "col-span-full")} href={`/docs/${after}`}>
                  <span className={pagerLabelClass}>Next →</span>
                  <strong className="text-[15px]">{docAt(after).title}</strong>
                  <small className="text-[13px]/[1.45] text-muted-foreground">{docAt(after).description}</small>
                </a>
              )}
            </footer>
          </article>
        </main>
        {toc.length > 0 && (
          <aside data-docs-part="toc" className="sticky top-[var(--site-header-height)] h-[calc(100dvh-var(--site-header-height))] overflow-y-auto pt-14 pr-[18px] pb-10 pl-2 [font-size:13px] [@media(width<=1180px)]:hidden" aria-label="On this page">
            <p data-docs-part="toc-title" className="mb-2.5 flex items-center gap-[7px] font-semibold"><List size={15} aria-hidden="true" className="text-muted-foreground" /> On this page</p>
            <nav className="grid gap-[3px]">
              {toc.map((h) => (
                <a key={h.id} href={`#${h.id}`} className={cn("rounded-compact px-2 py-1 text-muted-foreground first:bg-accent first:text-foreground hover:text-foreground", h.depth === 3 && "ml-[13px]")} data-docs-part={h.depth === 3 ? "toc-sub" : undefined}>
                  {h.title}
                </a>
              ))}
            </nav>
          </aside>
        )}
      </div>
    </div>
  );
}

function Sidebar({ slug, collapsed, onCollapse, onOpenEnd }: { slug: string; collapsed: boolean; onCollapse: () => void; onOpenEnd: () => void }) {
  const [open, setOpen] = useState(false);
  const [openSlug, setOpenSlug] = useState(slug);
  if (openSlug !== slug) {
    setOpenSlug(slug);
    setOpen(false);
  }
  const close = () => setOpen(false);
  return (
    <aside
      data-docs-part="sidebar"
      className={cn(
        "group/docs-sidebar sticky top-[var(--site-header-height)] flex h-[calc(100dvh-var(--site-header-height))] flex-col overflow-x-hidden overflow-y-auto border-r border-border bg-background/88 pt-4 pr-3 pb-3 pl-[13px] text-sm [scrollbar-width:thin] [@media(width<=820px)]:relative [@media(width<=820px)]:top-0 [@media(width<=820px)]:h-auto [@media(width<=820px)]:border-r-0 [@media(width<=820px)]:border-b [@media(width<=820px)]:py-0 [@media(width<=820px)]:pt-3.5",
        collapsed
          ? cn("[@media(width>820px)]:pointer-events-none [@media(width>820px)]:invisible [@media(width>820px)]:-translate-x-3.5 [@media(width>820px)]:border-transparent [@media(width>820px)]:px-0 [@media(width>820px)]:opacity-0", collapsedSidebarTransition)
          : expandedSidebarTransition,
        reducedMotionClass,
      )}
      aria-label="Documentation sidebar"
      data-open={open ? "" : undefined}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "opacity") onOpenEnd();
      }}
    >
      <div data-docs-part="sidebar-inner" className="flex min-w-0 grow flex-col [@media(width>820px)]:w-[242px] [@media(820px<width<=1180px)]:w-[215px]">
        <div data-docs-part="sidebar-head" className="mb-2.5 grid gap-[9px] [@media(width<=820px)]:mb-0 [@media(width<=820px)]:pb-3.5">
        <div data-docs-part="sidebar-brandrow" className="flex items-center justify-between gap-2">
          <a href="/docs" data-docs-part="sidebar-brand" className="flex min-h-6 min-w-0 flex-1 items-center gap-2 font-650">
            <BookOpen size={18} /> Documentation
          </a>
          <Button variant="ghost" size="auto" type="button" data-docs-part="sidebar-collapse" className={`${sidebarControlClass} size-[26px] shrink-0 rounded-compact [@media(width<=820px)]:hidden`} id="docs-sidebar-collapse" aria-label="Collapse sidebar" onClick={onCollapse}>
            <PanelLeftClose size={15} aria-hidden="true" />
          </Button>
        </div>
        <SearchDocs />
        <Button variant="ghost" size="auto"
          type="button"
          data-docs-part="nav-toggle"
          className="hidden min-h-10.5 w-full items-center justify-between gap-2.5 rounded-sm border border-border bg-secondary px-3 py-[7px] text-[13px] hover:border-ring/45 focus-visible:border-ring/45 [@media(width<=820px)]:flex"
          aria-expanded={open}
          aria-controls="docs-sidebar-nav"
          onClick={() => setOpen(!open)}
        >
          <span className="flex min-w-0 items-baseline gap-2 text-muted-foreground">
            Browse docs
            <strong className="truncate font-semibold text-foreground">{docAt(slug).title}</strong>
          </span>
          <ChevronDown size={16} aria-hidden="true" className="shrink-0 text-muted-foreground transition-transform duration-150 group-data-[open]/docs-sidebar:rotate-180" />
        </Button>
      </div>
      <nav data-docs-part="sidebar-nav" className={cn("grid gap-1", open ? "[@media(width<=820px)]:max-h-[56dvh] [@media(width<=820px)]:overflow-y-auto [@media(width<=820px)]:pb-2 [@media(width<=820px)]:[scrollbar-width:thin]" : "[@media(width<=820px)]:hidden")} id="docs-sidebar-nav" aria-label="Documentation">
        <a href="/docs" data-docs-part="sidebar-link" className={`${sidebarLinkClass} border border-border bg-secondary font-semibold text-foreground`} aria-current={slug === "index" ? "page" : undefined} onClick={close}>
          <BookOpen size={16} aria-hidden="true" />
          <span className="flex-1">Overview</span>
          <ChevronRight size={14} data-docs-part="sidebar-chevron" className={sidebarChevronClass} aria-hidden="true" />
        </a>
        {sections.map((section) => {
          const Icon = sectionIcons[section as keyof typeof sectionIcons] ?? CircleHelp;
          return (
            <section className="mt-1.5 grid gap-0.5" key={section}>
              <h2 data-docs-part="sidebar-section" className="mb-0.5 flex min-h-[26px] items-center gap-[7px] rounded-control bg-secondary px-2 font-mono text-xs font-650 tracking-table-heading text-muted-foreground uppercase">
                <Icon size={15} aria-hidden="true" className="text-ring" /> {section}
              </h2>
              {docsIn(section).map((d) => (
                <a
                  key={d.slug}
                  href={`/docs/${d.slug}`}
                  data-docs-part="sidebar-link"
                  className={sidebarLinkClass}
                  aria-current={d.slug === slug ? "page" : undefined}
                  onClick={close}
                >
                  <span className="flex-1">{d.title}</span>
                  <ChevronRight size={14} data-docs-part="sidebar-chevron" className={sidebarChevronClass} aria-hidden="true" />
                </a>
              ))}
            </section>
          );
        })}
      </nav>
        <footer data-docs-part="sidebar-footer" className={cn("mt-auto grid gap-2.5 pt-2.5", open ? "[@media(width<=820px)]:pb-3.5" : "[@media(width<=820px)]:hidden")}>
          <nav aria-label="Sonnely links" className="flex flex-wrap gap-x-[11px] gap-y-[7px] text-xs text-muted-foreground">
            <a className={footerLinkClass} href="/">
              Sonnely <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a className={footerLinkClass} href="/console/chat">
              Console <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a className={footerLinkClass} href="/status">
              Status <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </nav>
          <MotionSwitch icon />
        </footer>
      </div>
    </aside>
  );
}

function SearchDocs() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => searchDocs(query).results.slice(0, 8), [query]);
  const showResults = open && query.trim() !== "";
  return (
    <div
      data-docs-part="search"
      className="relative flex items-center text-muted-foreground"
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !showResults) return;
        event.preventDefault();
        inputRef.current?.focus({ preventScroll: true });
        setOpen(false);
      }}
    >
      <SearchField
        ref={inputRef}
        inputClassName="min-h-[34px] bg-popover pe-8 text-[13px]"
        id="docs-search-input"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || !showResults || results.length === 0) return;
          event.preventDefault();
          document.getElementById("docs-search-results")?.querySelector("a")?.focus();
        }}
        placeholder="Search"
        aria-label="Search documentation"
        aria-controls={showResults ? "docs-search-results" : undefined}
      />
      {query !== "" && (
        <Button variant="ghost" size="auto" type="button" data-docs-part="search-clear" className="absolute top-1/2 right-1.25 grid size-6 -translate-y-1/2 place-items-center rounded-compact p-0 text-[17px]/none text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground" aria-label="Clear search" onClick={() => setQuery("")}>
          ×
        </Button>
      )}
      {showResults && (
        <div data-docs-part="search-results" className="absolute top-[calc(100%+7px)] left-0 z-40 max-h-[330px] w-[min(360px,74vw)] overflow-auto rounded-sm border border-border bg-popover shadow-lg" id="docs-search-results" role="region" aria-label="Documentation search results">
          {results.length === 0 && <p data-docs-part="search-empty" className="p-3 text-[13px] text-muted-foreground">No results for “{query}”.</p>}
          {results.map((r) => (
            <a key={r.id} href={r.url} className="grid gap-0.75 px-3 py-2.5 text-[13px] hover:bg-accent focus-visible:bg-accent" onClick={() => setOpen(false)}>
              <strong>{r.type === "page" ? r.content.split(" — ")[0] : docTitle(r.url)}</strong>
              <span className="line-clamp-2 text-muted-foreground">{r.content}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

function docTitle(url: string): string {
  const slug = url === "/docs" ? "index" : url.replace("/docs/", "");
  return docAt(slug).title || url;
}
