import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type ViewportSize } from "playwright";
import { generateKeyPairSigner } from "@solana/kit";
import { z } from "zod";
import * as Console from "../../../../gen/app__console.ts";
import * as Crm from "../../../../gen/app__admin__crm.ts";
import * as Deposits from "../../../../gen/app__billing__deposits.ts";
import * as Ledger from "../../../../gen/app__billing__ledger.ts";
import * as Support from "../../../../gen/app__support.ts";
import * as Usage from "../../../../gen/app__usage.ts";
import "../../../support-model.ts";
import { adminAreas } from "./areas.ts";

const origin = new URL(process.env.BASE ?? "http://localhost:3117");
const base = origin.origin;
const out = process.env.SHOTS_DIR ?? "shots/after";
const signer = await generateKeyPairSigner();
const wallet = signer.address;
let cookie = "";
const now = Date.now();
const hour = 3_600_000;
const dayMs = 86_400_000;

const customerA = "7xKz91mQpNfVbR2sTwcYuHjD5eLgA8nB4vC6dE3fGhJk";
const customerB = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const customerC = "9mNsT4vXyZaBcDeFgHiJkLmNoPqRsTuVwXyZ12345678";

const challengeSchema = z.object({ message: z.string() });

type MachineWrite = ["console", Console.Event] | ["admin-crm", Crm.Event] | ["support", Support.Event]
  | ["usage", Usage.Event] | ["billing-ledger", Ledger.Event] | ["billing-deposits", Deposits.Event];

const state = {
  console: Console.initial,
  "admin-crm": Crm.initial,
  support: Support.initial,
  usage: Usage.initial,
  "billing-ledger": Ledger.initial,
  "billing-deposits": Deposits.initial,
};

function machine(...[name, event]: MachineWrite) {
  switch (name) {
    case "console": state.console = Console.step(state.console, event); break;
    case "admin-crm": state[name] = Crm.step(state[name], event); break;
    case "support": state[name] = Support.step(state[name], event); break;
    case "usage": state[name] = Usage.step(state[name], event, customerA); break;
    case "billing-ledger": state[name] = Ledger.step(state[name], event); break;
    case "billing-deposits": state[name] = Deposits.step(state[name], event); break;
  }
}

function parseJson(text: string): unknown {
  return JSON.parse(text) as unknown;
}

function cookieValue(header: string | null, name: string): string {
  const first = header?.split(";")[0];
  return first?.startsWith(`${name}=`) ? first : "";
}

async function signIn() {
  const challengeResponse = await fetch(`${base}/api/session/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  const challenge = challengeSchema.parse(parseJson(await challengeResponse.text()));
  const challengeCookie = cookieValue(challengeResponse.headers.get("set-cookie"), "sonnely_challenge");
  const signed = await signer.signMessages([{ content: new TextEncoder().encode(challenge.message), signatures: {} }]);
  const signedMessage = signed[0];
  if (signedMessage === undefined) throw new Error("wallet signer returned no signed message");
  const signatureBytes = signedMessage[signer.address];
  if (signatureBytes === undefined) throw new Error("wallet signer returned no signature for its address");
  const signature = Array.from(signatureBytes);
  const verifyResponse = await fetch(`${base}/api/session/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: challengeCookie },
    body: JSON.stringify({ wallet, signature }),
  });
  if (!verifyResponse.ok) throw new Error(`seed sign-in failed with HTTP ${verifyResponse.status}`);
  cookie = cookieValue(verifyResponse.headers.get("set-cookie"), "sonnely_session");
}

type Settlement = "complete" | "failed" | "pending" | "unreported";

function usageRow(id: string, model: string, provider: Usage.Provider, time: number, cost: number, settled: Settlement) {
  machine("usage", { type: "record", id, time, keyName: "Launch key", keyId: customerA, project: "project-demo", model, provider, cost });
  if (settled === "complete")
    machine("usage", { type: "charge", provider, id, input: 812, output: 348, cached: -1, cost, providerMs: 3210 });
  if (settled === "failed") machine("usage", { type: "release", id });
  if (settled === "unreported") machine("usage", { type: "unreported", provider, id, input: 812, output: 348, cost });
}

