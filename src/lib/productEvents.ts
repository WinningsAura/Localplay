export const PRODUCT_EVENT = "localplay:product-event";

export type ProductEventName =
  | "search_submitted"
  | "search_results_returned"
  | "search_zero_results"
  | "results_more_loaded"
  | "result_detail_opened"
  | "registration_link_opened"
  | "watchlist_item_added"
  | "watchlist_item_removed"
  | "comparison_opened"
  | "return_visit_started";

type ProductEventProperties = {
  entityId?: string;
  resultCount?: number;
  surface?: "hero" | "results" | "watchlist" | "returning_home";
};

function safeText(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) : undefined;
}

function privacyPreferenceBlocksMeasurement() {
  if (typeof navigator === "undefined") return true;
  const globalPrivacyControl = (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl;
  return globalPrivacyControl === true || navigator.doNotTrack === "1";
}

function sessionId() {
  try {
    const key = "localplay-measurement-session-v1";
    const current = sessionStorage.getItem(key);
    if (current) return current;
    const created = crypto.randomUUID();
    sessionStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export function emitProductEvent(name: ProductEventName, properties: ProductEventProperties = {}) {
  if (typeof window === "undefined" || privacyPreferenceBlocksMeasurement()) return false;
  const detail = {
    schemaVersion: 1,
    eventId: crypto.randomUUID(),
    sessionId: sessionId(),
    occurredAt: new Date().toISOString(),
    name,
    properties: {
      entityId: safeText(properties.entityId, 120),
      resultCount: Number.isFinite(properties.resultCount) ? Math.max(0, Math.floor(properties.resultCount!)) : undefined,
      surface: properties.surface,
    },
  };
  window.dispatchEvent(new CustomEvent(PRODUCT_EVENT, { detail }));
  return true;
}
