import { chromium } from "playwright";

/**
 * Reads the public activities at chosen places on an ActiveNet booking site, such as one village in
 * a large city, and prints one "ACTIVITY {json}" line for each. It only prints what it finds.
 * LOCALPLAY_ACTIVENET_SITE=ottawa LOCALPLAY_ACTIVENET_CENTRES="Richmond Memorial Community Centre|Richmond Public School"
 */
const site = process.env.LOCALPLAY_ACTIVENET_SITE || "";
const wanted = (process.env.LOCALPLAY_ACTIVENET_CENTRES || "").split("|").map((name) => name.trim()).filter(Boolean);
const pauseMs = 700;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Item = { id: number | string; name: string };

async function main() {
  if (!/^[a-z0-9]+$/i.test(site) || !wanted.length) throw new Error("Set LOCALPLAY_ACTIVENET_SITE and LOCALPLAY_ACTIVENET_CENTRES.");
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" })).newPage();
  await page.goto(`https://anc.ca.apm.activecommunities.com/${site}/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list`, { waitUntil: "load", timeout: 45_000 });
  const call = async (path: string, body?: unknown, pageNumber = 1) => {
    await wait(pauseMs);
    return page.evaluate(async ({ url, body, pageNumber }) => {
      const response = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json", page_info: JSON.stringify({ order_by: "Name", page_number: pageNumber, total_records_per_page: 20 }) }, body: JSON.stringify(body) } : undefined);
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return response.json();
    }, { url: `/${site}/rest/${path}locale=en-US`, body, pageNumber });
  };

  const centres = (await call("activities/filters?")).body.centers as { id: string; desc: string }[];
  let failed = 0;
  for (const name of wanted) {
    const centre = centres.find((item) => item.desc === name);
    if (!centre) { failed += 1; console.log(`NOT FOUND ${name}`); continue; }
    const items = new Map<string, Item>();
    let expected = 0;
    for (let number = 1, pages = 1; number <= pages && number <= 100; number += 1) {
      const list = await call("activities/list?", { activity_search_pattern: { activity_select_param: 2, center_ids: [centre.id] }, activity_transfer_pattern: {} }, number);
      expected = list.headers.page_info.total_records; pages = list.headers.page_info.total_page;
      for (const item of list.body.activity_items || []) items.set(String(item.id), item);
    }
    if (items.size !== expected) failed += 1;
    console.log(`CENTRE ${JSON.stringify({ ...centre, expected, read: items.size })}`);
    for (const [id, item] of items) {
      try {
        const detail = (await call(`activity/detail/${id}?`)).body.detail;
        const price = (await call(`activity/detail/estimateprice/${id}?`)).body.estimateprice;
        const dates = (await call(`activity/detail/meetingandregistrationdates/${id}?`)).body.meeting_and_registration_dates;
        console.log(`ACTIVITY ${JSON.stringify({ id, centre: centre.desc, item, detail, price, dates })}`);
      } catch (error) { failed += 1; console.log(`FAILED ${id}: ${String(error).split("\n")[0]}`); }
    }
  }
  console.log(`SUMMARY ${JSON.stringify({ site, failed })}`);
  await browser.close();
}
main().catch((error) => { console.error(error); process.exit(1); });
