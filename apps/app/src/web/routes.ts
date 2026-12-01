// spec/app/nav.md, "Pages and console sections"
import type { Page, Section } from "../../gen/app__nav.ts";

const sections: Record<string, Section> = {
  chat: "Chat",
  models: "Catalog",
  keys: "Keys",
  usage: "Usage",
  logs: "Logs",
  batch: "Batch",
  billing: "Billing",
  teams: "Teams",
  referrals: "Referrals",
  support: "Support",
  settings: "Settings",
  admin: "Admin",
};

const sectionPaths = Object.fromEntries(Object.entries(sections).map(([path, section]) => [section, path]));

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

export function pathOf(page: Page): string {
  switch (page.tag) {
    case "Home": return "/";
    case "ConsumerChat": return "/chat";
    case "ConsumerVideo": return "/video";
    case "Inference": return "/inference";
    case "Models": return "/models";
    case "Pricing": return "/pricing";
    case "Model": return `/models/${page.provider}/${page.model}`;
    case "Status": return "/status";
    case "Journal": return "/blog";
    case "Post": return `/blog/${page.slug}`;
    case "Privacy": return "/privacy";
    case "Terms": return "/terms";
    case "Verify": return "/verify";
    case "Contact": return "/contact";
    case "Docs": return "/docs";
    case "Doc": return `/docs/${page.slug}`;
    case "Console": return `/console/${sectionPaths[page.section] ?? "chat"}${page.section === "Admin" && page.area ? `/${page.area}` : ""}`;
    case "Unknown": return "/404";
  }
}

export function redirectOf(path: string): string | null {
  const clean = path.replace(/\/+$/, "") || "/";
  if (clean === "/observability") return "/inference";
  return null;
}

export function pageOf(path: string): Page {
  const clean = path.replace(/\/+$/, "") || "/";
  if (clean === "/") return { tag: "Home" };
  const parts = clean.slice(1).split("/");
  switch (parts[0]) {
    case "chat": return { tag: parts.length === 1 ? "ConsumerChat" : "Unknown" };
    case "video": return { tag: parts.length === 1 ? "ConsumerVideo" : "Unknown" };
    case "inference": return { tag: "Inference" };
    case "observability": return { tag: "Inference" };
    case "models": {
      if (parts.length <= 2) return { tag: "Models" };
      const dynamic = decodeParts(parts.slice(1));
      return dynamic
        ? { tag: "Model", provider: dynamic[0], model: dynamic.slice(1).join("/") }
        : { tag: "Unknown" };
    }
    case "status": return { tag: "Status" };
    case "blog": {
      if (!parts[1]) return { tag: "Journal" };
      const slug = decodeParts(parts.slice(1));
      return slug ? { tag: "Post", slug: slug.join("/") } : { tag: "Unknown" };
    }
    case "privacy": return { tag: "Privacy" };
    case "terms": return { tag: "Terms" };
    case "verify": return { tag: "Verify" };
    case "contact": return { tag: "Contact" };
    case "pricing": return { tag: "Pricing" };
    case "docs": {
      if (!parts[1]) return { tag: "Docs" };
      const slug = decodeParts(parts.slice(1));
      return slug ? { tag: "Doc", slug: slug.join("/") } : { tag: "Unknown" };
    }
    case "console": {
      const section = sections[parts[1] ?? "chat"] ?? "Chat";
      return { tag: "Console", section, area: section === "Admin" ? (parts[2] ?? "") : "" };
    }
    default: return { tag: "Unknown" };
  }
}
