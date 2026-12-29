import { readDocument, updateDocument } from "./durableStore";

export type WebsiteLeadStatus = "new" | "contacted" | "interested" | "not_interested" | "website_found";

export type WebsiteLead = {
  id: string;
  googlePlaceId: string;
  name: string;
  activity: string;
  address: string;
  phone: string;
  email?: string;
  googleMapsUrl: string;
  municipality: string;
  province: string;
  region?: string;
  status: WebsiteLeadStatus;
  notes: string;
  discoveredAt: string;
  lastSeenAt: string;
  officialWebsite?: string;
};

export type WebsiteLeadObservation = Omit<WebsiteLead, "id" | "email" | "status" | "notes" | "discoveredAt" | "lastSeenAt">;

const key = "website-opportunity-leads";
const empty = async (): Promise<WebsiteLead[]> => [];

export const readWebsiteLeads = () => readDocument(key, empty);

export async function syncWebsiteLeads(observations: WebsiteLeadObservation[]) {
  if (!observations.length) return;
  const now = new Date().toISOString();
  await updateDocument<WebsiteLead[]>(key, empty, (current) => {
    const byId = new Map(current.map((item) => [item.id, item]));
    for (const observation of observations) {
      const id = `google-places:${observation.googlePlaceId}`;
      const existing = byId.get(id);
      const websiteFound = Boolean(observation.officialWebsite);
      if (websiteFound && !existing) continue;
      byId.set(id, {
        ...existing,
        ...observation,
        id,
        // Keeps a number that was added by hand when a later search has none.
        phone: observation.phone || existing?.phone || "",
        status: websiteFound ? "website_found" : existing?.status || "new",
        notes: existing?.notes || "",
        discoveredAt: existing?.discoveredAt || now,
        lastSeenAt: now,
      });
    }
    return [...byId.values()].sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  });
}

export async function updateWebsiteLead(id: string, update: { status: WebsiteLeadStatus; notes: string; phone?: string; email?: string }) {
  let found: WebsiteLead | null = null;
  await updateDocument<WebsiteLead[]>(key, empty, (current) => current.map((item) => {
    if (item.id !== id) return item;
    found = { ...item, ...update };
    return found;
  }));
  return found;
}
