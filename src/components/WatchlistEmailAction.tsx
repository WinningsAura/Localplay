"use client";

import Link from "next/link";
import { useState } from "react";
import { forgetWatchlistState, readLocalWatchlist, writeLocalWatchlist } from "../lib/watchlistSync";

/** One button to tap, so that a mail scanner opening a link never changes anything. */
export default function WatchlistEmailAction({ kicker, title, message, button, path, body, done = "", next, removed }: {
  kicker: string; title: string; message: string; button?: string; path?: string; body?: Record<string, string>; done?: string; next?: string; removed?: string;
}) {
  const [state, setState] = useState<"ready" | "busy" | "done">("ready");
  const [error, setError] = useState("");

  async function act() {
    setState("busy"); setError("");
    try {
      const response = await fetch(path!, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.");
      forgetWatchlistState();
      if (removed) try { writeLocalWatchlist(readLocalWatchlist().filter((item) => item.id !== removed)); } catch { /* This browser has no list. */ }
      if (next) { window.location.assign(next); return; }
      setState("done");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong. Please try again.");
      setState("ready");
    }
  }

  return <section className="emailAction">
    <span className="kicker">{kicker}</span>
    <h1>{state === "done" ? "Done" : title}</h1>
    <p role="status">{state === "done" ? done : message}</p>
    {button && state !== "done" && <button type="button" onClick={act} disabled={state === "busy"}>{state === "busy" ? "One moment…" : button}</button>}
    {error && <p className="formError" role="alert">{error}</p>}
    <p><Link href="/watchlist">See my watchlist</Link></p>
  </section>;
}
