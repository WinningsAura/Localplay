import puppeteer from "puppeteer-core";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const outputFile = path.join(root, "data", "simcoe-programs.json");
const chrome = process.env.LOCALPLAY_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const municipalityFilter = process.env.LOCALPLAY_MUNICIPALITY?.trim().toLowerCase() || "";
const selectedSources = (sources) => municipalityFilter ? sources.filter((source) => source.municipality.toLowerCase() === municipalityFilter) : sources;

const recDeskSources = [
  {
    municipality: "Penetanguishene",
    organization: "Town of Penetanguishene",
    url: "https://top.recdesk.com/Community/Program",
    latitude: 44.7689,
    longitude: -79.9337,
  },
];

const activeNetSources = [
  {
    municipality: "Innisfil",
    organization: "Town of Innisfil",
    url: "https://anc.ca.apm.activecommunities.com/activeinnisfil/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list",
    latitude: 44.3009,
    longitude: -79.6110,
  },
  {
    municipality: "Barrie",
    organization: "City of Barrie",
    url: "https://anc.ca.apm.activecommunities.com/barrie/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list",
    latitude: 44.3894,
    longitude: -79.6903,
  },
  {
    municipality: "Orillia",
    organization: "City of Orillia",
    url: "https://anc.ca.apm.activecommunities.com/cityoforillia/activity/search?onlineSiteId=0&activity_select_param=2&viewMode=list",
    latitude: 44.6082,
    longitude: -79.4197,
  },
];

const perfectMindSources = [
  { municipality: "Newmarket", organization: "Town of Newmarket", url: "https://newmarket.perfectmind.com/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406", latitude: 44.0592, longitude: -79.4613 },
  { municipality: "Clearview", organization: "Township of Clearview", url: "https://clearview.perfectmind.com/38974/Marketing/BookMe4?widgetId=c9a2d751-7ef8-4d55-9b41-4edb57d8606a", latitude: 44.4212, longitude: -80.1044 },
  { municipality: "Essa", organization: "Township of Essa", url: "https://townshipofessa.perfectmind.com/25387/Clients/BookMe4?widgetId=38d0547c-dcab-4165-815b-704a1080725c&embed=False", latitude: 44.3168, longitude: -79.8839 },
  { municipality: "New Tecumseth", organization: "Town of New Tecumseth", url: "https://townofnewtecumseth.perfectmind.com/23798/Clients/BookMe4?widgetId=fb9cd293-a7d0-48d9-a83a-9bea6a90c05f&embed=False", latitude: 44.1539, longitude: -79.8683 },
  { municipality: "Springwater", organization: "Township of Springwater", url: "https://townshipofspringwater.perfectmind.com/25047/Clients/BookMe4?widgetId=a47cdd9a-3c83-40a6-863a-f991413fc1d9", latitude: 44.4334, longitude: -79.8664 },
  { municipality: "Tiny", organization: "Township of Tiny", url: "https://townshipoftiny.perfectmind.com/25280/Clients/BookMe4?widgetId=9cdda179-f753-4689-97e5-0357f12fa83e", latitude: 44.6834, longitude: -79.9580 },
];

const modernPerfectMindSources = [
  { municipality: "Tay", organization: "Township of Tay", url: "https://townshipoftay.perfectmind.com/24055/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406", latitude: 44.7206, longitude: -79.7710 },
];

const univerusSources = [
  { municipality: "Severn", organization: "Township of Severn", url: "https://app.univerusrec.com/severnpub/courses/index.asp", latitude: 44.7507, longitude: -79.5248 },
  { municipality: "Wasaga Beach", organization: "Town of Wasaga Beach", url: "https://app.univerusrec.com/wasagabeachpub/courses/index.asp", latitude: 44.5206, longitude: -80.0169 },
];

function presentation(category, title) {
  const value = `${category} ${title}`.toLowerCase();
  if (/swim|aqua|lifeguard/.test(value)) return { activity: "Swimming", emoji: "🏊", accent: "#dff5f1" };
  if (/skate|shinny|hockey/.test(value)) return { activity: "Skating", emoji: "⛸️", accent: "#e6edff" };
  if (/basketball/.test(value)) return { activity: "Basketball", emoji: "🏀", accent: "#fff2c9" };
  if (/pickleball|tennis|badminton/.test(value)) return { activity: "Racquet sports", emoji: "🏸", accent: "#e8f3d9" };
  if (/art|museum|craft|paint/.test(value)) return { activity: "Arts", emoji: "🎨", accent: "#ffe9e3" };
  if (/dance|cheer/.test(value)) return { activity: "Dance", emoji: "💃", accent: "#eee9ff" };
  if (/camp/.test(value)) return { activity: "Camps", emoji: "🏕️", accent: "#e8f3d9" };
  if (/fitness|yoga|aquafit|qigong|cardio|active/.test(value)) return { activity: "Fitness", emoji: "💪", accent: "#fff2c9" };
  return { activity: "Recreation", emoji: "🎯", accent: "#e6edff" };
}

