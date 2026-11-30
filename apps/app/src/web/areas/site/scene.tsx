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
    <div ref={observeScene} data-scene={variant} aria-hidden="true">
      <div data-scene-part="image" />
      <div data-scene-part="mist" />
      {variant === "hero" && (
        <div data-scene-part="embers">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <i key={index} />
          ))}
        </div>
      )}
    </div>
  );
}
