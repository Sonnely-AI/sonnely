import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { chromium, type Browser, type BrowserContext, type Page, type ViewportSize } from "playwright";
import { z } from "zod";
import { modeSlug, type ComposerMode } from "../../../../gen/app__nav.ts";

const base = process.env.SITE_URL ?? "http://localhost:3231";
const out = process.env.SHOTS_DIR ?? "shots/sitecss";
const phase = process.env.SHOT_PHASE ?? "before";
const fixedNow = 1795694400000;

type Theme = "light" | "dark";
type ViewportName = "desktop" | "mobile";

interface Route {
  readonly name: string;
  readonly path: `/${string}`;
  readonly intentionalNotFound?: true;
}

interface CaptureVariant {
  readonly viewportName: ViewportName;
  readonly theme: Theme;
  readonly viewport: ViewportSize;
}

const composerNames: Record<ComposerMode, string> = {
  Text: "chat",
  Image: "chat-image",
  Video: "chat-video",
};

const consumerRoutes: readonly Route[] = (Object.entries(composerNames) as [ComposerMode, string][]).map(([mode, name]) => {
  const slug = modeSlug(mode);
  return { name, path: slug ? `/chat?mode=${slug}` : "/chat" };
});

const routes: readonly Route[] = [
  { name: "home", path: "/" },
  ...consumerRoutes,
  { name: "models", path: "/models" },
  { name: "model-detail", path: "/models/near-ai/black-forest-labs/FLUX.2-klein-4B" },
  { name: "status", path: "/status" },
  { name: "verify", path: "/verify" },
  { name: "contact", path: "/contact" },
  { name: "privacy", path: "/privacy" },
  { name: "terms", path: "/terms" },
  { name: "notfound", path: "/404", intentionalNotFound: true },
  { name: "docs", path: "/docs" },
];

const routeFilter = (process.env.SHOT_FILTER ?? "").split(",").filter(Boolean);
const selectedRoutes: readonly Route[] = routeFilter.length ? routes.filter((route) => routeFilter.includes(route.name)) : routes;

const desktopLight: CaptureVariant = { viewportName: "desktop", theme: "light", viewport: { width: 1440, height: 900 } };
const desktopDark: CaptureVariant = { viewportName: "desktop", theme: "dark", viewport: { width: 1440, height: 900 } };
const mobileLight: CaptureVariant = { viewportName: "mobile", theme: "light", viewport: { width: 390, height: 844 } };
const mobileDark: CaptureVariant = { viewportName: "mobile", theme: "dark", viewport: { width: 390, height: 844 } };
const variants: readonly CaptureVariant[] = [desktopLight, desktopDark, mobileLight, mobileDark];
const interactionVariants: readonly CaptureVariant[] = [desktopLight, mobileDark];

const measurementShape = {
  clientWidth: z.number(),
  scrollWidth: z.number(),
  overflowPx: z.number(),
  offenders: z.array(z.strictObject({
    identity: z.string(),
    left: z.number(),
    right: z.number(),
  })),
  scrollHeight: z.number(),
};
const measurementSchema = z.strictObject(measurementShape);
const errorListSchema = z.array(z.string());
const navInteractionSchema = z.strictObject({ errors: errorListSchema, open: z.boolean(), ...measurementShape });
const themeToggleSchema = z.strictObject({ before: z.string().nullable(), after: z.string().nullable(), errors: errorListSchema, ...measurementShape });
const contactFormSchema = z.strictObject({ visible: z.boolean(), topics: z.number(), errors: errorListSchema, ...measurementShape });
const pricingEstimatorSchema = z.strictObject({ controls: z.number(), estimateVisible: z.boolean(), estimate: z.string().nullable(), errors: errorListSchema, ...measurementShape });
const interactionResultsSchema = z.strictObject({
  "nav-desktop": navInteractionSchema,
  "nav-mobile": navInteractionSchema,
  themeToggle: themeToggleSchema,
  contactForm: contactFormSchema,
  pricingEstimator: pricingEstimatorSchema,
});

