import { writeFile } from "node:fs/promises";
import { stopUnlessAllowed } from "./listing-overwrite-guard.mjs";

stopUnlessAllowed();

const targets = await fetch("http://127.0.0.1:18800/json/list").then((response) => response.json());
const target = targets.find((item) => item.url?.includes("apm.activecommunities.com/townofbwg/activity/search"));
if (!target) throw new Error("Open the BWG ActiveNet activity search in the OpenClaw browser first.");

const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let requestId = 0;
const pending = new Map();
socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  message.error ? reject(new Error(message.error.message)) : resolve(message.result);
};
function command(method, params = {}) {
  const id = ++requestId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

const expression = `(() => {
  const groups = {};
  for (const link of document.querySelectorAll('a[href*="Activity_Search/"]')) {
    const name = link.textContent.trim().replace(/^\\*/, '');
    const lines = (link.closest('li') || link.parentElement?.parentElement?.parentElement)?.innerText.split('\\n').map(x => x.trim()).filter(Boolean) || [];
    const codeAndAge = lines[1] || '';
    const age = codeAndAge.includes('/') ? codeAndAge.split('/').slice(1).join('/') : codeAndAge;
    const place = lines[2] && lines[2] !== 'N/A' ? lines[2] : 'BWG Leisure Centre';
    const schedule = [lines[3], lines[4]].filter(Boolean).join(' · ');
    if (!groups[name]) groups[name] = { name, url: link.href, ages: [], places: [], sessions: [] };
    const group = groups[name];
    if (age && !group.ages.includes(age)) group.ages.push(age);
    if (place && !group.places.includes(place)) group.places.push(place);
    if (schedule && !group.sessions.includes(schedule)) group.sessions.push(schedule);
  }
  return Object.values(groups);
})()`;
const evaluated = await command("Runtime.evaluate", { expression, returnByValue: true });
const groups = evaluated.result.value;

function presentation(name) {
  const lower = name.toLowerCase();
  if (/swim|aqua|lifeguard|bronze|diaperfit/.test(lower)) return { activity: "Swimming", emoji: "🏊", accent: "#dff5f1" };
  if (/skate|shinny|hockey/.test(lower)) return { activity: "Skating", emoji: "⛸️", accent: "#e6edff" };
  if (/basketball/.test(lower)) return { activity: "Basketball", emoji: "🏀", accent: "#fff2c9" };
  if (/volleyball/.test(lower)) return { activity: "Volleyball", emoji: "🏐", accent: "#eee9ff" };
  if (/pickleball|badminton/.test(lower)) return { activity: "Racquet sports", emoji: "🏸", accent: "#e8f3d9" };
  if (/art|paint|creative|craft/.test(lower)) return { activity: "Arts", emoji: "🎨", accent: "#ffe9e3" };
  if (/dance|baton|zumba|bolly/.test(lower)) return { activity: "Dance", emoji: "💃", accent: "#eee9ff" };
  if (/camp/.test(lower)) return { activity: "Camps", emoji: "🏕️", accent: "#e8f3d9" };
  if (/yoga|pilates|cycle|circuit|bootcamp|fitness|run|strength|stretch|body/.test(lower)) return { activity: "Fitness", emoji: "💪", accent: "#fff2c9" };
  return { activity: "Recreation", emoji: "🎯", accent: "#e6edff" };
}

const checked = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric" }).format(new Date());
const programs = groups.map((group) => ({
  tag: `${presentation(group.name).activity.toUpperCase()} · CHECK AVAILABILITY`,
  title: group.name,
  org: "Town of Bradford West Gwillimbury",
  place: group.places.join(" / "),
  time: group.sessions.slice(0, 3).join(" | ") + (group.sessions.length > 3 ? ` | +${group.sessions.length - 3} more sessions` : ""),
  age: group.ages.join(" / ") || "See program details",
  price: "See current fee",
  accent: presentation(group.name).accent,
  emoji: presentation(group.name).emoji,
  url: group.url,
  checked,
  activity: presentation(group.name).activity,
  province: "Ontario",
  municipality: "Bradford West Gwillimbury",
  latitude: 44.1168,
  longitude: -79.6163,
  source: "ActiveNet public catalogue",
  sessionCount: group.sessions.length
}));

await writeFile(new URL("../data/bwg-active-programs.json", import.meta.url), JSON.stringify(programs, null, 2) + "\n", "utf8");
socket.close();
console.log(`Captured ${programs.length} grouped activities from ${groups.reduce((sum, group) => sum + group.sessions.length, 0)} sessions.`);
