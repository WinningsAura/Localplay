import { chromium } from "playwright";
const clean = (t: string) => t.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]");
async function main() {
  const b = await chromium.launch(); const c = await b.newContext({ userAgent: "Mozilla/5.0 (compatible; ProgramDetailsBot/1.0)" });
  await c.addInitScript("globalThis.__name = (value) => value");
  await Promise.all([
    ...["ottawa", "richmondhill"].map(async (site) => {
      const p = await c.newPage();
      try {
        const r = await p.goto(`https://anc.ca.apm.activecommunities.com/${site}/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list`, { waitUntil: "load", timeout: 45_000 });
        await p.waitForTimeout(1500);
        const out = await p.evaluate(async (site) => {
          const call = async (path: string, body?: unknown) => (await fetch(`/${site}/rest/${path}locale=en-US`, body ? { method: "POST", headers: { "Content-Type": "application/json", page_info: JSON.stringify({ order_by: "Name", page_number: 1, total_records_per_page: 20 }) }, body: JSON.stringify(body) } : undefined)).json();
          const centers = (await call("activities/filters?")).body.centers as { id: string; desc: string }[];
          const wanted = site === "ottawa" ? centers.filter((x) => /stitts|goulbourn|cardel|leroux|pretty|barrhaven|minto|walter baker|larkin|ken ross|nepean south|longfields|half moon|stonebridge|strandherd|john mccrae|mother teresa|clarke/i.test(x.desc)) : [{ id: "", desc: "ALL" }, ...centers];
          const counts: string[] = [];
          for (const x of wanted.slice(0, 60)) { counts.push(`${x.desc}=${(await call("activities/list?", { activity_search_pattern: { activity_select_param: 2, center_ids: x.id ? [x.id] : [] }, activity_transfer_pattern: {} })).headers.page_info.total_records}`); await new Promise((r) => setTimeout(r, 500)); }
          return { all: centers.length, counts, names: site === "ottawa" ? centers.map((x) => x.desc) : [] };
        }, site);
        console.log("AN", site, r?.status(), JSON.stringify(out));
      } catch (e) { console.log("AN", site, "ERR", String(e).split("\n")[0]); }
    }),
  ]);
  await b.close();
}
main();
