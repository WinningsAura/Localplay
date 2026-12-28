import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const clean = (t: string) => t.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]");
async function main() {
  const response = await fetch("https://www.barrie.ca/Recreation-Fees.pdf", { headers: { "User-Agent": "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" } });
  writeFileSync("fees.pdf", Buffer.from(await response.arrayBuffer()));
  execFileSync("pdftotext", ["-layout", "fees.pdf", "fees.txt"]);
  for (const line of clean(readFileSync("fees.txt", "utf8")).split("\n")) if (line.trim()) console.log("FEE", line.trimEnd());
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" })).newPage();
  for (const url of ["https://www.townofbwg.com/recreation-culture/bwg-leisure-centre/memberships/", "https://www.barrie.ca/community-recreation-environment/recreation-programs/dropins"]) {
    await page.goto(url, { waitUntil: "load", timeout: 40_000 });
    await page.waitForTimeout(2000);
    const text = await page.evaluate(() => (document.querySelector("main") || document.body).innerText);
    for (const line of clean(text).split("\n")) if (line.trim()) console.log("WEB", line);
  }
  await browser.close();
}
main();
// again
