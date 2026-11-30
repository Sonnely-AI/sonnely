// spec/app/site/index.md, "Story: Check the service status"
import { NotFound } from "./notfound.tsx";
import { ArrowLeft, ArrowUpRight, List } from "lucide-react";
import { articles, categoryIcons, readingMinutes } from "./journal.ts";
import { ProductIcon } from "./icons.tsx";
import { JournalMeta } from "./journal-index.tsx";
import { siteContainer, textLink } from "./ui.ts";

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
    <article className={siteContainer} data-journal-part="post">
      <nav className="mx-auto" data-journal-part="return" aria-label="Journal navigation">
        <a className={textLink} data-journal-part="return-link" href="/blog"><ArrowLeft size={14} aria-hidden="true" /> Journal</a>
      </nav>
      <header className="grid gap-3.5 justify-items-start mx-auto" data-journal-part="post-hero">
        <span className="inline-flex items-center" data-journal-part="meta">
          <span className="inline-grid place-items-center" data-journal-part="chip" aria-hidden="true">
            <ProductIcon name={categoryIcons[article.category] ?? "Box"} size={15} />
          </span>
          {article.category} · {readingMinutes(article)} min read
        </span>
        <h1>{article.title}</h1>
        <p>{article.summary}</p>
      </header>
      <div className="grid items-start" data-journal-part="post-layout">
        <div className="min-w-0" data-journal-part="prose">
          {sections.length > 1 && (
            <details className="hidden" data-journal-part="minitoc">
              <summary>
                <List size={15} aria-hidden="true" /> On this page
                <span data-journal-part="minitoc-count">{sections.length} sections</span>
              </summary>
              <nav aria-label="On this page">
                {sections.map(([id, heading]) => (
                  <a key={id} href={"#" + id}>{heading}</a>
                ))}
              </nav>
            </details>
          )}
          {article.body.map((item) =>
            typeof item === "string" ? (
              <p key={item}>{item}</p>
            ) : (
              <section key={item.heading}>
                <h2 id={sectionId(item.heading)}>{item.heading}</h2>
                {item.paragraphs.map((text) => (
                  <p key={text}>{text}</p>
                ))}
              </section>
            ),
          )}
          {article.related && (
            <a className="inline-flex items-center gap-2.5 mt-6" data-journal-part="reflink" href={article.related[0]}>
              {article.related[1]} <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          )}
          <footer className="grid gap-3.5" data-journal-part="more">
            <span data-journal-part="more-label">More from the journal</span>
            <div className="grid grid-cols-2 gap-3" data-journal-part="more-grid">
              {related.map((entry) => (
                <a className="grid content-start p-4" data-journal-part="card" href={"/blog/" + entry.slug} key={entry.slug}>
                  <JournalMeta article={entry} />
                  <strong>{entry.title}</strong>
                  <small>{entry.summary}</small>
                </a>
              ))}
            </div>
          </footer>
        </div>
        {sections.length > 0 && (
          <aside className="sticky" data-journal-part="toc" aria-label="On this page">
            <p data-journal-part="toc-title">On this page</p>
            <nav>
              {sections.map(([id, heading]) => (
                <a key={id} href={"#" + id}>{heading}</a>
              ))}
            </nav>
          </aside>
        )}
      </div>
    </article>
  );
}
