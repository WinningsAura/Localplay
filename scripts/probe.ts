import { chromium } from "playwright";

const clean = (t: string) => t.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]");
async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" });
  const widget = "15f6af07-39c5-473e-b053-96653f77a406";
  const booking = ["townofcollingwood", "townshipoframara", "oro-medonte"].flatMap((site) => [
    `https://${site}.perfectmind.com/Clients/BookMe4?widgetId=${widget}`, `https://${site}.perfectmind.com/Contacts/BookMe4?widgetId=${widget}`,
    `https://${site}.perfectmind.com/Menu/BookMe4`, `https://${site}.perfectmind.com/Clients/BookMe4`,
  ]);
  const pages = ["https://www.collingwood.ca/recreation/aquatics", "https://www.collingwood.ca/recreation/skating", "https://www.collingwood.ca/recreation/activity-registration", "https://www.collingwood.ca/health-well-being/recreation-activities"];
  await Promise.all([...booking, ...pages].map(async (url) => {
    const page = await context.newPage();
    try {
      const response = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
      await page.waitForTimeout(5000);
      const text = await page.evaluate(() => (document.querySelector("main") || document.body).innerText);
      const links = await page.evaluate(() => [...document.links].map((a) => (a.textContent || "").trim().slice(0, 50) + "=" + a.href));
      const useful = [...new Set(links)].filter((link) => /\.pdf|perfectmind|BookMe|widget|schedule|recreation/i.test(link));
      console.log("P", url, response?.status(), page.url(), "##", clean(text).replace(/\s*\n\s*/g, " | ").slice(0, url.includes("collingwood.ca") ? 7000 : 500), "## LINKS", useful.slice(0, 40).join(" ; "));
    } catch (error) { console.log("P", url, "ERR", String(error).split("\n")[0]); }
  }));
  await browser.close();
}
main().catch((error) => console.log("P ERR", String(error)));
