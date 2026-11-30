// spec/app/site/index.md, "Story: Check the service status"
import { cn } from "@repo/ui";
import { NotFound } from "./notfound.tsx";
import { ArrowLeft, ArrowUpRight, ChevronDown, List } from "lucide-react";
import { articles, categoryIcons, readingMinutes } from "./journal.ts";
import { ProductIcon } from "./icons.tsx";
import { JournalMeta } from "./journal-index.tsx";
import { siteContainer, textLink } from "./ui.ts";

const metaLabel = "font-mono text-[11px] font-550 tracking-eyebrow-wide uppercase";
const tocLink = "rounded-compact text-muted-foreground no-underline hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground";
const paragraph = "my-3 text-foreground/90 text-pretty";

function sectionId(heading: string) {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function PostPage({ slug }: { slug: string }) {
  const article = articles.find((item) => item.slug === slug);
  if (!article) return <NotFound />;
  const related = articles
    .filter((entry) => entry.slug !== article.slug)
    .sort(
      (a, b) => Number(b.category === article.category) - Number(a.category === article.category),
    )
    .slice(0, 2);
  const sections = article.body.flatMap((item) =>
    typeof item === "string" ? [] : ([[sectionId(item.heading), item.heading]] as const),
  );
  return (
    <article className={cn(siteContainer, "p-[clamp(24px,3.5vw,48px)_0_clamp(64px,8vw,110px)]")} data-journal-part="post">
      <nav className="mx-auto mb-4.5 w-[min(880px,100%)]" data-journal-part="return" aria-label="Journal navigation">
        <a className={cn(textLink, "text-muted-foreground hover:text-ring")} data-journal-part="return-link" href="/blog"><ArrowLeft size={14} aria-hidden="true" /> Journal</a>
      </nav>
      <header className="mx-auto mb-[clamp(26px,3.6vw,44px)] grid w-[min(880px,100%)] justify-items-start gap-3.5 rounded-xl border border-border bg-linear-145 from-accent/54 to-card to-52% p-[clamp(24px,3.5vw,42px)] shadow-edge-highlight" data-journal-part="post-hero">
        <span className={cn(metaLabel, "inline-flex items-center gap-1.75 text-muted-foreground")} data-journal-part="meta">
          <span className="inline-grid size-6.5 place-items-center rounded-control bg-accent text-ring" data-journal-part="chip" aria-hidden="true">
            <ProductIcon name={categoryIcons[article.category] ?? "Box"} size={15} />
          </span>
          {article.category} · {readingMinutes(article)} min read
        </span>
        <h1 className="max-w-[18ch] text-[clamp(34px,4.7vw,56px)] leading-[1.04] font-660 tracking-display-heading text-balance">{article.title}</h1>
        <p className="max-w-[64ch] text-[clamp(15px,1.4vw,18px)] leading-[1.55] text-muted-foreground">{article.summary}</p>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,620px)_minmax(0,1fr)] items-start gap-x-[clamp(24px,3vw,48px)] [@media(width<=1100px)]:grid-cols-[minmax(0,620px)] [@media(width<=1100px)]:justify-center" data-journal-part="post-layout">
        <div className="col-start-2 min-w-0 text-[15px] leading-[1.68] [@media(width<=1100px)]:col-start-1" data-journal-part="prose">
          {sections.length > 1 && (
            <details className="group mb-5.5 hidden rounded-sm border border-border bg-card/88 shadow-edge-highlight [@media(width<=1100px)]:block" data-journal-part="minitoc">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3.5 py-2 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">
                <List className="text-ring" size={15} aria-hidden="true" /> On this page
                <span className="ml-auto text-muted-foreground text-[12px] font-medium" data-journal-part="minitoc-count">{sections.length} sections</span>
                <ChevronDown className="text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" size={14} aria-hidden="true" />
              </summary>
              <nav aria-label="On this page" className="grid gap-0.5 border-t border-border px-2 pt-1 pb-2.5">
                {sections.map(([id, heading]) => (
                  <a className={cn(tocLink, "px-2 py-1.5 text-[13.5px]")} key={id} href={"#" + id}>{heading}</a>
                ))}
              </nav>
            </details>
          )}
          {article.body.map((item) =>
            typeof item === "string" ? (
              <p className={paragraph} key={item}>{item}</p>
            ) : (
              <section key={item.heading}>
                <h2 className="mt-8.5 mb-3 scroll-mt-26.25 text-[clamp(24px,2.5vw,31px)] leading-[1.15] font-650 tracking-section-heading" id={sectionId(item.heading)}>{item.heading}</h2>
                {item.paragraphs.map((text) => (
                  <p className={paragraph} key={text}>{text}</p>
                ))}
              </section>
            ),
          )}
          {article.related && (
            <a className={cn("inline-flex items-center gap-2.5 mt-6", "min-h-11 [padding:7px_13px] border border-border rounded-sm bg-card text-foreground text-[14px] font-semibold no-underline [&_svg]:text-ring [&:is(:hover,:focus-visible)]:bg-accent [&:is(:hover,:focus-visible)]:text-ring")} data-journal-part="reflink" href={article.related[0]}>
              {article.related[1]} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          )}
          <footer className="mt-[clamp(34px,4.5vw,52px)] grid gap-3.5" data-journal-part="more">
            <span className={cn(metaLabel, "text-muted-foreground")} data-journal-part="more-label">More from the journal</span>
            <div className="grid grid-cols-2 gap-3 [@media(width<=640px)]:grid-cols-1" data-journal-part="more-grid">
              {related.map((entry) => (
                <a className="grid min-h-24 content-start gap-1.75 rounded-lg border border-border bg-card p-4 text-foreground no-underline hover:border-ring/50 hover:bg-secondary focus-visible:border-ring/50 focus-visible:bg-secondary" data-journal-part="card" href={"/blog/" + entry.slug} key={entry.slug}>
                  <JournalMeta category={entry.category} minutes={readingMinutes(entry)} />
                  <strong className="text-[16.5px] leading-[1.25] font-650 tracking-numeric-value">{entry.title}</strong>
                  <small className="line-clamp-2 text-[13px] leading-[1.45] text-muted-foreground">{entry.summary}</small>
                </a>
              ))}
            </div>
          </footer>
        </div>
        {sections.length > 0 && (
          <aside className="sticky top-[calc(var(--site-header-height)+24px)] col-start-3 max-w-50 text-[13px] [@media(width<=1100px)]:hidden" data-journal-part="toc" aria-label="On this page">
            <p className={cn(metaLabel, "mb-2.5 text-foreground")} data-journal-part="toc-title">On this page</p>
            <nav className="grid gap-0.75">
              {sections.map(([id, heading]) => (
                <a className={cn(tocLink, "px-2 py-1 leading-[1.4]")} key={id} href={"#" + id}>{heading}</a>
              ))}
            </nav>
          </aside>
        )}
      </div>
    </article>
  );
}
