import { cn } from "@repo/ui";
// spec/app/site/index.md, "Story: Check the service status"

type SceneVariant = "hero" | "banner" | "feature";

function observeScene(element: HTMLDivElement) {
  if (!element.parentElement) return;
  const parent = element.parentElement;
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  function paint() {
    if (media.matches) {
      element.style.removeProperty("--scene-offset");
      return;
    }
    const bounds = parent.getBoundingClientRect();
    if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
    const distance = Math.min(bounds.height, Math.max(0, -bounds.top));
    element.style.setProperty("--scene-offset", `${distance}px`);
  }
  window.addEventListener("scroll", paint, { passive: true });
  window.addEventListener("resize", paint, { passive: true });
  media.addEventListener("change", paint);
  paint();
  return () => {
    window.removeEventListener("scroll", paint);
    window.removeEventListener("resize", paint);
    media.removeEventListener("change", paint);
  };
}

export function Scene({ variant = "banner" }: { variant?: SceneVariant }) {
  return (
    <div className={"[&[data-scene]]:[--scene-offset:0px] [&[data-scene]]:absolute [&[data-scene]]:inset-0 [&[data-scene]]:overflow-hidden [&[data-scene]]:[z-index:-2] [&[data-scene]]:pointer-events-none"} ref={observeScene} data-scene={variant} aria-hidden="true">
      <div className={cn(
        "absolute inset-0",
        "[background:var(--art)_64%_54%_/_cover] [transform:translateY(calc(var(--scene-offset)_*_0.19))_scale(1.055)]",
        "[[data-scene='banner']_&]:[background-position:71%_53%] [[data-scene='banner']_&]:[transform:translateY(calc(var(--scene-offset)_*_0.24))_scale(1.12)]",
        "[[data-site-shell][data-motion='off']_&]:[transform:none] [[data-site-shell][data-motion='off']_&]:[transition:none]",
        "motion-reduce:[transform:none]",
        "motion-reduce:[[data-scene='banner']_&]:[transform:none]",
        "[[data-request-stage]_&]:[background-image:var(--signal-art)] [[data-request-stage]_&]:[background-position:58%_53%]",
        "motion-safe:[[data-request-stage]_&]:[inset-block:-9%] motion-safe:[[data-request-stage]_&]:[transform:translateY(calc(var(--scene-offset)_*_0.075))_scale(1.035)]",
        "[@media(width<=780px)]:[[data-request-stage]_&]:[background-position:63%_48%]",
        "[[data-home-closing]_&]:[background-image:var(--signal-art)] [[data-home-closing]_&]:[background-position:65%_53%]",
      )} data-scene-part="image" />
      <div className={cn(
        "absolute inset-0",
        "[background:radial-gradient(ellipse_at_78%_82%,_var(--effect-haze),_transparent_64%)] [transform:translateY(calc(var(--scene-offset)_*_0.32))_scale(1.2)]",
        "[[data-site-shell][data-motion='off']_&]:[transform:none] [[data-site-shell][data-motion='off']_&]:[transition:none]",
        "motion-reduce:[transform:none]",
        "[[data-request-stage]_&]:[background:radial-gradient(ellipse_at_73%_42%,_var(--effect-haze),_transparent_58%)]",
      )} data-scene-part="mist" />
      {variant === "hero" && (
        <div className={cn(
          "absolute inset-0",
          "[transform:translateY(calc(var(--scene-offset)_*_-0.11))]",
          "[&_i]:absolute [&_i]:w-1 [&_i]:h-1 [&_i]:rounded-full [&_i]:bg-ring [&_i]:shadow-scene-ember [&_i]:animate-scene-ember",
          "[&_i:nth-child(1)]:left-[58%] [&_i:nth-child(1)]:top-[67%] [&_i:nth-child(1)]:[--travel:14px]",
          "[&_i:nth-child(2)]:left-[67%] [&_i:nth-child(2)]:top-[48%] [&_i:nth-child(2)]:[--travel:-12px] [&_i:nth-child(2)]:[animation-delay:0.15s]",
          "[&_i:nth-child(3)]:left-[73%] [&_i:nth-child(3)]:top-[73%] [&_i:nth-child(3)]:[--travel:22px] [&_i:nth-child(3)]:[animation-delay:0.3s]",
          "[&_i:nth-child(4)]:left-[80%] [&_i:nth-child(4)]:top-[58%] [&_i:nth-child(4)]:[--travel:-16px] [&_i:nth-child(4)]:[animation-delay:0.45s]",
          "[&_i:nth-child(5)]:left-[90%] [&_i:nth-child(5)]:top-[69%] [&_i:nth-child(5)]:[--travel:19px] [&_i:nth-child(5)]:[animation-delay:0.6s]",
          "[&_i:nth-child(6)]:left-[93%] [&_i:nth-child(6)]:top-[45%] [&_i:nth-child(6)]:[--travel:-10px] [&_i:nth-child(6)]:[animation-delay:0.75s]",
          "[[data-site-shell][data-motion='off']_&]:hidden",
          "motion-reduce:[transform:none]",
          "motion-reduce:hidden",
          "[[data-request-stage]_&_i]:w-[3px] [[data-request-stage]_&_i]:h-[3px]",
        )} data-scene-part="embers">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <i key={index} />
          ))}
        </div>
      )}
    </div>
  );
}
