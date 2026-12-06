// spec/app/nav.md, "Story: Move around"; spec/app/docs/index.md, "Story: Read the documentation"
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Layer, ManagedRuntime } from "effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { HttpServer } from "effect/http";
import { generateKeyPairSigner } from "@solana/kit";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { docs } from "../gen/app__docs.ts";
import { catalog, type ProviderId } from "../gen/app__models.ts";
import { adminAreas } from "../src/web/areas/admin/areas.ts";
import { adminApi } from "../src/api/admin.vibe";
import { billingApi } from "../src/api/billing.vibe";
import { providerReconciliationApi } from "../src/api/billing/reconciliation.vibe";
import { heldReviewApi } from "../src/api/billing/reviews.vibe";
import { consoleApi } from "../src/api/console.vibe";
import { consumerGalleryApi } from "../src/api/consumer/gallery.vibe";
import { consumerVideoApi } from "../src/api/consumer/video.vibe";
import { docsApi } from "../src/api/docs.vibe";
import { gatewayApi } from "../src/api/gateway.vibe";
import { healthApi } from "../src/api/health.vibe";
import { keysApi } from "../src/api/keys.vibe";
import { payoutsApi } from "../src/api/payouts.vibe";
import { ratelimitApi } from "../src/api/ratelimit.vibe";
import { realtimeApi } from "../src/api/realtime.vibe";
import { sessionApi } from "../src/api/session.vibe";
import { siteApi } from "../src/api/site.vibe";
import { supportApi } from "../src/api/support.vibe";
import { teamsApi } from "../src/api/teams.vibe";
import { usageApi } from "../src/api/usage.vibe";
import { applicationState } from "../src/main.vibe";
import { listening, serve } from "../src/serve.vibe";
import { chatPath, consoleSectionSlugs } from "../src/web/routes.ts";

type Theme = "light" | "dark";
type Viewport = { width: number; height: number; mobile: boolean };
type RouteCase = { name: string; path: string; workspace: boolean; theme: Theme; viewport: Viewport };
type AxeNodeResult = { target: unknown };
type AxeViolation = { id: string; impact: string | null; description: string; nodes: AxeNodeResult[] };
type AxeResults = { violations: AxeViolation[] };

declare global {
  var axe: { run: (context: Document, options: { resultTypes: ["violations"] }) => Promise<AxeResults> } | undefined;
}

const desktop: Viewport = { width: 1440, height: 900, mobile: false };
const mobile: Viewport = { width: 390, height: 844, mobile: true };
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const providerSlugs: Record<ProviderId, string> = { NearAI: "near-ai", Phala: "phala", Tinfoil: "tinfoil" };

function modelDetailPath() {
  const model = catalog.find((entry) => entry.routes.length > 0) ?? catalog[0];
  return `/models/${providerSlugs[model.provider]}/${model.upstreamId}`;
}

const publicPaths = [
  ["home", "/"],
  ["composer-text", "/chat"],
  ["composer-image", chatPath("Image")],
  ["composer-video", "/video"],
  ["models", "/models"],
  ["model-detail", modelDetailPath()],
  ["status", "/status"],
  ["privacy", "/privacy"],
  ["terms", "/terms"],
  ["verify", "/verify"],
  ["contact", "/contact"],
  ["not-found", "/404"],
] as const;

function darkDesktopCases(paths: readonly (readonly [string, string])[], workspace: boolean): RouteCase[] {
  return paths.map(([name, path]) => ({ name, path, workspace, theme: "dark", viewport: desktop }));
}

const publicCases = [
  ...darkDesktopCases(publicPaths, false),
  { name: "home-light", path: "/", workspace: false, theme: "light", viewport: desktop },
  { name: "home-mobile-dark", path: "/", workspace: false, theme: "dark", viewport: mobile },
  { name: "models-light", path: "/models", workspace: false, theme: "light", viewport: desktop },
  { name: "model-detail-light", path: modelDetailPath(), workspace: false, theme: "light", viewport: desktop },
] satisfies RouteCase[];

const docPaths = docs.map((doc) => [doc.slug === "index" ? "docs-index" : `docs-${doc.slug}`, doc.slug === "index" ? "/docs" : `/docs/${doc.slug}`] as const);
const docsCases = [
  ...darkDesktopCases(docPaths, false),
  { name: "docs-sdks-mobile-light", path: "/docs/sdks", workspace: false, theme: "light", viewport: mobile },
  { name: "docs-sdks-mobile-dark", path: "/docs/sdks", workspace: false, theme: "dark", viewport: mobile },
  { name: "docs-providers-mobile-light", path: "/docs/providers", workspace: false, theme: "light", viewport: mobile },
] satisfies RouteCase[];

const consoleCases = [
  ...darkDesktopCases(consoleSectionSlugs.map((path) => [`console-${path}`, `/console/${path}`] as const), true),
  { name: "console-chat-mobile-dark", path: "/console/chat", workspace: true, theme: "dark", viewport: mobile },
] satisfies RouteCase[];

