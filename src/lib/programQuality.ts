export type QualityProgram = {
  title?: string; org?: string; place?: string; time?: string; age?: string; price?: string;
  tag?: string; url?: string; checked?: string; source?: string; sessionCount?: number; availability?: string;
  municipality?: string; province?: string; region?: string;
};

const placeholder = /see (?:source|website|program)|contact|not (?:listed|provided)|details|current (?:fee|schedule|sessions vary)/i;

export function hasExactAge(program: QualityProgram) {
  const value = `${program.age || ""} ${program.title || ""}`;
  return !placeholder.test(program.age || "") && !/multiple levels|all ages/i.test(program.age || "") && /\d|grade|born|adult|preschool|toddler|youth|child|kids?|teen/i.test(value);
}
export function hasSpecificSchedule(program: QualityProgram) {
  const value = program.time || "";
  return !placeholder.test(value) && (/\b(?:mon|tue|wed|thu|fri|sat|sun)(?:day)?\b/i.test(value) || /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(value) || /\b(?:starts?|ends?|weekly|session|fall|winter|spring|summer)\b/i.test(value));
}
export function hasPublishedPrice(program: QualityProgram) {
  const value = program.price || "";
  return !placeholder.test(value) && (/\$\s*\d|\bfree\b/i.test(value));
}
export function hasAvailability(program: QualityProgram) {
  const value = `${program.tag || ""} ${program.availability || ""}`;
  return !/CHECK AVAILABILITY|CHECK ORGANIZER/i.test(value) && /OPEN|CLOSED|WAITLIST|FULL|SPACES?|SPOTS?|AVAILABLE|SOLD OUT|CANCELLED|REGISTRATION/i.test(value);
}
export function hasOfficialSource(program: QualityProgram) {
  if (/official|municipal|active ?net|recdesk|perfectmind|univerus|organization website|organizer submission/i.test(program.source || "")) return true;
  try {
    const host = new URL(program.url || "").hostname.toLowerCase();
    return /(?:^|\.)(?:apm\.activecommunities\.com|activecommunities\.com|recdesk\.com|perfectmind\.com|univerusrec\.com)$/.test(host);
  } catch { return false; }
}
export function validProgramUrl(program: QualityProgram) { try { return /^https?:$/.test(new URL(program.url || "").protocol); } catch { return false; } }
export function programQualityScore(program: QualityProgram) {
  let score = 0;
  if (hasExactAge(program)) score += 8;
  if (hasSpecificSchedule(program)) score += 10;
  if (hasPublishedPrice(program)) score += 8;
  if ((program.place || "").trim() && !placeholder.test(program.place || "")) score += 5;
  if (Number(program.sessionCount) > 0 || /\b\d+\s*(?:weeks?|sessions?|classes?|days?|hours?)\b/i.test(`${program.time || ""} ${program.price || ""}`)) score += 4;
  if (hasAvailability(program)) score += 5;
  score += hasOfficialSource(program) ? 23 : 8;
  const checked = Date.parse(program.checked || "");
  if (Number.isFinite(checked) && Date.now() - checked <= 30 * 86_400_000) score += 20;
  if (validProgramUrl(program)) { score += 10; try { if (new URL(program.url || "").pathname.length > 3) score += 5; } catch {} }
  return score;
}
