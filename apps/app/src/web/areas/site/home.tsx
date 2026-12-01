// spec/app/nav.md, "Story: Move around"
import { ArrowRight, Image, Video } from "lucide-react";
import { Button, cn } from "@repo/ui";
import { siteContainer } from "./ui.ts";

const actionClass = "min-h-12 rounded-full px-5 text-[0.9375rem] [@media(width<=560px)]:w-full";

export function Home() {
  return (
    <section className="relative overflow-hidden" data-home-hero="" aria-labelledby="home-hero-heading">
      <div className={cn(
        siteContainer,
        "grid justify-items-center pb-[clamp(48px,7vw,96px)] pt-[clamp(52px,8vw,112px)] text-center",
      )}>
        <div className="max-w-3xl">
          <h1
            className="text-balance text-[clamp(48px,7vw,92px)] font-650 leading-[0.96] tracking-compact-heading"
            id="home-hero-heading"
          >
            Private AI for chat and creation<span className="text-ring">.</span>
          </h1>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 [@media(width<=560px)]:flex-col">
            <Button asChild size="touch" className={actionClass}>
              <a href="/chat">
                Start chat <ArrowRight size={17} aria-hidden="true" />
              </a>
            </Button>
            <Button asChild variant="outline" size="touch" className={actionClass}>
              <a href="/chat?mode=image"><Image size={17} aria-hidden="true" /> Create image</a>
            </Button>
            <Button asChild variant="outline" size="touch" className={actionClass}>
              <a href="/chat?mode=video"><Video size={17} aria-hidden="true" /> Create video</a>
            </Button>
          </div>
        </div>
        <div className="mt-[clamp(42px,6vw,76px)] h-[clamp(220px,32vw,430px)] w-full rounded-lg border border-border [background:var(--signal-art)_center_/_cover] [@media(width<=640px)]:[background-position:62%_center]" aria-hidden="true" />
      </div>
    </section>
  );
}
