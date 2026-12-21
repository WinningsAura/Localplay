"use client";
import { useEffect, useState } from "react";
const websitePrefix = "https://www.";
type Ad = {
  id: string;
  kind: string;
  community: string;
  province: string;
  headline: string;
  body: string;
  active: boolean;
};
type Program = {
  id: string;
  title: string;
  org: string;
  community: string;
  province: string;
};
export default function AdvertisementManager() {
  const [ads, setAds] = useState<Ad[]>([]),
    [programs, setPrograms] = useState<Program[]>([]),
    [kind, setKind] = useState("program"),
    [listingId, setListingId] = useState(""),
    [status, setStatus] = useState("");
  const [actorType, setActorType] = useState<"admin" | "organizer">("organizer");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    community: "",
    province: "",
    headline: "",
    body: "",
    imageUrl: "",
    targetUrl: websitePrefix,
    alt: "",
    startsAt: "",
    endsAt: "",
  });
  const load = () =>
    fetch("/api/advertisements/manage", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setActorType(d.actorType || "organizer");
        setAds(d.advertisements || []);
        setPrograms(d.programs || []);
      });
  useEffect(() => {
    load().catch(() => setStatus("Unable to load campaigns."));
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm("Submit this advertisement for review? It will remain inactive until an administrator approves it.")) return;
    setStatus("");
    setBusy(true);
    try { const r = await fetch("/api/advertisements/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, kind, listingId }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Unable to submit advertisement.");
    setStatus("Advertisement submitted for review. It is not active yet.");
    setForm({
      community: "",
      province: "",
      headline: "",
      body: "",
      imageUrl: "",
      targetUrl: websitePrefix,
      alt: "",
      startsAt: "",
      endsAt: "",
    });
    setListingId("");
    await load();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Unable to submit advertisement."); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!window.confirm("Remove this advertisement?")) return;
    setBusy(true);
    const response = await fetch("/api/advertisements/manage", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (!response.ok) setStatus("Unable to remove advertisement.");
    else await load();
    setBusy(false);
  }
  async function setActive(id: string, active: boolean) {
    setBusy(true); setStatus("");
    try {
      const response = await fetch("/api/advertisements/manage", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, active }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Unable to update advertisement.");
      await load(); setStatus(active ? "Advertisement approved and activated." : "Advertisement deactivated.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Unable to update advertisement."); }
    finally { setBusy(false); }
  }
  return (
    <section className="adManager">
      <div className="adManagerHead">
        <div>
          <span className="kicker">LOCAL ADVERTISING</span>
          <h2>Promote to the right community</h2>
          <p>
            Campaigns appear inside program search results only for the selected
            community.
          </p>
        </div>
        <strong>{ads.length} campaigns</strong>
      </div>
      <div className="adManagerLayout">
        <form onSubmit={submit} className="adCampaignForm">
          <div className="adKind">
            <button
              type="button"
              className={kind === "program" ? "active" : ""}
              onClick={() => setKind("program")}
            >
              Promote a program
            </button>
            <button
              type="button"
              className={kind === "generic" ? "active" : ""}
              onClick={() => setKind("generic")}
            >
              Generic advertisement
            </button>
          </div>
          {kind === "program" ? (
            <label>
              Existing program
              <select
                required
                value={listingId}
                onChange={(e) => setListingId(e.target.value)}
              >
                <option value="">Choose a listing</option>
                {programs.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.title} · {p.community}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <div className="portalRow">
                <label>
                  Community
                  <input
                    required
                    value={form.community}
                    onChange={(e) =>
                      setForm({ ...form, community: e.target.value })
                    }
                  />
                </label>
                <label>
                  Province
                  <input
                    required
                    value={form.province}
                    onChange={(e) =>
                      setForm({ ...form, province: e.target.value })
                    }
                  />
                </label>
              </div>
              <label>
                Headline
                <input
                  required
                  value={form.headline}
                  onChange={(e) =>
                    setForm({ ...form, headline: e.target.value })
                  }
                />
              </label>
              <label>
                Description
                <textarea
                  required
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                />
              </label>
              <label>
                Destination URL
                <input
                  type="url"
                  required
                  value={form.targetUrl}
                  onChange={(e) =>
                    setForm({ ...form, targetUrl: e.target.value })
                  }
                />
              </label>
            </>
          )}
          <label>
            Image URL <small>(optional)</small>
            <input
              type="url"
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            />
          </label>
          <div className="portalRow">
            <label>
              Starts <small>(optional)</small>
              <input
                type="date"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
              />
            </label>
            <label>
              Ends <small>(optional)</small>
              <input
                type="date"
                value={form.endsAt}
                onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
              />
            </label>
          </div>
          <button className="publishAd" disabled={busy}>{busy ? "Working…" : "Submit for review"}</button>
          {status && <p role="status" aria-live="polite" className={status.startsWith("Unable") ? "formError" : "formSuccess"}>{status}</p>}
        </form>
        <div className="adCampaignList">
          {ads.length ? (
            ads.map((ad) => (
              <article key={ad.id}>
                <span>
                  {ad.kind === "program" ? "PROGRAM" : "ADVERTISEMENT"}
                </span>
                <strong>{ad.active ? "Active" : "Inactive · awaiting approval"}</strong>
                <h3>{ad.headline}</h3>
                <p>{ad.body}</p>
                <small>
                  {ad.community}, {ad.province}
                </small>
                {actorType === "admin" && <button disabled={busy} onClick={() => setActive(ad.id, !ad.active)}>{ad.active ? "Deactivate" : "Approve & activate"}</button>}
                <button disabled={busy} onClick={() => remove(ad.id)}>Remove</button>
              </article>
            ))
          ) : (
            <div className="analyticsEmpty">No campaigns yet.</div>
          )}
        </div>
      </div>
    </section>
  );
}