function availability(title, remaining, action) {
  const text = `${title} ${remaining} ${action}`.toLowerCase();
  if (/cancelled|canceled/.test(text)) return "Cancelled";
  if (/wait\s*list|waitlist/.test(text)) return "Waitlist";
  if (/registration ended|registration closed|no online registration/.test(text)) return "Registration closed";
  if (/full/.test(text)) return "Full";
  const spots = Number(String(remaining).match(/\d+/)?.[0]);
  if (Number.isFinite(spots) && spots > 0 && spots <= 3) return "Limited spots";
  if (Number.isFinite(spots) && spots > 3) return "Open";
  if (/register now/.test(text)) return "Open";
  return "Check availability";
}

/** Reads about three weeks of a drop-in timetable and lists each activity once with its weekly times. */
async function readDropIns(page, source, category) {
  const lastDay = new Date(Date.now() + 21 * 86_400_000);
  const sessions = () => page.evaluate(() => {
    let date = "";
    const found = [];
    for (const item of document.querySelectorAll(".bm-marker-row, .bm-class-container")) {
      if (item.classList.contains("bm-marker-row")) { date = item.textContent.trim().replace(/\s+/g, " "); continue; }
      const lines = [...item.querySelectorAll(".bm-group-item-desc .anchor span")].map((span) => span.textContent.trim().replace(/\s+/g, " ")).filter(Boolean);
      const button = item.querySelector(".bm-class-details");
      found.push({
        date, title: item.querySelector(".bm-class-title")?.textContent.trim().replace(/\s+/g, " ") || "",
        time: lines.find((line) => /\d:\d\d [ap]m/i.test(line)) || "",
        place: item.querySelector(".location-block span")?.textContent.trim().replace(/\s+/g, " ") || "",
        price: lines.find((line) => /^\$|no fee|^free/i.test(line)) || "",
        age: lines.find((line) => /\bage|\byears?\b|\byrs?\b/i.test(line)) || "",
        link: button?.getAttribute("onclick")?.match(/'([^']+)'/)?.[1] || "",
      });
    }
    return found;
  });
  const dayOf = (text) => new Date(`${text.replace(/^\w+,\s*/, "").replace(/(\d)(?:st|nd|rd|th)/, "$1")} 12:00 UTC`);
  let list = await sessions();
  for (let attempt = 0; attempt < 40 && list.length && dayOf(list.at(-1).date) < lastDay; attempt += 1) {
    const more = await page.evaluate(() => {
      const link = document.querySelector("#load-more");
      if (!link || getComputedStyle(link).display === "none") return false;
      link.click();
      return true;
    });
    if (!more) break;
    let next = list;
    for (let wait = 0; wait < 12 && next.length === list.length; wait += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      next = await sessions();
    }
    if (next.length === list.length) break;
    list = next;
  }
  const groups = new Map();
  for (const session of list.filter((item) => item.title && item.time && item.date)) {
    // "Alliston Arena - Hall - Alliston Arena" repeats the building.
    const parts = session.place.split(" - ");
    if (parts.length > 1 && parts[0].toLowerCase() === parts.at(-1).toLowerCase()) parts.pop();
    const place = parts.join(" - ") || source.municipality;
    const key = `${session.title}|${place}|${session.price}`.toLowerCase();
    if (!groups.has(key)) groups.set(key, { ...session, place, sessions: [] });
    groups.get(key).sessions.push(session);
  }
  const longDate = (date) => date.toLocaleDateString("en-CA", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
  const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
  const programs = [];
  for (const group of groups.values()) {
    const byHours = new Map();
    for (const session of group.sessions) {
      const hours = session.time.toUpperCase().replace(/\b0(\d:)/g, "$1").replace(/\s*-\s*/, "–");
      byHours.set(hours, (byHours.get(hours) || new Set()).add(dayOf(session.date).toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "long" })));
    }
    const times = [...byHours].map(([hours, days]) => `${week.filter((day) => days.has(day)).join(", ")} · ${hours}`);
    const dates = group.sessions.map((session) => dayOf(session.date)).sort((a, b) => a - b);
    const shown = times.length > 7 ? times.slice(0, 6) : times;
    const missing = week.filter((day) => !shown.join().includes(day) && times.join().includes(day));
    const more = times.length > shown.length ? ` | +${times.length - shown.length} more times${missing.length ? `, including ${missing.join(", ")}` : ""}` : "";
    const style = presentation(category, group.title);
    const link = group.sessions.at(-1).link;
    programs.push({
      tag: `${style.activity.toUpperCase()} · DROP-IN`, title: group.title.replace(/\s*#\d+\s*$/, ""), org: source.organization, place: group.place,
      time: `${shown.join(" | ")}${more} · Timetable seen for ${longDate(dates[0])} to ${longDate(dates.at(-1))}`,
      // "$0.00 - $8.25" starts at zero for pass holders, so showing it first would read as free.
      age: group.age || "See program details", price: group.price.replace(/^\$0\.00 - (?=\$)/, "Up to ") || "See current fee",
      accent: style.accent, emoji: style.emoji, url: link ? new URL(link, source.url).toString() : source.url, checked, activity: style.activity, province: "Ontario",
      municipality: source.municipality, latitude: source.latitude, longitude: source.longitude, source: "Official PerfectMind public catalogue",
      sessionCount: new Set(group.sessions.map((session) => `${dayOf(session.date).getUTCDay()} ${session.time}`)).size, availability: "Drop-in",
    });
  }
  // The timetable rarely gives an age, but each session's own page does.
  for (const program of programs.filter((item) => item.age === "See program details" && item.url !== source.url)) {
    try {
      await page.goto(program.url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await new Promise((resolve) => setTimeout(resolve, 900));
      const text = await page.evaluate(() => document.body.innerText.replace(/[ \t]+/g, " "));
      if (programs.indexOf(program) < 2) console.log(`SESSION ${JSON.stringify(text.replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]").slice(0, 1500))}`);
      const age = text.match(/^\s*Ages?(?: (?:range|restrictions?|group))?\s*:?\s*\n?\s*([^\n]*\d[^\n]{0,40})$/im)?.[1]?.trim();
      if (age) program.age = age;
    } catch { /* The age stays unknown. */ }
  }
  return programs;
}

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const programs = [];
try {
  for (const source of selectedSources(recDeskSources)) {
    const page = await browser.newPage();
    await page.goto(source.url, { waitUntil: "networkidle2", timeout: 60_000 });
    await page.waitForSelector('a[href*="/Community/Program/Detail"]', { timeout: 30_000 });

    const pages = await page.$$eval(".pagination a", (links) => Math.max(1, ...links.map((link) => Number(link.textContent.trim())).filter(Number.isFinite)));
    for (let pageNumber = 1; pageNumber <= pages; pageNumber += 1) {
      if (pageNumber > 1) {
        const previousFirst = await page.$eval('a[href*="/Community/Program/Detail"]', (link) => link.getAttribute("href"));
        const clicked = await page.evaluate((nextPage) => {
          const link = [...document.querySelectorAll(".pagination a")].find((item) => item.textContent.trim() === String(nextPage));
          if (!link) return false;
          link.click();
          return true;
        }, pageNumber);
        if (!clicked) break;
        await page.waitForFunction((previous) => document.querySelector('a[href*="/Community/Program/Detail"]')?.getAttribute("href") !== previous, {}, previousFirst);
      }

      const rows = await page.evaluate(() => {
        const result = [];
        let category = "Recreation";
        for (const row of document.querySelectorAll("table tbody > tr")) {
          if (row.classList.contains("category-header")) {
            category = row.querySelector("strong")?.textContent.trim() || "Recreation";
            continue;
          }
          const link = row.querySelector('a[href*="/Community/Program/Detail"]');
          if (!link) continue;
          const detail = row.nextElementSibling;
          const cells = [...(detail?.querySelectorAll(":scope > td") || [])];
          const value = (index) => cells[index]?.innerText.replace(/^(Dates|Days|Ages|Grades|Openings|Remaining)\s*/i, "").trim() || "";
          result.push({
            category,
            title: link.textContent.trim(),
            url: new URL(link.getAttribute("href"), location.href).toString(),
            subgroup: row.querySelector("td.text-right div > div")?.textContent.trim() || category,
            dates: value(0),
            days: value(1),
            ages: value(2).replace(/Not specified/gi, "").replace(/^-$/, "").trim(),
            grades: value(3).replace(/Not specified/gi, "").replace(/^-$/, "").trim(),
            openings: value(4),
            remaining: value(5),
            action: cells[6]?.innerText.trim() || "",
          });
        }
        return result;
      });

      // RecDesk's public list omits fees and facility details even though both
      // are available on each public detail page. Fetch a small batch at a
      // time to enrich records without overwhelming the municipal catalogue.
      for (let offset = 0; offset < rows.length; offset += 2) {
        const batch = rows.slice(offset, offset + 2);
        const details = await page.evaluate(async (items) => Promise.all(items.map(async (item) => {
          try {
            const response = await fetch(item.url, { credentials: "same-origin" });
            if (!response.ok) return {};
            const document = new DOMParser().parseFromString(await response.text(), "text/html");
            const tables = [...document.querySelectorAll("table")];
            const feeTable = tables.find((table) => /Program Fees/i.test(table.querySelector("caption")?.textContent || ""));
            const scheduleTable = tables.find((table) => /Program Schedule/i.test(table.querySelector("caption")?.textContent || ""));
            const amounts = [...(feeTable?.querySelectorAll("tbody tr") || [])]
              .map((row) => [...row.querySelectorAll("th,td")].map((cell) => cell.textContent.trim()))
              .flatMap((cells) => cells.filter((cell) => /^\$\d[\d,.]*(?:\.\d{2})?$/.test(cell)));
            const sessions = [...(scheduleTable?.querySelectorAll("tbody tr") || [])]
              .map((row) => [...row.querySelectorAll("th,td")].map((cell) => cell.textContent.trim()).filter(Boolean))
              .filter((cells) => cells.length >= 4);
            return {
              price: [...new Set(amounts)].slice(0, 2).join(" / "),
              location: sessions[0]?.at(-1) || "",
              exactSchedule: sessions[0]?.slice(0, -1).join(" · ") || "",
              sessionCount: sessions.length,
            };
          } catch { return {}; }
        })), batch);
        details.forEach((detail, index) => Object.assign(batch[index], detail));
        if (offset + 2 < rows.length) await new Promise((resolve) => setTimeout(resolve, 300));
      }

      const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
      for (const row of rows) {
        const style = presentation(`${row.category} ${row.subgroup}`, row.title);
        const status = availability(row.title, row.remaining, row.action);
        programs.push({
          tag: `${style.activity.toUpperCase()} · ${status.toUpperCase()}`,
          title: row.title,
          org: source.organization,
          place: row.location || source.municipality,
          time: row.exactSchedule || [row.dates, row.days].filter(Boolean).join(" · ") || "See program details",
          age: row.ages || row.grades || row.subgroup || "See program details",
          price: row.price || "See current fee",
          accent: style.accent,
          emoji: style.emoji,
          url: row.url,
          checked,
          activity: style.activity,
          province: "Ontario",
          municipality: source.municipality,
          latitude: source.latitude,
          longitude: source.longitude,
          source: "Official RecDesk public catalogue",
          sessionCount: row.sessionCount || 1,
          availability: status,
          openings: row.openings,
          remaining: row.remaining,
        });
      }
    }
    await page.close();
  }

  for (const source of selectedSources(activeNetSources)) {
    const page = await browser.newPage();
    await page.goto(source.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForSelector('a[href*="Activity_Search/"]', { timeout: 30_000 });
    let stable = 0;
    let previousCount = 0;
    for (let attempt = 0; attempt < 100 && stable < 4; attempt += 1) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await new Promise((resolve) => setTimeout(resolve, 750));
      const count = await page.$$eval('a[href*="Activity_Search/"]', (links) => links.length);
      stable = count === previousCount ? stable + 1 : 0;
      previousCount = count;
    }
    const rows = await page.evaluate(() => [...document.querySelectorAll('a[href*="Activity_Search/"]')].map((link) => {
      const title = link.textContent.trim().replace(/^\*/, "");
      const card = link.closest(".activity-card") || link.closest('[role="region"]') || link.closest("li");
      const lines = (card?.innerText || "").split("\n").map((item) => item.trim()).filter(Boolean);
      const titleIndex = lines.findIndex((line) => line.replace(/^\*/, "") === title);
      const beforeTitle = titleIndex >= 0 ? lines.slice(0, titleIndex) : [];
      const details = (titleIndex >= 0 ? lines.slice(titleIndex + 1) : lines)
        .filter((line) => !/^#\d+\/?$/.test(line) && !/^View Registration Info$/i.test(line));
      const openingsIndex = details.findIndex((line) => /^Openings?\s+\d+/i.test(line));
      const labelledAgeIndex = details.findIndex((line) => /^(Age\b|Any\b|All ages\b)/i.test(line));
      const ageIndex = labelledAgeIndex >= 0 ? labelledAgeIndex : openingsIndex > 0 ? openingsIndex - 1 : -1;
      const placeIndex = openingsIndex >= 0 ? openingsIndex + 1 : ageIndex >= 0 ? ageIndex + 1 : -1;
      const place = placeIndex >= 0 && details[placeIndex] && details[placeIndex] !== "N/A"
        ? details[placeIndex]
        : "Municipal recreation facility";
      const schedule = placeIndex >= 0 ? details.slice(placeIndex + 1).join(" · ") : "";
      return {
        title,
        url: link.href,
        age: ageIndex >= 0 ? details[ageIndex].replace(/\/$/, "").trim() : "",
        status: openingsIndex >= 0 ? details[openingsIndex] : "",
        place,
        schedule: [...beforeTitle, schedule].filter(Boolean).join(" · "),
      };
    }));
    const groups = new Map();
    for (const row of rows) {
      // Some ActiveNet layouts put the activity ID in the age column and shift
      // age/facility one position to the right. Never expose that internal ID.
      if (/^#\d+\/?$/.test(row.age)) {
        row.age = row.place?.replace(/\/$/, "").trim() || "See program details";
        row.place = row.schedule.replace(/^Openings?\s+\d+\s*[^A-Za-z0-9]+\s*/i, "").trim() || "Municipal recreation facility";
        row.schedule = "See program details";
      }
      const group = groups.get(row.title) || { ...row, ages: [], places: [], sessions: [], statuses: [] };
      if (row.age && !group.ages.includes(row.age)) group.ages.push(row.age);
      if (row.place && !group.places.includes(row.place)) group.places.push(row.place);
      if (row.schedule && !group.sessions.includes(row.schedule)) group.sessions.push(row.schedule);
      if (row.status && !group.statuses.includes(row.status)) group.statuses.push(row.status);
      groups.set(row.title, group);
    }
    const groupList = [...groups.values()];
    for (let offset = 0; offset < groupList.length; offset += 1) {
      const batch = groupList.slice(offset, offset + 1);
      const details = await Promise.all(batch.map(async (group) => {
        const detailPage = await browser.newPage();
        try {
          await detailPage.goto(group.url, { waitUntil: "domcontentloaded", timeout: 45_000 });
          await new Promise((resolve) => setTimeout(resolve, 350));
          return await detailPage.$eval("body", (body, expectedTitle) => {
            const lines = body.innerText.split("\n").map((line) => line.trim()).filter(Boolean);
            const titleIndex = lines.findIndex((line) => line === expectedTitle);
            const meetingIndex = lines.findIndex((line) => /^Activity meeting dates$/i.test(line));
            const moreIndex = lines.findIndex((line, index) => index > meetingIndex && /^More Information$/i.test(line));
            const locationIndex = lines.findIndex((line) => /^Activity location$/i.test(line));
            const age = lines.find((line, index) => index > titleIndex && index < (locationIndex >= 0 ? locationIndex : meetingIndex) && /(?:\d+\s*(?:yrs?|mos?|months?)\s*\+|\d+\s*(?:yrs?|mos?)\s*-|All ages)/i.test(line)) || "";
            const dates = meetingIndex >= 0 ? lines[meetingIndex + 1] || "" : "";
            const scheduleLines = meetingIndex >= 0 && moreIndex > meetingIndex
              ? lines.slice(meetingIndex + 2, moreIndex).filter((line) => !/^Exception date/i.test(line) && !/^\d{1,2}\s+[A-Z][a-z]{2}\s+\d{4}(?:\s*\/.*)?$/.test(line))
              : [];
            const price = lines.find((line) => /^\$\d[\d,.]*(?:\.\d{2})?(?:\s*-\s*\$\d[\d,.]*(?:\.\d{2})?)?$/.test(line)) || "";
            const openings = lines.find((line) => /^\d+\s+openings? remaining$/i.test(line)) || "";
            let location = locationIndex >= 0 ? lines[locationIndex + 1] || "" : "";
            if (!location && age) {
              const candidate = lines[lines.indexOf(age) - 1] || "";
              if (candidate && !/^\w{3}\s+\d{1,2},\s+\d{4}/.test(candidate)) location = candidate;
            }
            return { age, location, price, openings, schedule: [dates, ...scheduleLines].filter(Boolean).join(" · ") };
          }, group.title);
        } catch {
          return {};
        } finally {
          await detailPage.close();
        }
      }));
      details.forEach((detail, index) => { batch[index].detail = detail; });
    }
    const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
    for (const group of groups.values()) {
      const style = presentation("", group.title);
      const statusText = [group.statuses.join(" / "), group.detail?.openings].filter(Boolean).join(" / ");
      const status = availability(group.title, statusText, statusText);
      programs.push({
        tag: `${style.activity.toUpperCase()} · ${status.toUpperCase()}`,
        title: group.title,
        org: source.organization,
        place: group.detail?.location || group.places.join(" / ") || "Municipal recreation facility",
        time: group.detail?.schedule || group.sessions.slice(0, 3).join(" | ") + (group.sessions.length > 3 ? ` | +${group.sessions.length - 3} more sessions` : ""),
        age: group.detail?.age || group.ages.join(" / ") || "See program details",
        price: group.detail?.price || "See current fee",
        accent: style.accent,
        emoji: style.emoji,
        url: group.url,
        checked,
        activity: style.activity,
        province: "Ontario",
        municipality: source.municipality,
        latitude: source.latitude,
        longitude: source.longitude,
        source: "Official ActiveNet public catalogue",
        sessionCount: group.sessions.length,
        availability: status,
      });
    }
    await page.close();
  }

  for (const source of selectedSources(perfectMindSources)) {
    const page = await browser.newPage();
    await page.goto(source.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForSelector(".bm-category-calendar-link.enabled", { timeout: 30_000 });
    await page.waitForFunction(() => [...document.querySelectorAll(".bm-category-calendar-link.enabled")]
      .some((link) => !link.classList.contains("makeup-link") && link.textContent.trim()), { timeout: 30_000 });
    // Several categories can share a name, such as "Sports" for each age group, so they are opened by position.
    const categories = await page.$$eval(".bm-category-calendar-link", (links) => links
      .map((link, index) => ({ index, name: link.textContent.trim(), open: link.classList.contains("enabled") && !link.classList.contains("makeup-link") }))
      .filter((link) => link.open && link.name));
    for (const { index, name: category } of categories) {
      await page.goto(source.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.waitForFunction((position, name) => document.querySelectorAll(".bm-category-calendar-link")[position]?.textContent.trim() === name, { timeout: 30_000 }, index, category);
      await new Promise((resolve) => setTimeout(resolve, 500));
      await page.evaluate((position) => document.querySelectorAll(".bm-category-calendar-link")[position].click(), index);
      try { await page.waitForSelector(".bm-group-item-row, .bm-group-expander, .bm-class-container", { timeout: 10_000 }); }
      catch { console.log(`EMPTY ${source.municipality} ${index} ${category} ${page.url().split("?")[0]}`); continue; }
      if (await page.$(".bm-class-container")) {
        const found = await readDropIns(page, source, category);
        programs.push(...found);
        console.log(`CATEGORY ${source.municipality} ${index} ${category} drop-ins ${found.length}`);
        continue;
      }
      // Some towns fold away the classes in each group until "Show" is pressed. A lone group opens by itself, and pressing then would close it.
      await new Promise((resolve) => setTimeout(resolve, 3_500));
      for (let press = 0; press < 80; press += 1) {
        const pressed = await page.evaluate(() => {
          const button = [...document.querySelectorAll("a, button, span, div")].find((item) => !item.children.length && item.textContent.trim() === "Show" && item.getClientRects().length && !item.dataset.pressed);
          if (!button) return false;
          button.dataset.pressed = "yes";
          button.click();
          return true;
        });
        if (!pressed) break;
        await new Promise((resolve) => setTimeout(resolve, 1_200));
      }
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const loaded = await page.evaluate(() => {
          const link = document.querySelector("#load-more");
          if (!link || getComputedStyle(link).display === "none") return false;
          link.click();
          return true;
        });
        if (!loaded) break;
        await new Promise((resolve) => setTimeout(resolve, 1_000));
      }
      const rows = await page.$$eval(".bm-group-item-row", (items) => items.map((item) => ({
        title: item.querySelector(".bm-group-item-name")?.textContent.trim() || "",
        courseId: item.querySelector(".bm-group-item-course-id")?.textContent.trim() || "",
        date: item.querySelector(".bm-group-item-desc .anchor span")?.textContent.trim() || "",
        sessions: item.querySelector(".class-sessions-number")?.textContent.trim() || "",
        occurrence: item.querySelector(".occurrence")?.textContent.trim() || "",
        hours: [...item.querySelectorAll(".bm-group-item-desc span")].map((span) => span.textContent.trim().replace(/\s+/g, " ")).find((text) => /^\d{1,2}:\d\d [ap]m - \d{1,2}:\d\d [ap]m$/i.test(text)) || "",
        age: [...item.querySelectorAll(".bm-group-item-desc .anchor div > span")].map((span) => span.textContent.trim()).find((text) => /age|grade/i.test(text)) || "",
        location: item.querySelector(".bm-location-facility span")?.textContent.trim() || "",
        price: item.querySelector(".bm-course-price")?.textContent.trim() || "See current fee",
        spots: item.querySelector(".bm-spots-left-label span")?.textContent.trim() || "",
        action: item.querySelector(".bm-details-button")?.textContent.trim() || "",
        url: new URL(item.querySelector(".bm-details-button")?.getAttribute("href") || location.href, location.href).toString(),
      })).filter((item) => item.title));
      console.log(`CATEGORY ${source.municipality} ${index} ${category} classes ${rows.length}`);
      if (/swim lessons/i.test(category) || !rows.length) console.log("PAGE", (await page.evaluate(() => document.body.innerText)).replace(/\s*\n\s*/g, " | ").replace(/\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}/g, "[phone]").replace(/[\w.+-]+@[\w.-]+/g, "[email]").split("Back |").pop().slice(0, 3500));
      const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
      for (const row of rows) {
        const style = presentation(category, row.title);
        const status = availability(row.title, row.spots, row.action);
        programs.push({
          tag: `${style.activity.toUpperCase()} · ${status.toUpperCase()}`,
          title: row.title,
          org: source.organization,
          place: row.location || source.municipality,
          time: [row.date, row.sessions, row.occurrence, row.hours].filter(Boolean).join(" · ") || "See program details",
          age: row.age || "See program details",
          price: row.price,
          accent: style.accent,
          emoji: style.emoji,
          url: row.url,
          checked,
          activity: style.activity,
          province: "Ontario",
          municipality: source.municipality,
          latitude: source.latitude,
          longitude: source.longitude,
          source: "Official PerfectMind public catalogue",
          sessionCount: Number(row.sessions.match(/\d+/)?.[0]) || 1,
          availability: status,
          remaining: row.spots,
          courseId: row.courseId,
        });
      }
    }
    await page.close();
  }

  for (const source of selectedSources(modernPerfectMindSources)) {
    const page = await browser.newPage();
    await page.goto(source.url, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await new Promise((resolve) => setTimeout(resolve, 4_000));
    const expanders = await page.$$(".bm-group-expander");
    for (const expander of expanders) {
      if (await expander.evaluate((element) => element.getAttribute("aria-expanded") !== "true")) await expander.click();
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    const rows = await page.$$eval(".bm-group-item", (items) => items.map((item) => {
      const lines = item.innerText.split("\n").map((line) => line.trim()).filter(Boolean);
      const rawTitle = lines[0] || "";
      const title = rawTitle.replace(/\s+#\d+\s*$/, "").trim();
      const courseId = rawTitle.match(/#(\d+)\s*$/)?.[1] || "";
      const age = lines.find((line) => /^Age:/i.test(line))?.replace(/^Age:\s*/i, "") || "";
      const price = lines.find((line) => /^\$\d/.test(line)) || "";
      const status = lines.find((line) => /^(?:Open|Closed|Full|Waitlist|Available)$/i.test(line)) || "";
      const schedule = lines.filter((line) => /^(?:Every\s+|\d{1,2}:\d{2}\s*(?:am|pm)|(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+)/i.test(line)).join(" · ");
      return { title, courseId, age, price, status, schedule };
    }).filter((item) => item.title));
    const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
    for (const row of rows) {
      const style = presentation("", row.title);
      const status = availability(row.title, row.status, row.status);
      programs.push({
        tag: `${style.activity.toUpperCase()} · ${status.toUpperCase()}`,
        title: row.title,
        org: source.organization,
        place: source.municipality,
        time: row.schedule || "See program details",
        age: row.age || "See program details",
        price: row.price || "See current fee",
        accent: style.accent,
        emoji: style.emoji,
        url: source.url,
        checked,
        activity: style.activity,
        province: "Ontario",
        municipality: source.municipality,
        latitude: source.latitude,
        longitude: source.longitude,
        source: "Official PerfectMind public catalogue",
        sessionCount: 1,
        availability: status,
        courseId: row.courseId,
      });
    }
    await page.close();
  }

  for (const source of selectedSources(univerusSources)) {
    const page = await browser.newPage();
    await page.goto(source.url, { waitUntil: "networkidle2", timeout: 60_000 });
    const categories = await page.$$eval('a[href*="viewSubCategory"]', (links) => links.map((link) => ({
      name: link.textContent.replace(/^\s*»\s*/, "").replace(/\s*\(\d+\)\s*$/, "").trim(),
      id: Number(link.getAttribute("href")?.match(/,\s*(\d+)\s*\)/)?.[1]),
    })).filter((item) => item.id));
    for (const category of categories) {
      await page.evaluate((id) => window.viewSubCategory(document.cat_form, id), category.id);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      const frame = page.frames().find((item) => item.url().includes("/courses/sub.asp"));
      if (!frame) continue;
      const rows = await frame.evaluate(() => {
        const text = document.body.innerText;
        const anchors = [...document.querySelectorAll('a.catalog[href*="viewDetails"]')].map((link) => ({
          title: link.textContent.trim(),
          courseId: link.getAttribute("href")?.match(/,\s*(\d+)\s*\)/)?.[1] || "",
        }));
        let cursor = 0;
        return anchors.map((anchor, index) => {
          const start = text.indexOf(anchor.title, cursor);
          const nextTitle = anchors[index + 1]?.title;
          const end = nextTitle ? text.indexOf(nextTitle, start + anchor.title.length) : text.length;
          const section = text.slice(start, end > start ? end : text.length);
          cursor = Math.max(start + anchor.title.length, end);
          const field = (label) => section.match(new RegExp(`${label}:?\\s*([^\\n]+)`, "i"))?.[1]?.trim() || "";
          return {
            ...anchor,
            location: field("Location"),
            date: field("Date Range"),
            time: field("Time"),
            sessions: field("Sessions"),
            status: field("Status"),
            action: /Register Now/i.test(section) ? "Register Now" : "View Details",
          };
        });
      });
      for (let offset = 0; offset < rows.length; offset += 6) {
        const batch = rows.slice(offset, offset + 6);
        const tenantPath = new URL(source.url).pathname.split("/").filter(Boolean)[0];
        const details = await page.evaluate(async (items, subcategoryId, tenant) => Promise.all(items.map(async (item) => {
          try {
            const body = new URLSearchParams({
              course_id: item.courseId,
              sub_cat_id: String(subcategoryId),
              sel_season_id: "-1",
              hide_closed_course_flg: "0",
              sort_id: "2",
              right_width: "637",
              right_height: "800",
            });
            const response = await fetch(`/${tenant}/courses/course.asp`, {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body,
            });
            if (!response.ok) return {};
            const document = new DOMParser().parseFromString((await response.text()).replace(/<br[^>]*>|<[/]p>/gi, "\n"), "text/html");
            const text = document.body.innerText.replace(/\r/g, "");
            const age = text.match(/\bAges?:\s*([^\n]+)/i)?.[1]?.trim() || text.match(/\bages\s+(\d{1,2}\s*(?:\+|(?:-|–|to)\s*\d{1,2}))/i)?.[1] || "";
            return {
              price: text.match(/\bFees?:\s*(\$\d[\d,]*(?:\.\d{2})?)/i)?.[1] || "",
              age: age.length <= 60 ? age : "",
            };
          } catch { return {}; }
        })), batch, category.id, tenantPath);
        details.forEach((detail, index) => Object.assign(batch[index], detail));
        if (offset + 6 < rows.length) await new Promise((resolve) => setTimeout(resolve, 200));
      }
      const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Toronto" }).format(new Date());
      for (const row of rows) {
        const style = presentation(category.name, row.title);
        const status = availability(row.title, row.status, row.action);
        programs.push({
          tag: `${style.activity.toUpperCase()} · ${status.toUpperCase()}`,
          title: row.title,
          org: source.organization,
          place: row.location || source.municipality,
          time: [row.date, row.time].filter(Boolean).join(" · ") || "See program details",
          age: row.age || "See program details",
          price: row.price || "See current fee",
          accent: style.accent,
          emoji: style.emoji,
          url: source.url,
          checked,
          activity: style.activity,
          province: "Ontario",
          municipality: source.municipality,
          latitude: source.latitude,
          longitude: source.longitude,
          source: "Official Univerus Rec public catalogue",
          sessionCount: Number(row.sessions.match(/\d+/)?.[0]) || 1,
          availability: status,
          courseId: row.courseId,
        });
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}

const qualityScore = (program) => [
  program.place && program.place !== program.municipality && program.place !== "Municipal recreation facility",
  program.time && program.time !== "See program details" && !/^(?:Full|In progress)$/i.test(program.time),
  program.age && program.age !== "See program details",
  program.price && program.price !== "See current fee",
].filter(Boolean).length;
const publishablePrograms = programs.filter((program) => qualityScore(program) >= 2);
let combined = publishablePrograms;
if (municipalityFilter) {
  let existing = [];
  try { existing = JSON.parse(await readFile(outputFile, "utf8")); } catch {}
  combined = [...existing.filter((program) => program.municipality?.toLowerCase() !== municipalityFilter), ...publishablePrograms];
}
const unique = [...new Map(combined.map((program) => [`${program.org}|${program.title}|${program.time}`, program])).values()];
const temporary = `${outputFile}.tmp`;
await writeFile(temporary, `${JSON.stringify(unique, null, 2)}\n`, "utf8");
await rename(temporary, outputFile);
console.log(JSON.stringify({ completedAt: new Date().toISOString(), programs: unique.length, imported: publishablePrograms.length, quarantined: programs.length - publishablePrograms.length, municipality: municipalityFilter || "all" }));
