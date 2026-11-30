import { mkdir } from "node:fs/promises";
import { chromium, type Browser, type Page, type ViewportSize } from "playwright";
import { generateKeyPairSigner } from "@solana/kit";
import { z } from "zod";
import type { Event as AdminEvent } from "../../../../gen/app__admin.ts";
import type { Event as CrmEvent } from "../../../../gen/app__admin__crm.ts";
import type { Event as ConsoleEvent } from "../../../../gen/app__console.ts";
import type { Event as SupportEvent } from "../../../../gen/app__support.ts";

const backend = process.env.BACKEND_URL ?? "http://localhost:3010";
const base = process.env.WEB_URL ?? "http://localhost:5173";
const out = process.env.SHOT_DIR ?? "shots/consolepolish";
const signer = await generateKeyPairSigner();
const wallet = signer.address;
let cookie = "";
const now = Date.now();
const runId = Math.random().toString(36).slice(2, 8);
const ticketId = "ticket-consolepolish-" + runId;

interface MachineEvents {
  admin: AdminEvent;
  console: ConsoleEvent;
  "admin-crm": CrmEvent;
  support: SupportEvent;
}

const machineAnswerSchema = z.looseObject({
  ok: z.boolean(),
  error: z.string().optional(),
  state: z.unknown().optional(),
});

const challengeSchema = z.looseObject({
  message: z.string(),
});

async function machine<Name extends keyof MachineEvents>(name: Name, event: MachineEvents[Name]) {
  const response = await fetch(`${backend}/api/machines/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(event),
  });
  const payload: unknown = await response.json().catch(() => undefined);
  const parsed = machineAnswerSchema.safeParse(payload);
  const error = parsed.success ? parsed.data.error ?? "malformed response" : "malformed response";
  if (!parsed.success || !response.ok || !parsed.data.ok) {
    throw new Error(`${name} ${event.type} failed with HTTP ${response.status}: ${error}`);
  }
  return parsed.data;
}

function cookieValue(header: string | null, name: string) {
  const pattern = new RegExp("(?:^|,)\\s*(" + name + "=[^;,]+)");
  return pattern.exec(header ?? "")?.[1] ?? "";
}

function cookieParts(header: string) {
  const separator = header.indexOf("=");
  if (separator <= 0 || separator === header.length - 1) throw new Error("sign-in returned a malformed session cookie");
  return { name: header.slice(0, separator), value: header.slice(separator + 1) };
}

async function signIn() {
  const challengeResponse = await fetch(`${backend}/api/session/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  const challengePayload: unknown = await challengeResponse.json();
  const challenge = challengeSchema.parse(challengePayload);
  const challengeCookie = cookieValue(challengeResponse.headers.get("set-cookie"), "sonnely_challenge");
  const [signatures] = await signer.signMessages([{ content: new TextEncoder().encode(challenge.message), signatures: {} }]);
  const signature = Array.from(signatures[signer.address]);
  const verifyResponse = await fetch(`${backend}/api/session/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: challengeCookie },
    body: JSON.stringify({ wallet, signature }),
  });
  if (!verifyResponse.ok) throw new Error(`sign-in failed with HTTP ${verifyResponse.status}`);
  cookie = cookieValue(verifyResponse.headers.get("set-cookie"), "sonnely_session");
  if (!cookie) throw new Error("sign-in returned no session cookie");
}

async function seed() {
  await signIn();
  await machine("admin", { type: "grant", wallet, role: "Admin", at: now });
  await machine("console", { type: "saveProfile", name: "Ada Workspace", username: "ada_lovelace" });
  await machine("admin-crm", {
    type: "saveProfile",
    wallet,
    name: "Ada Workspace",
    username: "ada_lovelace",
    joined: now - 10 * 86_400_000,
    onboarding: "later",
    termsVersion: "2026-11-21",
    termsAcceptedAt: now - 9 * 86_400_000,
    inviter: "",
    now,
  });
  await machine("support", {
    type: "open",
    id: ticketId,
    wallet,
    email: "ada@example.com",
    topic: "Workspace support",
    message: "The project dashboard is missing a settled request.",
    now: now - 3_600_000,
  });
  await machine("support", {
    type: "staffReply",
    id: ticketId,
    body: "We are checking the settlement pipeline and will update the request here.",
    visibility: "Public",
    author: "staff",
    now: now - 1_800_000,
  });
  await machine("support", { type: "setState", id: ticketId, status: "InProgress", now: now - 1_700_000 });
  await machine("support", {
    type: "open",
    id: "ticket-consolepolish-second-" + runId,
    wallet,
    email: "ada@example.com",
    topic: "Billing",
    message: "Does the batch endpoint bill cached tokens at the input rate?",
    now: now - 90_000,
  });
}

const cookieDomain = new URL(base).hostname;

type ShotColorScheme = "light" | "dark";
type PageActions = (page: Page) => Promise<void>;

interface CaptureInput {
  browser: Browser;
  name: string;
  path: string;
  actions?: PageActions;
  viewport: ViewportSize;
  colorScheme: ShotColorScheme;
}

async function capture({ browser, name, path, actions, viewport, colorScheme }: CaptureInput) {
  const context = await browser.newContext({ viewport, colorScheme });
  await context.addInitScript((scheme) => localStorage.setItem("sonnely.theme", scheme), colorScheme);
  const session = cookieParts(cookie);
  await context.addCookies([{ ...session, domain: cookieDomain, path: "/" }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (pageError) => errors.push(pageError.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForTimeout(800);
  if (actions) await actions(page);
  const tag = `${viewport.width > 500 ? "desktop" : "mobile"}-${colorScheme}`;
  await mkdir(`${out}/${tag}`, { recursive: true });
  await page.screenshot({ path: `${out}/${tag}/${name}.png`, fullPage: false });
  if (errors.length) process.stderr.write(`console errors on ${name} (${tag}):\n` + [...new Set(errors)].join("\n") + "\n");
  await context.close();
}

const only = process.argv[2];
const pick = (name: string) => !only || name.startsWith(only);

await seed();
const browser = await chromium.launch({ headless: true });
const desktop: ViewportSize = { width: 1440, height: 900 };
const mobile: ViewportSize = { width: 390, height: 844 };
const colorSchemes: readonly ShotColorScheme[] = ["light", "dark"];

for (const viewport of [desktop, mobile]) {
  for (const colorScheme of colorSchemes) {
    const run = async (name: string, path: string, actions?: PageActions) => {
      if (pick(name)) await capture({ browser, name, path, actions, viewport, colorScheme });
    };
    await run("chat", "/console/chat");
    await run("chat-model-picker", "/console/chat", async (page) => {
      await page.locator("[data-playground-route-trigger]").first().click();
      await page.getByRole("dialog", { name: "Choose a model" }).waitFor();
    });
    await run("models", "/console/models");
    await run("support", "/console/support");
    await run("support-thread", "/console/support", async (page) => {
      await page.locator("[data-support='ticket'] summary").first().click();
      await page.waitForTimeout(300);
    });
    await run("settings", "/console/settings");
  }
}
await browser.close();
process.stdout.write(`screenshots in ${out}\n`);
