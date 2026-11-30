import { format } from "node:util";
import { docs } from "../../../../gen/app__docs.ts";
import { chromium, type Page } from "playwright";
const base = process.env.DOCS_URL ?? "http://localhost:3119";
const browser = await chromium.launch({ headless: true });
const errors: string[] = [];
function watch(page: Page, tag: string) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${tag}: ${m.text().slice(0, 120)}`); });
  page.on("pageerror", (e) => errors.push(`${tag} pageerror: ${e.message.slice(0, 120)}`));
}
const shots = "../../../../../../shots/docs";
const pages = docs.map(({ slug }) => slug === "index" ? "" : `/${slug}`);
for (const collapsed of [false, true]) {
  for (const [vp, vn] of [[{ width: 1440, height: 900 }, "desktop"], [{ width: 390, height: 844 }, "mobile"]] as const) {
    const ctx = await browser.newContext({ viewport: vp });
    await ctx.addInitScript((c) => { try { localStorage.setItem("sonnely.docs.sidebar", c ? "collapsed" : "expanded"); } catch { return; } }, collapsed);
    const page = await ctx.newPage();
    watch(page, `${vn}-${collapsed ? "col" : "exp"}`);
    const bad = [];
    for (const p of pages) {
      await page.goto(`${base}/docs${p}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(250);
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      if (m.sw !== m.iw) bad.push(`${p}: ${m.sw}vs${m.iw}`);
    }
    process.stdout.write(format(`${vn} collapsed=${collapsed}:`, bad.length === 0 ? "all exact" : bad.join(", ")) + "\n");
    await ctx.close();
  }
}
let ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });
await ctx.addInitScript(() => { try { localStorage.setItem("sonnely.theme", "light"); localStorage.setItem("sonnely.docs.sidebar", "collapsed"); } catch { return; } });
let page = await ctx.newPage();
watch(page, "light");
await page.goto(`${base}/docs/quickstart`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/collapse-6-collapsed-desktop-light.png` });
await page.locator("[data-docs-part='sidebar-pill'] button").nth(0).click();
await page.waitForTimeout(600);
await page.screenshot({ path: `${shots}/collapse-7-expanded-desktop-light.png` });
await ctx.close();
ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
await ctx.addInitScript(() => { try { localStorage.setItem("sonnely.theme", "dark"); localStorage.setItem("sonnely.docs.sidebar", "collapsed"); } catch { return; } });
page = await ctx.newPage();
watch(page, "mobile");
await page.goto(`${base}/docs/quickstart`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/collapse-8-mobile-dark.png` });
const mob = await page.evaluate(() => {
  const pill = document.querySelector("[data-docs-part='sidebar-pill']");
  const article = document.querySelector("[data-docs-part='article']");
  const toggle = document.querySelector("[data-docs-part='nav-toggle']");
  if (!pill || !article || !toggle) throw new Error("Missing docs layout elements");
  return { pillDisplay: getComputedStyle(pill).display, articleTop: Math.round(article.getBoundingClientRect().top), toggleVisible: getComputedStyle(toggle).display };
});
process.stdout.write(format("mobile-collapsed-persisted:", JSON.stringify(mob)) + "\n");
await page.locator("[data-docs-part='nav-toggle']").click();
await page.waitForTimeout(250);
const navOpen = await page.locator("[data-docs-part='sidebar-nav']").evaluate((nav) => getComputedStyle(nav).display);
process.stdout.write(format("mobile-nav-toggle-opens:", navOpen) + "\n");
await page.screenshot({ path: `${shots}/collapse-9-mobile-navopen-dark.png` });
await page.locator("[data-docs-part='nav-toggle']").click();
const minitocCount = await page.locator("[data-docs-part='minitoc']").count();
await page.locator("[data-docs-part='minitoc'] summary").click();
await page.waitForTimeout(250);
const minitocOpen = (await page.locator("details[data-docs-part='minitoc']").getAttribute("open")) !== null;
process.stdout.write(format("minitoc:", minitocCount, "opens:", minitocOpen) + "\n");
await page.locator("[data-docs-part='nav-toggle']").click();
await page.waitForTimeout(200);
await page.locator("[data-docs-part='sidebar-nav'] a").nth(2).click();
await page.waitForTimeout(600);
process.stdout.write(format("mobile-nav-navigation:", page.url()) + "\n");
await ctx.close();
ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "light" });
await ctx.addInitScript(() => { try { localStorage.setItem("sonnely.theme", "light"); } catch { return; } });
page = await ctx.newPage();
watch(page, "mobile-light");
await page.goto(`${base}/docs/quickstart`, { waitUntil: "networkidle" });
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/collapse-10-mobile-light.png` });
await ctx.close();

process.stdout.write(format("console-errors:", errors.length === 0 ? "none" : errors.slice(0, 6).join(" | ")) + "\n");
await browser.close();
