"use client";

import { Analytics } from "@vercel/analytics/next";
import { useEffect, useState } from "react";
import { countedAddress } from "../lib/visitorCounter";

/** Vercel's cookie-free visitor counter. It stays off unless the server says this visit may be counted. */
export default function VisitorCounter() {
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    if (!countedAddress(window.location.href)) return;
    const controller = new AbortController();
    fetch("/api/visitor-counter", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : { count: false }))
      .then((answer) => setAllowed(answer.count === true))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (!allowed) return null;
  return <Analytics beforeSend={(event) => {
    const url = countedAddress(event.url);
    return url ? { ...event, url } : null;
  }} />;
}