type Measurement = z.infer<typeof measurementSchema>;
type InteractionResults = z.infer<typeof interactionResultsSchema>;
type InteractionResult = InteractionResults[keyof InteractionResults];

interface DecodedPng {
  readonly width: number;
  readonly height: number;
  readonly pixels: Buffer;
}

type PngComparison =
  | {
    readonly same: true;
    readonly visuallySame: true;
    readonly different: 0;
    readonly isolatedDifferent: 0;
    readonly clusteredDifferent: 0;
    readonly maxChannelDelta: 0;
    readonly total: number;
    readonly ratio: 0;
    readonly beforeSha256: string;
    readonly afterSha256: string;
  }
  | {
    readonly same: false;
    readonly visuallySame: false;
    readonly dimensionMismatch: [number, number, number, number];
    readonly beforeSha256: string;
    readonly afterSha256: string;
  }
  | {
    readonly same: false;
    readonly visuallySame: boolean;
    readonly different: number;
    readonly isolatedDifferent: number;
    readonly clusteredDifferent: number;
    readonly maxChannelDelta: number;
    readonly total: number;
    readonly ratio: number;
    readonly beforeSha256: string;
    readonly afterSha256: string;
  };

interface PageError {
  readonly text: string;
  readonly url: string;
}

interface OpenedPage {
  readonly context: BrowserContext;
  readonly page: Page;
  readonly errors: PageError[];
}

const missingDocumentError = "Failed to load resource: the server responded with a status of 404 (Not Found)";

function errorText(error: PageError): string {
  return error.url ? `${error.text} (${error.url})` : error.text;
}

function expectedMissingDocument(error: PageError, pageUrl: string, status: number, intentional: true | undefined): boolean {
  return intentional === true && status === 404 && error.text === missingDocumentError && error.url === pageUrl;
}

function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function decodePng(buffer: Buffer): DecodedPng {
  if (buffer.subarray(0, 8).compare(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) !== 0) {
    throw new Error("not a png");
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const ids: Buffer[] = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === "IDAT") {
      ids.push(data);
    } else if (type === "IEND") {
      break;
    }
    offset += length + 12;
  }
  if (bitDepth !== 8 || interlace !== 0 || ![2, 6].includes(colorType)) {
    throw new Error(`unsupported png depth ${bitDepth} type ${colorType} interlace ${interlace}`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(ids));
  const pixels = Buffer.alloc(width * height * 4);
  const prior = Buffer.alloc(stride);
  const line = Buffer.alloc(stride);
  let source = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[source++];
    raw.copy(line, 0, source, source + stride);
    source += stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? line[x - channels] : 0;
      const up = prior[x];
      const upperLeft = x >= channels ? prior[x - channels] : 0;
      if (filter === 1) line[x] = (line[x] + left) & 255;
      else if (filter === 2) line[x] = (line[x] + up) & 255;
      else if (filter === 3) line[x] = (line[x] + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) line[x] = (line[x] + paeth(left, up, upperLeft)) & 255;
      else if (filter !== 0) throw new Error(`unsupported png filter ${filter}`);
    }
    line.copy(prior);
    for (let x = 0; x < width; x++) {
      const sourceIndex = x * channels;
      const targetIndex = (y * width + x) * 4;
      pixels[targetIndex] = line[sourceIndex];
      pixels[targetIndex + 1] = line[sourceIndex + 1];
      pixels[targetIndex + 2] = line[sourceIndex + 2];
      pixels[targetIndex + 3] = channels === 4 ? line[sourceIndex + 3] : 255;
    }
  }
  return { width, height, pixels };
}

