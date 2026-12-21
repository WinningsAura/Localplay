import { chromium } from "playwright";

const baseUrl = process.env.LOCALPLAY_TEST_URL || "http://127.0.0.1:3020";
const routes = [
  { path: "/", heading: /Feel at home in your new community/ },
  { path: "/admin/login", heading: /Admin sign in/ },
  { path: "/organizer/login", heading: /Manage your listing/ },
];
const viewports = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];

const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const viewport of viewports) {
    for (const route of routes) {
      const page = await browser.newPage({ viewport });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      const response = await page.goto(`${baseUrl}${route.path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(500);
      if (!response?.ok()) throw new Error(`${route.path} returned ${response?.status()}`);
      const heading = await page.locator("h1").first().textContent();
      if (!route.heading.test(heading || "")) throw new Error(`${route.path} had unexpected heading: ${heading}`);
      const dimensions = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: window.innerWidth }));
      if (dimensions.width > dimensions.viewport + 1) throw new Error(`${route.path} overflows at ${viewport.name}: ${dimensions.width} > ${dimensions.viewport}`);
      const brokenImages = await page.locator("img").evaluateAll((images) => images.filter((image) => !image.complete || image.naturalWidth === 0).length);
      if (brokenImages) throw new Error(`${route.path} has ${brokenImages} broken images at ${viewport.name}`);
      if (errors.length) throw new Error(`${route.path} errors at ${viewport.name}: ${errors.join(" | ")}`);
      results.push({ route: route.path, viewport: viewport.name, status: response.status(), heading });
      await page.close();
    }
  }

  const page = await browser.newPage({ viewport: viewports[0] });
  await page.goto(`${baseUrl}/?activity=Team%20sports#discovery`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  const activityValue = await page.locator('input[name="activity"]').inputValue();
  if (activityValue !== "Team sports") throw new Error(`Search form did not preserve Team sports: ${activityValue}`);
  const text = await page.locator("#discovery").innerText();
  if (/0 matching programs/i.test(text) && /0 organizer listings/i.test(text)) throw new Error("Team sports still returns no programs and no listings.");
  const locationControl = page.getByRole("button", { name: /use my current location/i });
  if (!(await locationControl.count())) throw new Error("Explicit location opt-in control is missing.");
  results.push({ route: "/?activity=Team%20sports#discovery", viewport: "phone", searchPreserved: true, explicitLocationOptIn: true });
  await page.close();

  console.log(JSON.stringify({ baseUrl, checks: results }, null, 2));
} finally {
  await browser.close();
}
