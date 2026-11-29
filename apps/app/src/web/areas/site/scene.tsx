// spec/app/site/index.md, "Story: Check the service status"

export function Scene({ variant = "banner" }: { variant?: "hero" | "banner" | "feature" }) {
  return (
    <div data-scene="" data-scene-variant={variant} aria-hidden="true">
      <div data-scene-image="" />
      <div data-scene-mist="" />
      {variant === "hero" && (
        <div data-scene-embers="" >
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <i key={index} />
          ))}
        </div>
      )}
    </div>
  );
}