async function comparePngs(beforePath: string, afterPath: string): Promise<PngComparison> {
  const beforeBuffer = await readFile(beforePath);
  const afterBuffer = await readFile(afterPath);
  const beforeSha256 = sha256(beforeBuffer);
  const afterSha256 = sha256(afterBuffer);
  if (beforeSha256 === afterSha256) {
    const decoded = decodePng(beforeBuffer);
    return {
      same: true,
      visuallySame: true,
      different: 0,
      isolatedDifferent: 0,
      clusteredDifferent: 0,
      maxChannelDelta: 0,
      total: decoded.width * decoded.height,
      ratio: 0,
      beforeSha256,
      afterSha256,
    };
  }
  const before = decodePng(beforeBuffer);
  const after = decodePng(afterBuffer);
  if (before.width !== after.width || before.height !== after.height) {
    return { same: false, visuallySame: false, dimensionMismatch: [before.width, before.height, after.width, after.height], beforeSha256, afterSha256 };
  }
  const total = before.width * before.height;
  const changed = new Uint8Array(total);
  let different = 0;
  let maxChannelDelta = 0;
  for (let index = 0; index < total; index++) {
    let pixelDelta = 0;
    for (let channel = 0; channel < 4; channel++) {
      pixelDelta = Math.max(pixelDelta, Math.abs(before.pixels[index * 4 + channel] - after.pixels[index * 4 + channel]));
    }
    if (pixelDelta) {
      different++;
      changed[index] = 1;
      maxChannelDelta = Math.max(maxChannelDelta, pixelDelta);
    }
  }
  let isolatedDifferent = 0;
  let clusteredDifferent = 0;
  for (let index = 0; index < total; index++) {
    if (!changed[index]) continue;
    const x = index % before.width;
    const y = Math.floor(index / before.width);
    let neighbor = false;
    for (let dy = -1; dy <= 1 && !neighbor; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < before.width && ny >= 0 && ny < before.height && changed[ny * before.width + nx]) {
          neighbor = true;
          break;
        }
      }
    }
    if (neighbor) clusteredDifferent++;
    else isolatedDifferent++;
  }
  return {
    same: false,
    visuallySame: maxChannelDelta < 5 && clusteredDifferent === 0,
    different,
    isolatedDifferent,
    clusteredDifferent,
    maxChannelDelta,
    total,
    ratio: different / total,
    beforeSha256,
    afterSha256,
  };
}

async function openPage(browser: Browser, viewport: ViewportSize, theme: Theme): Promise<OpenedPage> {
  const context = await browser.newContext({
    viewport,
    colorScheme: theme,
    reducedMotion: "reduce",
    deviceScaleFactor: 1,
  });
  await context.addInitScript(({ theme: initialTheme, fixedNow: initialNow }: { theme: Theme; fixedNow: number }) => {
    try {
      localStorage.setItem("sonnely.theme", initialTheme);
      localStorage.setItem("sonnely.ambient-motion", "off");
    } catch (error) {
      void error;
    }
    Date.now = () => initialNow;
  }, { theme, fixedNow });
  const page = await context.newPage();
  const errors: PageError[] = [];
  page.on("pageerror", (error) => errors.push({ text: error.message, url: "" }));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push({ text: message.text(), url: message.location().url });
  });
  return { context, page, errors };
}

