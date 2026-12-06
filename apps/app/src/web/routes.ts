// spec/app/nav.md, "Pages and console sections"
import { modeFromSlug, modeSlug, type ComposerMode, type Page, type Section } from "../../gen/app__nav.ts";

const sections = new Map<string, Section>([
  ["chat", "Chat"],
  ["models", "Catalog"],
  ["keys", "Keys"],
  ["usage", "Usage"],
  ["logs", "Logs"],
  ["batch", "Batch"],
  ["billing", "Billing"],
  ["teams", "Teams"],
  ["referrals", "Referrals"],
  ["support", "Support"],
  ["settings", "Settings"],
  ["admin", "Admin"],
]);

const sectionPaths = new Map([...sections].map(([path, section]) => [section, path] as const));
export const consoleSectionSlugs: readonly string[] = [...sections.keys()];

function decodeParts(parts: readonly string[]): string[] | undefined {
  const decoded: string[] = [];
  for (const part of parts) {
    try {
      decoded.push(decodeURIComponent(part));
    } catch {
      return undefined;
    }
  }
  return decoded;
}

function routeParts(path: string) {
  const queryIndex = path.indexOf("?");
  const pathname = queryIndex < 0 ? path : path.slice(0, queryIndex);
  return {
    pathname: pathname.replace(/\/+$/, "") || "/",
    query: new URLSearchParams(queryIndex < 0 ? "" : path.slice(queryIndex + 1)),
  };
}

export function chatPath(mode: ComposerMode) {
  const slug = modeSlug(mode);
  return slug ? `/chat?mode=${slug}` : "/chat";
}

export function pathOf(page: Page): string {
  switch (page.tag) {
    case "Home": return "/";
    case "ConsumerChat": return chatPath(page.mode);
    case "Models": return "/models";
    case "Model": return `/models/${page.provider}/${page.model}`;
    case "Status": return "/status";
    case "Privacy": return "/privacy";
    case "Terms": return "/terms";
    case "Verify": return "/verify";
    case "Contact": return "/contact";
    case "Docs": return "/docs";
    case "Doc": return `/docs/${page.slug}`;
    case "Console": return `/console/${sectionPaths.get(page.section) ?? "chat"}${page.section === "Admin" && page.area ? `/${page.area}` : ""}`;
    case "Unknown": return "/404";
  }
}

export function supportTicketAnchor(id: string): string {
  return `ticket-${encodeURIComponent(id)}`;
}

export function supportTicketHref(id: string): string {
  return `${pathOf({ tag: "Console", section: "Support", area: "" })}#${supportTicketAnchor(id)}`;
}

export function redirectOf(path: string): string | null {
  const { pathname, query } = routeParts(path);
  if (pathname === "/pricing") return "/models#pricing";
  if (pathname !== "/video") return null;
  query.set("mode", "video");
  return `/chat?${query}`;
}

export function pageOf(path: string): Page {
  const { pathname, query } = routeParts(path);
  if (pathname === "/") return { tag: "Home" };
  const parts = pathname.slice(1).split("/");
  switch (parts[0]) {
    case "chat": return parts.length === 1 ? { tag: "ConsumerChat", mode: modeFromSlug(query.get("mode") ?? "") } : { tag: "Unknown" };
    case "video": return parts.length === 1 ? { tag: "ConsumerChat", mode: "Video" } : { tag: "Unknown" };
    case "models": {
      if (parts.length === 1) return { tag: "Models" };
      if (parts.length === 2) return { tag: "Unknown" };
      const dynamic = decodeParts(parts.slice(1));
      return dynamic
        ? { tag: "Model", provider: dynamic[0], model: dynamic.slice(1).join("/") }
        : { tag: "Unknown" };
    }
    case "status": return { tag: "Status" };
    case "privacy": return { tag: "Privacy" };
    case "terms": return { tag: "Terms" };
    case "verify": return { tag: "Verify" };
    case "contact": return { tag: "Contact" };
    case "docs": {
      if (!parts[1]) return { tag: "Docs" };
      const slug = decodeParts(parts.slice(1));
      return slug ? { tag: "Doc", slug: slug.join("/") } : { tag: "Unknown" };
    }
    case "console": {
      if (!parts[1]) return { tag: "Console", section: "Chat", area: "" };
      const section = sections.get(parts[1]);
      return section ? { tag: "Console", section, area: section === "Admin" ? (parts[2] ?? "") : "" } : { tag: "Unknown" };
    }
    default: return { tag: "Unknown" };
  }
}