const adminCases = [
  ...darkDesktopCases(adminAreas.map((area) => [`admin-${area}`, `/console/admin${area === "overview" ? "" : `/${area}`}`] as const), true),
  { name: "admin-mobile-dark", path: "/console/admin", workspace: true, theme: "dark", viewport: mobile },
] satisfies RouteCase[];

const challengeBody = z.looseObject({ message: z.string() });
const verifyBody = z.looseObject({ wallet: z.string() });

async function postJson(origin: string, path: string, body: unknown, cookie?: string) {
  const response = await fetch(`${origin}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  expect(response.ok, `${path} returned ${response.status}`).toBe(true);
  return response;
}

function cookieHeader(headers: Headers, name: string) {
  const cookie = headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
  if (!cookie) throw new Error(`Missing ${name} cookie`);
  return cookie.split(";")[0];
}

async function signIn(origin: string) {
  const signer = await generateKeyPairSigner();
  const challengeResponse = await postJson(origin, "/api/session/challenge", { wallet: signer.address });
  const challenge = challengeBody.parse(await challengeResponse.json());
  const messageCookie = cookieHeader(challengeResponse.headers, "sonnely_challenge");
  const [signatures] = await signer.signMessages([{ content: new TextEncoder().encode(challenge.message), signatures: {} }]);
  const signature = Array.from(signatures[signer.address]);
  const verifyResponse = await postJson(origin, "/api/session/verify", { wallet: signer.address, signature }, messageCookie);
  verifyBody.parse(await verifyResponse.json());
  const sessionCookie = cookieHeader(verifyResponse.headers, "sonnely_session");
  const now = Date.now();
  const machine = (name: string, event: unknown) => postJson(origin, `/api/machines/${name}`, event, sessionCookie);
  await machine("admin", { type: "grant", wallet: signer.address, role: "Admin", at: now });
  await machine("console", { type: "saveProfile", name: "Ada Workspace", username: "ada_lovelace" });
  await machine("admin-crm", {
    type: "saveProfile",
    wallet: signer.address,
    name: "Ada Workspace",
    username: "ada_lovelace",
    joined: now - 86_400_000,
    onboarding: "later",
    termsVersion: "2026-11-21",
    termsAcceptedAt: now - 80_000_000,
    inviter: "",
    now,
  });
  return sessionCookie;
}

async function startLiveApp() {
  const dir = mkdtempSync(join(tmpdir(), "sonnely-a11y-"));
  const web = join(import.meta.dirname, "../dist/web");
  const api = Layer.mergeAll(
    ratelimitApi, healthApi, sessionApi, adminApi, billingApi, providerReconciliationApi, heldReviewApi, payoutsApi,
    siteApi, docsApi, gatewayApi, realtimeApi, keysApi, usageApi, supportApi,
    teamsApi, consoleApi, consumerVideoApi, consumerGalleryApi,
  );
  const databaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = "";
  try {
    const runtime = ManagedRuntime.make(
      serve(web, listening(0, "127.0.0.1"), api, applicationState(dir)).pipe(Layer.provide(NodeServices.layer)),
    );
    const { address } = await runtime.runPromise(HttpServer.HttpServer);
    if (!("port" in address)) throw new Error("Expected a loopback HTTP server");
    return {
      origin: `http://127.0.0.1:${address.port}`,
      close: async () => {
        await runtime.dispose();
        rmSync(dir, { recursive: true, force: true });
      },
    };
  } finally {
    if (databaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = databaseUrl;
  }
}

async function focusableCount(page: Page) {
  return page.evaluate(() => document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [tabindex]:not([tabindex='-1'])").length);
}

async function keyboardSmoke(page: Page) {
  const offenders = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[tabindex]")]
    .filter((element) => Number(element.getAttribute("tabindex")) > 0)
    .map((element) => element.tagName.toLowerCase()));
  expect(offenders).toEqual([]);
  const tabs = Math.min(await focusableCount(page), 8);
  const failures: string[] = [];
  for (let index = 0; index < tabs; index += 1) {
    await page.keyboard.press("Tab");
    const state = await page.evaluate(() => {
      const element = document.activeElement;
      if (!(element instanceof HTMLElement)) return null;
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        name: element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 60) ?? element.tagName.toLowerCase(),
        visible: rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none",
        indicated: style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0 || style.boxShadow !== "none",
      };
    });
    if (!state?.visible) failures.push(`tab stop ${index + 1} is not visible`);
    else if (!state.indicated) failures.push(`${state.name} has no visible focus indicator`);
  }
  expect(failures).toEqual([]);
}

