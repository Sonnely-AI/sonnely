import { spawn } from "node:child_process";
import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type BrowserContext, type Page } from "playwright";
import { generateKeyPairSigner } from "@solana/kit";
import { z } from "zod";
import * as Crm from "../../../../gen/app__admin__crm.ts";
import * as Keys from "../../../../gen/app__keys.ts";
import * as Teams from "../../../../gen/app__teams.ts";
import * as Usage from "../../../../gen/app__usage.ts";

const machineReplySchema = z.looseObject({
  ok: z.boolean().optional(),
  error: z.string().optional(),
});

type MachineReply = z.infer<typeof machineReplySchema>;

const challengeSchema = z.looseObject({ message: z.string().min(1) });

const workspaceKeysStateSchema = z.looseObject({
  keys: z.array(z.looseObject({
    id: z.string(),
    label: z.string(),
    status: z.enum(["Active", "Revoked"]),
  })),
});

type ThemeName = "light" | "dark";
type ViewportName = "desktop" | "mobile";
type ShotState = "teams" | "teams-empty" | "teams-project-settings" | "teams-invite" | "teams-archive-dialog" | "teams-key-created";

interface OverflowOffender {
  tag: string;
  className: string;
  left: number;
  right: number;
}

interface LayoutMeasurement {
  viewport: number;
  clientWidth: number;
  scrollWidth: number;
  overflow: number;
  offenders: OverflowOffender[];
}

type InteractionCheck =
  | { name: string; ok: true }
  | { name: string; ok: false; error: string };

type MeasurementEntry = LayoutMeasurement | InteractionCheck[];

