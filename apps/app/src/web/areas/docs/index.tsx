// spec/app/docs/index.md, "Story: Read the documentation"
import type { Page } from "../../../../gen/app__nav.ts";
import { isDoc } from "../../../docs.ts";
import { pathOf } from "../../routes.ts";
import { ThemeSurface } from "../site/chrome.tsx";
import { NotFound } from "../site/notfound.tsx";
import { DocsPage } from "./page.tsx";

export function render(page: Page): React.ReactNode {
  if (page.tag === "Docs") return <DocsPage slug="index" />;
  if (page.tag !== "Doc") return null;
  if (isDoc(page.slug)) return <DocsPage slug={page.slug} />;
  return <ThemeSurface current={pathOf(page)}><NotFound /></ThemeSurface>;
}