function seed() {
  machine("console", { type: "saveProfile", name: "Ada Operator", username: "ada_ops" });
  machine("admin-crm", {
    type: "saveProfile",
    wallet,
    name: "Ada Operator",
    username: "ada_ops",
    joined: now - 60 * dayMs,
    onboarding: "later",
    termsVersion: "2026-11-21",
    termsAcceptedAt: now - 60 * dayMs,
    inviter: "",
    now,
  });
  const profile = (w: string, name: string, username: string, joined: number) =>
    machine("admin-crm", {
      type: "saveProfile",
      wallet: w,
      name,
      username,
      joined,
      onboarding: "later",
      termsVersion: "2026-11-21",
      termsAcceptedAt: joined,
      inviter: "",
      now: joined,
    });
  profile(customerA, "Maya Chen", "maya_infer", now - 40 * dayMs);
  profile(customerB, "Rafael Sousa", "rafael_s", now - 12 * dayMs);
  profile(customerC, "", "", now - 2 * dayMs);

  machine("admin-crm", {
    type: "setFlag",
    activityId: crypto.randomUUID(),
    account: customerB,
    flag: "risk-review",
    note: "",
    admin: wallet,
    summary: "Flag 'risk-review' added",
    now,
  });
  machine("admin-crm", {
    type: "createTask",
    id: crypto.randomUUID(),
    activityId: crypto.randomUUID(),
    account: customerA,
    assignee: wallet,
    creator: wallet,
    title: "Review unusual spike in failed requests",
    dueAt: now - dayMs,
    summary: "Follow-up created",
    now,
  });
  machine("admin-crm", {
    type: "createTask",
    id: crypto.randomUUID(),
    activityId: crypto.randomUUID(),
    account: customerB,
    assignee: wallet,
    creator: wallet,
    title: "Confirm invoice contact for annual plan",
    dueAt: now + 3 * dayMs,
    summary: "Follow-up created",
    now,
  });

  const models = [
    "deepseek-ai/DeepSeek-V4.1-Flash-1017",
    "z-ai/glm-5.3-flash",
    "Qwen/Qwen3.6-35B-A3B-FP8",
    "Qwen/Qwen3.8-27B",
  ];
  let n = 0;
  for (let day = 0; day < 12; day++) {
    for (const model of models) {
      if ((day + model.length) % 3 === 0) continue;
      const time = now - day * dayMs - (n % 20) * hour;
      usageRow("req-seed-" + n++, model, day % 2 ? "NearAI" : "Phala", time, 1200 + (n % 7) * 300, "complete");
    }
  }
  usageRow("req-seed-failed-1", models[0], "NearAI", now - 5 * hour, 1400, "failed");
  usageRow("req-seed-failed-2", models[1], "Phala", now - 2 * hour, 900, "failed");
  usageRow("req-seed-pending-1", models[2], "NearAI", now - 8 * 60_000, 2200, "pending");
  usageRow("req-seed-unreported-1", models[3], "Tinfoil", now - 26 * hour, 1750, "unreported");

  machine("support", {
    type: "open",
    id: "ticket-aging",
    email: "maya@example.com",
    topic: "Settlement missing for a batch of DeepSeek requests",
    message: "Three requests from Tuesday show as pending in my logs but the credits are still held. Can you check the reconciliation?",
    wallet: customerA,
    now: now - 4 * dayMs,
  });
  machine("support", {
    type: "open",
    id: "ticket-recent",
    email: "rafael@example.com",
    topic: "How do I scope a key to one project?",
    message: "I want a key that can only spend from the production project budget.",
    wallet: customerB,
    now: now - 3 * hour,
  });
  machine("support", {
    type: "open",
    id: "ticket-progress",
    email: "team@example.com",
    topic: "Rate limits on Kimi K2",
    message: "We are hitting provider rate limits during peak hours.",
    wallet: customerC,
    now: now - 2 * dayMs,
  });
  machine("support", { type: "assignOwner", id: "ticket-progress", wallet, now: now - dayMs });
  machine("support", { type: "setState", id: "ticket-progress", status: "InProgress", now: now - dayMs });
  machine("support", {
    type: "staffReply",
    id: "ticket-progress",
    body: "We raised the burst limit with the provider; watching it for a day.",
    visibility: "Public",
    author: wallet,
    now: now - 20 * hour,
  });
  machine("support", {
    type: "open",
    id: "ticket-resolved",
    email: "maya@example.com",
    topic: "Invite link not credited",
    message: "My colleague signed up through my link but I do not see the referral.",
    wallet: customerA,
    now: now - 6 * dayMs,
  });
  machine("support", { type: "setState", id: "ticket-resolved", status: "Resolved", now: now - 5 * dayMs });

  const credits: ReadonlyArray<readonly [string, number]> = [
    [customerA, 250_000_000],
    [customerB, 40_000_000],
  ];
  for (const [w, amount] of credits) {
    machine("billing-ledger", { type: "credit", wallet: w, detail: "USDC deposit", amount });
  }
  machine("billing-ledger", { type: "charge", wallet: customerA, detail: "Inference spend", amount: 18_400_000 });

  const deposits: ReadonlyArray<readonly [string, string, number, number]> = [
    ["dep-seed-1", customerA, 250_000_000, now - 9 * dayMs],
    ["dep-seed-2", customerB, 40_000_000, now - 4 * dayMs],
  ];
  for (const [reference, w, amount, when] of deposits) {
    machine("billing-deposits", {
      type: "open",
      reference,
      wallet: w,
      asset: "USDC",
      amount,
      atomic: amount,
      createdAt: when,
      expiresAt: when + dayMs,
    });
    machine("billing-deposits", {
      type: "finalize",
      reference,
      signature: "seed-signature-" + reference,
      wallet: w,
      asset: "USDC",
      amount,
      atomic: amount,
      paidAt: when + hour,
    });
  }
}

