import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type Page, type ViewportSize } from "playwright";
import { generateKeyPairSigner } from "@solana/kit";
import { z } from "zod";
import type { Section } from "../../../../gen/app__nav.ts";
import type { Event as SupportEvent } from "../../../../gen/app__support.ts";
import * as Crm from "../../../../gen/app__admin__crm.ts";
import * as Deposits from "../../../../gen/app__billing__deposits.ts";
import * as Ledger from "../../../../gen/app__billing__ledger.ts";
import * as Workspace from "../../../../gen/app__console.ts";
import * as ChatMachine from "../../../../gen/app__console__chat.ts";
import * as Keys from "../../../../gen/app__keys.ts";
import * as Teams from "../../../../gen/app__teams.ts";
import * as Usage from "../../../../gen/app__usage.ts";

const localOrigin = new URL(process.env.BASE ?? "http://localhost:3124");
if (localOrigin.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(localOrigin.hostname) || !localOrigin.port) {
  throw new Error("BASE must be a local HTTP origin with an explicit, unused port.");
}
const base = localOrigin.origin;
const out = process.env.SHOT_DIR ?? "shots/consolepolish";
const signer = await generateKeyPairSigner();
const wallet = signer.address;
let cookie = "";
const now = Date.now();
const hour = 3_600_000;
const dayMs = 86_400_000;
const runId = Math.random().toString(36).slice(2, 8);
const ticketId = "ticket-consolepolish-" + runId;