async function auditPage(browser: Browser, origin: string, sessionCookie: string | undefined, route: RouteCase) {
  const context = await browser.newContext({
    viewport: { width: route.viewport.width, height: route.viewport.height },
    isMobile: route.viewport.mobile,
    colorScheme: route.theme,
  });
  await context.addInitScript((theme) => localStorage.setItem("sonnely.theme", theme), route.theme);
  if (sessionCookie) {
    const [name, value] = sessionCookie.split("=", 2);
    await context.addCookies([{ name, value, url: origin }]);
  }
  const page = await context.newPage();
  const response = await page.goto(`${origin}${route.path}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  expect(response?.status(), `HTTP status for ${route.path}`).toBe(route.path === "/404" ? 404 : 200);
  const content = page.locator('main:not([aria-busy="true"])').first();
  await content.waitFor({ timeout: 10_000 });
  await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 10_000 });
  if (route.path === "/console/billing") await page.locator("#buy-credits").waitFor({ timeout: 10_000 });
  await content.evaluate(async (main) => {
    await document.fonts.ready;
    const entering = main.getAnimations({ subtree: true }).filter((animation) =>
      Number.isFinite(animation.effect?.getComputedTiming().endTime) && (animation.pending || animation.playState === "running"),
    );
    await Promise.allSettled(entering.map((animation) => animation.finished));
  });
  await page.evaluate(axeSource);
  const results = await page.evaluate(async () => {
    if (!globalThis.axe) throw new Error("axe did not load");
    return globalThis.axe.run(document, { resultTypes: ["violations"] });
  });
  await keyboardSmoke(page);
  await context.close();
  return results.violations.flatMap((violation) => violation.nodes.map((node) => `${violation.id} (${violation.impact ?? "unknown"}): ${JSON.stringify(node.target)}`));
}

async function auditRoutes(browser: Browser, origin: string, sessionCookie: string | undefined, cases: readonly RouteCase[]) {
  const failures: string[] = [];
  for (const route of cases) {
    try {
      const violations = await auditPage(browser, origin, sessionCookie, route);
      failures.push(...violations.map((violation) => `${route.name}: ${violation}`));
    } catch (error) {
      failures.push(`${route.name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  expect(failures).toEqual([]);
}

describe.concurrent("live route accessibility", () => {
  let browser: Browser;
  let origin = "";
  let sessionCookie = "";
  let close = async () => {};

  beforeAll(async () => {
    const app = await startLiveApp();
    origin = app.origin;
    close = app.close;
    browser = await chromium.launch({ headless: true });
    sessionCookie = await signIn(origin);
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    await close();
  });

  it("audits public routes", async () => {
    await auditRoutes(browser, origin, undefined, publicCases);
  }, 120_000);

  it("audits documentation guides", async () => {
    await auditRoutes(browser, origin, undefined, docsCases);
  }, 120_000);

  it("audits workspace sections", async () => {
    await auditRoutes(browser, origin, sessionCookie, consoleCases);
  }, 120_000);

  it("audits admin areas", async () => {
    await auditRoutes(browser, origin, sessionCookie, adminCases);
  }, 120_000);

  it("audits live menu and command-palette states", async () => {
    const openContext = await browser.newContext({ viewport: { width: mobile.width, height: mobile.height }, isMobile: true, colorScheme: "dark" });
    await openContext.addInitScript(() => localStorage.setItem("sonnely.theme", "dark"));
    const publicPage = await openContext.newPage();
    await publicPage.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
    const menuButton = publicPage.getByRole("button", { name: /navigation/i }).first();
    await menuButton.click();
    const navigation = publicPage.getByRole("navigation").last();
    await navigation.waitFor({ state: "visible" });
    await publicPage.evaluate(axeSource);
    const menuScan = await publicPage.evaluate(async () => {
      if (!globalThis.axe) throw new Error("axe did not load");
      return globalThis.axe.run(document, { resultTypes: ["violations"] });
    });
    expect(menuScan.violations).toEqual([]);
    await publicPage.keyboard.press("Escape");
    expect(await menuButton.evaluate((element) => element === document.activeElement)).toBe(true);
    await openContext.close();

    const workspaceContext = await browser.newContext({ viewport: { width: desktop.width, height: desktop.height }, colorScheme: "dark" });
    await workspaceContext.addInitScript(() => localStorage.setItem("sonnely.theme", "dark"));
    const [name, value] = sessionCookie.split("=", 2);
    await workspaceContext.addCookies([{ name, value, url: origin }]);
    const workspacePage = await workspaceContext.newPage();
    await workspacePage.goto(`${origin}/console/chat`, { waitUntil: "domcontentloaded" });
    await workspacePage.locator("main").first().waitFor();
    await workspacePage.keyboard.press("Control+K");
    const commandDialog = workspacePage.getByRole("dialog");
    await commandDialog.waitFor({ state: "visible" });
    expect(await workspacePage.getByRole("searchbox").evaluate((element) => element === document.activeElement)).toBe(true);
    await workspacePage.evaluate(axeSource);
    const commandScan = await workspacePage.evaluate(async () => {
      if (!globalThis.axe) throw new Error("axe did not load");
      return globalThis.axe.run(document, { resultTypes: ["violations"] });
    });
    expect(commandScan.violations).toEqual([]);
    await workspacePage.keyboard.press("Escape");
    await commandDialog.waitFor({ state: "hidden" });
    expect(await commandDialog.count()).toBe(0);
    await workspaceContext.close();
  }, 60_000);
});
