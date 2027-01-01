"use client";
import { useEffect, useState } from "react";
import type { WatchedProgram } from "../lib/watchlist";
import { availability } from "../lib/watchlistAlerts";
import { forgetWatchlistState, latestWatchlist, markAllSent, removeSavedProgram, setWeeklySummary } from "../lib/watchlistSync";
import { changeNotes, checkedText } from "../lib/watchlistText";
import { recordOutboundClick } from "../lib/outboundClicks";

const refreshMs = 2 * 60_000;

export default function WatchlistManager() {
  const [items, setItems] = useState<WatchedProgram[]>([]);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState("");
  const [weekly, setWeekly] = useState(true);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loadedAt = 0;
    async function load(first = false) {
      loadedAt = Date.now();
      const state = await latestWatchlist();
      if (cancelled) return;
      if (!state) { if (first) void load(true); return; }
      setItems(state.watchlist);
      setVerified(state.verified);
      setMaskedEmail(state.email || "");
      setWeekly(state.weekly !== false);
      if (first && state.verified && new URLSearchParams(window.location.search).get("verified")) setStatus("Your email is confirmed. Updates are on.");
    }
    // Keeps an open page current, and catches up at once when someone comes back to it.
    const timer = setInterval(() => { if (!document.hidden) void load(); }, refreshMs);
    const back = () => { if (!document.hidden && Date.now() - loadedAt > 30_000) void load(); };
    document.addEventListener("visibilitychange", back);

    void load(true);
    return () => { cancelled = true; clearInterval(timer); document.removeEventListener("visibilitychange", back); };
  }, []);

  async function remove(id: string) {
    try {
      const saved = await removeSavedProgram(id);
      setItems((current) => current.filter((item) => item.id !== id));
      setStatus(saved.message);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "We couldn’t remove this right now.");
    }
  }

  async function changeWeekly(next: boolean) {
    setWeekly(next);
    try { await setWeeklySummary(next); setStatus(next ? "Weekly summaries are on." : "Weekly summaries are off. You’ll still get updates when something changes."); }
    catch (error) { setWeekly(!next); setStatus(error instanceof Error ? error.message : "We couldn’t save this right now."); }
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
      markAllSent();
      forgetWatchlistState();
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
    if (!confirm("Stop all LocalPlay emails? Your saved programs stay on this device."))
      return;
    setBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/watchlist", { method: "DELETE" });
      if (!response.ok) throw new Error("Unable to unsubscribe right now.");
      forgetWatchlistState();
      setVerified(false);
      setMaskedEmail("");
      setStatus("All emails are off. Your saved programs stay on this device.");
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
                  {availability(item.tag || "") && <strong className="watchPlaces">{availability(item.tag)}{changeNotes(item).places && <span>, {changeNotes(item).places}</span>}</strong>}
                  {changeNotes(item).other.map((note) => <p className="watchChange" key={note}>{note}</p>)}
                  <small>
                    {item.place} · {item.time} · {item.price}
                  </small>
                  {checkedText(item) && <small className="watchChecked">{checkedText(item)}</small>}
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
                      void remove(item.id)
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
              Updates are on for <strong>{maskedEmail}</strong>. We email you
              when places are running out, a full program opens again, or the
              schedule, price or location changes. New programs you save are
              added automatically.
            </p>
            <label className="consent">
              <input
                type="checkbox"
                checked={weekly}
                onChange={(event) => void changeWeekly(event.target.checked)}
              />
              <span>Send me one summary a week</span>
            </label>
            <button className="dangerLink" onClick={unsubscribe} disabled={busy}>
              {busy ? "Unsubscribing…" : "Unsubscribe from all emails"}
            </button>
          </>
        ) : (
          <form onSubmit={subscribe}>
            <p>
              We’ll email you when places are running out, a full program opens
              again, or a schedule, price, location or age changes. You’ll also
              get one summary a week.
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
                I agree to receive LocalPlay emails about my saved programs,
                including a weekly summary. I can stop them at any time.
              </span>
            </label>
            <button disabled={busy || items.length === 0}>
              {busy ? "Sending…" : "Verify email and enable alerts"}
            </button>
            <small>
              No password needed. Used this email before? Your programs are added to your earlier ones. The link expires in 30 minutes.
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