interface MachineEvents {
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
  const response = await fetch(`${base}/api/machines/${name}`, {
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
  const challengeResponse = await fetch(`${base}/api/session/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  const challengePayload: unknown = await challengeResponse.json();
  const challenge = challengeSchema.parse(challengePayload);
  const challengeCookie = cookieValue(challengeResponse.headers.get("set-cookie"), "sonnely_challenge");
  const [signatures] = await signer.signMessages([{ content: new TextEncoder().encode(challenge.message), signatures: {} }]);
  const signature = Array.from(signatures[signer.address]);
  const verifyResponse = await fetch(`${base}/api/session/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: challengeCookie },
    body: JSON.stringify({ wallet, signature }),
  });
  if (!verifyResponse.ok) throw new Error(`sign-in failed with HTTP ${verifyResponse.status}`);
  cookie = cookieValue(verifyResponse.headers.get("set-cookie"), "sonnely_session");
  if (!cookie) throw new Error("sign-in returned no session cookie");
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function seedStore(distribution: string) {
  const profile = Workspace.saveProfile(Workspace.initial, "Ada Workspace", "ada_lovelace");
  const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
  let chat = ChatMachine.send(ChatMachine.initial, "thread-consolepolish", model, "Summarize the settlement state of the production batch.");
  chat = ChatMachine.reply(chat, "thread-consolepolish", model, "Two requests are settled, one is pending provider confirmation, and none are under review.");
  const crm = Crm.saveProfile(Crm.initial, wallet, "Ada Workspace", "ada_lovelace", now - 30 * dayMs, "later", "2026-11-21", now - 30 * dayMs, "", now);

  const teamId = "team-consolepolish";
  const projectId = "project-consolepolish";
  let teams = Teams.createTeam(Teams.initial, teamId, "Core infrastructure", wallet, now - 20 * dayMs);
  teams = Teams.createProject(teams, teamId, projectId, wallet, "Production inference", 25_000_000);
  teams = Teams.holdProject(teams, projectId, 4_200_000);

  const keyId = "key-consolepolish";
  const fullKey = `sonnely_live_${runId}demo`;
  let keys = Keys.create(Keys.initial, wallet, keyId, "Launch key", fullKey.slice(0, 20), await sha256(fullKey), projectId, ["inference"], 12_000_000, 2_000_000, now + 20 * dayMs, now - 8 * dayMs);
  keys = Keys.recordUse(keys, wallet, keyId, 1_350_000, new Date(now).toISOString().slice(0, 10), now - hour);

  let usage = Usage.initial;
  usage = Usage.record(usage, wallet, "req-console-complete", now - 7_200_000, "Launch key", keyId, projectId, model, "NearAI", 12_480);
  usage = Usage.charge(usage, wallet, "req-console-complete", 812, 348, -1, 12_480, 3210, "NearAI");
  usage = Usage.record(usage, wallet, "req-console-failed", now - 18_000_000, "Launch key", keyId, projectId, model, "NearAI", 8_200);
  usage = Usage.release(usage, wallet, "req-console-failed");

  let ledger = Ledger.step(Ledger.initial, { type: "credit", wallet, detail: "USDC deposit", amount: 25_000_000 });
  ledger = Ledger.step(ledger, { type: "charge", wallet, detail: "Inference spend", amount: 1_350_000 });
  let deposits = Deposits.step(Deposits.initial, {
    type: "open",
    reference: "dep-consolepolish",
    wallet,
    asset: "USDC",
    amount: 25_000_000,
    atomic: 25_000_000,
    createdAt: now - 9 * dayMs,
    expiresAt: now - 8 * dayMs,
  });
  deposits = Deposits.step(deposits, {
    type: "finalize",
    reference: "dep-consolepolish",
    signature: "seed-signature-dep-consolepolish",
    wallet,
    asset: "USDC",
    amount: 25_000_000,
    atomic: 25_000_000,
    paidAt: now - 9 * dayMs + hour,
  });

  const data = join(distribution, "data");
  await mkdir(data, { recursive: true });
  for (const [name, state] of Object.entries({
    "admin-crm": crm,
    "billing-deposits": deposits,
    "billing-ledger": ledger,
    teams,
    usage,
    "workspace-keys": keys,
    [`console:${wallet}`]: profile,
    [`console__chat:${wallet}`]: chat,
  })) {
    await writeFile(join(data, encodeURIComponent(name)), JSON.stringify(state));
  }
}

async function seed() {
  await signIn();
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

const cookieDomain = localOrigin.hostname;

type ShotColorScheme = "light" | "dark";
type PageActions = (page: Page) => Promise<void>;

interface Shot {
  readonly name: string;
  readonly path: `/${string}`;
  readonly actions?: PageActions;
}

const sectionShots: Record<Section, readonly Shot[]> = {
  Chat: [
    { name: "chat", path: "/console/chat" },
    {
      name: "chat-model-picker",
      path: "/console/chat",
      actions: async (page) => {
        await page.locator("[data-playground-route-trigger]").first().click();
        await page.getByRole("dialog", { name: "Choose a model" }).waitFor();
      },
    },
  ],
  Catalog: [{ name: "models", path: "/console/models" }],
  Keys: [{ name: "keys", path: "/console/keys" }],
  Usage: [{ name: "usage", path: "/console/usage" }],
  Logs: [{ name: "logs", path: "/console/logs" }],
  Batch: [{ name: "batch", path: "/console/batch" }],
  Billing: [{ name: "billing", path: "/console/billing" }],
  Teams: [{ name: "teams", path: "/console/teams" }],
  Referrals: [{ name: "referrals", path: "/console/referrals" }],
  Support: [
    { name: "support", path: "/console/support" },
    {
      name: "support-thread",
      path: "/console/support",
      actions: async (page) => {
        await page.locator("[data-support='ticket'] summary").first().click();
        await page.locator("[data-support='ticket'][open]").first().waitFor();
      },
    },
  ],
  Settings: [{ name: "settings", path: "/console/settings" }],
  Admin: [{ name: "admin", path: "/console/admin" }],
};

const shots = Object.values(sectionShots).flat();

interface CaptureInput {
  browser: Browser;
  shot: Shot;
  viewport: ViewportSize;
  colorScheme: ShotColorScheme;
}

interface Measurement {
  clientWidth: number;
  scrollWidth: number;
  overflowPx: number;
}

async function measure(page: Page): Promise<Measurement> {
  return page.evaluate((): Measurement => {
    const width = document.documentElement.clientWidth;
    return {
      clientWidth: width,
      scrollWidth: document.documentElement.scrollWidth,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - width),
    };
  });
}

async function capture({ browser, shot, viewport, colorScheme }: CaptureInput) {
  const context = await browser.newContext({ viewport, colorScheme, reducedMotion: "reduce" });
  await context.addInitScript((scheme) => localStorage.setItem("sonnely.theme", scheme), colorScheme);
  const session = cookieParts(cookie);
  await context.addCookies([{ ...session, domain: cookieDomain, path: "/" }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (pageError) => errors.push(pageError.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`${message.text()} (${message.location().url})`);
  });
  await page.goto(base + shot.path, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.waitForSelector("[data-site-shell]", { state: "attached", timeout: 10_000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.waitForTimeout(800);
  if (shot.actions) await shot.actions(page);
  const tag = `${viewport.width > 500 ? "desktop" : "mobile"}-${colorScheme}`;
  await mkdir(`${out}/${tag}`, { recursive: true });
  await page.screenshot({ path: `${out}/${tag}/${shot.name}.png`, fullPage: false });
  const measurement = await measure(page);
  await context.close();
  return { errors, measurement };
}

const only = process.argv[2];
const pick = (name: string) => !only || name.startsWith(only);

async function captureAll() {
  await seed();
  const browser = await chromium.launch({ headless: true });
  const desktop: ViewportSize = { width: 1440, height: 900 };
  const mobile: ViewportSize = { width: 390, height: 844 };
  const colorSchemes: readonly ShotColorScheme[] = ["light", "dark"];
  const failures: string[] = [];
  try {
    for (const viewport of [desktop, mobile]) {
      for (const colorScheme of colorSchemes) {
        for (const shot of shots) {
          if (!pick(shot.name)) continue;
          const result = await capture({ browser, shot, viewport, colorScheme });
          const tag = `${viewport.width > 500 ? "desktop" : "mobile"}-${colorScheme}`;
          if (result.errors.length) failures.push(`${shot.name} ${tag}: ${[...new Set(result.errors)].join(" | ")}`);
          if (viewport.width <= 500 && result.measurement.overflowPx > 0) {
            failures.push(`${shot.name} ${tag}: horizontal overflow ${result.measurement.overflowPx}px`);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  if (failures.length) throw new Error(failures.join("\n"));
  process.stdout.write(`screenshots in ${out}\n`);
}

const app = fileURLToPath(new URL("../../../../", import.meta.url));
const distribution = await mkdtemp(join(tmpdir(), "sonnely-console-fixture-"));
try {
  const builtApp = join(app, "dist");
  await cp(builtApp, distribution, { recursive: true, filter: (path) => path !== join(builtApp, "data") });
  await symlink(join(app, "node_modules"), join(distribution, "node_modules"), "dir");
  await seedStore(distribution);
  const server = spawn(process.execPath, [join(distribution, "src/main.js")], {
    env: { PATH: process.env.PATH, PORT: localOrigin.port, SONNELY_ADMIN_WALLETS: wallet },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.once("exit", (code) => reject(new Error(`Fixture server exited during startup (${code ?? "signal"}).`)));
      server.stdout.on("data", (text: Buffer) => {
        if (text.toString().includes(`localhost:${localOrigin.port}`)) resolve();
      });
    });
    await captureAll();
  } finally {
    server.kill();
  }
} finally {
  await rm(distribution, { recursive: true, force: true });
}
