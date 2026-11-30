import { cn } from "@repo/ui";
// spec/app/site/index.md, "Story: Check the service status"

type SceneVariant = "hero" | "banner" | "closing";

const sceneImage: Record<SceneVariant, string> = {
  hero: "[background:var(--signal-art)_58%_53%_/_cover] [@media(width<=780px)]:[background-position:63%_48%] motion-safe:[inset-block:-9%] motion-safe:[transform:translateY(calc(var(--scene-offset)_*_0.075))_scale(1.035)]",
  banner: "[background:var(--art)_71%_53%_/_cover] motion-safe:[transform:translateY(calc(var(--scene-offset)_*_0.24))_scale(1.12)]",
  closing: "[background:var(--signal-art)_71%_53%_/_cover] motion-safe:[transform:translateY(calc(var(--scene-offset)_*_0.24))_scale(1.12)]",
};

const sceneEmbers = [
  "left-[58%] top-[67%] [--travel:14px]",
  "left-[67%] top-[48%] [--travel:-12px] [animation-delay:0.15s]",
  "left-[73%] top-[73%] [--travel:22px] [animation-delay:0.3s]",
  "left-[80%] top-[58%] [--travel:-16px] [animation-delay:0.45s]",
  "left-[90%] top-[69%] [--travel:19px] [animation-delay:0.6s]",
  "left-[93%] top-[45%] [--travel:-10px] [animation-delay:0.75s]",
];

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
    <div className="absolute inset-0 -z-2 overflow-hidden pointer-events-none [--scene-offset:0px]" ref={observeScene} data-scene={variant} aria-hidden="true">
      <div className={cn(
        "absolute inset-0 [[data-site-shell][data-motion='off']_&]:[transform:none] [[data-site-shell][data-motion='off']_&]:transition-none",
        sceneImage[variant],
      )} data-scene-part="image" />
      <div className={cn(
        "absolute inset-0 motion-safe:[transform:translateY(calc(var(--scene-offset)_*_0.32))_scale(1.2)]",
        "[[data-site-shell][data-motion='off']_&]:[transform:none] [[data-site-shell][data-motion='off']_&]:transition-none",
        variant === "hero"
          ? "[background:radial-gradient(ellipse_at_73%_42%,_var(--effect-haze),_transparent_58%)]"
          : "[background:radial-gradient(ellipse_at_78%_82%,_var(--effect-haze),_transparent_64%)]",
      )} data-scene-part="mist" />
      {variant === "hero" && (
        <div className={cn(
          "absolute inset-0 [transform:translateY(calc(var(--scene-offset)_*_-0.11))]",
          "[[data-site-shell][data-motion='off']_&]:hidden motion-reduce:hidden",
        )} data-scene-part="embers">
          {sceneEmbers.map((position) => (
            <i className={cn("absolute size-[3px] rounded-full bg-ring shadow-scene-ember animate-scene-ember", position)} key={position} />
          ))}
        </div>
      )}
    </div>
  );
}
