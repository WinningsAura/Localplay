import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const clean = (t: string) => t.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]");
async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" });
  const ramara = "https://www.ramara.ca/recreation-and-community/recreation-and-registration/";
  const urls = [
    ...["programs-and-courses/", "day-camps/", "seniors-services/", "youth-services/", "sports-and-leagues/", "recreation-guide/"].map((name) => ramara + name),
    "https://www.midland.ca/explore-play/recreation/recreation-programs/",
    "https://townofcollingwood.perfectmind.com/", "https://oro-medonte.perfectmind.com/",
    "https://townofcollingwood.perfectmind.com/SocialSite/MemberRegistration/MemberSignIn",
    "https://oro-medonte.perfectmind.com/SocialSite/MemberRegistration/MemberSignIn",
  ];
  await Promise.all(urls.map(async (url) => {
    const page = await context.newPage();
    try {
      const response = await page.goto(url, { waitUntil: "load", timeout: 30_000 });
      await page.waitForTimeout(3000);
      const text = await page.evaluate(() => (document.querySelector("main") || document.body).innerText);
      const links = await page.evaluate(() => [...document.links].map((a) => (a.textContent || "").trim().slice(0, 60) + "=" + a.href));
      const useful = [...new Set(links)].filter((link) => /guide|pdf|register|perfectmind|activecomm|univerus|recdesk|BookMe|widget/i.test(link));
      console.log("P", url, response?.status(), page.url(), "##", clean(text).replace(/\s*\n\s*/g, " | ").slice(0, 7000), "## LINKS", useful.slice(0, 30).join(" ; "));
    } catch (error) { console.log("P", url, "ERR", String(error).split("\n")[0]); }
  }));
  const guide = await fetch("https://www.oro-medonte.ca/media/fr4paug3/winter-recreation-guide-2027-v8.pdf");
  fs.writeFileSync("guide.pdf", Buffer.from(await guide.arrayBuffer()));
  execFileSync("pdftotext", ["-layout", "guide.pdf", "guide.txt"]);
  for (const line of clean(fs.readFileSync("guide.txt", "utf8")).split("\n")) if (line.trim()) console.log("G", line.trimEnd());
  await browser.close();
}
main().catch((error) => console.log("P ERR", String(error)));
