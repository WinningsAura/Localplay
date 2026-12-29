"use client";
import { useEffect, useState } from "react";
import {
  normalizeWatchlist,
  WATCHLIST_STORAGE_KEY,
  watchedProgram,
  type WatchedProgram,
} from "../lib/watchlist";
import type { Program } from "./ProgramComparison";
import { recordOutboundClick } from "../lib/outboundClicks";

export default function WatchlistManager() {
  const [items, setItems] = useState<WatchedProgram[]>([]);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let local: WatchedProgram[] = [];
    try {
      local = normalizeWatchlist(
        JSON.parse(localStorage.getItem(WATCHLIST_STORAGE_KEY) || "[]"),
      );
    } catch {
      /* Damaged or disabled browser storage is ignored. */
    }

    async function load() {
      let data: { verified: boolean; email?: string; watchlist?: WatchedProgram[] } = { verified: false };
      try {
        const response = await fetch("/api/watchlist", { cache: "no-store" });
        if (response.ok) data = await response.json();
      } catch {
        /* The browser-only watchlist remains usable when sync is unavailable. */
      }
      const source = data.verified && data.watchlist?.length
        ? normalizeWatchlist(data.watchlist)
        : local;
      const reconciled = await Promise.all(source.map(async (item) => {
        try {
          const response = await fetch(
            `/api/program-catalog?program=${encodeURIComponent(item.id)}&pageSize=1`,
            { cache: "no-store" },
          );
          if (!response.ok) return item;
          const catalog: { items?: Program[] } = await response.json();
          return catalog.items?.[0] ? watchedProgram(catalog.items[0]) : item;
        } catch {
          return item;
        }
      }));
      if (cancelled) return;
      setItems(reconciled);
      try {
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(reconciled));
        window.dispatchEvent(new CustomEvent("localplay:watchlist-updated", { detail: { count: reconciled.length } }));
      } catch {
        /* Reading the watchlist still works if browser storage is disabled. */
      }
      setVerified(Boolean(data.verified));
      setMaskedEmail(data.email || "");
      if (data.verified && JSON.stringify(reconciled) !== JSON.stringify(data.watchlist || [])) {
        fetch("/api/watchlist", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchlist: reconciled }),
        }).catch(() => undefined);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  async function save(next: WatchedProgram[]) {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent("localplay:watchlist-updated", { detail: { count: next.length } }));
    } catch {
      setStatus("This browser could not save the change. Check its storage or privacy settings.");
      return;
    }
    setItems(next);
    setStatus("Saved on this device.");
    if (verified) {
      try {
        const response = await fetch("/api/watchlist", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ watchlist: next }),
        });
        if (!response.ok) throw new Error();
        setStatus("Saved on this device and synchronized with your verified watchlist.");
      } catch {
        setStatus("Saved on this device; server sync failed.");
      }
    }
  }

  async function subscribe(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/watchlist/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consent, watchlist: items }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to subscribe.");
      setStatus(data.message);
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Unable to subscribe.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function unsubscribe() {
    if (!confirm("Unsubscribe from emails and remove the server watchlist?"))
      return;
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/watchlist", { method: "DELETE" });
      if (!response.ok) throw new Error("Unable to unsubscribe right now.");
      setVerified(false);
      setMaskedEmail("");
      setStatus("Email notifications have been disabled. Your browser watchlist remains available.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to unsubscribe right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="watchlistLayout">
      <section className="watchlistPrograms">
        <div className="watchlistTitle">
          <div>
            <span className="kicker">YOUR SAVED ACTIVITIES</span>
            <h1>My watchlist</h1>
          </div>
          <strong>{items.length}</strong>
        </div>
        {items.length === 0 ? (
          <div className="noResults">
            <span>☆</span>
            <h3>Your watchlist is empty</h3>
            <p>Add programs from the search results, then return here.</p>
            <a href="/?browse=programs#discovery">Explore programs</a>
          </div>
        ) : (
          <div className="watchlistRows">
            {items.map((item) => (
              <article key={item.id}>
                <div>
                  <h2>{item.title}</h2>
                  <p>{item.org}</p>
                  <small>
                    {item.place} · {item.time} · {item.price}
                  </small>
                </div>
                <div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() =>
                      recordOutboundClick({
                        targetUrl: item.url,
                        kind: "program",
                        sourceId: item.id,
                        label: `${item.org} — ${item.title}`,
                      })
                    }
                  >
                    Official page ↗
                  </a>
                  <button
                    onClick={() =>
                      void save(items.filter((row) => row.id !== item.id))
                    }
                  >
                    Remove
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <aside className="notificationCard">
        <span className="kicker">EMAIL NOTIFICATIONS</span>
        <h2>Know when something changes.</h2>
        {items.length === 0 ? (
          <div className="notificationPrerequisite">
            <p>Save at least one program before enabling change alerts.</p>
            <a href="/?browse=programs#discovery">Find a program to save →</a>
          </div>
        ) : verified ? (
          <>
            <p>
              Notifications are active for <strong>{maskedEmail}</strong>.
              We check your saved programs once a day and email you only when
              something changes. Changes you make here are synchronized
              automatically.
            </p>
            <button className="dangerLink" onClick={unsubscribe} disabled={busy}>
              {busy ? "Unsubscribing…" : "Unsubscribe from emails"}
            </button>
          </>
        ) : (
          <form onSubmit={subscribe}>
            <p>
              Once a day, we compare your saved programs with our listings. We’ll
              email you when a schedule, price, availability, location, age or
              registration page changes.
            </p>
            <label>
              Email address
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
              />
            </label>
            <label className="consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                required
              />
              <span>
                I agree to receive LocalPlay watchlist updates. I can
                unsubscribe at any time.
              </span>
            </label>
            <button disabled={busy || items.length === 0}>
              {busy ? "Sending…" : "Verify email and enable alerts"}
            </button>
            <small>
              No password required. The verification link expires in 30 minutes.
            </small>
          </form>
        )}
        {status && (
          <p className="watchStatus" role="status">
            {status}
          </p>
        )}
      </aside>
    </div>
  );
}
