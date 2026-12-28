import { chromium } from "playwright";

const clean = (t: string) => t.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]").replace(/\s*\n\s*/g, " | ");
const base = "https://www.townofbwg.com/recreation-culture/";
const start = ["bwg-leisure-centre/fitness/", "bwg-leisure-centre/", "bwg-leisure-centre/registration-information/", "", "bwg-leisure-centre/fitness/group-fitness/", "bwg-leisure-centre/skating/", "facilities-and-rentals/"].map((p) => base + p)
  .concat("https://www.townofbwg.com/search/?q=public%20skating%20fee", "https://www.townofbwg.com/search/?q=shinny",
    "https://anc.ca.apm.activecommunities.com/townofbwg/calendars?onlineSiteId=0&no_scroll_top=true&defaultCalendarId=2&locationId=6&displayType=0&categoryIds=33%2C35&view=2",
    "https://anc.ca.apm.activecommunities.com/townofbwg/calendars?onlineSiteId=0&no_scroll_top=true&defaultCalendarId=2&locationId=6&displayType=0&categoryIds=26&view=2",
    "https://www.barrie.ca/community-recreation-environment/recreation-programs/dropins", "https://www.barrie.ca/ARC-Dropin-Schedule.pdf");
async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" });
  const seen = new Set(start);
  let queue = start;
  for (let depth = 0; depth < 2; depth += 1) {
    const next: string[] = [];
    await Promise.all([1, 2, 3, 4, 5].map(async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        const page = await context.newPage();
        try {
          const response = await page.goto(url, { waitUntil: "load", timeout: 25_000 });
          await page.waitForTimeout(url.includes("active") ? 7000 : 1500);
          if (url.includes("barrie")) await page.evaluate(() => document.querySelectorAll<HTMLElement>("main button, main summary").forEach((b) => b.click()));
          const text = clean(await page.evaluate(() => (document.querySelector("main") || document.body).innerText + (document.querySelector("main")?.textContent?.includes("Stick & Puck") ? `\nALL ${document.querySelector("main")!.textContent!.replace(/\s+/g, " ")}` : "")));
          console.log("PG", url, response?.status(), text.slice(0, url.includes("barrie") ? 16000 : 5000));
          const links = await page.evaluate(() => [...document.links].map((a) => ({ text: (a.textContent || "").trim().slice(0, 60), href: a.href.split("#")[0] })));
          for (const link of links) if (/townofbwg\.com/.test(link.href) && /skat|shinny|fitness|drop.?in|fee|rate|arena/i.test(`${link.text} ${link.href}`) && !seen.has(link.href) && next.length < 25) { seen.add(link.href); next.push(link.href); console.log("LK", link.text, link.href); }
        } catch (error) { console.log("PG", url, "ERR", String(error).split("\n")[0]); }
        await page.close();
      }
    }));
    queue = next;
  }
  await browser.close();
}
main();
