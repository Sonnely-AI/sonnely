// spec/app/docs/index.md, "Story: Read the documentation"; spec/app/docs/index.md, "Story: Serve the documentation as markdown"
import { Option, Schema } from "effect";
import { apiEndpoints, bodyAt, docAt, docs, docsIn, isDoc, sections } from "../gen/app__docs.ts";

export const apiOrigin = "https://sonnely.com";
export const apiBasePath = "/api/sonnely/v1";

export const decode = (line: string): string => line.replaceAll("§", "\\").replaceAll("‖", '"');

export const bodyLines = (slug: string): string[] => bodyAt(slug).map(decode);

export type Block =
  | { kind: "md"; lines: string[] }
  | { kind: "box"; box: string; label?: string; children: Block[] }
  | { kind: "card"; icon: string; title: string; href: string; description: string; primary: boolean }
  | { kind: "group"; icon: string; id: string; title: string; children: Block[] }
  | { kind: "link"; id: string; href: string; title: string }
  | { kind: "steps"; children: Block[] }
  | { kind: "step"; children: Block[] }
  | { kind: "tabs"; children: Block[] }
  | { kind: "tab"; label: string; children: Block[] }
  | { kind: "apiref" };

const DIRECTIVE = /^@([a-z]+)(?:\s+(\{.*\}))?\s*$/;
const decodeFields = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Struct({
  icon: Schema.optional(Schema.String),
  id: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  href: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
  primary: Schema.optional(Schema.Boolean),
  kind: Schema.optional(Schema.String),
  label: Schema.optional(Schema.String),
})));

export function parseBlocks(lines: string[]): Block[] {
  const root: Block[] = [];
  const stack: Block[][] = [root];
  for (const line of lines) {
    const blocks = stack[stack.length - 1];
    const emit = () => {
      const last = blocks.at(-1);
      if (last?.kind === "md") last.lines.push(line);
      else blocks.push({ kind: "md", lines: [line] });
    };
    const directive = DIRECTIVE.exec(line);
    if (!directive) {
      emit();
      continue;
    }
    const kind = directive[1];
    const data = Option.getOrUndefined(decodeFields(directive[2] ?? "{}"));
    if (!data) {
      emit();
      continue;
    }
    const children: Block[] = [];
    switch (kind) {
      case "end":
        if (stack.length > 1) stack.pop();
        else emit();
        continue;
      case "card":
        blocks.push({
          kind, icon: data.icon ?? "", title: data.title ?? "", href: data.href ?? "",
          description: data.description ?? "", primary: data.primary === true,
        });
        continue;
      case "link":
        blocks.push({ kind, id: data.id ?? "", href: data.href ?? "", title: data.title ?? "" });
        continue;
      case "apiref":
        blocks.push({ kind });
        continue;
      case "box":
        blocks.push({ kind, box: data.kind ?? "", label: data.label, children });
        break;
      case "group":
        blocks.push({ kind, icon: data.icon ?? "", id: data.id ?? "", title: data.title ?? "", children });
        break;
      case "tab":
        blocks.push({ kind, label: data.label ?? "", children });
        break;
      case "steps":
      case "step":
      case "tabs":
        blocks.push({ kind, children });
        break;
      default:
        emit();
        continue;
    }
    stack.push(children);
  }
  return root;
}

function* markdownOfBlocks(blocks: Block[]): Generator<string> {
  for (const block of blocks) {
    switch (block.kind) {
      case "md":
        yield* block.lines;
        break;
      case "card":
        yield `- [**${block.title}**](${block.href})${block.description ? ` — ${block.description}` : ""}`;
        break;
      case "group":
        yield "";
        yield `### ${block.title}`;
        yield "";
        yield* markdownOfBlocks(block.children);
        break;
      case "link":
        yield `- [${block.title}](${block.href})`;
        break;
      case "tab":
        yield "";
        yield `**${block.label}**`;
        yield "";
        yield* markdownOfBlocks(block.children);
        break;
      case "apiref":
        yield "";
        yield `**Base URL:** \`${apiOrigin + apiBasePath}\``;
        yield "";
        yield "| Method | Path | Description |";
        yield "| --- | --- | --- |";
        for (const e of apiEndpoints) yield `| \`${e.method}\` | \`${e.path}\` | ${e.description} |`;
        yield "";
        break;
      default:
        yield* markdownOfBlocks(block.children);
    }
  }
}

export function markdownOf(slug: string): string[] {
  const out = [...markdownOfBlocks(parseBlocks(bodyLines(slug)))];
  while (out.length > 0 && out[0] === "") out.shift();
  while (out.length > 0 && out[out.length - 1] === "") out.pop();
  return out;
}

export function pageMarkdown(slug: string): string {
  const doc = docAt(slug);
  return `# ${doc.title}\n\n${markdownOf(slug).join("\n")}`;
}

