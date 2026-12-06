import { format } from "node:util";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { docs } from "../../../../gen/app__docs.ts";

const base = process.env.DOCS_URL ?? "http://localhost:3119";
const out = process.env.SHOTS_DIR ?? "../../../../../../shots/docs";
await mkdir(out, { recursive: true });

const routes = docs.map((doc) => [
  doc.slug,
  doc.slug === "index" ? "/docs" : `/docs/${doc.slug}`,
] as const);
const variants = [
  ["desktop", "light", { width: 1440, height: 900 }],
  ["desktop", "dark", { width: 1440, height: 900 }],
  ["mobile", "light", { width: 390, height: 844 }],
  ["mobile", "dark", { width: 390, height: 844 }],
] as const;

const browser = await chromium.launch({ headless: true });
const failures = [];
for (const [viewportName, theme, viewport] of variants) {
  for (const [name, path] of routes) {
    const context = await browser.newContext({ viewport, colorScheme: theme });
    await context.addInitScript((t) => {
      try { localStorage.setItem("sonnely.theme", t); } catch { return; }
    }, theme);
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(base + path, { waitUntil: "networkidle", timeout: 30_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/${name}-${viewportName}-${theme}.png`, fullPage: true });
    if (errors.length) failures.push(`${name}-${viewportName}-${theme}: ${[...new Set(errors)].join(" | ")}`);
    await context.close();
  }
}
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
await context.addInitScript(() => {
  try { localStorage.setItem("sonnely.theme", "light"); } catch { return; }
});
const page = await context.newPage();
await page.goto(base + "/docs/quickstart", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.click("[data-docs-part='nav-toggle']");
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/interaction-nav-open-mobile-light.png` });
await page.click("[data-docs-part='nav-toggle']");
await page.waitForTimeout(250);
await page.goto(base + "/docs/api", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.click("[data-docs-part='minitoc'] summary");
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/interaction-minitoc-open-mobile-light.png` });
await page.goto(base + "/docs/providers", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
const scrolled = await page.evaluate(() => {
  const w = document.querySelector('[data-streamdown="table-wrapper"] > div:has(> table)');
  if (!w) return "no-wrapper";
  w.scrollLeft = 120;
  w.scrollIntoView({ block: "center" });
  return { scrollable: w.scrollWidth > w.clientWidth, scrollWidth: w.scrollWidth, clientWidth: w.clientWidth };
});
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/interaction-table-scroll-mobile-light.png` });
process.stdout.write(format("table scroll region:", JSON.stringify(scrolled)) + "\n");
await page.goto(base + "/docs/quickstart", { waitUntil: "networkidle" });
await page.waitForTimeout(700);
const codeScroll = await page.evaluate(() => {
  const pre = document.querySelector('[data-streamdown="code-block-body"] pre');
  const body = document.querySelector('[data-streamdown="code-block-body"]');
  if (!pre || !body) return "none";
  const el = pre.scrollWidth > pre.clientWidth ? pre : body;
  el.scrollLeft = 80;
  el.scrollIntoView({ block: "center" });
  return { preScrolls: pre.scrollWidth > pre.clientWidth, bodyScrolls: body.scrollWidth > body.clientWidth, preSW: pre.scrollWidth, preCW: pre.clientWidth };
});
await page.waitForTimeout(350);
await page.screenshot({ path: `${out}/interaction-code-scroll-mobile-light.png` });
process.stdout.write(format("code scroll region:", JSON.stringify(codeScroll)) + "\n");
await page.goto(base + "/docs/api", { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.click("[data-docs-part='minitoc'] summary");
await page.waitForTimeout(200);
const link = await page.$("[data-docs-part='minitoc'] nav a");
const href = await link?.getAttribute("href");
await link?.click();
await page.waitForTimeout(600);
const anchorCheck = await page.evaluate((h) => {
  const target = h ? document.querySelector(h) : null;
  if (!target) return "missing";
  const top = target.getBoundingClientRect().top;
  return { hash: h, top: Math.round(top), visible: top > 0 && top < window.innerHeight };
}, href ?? "");
process.stdout.write(format("anchor jump:", JSON.stringify(anchorCheck)) + "\n");
await page.screenshot({ path: `${out}/interaction-anchor-jump-mobile-light.png` });
await page.goto(base + "/docs/sdks", { waitUntil: "networkidle" });
await page.waitForTimeout(600);
const preamble = await page.evaluate(() => {
  const article = document.querySelector("[data-docs-part='article-header']");
  const nav = document.querySelector("[data-docs-part='sidebar-nav']");
  const toggle = document.querySelector("[data-docs-part='nav-toggle']");
  return {
    articleTop: Math.round(article?.getBoundingClientRect().top ?? -1),
    navVisible: nav ? getComputedStyle(nav).display !== "none" : null,
    toggleVisible: toggle ? getComputedStyle(toggle).display !== "none" : null,
  };
});
process.stdout.write(format("mobile preamble:", JSON.stringify(preamble)) + "\n");

await context.close();
await browser.close();
if (failures.length) {
  process.stderr.write(format("CONSOLE ERRORS:\n" + failures.join("\n")) + "\n");
  process.exit(1);
}
process.stdout.write(format("shots captured, zero console errors") + "\n");
