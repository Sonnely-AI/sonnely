// spec/app/nav.md, "Story: Move around"
import { ArrowUpRight } from "lucide-react";
import { CorrespondenceHero, correspondenceHeading, correspondenceLabel, correspondenceLinks, correspondencePage } from "./CorrespondenceHero.tsx";
import { ProductIcon } from "./icons.tsx";
import { PlatformLinks } from "./products.tsx";
import { textLink } from "./ui.ts";

const recoveryLinks = [
  ["/console/chat", "Open the console", "Try a sample request in the playground.", "Terminal"],
  ["/models", "Compare models", "Rates, context windows, and privacy routes.", "Boxes"],
  ["/docs", "Read the documentation", "Quickstart, API reference, and guides.", "Code2"],
  ["/status", "Check service status", "Gateway, recovery, and provider checks.", "Activity"],
] as const;

export function NotFound() {
  return (
    <div className={correspondencePage} data-cor-page="">
      <CorrespondenceHero
        eyebrow="Lost correspondence · Sonnely"
        title="Nothing is at this address."
        description="The link may be old, or the page may have moved. These desks are still open."
        brief={{
          title: "Address",
          rows: [
            ["Status", "Not found"],
            ["Moved", "/observability → /inference"],
          ],
        }}
        actionsLabel="Recovery actions"
        asideLabel="Address"
      >
        <a href="/">
          Sonnely home <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </CorrespondenceHero>
      <section className={correspondenceLinks} data-cor-terms="" aria-labelledby="notfound-recovery">
        <header>
          <span className={correspondenceLabel}>Where to go next</span>
          <h2 className={correspondenceHeading} id="notfound-recovery">Open desks</h2>
        </header>
        <div>
          {recoveryLinks.map(([href, label, description, icon]) => (
            <article key={href}>
              <ProductIcon name={icon} size={19} />
              <h3>{label}</h3>
              <p>{description}</p>
              <a href={href}>
                {label} <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
      </section>
      <p className="[margin:0_0_clamp(2rem,4vw,3.4rem)] text-muted-foreground text-[0.95rem]" data-notfound-contact="">
        Looking for something specific?{" "}
        <a className={textLink} href="/contact">
          Contact Sonnely <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      </p>
      <PlatformLinks compact />
    </div>
  );
}
