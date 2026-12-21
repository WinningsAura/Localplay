"use client";

import { useEffect, useState } from "react";
import AdminNavigation from "../../../components/AdminNavigation";
import type { ClientErrorRecord } from "../../../lib/clientErrorStore";

export default function AdminErrors() {
  const [items, setItems] = useState<ClientErrorRecord[] | null>(null);
  const [error, setError] = useState("");

  const load = () => {
    setItems(null);
    setError("");
    void fetch("/api/client-errors", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load visitor error reports.");
        return response.json();
      })
      .then(setItems)
      .catch((reason) =>
        setError(reason instanceof Error ? reason.message : "Unable to load visitor error reports."),
      );
  };

  useEffect(load, []);

  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/errors" />
      <section className="adminContent">
        <div className="adminTitle">
          <div>
            <span className="kicker">SYSTEM HEALTH</span>
            <h1>Visitor errors</h1>
            <p>Technical failures captured from public pages without exposing details to visitors.</p>
          </div>
        </div>
        {error ? (
          <div className="adminEmpty" role="alert">
            <p>{error}</p>
            <button type="button" onClick={load}>Try again</button>
          </div>
        ) : items === null ? (
          <div className="adminEmpty" role="status">Loading reports…</div>
        ) : items.length === 0 ? (
          <div className="adminEmpty">No visitor errors reported.</div>
        ) : (
          <section className="analyticsPanel">
            <div className="analyticsPanelHead"><div><h2>Recent reports</h2></div></div>
            <div className="adminTableWrap">
              <table>
                <thead><tr><th>Last seen</th><th>Page</th><th>Component</th><th>Failure</th><th>Count</th></tr></thead>
                <tbody>{items.map((item) => (
                  <tr key={item.key}>
                    <td>{new Date(item.lastSeenAt).toLocaleString("en-CA")}</td>
                    <td>{item.path}</td><td>{item.component}</td>
                    <td>{item.source}: {item.message}</td><td>{item.occurrences}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
