// spec/app/site/index.md, "Story: Check the service status"
import { Button } from "@repo/ui";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { SearchField } from "../../search.tsx";
import { articles, categoryIcons, readingMinutes, type Article } from "./journal.ts";
import { ProductIcon } from "./icons.tsx";
import "./journal.css";
import { siteContainer } from "./ui.ts";

const topics = ["All", ...new Set(articles.map((article) => article.category))];

export function JournalMeta({ article }: { article: Article }) {
  return (
    <span className="inline-flex items-center" data-journal-part="meta">
      <ProductIcon name={categoryIcons[article.category] ?? "Box"} size={13} aria-hidden="true" />
      {article.category} · {readingMinutes(article)} min read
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
    <section className="grid" data-journal-part="index" id="journal-articles" aria-label="Journal articles">
      <div className="flex flex-wrap items-center justify-between gap-3" data-journal-part="tools">
        <div data-journal-part="topics" role="group" aria-label="Filter by topic">
          {topics.map((item) => (
            <Button variant="ghost" size="auto"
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
        <a className="grid" data-journal-part="feature" href={"/blog/" + featured.slug} data-reveal="fade">
          <span className="flex items-center justify-between gap-3" data-journal-part="feature-top">
            <JournalMeta article={featured} />
            <span data-journal-part="number" aria-hidden="true">01</span>
          </span>
          <h2>{featured.title}</h2>
          <p>{featured.summary}</p>
          <span className="inline-flex items-center mt-1" data-journal-part="read">
            Read article <ArrowUpRight size={15} aria-hidden="true" />
          </span>
        </a>
      )}
      {entries.length ? (
        <ul className="grid p-0" data-journal-part="list" role="list">
          {indexed.map((item, index) => (
            <li key={item.slug}>
              <a href={"/blog/" + item.slug} data-reveal="rise">
                <span data-journal-part="number" aria-hidden="true">
                  {String(index + (featured ? 2 : 1)).padStart(2, "0")}
                </span>
                <span className="grid gap-1.5 min-w-0" data-journal-part="row-main">
                  <JournalMeta article={item} />
                  <h3>{item.title}</h3>
                  <p>{item.summary}</p>
                </span>
                <ArrowUpRight className="self-center" size={17} data-journal-part="row-arrow" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p data-journal-part="empty" role="status">No articles match this search.</p>
      )}
    </section>
  );
}

export function JournalPage() {
  return (
    <div className={siteContainer} data-journal-part="page">
      <header data-journal-part="hero">
        <span data-journal-part="eyebrow">Journal</span>
        <h1>Field notes, written plainly.</h1>
        <p>Notes on how requests run, how you’re billed and what to check when something breaks.</p>
      </header>
      <JournalIndex />
    </div>
  );
}
