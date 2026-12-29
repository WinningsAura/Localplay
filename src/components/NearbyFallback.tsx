"use client";

import { useEffect, useState } from "react";
import { matchesActivity, matchesAgeGroup } from "../lib/activityCategories";
import { activityIcon } from "../lib/activityPresentation";
import type { Coordinates } from "../lib/geo";
import type { NearbyPlace } from "../lib/nearbyPlaces";
import { recordOutboundClick } from "../lib/outboundClicks";
import ProgramComparison, { type Program } from "./ProgramComparison";
import styles from "./NearbyFallback.module.css";

type Place = NearbyPlace & { distanceKm: number };
const websitesToRead = 6;
const firstShown = 9;

function readable(places: Place[]) {
  const hosts = new Set<string>();
  return places.filter((place) => {
    if (!place.website) return false;
    const host = new URL(place.website).hostname.replace(/^www\./, "");
    if (hosts.has(host)) return false;
    hosts.add(host); return true;
  }).slice(0, websitesToRead);
}

/** Shown when LocalPlay has no reviewed program for a search: real places nearby, then what their websites say. */
export default function NearbyFallback({ point, activity, age, area }: { point: Coordinates; activity: string; age: string; area: string }) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [matchedActivity, setMatchedActivity] = useState(true);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [reading, setReading] = useState(0);
  const [all, setAll] = useState(false);
  // About a kilometre is precise enough, and keeps an exact position out of the address.
  const latitude = point.latitude.toFixed(2), longitude = point.longitude.toFixed(2);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setPlaces([]); setPrograms([]); setReading(0); setAll(false);
    void (async () => {
      const response = await fetch(`/api/nearby-places?${new URLSearchParams({ latitude, longitude, activity })}`, { signal });
      if (!response.ok) return;
      const result = await response.json() as { matchedActivity: boolean; places: Place[] };
      setPlaces(result.places); setMatchedActivity(result.matchedActivity);
      const sites = readable(result.places);
      setReading(sites.length);
      await Promise.all(sites.map(async (place) => {
        try {
          const live = await fetch(`/api/live-programs/${place.id}`, { signal });
          if (live.ok) { const found = (await live.json() as { programs: Program[] }).programs; if (!signal.aborted) setPrograms((current) => [...current, ...found]); }
        } catch { /* The place itself is still shown. */ }
        if (!signal.aborted) setReading((left) => left - 1);
      }));
    })().catch(() => undefined);
    return () => controller.abort();
  }, [latitude, longitude, activity]);

  if (!places.length) return null;
  const found = programs.filter((program) => (!matchedActivity || matchesActivity(program.activity, activity, `${program.title} ${program.org}`)) && (!age || matchesAgeGroup(program.age, age)));
  return (
    <section className={styles.nearby} aria-label="Places nearby">
      {(reading > 0 || found.length > 0) && <div className={styles.block}>
        {found.length > 0 && <>
          <h3>Found just now on nearby websites</h3>
          <p>LocalPlay read these details automatically and has not reviewed them. Please confirm everything on the official page.</p>
          <ProgramComparison programs={found} key={found.length} />
        </>}
        {reading > 0 && <p role="status">Checking {reading} nearby {reading === 1 ? "website" : "websites"} for programs…</p>}
      </div>}
      <div className={styles.block}>
        <h3>{activity && matchedActivity ? `Places for ${activity.toLowerCase()} near ${area}` : `Places to try near ${area}`}</h3>
        <p>{activity && !matchedActivity ? `We did not find a place for ${activity.toLowerCase()} within 50 km, so here are other places nearby. ` : ""}Contact them to ask about their programs.</p>
        <ul className={styles.places}>
          {(all ? places : places.slice(0, firstShown)).map((place) => <li key={place.id}>
            <span aria-hidden="true">{activityIcon({ name: place.name, activity: place.activities[0] })}</span>
            <div>
              <strong>{place.name}</strong>
              <small>{place.activities.join(", ")} · {place.distanceKm} km away</small>
              {(place.address || place.town) && <small>{[place.address, place.town].filter(Boolean).join(", ")}</small>}
              <p>
                {place.website && <a href={place.website} target="_blank" rel="noreferrer" onClick={() => recordOutboundClick({ targetUrl: place.website, kind: "organizer", sourceId: place.id, label: place.name })}>Website ↗</a>}
                {place.phone && <a href={`tel:${place.phone.replace(/[^+\d]/g, "")}`}>{place.phone}</a>}
                <a href={`https://www.openstreetmap.org/?mlat=${place.latitude}&mlon=${place.longitude}#map=17/${place.latitude}/${place.longitude}`} target="_blank" rel="noreferrer" aria-label={`Map of ${place.name}`}>Map ↗</a>
              </p>
            </div>
          </li>)}
        </ul>
        {!all && places.length > firstShown && <button type="button" onClick={() => setAll(true)}>Show {places.length - firstShown} more places</button>}
        <p className={styles.credit}>Places from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>. Details may be out of date.</p>
      </div>
    </section>
  );
}