async function settle(page: Page, path: Route["path"]): Promise<number> {
  const response = await page.goto(base + path, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForSelector("[data-site-shell]", { timeout: 10000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  await page.addStyleTag({ content: "::-webkit-scrollbar{width:0!important;height:0!important}" });
  await page.waitForTimeout(350);
  return response?.status() ?? 0;
}

async function measure(page: Page): Promise<Measurement> {
  const measured = await page.evaluate((): Measurement => {
    const width = document.documentElement.clientWidth;
    const offenders: Measurement["offenders"] = [];
    for (const element of document.querySelectorAll("body *")) {
      const box = element.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (box.right > width + 0.5 || box.left < -0.5) {
        let clipped = false;
        for (let parent = element.parentElement; parent; parent = parent.parentElement) {
          const overflow = getComputedStyle(parent).overflowX;
          if (overflow !== "visible") {
            clipped = true;
            break;
          }
        }
        if (clipped) continue;
        const identity = element.tagName.toLowerCase() + (element.className && typeof element.className === "string" ? "." + element.className.trim().replace(/\s+/g, ".") : "");
        offenders.push({ identity, left: Math.round(box.left), right: Math.round(box.right) });
        if (offenders.length === 8) break;
      }
    }
    return {
      clientWidth: width,
      scrollWidth: document.documentElement.scrollWidth,
      overflowPx: Math.max(0, document.documentElement.scrollWidth - width),
      offenders,
      scrollHeight: document.documentElement.scrollHeight,
    };
  });
  return measurementSchema.parse(measured);
}

function writeStdout(message: string): void {
  process.stdout.write(message + "\n");
}

function writeStderr(message: string): void {
  process.stderr.write(message + "\n");
}

async function capture(): Promise<void> {
  await mkdir(`${out}/${phase}`, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const report: Record<string, Measurement> = {};
  const failures: string[] = [];
  for (const variant of variants) {
    for (const route of selectedRoutes) {
      const { context, page, errors } = await openPage(browser, variant.viewport, variant.theme);
      const status = await settle(page, route.path);
      const key = `${variant.theme}-${variant.viewportName}-${route.name}`;
      report[key] = await measure(page);
      await page.screenshot({ path: `${out}/${phase}/${key}.png` });
      const unexpected = errors.filter((error) => !expectedMissingDocument(error, page.url(), status, route.intentionalNotFound));
      if (unexpected.length) failures.push(`${key}: ${[...new Set(unexpected.map(errorText))].join(" | ")}`);
      await context.close();
    }
  }
  await browser.close();
  await writeFile(`${out}/${phase}-measurements.json`, JSON.stringify({ report }, null, 2) + "\n");
  if (failures.length) {
    writeStderr("CONSOLE ERRORS:\n" + failures.join("\n"));
    process.exitCode = 1;
    return;
  }
  writeStdout(`${phase} captures complete with zero console errors`);
}

async function interactions(): Promise<void> {
  await mkdir(`${out}/${phase}`, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results: Partial<InteractionResults> = {};
  for (const variant of interactionVariants) {
    const { context, page, errors } = await openPage(browser, variant.viewport, variant.theme);
    await settle(page, "/");
    const navigation = page.getByRole("navigation", { name: "Main navigation", exact: true });
    if (variant.viewportName === "mobile") {
      await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    }
    await navigation.waitFor({ state: "visible" });
    if (variant.viewportName === "mobile") {
      await page.getByRole("button", { name: "Close navigation", exact: true }).click();
      await navigation.waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Open navigation", exact: true }).click();
      await navigation.waitFor({ state: "visible" });
    }
    results[`nav-${variant.viewportName}`] = {
      errors: errors.map(errorText),
      open: await navigation.isVisible(),
      ...(await measure(page)),
    };
    await page.screenshot({ path: `${out}/${phase}/interaction-nav-${variant.viewportName}-${variant.theme}.png` });
    await context.close();
  }

  {
    const { context, page, errors } = await openPage(browser, { width: 390, height: 844 }, "light");
    await settle(page, "/");
    await page.getByRole("button", { name: "Open navigation", exact: true }).click();
    const themeCycle = page.locator("[data-chrome-part='site-theme-cycle']");
    await themeCycle.waitFor({ state: "visible" });
    const before = await themeCycle.getAttribute("data-theme-pos");
    await themeCycle.click();
    await page.waitForFunction(() => document.documentElement.classList.contains("dark"));
    const after = await themeCycle.getAttribute("data-theme-pos");
    results.themeToggle = { before, after, errors: errors.map(errorText), ...(await measure(page)) };
    await page.screenshot({ path: `${out}/${phase}/interaction-theme-toggle-mobile.png` });
    await context.close();
  }

  {
    const { context, page, errors } = await openPage(browser, { width: 1440, height: 900 }, "light");
    await settle(page, "/contact");
    results.contactForm = {
      visible: await page.locator('[data-contact~="form"]').isVisible(),
      topics: await page.locator('[data-contact~="topic"]').count(),
      errors: errors.map(errorText),
      ...(await measure(page)),
    };
    await page.screenshot({ path: `${out}/${phase}/interaction-contact-desktop-light.png` });
    await context.close();
  }

  {
    const { context, page, errors } = await openPage(browser, { width: 1440, height: 900 }, "dark");
    await settle(page, "/models#estimate");
    const tokenControls = page.locator('[data-pricing="estimate-inputs"]').getByRole("spinbutton");
    const invoice = page.getByRole("figure", { name: "Estimated charge" });
    await tokenControls.first().fill("20000");
    results.pricingEstimator = {
      controls: await tokenControls.count(),
      estimateVisible: await invoice.isVisible(),
      estimate: await invoice.locator("output").textContent(),
      errors: errors.map(errorText),
      ...(await measure(page)),
    };
    await page.screenshot({ path: `${out}/${phase}/interaction-pricing-estimator-desktop-dark.png` });
    await context.close();
  }
  await browser.close();
  const completeResults = interactionResultsSchema.parse(results);
  await writeFile(`${out}/${phase}-interactions.json`, JSON.stringify(completeResults, null, 2) + "\n");
  const consoleFailures = Object.entries(completeResults).filter(([, value]) => value.errors.length);
  const behaviorFailures = [
    completeResults["nav-desktop"].open ? [] : ["nav-desktop did not open"],
    completeResults["nav-mobile"].open ? [] : ["nav-mobile did not open"],
    completeResults.themeToggle.before === "light" && completeResults.themeToggle.after === "dark" ? [] : [`theme toggle moved ${completeResults.themeToggle.before} to ${completeResults.themeToggle.after}`],
    completeResults.contactForm.visible && completeResults.contactForm.topics > 0 ? [] : ["contact form or topics missing"],
    completeResults.pricingEstimator.controls > 0 && completeResults.pricingEstimator.estimateVisible && completeResults.pricingEstimator.estimate ? [] : ["pricing estimator missing"],
  ].flat();
  if (consoleFailures.length || behaviorFailures.length) {
    const consoleText = consoleFailures.map(([key, value]: [string, InteractionResult]) => `${key}: ${value.errors.join(" | ")}`);
    writeStderr("INTERACTION FAILURES:\n" + [...consoleText, ...behaviorFailures].join("\n"));
    process.exitCode = 1;
    return;
  }
  writeStdout(`${phase} interactions complete with zero console errors`);
}

async function compare(): Promise<void> {
  const comparison: Record<string, PngComparison> = {};
  for (const variant of variants) {
    for (const route of selectedRoutes) {
      const key = `${variant.theme}-${variant.viewportName}-${route.name}`;
      comparison[key] = await comparePngs(`${out}/before/${key}.png`, `${out}/after/${key}.png`);
    }
  }
  for (const file of ["interaction-nav-desktop-light", "interaction-nav-mobile-dark"]) {
    comparison[file] = await comparePngs(`${out}/before/${file}.png`, `${out}/after/${file}.png`);
  }
  await writeFile(`${out}/comparison.json`, JSON.stringify(comparison, null, 2) + "\n");
  const failed = Object.entries(comparison).filter(([, value]) => !value.visuallySame);
  if (failed.length) {
    writeStderr("VISUAL DIFFERENCES:\n" + failed.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n"));
    process.exitCode = 1;
    return;
  }
  writeStdout("all captures byte-identical or within isolated antialiasing noise");
}

type Command = "capture" | "interactions" | "compare";

function parseCommand(input: string | undefined): Command {
  if (input === undefined || input === "capture") return "capture";
  if (input === "interactions" || input === "compare") return input;
  throw new Error(`unknown command ${input}`);
}

const command = parseCommand(process.argv[2]);
if (command === "capture") await capture();
else if (command === "interactions") await interactions();
else await compare();
