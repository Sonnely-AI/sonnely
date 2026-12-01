import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Select, Button, cn, Dialog, DialogContent, DialogTitle, DialogTrigger, fieldFocus, Label } from "@repo/ui";
import { ModelChoices, ModelLabel, modelChoiceClass } from "../../model-selector.tsx";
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

const playgroundRouteDialogClass = cn("max-h-[calc(100dvh-2rem)] max-w-3xl gap-0 overflow-hidden p-0", ([
  "[width:min(740px,_calc(100%_-_24px))] [max-height:calc(100dvh_-_24px)] overflow-hidden",
  "[&_[data-search-field]]:[margin-block-end:6px]",
  "[@media(width<=720px)]:top-auto [@media(width<=720px)]:bottom-0 [@media(width<=720px)]:w-full [@media(width<=720px)]:max-w-[none] [@media(width<=720px)]:[max-height:min(700px,_calc(100dvh_-_8px))] [@media(width<=720px)]:[border-radius:var(--radius-xl)_var(--radius-xl)_0_0] [@media(width<=720px)]:[translate:-50%_0]",
  "[@media(width<=720px)]:[&_footer]:[padding-bottom:max(12px,_env(safe-area-inset-bottom))]",
].join(" ")));

const playgroundRouteBodyClass = cn("grid max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain md:grid-cols-2", ([
  "grid grid-cols-[minmax(0,_1.1fr)_minmax(0,_0.9fr)] items-start gap-[15px] min-h-0 [padding:14px_16px] overflow-y-auto [overscroll-behavior:contain]",
  "[@media(width<=720px)]:grid-cols-[minmax(0,_1fr)]",
].join(" ")));

const playgroundModelResultsClass = cn("grid max-h-48 gap-1 overflow-y-auto md:max-h-[min(45dvh,25rem)]", ([
  "grid [max-block-size:min(45dvh,_25rem)] gap-[3px] overflow-y-auto",
  "[@media(width<=720px)]:[max-block-size:min(20dvh,_12rem)]",
  "[@media(width<=720px)]:[&_button]:min-h-11",
].join(" ")));

const playgroundFallbackFieldClass = cn("grid gap-1.5", ([
  "[[data-playground-route-dialog]_&]:grid [[data-playground-route-dialog]_&]:min-w-0 [[data-playground-route-dialog]_&]:gap-1",
  "[[data-playground-route-dialog]_&_label]:block [[data-playground-route-dialog]_&_label]:border-0 [[data-playground-route-dialog]_&_label]:p-0 [[data-playground-route-dialog]_&_label]:min-h-0 [[data-playground-route-dialog]_&_label]:bg-transparent [[data-playground-route-dialog]_&_label]:text-[0.8rem]",
  "[[data-playground-route-dialog]_&_select]:min-h-11 [[data-playground-route-dialog]_&_select]:max-w-full",
].join(" ")));

function availableRoutes(model: ChatModel, providers: readonly ProviderId[]) {
  return providers.flatMap((provider) => providerRoute(model, provider) ?? []);
}

const fallbackSelectClass = cn(
  fieldFocus,
  "h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50",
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
          size="touch"
          data-playground-route-trigger
          aria-description="Choose model and provider."
          disabled={disabled}
          className="min-w-0 max-w-full justify-between gap-1.5 px-2.5 text-left"
        >
          <span data-playground-route-label className="flex min-w-0 items-center gap-2">
            <ModelLabel model={{ name: current.name, mark: current.mark, detail }} />
          </span>
          <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </DialogTrigger>
      <DialogContent data-playground-route-dialog className={playgroundRouteDialogClass}>
        <div className="border-b border-border px-5 py-4">
          <DialogTitle>Choose a model</DialogTitle>
        </div>
        <div data-playground-route-body className={playgroundRouteBodyClass}>
          <section className="grid content-start gap-3 border-b border-border p-4 md:border-r md:border-b-0" aria-labelledby="playground-model-options">
            <h3 id="playground-model-options" className="text-xs font-medium text-muted-foreground">
              Model
            </h3>
            <ModelChoices choices={modelChoices} selected={draft.model} pick={selectModel} className={playgroundModelResultsClass} />
          </section>
          <section data-playground-providers className={cn("grid content-start gap-3 p-4", "[&_>_div]:grid [&_>_div]:gap-1.5")} aria-labelledby="playground-provider-options">
            <h3 id="playground-provider-options" className="text-xs font-medium text-muted-foreground">
              Provider
            </h3>
            <p className="text-sm text-foreground">{next.name}</p>
            {routes.length ? (
              <>
                <p className="text-xs text-muted-foreground">USD per million tokens</p>
                <div className="grid gap-1">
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
              <div data-playground-fallback-pickers className={cn("grid gap-3 border-t border-border pt-3", "[[data-playground-route-dialog]_&]:grid [[data-playground-route-dialog]_&]:gap-[9px] [[data-playground-route-dialog]_&]:[margin-block-start:10px] [[data-playground-route-dialog]_&]:[padding-block-start:10px] [[data-playground-route-dialog]_&]:[border-top:1px_solid_var(--border)]")}>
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
        <footer className="flex justify-end gap-2 border-t border-border px-5 py-4">
          <Button variant="outline" type="button" onClick={() => openPicker(false)}>
            Cancel
          </Button>
          <Button
            type="button"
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
