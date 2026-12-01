import { useState } from "react";
import { Check } from "lucide-react";
import { Select, Button, cn, Dialog, DialogContent, DialogTitle, DialogTrigger, fieldFocus, Label } from "@repo/ui";
import { ModelChoices, modelChoiceClass } from "../../model-selector.tsx";
import {
  contextFormat,
  formatRate,
  models,
  privateFailoverProviders,
  providerNames,
  providerRoute,
  type ChatModel,
  type ProviderId,
} from "./playground-data.ts";

const playgroundRouteDialogClass = [
  "w-[calc(100%-1.5rem)] max-w-2xl max-h-[calc(100dvh-1.5rem)] gap-0 overflow-hidden p-0",
  "[&>button]:top-0 [&>button]:right-0 [&>button]:grid [&>button]:size-9 [&>button]:place-items-center pointer-coarse:[&>button]:size-11",
  "[@media(width<=720px)]:top-auto [@media(width<=720px)]:bottom-0 [@media(width<=720px)]:w-full [@media(width<=720px)]:max-w-[none] [@media(width<=720px)]:[max-height:min(700px,_calc(100dvh_-_8px))] [@media(width<=720px)]:[border-radius:var(--radius-xl)_var(--radius-xl)_0_0] [@media(width<=720px)]:[translate:-50%_0]",
  "[@media(width<=720px)]:[&>button]:size-11 [@media(width<=720px)]:[&_footer]:pb-[max(.5rem,env(safe-area-inset-bottom))]",
].join(" ");

const playgroundRouteBodyClass = "grid min-h-0 items-start overflow-y-auto overscroll-contain md:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]";
const playgroundModelResultsClass = "max-h-[min(45dvh,25rem)] overflow-y-auto [@media(width<=720px)]:max-h-[min(22dvh,12rem)]";
const playgroundFallbackFieldClass = "grid min-w-0 gap-1 [&_label]:text-xs";
const routeControlClass = "min-h-11 md:min-h-9 pointer-coarse:min-h-11";

function availableRoutes(model: ChatModel, providers: readonly ProviderId[]) {
  return providers.flatMap((provider) => providerRoute(model, provider) ?? []);
}

const fallbackSelectClass = cn(
  fieldFocus,
  "w-full rounded-md border border-input bg-background px-2.5 text-base text-foreground disabled:cursor-not-allowed disabled:opacity-50 md:h-9 md:text-sm pointer-coarse:h-11",
  routeControlClass,
);

const modelChoices = models.map(({ id, name, mark, type, context }) => ({
  id, name, mark, detail: `${type} · ${contextFormat.format(context)} context`,
}));

type RouteDraft = { model: string; provider: ProviderId; fallbacks: readonly ProviderId[] };

