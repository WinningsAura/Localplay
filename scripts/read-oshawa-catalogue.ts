/**
 * Reads every open course in the City of Oshawa's public registration catalogue and prints one
 * "COURSE {json}" line for each. Lists that reach the site's limit are read again with its own
 * course and day filters, and reported as INCOMPLETE if they still reach it. It only browses public pages and changes nothing.
 */
import { chromium } from "playwright";

const home = "https://register.oshawa.ca/OSHAWA/public";
const pauseMs = 1_500;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Not public programs, or lists of facilities instead of courses. */
/** The site never lists more than this many results, however many there are. */
const listLimit = 100;
const skipped = /\/(?:STAFF|FACAVAIL|INCLUSIONSUPPORT)$/i;

const readCards = `(() => {
  const text = (node) => (node ? node.textContent : "").replace(/\\s+/g, " ").trim();
  // An outer card wraps the whole list, so only the innermost cards describe one course.
  return [...document.querySelectorAll(".card")].filter((card) => !card.querySelector(".card")).map((card) => {
    const link = card.querySelector('a[href*="/booking/CourseDetails/"]');
    const badge = (name) => text(card.querySelector(".d-" + name + " .badge-value"));
    return link && {
      id: link.getAttribute("href").match(/CourseDetails\\/(\\d+)/)[1], url: link.href.replace(/[?#].*/, ""),
      title: text(card.querySelector("h4.card-title")), price: badge("price"), spaces: badge("spaces"), start: badge("start"), end: badge("end"),
      sessions: [...card.querySelectorAll("tbody tr")].map((row) => { const cells = [...row.children].map(text); return { day: cells[0], start: cells[1], end: cells[2], room: cells[3], facility: cells[4] }; }),
    };
  }).filter(Boolean);
})()`;

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)", locale: "en-CA" });
  await context.route("**/*", (route) => ["image", "font", "media"].includes(route.request().resourceType()) ? route.abort() : route.continue());
  const page = await context.newPage();
  const categoryLinks = () => page.locator('a[href*="/category/browse/"]').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href.replace(/[?#].*/, "")));
  await page.goto(home, { waitUntil: "domcontentloaded" });
  const queue = await categoryLinks();
  const seen = new Set<string>(); const courses = new Map<string, object & { categories: string[] }>();
  let incomplete = 0;
  /** Reads every page of the list being shown and returns how many courses it had. */
  async function readList(category: string) {
    let total = 0;
    for (let number = 1; number <= 10; number += 1) {
      const cards = await page.evaluate(readCards) as { id: string }[];
      total += cards.length;
      for (const course of cards) {
        const known = courses.get(course.id);
        if (known) { if (!known.categories.includes(category)) known.categories.push(category); } else courses.set(course.id, { ...course, categories: [category] });
      }
      const next = page.locator(`ul.pagination a.page-link[data-page="${number + 1}"]`).first();
      if (!await next.count()) break;
      await wait(pauseMs);
      await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30_000 }), next.click()]);
      const shown = (await page.locator("ul.pagination .active").first().textContent())?.trim();
      if (shown !== String(number + 1)) throw new Error(`expected page ${number + 1} but got ${shown}`);
    }
    return total;
  }
  async function search(url: string, filters: Record<string, string>) {
    await wait(pauseMs);
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
    await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 30_000 }), page.evaluate((values) => {
      const form = document.querySelector<HTMLFormElement>("#searchForm")!;
      for (const [name, value] of Object.entries(values)) for (const option of form.querySelector<HTMLSelectElement>(`select[name="${name}"]`)!.options) option.selected = option.value === value;
      form.submit();
    }, filters)]);
  }
  while (queue.length && seen.size < 150) {
    const url = queue.shift()!;
    if (seen.has(url) || skipped.test(url) || !/\/category\/browse\/[A-Z0-9]+$/i.test(url)) continue;
    seen.add(url);
    const category = url.split("/").at(-1)!;
    try {
      await wait(pauseMs);
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      queue.push(...await categoryLinks());
      if (await readList(category) < listLimit) continue;
      const courseTypes = await page.locator('#searchForm select[name="CourseTypes"] option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value).filter(Boolean));
      if (!courseTypes.length) throw new Error("the list is cut off and has no course filter");
      for (const courseType of courseTypes) {
        await search(url, { CourseTypes: courseType });
        if (await readList(category) < listLimit) continue;
        for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]) {
          await search(url, { CourseTypes: courseType, DaysOfWeek: day });
          if (await readList(category) >= listLimit) { incomplete += 1; console.log(`INCOMPLETE ${category}: more than ${listLimit} courses on ${day}`); }
        }
      }
    } catch (error) { incomplete += 1; console.log(`INCOMPLETE ${category}: ${error instanceof Error ? error.message.split("\n")[0] : "failed"}`); }
  }
  await browser.close();
  for (const course of courses.values()) console.log(`COURSE ${JSON.stringify(course)}`);
  console.log(`SUMMARY ${JSON.stringify({ categories: seen.size, courses: courses.size, incomplete })}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