export function markdownUrl(slug: string): string {
  return slug === "index" ? "/llms.mdx/docs/content.md" : `/llms.mdx/docs/${slug}/content.md`;
}

export function llmsIndex(origin = apiOrigin): string {
  const lines = docs.map((d) => `- [${d.title}](${origin}${markdownUrl(d.slug)}): ${d.description}`);
  return ["# Sonnely documentation", "", ...lines, ""].join("\n");
}

export function llmsFull(): string {
  return docs.map((d) => `# ${d.title}\n\n${markdownOf(d.slug).join("\n")}`).join("\n\n---\n\n");
}

export interface SearchResult {
  id: string;
  url: string;
  type: "page" | "text";
  content: string;
  slug: string;
  sectionId: string | null;
}

function inlineMarkdownText(text: string, stripTags = true): string {
  const plaintext = text
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(^|\W)\*([^*\n]+)\*(?=\W|$)/g, "$1$2")
    .replace(/(^|\W)_([^_\n]+)_(?=\W|$)/g, "$1$2")
    .replace(/~~(.*?)~~/g, "$1");
  return (stripTags ? plaintext.replace(/<[^>]+>/g, "") : plaintext)
    .replace(/\s+/g, " ")
    .trim();
}

function tableMarkdownText(line: string): string | undefined {
  if (!line.startsWith("|") || !line.endsWith("|")) return undefined;
  const cells = line.slice(1, -1).split("|").map((cell) => inlineMarkdownText(cell));
  if (cells.every((cell) => /^:?-{3,}:?$/.test(cell.replaceAll(" ", "")))) return "";
  return cells.filter((cell) => cell !== "").join(" — ");
}

function markdownLineText(line: string, inFence = false): string {
  const trimmed = line.trim();
  if (trimmed === "" || /^(```+|~~~+)/.test(trimmed)) return "";
  const table = tableMarkdownText(trimmed);
  if (table !== undefined) return table;
  return inlineMarkdownText(
    trimmed
      .replace(/^#{1,6}\s+/, "")
      .replace(/^>\s?/, "")
      .replace(/^[-+*]\s+/, "")
      .replace(/^\d+\.\s+/, ""),
    !inFence,
  );
}

type SearchHit = { content: string; sectionId: string | null };

function scanSearchHit(lines: string[], needle: string, validSections: ReadonlySet<string>): SearchHit | undefined {
  let fence = "";
  let sectionId: string | null = null;
  for (const line of lines) {
    const trimmed = line.trim();
    const marker = /^(```+|~~~+)/.exec(trimmed)?.[1];
    if (marker !== undefined) {
      if (fence === "") fence = marker[0];
      else if (marker.startsWith(fence)) fence = "";
      continue;
    }
    if (fence === "") {
      const heading = /^(#{2,3})\s+(.+)$/.exec(trimmed);
      if (heading) {
        const id = slugify(inlineMarkdownText(heading[2]));
        if (validSections.has(id)) sectionId = id;
      }
    }
    const content = markdownLineText(line, fence !== "");
    if (content.toLowerCase().includes(needle)) return { content, sectionId };
  }
}

export function searchDocs(query: string): { success: boolean; results: SearchResult[] } {
  const needle = query.trim().toLowerCase();
  if (needle === "") return { success: true, results: [] };
  const results: SearchResult[] = [];
  for (const doc of docs) {
    const pageUrl = doc.slug === "index" ? "/docs" : `/docs/${doc.slug}`;
    if (doc.slug === needle || doc.title.toLowerCase().includes(needle) || doc.description.toLowerCase().includes(needle)) {
      results.push({ id: pageUrl, url: pageUrl, type: "page", content: `${doc.title} — ${doc.description}`, slug: doc.slug, sectionId: null });
      continue;
    }
    const validSections = new Set(tocOf(bodyLines(doc.slug)).map((heading) => heading.id));
    const hit = scanSearchHit(markdownOf(doc.slug), needle, validSections);
    if (hit !== undefined) {
      const url = hit.sectionId === null ? pageUrl : `${pageUrl}#${hit.sectionId}`;
      results.push({ id: url, url, type: "text", content: hit.content, slug: doc.slug, sectionId: hit.sectionId });
    }
  }
  return { success: true, results };
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_[\]()]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/[\s-]+/g, "-");
}

export function tocOf(lines: string[]): { id: string; title: string; depth: 2 | 3 }[] {
  const out: { id: string; title: string; depth: 2 | 3 }[] = [];
  let fence = "";
  for (const line of lines) {
    if (/^```/.test(line)) fence = fence === "" ? "```" : "";
    else if (fence === "") {
      const m = /^(#{2,3})\s+(.+)$/.exec(line);
      if (m) {
        const title = inlineMarkdownText(m[2]);
        out.push({ id: slugify(title), title, depth: m[1].length as 2 | 3 });
      }
    }
  }
  return out;
}
export { docs, docsIn, sections, docAt, isDoc };