export function PlaygroundRoute({
  model,
  provider,
  fallbacks,
  availableProviders,
  disabled,
  onChange,
}: {
  model: string;
  provider: ProviderId;
  fallbacks: readonly ProviderId[];
  availableProviders: ProviderId[];
  disabled: boolean;
  onChange: (model: string, provider: ProviderId, fallbacks: ProviderId[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RouteDraft>({ model, provider, fallbacks });
  const current = models.find((item) => item.id === model) ?? models[0];
  const next = models.find((item) => item.id === draft.model) ?? models[0];
  const routes = availableRoutes(next, availableProviders);
  const selectedRoute = routes.find(({ provider }) => provider === draft.provider);
  const eligible = privateFailoverProviders(next, availableProviders);
  const fallbackOptions = eligible.includes(draft.provider) ? eligible.filter((id) => id !== draft.provider) : [];
  const available = availableProviders.includes(provider) && Boolean(providerRoute(current, provider));
  const detail = `${providerNames[provider]} · ${current.type}${fallbacks.length > 0 ? " · Failover enabled" : ""}${available ? "" : " · unavailable"}`;

  function openPicker(nextOpen: boolean) {
    if (nextOpen) setDraft({ model, provider, fallbacks: fallbacks.filter((id) => id !== provider) });
    setOpen(nextOpen);
  }

  function selectModel(id: string) {
    const choice = models.find((item) => item.id === id);
    if (!choice) return;
    const eligibleRoutes = availableRoutes(choice, availableProviders);
    setDraft((current) => ({
      model: id,
      provider: eligibleRoutes.some(({ provider }) => provider === current.provider)
        ? current.provider
        : eligibleRoutes[0]?.provider ?? choice.routes[0]?.provider ?? "near-ai",
      fallbacks: [],
    }));
  }

  return (
    <Dialog open={open} onOpenChange={openPicker}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-playground-route-trigger
          aria-description={`Choose model and provider. ${detail}.`}
          disabled={disabled}
          title={current.name}
          className="min-h-11 min-w-0 max-w-full gap-0 px-2 text-left md:min-h-8 pointer-coarse:min-h-11"
        >
          <span className="truncate">{current.name}</span>
        </Button>
      </DialogTrigger>
      <DialogContent data-playground-route-dialog className={playgroundRouteDialogClass}>
        <div className="flex min-h-11 shrink-0 items-center border-b border-border ps-3 pe-12">
          <DialogTitle>Choose a model</DialogTitle>
        </div>
        <div data-playground-route-body className={playgroundRouteBodyClass}>
          <section className="grid content-start gap-1.5 border-b border-border p-2.5 md:border-r md:border-b-0 md:p-3" aria-labelledby="playground-model-options">
            <h3 id="playground-model-options" className="text-xs font-medium text-muted-foreground">
              Model
            </h3>
            <ModelChoices choices={modelChoices} selected={draft.model} pick={selectModel} className={playgroundModelResultsClass} />
          </section>
          <section data-playground-providers className="grid content-start gap-1.5 p-2.5 md:p-3" aria-labelledby="playground-provider-options">
            <h3 id="playground-provider-options" className="text-xs font-medium text-muted-foreground">
              Provider
            </h3>
            {routes.length ? (
              <>
                <p className="text-xs text-muted-foreground">USD per million tokens</p>
                <div className="grid gap-0.5">
                  {routes.map((route) => {
                    const selected = draft.provider === route.provider;
                    return (
                      <Button
                        type="button"
                        variant="ghost"
                        key={route.provider}
                        aria-pressed={selected}
                        onClick={() => setDraft({ ...draft, provider: route.provider, fallbacks: [] })}
                        className={modelChoiceClass(selected)}
                      >
                        <span className="grid min-w-0 flex-1 gap-0.5">
                          <strong className="truncate text-sm font-medium">{providerNames[route.provider]}</strong>
                          {route.context !== 0 && <small className="text-xs text-muted-foreground">{contextFormat.format(route.context)} context tokens</small>}
                          <small className="text-xs text-muted-foreground">
                            {formatRate(route.input)} input · {formatRate(route.output)} output
                            {route.cache !== route.input && " · " + formatRate(route.cache) + " cached input"}
                          </small>
                        </span>
                        {selected && <Check size={17} className="text-primary" aria-hidden="true" />}
                      </Button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                This model has no available providers.
              </p>
            )}
            {fallbackOptions.length > 0 && (
              <div data-playground-fallback-pickers className="grid gap-1.5 border-t border-border pt-2">
                <div data-playground-fallback-field className={playgroundFallbackFieldClass}>
                  <Label htmlFor="playground-first-fallback">First fallback</Label>
                  <Select
                    id="playground-first-fallback"
                    className={fallbackSelectClass}
                    value={draft.fallbacks[0] ?? ""}
                    onChange={(event) => {
                      const selected = fallbackOptions.find((id) => id === event.target.value);
                      setDraft({ ...draft, fallbacks: selected ? [selected] : [] });
                    }}
                  >
                    <option value="">None</option>
                    {fallbackOptions.map((id) => (
                      <option value={id} key={id}>
                        {providerNames[id]}
                      </option>
                    ))}
                  </Select>
                </div>
                {draft.fallbacks[0] && fallbackOptions.length > 1 && (
                  <div data-playground-fallback-field className={playgroundFallbackFieldClass}>
                    <Label htmlFor="playground-second-fallback">Second fallback</Label>
                    <Select
                      id="playground-second-fallback"
                      className={fallbackSelectClass}
                      value={draft.fallbacks[1] ?? ""}
                      onChange={(event) => {
                        const first = draft.fallbacks[0];
                        const selected = fallbackOptions.find((id) => id === event.target.value && id !== first);
                        setDraft({ ...draft, fallbacks: selected && first ? [first, selected] : first ? [first] : [] });
                      }}
                    >
                      <option value="">None</option>
                      {fallbackOptions
                        .filter((id) => id !== draft.fallbacks[0])
                        .map((id) => (
                          <option value={id} key={id}>
                            {providerNames[id]}
                          </option>
                        ))}
                    </Select>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">Fallbacks are tried in order when a route is at capacity or explicitly rate-limits the request.</p>
              </div>
            )}
          </section>
        </div>
        <footer className="flex shrink-0 justify-end gap-1.5 border-t border-border px-3 py-1.5">
          <Button variant="outline" size="sm" className={routeControlClass} type="button" onClick={() => openPicker(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            className={routeControlClass}
            disabled={disabled || !selectedRoute}
            onClick={() => {
              if (!selectedRoute) return;
              onChange(draft.model, selectedRoute.provider, draft.fallbacks.filter((id) => fallbackOptions.includes(id)));
              setOpen(false);
            }}
          >
            Use model
          </Button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
