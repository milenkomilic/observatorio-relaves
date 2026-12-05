// Visual smoke test: opens the site, checks it works and saves screenshots to docs/capturas/.
// Usage: python -m http.server 8080 --bind 127.0.0.1 -d site   (in another terminal)
//        cd tests/visual && npm install && npx playwright install chromium && node capturas.mjs
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const OUT = fileURLToPath(new URL("../../docs/capturas/", import.meta.url));
const BASE = process.env.SITE_URL ?? "http://127.0.0.1:8080/";
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const errors = [];
const watch = (page) => {
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
};
const idle = (page) => page.evaluate(() => new Promise((res) => {
  const m = window.observatorio.map;
  if (m.loaded() && !m.isMoving()) return res();
  m.once("idle", res);
  setTimeout(res, 60000);
}));

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
watch(page);
await page.goto(BASE);
await page.waitForFunction(() => document.querySelectorAll("#list li").length > 100, null, { timeout: 60000 });
await idle(page);
await page.waitForTimeout(3000);
await page.screenshot({ path: OUT + "01-inicio.png" });
const items = await page.locator("#list li").count();

await page.locator("#list li").first().click();
await page.waitForFunction(() => window.observatorio.map.getZoom() > 13 && !window.observatorio.map.isMoving(), null, { timeout: 90000 });
await idle(page);
await page.waitForTimeout(3000);
await page.screenshot({ path: OUT + "02-detalle.png" });
const title = await page.locator(".d-title").innerText();

await page.fill("#q", "pabellon");
const search = await page.locator("#list li").count();
await page.fill("#q", "");
await page.click("#closeDetail");
await page.click("#tQuake");
await page.click("[data-base=dark]");
await page.click("#reset");
await page.waitForTimeout(3000);
await idle(page);
await page.screenshot({ path: OUT + "03-chile-sismos.png" });

const phone = await browser.newPage({ viewport: { width: 400, height: 820 } });
watch(phone);
await phone.goto(BASE);
await phone.waitForFunction(() => document.querySelectorAll("#list li").length > 100, null, { timeout: 60000 });
await idle(phone);
await phone.screenshot({ path: OUT + "04-celular.png" });
const overflow = await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth);
await browser.close();

const checks = [
  ["lista con depósitos", items > 800],
  ["detalle abierto", title.length > 0],
  ["búsqueda filtra", search > 0 && search < items],
  ["sin desborde en celular", !overflow],
  ["sin errores de consola", errors.length === 0],
];
for (const [name, ok] of checks) console.log(`${ok ? "OK " : "FALLA"} ${name}`);
if (errors.length) console.log(errors.slice(0, 5).join("\n"));
process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
