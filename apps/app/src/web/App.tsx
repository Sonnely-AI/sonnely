// spec/app/nav.md, "Story: Move around"
import { Exit, type ManagedRuntime } from "effect";
import { useCallback } from "react";
import type { Machine } from "../../gen/app__nav.effect.vibe";
import { useMachine } from "../../gen/app__nav.react.ts";
import type { Page } from "../../gen/app__nav.ts";
import { back, current, open } from "./nav.vibe";
import { pageOf, pathOf, redirectOf } from "./routes.ts";
import { NavigationContext } from "./shell/navigation.tsx";
import { titleOf } from "./titles.ts";

export interface AreaModule {
  render(page: Page): React.ReactNode;
}

const areas = import.meta.glob<AreaModule>("./areas/*/index.tsx", { eager: true });

export interface AppProps {
  runtime: ManagedRuntime.ManagedRuntime<Machine, unknown>;
}

function scrollToHash(hash: string): boolean {
  const target = document.getElementById(hash.slice(1));
  if (!target) return false;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  target.scrollIntoView();
  return true;
}

function jumpToHash(path: string, hash: string) {
  history.replaceState(history.state, "", path + hash);
  scrollToHash(hash);
}

let hashObserver: MutationObserver | undefined;

function scrollWhenPresent(hash: string) {
  if (!hash || scrollToHash(hash)) return;
  hashObserver?.disconnect();
  hashObserver = new MutationObserver(() => {
    if (scrollToHash(hash)) {
      hashObserver?.disconnect();
      hashObserver = undefined;
    }
  });
  hashObserver.observe(document.body, { childList: true, subtree: true });
}


let positionObserver: MutationObserver | undefined;

function historyScrollY() {
  const state = history.state as { sonnelyScrollY?: unknown } | null;
  return typeof state?.sonnelyScrollY === "number" && state.sonnelyScrollY > 0 ? state.sonnelyScrollY : undefined;
}

function rememberScrollPosition() {
  const state = (history.state ?? {}) as Record<string, unknown>;
  history.replaceState({ ...state, sonnelyScrollY: scrollY }, "", location.pathname + location.hash);
}

function scrollPositionWhenPresent(y: number) {
  positionObserver?.disconnect();
  positionObserver = new MutationObserver(() => {
    scrollTo(0, y);
    positionObserver?.disconnect();
    positionObserver = undefined;
  });
  positionObserver.observe(document.body, { childList: true, subtree: true });
  scrollTo(0, y);
}

function openApplicationPath(runtime: ManagedRuntime.ManagedRuntime<Machine, unknown>, path: string) {
  const url = new URL(path, location.href);
  if (url.origin !== location.origin || url.search) {
    window.location.assign(url.href);
    return;
  }
  void navigate(runtime, pageOf(url.pathname), url.hash);
}

export function App({ runtime }: AppProps) {
  const { state } = useMachine(runtime);
  const openPath = useCallback((path: string) => openApplicationPath(runtime, path), [runtime]);

  if (!state) return null;
  let shown: React.ReactNode;
  for (const key of Object.keys(areas)) {
    const rendered = areas[key].render(state.page);
    if (rendered !== null && rendered !== undefined) {
      shown = rendered;
      break;
    }
  }
  return (
    <NavigationContext value={openPath}>
      <title>{titleOf(state.page)}</title>
      {shown ?? (
        <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
          <h1 className="text-heading font-strong">Page not found</h1>
          <p className="text-muted-foreground">Nothing is at this address.</p>
        </main>
      )}
    </NavigationContext>
  );
}

export function installNavigation(runtime: ManagedRuntime.ManagedRuntime<Machine, unknown>, path: string) {
  const redirect = redirectOf(path);
  if (redirect !== null) history.replaceState(null, "", redirect + location.hash);
  void runtime.runPromiseExit(open(pageOf(location.pathname))).then((exit) => {
    if (Exit.isSuccess(exit) && location.hash) scrollWhenPresent(location.hash);
  });

  function onPopState() {
    void runtime.runPromiseExit(current()).then((exit) => {
      const state = Exit.isSuccess(exit) ? exit.value : undefined;
      if (state && pathOf(state.page) === pathOf(pageOf(location.pathname))) {
        if (location.hash) scrollWhenPresent(location.hash);
        else scrollTo(0, 0);
        return;
      }
      void runtime.runPromiseExit(back()).then((backExit) => {
        if (!Exit.isSuccess(backExit)) return;
        const savedScrollY = historyScrollY();
        if (savedScrollY !== undefined) scrollPositionWhenPresent(savedScrollY);
        else if (location.hash) scrollWhenPresent(location.hash);
      });
    });
  }

  function onClick(event: MouseEvent) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!anchor || anchor.target || anchor.hasAttribute("download")) return;
    const url = new URL(anchor.href, location.href);
    if (url.origin !== location.origin || url.search) return;
    event.preventDefault();
    openApplicationPath(runtime, anchor.href);
  }

  addEventListener("popstate", onPopState);
  document.addEventListener("click", onClick);
  return () => {
    removeEventListener("popstate", onPopState);
    document.removeEventListener("click", onClick);
    hashObserver?.disconnect();
    hashObserver = undefined;
    positionObserver?.disconnect();
    positionObserver = undefined;
  };
}

export async function navigate(runtime: ManagedRuntime.ManagedRuntime<Machine, unknown>, page: Page, hash = "") {
  const path = pathOf(page);
  if (path === pathOf(pageOf(location.pathname))) {
    if (hash) {
      jumpToHash(path, hash);
    } else {
      history.replaceState(history.state, "", path);
      scrollTo(0, 0);
    }
    return Exit.succeed(undefined);
  }
  const exit = await runtime.runPromiseExit(open(page));
  if (Exit.isSuccess(exit)) {
    rememberScrollPosition();
    history.pushState(null, "", path + hash);
    if (hash) scrollWhenPresent(hash);
    else scrollTo(0, 0);
  }
  return exit;
}
export function navigateWith(runtime: ManagedRuntime.ManagedRuntime<Machine, unknown>) {
  return (page: Page, hash = "") => navigate(runtime, page, hash);
}
