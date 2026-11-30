import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Select, Button, cn, Dialog, DialogContent, DialogTitle, DialogTrigger, fieldFocus, Label } from "@repo/ui";
import { SearchField } from "../../search.tsx";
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

const playgroundRouteTriggerClass = cn("grid h-auto max-w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center justify-start gap-2 rounded-lg px-2 py-1.5 text-left whitespace-normal", ([
  "[[data-console-playground]_&]:grid [[data-console-playground]_&]:grid-cols-[auto_minmax(0,_1fr)_auto] [[data-console-playground]_&]:items-center [[data-console-playground]_&]:gap-[9px] [[data-console-playground]_&]:max-w-full [[data-console-playground]_&]:min-w-0 [[data-console-playground]_&]:min-h-12 [[data-console-playground]_&]:[padding:5px_9px_5px_5px] [[data-console-playground]_&]:bg-transparent [[data-console-playground]_&]:border [[data-console-playground]_&]:border-transparent [[data-console-playground]_&]:rounded-sm [[data-console-playground]_&]:[text-align:start] [[data-console-playground]_&]:cursor-pointer",
  "[[data-console-playground]_&:disabled]:opacity-70 [[data-console-playground]_&:disabled]:cursor-default",
  "[[data-console-playground]_&_>_svg]:text-muted-foreground [[data-console-playground]_&_>_svg]:[margin-inline-start:4px]",
  "[[data-console-playground]_[data-chat-part='controls']_&]:[min-block-size:2.75rem]",
  "[[data-console-playground]_&:hover:not(:disabled)]:bg-secondary [[data-console-playground]_&:hover:not(:disabled)]:border-border",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&]:[block-size:3rem] [@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&]:grid-cols-[auto_minmax(0,_1fr)_auto]",
].join(" ")));

const playgroundRouteLabelClass = cn("grid min-w-0 flex-1 gap-0.5", ([
  "[[data-console-playground]_&]:grid [[data-console-playground]_&]:min-w-0 [[data-console-playground]_&]:gap-0.5",
  "[[data-console-playground]_&_strong]:text-[0.86rem] [[data-console-playground]_&_strong]:leading-[1.24] [[data-console-playground]_&_strong]:[overflow-wrap:anywhere]",
  "[[data-console-playground]_&_small]:text-muted-foreground [[data-console-playground]_&_small]:text-[0.73rem] [[data-console-playground]_&_small]:leading-[1.25]",
  "[@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&_strong]:overflow-hidden [@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&_strong]:[text-overflow:ellipsis] [@media(width<=700px)]:[[data-console-playground]_[data-chat-part='controls']_&_strong]:whitespace-nowrap",
].join(" ")));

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

const playgroundFallbackFieldClass2 = cn("grid gap-1.5", ([
  "[[data-playground-route-dialog]_&]:grid [[data-playground-route-dialog]_&]:min-w-0 [[data-playground-route-dialog]_&]:gap-1",
  "[[data-playground-route-dialog]_&_label]:block [[data-playground-route-dialog]_&_label]:border-0 [[data-playground-route-dialog]_&_label]:p-0 [[data-playground-route-dialog]_&_label]:min-h-0 [[data-playground-route-dialog]_&_label]:bg-transparent [[data-playground-route-dialog]_&_label]:text-[0.8rem]",
  "[[data-playground-route-dialog]_&_select]:min-h-11 [[data-playground-route-dialog]_&_select]:max-w-full",
].join(" ")));

function availableRoutes(model: ChatModel, providers: readonly ProviderId[]) {
  return providers.flatMap((provider) => providerRoute(model, provider) ?? []);
}

function ModelMark({ children }: { children: string }) {
  return (
    <span data-playground-model-mark className={cn("grid size-8 shrink-0 place-items-center rounded-md bg-accent font-mono text-xs font-semibold text-primary", "[[data-console-playground]_&]:grid [[data-console-playground]_&]:place-items-center [[data-console-playground]_&]:w-8 [[data-console-playground]_&]:h-8 [[data-console-playground]_&]:rounded-control [[data-console-playground]_&]:bg-accent [[data-console-playground]_&]:text-ring [[data-console-playground]_&]:font-mono [[data-console-playground]_&]:text-[0.83rem] [[data-console-playground]_&]:font-[660]")} aria-hidden="true">
      {children}
    </span>
  );
}