const areas: readonly string[] = adminAreas.map((area) => area === "overview" ? "" : area);
const failures: string[] = [];

type Theme = "light" | "dark";
type ViewportName = "desktop" | "mobile";

const themes: readonly Theme[] = ["light", "dark"];
const viewports: ReadonlyArray<readonly [ViewportName, ViewportSize]> = [
  ["desktop", { width: 1440, height: 900 }],
  ["mobile", { width: 390, height: 844 }],
];

async function capture() {
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const theme of themes) {
      for (const [viewportName, viewport] of viewports) {
        const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
        const session = /^sonnely_session=(.+)$/u.exec(cookie)?.[1];
        if (session === undefined) throw new Error("A signed Sonnely session cookie is required.");
        await context.addCookies([{ name: "sonnely_session", value: session, url: base, httpOnly: true }]);
        await context.addInitScript((selectedTheme: Theme) => {
          window.localStorage.setItem("sonnely.theme", selectedTheme);
        }, theme);
        const page = await context.newPage();
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
        for (const area of areas) {
          const label = area || "overview";
          const path = "/console/admin" + (area ? "/" + area : "");
          await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 30_000 });
          await page.waitForTimeout(1200);
          await page.screenshot({ path: `${out}/${theme}-${viewportName}-${label}.png`, fullPage: true });
        }
        if (errors.length) failures.push(`${theme}-${viewportName}: ` + [...new Set(errors)].join(" | "));
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

function writeLine(line: string) {
  process.stdout.write(line + "\n");
}

function writeError(line: string) {
  process.stderr.write(line + "\n");
}

async function captureOrFail() {
  await capture();
  if (failures.length) {
    writeError("CONSOLE ERRORS:\n" + failures.join("\n"));
    process.exitCode = 1;
  }
}

if (process.argv.includes("--capture-only")) {
  cookie = process.env.COOKIE ?? "";
  await captureOrFail();
  writeLine(`captured to ${out}`);
} else {
  if (origin.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(origin.hostname) || !origin.port) {
    throw new Error("BASE must be a local HTTP origin with an explicit, unused port.");
  }
  const app = fileURLToPath(new URL("../../../../", import.meta.url));
  const distribution = await mkdtemp(join(tmpdir(), "sonnely-admin-fixture-"));
  const seedOnly = process.argv.includes("--seed-only");
  try {
    const builtApp = join(app, "dist");
    await cp(builtApp, distribution, { recursive: true, filter: (path) => path !== join(builtApp, "data") });
    await symlink(join(app, "node_modules"), join(distribution, "node_modules"), "dir");
    const data = join(distribution, "data");
    await mkdir(data, { recursive: true });
    seed();
    for (const [name, snapshot] of Object.entries(state)) {
      const key = name === "console" ? encodeURIComponent(`console:${wallet}`) : name;
      await writeFile(join(data, key), JSON.stringify(snapshot));
    }
    if (seedOnly) {
      writeLine(`Seeded disposable build at ${distribution}. Operator wallet ${wallet}.`);
    } else {
      const server = spawn(process.execPath, [join(distribution, "src/main.js")], {
        env: { PATH: process.env.PATH, PORT: origin.port, SONNELY_ADMIN_WALLETS: wallet },
        stdio: ["ignore", "pipe", "inherit"],
      });
      try {
        await new Promise<void>((resolve, reject) => {
          server.once("error", reject);
          server.once("exit", (code) => reject(new Error(`Fixture server exited during startup (${code ?? "signal"}).`)));
          server.stdout.on("data", (text: Buffer) => {
            if (text.toString().includes(`localhost:${origin.port}`)) resolve();
          });
        });
        await signIn();
        await captureOrFail();
        writeLine(`captured to ${out}`);
      } finally {
        server.kill();
      }
    }
  } finally {
    if (!seedOnly) await rm(distribution, { recursive: true, force: true });
  }
}
