// spec/app/nav.md, "Any page can be opened"
import type { Page } from "../../../../gen/app__nav.ts";
import { ConsoleFrame, useConsolePlaygroundNotices } from "./frame.tsx";
import { BatchSection } from "./batch.tsx";
import { CatalogSection } from "./catalog.tsx";
import { ChatSection } from "./ChatSection.tsx";
import { LogsSection } from "./logs.tsx";
import { Referrals } from "./referrals.tsx";
import { SettingsSection } from "./settings.tsx";

function ConsoleChat() {
  return <ChatSection notices={useConsolePlaygroundNotices()} />;
}

export function render(page: Page): React.ReactNode {
  if (page.tag !== "Console") return null;
  switch (page.section) {
    case "Chat":
      return (
        <ConsoleFrame section={page.section}>
          <ConsoleChat />
        </ConsoleFrame>
      );
    case "Catalog":
      return (
        <ConsoleFrame section={page.section}>
          <CatalogSection />
        </ConsoleFrame>
      );
    case "Logs":
      return (
        <ConsoleFrame section={page.section}>
          <LogsSection />
        </ConsoleFrame>
      );
    case "Batch":
      return (
        <ConsoleFrame section={page.section}>
          <BatchSection />
        </ConsoleFrame>
      );
    case "Referrals":
      return (
        <ConsoleFrame section={page.section}>
          <Referrals />
        </ConsoleFrame>
      );
    case "Settings":
      return (
        <ConsoleFrame section={page.section}>
          <SettingsSection />
        </ConsoleFrame>
      );
    default:
      return null;
  }
}
