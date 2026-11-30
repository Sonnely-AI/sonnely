// spec/app/site/index.md, "Story: Check the service status"
import { Button, cn } from "@repo/ui";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { SearchField } from "../../search.tsx";
import { articles, categoryIcons, readingMinutes, type Article } from "./journal.ts";
import { ProductIcon } from "./icons.tsx";
import { eyebrow, siteContainer, siteReveal } from "./ui.ts";

const topics = ["All", ...new Set(articles.map((article) => article.category))];
const articleNumber = "font-mono text-xs font-550 tracking-eyebrow text-muted-foreground tabular-nums";
const featureCard = [
  "group grid gap-3.25 rounded-xl border border-border p-[clamp(24px,3.5vw,42px)] text-foreground no-underline",
  "bg-linear-145 from-accent/54 to-card to-52% shadow-edge-highlight",
  "hover:border-ring/50 focus-visible:border-ring/50",
].join(" ");
const articleRow = [
  "group grid grid-cols-[34px_minmax(0,1fr)_auto] items-start gap-x-[clamp(12px,2vw,22px)] gap-y-2.5 -mx-3 rounded-sm px-3 py-4.75 text-foreground no-underline",
  "[@media(width<=640px)]:grid-cols-[26px_minmax(0,1fr)_auto] [@media(width<=640px)]:gap-x-3 [@media(width<=640px)]:gap-y-2",
  "[&:is(:hover,:focus-visible)]:bg-accent/55",
].join(" ");

export function JournalMeta({ category, minutes }: { category: Article["category"]; minutes: number }) {
  return (
    <span className="inline-flex items-center gap-1.75 font-mono text-[11px] font-550 tracking-eyebrow-wide text-muted-foreground uppercase [&_svg]:text-ring" data-journal-part="meta">
      <ProductIcon name={categoryIcons[category] ?? "Box"} size={13} aria-hidden="true" />
      {category} · {minutes} min read
    </span>
  );
}

export function JournalIndex() {
  const [topic, setTopic] = useState("All");
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const entries = articles.filter(
    (article) =>
      (topic === "All" || article.category === topic) &&
      (article.title + " " + article.summary + " " + article.category)
        .toLowerCase()
        .includes(term),
  );
  const featured = topic === "All" && !term ? entries[0] : undefined;
  const indexed = entries.filter((entry) => entry !== featured);
  return (
    <section className="grid gap-[clamp(18px,2.4vw,28px)]" data-journal-part="index" id="journal-articles" aria-label="Journal articles">
      <div className="flex flex-wrap items-center justify-between gap-3 [&>label]:m-0 [&>label]:flex-[0_1_320px] [@media(width<=640px)]:flex-col [@media(width<=640px)]:items-stretch [@media(width<=640px)]:[&>label]:basis-auto" data-journal-part="tools">
        <div className="inline-flex flex-wrap gap-0.75 rounded-control border border-border bg-card p-0.75" data-journal-part="topics" role="group" aria-label="Filter by topic">
          {topics.map((item) => (
            <Button variant="ghost" size="auto" className="rounded-compact px-2.25 py-1.5 text-xs leading-[1.45] text-muted-foreground aria-pressed:bg-secondary aria-pressed:font-semibold aria-pressed:text-foreground"
              key={item}
              type="button"
              aria-pressed={item === topic}
              onClick={() => setTopic(item)}
            >
              {item}
            </Button>
          ))}
        </div>
        <SearchField
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search articles"
          aria-label="Search the journal"
        />
      </div>
      {featured && (
        <a className={cn(featureCard, siteReveal)} data-journal-part="feature" href={"/blog/" + featured.slug} data-reveal="fade">
          <span className="flex items-center justify-between gap-3" data-journal-part="feature-top">
            <JournalMeta category={featured.category} minutes={readingMinutes(featured)} />
            <span className={articleNumber} data-journal-part="number" aria-hidden="true">01</span>
          </span>
          <h2 className="max-w-[22ch] text-[clamp(26px,3.4vw,44px)] leading-[1.08] font-660 tracking-page-heading text-balance group-hover:text-ring group-focus-visible:text-ring">{featured.title}</h2>
          <p className="max-w-[62ch] text-[clamp(14px,1.3vw,16px)] leading-[1.6] text-muted-foreground">{featured.summary}</p>
          <span className="mt-1 inline-flex min-h-6 items-center gap-1.75 text-[13px] font-560 text-ring" data-journal-part="read">
            Read article <ArrowUpRight className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-focus-visible:translate-x-0.5 group-focus-visible:-translate-y-0.5" size={15} aria-hidden="true" />
          </span>
        </a>
      )}
      {entries.length ? (
        <ul className="m-0 grid list-none border-t border-border p-0" data-journal-part="list" role="list">
          {indexed.map((item, index) => (
            <li className="border-border not-first:border-t" key={item.slug}>
              <a className={cn(articleRow, siteReveal)} href={"/blog/" + item.slug} data-reveal="rise">
                <span className={cn(articleNumber, "pt-1 group-hover:text-ring group-focus-visible:text-ring")} data-journal-part="number" aria-hidden="true">
                  {String(index + (featured ? 2 : 1)).padStart(2, "0")}
                </span>
                <span className="grid min-w-0 gap-1.5" data-journal-part="row-main">
                  <JournalMeta category={item.category} minutes={readingMinutes(item)} />
                  <h3 className="text-[clamp(18px,2vw,24px)] leading-[1.2] font-660 tracking-card-heading group-hover:text-ring group-focus-visible:text-ring">{item.title}</h3>
                  <p className="max-w-[68ch] text-sm leading-[1.55] text-muted-foreground">{item.summary}</p>
                </span>
                <ArrowUpRight className="self-center text-muted-foreground [transition:translate_160ms_var(--ease-standard)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ring group-focus-visible:translate-x-0.5 group-focus-visible:-translate-y-0.5 group-focus-visible:text-ring" size={17} data-journal-part="row-arrow" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-border bg-card p-6.5 text-center text-sm text-muted-foreground" data-journal-part="empty" role="status">No articles match this search.</p>
      )}
    </section>
  );
}

export function JournalPage() {
  return (
    <div className={cn(siteContainer, "p-[clamp(30px,4.5vw,62px)_0_clamp(64px,8vw,110px)]")} data-journal-part="page">
      <header className="mb-[clamp(30px,4vw,52px)]" data-journal-part="hero">
        <span className={cn(eyebrow, "mb-3.5 text-ring")} data-journal-part="eyebrow">Journal</span>
        <h1 className="max-w-[16ch] text-[clamp(38px,5vw,62px)] leading-[1.04] font-660 tracking-display-heading text-balance">Field notes, written plainly.</h1>
        <p className="mt-4 max-w-[58ch] text-[clamp(15px,1.4vw,18px)] leading-[1.6] text-muted-foreground">Notes on how requests run, how you’re billed and what to check when something breaks.</p>
      </header>
      <JournalIndex />
    </div>
  );
}
