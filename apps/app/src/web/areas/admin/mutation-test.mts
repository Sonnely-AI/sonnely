import assert from "node:assert/strict";
import { chromium } from "playwright";
import { generateKeyPairSigner } from "@solana/kit";
import { z } from "zod";
import type { Event as AdminEvent } from "../../../../gen/app__admin.ts";
import type { Event as CrmEvent } from "../../../../gen/app__admin__crm.ts";
import type { Event as ConsoleEvent } from "../../../../gen/app__console.ts";
import type { Event as SupportEvent } from "../../../../gen/app__support.ts";

interface FixtureEvents {
  admin: AdminEvent;
  "admin-crm": CrmEvent;
  console: ConsoleEvent;
  support: SupportEvent;
}

const origin = new URL(process.env.BASE ?? "http://localhost:3117");
if (origin.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(origin.hostname)) {
  throw new Error("BASE must point to a disposable local HTTP instance.");
}
const signer = await generateKeyPairSigner();
const wallet = signer.address;
const now = Date.now();
const topic = `Mutation check ${now}`;
const challengeSchema = z.object({ message: z.string() });

async function post(path: string, body: object, cookie = "") {
  const response = await fetch(new URL(path, origin), {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status} ${await response.text()}`);
  return response;
}

function sessionCookie(response: Response, name: string): string {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`))?.split(";")[0];
  if (cookie === undefined) throw new Error(`Missing ${name} cookie`);
  return cookie;
}

async function signIn() {
  const challenge = await post("/api/session/challenge", { wallet });
  const { message } = challengeSchema.parse(await challenge.json());
  const signed = await signer.signMessages([{ content: new TextEncoder().encode(message), signatures: {} }]);
  const bytes = signed[0]?.[wallet];
  if (bytes === undefined) throw new Error("Fixture wallet produced no signature");
  const verified = await post("/api/session/verify", { wallet, signature: Array.from(bytes) }, sessionCookie(challenge, "sonnely_challenge"));
  return sessionCookie(verified, "sonnely_session");
}

const cookie = await signIn();
async function machine<Name extends keyof FixtureEvents>(name: Name, event: FixtureEvents[Name]) {
  await post(`/api/machines/${name}`, event, cookie);
}

await machine("admin", { type: "grant", wallet, role: "Admin", at: now });
await machine("console", { type: "saveProfile", name: "Mutation Operator", username: "mut_op" });
await machine("admin-crm", {
  type: "saveProfile", wallet, name: "Mutation Operator", username: "mut_op", joined: now,
  onboarding: "later", termsVersion: "2026-11-21", termsAcceptedAt: now, inviter: "", now,
});
await machine("support", {
  type: "open", id: crypto.randomUUID(), wallet, topic, email: "operator@example.invalid",
  message: "The disposable fixture starts with one open request.", now,
});

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await context.addCookies([{ name: "sonnely_session", value: cookie.slice("sonnely_session=".length), url: origin.origin }]);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(new URL("/console/admin/support", origin).href, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: new RegExp(topic) }).click();
  const support = page.getByRole("region", { name: "Support conversation" });
  const reply = `Mutation-test reply ${now}`;
  await support.getByRole("textbox", { name: "Reply" }).fill(reply);
  await support.getByRole("button", { name: "Send reply" }).click();
  await support.getByText(reply, { exact: true }).waitFor();
  await support.getByLabel("Status", { exact: true }).selectOption("in_progress");
  await support.getByLabel("Assignment", { exact: true }).selectOption("claim");
  const assigned = page.waitForResponse((response) => response.url().endsWith("/api/machines/support") && response.request().method() === "POST", { timeout: 8_000 });
  await support.getByRole("button", { name: "Save request" }).click();
  const assignment = await assigned;
  if (!assignment.ok()) throw new Error(`Support assignment returned HTTP ${assignment.status()}: ${await assignment.text()}`);
  await support.getByText("In progress", { exact: true }).and(support.locator("span")).waitFor({ timeout: 8_000 }).catch(async (error: unknown) => {
    const description = await support.getByRole("alert").allTextContents();
    throw new Error(`Support update did not appear: ${description.join(" ")}`, { cause: error });
  });
  await support.getByText(/assigned to/i).first().waitFor();
  await support.getByRole("button", { name: "Open customer" }).click();

  const customer = page.getByRole("region", { name: "Customer workspace" });
  await customer.getByRole("tab", { name: /Notes & tasks/ }).click();
  const notes = customer.locator("summary").filter({ hasText: /^Notes$/u });
  const open = await notes.evaluate((node) => node.parentElement instanceof HTMLDetailsElement && node.parentElement.open);
  if (!open) await notes.click();
  const note = `Mutation-test note ${now}`;
  await customer.locator("textarea[name='note']").fill(note);
  await customer.getByRole("button", { name: "Add note" }).click();
  await customer.getByRole("tab", { name: "Activity" }).click();
  await customer.getByText(note, { exact: true }).waitFor();
  await customer.getByLabel("Balance adjustment in USD").fill("12.50");
  await customer.getByLabel("Evidence note").fill(`mutation-test-${now}`);
  await customer.getByRole("button", { name: "Apply audited adjustment" }).click();
  await customer.getByText("Balance adjustment applied and written to the audit log.").waitFor();
  assert.deepEqual(errors, []);
  process.stdout.write("Support reply, assignment, customer note, and audited balance adjustment passed.\n");
} finally {
  await browser.close();
}
