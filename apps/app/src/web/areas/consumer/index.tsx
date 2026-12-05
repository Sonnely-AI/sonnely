// spec/app/nav.md, "Story: Move around"
import { lazy, Suspense } from "react";
import type { Page } from "../../../../gen/app__nav.ts";
import { ThemeSurface } from "../site/chrome.tsx";

const Home = lazy(() => import("../site/home.tsx").then((module) => ({ default: module.Home })));
const UnifiedChat = lazy(() => import("./UnifiedChat.tsx").then((module) => ({ default: module.UnifiedChat })));

export function render(page: Page) {
  switch (page.tag) {
    case "Home":
      return (
        <ThemeSurface current="/">
          <Suspense fallback={null}>
            <Home />
          </Suspense>
        </ThemeSurface>
      );
    case "ConsumerChat":
      return (
        <ThemeSurface current="/chat" conversation>
          <Suspense fallback={null}>
            <UnifiedChat mode={page.mode} />
          </Suspense>
        </ThemeSurface>
      );
    default:
      return null;
  }
}
