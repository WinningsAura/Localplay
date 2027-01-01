import type { WatchedProgram } from "./watchlist";
import { availability, type ProgramAlert } from "./watchlistAlerts";

export type EmailContent = { subject: string; html: string; text: string; headers?: Record<string, string> };

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

// Mail apps ignore stylesheets and web fonts unevenly, so every email uses tables, inline styles and system fonts.
const font = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const ink = "#14233b", muted = "#526177", blue = "#2452d6", line = "#dce2ea";
const tones = {
  peach: { band: "#ffdcbd", label: "#8f3413" },
  lilac: { band: "#ddd9f8", label: "#4a35a0" },
  sky: { band: "#cfe3ff", label: "#1a3fae" },
  mint: { band: "#cdeedd", label: "#0f5a41" },
} as const;

type Layout = {
  tone: keyof typeof tones;
  /** The line shown beside the subject in an inbox. */
  preview: string;
  label: string;
  title: string;
  emoji: string;
  /** Trusted HTML: escape every value before it goes in. */
  body: string;
  footer: string;
};

const paragraph = (html: string, style = "") => `<p style="margin:0 0 20px;font-size:17px;line-height:1.55;color:${ink};${style}">${html}</p>`;
const link = (url: string, label: string) => `<a href="${escapeHtml(url)}" style="color:${blue};text-decoration:underline">${label}</a>`;
const button = (url: string, label: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px"><tr><td bgcolor="${blue}" style="border-radius:12px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:16px 28px;${font};font-size:17px;line-height:1.2;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${label}</a></td></tr></table>`;
const linkFallback = (url: string) => `<p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:${muted}">Button not working? Copy this link into your browser:<br><a href="${escapeHtml(url)}" style="color:${blue};word-break:break-all">${escapeHtml(url)}</a></p>`;
const note = (html: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#f7f6f1" style="padding:16px 18px;border-radius:12px;font-size:15px;line-height:1.5;color:${muted}">${html}</td></tr></table>`;

function layout({ tone, preview, label, title, emoji, body, footer }: Layout) {
  const { band, label: labelColour } = tones[tone];
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f7f6f1">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f7f6f1"><tr><td align="center" style="padding:24px 12px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;${font}">
<tr><td style="padding:0 8px 18px">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="36" height="36" align="center" bgcolor="${blue}" style="border-radius:10px;font-size:20px;line-height:36px;font-weight:800;color:#ffffff">L</td><td style="padding-left:10px;font-size:21px;font-weight:800;color:${ink}">Local<span style="color:#c84335">Play</span></td></tr></table>
</td></tr>
<tr><td bgcolor="${band}" style="padding:28px 28px 30px;border-radius:20px 20px 0 0">
<div style="font-size:44px;line-height:52px" aria-hidden="true">${emoji}</div>
<p style="margin:12px 0 6px;font-size:15px;line-height:1.4;font-weight:700;color:${labelColour}">${label}</p>
<h1 style="margin:0;font-size:30px;line-height:1.18;font-weight:800;letter-spacing:-0.4px;color:${ink}">${title}</h1>
</td></tr>
<tr><td bgcolor="#ffffff" style="padding:28px;border-radius:0 0 20px 20px;color:${ink}">${body}</td></tr>
<tr><td style="padding:22px 16px 0;font-size:14px;line-height:1.6;color:${muted}">${footer}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}

const plainFooter = (baseUrl: string) => `LocalPlay helps people find local activities.<br>${link(baseUrl, "Visit LocalPlay")} &nbsp;·&nbsp; ${link(`${baseUrl}/contact`, "Contact us")} &nbsp;·&nbsp; ${link(`${baseUrl}/privacy`, "Privacy")}`;
const textFooter = (baseUrl: string) => `LocalPlay: ${baseUrl}\nContact us: ${baseUrl}/contact`;

export function confirmWatchlistEmail(count: number, verifyUrl: string, baseUrl: string, returning = false): EmailContent {
  const programs = `${count} saved ${count === 1 ? "program" : "programs"}`;
  return {
    subject: "Confirm your LocalPlay watchlist",
    html: layout({
      tone: "peach", emoji: "⭐", label: "Your watchlist", title: returning ? "Add to your watchlist" : "Turn on your alerts",
      preview: `Confirm your email to get updates about your ${programs}.`,
      body: `${paragraph(returning
        ? `Confirm and we’ll add your <strong>${programs}</strong> to the ones you already follow. Updates for your earlier programs continue either way.`
        : `Confirm your email and we’ll write to you when something changes for your <strong>${programs}</strong>, such as the schedule, price or places left. You’ll also get one summary a week.`)}${button(verifyUrl, "Confirm my watchlist")}${linkFallback(verifyUrl)}${note("This link expires in 30 minutes. If you did not request this, ignore this email.")}`,
      footer: plainFooter(baseUrl),
    }),
    text: `${returning ? `Confirm to add your ${programs} to the ones you already follow. Updates for your earlier programs continue either way.` : `Confirm your email to receive updates about your ${programs}, plus one summary a week.`}\n\nConfirm my watchlist:\n${verifyUrl}\n\nThis link expires in 30 minutes. If you did not request this, ignore this email.\n\n${textFooter(baseUrl)}`,
  };
}

export function organizerCodeEmail(code: string, baseUrl: string): EmailContent {
  return {
    subject: "Your LocalPlay organizer sign-in code",
    html: layout({
      tone: "sky", emoji: "🔑", label: "Organizer sign-in", title: "Here’s your sign-in code",
      preview: "Use this code to sign in and manage your listings. It expires in 10 minutes.",
      body: `${paragraph("Enter this code on the LocalPlay sign-in page to manage your listings.")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr><td align="center" bgcolor="#eef3ff" style="padding:22px 8px;border-radius:14px;font-size:40px;line-height:1.2;font-weight:800;letter-spacing:8px;color:${ink}">${escapeHtml(code)}</td></tr></table>${note("This code expires in 10 minutes. If you did not request it, ignore this email. Never share it: LocalPlay will not ask you for it.")}`,
      footer: plainFooter(baseUrl),
    }),
    text: `Your LocalPlay sign-in code is: ${code}\n\nThis code expires in 10 minutes. If you did not request it, ignore this email. Never share it: LocalPlay will not ask you for it.\n\n${textFooter(baseUrl)}`,
  };
}

export function adminResetEmail(resetUrl: string, baseUrl: string): EmailContent {
  return {
    subject: "Reset your LocalPlay admin password",
    html: layout({
      tone: "mint", emoji: "🔒", label: "LocalPlay administration", title: "Choose a new admin password",
      preview: "A password reset was requested. The link expires in 30 minutes.",
      body: `${paragraph("A password reset was requested for LocalPlay administration.")}${button(resetUrl, "Reset admin password")}${linkFallback(resetUrl)}${note("This link expires in 30 minutes. If you did not request this, ignore this email and your password stays the same.")}`,
      footer: plainFooter(baseUrl),
    }),
    text: `A password reset was requested for LocalPlay administration.\n\nReset admin password:\n${resetUrl}\n\nThis link expires in 30 minutes. If you did not request this, ignore this email and your password stays the same.\n\n${textFooter(baseUrl)}`,
  };
}

const alertKinds: Record<ProgramAlert["kind"], { chip: string; background: string; colour: string; message: string }> = {
  changed: { chip: "Updated", background: "#e6ecff", colour: "#1a3fae", message: "" },
  "session-gone": { chip: "Session no longer listed", background: "#fff0d6", colour: "#7a4b00", message: "The session you saved is no longer listed. Other sessions of this program are." },
  removed: { chip: "No longer listed", background: "#fde4e0", colour: "#8f2a20", message: "This program is no longer listed on LocalPlay." },
};

export type WatchlistLinks = { baseUrl: string; id: string; token: string };
const stopUrl = ({ baseUrl, id, token }: WatchlistLinks, more: Record<string, string> = {}) => `${baseUrl}/watchlist/stop?${new URLSearchParams({ id, token, ...more })}`;
/** Lets Gmail and other mail apps show their own unsubscribe button. */
const unsubscribeHeaders = ({ baseUrl, id, token }: WatchlistLinks) => ({
  "List-Unsubscribe": `<${baseUrl}/api/watchlist/unsubscribe?${new URLSearchParams({ id, token })}>`,
  "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
});
const cardActions = (program: WatchedProgram, links: WatchlistLinks) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:16px 0 0"><tr><td style="padding:0 18px 0 0;font-size:16px;font-weight:700">${link(program.url, "Open official page")}</td><td style="border:1px solid #e5b4ad;border-radius:10px"><a href="${escapeHtml(stopUrl(links, { program: program.id }))}" style="display:inline-block;padding:10px 16px;font-size:15px;line-height:1.2;font-weight:700;color:#8f2a20;text-decoration:none">Remove</a></td></tr></table>`;
const plainActions = (program: WatchedProgram, links: WatchlistLinks) => `Official page: ${program.url}\nRemove this program: ${stopUrl(links, { program: program.id })}`;
const listNote = "Listings can be out of date. Please confirm on the official page before you register or travel.";

function alertCard({ program, kind, changes }: ProgramAlert, links: WatchlistLinks) {
  const style = alertKinds[kind];
  const rows = changes.map((change) => change.label === "Registration page"
    ? `<p style="margin:14px 0 0;font-size:16px;line-height:1.5"><strong>Registration page</strong><br>The link has changed.</p>`
    : `<p style="margin:14px 0 0;font-size:16px;line-height:1.5"><strong>${escapeHtml(change.label)}</strong><br><span style="color:${muted}">Before: <s>${escapeHtml(change.before)}</s></span><br><span style="font-weight:700">Now: ${escapeHtml(change.after)}</span></p>`).join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border:1px solid ${line};border-radius:16px;border-collapse:separate"><tr><td style="padding:20px;color:${ink}">
<span style="display:inline-block;padding:5px 11px;border-radius:20px;background:${style.background};font-size:14px;line-height:1.3;font-weight:700;color:${style.colour}">${style.chip}</span>
<h2 style="margin:12px 0 2px;font-size:20px;line-height:1.3;font-weight:800">${escapeHtml(program.title)}</h2>
<p style="margin:0;font-size:15px;line-height:1.5;color:${muted}">${escapeHtml(program.org)}</p>${style.message ? `<p style="margin:14px 0 0;font-size:16px;line-height:1.5">${style.message}</p>` : rows}
${cardActions(program, links)}
</td></tr></table>`;
}

/** "Only 2 places left: Swim Kids 3" says more in an inbox than a count of programs. */
function alertSubject(alerts: ProgramAlert[], count: string) {
  const places = alerts.length === 1 && alerts[0].changes.find((change) => change.label === "Availability");
  return places ? `${places.after}: ${alerts[0].program.title}`.replace(/\s+/g, " ").slice(0, 120) : `Update to ${count} on LocalPlay`;
}

export function watchlistAlertEmail(alerts: ProgramAlert[], links: WatchlistLinks): EmailContent {
  const { baseUrl } = links;
  const unsubscribeUrl = stopUrl(links);
  const count = `${alerts.length} saved program${alerts.length === 1 ? "" : "s"}`;
  const plain = alerts.map(({ program, kind, changes }) => [`${program.title}\n${program.org}`, alertKinds[kind].message || changes.map((change) => change.label === "Registration page" ? "Registration page: the link has changed" : `${change.label}: ${change.before} → ${change.after}`).join("\n"), plainActions(program, links)].join("\n")).join("\n\n");
  const manage = `${baseUrl}/watchlist`;
  return {
    subject: alertSubject(alerts, count), headers: unsubscribeHeaders(links),
    html: layout({
      tone: "lilac", emoji: "🔔", label: "Watchlist update", title: `Something changed for ${count}`,
      preview: escapeHtml(alerts.slice(0, 3).map(({ program }) => program.title).join(", ") + (alerts.length > 3 ? ` and ${alerts.length - 3} more` : "")),
      body: `${alerts.map((alert) => alertCard(alert, links)).join("")}<div style="height:8px;line-height:8px">&nbsp;</div>${button(manage, "See my watchlist")}${note(`${listNote} <strong>Remove</strong> stops updates for that program only.`)}`,
      footer: `You are receiving this from LocalPlay because you turned on watchlist emails.<br>${link(manage, "Manage watchlist")} &nbsp;·&nbsp; ${link(`${baseUrl}/contact`, "Contact us")} &nbsp;·&nbsp; ${link(unsubscribeUrl, "Unsubscribe from all")}`,
    }),
    text: `Something changed for ${count} on your LocalPlay watchlist:\n\n${plain}\n\n${listNote}\n\nYou are receiving this from LocalPlay because you turned on watchlist emails.\nManage watchlist: ${manage}\nContact us: ${baseUrl}/contact\nUnsubscribe from all: ${unsubscribeUrl}`,
  };
}

/** Gmail cuts off very long emails. */
const weeklyCards = 40;

export function weeklySummaryEmail(programs: { program: WatchedProgram; gone: boolean }[], links: WatchlistLinks): EmailContent {
  const { baseUrl } = links;
  const manage = `${baseUrl}/watchlist`;
  const count = `${programs.length} saved program${programs.length === 1 ? "" : "s"}`;
  const shown = programs.slice(0, weeklyCards);
  const more = programs.length - shown.length;
  const facts = ({ program, gone }: (typeof programs)[number]) => gone ? [] : [["When", program.time], ["Where", program.place], ["Price", program.price]].filter(([, value]) => value);
  const chip = ({ program, gone }: (typeof programs)[number]) => gone ? "No longer listed" : availability(program.tag) || "See official page for places";
  const urgent = (label: string) => /^Only|^[1-5] places left|^Limited/.test(label);
  const card = (item: (typeof programs)[number]) => {
    const label = chip(item);
    const style = item.gone ? alertKinds.removed : urgent(label) ? alertKinds["session-gone"] : alertKinds.changed;
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 16px;border:1px solid ${line};border-radius:16px;border-collapse:separate"><tr><td style="padding:20px;color:${ink}">
<span style="display:inline-block;padding:5px 11px;border-radius:20px;background:${style.background};font-size:14px;line-height:1.3;font-weight:700;color:${style.colour}">${escapeHtml(label)}</span>
<h2 style="margin:12px 0 2px;font-size:20px;line-height:1.3;font-weight:800">${escapeHtml(item.program.title)}</h2>
<p style="margin:0;font-size:15px;line-height:1.5;color:${muted}">${escapeHtml(item.program.org)}</p>${facts(item).map(([name, value]) => `<p style="margin:10px 0 0;font-size:16px;line-height:1.5"><strong>${name}:</strong> ${escapeHtml(value)}</p>`).join("")}
${item.program.checked && /\d/.test(item.program.checked) ? `<p style="margin:10px 0 0;font-size:14px;color:${muted}">Last checked ${escapeHtml(item.program.checked)}</p>` : ""}
${cardActions(item.program, links)}
</td></tr></table>`;
  };
  return {
    subject: `Your week on LocalPlay: ${count}`, headers: unsubscribeHeaders(links),
    html: layout({
      tone: "mint", emoji: "📅", label: "Weekly summary", title: `Your ${count} this week`,
      preview: escapeHtml(shown.slice(0, 3).map(({ program }) => program.title).join(", ") + (programs.length > 3 ? ` and ${programs.length - 3} more` : "")),
      body: `${shown.map(card).join("")}${more ? paragraph(`And ${more} more on your watchlist.`) : ""}<div style="height:8px;line-height:8px">&nbsp;</div>${button(manage, "See my watchlist")}${note(`${listNote} <strong>Remove</strong> stops updates for that program only.`)}`,
      footer: `You are receiving this from LocalPlay because you turned on watchlist emails.<br>${link(stopUrl(links, { weekly: "1" }), "Stop weekly summaries")} &nbsp;·&nbsp; ${link(`${baseUrl}/contact`, "Contact us")} &nbsp;·&nbsp; ${link(stopUrl(links), "Unsubscribe from all")}`,
    }),
    text: `Your ${count} this week:\n\n${shown.map((item) => [item.program.title, item.program.org, chip(item), ...facts(item).map(([name, value]) => `${name}: ${value}`), plainActions(item.program, links)].join("\n")).join("\n\n")}${more ? `\n\nAnd ${more} more on your watchlist.` : ""}\n\n${listNote}\n\nYou are receiving this from LocalPlay because you turned on watchlist emails.\nManage watchlist: ${manage}\nStop weekly summaries: ${stopUrl(links, { weekly: "1" })}\nContact us: ${baseUrl}/contact\nUnsubscribe from all: ${stopUrl(links)}`,
  };
}
