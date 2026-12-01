// spec/app/nav.md, "Story: Move around"
import type { Page } from "../../../../gen/app__nav.ts";
import { ThemeSurface } from "../site/chrome.tsx";
import { Home } from "../site/home.tsx";
import { UnifiedChat } from "./UnifiedChat.tsx";

export function render(page: Page) {
  switch (page.tag) {
    case "Home":
      return <ThemeSurface current="/"><Home /></ThemeSurface>;
    case "ConsumerChat":
      return (
        <ThemeSurface current="/chat" conversation>
          <UnifiedChat mode={page.mode} />
        </ThemeSurface>
      );
    default:
      return null;
  }
}