const fallbackSelectClass = cn(
  fieldFocus,
  "h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50",
);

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
  const [draftModel, setDraftModel] = useState(model);
  const [draftProvider, setDraftProvider] = useState(provider);
  const [draftFallbacks, setDraftFallbacks] = useState<ProviderId[]>([]);
  const [search, setSearch] = useState("");
  const current = models.find((item) => item.id === model) ?? models[0];
  const next = models.find((item) => item.id === draftModel) ?? models[0];
  const routes = availableRoutes(next, availableProviders);
  const selectedRoute = routes.find(({ provider }) => provider === draftProvider);
  const eligible = privateFailoverProviders(next, availableProviders);
  const fallbackOptions = eligible.includes(draftProvider) ? eligible.filter((id) => id !== draftProvider) : [];
  const searchQuery = search.trim().toLowerCase();
  const matches = models.filter((item) => `${item.name} ${item.id} ${item.type}`.toLowerCase().includes(searchQuery));
  const available = availableProviders.includes(provider) && Boolean(providerRoute(current, provider));

  function openPicker() {
    setDraftModel(model);
    setDraftProvider(provider);
    setDraftFallbacks(fallbacks.filter((id) => id !== provider));
    setSearch("");
  }

  function selectModel(choice: ChatModel) {
    setDraftModel(choice.id);
    setDraftFallbacks([]);
    const eligibleRoutes = availableRoutes(choice, availableProviders);
    if (!eligibleRoutes.some(({ provider }) => provider === draftProvider)) {
      setDraftProvider(eligibleRoutes[0]?.provider ?? choice.routes[0]?.provider ?? "near-ai");
    }
  }

  const choiceClass = (selected: boolean) =>
    cn(
      "h-auto w-full justify-start gap-3 rounded-lg border px-3 py-2 text-left whitespace-normal",
      selected ? "border-border bg-accent hover:bg-accent" : "border-transparent hover:bg-accent/70",
    );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          data-playground-route-trigger
          aria-description="Choose model and provider."
          aria-haspopup="dialog"
          onClick={openPicker}
          disabled={disabled}
          className={playgroundRouteTriggerClass}
        >
          <ModelMark>{current.mark}</ModelMark>
          <span data-playground-route-label className={playgroundRouteLabelClass}>
            <strong className="truncate text-sm font-medium">{current.name}</strong>
            <small className="truncate text-xs text-muted-foreground">
              {providerNames[provider]} · {current.type}
              {fallbacks.length > 0 ? " · Failover enabled" : ""}
              {available ? "" : " · unavailable"}
            </small>
          </span>
          <ChevronDown size={15} className="ml-1 text-muted-foreground" aria-hidden="true" />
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
            <SearchField value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a model" aria-label="Find a model" />
            <div data-playground-model-results className={playgroundModelResultsClass}>
              {matches.map((item) => {
                const selected = draftModel === item.id;
                return (
                  <Button type="button" variant="ghost" key={item.id} aria-pressed={selected} onClick={() => selectModel(item)} className={choiceClass(selected)}>
                    <ModelMark>{item.mark}</ModelMark>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <strong className="truncate text-sm font-medium">{item.name}</strong>
                      <small className="truncate text-xs text-muted-foreground">
                        {item.type} · {contextFormat.format(item.context)} context
                      </small>
                    </span>
                    {selected && <Check size={17} className="text-primary" aria-hidden="true" />}
                  </Button>
                );
              })}
              {matches.length === 0 && (
                <p className="px-2 py-3 text-sm text-muted-foreground" role="status">
                  No models match your search.
                </p>
              )}
            </div>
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
                    const selected = draftProvider === route.provider;
                    return (
                      <Button
                        type="button"
                        variant="ghost"
                        key={route.provider}
                        aria-pressed={selected}
                        onClick={() => {
                          setDraftProvider(route.provider);
                          setDraftFallbacks([]);
                        }}
                        className={choiceClass(selected)}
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
                    value={draftFallbacks[0] ?? ""}
                    onChange={(event) => {
                      const selected = fallbackOptions.find((id) => id === event.target.value);
                      setDraftFallbacks(selected ? [selected] : []);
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
                {draftFallbacks[0] && fallbackOptions.length > 1 && (
                  <div data-playground-fallback-field className={playgroundFallbackFieldClass2}>
                    <Label htmlFor="playground-second-fallback">Second fallback</Label>
                    <Select
                      id="playground-second-fallback"
                      className={fallbackSelectClass}
                      value={draftFallbacks[1] ?? ""}
                      onChange={(event) => {
                        const first = draftFallbacks[0];
                        const selected = fallbackOptions.find((id) => id === event.target.value && id !== first);
                        setDraftFallbacks(selected && first ? [first, selected] : first ? [first] : []);
                      }}
                    >
                      <option value="">None</option>
                      {fallbackOptions
                        .filter((id) => id !== draftFallbacks[0])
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
          <Button variant="outline" type="button" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={disabled || !selectedRoute}
            onClick={() => {
              if (!selectedRoute) return;
              onChange(draftModel, selectedRoute.provider, draftFallbacks.filter((id) => fallbackOptions.includes(id)));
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
