import { readFile } from "node:fs/promises";
import path from "node:path";
import { readDocument, updateDocument } from "./durableStore";

export type OutboundClickAggregate = { key: string; targetUrl: string; hostname: string; kind: "program" | "organizer" | "advertisement" | "official-source"; sourceId: string; label: string; clicks: number; firstClickedAt: string; lastClickedAt: string };
const file = path.join(process.cwd(), "data", "outbound-clicks.json");
async function bundled(): Promise<OutboundClickAggregate[]> { try { const value = JSON.parse(await readFile(file, "utf8")); return Array.isArray(value) ? value : []; } catch { return []; } }
export const readOutboundClicks = () => readDocument("outbound-clicks", bundled);
export function recordOutboundClickAggregate(click: Omit<OutboundClickAggregate, "clicks" | "firstClickedAt" | "lastClickedAt">) {
  return updateDocument("outbound-clicks", bundled, (items) => { const now = new Date().toISOString(); const current = items.find((item) => item.key === click.key); if (current) { current.clicks += 1; current.lastClickedAt = now; current.label = click.label || current.label; } else items.push({ ...click, clicks: 1, firstClickedAt: now, lastClickedAt: now }); return items; });
}
