function activityId(url = "") {
  return url.match(/Activity_Search\/[^/]+\/(\d+)/i)?.[1] || url.match(/\/activity\/search\/detail\/(\d+)/i)?.[1] || "";
}

function agency(url = "") {
  try { return new URL(url).pathname.split("/").filter(Boolean)[0] || ""; } catch { return ""; }
}

async function json(url) {
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    return response.ok ? await response.json() : null;
  } catch { return null; }
}

function titleAge(title = "") {
  const grade = title.match(/grades?\s+([K\d]+)\s*(?:[-–—]|to)\s*([K\d]+)/i);
  if (grade) return `Grades ${grade[1]}–${grade[2]}`;
  const range = title.match(/(?:ages?\s*)?(\d+)\s*(?:[-–—]|to)\s*(\d+)\s*(?:years?|yrs?)?/i);
  if (range) return `${range[1]}–${range[2]} yrs`;
  const under = title.match(/(\d+)\s*(?:&|and)\s*under/i);
  if (under) return `${under[1]} yrs and under`;
  const plus = title.match(/\((\d+)\+\)/);
  if (plus) return `${plus[1]} yrs +`;
  return "";
}

function publishedDescriptionPrice(detail = {}) {
  const html = `${detail.catalog_description || ""} ${detail.online_notes || ""}`;
  const values = [...new Set([...html.matchAll(/\$\s*([0-9]{1,5}(?:\.[0-9]{2})?)/g)].map((match) => Number(match[1])).filter((value) => Number.isFinite(value)))].sort((left, right) => left - right);
  if (!values.length) return "";
  const formatted = values.map((value) => `$${value.toFixed(2)}`);
  return formatted.length === 1 ? formatted[0] : `From ${formatted[0]} (${formatted.join("–")})`;
}

function availability(spaceStatus = "", current = "") {
  const value = String(spaceStatus).toLowerCase();
  const openings = Number(value.match(/(\d+)\s+openings?\s+remaining/)?.[1]);
  if (/wait\s*list|waitlist/.test(value)) return "Waitlist";
  if (/full|sold out/.test(value) || (Number.isFinite(openings) && openings === 0)) return "Full";
  if (Number.isFinite(openings) && openings > 0 && openings <= 3) return "Limited spots";
  if (Number.isFinite(openings) && openings > 3) return "Open";
  return current || "Check availability";
}

export async function activeNetDetails(program) {
  const id = activityId(program.url);
  const site = agency(program.url);
  if (!id || !site) return program;
  const root = `https://anc.ca.apm.activecommunities.com/${site}/rest/activity/detail`;
  const [detailPayload, pricePayload] = await Promise.all([
    json(`${root}/${id}?locale=en-US`),
    json(`${root}/estimateprice/${id}?locale=en-US`),
  ]);
  const detail = detailPayload?.body?.detail || {};
  const estimate = pricePayload?.body?.estimateprice || {};
  const status = availability(detail.space_status, program.availability);
  const existingPrice = /\$\s*\d|\bfree\b/i.test(program.price || "") ? program.price : "";
  const price = estimate.free ? "Free" : String(estimate.estimate_price || estimate.all_inclusive_total_price || publishedDescriptionPrice(detail) || existingPrice || "").trim();
  const detailAge = String(detail.age_description || program.age || "").replace(/,\s*$/, "").trim();
  const supportedTitleAge = titleAge(String(detail.activity_name || program.title || ""));
  const age = /all ages/i.test(detailAge) && supportedTitleAge ? supportedTitleAge : detailAge;
  const category = String(program.tag || "RECREATION").split(" · ")[0] || "RECREATION";
  return {
    ...program,
    ...(age ? { age } : {}),
    ...(price ? { price } : {}),
    ...(detail.location_description ? { place: detail.location_description } : {}),
    ...(Number(detail.other_info?.sessions) > 0 ? { sessionCount: Number(detail.other_info.sessions) } : {}),
    availability: status,
    tag: `${category} · ${status.toUpperCase()}`,
  };
}

export async function enrichActiveNetPrograms(programs, concurrency = 8) {
  const output = Array(programs.length);
  let index = 0;
  async function worker() {
    while (index < programs.length) {
      const current = index++;
      output[current] = await activeNetDetails(programs[current]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(programs.length, 1)) }, worker));
  return output;
}
