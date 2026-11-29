// spec/app/docs/index.md, "Story: Read the documentation"
import {
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Copy,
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
import { Blocks } from "./blocks.tsx";

const sectionIcons = {
  "Get started": Rocket,
  Inference: Fingerprint,
  Support: CircleHelp,
} as const;

const sidebarKey = "sonnely.docs.sidebar";

function readSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(sidebarKey) === "collapsed";
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(next: boolean) {
  try {
    localStorage.setItem(sidebarKey, next ? "collapsed" : "expanded");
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
    <div className="theme-root site" data-docs-part="shell" data-theme={theme} data-motion={motion ? "on" : "off"} data-collapsed={collapsed ? "" : undefined}>
      <a href="#docs-page" data-docs-part="skip-link">
        Skip to documentation
      </a>
      <div data-docs-part="backdrop" data-motion={motion ? "on" : "off"} aria-hidden="true">
        <div data-docs-part="scene" />
        <AmbientVisualizer motion={motion} theme={theme} />
      </div>
      <SiteHeader current={slug === "index" ? "/docs" : `/docs/${slug}`} />
      <div data-docs-part="sidebar-pill" role="group" aria-label="Sidebar actions">
        <button type="button" aria-label="Open sidebar" onClick={() => reopen("docs-sidebar-collapse")}>
          <PanelLeftOpen size={15} aria-hidden="true" />
        </button>
        <button type="button" aria-label="Search documentation" onClick={() => reopen("docs-search-input")}>
          <Search size={15} aria-hidden="true" />
        </button>
      </div>
      <div data-docs-part="layout">
        <Sidebar slug={slug} onCollapse={() => setCollapsed(true)} onOpenEnd={focusOpened} />
        <main id="docs-page" data-docs-part="main" tabIndex={-1}>
          <article data-docs-part="article">
            <header data-docs-part="article-header" data-docs-page={kind}>
              <h1>{doc.title}</h1>
              <p data-docs-part="article-description">{doc.description}</p>
              <div data-docs-part="page-actions">
                <CopyMarkdown slug={slug} />
                <a data-docs-part="page-action" href={markdownUrl(slug)}>
                  View Markdown
                </a>
              </div>
            </header>
            {toc.length > 1 && (
              <details data-docs-part="minitoc">
                <summary>
                  <List size={15} aria-hidden="true" /> On this page
                  <span data-docs-part="minitoc-count">{toc.length} sections</span>
                </summary>
                <nav aria-label="On this page">
                  {toc.map((h) => (
                    <a key={h.id} href={`#${h.id}`} data-docs-part={h.depth === 3 ? "toc-sub" : undefined}>
                      {h.title}
                    </a>
                  ))}
                </nav>
              </details>
            )}
            <div data-docs-part={kind === "guide" ? "guide" : undefined}>
              <Blocks blocks={blocks} />
            </div>
            <footer data-docs-part="prev-next" data-single={before === "" || after === "" ? "" : undefined}>
              {before === "" ? (
                <span />
              ) : (
                <a data-docs-part="pager-card" href={`/docs${before === "index" ? "" : `/${before}`}`}>
                  <span data-docs-part="pager-label">← Previous</span>
                  <strong>{docAt(before).title}</strong>
                  <small>{docAt(before).description}</small>
                </a>
              )}
              {after === "" ? (
                <span />
              ) : (
                <a data-docs-part="pager-card" data-direction="next" href={`/docs/${after}`}>
                  <span data-docs-part="pager-label">Next →</span>
                  <strong>{docAt(after).title}</strong>
                  <small>{docAt(after).description}</small>
                </a>
              )}
            </footer>
          </article>
        </main>
        {toc.length > 0 && (
          <aside data-docs-part="toc" aria-label="On this page">
            <p data-docs-part="toc-title">On this page</p>
            <nav>
              {toc.map((h) => (
                <a key={h.id} href={`#${h.id}`} data-docs-part={h.depth === 3 ? "toc-sub" : undefined}>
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

function Sidebar({ slug, onCollapse, onOpenEnd }: { slug: string; onCollapse: () => void; onOpenEnd: () => void }) {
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
      aria-label="Documentation sidebar"
      data-open={open ? "" : undefined}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "opacity") onOpenEnd();
      }}
    >
      <div data-docs-part="sidebar-inner">
        <div data-docs-part="sidebar-head">
        <div data-docs-part="sidebar-brandrow">
          <a href="/docs" data-docs-part="sidebar-brand">
            <BookOpen size={18} /> Documentation
          </a>
          <button type="button" data-docs-part="sidebar-collapse" id="docs-sidebar-collapse" aria-label="Collapse sidebar" onClick={onCollapse}>
            <PanelLeftClose size={15} aria-hidden="true" />
          </button>
        </div>
        <SearchDocs />
        <button
          type="button"
          data-docs-part="nav-toggle"
          aria-expanded={open}
          aria-controls="docs-sidebar-nav"
          onClick={() => setOpen(!open)}
        >
          <span data-docs-part="nav-toggle-label">
            Browse docs
            <strong>{docAt(slug).title}</strong>
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      <nav data-docs-part="sidebar-nav" id="docs-sidebar-nav" aria-label="Documentation">
        <a href="/docs" data-docs-part="sidebar-link" data-overview="" aria-current={slug === "index" ? "page" : undefined} onClick={close}>
          <BookOpen size={16} aria-hidden="true" />
          <span>Overview</span>
          <ChevronRight size={14} data-docs-part="sidebar-chevron" aria-hidden="true" />
        </a>
        {sections.map((section) => {
          const Icon = sectionIcons[section as keyof typeof sectionIcons] ?? CircleHelp;
          return (
            <section key={section}>
              <h2 data-docs-part="sidebar-section">
                <Icon size={15} aria-hidden="true" /> {section}
              </h2>
              {docsIn(section).map((d) => (
                <a
                  key={d.slug}
                  href={`/docs/${d.slug}`}
                  data-docs-part="sidebar-link"
                  aria-current={d.slug === slug ? "page" : undefined}
                  onClick={close}
                >
                  <span>{d.title}</span>
                  <ChevronRight size={14} data-docs-part="sidebar-chevron" aria-hidden="true" />
                </a>
              ))}
            </section>
          );
        })}
      </nav>
        <footer data-docs-part="sidebar-footer">
          <nav aria-label="Sonnely links">
            <a href="/">
              Sonnely <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href="/console/chat">
              Console <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <a href="/status">
              Status <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </nav>
          <MotionSwitch icon />
        </footer>
      </div>
    </aside>
  );
}

function CopyMarkdown({ slug }: { slug: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(pageMarkdown(slug));
    setCopied(true);
  };
  return (
    <button
      type="button"
      data-docs-part="page-action"
      onClick={() => void copy()}
      onBlur={() => setCopied(false)}
      onPointerLeave={() => setCopied(false)}
    >
      <Copy size={14} /> {copied ? "Copied" : "Copy Markdown"}
    </button>
  );
}

function SearchDocs() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => searchDocs(query).results.slice(0, 8), [query]);
  return (
    <div
      data-docs-part="search"
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <SearchField
        id="docs-search-input"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || results.length === 0) return;
          event.preventDefault();
          document.getElementById("docs-search-results")?.querySelector("a")?.focus();
        }}
        placeholder="Search"
        aria-label="Search documentation"
        aria-controls="docs-search-results"
        aria-expanded={open && query.trim() !== ""}
      />
      {query !== "" && (
        <button type="button" data-docs-part="search-clear" aria-label="Clear search" onClick={() => setQuery("")}>
          ×
        </button>
      )}
      {open && query.trim() !== "" && (
        <div data-docs-part="search-results" id="docs-search-results" role="listbox" aria-label="Documentation search results">
          {results.length === 0 && <p data-docs-part="search-empty">No results for “{query}”.</p>}
          {results.map((r) => (
            <a key={r.id} href={r.url} role="option" aria-selected="false" onClick={() => setOpen(false)}>
              <strong>{r.type === "page" ? r.content.split(" — ")[0] : docTitle(r.url)}</strong>
              <span>{r.content}</span>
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
