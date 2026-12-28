import { chromium, type BrowserContext } from "playwright";

const clean = (t: string) => t.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]");
const home = "https://townofnewtecumseth.perfectmind.com/23798/Clients/BookMe4?widgetId=fb9cd293-a7d0-48d9-a83a-9bea6a90c05f&embed=False";

async function newTecumseth(context: BrowserContext) {
  const first = await context.newPage();
  await first.goto(home, { waitUntil: "load", timeout: 60_000 });
  await first.waitForTimeout(6000);
  console.log("NT HOME", clean(await first.evaluate(() => document.body.innerText)).replace(/\s*\n\s*/g, " | ").slice(0, 3000));
  const links = await first.evaluate(() => [...document.querySelectorAll(".bm-category-calendar-link")].map((a, index) => ({ index, text: (a.textContent || "").trim(), cls: a.className })));
  console.log("NT LINKS", JSON.stringify(links));
  const queue = [...links];
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let link = queue.shift(); link; link = queue.shift()) {
      const page = await context.newPage();
      try {
        await page.goto(home, { waitUntil: "load", timeout: 60_000 });
        await page.waitForTimeout(3500);
        await page.evaluate((index) => (document.querySelectorAll(".bm-category-calendar-link")[index] as HTMLElement).click(), link.index);
        await page.waitForTimeout(7000);
        const counts = await page.evaluate(() => Object.fromEntries([".bm-group-item-row", ".bm-group-expander", ".bm-class-container", ".bm-event-row", ".bm-marker-row", "#load-more"].map((s) => [s, document.querySelectorAll(s).length])));
        const text = await page.evaluate(() => document.body.innerText);
        console.log("NT CAT", link.index, link.text, page.url(), JSON.stringify(counts), "##", clean(text).replace(/\s*\n\s*/g, " | ").slice(-1800));
        if (link.index < 40 && counts[".bm-class-container"]) console.log("NT HTML", link.index, (await page.evaluate(() => document.querySelector(".bm-class-container")!.outerHTML)).replace(/\s+/g, " ").slice(0, 3500));
      } catch (error) { console.log("NT CAT", link.index, link.text, "ERR", String(error).split("\n")[0]); }
      await page.close();
    }
  }));
}

async function pages(context: BrowserContext) {
  const start = [
    "https://www.barrie.ca/recreation-parks-facilities", "https://www.barrie.ca/fees", "https://www.barrie.ca/community-recreation-environment/recreation-programs/drop-programs",
    "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/memberships/", "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/",
    "https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/fitness/", "https://www.townofbwg.com/recreation-culture/arenas/",
    "https://www.newtecumseth.ca/", "https://www.newtecumseth.ca/recreation-and-culture/", "https://www.barrie.ca/",
  ];
  const seen = new Set<string>();
  let queue = start;
  for (let depth = 0; depth < 3; depth += 1) {
    const next: string[] = [];
    await Promise.all([1, 2, 3, 4].map(async () => {
      for (let url = queue.shift(); url; url = queue.shift()) {
        if (seen.has(url) || seen.size > 60) continue;
        seen.add(url);
        const page = await context.newPage();
        try {
          const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
          await page.waitForTimeout(1500);
          const text = clean(await page.evaluate(() => (document.querySelector("main") || document.body).innerText)).replace(/\s*\n\s*/g, " | ");
          const money = [...text.matchAll(/.{0,160}\$\s?\d.{0,120}/g)].map((m) => m[0]);
          console.log("PG", url, response?.status(), text.length, "MONEY", money.length, money.join(" ~~ ").slice(0, 4000));
          const found = await page.evaluate(() => [...document.links].map((a) => ({ text: (a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 70), href: a.href.split("#")[0] })));
          const useful = found.filter((l) => /barrie\.ca|townofbwg|newtecumseth/i.test(l.href) && /fee|rate|drop.?in|public skat|open swim|pass|membership|fitness class|skating|swim|recreation guide|register|recreation program/i.test(`${l.text} ${l.href}`));
          console.log("LK", url, [...new Set(useful.map((l) => `${l.text}=${l.href}`))].slice(0, 40).join(" ; "));
          next.push(...useful.map((l) => l.href).filter((h) => !/\.(pdf|jpe?g|png)|news|login/i.test(h)));
        } catch (error) { console.log("PG", url, "ERR", String(error).split("\n")[0]); }
        await page.close();
      }
    }));
    queue = [...new Set(next)].filter((url) => !seen.has(url)).sort((a, b) => Number(/fee|rate|drop/i.test(b)) - Number(/fee|rate|drop/i.test(a))).slice(0, 26);
  }
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" });
  await Promise.all([newTecumseth(context).catch((e) => console.log("NT ERR", String(e))), pages(context).catch((e) => console.log("PG ERR", String(e)))]);
  await browser.close();
}
main();
