import { chromium } from "playwright";

/**
 * Reads the public activities at chosen places on an ActiveNet booking site, such as one village in
 * a large city, and prints one "ACTIVITY {json}" line for each. It only prints what it finds.
 * Leave out the places to read everything on the site, as for a single town.
 * LOCALPLAY_ACTIVENET_SHARD=2/6 reads the second of six equal parts, for large sites.
 * LOCALPLAY_ACTIVENET_SITE=ottawa LOCALPLAY_ACTIVENET_CENTRES="Richmond Memorial Community Centre|Richmond Public School"
 */
const site = process.env.LOCALPLAY_ACTIVENET_SITE || "";
const wanted = (process.env.LOCALPLAY_ACTIVENET_CENTRES || "").split("|").map((name) => name.trim()).filter(Boolean);
const [shard, shards] = (process.env.LOCALPLAY_ACTIVENET_SHARD || "1/1").split("/").map(Number);
const perPage = 20;
const pauseMs = 700;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Item = { id: number | string; name: string; ages?: string; days_of_week?: string; time_range?: string; date_range_start?: string; date_range_end?: string; location?: { label?: string } };
type Price = { free?: boolean; estimate_price?: string; prices?: { details?: { price: string; description?: string }[] }[] };
type Detail = { space_status?: string; category?: string; sub_category?: string; catalog_description?: string; other_info?: { sessions?: number }; centers?: { name: string; address1?: string; latitude?: number; longitude?: number }[] };

/** The readings are public, so they hold only the fields LocalPlay uses, without emails or phone numbers. */
const withoutContacts = (text = "") => text.replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]").replace(/(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, "[phone]");
const publishedItem = ({ id, name, ages, days_of_week, time_range, date_range_start, date_range_end, location }: Item) => ({ id, name: withoutContacts(name), ages, days_of_week, time_range, date_range_start, date_range_end, location: { label: location?.label } });
const publishedPrice = (price: Price) => ({
  free: price?.free, estimate_price: withoutContacts(price?.estimate_price),
  prices: (price?.prices || []).map((group) => ({ details: (group.details || []).map((line) => ({ price: line.price, description: withoutContacts(line.description) })) })),
});
const published = (detail: Detail) => ({
  space_status: detail.space_status, category: detail.category, sub_category: detail.sub_category,
  catalog_description: withoutContacts(detail.catalog_description), other_info: { sessions: detail.other_info?.sessions },
  centers: detail.centers?.map(({ name, address1, latitude, longitude }) => ({ name, address1, latitude, longitude })),
});

async function main() {
  if (!/^[a-z0-9]+$/i.test(site)) throw new Error("Set LOCALPLAY_ACTIVENET_SITE.");
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" })).newPage();
  if (!(shard >= 1 && shard <= shards)) throw new Error("LOCALPLAY_ACTIVENET_SHARD looks like 2/6.");
  await page.goto(`https://anc.ca.apm.activecommunities.com/${site}/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list`, { waitUntil: "load", timeout: 45_000 });
  const call = async (path: string, body?: unknown, pageNumber = 1) => {
    try { return await request(path, body, pageNumber); }
    catch { await wait(5_000); return request(path, body, pageNumber); }
  };
  const request = async (path: string, body: unknown, pageNumber: number) => {
    await wait(pauseMs);
    return page.evaluate(async ({ url, body, pageNumber }) => {
      const response = await fetch(url, body ? { method: "POST", headers: { "Content-Type": "application/json", page_info: JSON.stringify({ order_by: "Name", page_number: pageNumber, total_records_per_page: 20 }) }, body: JSON.stringify(body) } : undefined);
      if (!response.ok) throw new Error(`${url} answered ${response.status}`);
      return response.json();
    }, { url: `/${site}/rest/${path}locale=en-US`, body, pageNumber });
  };

  const centres = wanted.length ? (await call("activities/filters?")).body.centers as { id: string; desc: string }[] : [];
  let failed = 0;
  for (const name of wanted.length ? wanted : [""]) {
    const centre = name ? centres.find((item) => item.desc === name) : { id: "", desc: "Every place" };
    if (!centre) { failed += 1; console.log(`NOT FOUND ${name}`); continue; }
    const items = new Map<string, Item>();
    const readPage = (number: number) => call("activities/list?", { activity_search_pattern: { activity_select_param: 2, center_ids: centre.id ? [centre.id] : [] }, activity_transfer_pattern: {} }, number);
    const { total_records: total, total_page: pages } = (await readPage(1)).headers.page_info;
    const first = Math.floor(((shard - 1) * pages) / shards) + 1;
    const last = Math.floor((shard * pages) / shards);
    const expected = Math.max(0, Math.min(total, last * perPage) - (first - 1) * perPage);
    for (let number = first; number <= last; number += 1) {
      const list = await readPage(number);
      for (const item of list.body.activity_items || []) items.set(String(item.id), item);
    }
    if (items.size !== expected) failed += 1;
    console.log(`CENTRE ${JSON.stringify({ ...centre, total, pages: `${first}-${last}`, expected, read: items.size })}`);
    for (const [id, item] of items) {
      try {
        const detail = (await call(`activity/detail/${id}?`)).body.detail;
        const price = (await call(`activity/detail/estimateprice/${id}?`)).body.estimateprice;
        console.log(`ACTIVITY ${JSON.stringify({ id, centre: centre.desc, item: publishedItem(item), detail: published(detail), price: publishedPrice(price) })}`);
      } catch (error) { failed += 1; console.log(`FAILED ${id}: ${String(error).split("\n")[0]}`); }
    }
  }
  console.log(`SUMMARY ${JSON.stringify({ site, failed })}`);
  await browser.close();
}
main().catch((error) => { console.error(error); process.exit(1); });
