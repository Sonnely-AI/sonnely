// spec/app/docs/index.md, "Story: Read the documentation"
// @vitest-environment happy-dom
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
import { Layer, ManagedRuntime } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import type { Machine } from "../gen/app__nav.effect.vibe";
import { docs } from "../src/docs.ts";
import { App, navigate, preloadInitialArea } from "../src/web/App.tsx";
import { NavigationRuntime } from "../src/web/nav-runtime.ts";
import { nav } from "../src/web/nav.vibe";
import { DocsPage } from "../src/web/areas/docs/page.tsx";

const roots: Root[] = [];
const runtimes: ManagedRuntime.ManagedRuntime<Machine, unknown>[] = [];

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await act(async () => {
      root.unmount();
      await Promise.resolve();
    });
  }
  for (const runtime of runtimes.splice(0)) {
    await runtime.dispose();
  }
  document.body.innerHTML = "";
  history.pushState(null, "", "/");
});

async function renderDocs(slug: string) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => {
    root.render(<DocsPage slug={slug} />);
    await Promise.resolve();
  });
  return el;
}

function hrefsOf(el: Element, selector: string): (string | null)[] {
  return [...el.querySelectorAll(selector)].map((link) => link.getAttribute("href"));
}

const catalogHrefs = ["/docs", ...docs.filter((d) => d.slug !== "index").map((d) => `/docs/${d.slug}`)];

for (const [index, d] of docs.entries()) {
  // spec/app/docs/index.md, "Story: Move between guides"
  it(`renders ${d.slug} with catalog navigation`, async () => {
    const el = await renderDocs(d.slug);
    const previous = index === 0 ? null : `/docs${docs[index - 1].slug === "index" ? "" : `/${docs[index - 1].slug}`}`;
    const next = index + 1 === docs.length ? null : `/docs/${docs[index + 1].slug}`;
    expect({
      main: el.querySelector("main#docs-page") instanceof HTMLElement,
      article: el.querySelector("main article") instanceof HTMLElement,
      sidebar: hrefsOf(el, "nav[aria-label='Documentation'] a"),
      footer: hrefsOf(el, "article footer a"),
    }).toEqual({
      main: true,
      article: true,
      sidebar: catalogHrefs,
      footer: [previous, next].filter((href) => href !== null),
    });
  });
}

async function renderApp(path = "/") {
  const runtime: ManagedRuntime.ManagedRuntime<Machine, unknown> = ManagedRuntime.make(
    Layer.provide(nav, KeyValueStore.layerMemory),
  );
  runtimes.push(runtime);
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => {
    root.render(
      <NavigationRuntime value={runtime}>
        <App path={path} />
      </NavigationRuntime>,
    );
    await Promise.resolve();
  });
  return { el, runtime };
}

async function eventually(check: () => void) {
  await vi.waitFor(check, { timeout: 5000 });
}

// spec/app/nav.md, "Pages and console sections"
it("shows the missing-page screen for an unknown console section", async () => {
  await preloadInitialArea("/console/constructor");
  const { el } = await renderApp("/console/constructor");
  await eventually(() => expect(el.querySelector("main h1")?.textContent).toBe("Nothing is at this address."));
});

// spec/app/docs/index.md, "Story: Read the documentation"
it("opens a guide through real docs navigation", async () => {
  const { el, runtime } = await renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Docs" });
  });
  expect(location.pathname).toBe("/docs");
  await eventually(() => expect(el.querySelector("nav[aria-label='Documentation'] a[href='/docs/quickstart']")).not.toBeNull());
  const link = el.querySelector("nav[aria-label='Documentation'] a[href='/docs/quickstart']");
  if (!(link instanceof HTMLAnchorElement)) throw new Error("quickstart link did not render");
  act(() => {
    link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
  await expect.poll(() => location.pathname).toBe("/docs/quickstart");
  expect(el.querySelector("nav[aria-label='Documentation'] a[aria-current='page']")?.getAttribute("href")).toBe("/docs/quickstart");
});

it('filters models through the only search field (spec/app/models.md, "Story: Filter the catalog")', async () => {
  const { el, runtime } = await renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Models" });
  });
  await eventually(() => expect(el.querySelectorAll('input[type="search"][aria-label="Find a model"]')).toHaveLength(1));
  const fields = el.querySelectorAll<HTMLInputElement>('input[type="search"][aria-label="Find a model"]');
  const [search] = fields;
  const matches = () => el.querySelector('#model-rates [role="status"]')?.textContent;
  const searchFor = async (value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(search, value);
      search.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve();
    });
  };
  try {
    await searchFor("FLUX.2-klein-4B");
    await expect.poll(matches).toMatch(/^1 model /);
    await searchFor("record-absent-from-sonnely");
    await expect.poll(matches).toBe("no models match your filters");
  } finally {
    await searchFor("");
  }
});

it('quotes each provider when they share a model ID (spec/app/models.md, "A catalog entry is one provider model")', async () => {
  const { el, runtime } = await renderApp();
  await act(async () => {
    await navigate(runtime, { tag: "Models" }, "#estimate");
  });
  expect(location.pathname + location.hash).toBe("/models#estimate");
  await eventually(() => expect(el.querySelector("#estimate select")).not.toBeNull());
  const select = el.querySelector("#estimate select");
  if (!(select instanceof HTMLSelectElement)) throw new Error("The model catalog estimate picker did not render");

  for (const [label, charge] of [
    ["Qwen 3.8 27B · NEAR AI", "$0.001925"],
    ["Qwen 3.8 27B · Phala", "$0.00495"],
    ["DeepSeek V4.1 Flash · Tinfoil", "$0.008195"],
  ]) {
    const option = [...select.options].find((entry) => entry.textContent === label);
    if (!option) throw new Error(`Pricing route missing: ${label}`);
    act(() => {
      select.value = option.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect({ route: select.value, charge: el.querySelector("#estimate output")?.textContent }).toEqual({
      route: option.value,
      charge,
    });
  }
});
