// spec/app/nav.md, "Story: Move around"
// @vitest-environment happy-dom
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
import { afterEach, expect, it, vi } from "vitest";
import { Layer, ManagedRuntime } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Machine } from "../gen/app__nav.effect.vibe";
import { App, navigate } from "../src/web/App.tsx";
import { nav } from "../src/web/nav.vibe";

class StubEventSource {
  static CLOSED = 2;
  readonly url: string;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(url: string) {
    this.url = url;
  }
  close() {
    this.readyState = StubEventSource.CLOSED;
  }
}

vi.stubGlobal("EventSource", StubEventSource);
vi.stubGlobal("fetch", () => Promise.resolve(new Response("not found", { status: 404 })));

const mounted: Array<() => void> = [];

afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
  document.body.replaceChildren();
  history.replaceState(null, "", "/");
  document.cookie = "sonnely_referral=; Path=/; Max-Age=0";
});

function renderApp(path = location.pathname, entryState: unknown = null) {
  history.replaceState(entryState, "", path);
  const runtime: ManagedRuntime.ManagedRuntime<Machine, unknown> = ManagedRuntime.make(
    Layer.provide(nav, KeyValueStore.layerMemory),
  );
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(<App runtime={runtime} path={location.pathname} />);
  });
  mounted.push(() => {
    act(() => root.unmount());
  });
  return { el, runtime };
}

async function eventually(check: () => void) {
  await act(async () => {
    await vi.waitFor(check);
  });
}

// spec/app/nav.md, "Story: Move around"
it("highlights the route just opened, not the one before", async () => {
  const { el, runtime } = renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Pricing" });
    await navigate(runtime, { tag: "Models" });
  });
  const current = el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']");
  expect(current?.getAttribute("href")).toBe("/models");
});

// spec/app/nav.md, "Story: Move around"
it("opens a public route at entry", async () => {
  const { el } = renderApp("/pricing");
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/pricing");
  });
});

// spec/app/nav.md, "Story: Move around"
it("opens a console route at entry", async () => {
  const { el } = renderApp("/console/keys");
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Workspace navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/console/keys");
  });
});

// spec/app/admin/referrals.md, "Story: Invite a wallet"
it("parks a console invite without losing other URL or history state", async () => {
  const entry = { selected: "links" };
  renderApp("/console?ref=parked-invite&view=compact#console-content", entry);
  await eventually(() => expect([
    location.search, location.hash, history.state, document.cookie,
  ]).toEqual(["?view=compact", "#console-content", entry, "sonnely_referral=parked-invite"]));
});

// spec/app/admin/referrals.md, "Story: Invite a wallet"
it("keeps an invite URL until the browser stores its cookie", async () => {
  const cookie = vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
  const query = "?ref=retry-invite&view=full";
  try {
    renderApp("/console/keys" + query);
    await eventually(() => {
      expect(document.querySelector("nav[aria-label='Workspace navigation']")).not.toBeNull();
    });
    expect([location.search, document.cookie]).toEqual([query, ""]);
    const url = location.pathname + location.search;
    mounted.pop()?.();
    cookie.mockRestore();
    renderApp(url);
    await eventually(() => expect([location.search, document.cookie])
      .toEqual(["?view=full", "sonnely_referral=retry-invite"]));
  } finally {
    cookie.mockRestore();
  }
});

// spec/app/nav.md, "Story: Move around"
it("uses browser history between public and console pages", async () => {
  const { el, runtime } = renderApp("/pricing");
  await act(async () => {
    await navigate(runtime, { tag: "Console", section: "Keys", area: "" });
  });
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Workspace navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/console/keys");
  });
  act(() => {
    history.back();
  });
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/pricing");
  });
  act(() => {
    history.forward();
  });
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Workspace navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/console/keys");
  });
});

// spec/app/nav.md, "Story: Move around"
it("returns to the request and reading position with the browser Back button", async () => {
  const originalEntry = { selected: "logs" };
  const requestedLog = "?request=req-navigation";
  const { el, runtime } = renderApp(`/console/logs${requestedLog}`, originalEntry);
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Workspace navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/console/logs");
  });
  scrollTo(0, 242);
  await act(async () => {
    await navigate(runtime, { tag: "Pricing" });
  });
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/pricing");
  });
  expect(scrollY).toBe(0);
  act(() => history.back());
  await eventually(() => {
    expect([
      location.pathname, location.search, scrollY,
      el.querySelector("nav[aria-label='Workspace navigation'] a[aria-current='page']")?.getAttribute("href"),
    ]).toEqual(["/console/logs", requestedLog, 242, "/console/logs"]);
    expect(history.state).toMatchObject(originalEntry);
  });
});

// spec/app/nav.md, "Story: Move around"
it("keeps the API reference mounted when the browser visits a section anchor", async () => {
  const { el, runtime } = renderApp("/");
  await act(async () => {
    await navigate(runtime, { tag: "Doc", slug: "api" });
  });
  for (const section of ["list-models", "request-limits"]) {
    await eventually(() => {
      expect(el.querySelector(`#${section}`)).not.toBeNull();
    });
    await act(async () => {
      history.pushState(null, "", `#${section}`);
      dispatchEvent(new PopStateEvent("popstate"));
      await runtime.context();
    });
    expect([location.pathname, location.hash, el.querySelector(`#${section}`)?.id])
      .toEqual(["/docs/api", `#${section}`, section]);
  }
});

// spec/app/nav.md, "Story: Move around"
it("renders the unknown route for a malformed encoded dynamic link", async () => {
  const { el } = renderApp("/models/near-ai/%");
  await eventually(() => {
    expect(el.querySelector('section[aria-labelledby="notfound-recovery"] a[href="/models"]')).not.toBeNull();
  });
});

// spec/app/nav.md, "Story: Move around"
it("keeps the hash of a cross-page link and scrolls to its element", async () => {
  const { el } = renderApp();
  const anchor = document.createElement("a");
  anchor.href = "/inference#evidence";
  el.appendChild(anchor);
  let scrolled = "";
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (this: Element) {
    scrolled = this.id;
  });
  try {
    act(() => {
      anchor.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    await eventually(() => {
      expect([location.pathname, location.hash, scrolled, document.activeElement?.id])
        .toEqual(["/inference", "#evidence", "evidence", "evidence"]);
    });
  } finally {
    scrollIntoView.mockRestore();
  }
});

// spec/app/nav.md, "Story: Move around"
it("drops the hash when navigating without one", async () => {
  const { runtime } = renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Inference" }, "#evidence");
    await navigate(runtime, { tag: "Pricing" });
  });
  expect(location.pathname + location.hash).toBe("/pricing");
});
