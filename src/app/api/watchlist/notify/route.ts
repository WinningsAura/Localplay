import { NextResponse } from "next/server";
import { escapeHtml, sendEmail } from "../../../../lib/email";
import { readSubscribers, snapshot, unsubscribeToken, writeSubscribers } from "../../../../lib/watchlistStore";
import type { WatchedProgram } from "../../../../lib/watchlist";
import { timingSafeEqual } from "node:crypto";

function authorized(request: Request) {
  const expected = process.env.LOCALPLAY_CRON_SECRET || "";
  const supplied = request.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  return Boolean(expected) && a.length === b.length && timingSafeEqual(a, b);
}
export async function POST(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const currentPrograms = Array.isArray(body.programs) ? body.programs as WatchedProgram[] : [];
  const currentById = new Map(currentPrograms.map((program) => [program.id, program]));
  const currentByName = new Map(currentPrograms.map((program) => [`${program.org}|${program.title}`.toLowerCase(), program]));
  const completeCatalog = body.catalogComplete === true;
  const removedIds = new Set(Array.isArray(body.removedIds) ? body.removedIds.filter((id: unknown): id is string => typeof id === "string") : []);
  const items = await readSubscribers();
  let sent = 0;
  for (const subscriber of items.filter((item) => item.verifiedAt)) {
    subscriber.watchlist = subscriber.watchlist.map((program) => currentById.get(program.id) || currentByName.get(`${program.org}|${program.title}`.toLowerCase()) || (completeCatalog || removedIds.has(program.id) ? { ...program, tag: "REMOVED", time: "No longer listed in the current LocalPlay catalogue" } : program));
    const changed = subscriber.watchlist.filter((program) => subscriber.notifiedSnapshots[program.id] && subscriber.notifiedSnapshots[program.id] !== snapshot(program));
    const firstRun = subscriber.watchlist.filter((program) => !subscriber.notifiedSnapshots[program.id]);
    for (const program of [...changed, ...firstRun]) subscriber.notifiedSnapshots[program.id] = snapshot(program);
    if (!changed.length) continue;
    const rows = changed.map((program) => `<li><a href="${escapeHtml(program.url)}">${escapeHtml(program.title)}</a> — ${escapeHtml(program.org)}<br>${escapeHtml(program.time)} · ${escapeHtml(program.price)}</li>`).join("");
    const baseUrl = process.env.LOCALPLAY_PUBLIC_URL || new URL(request.url).origin;
    const unsubscribeUrl = `${baseUrl}/api/watchlist/unsubscribe?id=${encodeURIComponent(subscriber.id)}&token=${encodeURIComponent(unsubscribeToken(subscriber.id))}`;
    await sendEmail({ to: subscriber.email, subject: `${changed.length} LocalPlay watchlist update${changed.length === 1 ? "" : "s"}`, html: `<p>The following watched listings changed:</p><ul>${rows}</ul><p><a href="${escapeHtml(`${baseUrl}/watchlist`)}">Manage watchlist</a> · <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a></p>` });
    sent += 1;
  }
  await writeSubscribers(items);
  return NextResponse.json({ ok: true, sent });
}
