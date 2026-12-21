import { chromium } from "playwright";

const baseUrl = process.env.LOCALPLAY_TEST_URL || "http://127.0.0.1:3020";
const browser = await chromium.launch({ headless: true });
const checks = [];
const emptyFacets = { activities: [], organizers: [], locations: [], minimumCost: 0, maximumCost: 0 };
const emptyCatalog = { items: [], total: 0, unfilteredTotal: 0, page: 1, pageSize: 20, hasMore: false, exactLocationMatch: true, organizerCount: 0, facets: emptyFacets };

async function pageWithStorage(entries = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  if (Object.keys(entries).length) await page.addInitScript((values) => Object.entries(values).forEach(([key, value]) => localStorage.setItem(key, JSON.stringify(value))), entries);
  return { context, page };
}

try {
  {
    const { context, page } = await pageWithStorage();
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.route("**/api/program-catalog**", async (route) => { await new Promise((resolve) => setTimeout(resolve, 700)); await route.fulfill({ json: emptyCatalog }); });
    await page.goto(baseUrl + "/?activity=ImpossibleActivity#discovery", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: /Loading matching programs/i }).waitFor();
    checks.push("catalog loading");
    await context.close();
  }
  {
    const { context, page } = await pageWithStorage();
    await page.route("**/api/program-catalog**", (route) => route.fulfill({ json: emptyCatalog }));
    await page.goto(baseUrl + "/?activity=ImpossibleActivity#discovery", { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /No programs match/i }).waitFor();
    checks.push("catalog empty");
    await context.close();
  }
  {
    const { context, page } = await pageWithStorage();
    await page.route("**/api/program-catalog**", (route) => route.fulfill({ status: 503, json: { error: "Unavailable" } }));
    await page.goto(baseUrl + "/?activity=Swimming#discovery", { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /Programs could not be loaded/i }).waitFor();
    await page.getByRole("button", { name: /Try again/i }).waitFor();
    checks.push("catalog failure");
    await context.close();
  }
  {
    const { context, page } = await pageWithStorage({ "localplay-watchlist-v1": [] });
    await page.goto(baseUrl + "/watchlist", { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: /Your watchlist is empty/i }).waitFor();
    checks.push("watchlist empty");
    await context.close();
  }
  {
    const saved = [{ id: "test-program", title: "Test Swim", org: "Local Pool", place: "Barrie", time: "Tuesday", age: "All ages", price: "$20", url: "https://example.com" }];
    const current = { tag: "SWIMMING · OPEN", title: "Test Swim", org: "Local Pool", place: "Barrie", time: "Tuesday", age: "All ages", price: "$20", accent: "#087f68", emoji: "🏊", url: "https://example.com", checked: "Dec 16, 2026", activity: "Swimming", province: "Ontario", municipality: "Barrie" };
    const { context, page } = await pageWithStorage({ "localplay-watchlist-v1": saved });
    await page.route("**/api/program-catalog**", (route) => route.fulfill({ json: { ...emptyCatalog, items: [current], total: 1, unfilteredTotal: 1 } }));
    await page.route("**/api/watchlist", (route) => route.request().method() === "GET" ? route.fulfill({ json: { verified: false } }) : route.fulfill({ json: {} }));
    await page.goto(baseUrl + "/watchlist", { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Test Swim" }).waitFor();
    checks.push("watchlist populated");
    await context.close();
  }
  {
    const { context, page } = await pageWithStorage();
    await page.goto(baseUrl + "/list-your-program", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("alert", { name: /Please fix/i }).waitFor();
    checks.push("submission validation failure");
    await context.close();
  }
  {
    const { context, page } = await pageWithStorage();
    await page.route("**/api/organizer-auth/request-code", (route) => route.fulfill({ status: 503, json: { error: "Sign-in is temporarily unavailable." } }));
    await page.goto(baseUrl + "/organizer/login");
    await page.getByLabel(/Email address/i).fill("test@example.com");
    await page.getByRole("button", { name: /Send login code/i }).click();
    await page.getByRole("alert").filter({ hasText: /temporarily unavailable/i }).waitFor();
    checks.push("organizer authentication failure");
    await context.close();
  }
  {
    const { context, page } = await pageWithStorage();
    await page.route("**/api/admin-auth/login", (route) => route.fulfill({ status: 503, json: { error: "Admin sign-in is temporarily unavailable." } }));
    await page.goto(baseUrl + "/admin/login");
    await page.getByLabel(/Username/i).fill("test");
    await page.getByLabel(/Password/i).fill("not-a-real-password");
    await page.getByRole("button", { name: /Sign in/i }).click();
    await page.getByRole("alert").filter({ hasText: /temporarily unavailable/i }).waitFor();
    checks.push("admin authentication failure");
    await context.close();
  }
  console.log(JSON.stringify({ baseUrl, passed: checks.length, checks }, null, 2));
} finally {
  await browser.close();
}
