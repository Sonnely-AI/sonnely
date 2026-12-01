// spec/app/site/index.md, "Story: Check the service status"
import type { Page } from "../../../../gen/app__nav.ts";
import { pathOf } from "../../routes.ts";
import { ThemeSurface } from "./chrome.tsx";
import { ModelsPage } from "./models.tsx";
import { PricingPage } from "./pricing.tsx";
import { ModelPage } from "./model.tsx";
import { StatusPage } from "./status.tsx";
import { NotFound } from "./notfound.tsx";
import { PrivacyPage, TermsPage } from "./legal.tsx";
import { VerifyPage } from "./verify.tsx";
import { ContactPage } from "./contact.tsx";

export function render(page: Page): React.ReactNode {
  let body: React.ReactNode;
  switch (page.tag) {
    case "Models":
      body = <ModelsPage />;
      break;
    case "Pricing":
      body = <PricingPage />;
      break;
    case "Model":
      body = <ModelPage provider={page.provider} model={page.model} />;
      break;
    case "Status":
      body = <StatusPage />;
      break;
    case "Privacy":
      body = <PrivacyPage />;
      break;
    case "Terms":
      body = <TermsPage />;
      break;
    case "Verify":
      body = <VerifyPage />;
      break;
    case "Contact":
      body = <ContactPage />;
      break;
    case "Unknown":
      body = <NotFound />;
      break;
    default:
      return null;
  }
  if (body === undefined) return null;
  return <ThemeSurface current={pathOf(page)}>{body}</ThemeSurface>;
}