const localOrigin = new URL(process.env.BASE ?? "http://localhost:3108");
if (localOrigin.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(localOrigin.hostname) || !localOrigin.port) {
  throw new Error("BASE must be a local HTTP origin with an explicit, unused port.");
}
const base = localOrigin.origin;
const out = process.env.SHOT_DIR ?? "shots/teamsdesign";
const phase = process.env.PHASE ?? "before";
const signer = await generateKeyPairSigner();
const wallet = signer.address;
const member = (await generateKeyPairSigner()).address;
const adminMember = (await generateKeyPairSigner()).address;
const inviter = (await generateKeyPairSigner()).address;
const runId = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
const teamId = `team-${runId}`;
const emptyTeamId = `empty-${runId}`;
const inviterTeamId = `inviter-${runId}`;
const projectId = `project-${runId}`;
const keyId = `key-${runId}`;
const now = Date.now();
const dayMs = 86_400_000;
const budget = 25_000_000;
const spent = 4_200_000;
let cookie = "";

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (text === "") return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function machineReply(input: unknown): MachineReply | undefined {
  const parsed = machineReplySchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

async function revokeKey(id: string) {
  const name = "workspace-keys";
  const event = { type: "revoke", id };
  const response = await fetch(`${base}/api/machines/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(event),
  });
  const payload = machineReply(await readJson(response));
  if (!response.ok || payload?.ok === false) {
    throw new Error(`${name} ${event.type} failed with HTTP ${response.status}: ${payload?.error ?? "no response"}`);
  }
  if (payload === undefined) throw new Error(`${name} ${event.type} returned no machine response`);
  return payload;
}

async function machineState<T>(name: string, parse: (input: unknown) => T | undefined): Promise<T> {
  const response = await fetch(`${base}/api/machines/${name}`, { headers: { cookie } });
  if (!response.ok) throw new Error(`${name} state failed with HTTP ${response.status}`);
  const state = parse(await readJson(response));
  if (state === undefined) throw new Error(`${name} state returned an unexpected response`);
  return state;
}

function parseWorkspaceKeysState(input: unknown): z.infer<typeof workspaceKeysStateSchema> | undefined {
  const parsed = workspaceKeysStateSchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}

function cookieValue(header: string | null, name: string): string {
  const pattern = new RegExp("(?:^|,)\\s*(" + name + "=[^;,]+)");
  return pattern.exec(header ?? "")?.[1] ?? "";
}

async function signIn() {
  const challengeResponse = await fetch(`${base}/api/session/challenge`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  const challenge = challengeSchema.safeParse(await readJson(challengeResponse));
  if (!challenge.success) throw new Error(`seed sign-in challenge returned an unexpected response with HTTP ${challengeResponse.status}`);
  const challengeCookie = cookieValue(challengeResponse.headers.get("set-cookie"), "sonnely_challenge");
  const signed = await signer.signMessages([{ content: new TextEncoder().encode(challenge.data.message), signatures: {} }]);
  const signatureBytes = signed[0]?.[signer.address];
  if (signatureBytes === undefined) throw new Error("seed sign-in produced no wallet signature");
  const signature = Array.from(signatureBytes);
  const verifyResponse = await fetch(`${base}/api/session/verify`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: challengeCookie },
    body: JSON.stringify({ wallet, signature }),
  });
  if (!verifyResponse.ok) throw new Error(`seed sign-in failed with HTTP ${verifyResponse.status}`);
  cookie = cookieValue(verifyResponse.headers.get("set-cookie"), "sonnely_session");
  if (!cookie) throw new Error("seed sign-in returned no session cookie");
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function seedStore(distribution: string) {
  let teams = Teams.createTeam(Teams.initial, teamId, "Core infrastructure", wallet, now);
  for (const [memberWallet, role] of [[member, "Member"], [adminMember, "Admin"]] as const) {
    teams = Teams.invite(teams, teamId, wallet, memberWallet, role, now + 7 * dayMs, now);
    teams = Teams.respond(teams, teamId, memberWallet, true, now);
  }
  teams = Teams.createProject(teams, teamId, projectId, wallet, "Production inference", budget);
  teams = Teams.holdProject(teams, projectId, spent);
  teams = Teams.createTeam(teams, emptyTeamId, "Research sandbox", wallet, now);
  teams = Teams.createTeam(teams, inviterTeamId, "Provider operations", inviter, now);
  teams = Teams.invite(teams, inviterTeamId, inviter, wallet, "Member", now + 7 * dayMs, now);

  const full = `sonnely_live_${runId}demo`;
  const key = Keys.create(Keys.initial, wallet, keyId, "Launch key", full.slice(0, 20), await sha256(full), projectId, ["inference"], 12_000_000, 2_000_000, now + 20 * dayMs, now);
  const keys = Keys.recordUse(key, wallet, keyId, 1_350_000, new Date(now).toISOString().slice(0, 10), now);
  let usage = Usage.initial;
  for (const [reference, age, cost] of [["complete", 7_200_000, 12_480], ["pending", 2_100_000, 24_600], ["failed", 18_000_000, 8_200]] as const) {
    const id = `req-${runId}-${reference}`;
    usage = Usage.record(usage, wallet, id, now - age, "Launch key", keyId, projectId, "deepseek-ai/DeepSeek-V4.1-Flash-1017", "NearAI", cost);
    if (reference === "complete") usage = Usage.charge(usage, wallet, id, 812, 348, -1, cost, 3210, "NearAI");
    if (reference === "failed") usage = Usage.release(usage, wallet, id);
  }
  const crm = Crm.saveProfile(Crm.initial, wallet, "Ada Workspace", "ada_lovelace", now - 30 * dayMs, "later", "2026-11-21", now - 30 * dayMs, "", now);
  const data = join(distribution, "data");
  await mkdir(data, { recursive: true });
  for (const [name, state] of Object.entries({ teams, "workspace-keys": keys, usage, "admin-crm": crm })) {
    await writeFile(join(data, encodeURIComponent(name)), JSON.stringify(state));
  }
}

async function revokeScreenshotKeys() {
  const state = await machineState("workspace-keys", parseWorkspaceKeysState);
  for (const key of state.keys) {
    if (key.status === "Active" && key.label.startsWith("Screenshot key")) await revokeKey(key.id);
  }
}

async function chooseTeam(page: Page, id: string) {
  const select = page.locator("section[aria-label='Your teams'] select");
  await select.waitFor();
  if ((await select.inputValue()) !== id) await select.selectOption(id);
  await page.waitForTimeout(350);
}

async function openTeams(context: BrowserContext, id: string): Promise<{ page: Page; errors: string[] }> {
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto(`${base}/console/teams`, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator("section[aria-label='Your teams']").waitFor({ timeout: 15_000 });
  await chooseTeam(page, id);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  return { page, errors };
}

async function measure(page: Page): Promise<LayoutMeasurement> {
  return page.evaluate((): LayoutMeasurement => {
    const width = window.innerWidth;
    const root = document.documentElement;
    const offenders = [...document.body.querySelectorAll("*")]
      .flatMap((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        if (style.position === "fixed" || rect.width === 0 || (rect.left >= -0.5 && rect.right <= width + 0.5)) return [];
        return [
          {
            tag: element.tagName.toLowerCase(),
            className: typeof element.className === "string" ? element.className : "",
            left: Math.round(rect.left * 10) / 10,
            right: Math.round(rect.right * 10) / 10,
          },
        ];
      })
      .slice(0, 12);
    return {
      viewport: width,
      clientWidth: root.clientWidth,
      scrollWidth: root.scrollWidth,
      overflow: root.scrollWidth - root.clientWidth,
      offenders,
    };
  });
}

async function prepareState(page: Page, name: ShotState, theme: ThemeName, viewportName: ViewportName) {
  if (name === "teams-project-settings") {
    await page.locator("summary", { hasText: "Project settings" }).click();
  }
  if (name === "teams-invite") {
    await page.locator("summary", { hasText: "Invite a wallet" }).click();
  }
  if (name === "teams-archive-dialog") {
    await page.locator("summary", { hasText: "Project settings" }).click();
    await page.getByRole("button", { name: "Archive project" }).click();
    await page.getByRole("dialog").waitFor();
  }
  if (name === "teams-key-created") {
    const disclosure = page.locator("summary", { hasText: "New project key" });
    if ((await disclosure.count()) > 0) await disclosure.click();
    await page.getByLabel("Key name").fill(`Screenshot key ${theme} ${viewportName}`);
    const creation = page.waitForResponse((response) => response.url().endsWith("/api/machines/workspace-keys") && response.request().method() === "POST", { timeout: 8_000 });
    await page.getByRole("button", { name: "Create project key", exact: true }).click();
    const response = await creation;
    if (!response.ok()) throw new Error(`Fixture project key creation returned HTTP ${response.status()}: ${await response.text()}`);
    await page.getByText("Copy the new key now. This is its only display.").waitFor({ timeout: 8_000 });
  }
  await page.waitForTimeout(250);
}

async function captureState(context: BrowserContext, name: ShotState, team: string, theme: ThemeName, viewportName: ViewportName) {
  const { page, errors } = await openTeams(context, team);
  await prepareState(page, name, theme, viewportName);
  await page.screenshot({ path: `${out}/${phase}-${theme}-${viewportName}-${name}.png`, fullPage: true });
  const measurement = await measure(page);
  if (name === "teams-key-created") await revokeScreenshotKeys();
  await page.close();
  return { measurement, errors };
}

async function verifyInteractions(context: BrowserContext): Promise<{ results: InteractionCheck[]; errors: string[] }> {
  const { page, errors } = await openTeams(context, emptyTeamId);
  const results: InteractionCheck[] = [];
  async function check(name: string, action: () => Promise<void>) {
    try {
      await action();
      results.push({ name, ok: true });
    } catch (error) {
      results.push({ name, ok: false, error: error instanceof Error ? error.message : String(error) });
    }
  }
  await check("switch team", async () => {
    await page.getByText("No projects yet.").waitFor({ timeout: 3000 });
    await chooseTeam(page, teamId);
    await page.getByRole("heading", { name: "Production inference" }).waitFor({ timeout: 3000 });
  });
  await check("invite flow", async () => {
    await page.locator("summary", { hasText: "Invite a wallet" }).click();
    await page.getByLabel("Solana wallet address").fill(inviter);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await page.getByRole("button", { name: "Cancel invite" }).waitFor({ timeout: 3000 });
    await page.getByRole("button", { name: "Cancel invite" }).click();
    await page.getByRole("button", { name: "Cancel invite" }).waitFor({ state: "hidden", timeout: 3000 });
  });
  await check("project settings disclosure", async () => {
    await page.locator("summary", { hasText: "Project settings" }).click();
    await page.getByRole("button", { name: "Save project" }).waitFor({ timeout: 3000 });
  });
  await check("archive dialog cancel", async () => {
    await page.getByRole("button", { name: "Archive project" }).click();
    await page.getByRole("dialog").waitFor({ timeout: 3000 });
    await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).press("Enter");
    await page.getByRole("dialog").waitFor({ state: "hidden", timeout: 3000 });
  });
  await page.close();
  return { results, errors };
}

async function capture() {
  await mkdir(out, { recursive: true });
  await signIn();
  const browser = await chromium.launch({ headless: true });
  try {
    const measurements: Record<string, MeasurementEntry> = {};
    const failures: string[] = [];
    const states = [
      ["teams", teamId],
      ["teams-empty", emptyTeamId],
      ["teams-project-settings", teamId],
      ["teams-invite", teamId],
      ["teams-archive-dialog", teamId],
      ["teams-key-created", teamId],
    ] as const;
    for (const theme of ["light", "dark"] as const) {
      for (const [viewportName, viewport] of [
        ["desktop", { width: 1440, height: 900 }],
        ["mobile", { width: 390, height: 844 }],
      ] as const) {
        const context = await browser.newContext({ viewport, reducedMotion: "reduce" });
        await context.addInitScript((selectedTheme) => window.localStorage.setItem("sonnely.theme", selectedTheme), theme);
        const [name, value] = cookie.split("=");
        if (name === undefined || name === "" || value === undefined || value === "") throw new Error("seed sign-in returned a malformed session cookie");
        await context.addCookies([{ name, value, url: base }]);
        for (const [stateName, stateTeam] of states) {
          const result = await captureState(context, stateName, stateTeam, theme, viewportName);
          measurements[`${theme}-${viewportName}-${stateName}`] = result.measurement;
          if (result.errors.length) failures.push(`${theme}-${viewportName}-${stateName}: ${[...new Set(result.errors)].join(" | ")}`);
        }
        const interactionResult = await verifyInteractions(context);
        measurements[`${theme}-${viewportName}-interactions`] = interactionResult.results;
        if (interactionResult.errors.length) failures.push(`${theme}-${viewportName}-interactions: ${[...new Set(interactionResult.errors)].join(" | ")}`);
        await context.close();
      }
    }
    await writeFile(`${out}/${phase}-measurements.json`, JSON.stringify(measurements, null, 2) + "\n");
    for (const result of Object.values(measurements)) {
      if (Array.isArray(result)) {
        for (const check of result) if (!check.ok) failures.push(`interaction ${check.name}: ${check.error}`);
      } else if (result.overflow > 0) {
        failures.push(`mobile overflow ${result.viewport}: ${JSON.stringify(result.offenders)}`);
      }
    }
    if (failures.length) {
      throw new Error(failures.join("\n"));
    }
    process.stdout.write(`screenshots in ${out}\n`);
  } finally {
    await browser.close();
  }
}

const app = fileURLToPath(new URL("../../../../", import.meta.url));
const distribution = await mkdtemp(join(tmpdir(), "sonnely-teams-fixture-"));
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
    await capture();
  } finally {
    server.kill();
  }
} finally {
  await rm(distribution, { recursive: true, force: true });
}
