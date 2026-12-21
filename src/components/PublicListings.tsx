"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { distanceKm, recordCoordinates, type Coordinates } from "../lib/geo";
import { activityIcon } from "../lib/activityPresentation";
import { recordOutboundClick } from "../lib/outboundClicks";

type Listing = {
  id: string;
  icon: string;
  name: string;
  activity: string;
  address: string;
  province: string;
  municipality: string;
  phone: string;
  website: string;
  latitude?: number;
  longitude?: number;
  distanceKm?: number;
  exactLocationMatch?: boolean;
};

function locationKey(record: { municipality: string; province: string }) {
  return `${record.municipality.trim().toLowerCase()}|${record.province.trim().toLowerCase()}`;
}

function locationLabel(record: { municipality: string; province: string }) {
  return [record.municipality.trim(), record.province.trim()].filter(Boolean).join(", ");
}

export default function PublicListings({ searchPoint, deviceLocation, exactLocation, radiusKm, resolvedLocation, resolvedProvince }: { searchPoint: Coordinates | null; deviceLocation: Coordinates | null; exactLocation: boolean; radiusKm: number; resolvedLocation?: string; resolvedProvince?: string }) {
  const [items, setItems] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [resultActivity, setResultActivity] = useState("");
  const [resultLocation, setResultLocation] = useState("");
  const params = useSearchParams();

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/listings");
        if (!response.ok) throw new Error(`Listings request returned ${response.status}.`);
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error("Listings response was not an array.");
        if (active) { setItems(data as Listing[]); setUnavailable(false); }
      } catch (reason) {
        if (active) { setItems([]); setUnavailable(true); }
        const message = reason instanceof Error ? reason.message : "Unknown listings request failure.";
        void fetch("/api/client-errors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ component: "PublicListings", source: "/api/listings", message, path: window.location.pathname }), keepalive: true }).catch(() => undefined);
      } finally { if (active) setLoading(false); }
    };
    void load();
    window.addEventListener("localplay:listings-updated", load);
    return () => { active = false; window.removeEventListener("localplay:listings-updated", load); };
  }, []);

  const activity = (params.get("activity") ?? "").trim().toLowerCase();
  const location = (resolvedLocation || params.get("location") || "").trim().toLowerCase();
  const province = (resolvedProvince || params.get("province") || "").trim().toLowerCase();
  const browse = (params.get("browse") ?? "").trim();
  const active = Boolean(activity || location || province || browse);
  const visible = useMemo(() => items.map((item) => {
    const activityText = `${item.activity} ${item.name}`.toLowerCase();
    if (activity && !activityText.includes(activity)) return null;
    if (province && item.province.toLowerCase() !== province) return null;
    if (browse === "programs") return null;
    if (!location) {
      if (!deviceLocation) return item;
      const coordinates = recordCoordinates(item);
      return coordinates ? { ...item, distanceKm: distanceKm(deviceLocation, coordinates) } : item;
    }
    const locationText = `${item.address} ${item.municipality} ${item.province}`.toLowerCase();
    if (locationText.includes(location)) {
      const coordinates = recordCoordinates(item);
      return coordinates && searchPoint
        ? { ...item, exactLocationMatch: true, distanceKm: distanceKm(searchPoint, coordinates) }
        : { ...item, exactLocationMatch: true };
    }
    const coordinates = recordCoordinates(item);
    if (!searchPoint || !coordinates) return null;
    const distance = distanceKm(searchPoint, coordinates);
    return distance <= radiusKm ? { ...item, distanceKm: distance } : null;
  }).filter((item): item is Listing => Boolean(item)).sort((a, b) => {
    if (a.exactLocationMatch !== b.exactLocationMatch) return a.exactLocationMatch ? -1 : 1;
    return (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY);
  }), [items, activity, location, province, browse, searchPoint, deviceLocation, radiusKm]);

  const resultActivities = [...new Set(visible.map((item) => item.activity).filter(Boolean))]
    .sort((left, right) => left.localeCompare(right, "en-CA", { sensitivity: "base" }));
  const resultLocations = [...new Map(visible.filter((item) => item.municipality.trim()).map((item) => [locationKey(item), { key: locationKey(item), label: locationLabel(item) }])).values()]
    .sort((left, right) => left.label.localeCompare(right.label, "en-CA", { sensitivity: "base" }));
  const filtered = visible.filter((item) => {
    if (resultActivity && item.activity !== resultActivity) return false;
    if (resultLocation && locationKey(item) !== resultLocation) return false;
    return true;
  });
  const hasResultFilters = Boolean(resultActivity || resultLocation);

  if (loading) return <div className="adminEmpty">Loading local activities…</div>;

  if (unavailable) return <div className="noResults"><span>↻</span><h3>Local activities are being updated</h3><p>Please try again shortly.</p></div>;

  return <>
    <div className="resultsBar">
      <span><strong>{filtered.length}</strong> {filtered.length === 1 ? "listing" : "listings"}{!location && deviceLocation ? " ordered nearest to you" : active ? location ? exactLocation ? ` matching or within ${radiusKm} km` : ` nearby within ${radiusKm} km` : " available" : " available"}</span>
      {active && <a href="/#search">Clear filters</a>}
    </div>
    {visible.length === 0 ? <div className="noResults"><span>🔎</span><h3>No nearby activities found</h3><p>Try another activity or broaden the location.</p>{location && <p className="coverageMessage"><strong>We have almost reached your location.</strong><span>Please try again shortly as we continue adding nearby activities.</span></p>}<a href="/#discovery">View all listings</a></div> :
      <div className="filteredResults">
        <aside className="resultFilters">
          <div className="filterTitle">
            <div><span className="kicker">REFINE RESULTS</span><h3>Filters</h3></div>
            {hasResultFilters && <button type="button" onClick={() => { setResultActivity(""); setResultLocation(""); }}>Clear</button>}
          </div>
          <label><span>Activity</span><select value={resultActivity} onChange={(event) => setResultActivity(event.target.value)}><option value="">All activities</option>{resultActivities.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label><span>Where</span><select value={resultLocation} onChange={(event) => setResultLocation(event.target.value)}><option value="">All locations</option>{resultLocations.map((item) => <option value={item.key} key={item.key}>{item.label}</option>)}</select></label>
          <small>{filtered.length} of {visible.length} listings shown</small>
        </aside>
        <div className="filteredProgramList">
          {filtered.length === 0 ? <div className="noResults"><span>🔎</span><h3>No organizer listings match these filters</h3><p>Clear one or more filters to see more listings.</p>{location && <p className="coverageMessage"><strong>We have almost reached your location.</strong><span>Please try again shortly as we continue adding nearby activities.</span></p>}</div> :
            <div className="directoryGrid">{filtered.map((item) => {
              const content = <><span className="orgIcon">{activityIcon(item, item.icon)}</span><div><h3>{item.name}</h3><p>{item.activity}</p><small>⌖ {item.address}{item.municipality ? ` · ${item.municipality}, ${item.province}` : ""}{item.distanceKm !== undefined ? ` · ${Math.round(item.distanceKm)} km away` : ""}</small><small className="listingPhone">☎ {item.phone || "Phone number not provided"}</small></div><b>{item.website ? "↗" : ""}</b></>;
              return item.website ? <a className="organizerCard" href={item.website} target="_blank" rel="noreferrer" key={item.id} onClick={() => recordOutboundClick({ targetUrl: item.website, kind: "organizer", sourceId: item.id, label: item.name })}>{content}</a> : <div className="organizerCard" key={item.id}>{content}</div>;
            })}</div>}
        </div>
      </div>}
  </>;
}
