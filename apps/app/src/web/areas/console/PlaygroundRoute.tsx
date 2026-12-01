// spec/app/console/chat.md, "Choosing a model picks what the next message runs on"
import { Check } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button, Label, Popover, PopoverClose, PopoverContent, PopoverTrigger, Select } from "@repo/ui";
import { ModelChoices, modelChoiceClass } from "../../ModelChoices.tsx";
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

const routeControlClass = "min-h-11 md:min-h-8 pointer-coarse:min-h-11";
const modelChoices = models.map(({ id, name, mark, type, context }) => ({
  id, name, mark, detail: `${type} · ${contextFormat.format(context)} context`,
}));

type RouteDraft = { model: string; provider: ProviderId; fallbacks: readonly ProviderId[] };
type PickerPanel = "models" | "providers";
type Picker = { panel: PickerPanel; draft: RouteDraft };

function availableRoutes(model: ChatModel, providers: readonly ProviderId[]) {
  return providers.flatMap((provider) => providerRoute(model, provider) ?? []);
}

export function PlaygroundRoute({
  model,
  provider,
  fallbacks,
  availableProviders,
  disabled,
  onChange,
}: RouteDraft & {
  availableProviders: readonly ProviderId[];
  disabled: boolean;
  onChange: (model: string, provider: ProviderId, fallbacks: ProviderId[]) => void;
}) {
  const [picker, setPicker] = useState<Picker | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const providerTabRef = useRef<HTMLButtonElement>(null);
  const fallbackId = useId();
  const draft = picker?.draft ?? { model, provider, fallbacks };
  const current = models.find((item) => item.id === model) ?? models[0];
  const next = models.find((item) => item.id === draft.model) ?? models[0];
  const routes = availableRoutes(next, availableProviders);
  const selectedRoute = routes.find((route) => route.provider === draft.provider);
  const eligible = privateFailoverProviders(next, availableProviders);
  const fallbackOptions = eligible.includes(draft.provider) ? eligible.filter((id) => id !== draft.provider) : [];
  const available = availableProviders.includes(provider) && Boolean(providerRoute(current, provider));
  const detail = `${providerNames[provider]}${fallbacks.length ? " · Failover enabled" : ""}${available ? "" : " · unavailable"}`;
  const showingModels = picker?.panel !== "providers";

  function changePanel(panel: PickerPanel) {
    setPicker((current) => current && { ...current, panel });
  }

  function changeDraft(next: RouteDraft) {
    setPicker((current) => current && { ...current, draft: next });
  }

  function selectModel(id: string) {
    const choice = models.find((model) => model.id === id);
    if (!choice) return;
    const nextRoutes = availableRoutes(choice, availableProviders);
    const nextProvider = nextRoutes.some((route) => route.provider === draft.provider)
      ? draft.provider
      : nextRoutes[0]?.provider ?? choice.routes[0]?.provider ?? draft.provider;
    providerTabRef.current?.focus({ preventScroll: true });
    setPicker({
      panel: "providers",
      draft: id === draft.model ? draft : { model: id, provider: nextProvider, fallbacks: [] },
    });
  }

  function applyRoute() {
    if (!selectedRoute) return;
    onChange(next.id, selectedRoute.provider, draft.fallbacks.filter((id) => fallbackOptions.includes(id)));
    setPicker(null);
  }

  return (
    <Popover open={picker !== null} onOpenChange={(open) => setPicker(open ? {
      panel: "models",
      draft: { model, provider, fallbacks: fallbacks.filter((id) => id !== provider) },
    } : null)}>
      <PopoverTrigger asChild>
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
      </PopoverTrigger>
      <PopoverContent
        aria-label="Choose a model and provider"
        data-playground-route-picker
        side="top"
        align="end"
        className="flex max-h-[min(24rem,65dvh,var(--radix-popover-content-available-height))] w-88 max-w-[min(calc(100vw-1rem),var(--radix-popover-content-available-width))] flex-col overflow-hidden p-0"
        onOpenAutoFocus={(event) => {
          const search = searchRef.current;
          if (search && matchMedia("(pointer: fine)").matches) {
            event.preventDefault();
            search.focus({ preventScroll: true });
          }
        }}
      >
        <div role="group" aria-label="Route settings" className="flex shrink-0 gap-1 border-b border-border p-1.5">
          <Button type="button" size="sm" variant={showingModels ? "secondary" : "ghost"} className={routeControlClass}
            aria-pressed={showingModels} onClick={() => changePanel("models")}>
            Model
          </Button>
          <Button ref={providerTabRef} type="button" size="sm" variant={showingModels ? "ghost" : "secondary"} className={routeControlClass}
            aria-pressed={!showingModels} onClick={() => changePanel("providers")}>
            Provider
          </Button>
          <span className="ms-auto min-w-0 self-center truncate px-1 text-xs text-muted-foreground" title={showingModels ? providerNames[draft.provider] : next.name}>
            {showingModels ? providerNames[draft.provider] : next.name}
          </span>
        </div>
        <section aria-label="Models" hidden={!showingModels} className="flex min-h-0 flex-1 flex-col gap-1 p-1.5 [&[hidden]]:hidden">
          <ModelChoices choices={modelChoices} selected={draft.model} pick={selectModel} searchRef={searchRef} className="min-h-0 flex-1 overscroll-contain" />
        </section>
        {!showingModels && (
          <section data-playground-providers aria-label="Providers" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
            {routes.length ? (
              <>
                <p className="px-2 pb-1 text-xs text-muted-foreground">USD per million tokens</p>
                <div className="grid gap-0.5">
                  {routes.map((route) => {
                    const selected = draft.provider === route.provider;
                    return (
                      <Button
                        type="button"
                        variant="ghost"
                        key={route.provider}
                        aria-pressed={selected}
                        onClick={() => {
                          if (!selected) changeDraft({ ...draft, provider: route.provider, fallbacks: [] });
                        }}
                        className={modelChoiceClass(selected)}
                      >
                        <span className="grid min-w-0 flex-1 py-0.5">
                          <span className="flex flex-wrap items-baseline gap-x-2">
                            <strong className="text-sm font-medium">{providerNames[route.provider]}</strong>
                            {route.context !== 0 && <small className="text-xs text-muted-foreground">{contextFormat.format(route.context)} context</small>}
                          </span>
                          <small className="text-xs text-muted-foreground">
                            {formatRate(route.input)} input · {formatRate(route.output)} output
                            {route.cache !== route.input && " · " + formatRate(route.cache) + " cached input"}
                          </small>
                        </span>
                        {selected && <Check size={14} className="shrink-0 text-primary" aria-hidden="true" />}
                      </Button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="px-2 py-1 text-sm text-muted-foreground" role="status">This model has no available providers.</p>
            )}
            {fallbackOptions.length > 0 && (
              <details className="mt-1 border-t border-border">
                <summary className="min-h-11 cursor-pointer rounded-sm px-2 py-2 text-sm text-muted-foreground md:min-h-8 pointer-coarse:min-h-11">
                  Fallbacks <span className="text-xs">{draft.fallbacks.length ? `(${draft.fallbacks.length})` : "(off)"}</span>
                </summary>
                <div className="grid gap-1.5 px-2 pb-1.5">
                  <Label htmlFor={fallbackId + "-first"} className="text-xs">First fallback</Label>
                  <Select
                    id={fallbackId + "-first"}
                    className={routeControlClass}
                    value={draft.fallbacks[0] ?? ""}
                    onChange={(event) => {
                      const first = fallbackOptions.find((id) => id === event.target.value);
                      changeDraft({ ...draft, fallbacks: first ? [first] : [] });
                    }}
                  >
                    <option value="">None</option>
                    {fallbackOptions.map((id) => <option key={id} value={id}>{providerNames[id]}</option>)}
                  </Select>
                  {draft.fallbacks[0] && fallbackOptions.length > 1 && (
                    <>
                      <Label htmlFor={fallbackId + "-second"} className="text-xs">Second fallback</Label>
                      <Select
                        id={fallbackId + "-second"}
                        className={routeControlClass}
                        value={draft.fallbacks[1] ?? ""}
                        onChange={(event) => {
                          const first = draft.fallbacks[0];
                          const second = fallbackOptions.find((id) => id === event.target.value && id !== first);
                          changeDraft({ ...draft, fallbacks: second ? [first, second] : [first] });
                        }}
                      >
                        <option value="">None</option>
                        {fallbackOptions.filter((id) => id !== draft.fallbacks[0]).map((id) => <option key={id} value={id}>{providerNames[id]}</option>)}
                      </Select>
                    </>
                  )}
                  <p className="text-xs text-muted-foreground">Tried in order when a route is at capacity or rate-limits the request.</p>
                </div>
              </details>
            )}
          </section>
        )}
        <div className="flex shrink-0 justify-end gap-1 border-t border-border p-1.5">
          <PopoverClose asChild><Button variant="ghost" size="sm" className={routeControlClass}>Cancel</Button></PopoverClose>
          <Button type="button" size="sm" className={routeControlClass} disabled={disabled || !selectedRoute} onClick={applyRoute}>Use model</Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
