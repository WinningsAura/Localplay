export type OutboundClick = {
  targetUrl: string;
  kind: "program" | "organizer" | "advertisement" | "official-source";
  sourceId?: string;
  label?: string;
};

/** Records only an aggregate first-party click; no visitor identifier is sent. */
export function recordOutboundClick(click: OutboundClick) {
  const body = JSON.stringify(click);
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/outbound-click", new Blob([body], { type: "application/json" }));
      return;
    }
  } catch {}
  fetch("/api/outbound-click", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}
