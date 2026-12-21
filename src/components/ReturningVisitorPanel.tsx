"use client";

import { useEffect, useState } from "react";
import {
  BROWSER_HISTORY_UPDATED_EVENT,
  clearBrowserHistory,
  getBrowserHistory,
  type BrowserHistory,
} from "../lib/browserHistory";
import { emitProductEvent } from "../lib/productEvents";

const empty: BrowserHistory = { searches: [], programs: [] };

export default function ReturningVisitorPanel() {
  const [history, setHistory] = useState<BrowserHistory>(empty);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const refresh = () => {
      setHistory(getBrowserHistory());
      setReady(true);
    };
    refresh();
    const current = getBrowserHistory();
    if (current.searches.length || current.programs.length) emitProductEvent("return_visit_started", { surface: "returning_home" });
    window.addEventListener(BROWSER_HISTORY_UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(BROWSER_HISTORY_UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  if (!ready || (!history.searches.length && !history.programs.length)) return null;

  return (
    <section className="returningVisitor shell" aria-labelledby="returning-visitor-title">
      <div className="returningVisitorHead">
        <div>
          <span className="kicker">PICK UP WHERE YOU LEFT OFF</span>
          <h2 id="returning-visitor-title">Your recent LocalPlay activity</h2>
          <p>Saved only in this browser and removed automatically after 30 days.</p>
        </div>
        <button type="button" onClick={() => { clearBrowserHistory(); setHistory(empty); }}>
          Clear recent activity
        </button>
      </div>
      <div className="returningVisitorGrid">
        {history.searches.length > 0 && (
          <div>
            <h3>Recent searches</h3>
            <ul>
              {history.searches.map((search) => {
                const params = new URLSearchParams();
                if (search.activity) params.set("activity", search.activity);
                if (search.location) params.set("location", search.location);
                return (
                  <li key={`${search.activity}|${search.location}|${search.recordedAt}`}>
                    <a href={`/?${params.toString()}#discovery`}>
                      <strong>{search.activity || "All activities"}</strong>
                      <span>{search.location || "Any location"}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {history.programs.length > 0 && (
          <div>
            <h3>Recently opened programs</h3>
            <ul>
              {history.programs.map((program) => (
                <li key={program.id}>
                  <a href={program.url} target="_blank" rel="noreferrer">
                    <strong>{program.title}</strong>
                    <span>{[program.org, program.place].filter(Boolean).join(" · ")}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
