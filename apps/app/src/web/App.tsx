// spec/app/nav.md, "Story: Move around"
import { Exit, ManagedRuntime } from "effect";
import { use, useCallback, useRef, useState } from "react";
import { useMachine } from "../../gen/app__nav.react.ts";
import type { Page } from "../../gen/app__nav.ts";
import { back, currentNavigation, nav, open } from "./nav.vibe";
import { NavigationRuntime, type NavRuntime } from "./nav-runtime.ts";
import { pageOf, pathOf, redirectOf } from "./routes.ts";
import { titleOf } from "./titles.ts";

export interface AreaModule {
  render(page: Page): React.ReactNode;
}

const areas = import.meta.glob<AreaModule>("./areas/*/index.tsx", { eager: true });

export interface AppProps {
  path: string;
}

type ScrollTarget = { path: string; hash: string; position?: number };

type BrowserScroll = {
  cancel(): void;
  reveal(target: ScrollTarget): void;
};

const browserScroll = new WeakMap<NavRuntime, BrowserScroll>();

function rememberScrollPosition() {
  const state: unknown = history.state;
  history.replaceState({ ...(state !== null && typeof state === "object" ? state : {}), sonnelyScrollY: scrollY }, "");
}

function savedScrollPosition(state: unknown) {
  if (state === null || typeof state !== "object" || !("sonnelyScrollY" in state)) return;
  const position = state.sonnelyScrollY;
  if (typeof position === "number" && Number.isFinite(position) && position >= 0) return position;
}

function attachBrowserNavigation(root: HTMLDivElement, runtime: NavRuntime, path: string, initialize: boolean) {
  const mounted = new AbortController();
  let pending: ScrollTarget | undefined;
  const observer = new MutationObserver(revealWhenRendered);

  function cancel() {
    pending = undefined;
    observer.disconnect();
  }

  function revealWhenRendered() {
    if (!pending || root.dataset.navigationPath !== pending.path || location.hash !== pending.hash) return;
    const { hash, position } = pending;
    if (position !== undefined || !hash) {
      cancel();
      scrollTo({ top: position ?? 0, behavior: "instant" });
      return;
    }
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    cancel();
    if (target instanceof HTMLElement) {
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
    target.scrollIntoView();
  }

  function reveal(target: ScrollTarget) {
    cancel();
    pending = target;
    revealWhenRendered();
    if (pending) observer.observe(root, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["data-navigation-path", "id"],
    });
  }

  async function visitHistory(event: PopStateEvent) {
    const address = location.href;
    const target = pageOf(location.pathname + location.search);
    const destination = { path: pathOf(target), hash: location.hash, position: savedScrollPosition(event.state) };
    cancel();
    const result = await runtime.runPromiseExit(currentNavigation());
    if (mounted.signal.aborted || address !== location.href) return;
    const state = Exit.isSuccess(result) ? result.value : undefined;
    if (state && pathOf(state.page) === destination.path) {
      if (destination.position !== undefined) reveal(destination);
      return;
    }
    const previous = state?.back[0];
    reveal(destination);
    const changed = await runtime.runPromiseExit(previous && pathOf(previous) === destination.path ? back() : open(target));
    if (Exit.isFailure(changed) && pending === destination) cancel();
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
    const url = new URL(anchor.href, location.href);
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    const destination = pageOf(url.pathname + url.search);
    if (destination.tag === "Unknown" || (url.search && (destination.tag !== "ConsumerChat" || url.searchParams.has("job")))) return;
    event.preventDefault();
    void navigate(runtime, destination, url.hash);
  }, { signal: mounted.signal });
  addEventListener("popstate", (event) => void visitHistory(event), { signal: mounted.signal });
  addEventListener("hashchange", () => {
    if (pending && pending.hash !== location.hash) cancel();
  }, { signal: mounted.signal });

  const scroll = { cancel, reveal };
  browserScroll.set(runtime, scroll);
  if (initialize) {
    const initialPath = path.includes("?") ? path : path + location.search;
    const redirect = redirectOf(initialPath);
    if (redirect === null) {
      void runtime.runPromiseExit(open(pageOf(initialPath)));
    } else {
      const target = new URL(redirect, location.href);
      if (!target.hash) target.hash = location.hash;
      history.replaceState(history.state, "", target);
      void runtime.runPromiseExit(open(pageOf(target.pathname + target.search)));
    }
  }
  if (location.hash) reveal({ path: pathOf(pageOf(location.pathname + location.search)), hash: location.hash });

  return () => {
    mounted.abort();
    cancel();
    if (browserScroll.get(runtime) === scroll) browserScroll.delete(runtime);
  };
}

/**
 * @model spec/app/nav.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function App({ path }: AppProps) {
  const runtime = use(NavigationRuntime);
  const [owned, setOwned] = useState<NavRuntime>();
  const attach = useCallback((node: HTMLDivElement | null) => {
    if (node === null || runtime !== null) return;
    const browserRuntime = ManagedRuntime.make(nav);
    setOwned(browserRuntime);
    return () => { void browserRuntime.dispose(); };
  }, [runtime]);
  const navigation = runtime ?? owned;
  return (
    <div ref={attach} className="contents">
      {navigation !== undefined && <AppNavigation runtime={navigation} path={path} />}
    </div>
  );
}

function AppNavigation({ runtime, path }: { runtime: NavRuntime; path: string }) {
  const { state } = useMachine(runtime);
  const openedRef = useRef<{ path: string; runtime: NavRuntime } | null>(null);
  const attach = useCallback((root: HTMLDivElement | null) => {
    if (!root) return;
    const previous = openedRef.current;
    const initialize = previous?.path !== path || previous.runtime !== runtime;
    if (initialize) openedRef.current = { path, runtime };
    return attachBrowserNavigation(root, runtime, path, initialize);
  }, [path, runtime]);

  let shown: React.ReactNode;
  if (state) {
    for (const area of Object.values(areas)) {
      const rendered = area.render(state.page);
      if (rendered !== null && rendered !== undefined) {
        shown = rendered;
        break;
      }
    }
  }
  return (
    <div ref={attach} className="contents" data-navigation-path={state && pathOf(state.page)}>
      {state && <title>{titleOf(state.page)}</title>}
      {state && (shown ?? (
        <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
          <h1 className="text-2xl font-semibold">Page not found</h1>
          <p className="text-muted-foreground">Nothing is at this address.</p>
        </main>
      ))}
    </div>
  );
}

export async function navigate(runtime: NavRuntime, page: Page, hash = "") {
  browserScroll.get(runtime)?.cancel();
  rememberScrollPosition();
  const exit = await runtime.runPromiseExit(open(page));
  if (Exit.isSuccess(exit)) {
    const path = pathOf(page);
    history.pushState(null, "", path + hash);
    const scroll = browserScroll.get(runtime);
    if (scroll) scroll.reveal({ path, hash });
    else if (!hash) scrollTo(0, 0);
  }
  return exit;
}
export function navigateWith(runtime: NavRuntime) {
  return (page: Page, hash = "") => navigate(runtime, page, hash);
}
