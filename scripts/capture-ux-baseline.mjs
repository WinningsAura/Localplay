import { mkdir } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

try { process.loadEnvFile(".env.local"); } catch {}
const baseUrl = process.env.LOCALPLAY_CAPTURE_URL || "http://127.0.0.1:3020";
const phase = process.env.LOCALPLAY_CAPTURE_PHASE || "before";
const output = path.join(process.cwd(), "docs", "ux-transformation", phase);
await mkdir(output, { recursive: true });

const routes = [
  ["visitor-home", "/"],
  ["visitor-search", "/?activity=Team%20sports&location=Innisfil#discovery"],
  ["visitor-watchlist", "/watchlist"],
  ["organizer-landing", "/for-organizers"],
  ["organizer-submit", "/list-your-program"],
  ["organizer-login", "/organizer/login"],
  ["admin-login", "/admin/login"],
];
const adminRoutes = [
  ["admin-submissions", "/admin/submissions"],
  ["admin-coverage", "/admin/coverage"],
  ["admin-geography", "/admin/geographic-coverage"],
  ["admin-watchlists", "/admin/watchlists"],
  ["admin-advertising", "/admin/advertising"],
  ["admin-errors", "/admin/errors"],
  ["admin-settings", "/admin/settings"],
];
const viewports = [
  ["mobile", { width: 390, height: 844 }],
  ["desktop", { width: 1440, height: 900 }],
];

const browser = await chromium.launch({ headless: true });
const report = [];
try {
  for (const [viewportName, viewport] of viewports) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    for (const [name, route] of routes) {
      const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.waitForTimeout(750);
      await page.screenshot({ path: path.join(output, `${name}-${viewportName}.png`), fullPage: true });
      report.push({ name, viewport: viewportName, status: response?.status(), url: page.url() });
    }

    const username = process.env.LOCALPLAY_ADMIN_USERNAME;
    const password = process.env.LOCALPLAY_ADMIN_PASSWORD;
    if (username && password) {
      await page.goto(`${baseUrl}/admin/login`, { waitUntil: "domcontentloaded" });
      await page.getByLabel(/username/i).fill(username);
      await page.getByLabel(/password/i).fill(password);
      await page.getByRole("button", { name: /sign in/i }).click();
      await page.waitForURL(/\/admin\//, { timeout: 30_000 }).catch(() => undefined);
      const authenticated = !page.url().includes("/admin/login");
      for (const [name, route] of adminRoutes) {
        const response = await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
        await page.waitForTimeout(750);
        await page.screenshot({ path: path.join(output, `${name}-${viewportName}.png`), fullPage: true });
        report.push({ name, viewport: viewportName, status: response?.status(), url: page.url(), authenticated });
      }
    }
    await context.close();
  }
  console.log(JSON.stringify({ baseUrl, phase, output, report }, null, 2));
} finally {
  await browser.close();
}
