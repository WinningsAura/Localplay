"use client";

import { loadWatchlist, removeSavedProgram, saveProgram } from "../lib/watchlistSync";
import { useEffect, useRef, useState } from "react";
import {
  normalizeWatchlist,
  WATCHLIST_STORAGE_KEY,
  watchedProgram,
  type WatchedProgram,
} from "../lib/watchlist";
import { activityIcon } from "../lib/activityPresentation";
import { recordOutboundClick } from "../lib/outboundClicks";
import { recordRecentProgram } from "../lib/browserHistory";
import { emitProductEvent } from "../lib/productEvents";

export type Program = {
  tag: string;
  title: string;
  org: string;
  place: string;
  time: string;
  age: string;
  price: string;
  accent: string;
  emoji: string;
  url: string;
  checked: string;
  /** When a booking site last confirmed the places, if it was read directly. */
  checkedAt?: string;
  activity: string;
  province: string;
  municipality: string;
  community?: string;
  phone?: string;
  email?: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  exactLocationMatch?: boolean;
  sessionCount?: number;
};

export default function ProgramComparison({
  programs,
}: {
  programs: Program[];
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [showComparison, setShowComparison] = useState(false);
  const compareButtonRef = useRef<HTMLButtonElement>(null);
  const comparisonHeadingRef = useRef<HTMLHeadingElement>(null);
  const compareLimit = 4;
  const [watchlist, setWatchlist] = useState<WatchedProgram[]>([]);
  const [watchlistMessage, setWatchlistMessage] = useState("");
  const [needsEmail, setNeedsEmail] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);
  const atLimit = selected.length >= compareLimit;
  const analyticsWritesEnabled = process.env.NEXT_PUBLIC_LOCALPLAY_ANALYTICS_WRITES_ENABLED === "1";
  const recordDemand = (
    event: "detail" | "watchlist" | "registration",
    program: Program,
  ) => analyticsWritesEnabled
    ? fetch("/api/program-interest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "event",
        event,
        eventId: crypto.randomUUID(),
        program: watchedProgram(program),
      }),
    }).catch(() => undefined)
    : Promise.resolve(undefined);
  const recordExternal = (program: Program) => {
    const watched = watchedProgram(program);
    recordRecentProgram({
      id: watched.id,
      title: watched.title,
      org: watched.org,
      place: watched.place,
      url: watched.url,
    });
    recordOutboundClick({
      targetUrl: program.url,
      kind: "program",
      sourceId: watched.id,
      label: `${program.org} — ${program.title}`,
    });
  };

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const saved = normalizeWatchlist(
          JSON.parse(localStorage.getItem(WATCHLIST_STORAGE_KEY) || "[]"),
        );
        const current = new Map(
          programs.map((program) => {
            const watched = watchedProgram(program);
            return [watched.id, watched];
          }),
        );
        const reconciled = saved.map((item) => current.get(item.id) || item);
        localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(reconciled));
        setWatchlist(reconciled);
        if (analyticsWritesEnabled) {
          fetch("/api/program-interest", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "activity",
              watchlist: reconciled,
              programs: programs.map(watchedProgram),
            }),
          }).catch(() => undefined);
        }
      } catch {
        setWatchlist([]);
      }
      // Someone with alerts sees the list LocalPlay keeps, even if this browser lost its copy.
      loadWatchlist().then((state) => { if (state.verified) setWatchlist(state.watchlist); }).catch(() => undefined);
    });
    // The component is remounted when filters change; reconcile once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = window.location.hash.startsWith("#listing-")
      ? window.location.hash.slice(1)
      : "";
    if (!id) return;
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(id);
      element?.classList.add("linkedProgram");
      element?.scrollIntoView({ block: "center" });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      document.getElementById(id)?.classList.remove("linkedProgram");
    };
  }, []);

  useEffect(() => {
    if (!watchlistMessage) return;
    // On a phone the message can cover the button that was just tapped.
    const timer = setTimeout(() => setWatchlistMessage(""), 10_000);
    return () => clearTimeout(timer);
  }, [watchlistMessage, watchlist]);

  async function toggleWatchlist(program: Program) {
    const watched = watchedProgram(program);
    const adding = !watchlist.some((item) => item.id === watched.id);
    const before = watchlist;
    setWatchlist(adding ? [...before, watched] : before.filter((item) => item.id !== watched.id));
    setNeedsEmail(false);
    try {
      const saved = adding ? await saveProgram(watched) : await removeSavedProgram(watched.id);
      setWatchlist(saved.items);
      setWatchlistMessage(saved.message);
      setNeedsEmail(adding && !saved.verified);
    } catch (error) {
      setWatchlist(before);
      setWatchlistMessage(adding ? "This browser could not save your watchlist. Check its storage or privacy settings." : error instanceof Error ? error.message : "We couldn’t remove this right now.");
      return;
    }
    emitProductEvent(adding ? "watchlist_item_added" : "watchlist_item_removed", { entityId: watched.id, surface: "results" });
    if (adding) recordDemand("watchlist", program);
    if (analyticsWritesEnabled) {
      fetch("/api/program-interest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "watchlist", programs: adding ? [...before, watched] : before.filter((item) => item.id !== watched.id) }),
      }).catch(() => undefined);
    }
  }

  function toggle(index: number) {
    setSelected((current) =>
      current.includes(index)
        ? current.filter((item) => item !== index)
        : current.length < compareLimit
          ? [...current, index]
          : current,
    );
  }

  useEffect(() => {
    if (showComparison) comparisonHeadingRef.current?.focus();
  }, [showComparison]);

  const compared = selected.map((index) => programs[index]);
  const rows: [string, (program: Program) => string][] = [
    ["Price", (program) => program.price],
    ["Schedule", (program) => program.time],
    ["Age", (program) => program.age],
    ["Location", (program) => program.place],
    [
      "Status",
      (program) =>
        program.tag.split(" · ").slice(1).join(" · ") || "Check organizer",
    ],
    ["Last checked", (program) => program.checked || "Date not provided"],
  ];

  return (
    <>
      <div className="programGrid">
        {programs.slice(0, visibleCount).map((program, index) => {
          const isSelected = selected.includes(index);
          const watched = watchedProgram(program);
          const isWatched = watchlist.some((item) => item.id === watched.id);
          return (
            <article
              id={`listing-${watched.id}`}
              className={`program ${isSelected ? "selected" : ""}`}
              key={`${program.org}-${program.title}-${program.place}-${program.time}-${index}`}
            >
              <div
                className="programArt"
                style={{ background: program.accent }}
              >
                <span>{activityIcon(program, program.emoji)}</span>
                <small>{program.tag}</small>
              </div>
              <div className="programBody">
                <h3>
                  <a
                    href={program.url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => { emitProductEvent("result_detail_opened", { entityId: watched.id, surface: "results" }); recordDemand("detail", program); recordExternal(program); }}
                  >
                    {program.title}
                  </a>
                </h3>
                <p className="org">{program.org}</p>
                <div className="meta">
                  <span>⌖ {program.place}</span>
                  <span>◷ {program.time}</span>
                  <span>◉ {program.age}</span>
                  {program.phone && <span>☎ {program.phone}</span>}
                  {program.email && <span>✉ {program.email}</span>}
                </div>
                <div className="price">
                  <div>
                    <strong>{program.price}</strong>
                    <small>{freshnessLabel(program.checked)}</small>
                  </div>
                  <a
                    className="roundLink"
                    href={program.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`View source for ${program.title}`}
                    onClick={() => { emitProductEvent("registration_link_opened", { entityId: watched.id, surface: "results" }); recordDemand("registration", program); recordExternal(program); }}
                  >
                    ↗
                  </a>
                </div>
                <button
                  className="compareToggle"
                  type="button"
                  disabled={!isSelected && atLimit}
                  onClick={() => toggle(index)}
                >
                  <span>{isSelected ? "✓" : "+"}</span>
                  {isSelected ? "Selected" : "Compare"}
                </button>
                <button
                  className={`watchToggle ${isWatched ? "active" : ""}`}
                  type="button"
                  aria-pressed={isWatched}
                  onClick={() => toggleWatchlist(program)}
                >
                  <span aria-hidden="true">{isWatched ? "★" : "☆"}</span>
                  {isWatched ? "Remove from watchlist" : "Add to watchlist"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {watchlistMessage && (
        <p className="watchStatus programWatchStatus" role="status">
          {watchlistMessage}
          {needsEmail && <>{" "}<a href="/watchlist">Get updates by email</a></>}
        </p>
      )}
      {visibleCount < programs.length && (
        <button className="loadMorePrograms" type="button" onClick={() => setVisibleCount((count) => Math.min(count + 20, programs.length))}>
          Show 20 more programs <span>{visibleCount} of {programs.length}</span>
        </button>
      )}
      {selected.length > 0 && (
        <div className="compareBar">
          <div>
            <strong>{selected.length} of {compareLimit} selected</strong>
            <span>
              {selected.length < 2
                ? "Select at least 2 programs to compare."
                : "Ready to compare schedules, prices and more."}
            </span>
          </div>
          <div>
            <button
              className="clearCompare"
              onClick={() => {
                setSelected([]);
                setShowComparison(false);
                window.setTimeout(() => document.querySelector<HTMLButtonElement>(".compareToggle")?.focus(), 0);
              }}
            >
              Clear
            </button>
            <button
              ref={compareButtonRef}
              className="openCompare"
              disabled={selected.length < 2}
              aria-expanded={showComparison}
              aria-controls="comparison"
              onClick={() => {
                setShowComparison(true);
                emitProductEvent("comparison_opened", { resultCount: compared.length, surface: "results" });
                setTimeout(
                  () =>
                    document
                      .getElementById("comparison")
                      ?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }),
                  0,
                );
              }}
            >
              Compare programs
            </button>
          </div>
        </div>
      )}
      {showComparison && compared.length >= 2 && (
        <section className="comparison" id="comparison">
          <div className="comparisonHead">
            <div>
              <span className="kicker">SIDE-BY-SIDE</span>
              <h2 ref={comparisonHeadingRef} tabIndex={-1}>Program comparison</h2>
            </div>
            <button onClick={() => { setShowComparison(false); window.setTimeout(() => compareButtonRef.current?.focus(), 0); }}>
              Close comparison
            </button>
          </div>
          <div className="comparisonScroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Details</th>
                  {compared.map((program, index) => (
                    <th
                      scope="col"
                      key={`${program.org}-${program.title}-${program.place}-${program.time}-${index}`}
                    >
                      <span>{activityIcon(program, program.emoji)}</span>
                      {program.title}
                      <small>{program.org}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {compared.map((program, index) => (
                      <td
                        key={`${label}-${program.org}-${program.title}-${program.place}-${program.time}-${index}`}
                      >
                        {value(program)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Official page</th>
                  {compared.map((program, index) => (
                    <td
                      key={`link-${program.org}-${program.title}-${program.place}-${program.time}-${index}`}
                    >
                      <a
                        href={program.url}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => { emitProductEvent("registration_link_opened", { entityId: watchedProgram(program).id, surface: "results" }); recordDemand("registration", program); recordExternal(program); }}
                      >
                        View and register ↗
                      </a>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="comparisonNote">
            Program information can change. Confirm schedules, fees and
            availability on the organizer&apos;s official page before
            registering.
          </p>
        </section>
      )}
    </>
  );
}

function freshnessLabel(checked: string) {
  if (!checked || /not provided|unknown|unavailable/i.test(checked)) {
    return "Last checked date unavailable";
  }
  return `Last checked ${checked}`;
}
