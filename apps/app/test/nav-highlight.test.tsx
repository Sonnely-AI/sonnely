// spec/app/nav.md, "Story: Move around"
// @vitest-environment happy-dom
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
import { afterEach, expect, it, vi } from "vitest";
import { ManagedRuntime } from "effect";
import { act } from "react";
import { createRoot } from "react-dom/client";
import type { Machine } from "../gen/app__nav.effect.vibe";
import { App, navigate } from "../src/web/App.tsx";
import { NavigationRuntime } from "../src/web/nav-runtime.ts";
import { readTheme, setTheme, themeKey } from "../src/web/areas/site/chrome.tsx";
import { nav } from "../src/web/nav.vibe";

class StubEventSource {
  static CLOSED = 2;
  static readonly streams = new Map<string, StubEventSource>();
  readonly url: string;
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((message: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(url: string) {
    this.url = url;
    StubEventSource.streams.set(new URL(url, location.origin).pathname, this);
  }
  close() {
    this.readyState = StubEventSource.CLOSED;
    const path = new URL(this.url, location.origin).pathname;
    if (StubEventSource.streams.get(path) === this) StubEventSource.streams.delete(path);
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
  const runtime: ManagedRuntime.ManagedRuntime<Machine, unknown> = ManagedRuntime.make(nav);
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  act(() => {
    root.render(
      <NavigationRuntime value={runtime}>
        <App path={location.pathname} />
      </NavigationRuntime>,
    );
  });
  mounted.push(() => {
    act(() => root.unmount());
    void runtime.dispose();
  });
  return { el, runtime };
}

async function eventually(check: () => void) {
  await vi.waitFor(check, { timeout: 5000 });
}

// spec/app/nav.md, "Story: Move around"
it("highlights the route just opened, not the one before", async () => {
  const { el, runtime } = renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Contact" });
    await navigate(runtime, { tag: "Models" });
  });
  await eventually(() => {
    const current = el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']");
    expect(current?.getAttribute("href")).toBe("/models");
  });
});

// spec/app/nav.md, "Story: Move around"
it("opens the Models pricing section from a retired pricing link", async () => {
  const { el } = renderApp("/pricing");
  await eventually(() => {
    expect([location.pathname, location.hash]).toEqual(["/models", "#pricing"]);
    expect(el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/models");
    expect(el.querySelector("#pricing #estimate")).not.toBeNull();
  });
});

it('cycles mobile themes and keeps the choice when navigating (spec/app/console/index.md, "Story: Choose how this device shows the console")', async () => {
  const previous = readTheme();
  const { el, runtime } = renderApp("/contact");
  const themeCycle = () => el.querySelector<HTMLButtonElement>('header [data-chrome-part="site-theme-cycle"]');
  try {
    const menu = el.querySelector<HTMLButtonElement>('header [data-chrome-part="mobile-menu-control"]');
    if (!menu) throw new Error("Expected the site menu control");
    act(() => {
      setTheme("system");
      menu.click();
    });
    await eventually(() => expect(themeCycle()?.dataset.themePos).toBe("system"));
    for (const theme of ["light", "dark", "system"]) {
      const button = themeCycle();
      if (!button) throw new Error("Expected a theme control");
      act(() => button.click());
      const root = document.documentElement.classList;
      expect([button.dataset.themePos, localStorage.getItem(themeKey), root.contains("light"), root.contains("dark")])
        .toEqual([theme, theme, theme === "light", theme === "dark"]);
    }
    await act(() => navigate(runtime, { tag: "Models" }));
    await eventually(() => expect(themeCycle()?.dataset.themePos).toBe("system"));
  } finally {
    act(() => setTheme(previous));
  }
});

// spec/app/nav.md, "Story: Move around"
it("keeps mobile site navigation operable through dismissal and route changes", async () => {
  const { el } = renderApp("/contact");
  function trigger() {
    const control = el.querySelector<HTMLButtonElement>('[data-chrome-part="mobile-menu-control"]');
    if (!control) throw new Error("Expected the site menu control");
    return control;
  }
  function openMenu() {
    act(() => trigger().click());
    expect(trigger().getAttribute("aria-expanded")).toBe("true");
  }
  function expectClosed() {
    expect(trigger().getAttribute("aria-expanded")).toBe("false");
    expect(el.querySelector('[data-chrome-part="nav-dismiss"]')).toBeNull();
  }
  await eventually(() => expect(trigger().getAttribute("aria-expanded")).toBe("false"));
  openMenu();
  const panelId = trigger().getAttribute("aria-controls");
  const panel = panelId && document.getElementById(panelId);
  const firstLink = panel && panel.querySelector<HTMLAnchorElement>('a[href="/models"]');
  expect(firstLink).toBeTruthy();
  if (!panel || !firstLink) throw new Error("Expected the navigation panel controlled by the menu");
  expect(trigger().compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

  act(() => {
    firstLink.focus();
    firstLink.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expectClosed();
  expect(document.activeElement).toBe(trigger());

  openMenu();
  const dismiss = el.querySelector<HTMLButtonElement>('[data-chrome-part="nav-dismiss"]');
  expect(dismiss?.tabIndex).toBe(-1);
  expect(dismiss?.getAttribute("aria-hidden")).toBe("true");
  act(() => dismiss?.click());
  expectClosed();
  expect(document.activeElement).toBe(trigger());

  openMenu();
  const pageLink = el.querySelector<HTMLAnchorElement>("main a[href]");
  if (!pageLink) throw new Error("Expected a link outside the site menu");
  act(() => {
    firstLink.focus();
    pageLink.focus();
  });
  expectClosed();
  expect(document.activeElement).toBe(pageLink);

  openMenu();
  act(() => firstLink.click());
  await eventually(() => {
    expect(location.pathname).toBe("/models");
    expectClosed();
  });

  openMenu();
  act(() => history.back());
  await eventually(() => {
    expect(location.pathname).toBe("/contact");
    expectClosed();
  });

  openMenu();
  act(() => el.querySelector<HTMLAnchorElement>('[data-chrome-part="site-header"] [data-chrome-part="brand"]')?.click());
  await eventually(() => {
    expect(location.pathname).toBe("/");
    expect(panel.isConnected).toBe(false);
  });
});

it('opens the consumer tools and returns from the developer workspace (spec/app/nav.md, "Story: Create from one composer")', async () => {
  const { el } = renderApp("/");
  const linkTo = (path: string) => el.querySelector<HTMLAnchorElement>(`a[href="${path}"]`);
  const expectPage = (path: string) => {
    expect(location.pathname + location.search).toBe(path);
    expect(el.querySelector("[data-navigation-path]")?.getAttribute("data-navigation-path")).toBe(path);
  };
  async function follow(path: string) {
    await eventually(() => expect(linkTo(path)).not.toBeNull());
    act(() => linkTo(path)?.click());
    await eventually(() => expectPage(path));
  }
  async function goBack(path: string) {
    act(() => history.back());
    await eventually(() => expectPage(path));
  }

  async function exerciseHistory() {
    const button = () => el.querySelector<HTMLButtonElement>('button[aria-label="History"]');
    await eventually(() => expect(button()).not.toBeNull());
    const trigger = button();
    if (!trigger) throw new Error("Expected the chat History control");
    act(() => trigger.click());
    const panel = el.querySelector<HTMLElement>("#playground-history");
    expect([panel?.hidden, document.activeElement]).toEqual([false, panel]);
    act(() => {
      panel?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect([panel?.hidden, document.activeElement]).toEqual([true, trigger]);
  }

  await follow("/chat?mode=image");
  await eventually(() => expect(el.querySelector<HTMLButtonElement>('button[aria-label^="Image model:"]')?.disabled).toBe(false));
  const input = el.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]');
  if (!input) throw new Error("Expected one message input");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(input, "Draft carried between tools");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await follow("/chat?mode=video");
  expect(el.querySelector('button[aria-label^="Video model:"]')).not.toBeNull();
  expect(el.querySelector('textarea[aria-label="Message"]')).toBe(input);
  expect(input.value).toBe("Draft carried between tools");
  await goBack("/chat?mode=image");
  await follow("/chat");
  const sessionPath = "/api/session/stream";
  const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
  const prompt = "A saved conversation";
  const answer = "This answer was already saved.";
  const saved = {
    active: "",
    model,
    threads: [{ id: "saved-chat", model, messages: [
      { role: "User", content: prompt, model },
      { role: "Assistant", content: answer, model },
    ] }],
  };
  const sendSnapshot = (path: string, state: unknown) => {
    const stream = StubEventSource.streams.get(path);
    if (!stream?.onmessage) throw new Error("Expected an active stream for " + path);
    act(() => stream.onmessage?.({ data: JSON.stringify(state) }));
  };
  const wallet = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
  await eventually(() => expect(StubEventSource.streams.get(sessionPath)?.onmessage).toBeTypeOf("function"));
  sendSnapshot(sessionPath, {
    tag: "SignedIn",
    wallet,
    sessions: [{ digest: "sidebar-fixture", createdAt: 1, expiresAt: Number.MAX_SAFE_INTEGER, state: "LoginActive", current: true }],
  });
  const opened: unknown[] = [];
  const originalFetch = globalThis.fetch;
  const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (resource, options) => {
    const request = new Request(resource, options);
    if (new URL(request.url).pathname === "/api/machines/console__chat" && request.method === "POST") {
      opened.push(await request.json());
      return Response.json({ ok: true, state: { ...saved, active: "saved-chat" } });
    }
    return originalFetch(resource, options);
  });
  try {
    const machinesPath = "/api/machines/stream";
    await eventually(() => expect(StubEventSource.streams.get(machinesPath)?.onmessage).toBeTypeOf("function"));
    sendSnapshot(machinesPath, { machine: "console__chat", state: saved });
    const sidebar = el.querySelector<HTMLElement>('[aria-label="Chats and gallery"]');
    const [chatsTab, galleryTab] = sidebar?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [];
    if (!sidebar || !chatsTab || !galleryTab) throw new Error("Expected the Chat workspace sidebar");
    expect(chatsTab.getAttribute("aria-selected")).toBe("true");
    const savedThread = () => sidebar.querySelector<HTMLButtonElement>(`button[aria-label="${prompt}"]`);
    await eventually(() => expect(savedThread()).not.toBeNull());
    act(() => savedThread()?.click());
    await eventually(() => expect(el.textContent).toContain(answer));
    expect(opened).toEqual([{ type: "open", id: "saved-chat" }]);
    act(() => {
      chatsTab.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    expect([galleryTab.getAttribute("aria-selected"), document.activeElement]).toEqual(["true", galleryTab]);
    act(() => sidebar.querySelector<HTMLButtonElement>('[aria-label="Collapse sidebar"]')?.click());
    expect(sidebar.querySelector('[role="tablist"]')).toBeNull();
    act(() => sidebar.querySelector<HTMLButtonElement>('[aria-label="Expand sidebar"]')?.click());
    expect(sidebar.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Gallery");
  } finally {
    fetchMock.mockRestore();
    sendSnapshot(sessionPath, { tag: "SignedOut" });
  }
  const searchTool = Array.from(el.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")).find(button => button.textContent.includes("Search docs"));
  const searchInput = el.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]');
  if (!searchTool || !searchInput) throw new Error("Expected the docs lookup tool");
  act(() => {
    searchTool.click();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(searchInput, "billing");
    searchInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => {
    el.querySelector<HTMLButtonElement>('button[type="submit"][aria-label="Search docs"]')?.click();
  });
  await eventually(() => expect(el.querySelector('[aria-label="Documentation search results"] a[href="/docs/billing"]')).not.toBeNull());
  await follow("/docs");
  await follow("/console/chat");
  const developerComposer = () => el.querySelector<HTMLTextAreaElement>('textarea[aria-label="Message"]');
  const endpointPicker = () => el.querySelector<HTMLSelectElement>("[data-playground-endpoint-picker] select");
  await eventually(() => {
    expect(developerComposer()).not.toBeNull();
    expect(endpointPicker()).not.toBeNull();
  });
  const developerDraft = developerComposer();
  const endpoint = endpointPicker();
  if (!developerDraft || !endpoint) throw new Error("Expected the Playground input and endpoint controls");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(developerDraft, "An unfinished developer prompt");
    developerDraft.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const selectEndpoint = (value: string) => act(() => {
    endpoint.value = value;
    endpoint.dispatchEvent(new Event("change", { bubbles: true }));
  });
  selectEndpoint("images/generations");
  const modelSelect = () => el.querySelector<HTMLButtonElement>('[data-playground-model-select] button');
  await eventually(() => expect(modelSelect()?.disabled).toBe(false));
  expect(developerDraft.closest("[data-playground-mode]")?.hasAttribute("hidden")).toBe(true);
  selectEndpoint("chat");
  await eventually(() => expect(developerDraft.closest("[data-playground-mode]")?.hasAttribute("hidden")).toBe(false));
  expect(developerComposer()).toBe(developerDraft);
  expect(developerDraft.value).toBe("An unfinished developer prompt");
  await exerciseHistory();
  await goBack("/docs");
  await goBack("/chat");
  await goBack("/chat?mode=image");
  await goBack("/");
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
  const { el, runtime } = renderApp("/contact");
  await act(async () => {
    await navigate(runtime, { tag: "Console", section: "Keys", area: "" });
  });
  const activeWorkspacePath = () => el.querySelector("nav[aria-label='Workspace navigation'] a[aria-current='page']")?.getAttribute("href");
  await eventually(() => expect(activeWorkspacePath()).toBe("/console/keys"));
  const jumpTo = el.querySelector<HTMLButtonElement>('button[aria-label^="Jump to"]');
  if (!jumpTo) throw new Error("Expected the Jump to control");
  act(() => jumpTo.click());
  const search = el.querySelector<HTMLInputElement>('dialog[aria-label="Quick navigation"] input[type=search]');
  if (!search) throw new Error("Expected the workspace search input");
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(search, "Request logs");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => {
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  expect(document.activeElement?.getAttribute("href")).toBe("/console/logs");
  act(() => {
    search.focus();
    search.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await eventually(() => expect([location.pathname, activeWorkspacePath()]).toEqual(["/console/logs", "/console/logs"]));
  act(() => {
    history.back();
  });
  await eventually(() => expect(activeWorkspacePath()).toBe("/console/keys"));
  act(() => {
    history.back();
  });
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/contact");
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
    await navigate(runtime, { tag: "Contact" });
  });
  await eventually(() => {
    expect(el.querySelector("nav[aria-label='Main navigation'] a[aria-current='page']")?.getAttribute("href")).toBe("/contact");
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
  await eventually(() => {
    const specializedLink = [...el.querySelectorAll<HTMLAnchorElement>("main a")]
      .find((link) => link.textContent === "specialized endpoints");
    expect(specializedLink && [specializedLink.pathname, specializedLink.hash])
      .toEqual(["/docs/api", "#specialized-inference"]);
  });
  for (const section of ["list-models", "request-limits", "specialized-inference"]) {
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

// spec/app/docs/index.md, "Story: Read the documentation"
it("dismisses keyboard search and returns to its input", async () => {
  const { el } = renderApp("/docs");
  const search = () => el.querySelector<HTMLInputElement>("input[type=search]");
  await eventually(() => expect(search()).not.toBeNull());
  const input = search();
  if (!input) throw new Error("Expected the documentation search input");
  act(() => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "Batch inference");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const results = () => el.querySelector("[data-docs-part=search-results]");
  await eventually(() => expect(results()).not.toBeNull());
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
  });
  expect(results()?.contains(document.activeElement)).toBe(true);
  act(() => {
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect([results(), document.activeElement, input.value]).toEqual([null, input, "Batch inference"]);
});

// spec/app/docs/index.md, "Story: Read the documentation"
it("opens a plaintext search result at its matched section", async () => {
  const { el } = renderApp("/docs");
  const input = el.querySelector<HTMLInputElement>("input[type=search]");
  if (!input) throw new Error("Expected the documentation search input");
  act(() => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "curl");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const result = () => el.querySelector<HTMLAnchorElement>("[data-docs-part=search-results] a");
  await eventually(() => {
    expect(result()?.getAttribute("href")).toBe("/docs/quickstart#find-a-model-id");
    expect(result()?.textContent).not.toMatch(/[`[\]]/);
  });
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  try {
    act(() => result()?.click());
    await eventually(() => {
      expect([location.pathname, location.hash, el.querySelector("#find-a-model-id")?.id])
        .toEqual(["/docs/quickstart", "#find-a-model-id", "find-a-model-id"]);
    });
  } finally {
    scrollIntoView.mockRestore();
  }
});

// spec/app/docs/index.md, "Story: Read the documentation"
it("finds guide slugs and TypeScript types in documentation search", async () => {
  const { el } = renderApp("/docs");
  const input = el.querySelector<HTMLInputElement>("input[type=search]");
  if (!input) throw new Error("Expected the documentation search input");
  const result = () => el.querySelector<HTMLAnchorElement>("[data-docs-part=search-results] a");
  const search = (value: string) => act(() => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  search("troubleshooting");
  await eventually(() => expect(result()?.getAttribute("href")).toBe("/docs/troubleshooting"));
  search("redacted_text: string");
  await eventually(() => {
    expect(result()?.getAttribute("href")).toBe("/docs/sdks#specialized-inference");
    expect(result()?.textContent).toContain("redacted_text: string");
  });
});

// spec/app/docs/index.md, "Story: Serve the documentation as markdown"
it("lets the browser open the guide's Markdown URL", async () => {
  const { el } = renderApp("/docs/quickstart");
  const link = () => el.querySelector<HTMLAnchorElement>('a[href="/llms.mdx/docs/quickstart/content.md"]');
  await eventually(() => expect(link()).not.toBeNull());
  let opensDocument = false;
  document.addEventListener("click", (event) => {
    opensDocument = !event.defaultPrevented;
    event.preventDefault();
  }, { once: true });
  act(() => link()?.click());
  expect(opensDocument).toBe(true);
});

// spec/app/nav.md, "Story: Move around"
it.each([
  ["/404", "/docs"],
  ["/models/nope", "/models"],
  ["/models/near-ai/%", "/models"],
  ["/docs/missing", "/docs"],
])("offers recovery for the missing page at %s", async (path, recoveryPath) => {
  const { el } = renderApp(path);
  const recoveryLink = () => el.querySelector<HTMLAnchorElement>(
    `section[aria-labelledby="notfound-recovery"] a[href="${recoveryPath}"]`,
  );
  await eventually(() => expect(recoveryLink()).not.toBeNull());
  expect(location.pathname).toBe(path);
  act(() => recoveryLink()?.click());
  await eventually(() => expect(location.pathname).toBe(recoveryPath));
});

// spec/app/nav.md, "Story: Move around"
it("keeps the hash of a cross-page link and scrolls to its element", async () => {
  const { el } = renderApp();
  const anchor = document.createElement("a");
  anchor.href = "/docs/api#specialized-inference";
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
        .toEqual(["/docs/api", "#specialized-inference", "specialized-inference", "specialized-inference"]);
    });
  } finally {
    scrollIntoView.mockRestore();
  }
});

// spec/app/nav.md, "Story: Move around"
it("drops the hash when navigating without one", async () => {
  const { runtime } = renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Docs" }, "#browse-guides");
    await navigate(runtime, { tag: "Contact" });
  });
  expect(location.pathname + location.hash).toBe("/contact");
});
