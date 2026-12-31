"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import ProgramComparison, { type Program } from "./ProgramComparison";
import PublicListings from "./PublicListings";
import { distanceKm, recordCoordinates, type Coordinates } from "../lib/geo";
import { isInPlace, townForVillage } from "../lib/townNames";
import { canonicalActivity, matchesActivity, matchesAgeGroup } from "../lib/activityCategories";
import { programId } from "../lib/watchlist";
import { ageBands, matchesAgeBand, seniorsFirst } from "../lib/ageFilter";
import NearbyFallback from "./NearbyFallback";
import SearchResultAd from "./SearchResultAd";
import { emitProductEvent } from "../lib/productEvents";
import { takeTypedSearch } from "../lib/searchEntry";

type CatalogAggregates = {
  programCount: number;
  listingCount: number;
  provinceCount: number;
  activityCounts: Record<string, number>;
  provinceCounts: Record<string, number>;
};

type CatalogFacets = {
  activities: string[];
  organizers: string[];
  locations: { key: string; label: string }[];
  minimumCost: number;
  maximumCost: number;
};

type CatalogPage = {
  items: Program[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
  facets: CatalogFacets;
};

type Listing = {
  id: string;
  activity: string;
  address: string;
  province: string;
  municipality: string;
  latitude?: number;
  longitude?: number;
};
type GeocodeResult = Coordinates & {
  label: string;
  municipality?: string;
  province?: string;
  region?: string;
  postalCode?: string;
  candidates?: GeocodeResult[];
};
const nearbyRadiusKm = 50;
const weekDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
const dayTokens: Record<(typeof weekDays)[number], RegExp> = {
  Monday: /\b(?:mon|monday)\b/i,
  Tuesday: /\b(?:tue|tues|tuesday)\b/i,
  Wednesday: /\b(?:wed|wednesday)\b/i,
  Thursday: /\b(?:thu|thur|thurs|thursday)\b/i,
  Friday: /\b(?:fri|friday)\b/i,
  Saturday: /\b(?:sat|saturday)\b/i,
  Sunday: /\b(?:sun|sunday)\b/i,
};

function numericPrice(price: string) {
  if (/\bfree\b/i.test(price)) return 0;
  const match = price.replace(/,/g, "").match(/\$\s*(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function sessionsFor(program: Program) {
  return (
    program.sessionCount ??
    (program.time.includes("|") ? program.time.split("|").length : null)
  );
}

function locationKey(record: { municipality: string; province: string }) {
  return `${record.municipality.trim().toLowerCase()}|${record.province.trim().toLowerCase()}`;
}

function normalizedPlace(value = "") {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export default function DiscoveryExperience({
  aggregates,
}: {
  aggregates: CatalogAggregates;
}) {
  const params = useSearchParams();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogHasMore, setCatalogHasMore] = useState(false);
  const [catalogFacets, setCatalogFacets] = useState<CatalogFacets>({ activities: [], organizers: [], locations: [], minimumCost: 0, maximumCost: 0 });
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState(false);
  const [listings, setListings] = useState<Listing[]>([]);
  const [listingsLoaded, setListingsLoaded] = useState(false);
  const [searchPoint, setSearchPoint] = useState<GeocodeResult | null>(null);
  const [locationCandidates, setLocationCandidates] = useState<GeocodeResult[]>(
    [],
  );
  const [selectedLocation, setSelectedLocation] =
    useState<GeocodeResult | null>(null);
  const [deviceLocation, setDeviceLocation] = useState<GeocodeResult | null>(
    null,
  );
  const [deviceLocationStatus, setDeviceLocationStatus] = useState<
    "idle" | "loading" | "ready" | "denied"
  >("idle");
  const [locationStatus, setLocationStatus] = useState<
    "idle" | "loading" | "ambiguous" | "ready" | "error"
  >("idle");
  const [resultActivity, setResultActivity] = useState("");
  const [resultLocation, setResultLocation] = useState("");
  const [resultOrganizer, setResultOrganizer] = useState("");
  const [cost, setCost] = useState("");
  const [weekDay, setWeekDay] = useState("");
  const [ageBand, setAgeBand] = useState("");
  const [sessions, setSessions] = useState("");
  const [onlinePrograms, setOnlinePrograms] = useState<Program[]>([]);
  const [discoveryStatus, setDiscoveryStatus] = useState<
    "idle" | "loading" | "enriching" | "done" | "error"
  >("idle");
  const [discoveryProgress, setDiscoveryProgress] = useState(0);
  const discoveryQuery = useRef("");
  const activity = (params.get("activity") ?? "").trim();
  const location = (params.get("location") ?? "").trim();
  const province = (params.get("province") ?? "").trim();
  const resolvedLocation = selectedLocation?.municipality || location;
  const resolvedProvince = selectedLocation?.province || province;
  const age = (params.get("age") ?? "").trim();
  const browse = (params.get("browse") ?? "").trim();
  const targetProgram = (params.get("program") ?? "").trim();
  const locationQuery = resolvedLocation.toLowerCase();
  const active = Boolean(
    activity ||
    location ||
    province ||
    age ||
    browse ||
    targetProgram,
  );
  const searchFormSubmitted =
    params.has("activity") || params.has("location") || params.has("age");
  const trackedSearches = useRef(new Set<string>());
  const typedSearch = useRef<boolean | null>(null);

  useEffect(() => {
    if (!active || window.location.hash !== "#discovery") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("discovery")?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [active, activity, location, province, age, browse]);

  const requestDeviceLocation = () => {
    if (location || deviceLocationStatus === "loading") return;
    if (!("geolocation" in navigator)) {
      setDeviceLocationStatus("denied");
      return;
    }
    setDeviceLocationStatus("loading");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const point = {
          latitude: coords.latitude,
          longitude: coords.longitude,
        };
        setDeviceLocation({ ...point, label: "your current location" });
        setDeviceLocationStatus("ready");
        fetch(`/api/geocode?lat=${point.latitude}&lon=${point.longitude}`)
          .then((response) => (response.ok ? response.json() : null))
          .then((result) => {
            if (result?.label)
              setDeviceLocation({
                ...point,
                label: result.label,
                municipality: result.municipality,
                province: result.province,
              });
          })
          .catch(() => undefined);
      },
      () => setDeviceLocationStatus("denied"),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  };

  useEffect(() => {
    if (!searchFormSubmitted) return;
    typedSearch.current ??= takeTypedSearch(params.get("activity") || "", params.get("location") || "");
    if (location && locationStatus !== "ready") return;
    // Where the visitor is, not the place they typed. Only the town is sent, and only when they
    // shared it. Otherwise the server uses the approximate city of their internet connection.
    const sharedLocation = deviceLocation?.municipality
      ? [deviceLocation.municipality, deviceLocation.province]
          .filter(Boolean)
          .join(", ")
      : "";
    const key =
      `${activity}|${resolvedLocation}|${resolvedProvince}|${age}|${sharedLocation}`.toLowerCase();
    if (trackedSearches.current.has(key)) return;
    trackedSearches.current.add(key);
    if (process.env.NEXT_PUBLIC_LOCALPLAY_ANALYTICS_WRITES_ENABLED !== "1") return;
    fetch("/api/search-analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        activity,
        locationInput: resolvedLocation,
        province: resolvedProvince,
        age,
        sharedLocation,
        typed: typedSearch.current,
        automated: navigator.webdriver === true,
      }),
    }).catch(() => undefined);
  }, [
    params,
    searchFormSubmitted,
    activity,
    location,
    resolvedLocation,
    resolvedProvince,
    age,
    deviceLocation,
    locationStatus,
  ]);

  useEffect(() => {
    if (!active) return;
    fetch("/api/listings")
      .then((response) => response.json())
      .then(setListings)
      .catch(() => setListings([]))
      .finally(() => setListingsLoaded(true));
  }, [active]);

  const catalogQuery = useMemo(() => {
    const query = new URLSearchParams();
    for (const [key, value] of [
      ["activity", activity],
      ["location", resolvedLocation],
      ["province", resolvedProvince],
      ["age", age],
      ["browse", browse],
      ["program", targetProgram],
      ["resultActivity", resultActivity],
      ["resultLocation", resultLocation],
      ["organizer", resultOrganizer],
      ["cost", cost],
      ["ageBand", ageBand],
      ["weekDay", weekDay],
      ["sessions", sessions],
    ]) if (value) query.set(key, value);
    const point = searchPoint || deviceLocation;
    if (point) {
      query.set("latitude", String(point.latitude));
      query.set("longitude", String(point.longitude));
    }
    query.set("pageSize", "50");
    return query;
  }, [activity, resolvedLocation, resolvedProvince, age, browse, targetProgram, resultActivity, resultLocation, resultOrganizer, cost, ageBand, weekDay, sessions, searchPoint, deviceLocation]);

  useEffect(() => {
    if (!active || browse === "listings") {
      setPrograms([]);
      setCatalogTotal(0);
      setCatalogHasMore(false);
      return;
    }
    const controller = new AbortController();
    const query = new URLSearchParams(catalogQuery);
    query.set("page", "1");
    setPrograms([]);
    setCatalogTotal(0);
    setCatalogLoading(true);
    setCatalogError(false);
    fetch(`/api/program-catalog?${query.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Catalog request failed");
        return response.json() as Promise<CatalogPage>;
      })
      .then((result) => {
        setPrograms(result.items);
        setCatalogTotal(result.total);
        setCatalogPage(result.page);
        setCatalogHasMore(result.hasMore);
        setCatalogFacets(result.facets);
        emitProductEvent(result.total > 0 ? "search_results_returned" : "search_zero_results", { resultCount: result.total, surface: "results" });
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setPrograms([]);
          setCatalogError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogLoading(false);
      });
    return () => controller.abort();
  }, [active, browse, catalogQuery]);

  async function loadMorePrograms() {
    if (catalogLoading || !catalogHasMore) return;
    const query = new URLSearchParams(catalogQuery);
    query.set("page", String(catalogPage + 1));
    setCatalogLoading(true);
    setCatalogError(false);
    try {
      const response = await fetch(`/api/program-catalog?${query.toString()}`);
      if (!response.ok) throw new Error("Catalog request failed");
      const result = await response.json() as CatalogPage;
      setPrograms((current) => [...current, ...result.items]);
      setCatalogPage(result.page);
      setCatalogHasMore(result.hasMore);
      setCatalogTotal(result.total);
      setCatalogFacets(result.facets);
      emitProductEvent("results_more_loaded", { resultCount: result.items.length, surface: "results" });
    } catch {
      setCatalogError(true);
    } finally {
      setCatalogLoading(false);
    }
  }

  const hasExactProgramLocation = useMemo(
    () =>
      !locationQuery ||
      programs.some((program) => isInPlace(program, locationQuery)),
    [programs, locationQuery],
  );
  const hasExactListingLocation = useMemo(
    () =>
      !locationQuery ||
      listings.some((listing) => isInPlace(listing, locationQuery)),
    [listings, locationQuery],
  );

  useEffect(() => {
    if (!location || !listingsLoaded) {
      setSearchPoint(null);
      setLocationCandidates([]);
      setSelectedLocation(null);
      setLocationStatus("idle");
      return;
    }
    const controller = new AbortController();
    setSelectedLocation(null);
    setLocationCandidates([]);
    setLocationStatus("loading");
    fetch(
      `/api/geocode?q=${encodeURIComponent([location, province].filter(Boolean).join(", "))}`,
      {
        signal: controller.signal,
      },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then((result: GeocodeResult) => {
        const candidates = result.candidates || [result];
        // LocalPlay's own villages are in Ontario, so "Alliston" is not mistaken for the one in Prince Edward Island.
        const expectedProvince =
          province || (townForVillage(location) ? "Ontario" : "");
        const inProvince = expectedProvince
          ? candidates.filter(
              (candidate) =>
                normalizedPlace(candidate.province) ===
                normalizedPlace(expectedProvince),
            )
          : candidates;
        // A suburb such as Stittsville can come back twice, once under its city, a few kilometres apart.
        const eligibleCandidates = inProvince.filter(
          (candidate, index) =>
            index === 0 || distanceKm(inProvince[0], candidate) > 10,
        );
        if (eligibleCandidates.length > 1) {
          setLocationCandidates(eligibleCandidates);
          setSearchPoint(null);
          setSelectedLocation(null);
          setLocationStatus("ambiguous");
          return;
        }
        const selected = eligibleCandidates[0] || candidates[0];
        setLocationCandidates(candidates);
        setSelectedLocation(selected);
        setSearchPoint(selected);
        setLocationStatus("ready");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setSearchPoint(null);
          setLocationStatus("error");
        }
      });
    return () => controller.abort();
  }, [location, province, listingsLoaded]);

  const visiblePrograms = useMemo(
    () =>
      [...programs, ...onlinePrograms]
        .map((program) => {
          const activityText =
            `${program.activity} ${program.title} ${program.org}`.toLowerCase();
          if (!matchesActivity(program.activity, activity, activityText))
            return null;
          if (
            resolvedProvince &&
            program.province.toLowerCase() !== resolvedProvince.toLowerCase()
          )
            return null;
          if (age && !matchesAgeGroup(program.age, age)) return null;
          if (browse === "listings") return null;
          if (targetProgram && programId(program) !== targetProgram)
            return null;
          if (!locationQuery) {
            if (!deviceLocation) return program;
            const coordinates = recordCoordinates(program);
            return coordinates
              ? {
                  ...program,
                  distanceKm: distanceKm(deviceLocation, coordinates),
                }
              : program;
          }
          if (isInPlace(program, locationQuery))
            return { ...program, exactLocationMatch: true };
          const coordinates = recordCoordinates(program);
          if (!searchPoint || !coordinates) return null;
          const distance = distanceKm(searchPoint, coordinates);
          return distance <= nearbyRadiusKm
            ? { ...program, distanceKm: distance }
            : null;
        })
        .filter((program): program is Program => Boolean(program))
        .sort((a, b) => {
          if (a.exactLocationMatch !== b.exactLocationMatch)
            return a.exactLocationMatch ? -1 : 1;
          return (
            (a.distanceKm ?? Number.POSITIVE_INFINITY) -
            (b.distanceKm ?? Number.POSITIVE_INFINITY)
          );
        }),
    [
      programs,
      activity,
      resolvedProvince,
      age,
      browse,
      targetProgram,
      locationQuery,
      searchPoint,
      deviceLocation,
      onlinePrograms,
    ],
  );

  useEffect(() => {
    setOnlinePrograms([]);
    setDiscoveryStatus("idle");
    setDiscoveryProgress(0);
    setResultActivity("");
    setResultLocation("");
    setResultOrganizer("");
    setCost("");
    setWeekDay("");
    setAgeBand("");
    setSessions("");
  }, [activity, location, province]);

  useEffect(() => {
    const exactStoredPrograms = programs.filter(
      (program) =>
        isInPlace(program, locationQuery) &&
        matchesActivity(
          program.activity,
          activity,
          `${program.activity} ${program.title} ${program.org}`,
        ),
    );
    const namedLocalProviders = new Set(
      exactStoredPrograms
        .map((program) => program.org.trim().toLowerCase())
        .filter((org) => org && !/^\S+\.\S+$/.test(org)),
    );
    // Public searches are catalog-only by default. Online enrichment is a
    // separately authorized batch operation so a visitor cannot spend provider
    // credits or repeatedly stream large database documents.
    if (process.env.NEXT_PUBLIC_LOCALPLAY_PUBLIC_DISCOVERY_ENABLED !== "1") return;
    // A single municipal/provider page is not meaningful coverage. Enrich both
    // Program and Organizer views until the location has a useful provider mix.
    if (
      !location ||
      locationStatus !== "ready" ||
      (exactStoredPrograms.length >= 12 && namedLocalProviders.size >= 5) ||
      discoveryStatus !== "idle"
    )
      return;
    const queryKey =
      `${activity}|${resolvedLocation}|${resolvedProvince}`.toLowerCase();
    if (discoveryQuery.current === queryKey) return;
    discoveryQuery.current = queryKey;
    setDiscoveryStatus("loading");
    setDiscoveryProgress(5);
    fetch("/api/discover-programs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location: resolvedLocation,
        activity,
        province: resolvedProvince,
        region: selectedLocation?.region,
        latitude: selectedLocation?.latitude,
        longitude: selectedLocation?.longitude,
      }),
    })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(
        (result: {
          programs: Program[];
          organizations: unknown[];
          background?: boolean;
          progress?: number;
        }) => {
          setOnlinePrograms(result.programs);
          setDiscoveryProgress(
            result.progress ?? (result.background ? 10 : 100),
          );
          if (result.organizations.length)
            window.dispatchEvent(new Event("localplay:listings-updated"));
          setDiscoveryStatus(result.background ? "enriching" : "done");
        },
      )
      .catch(() => setDiscoveryStatus("error"));
  }, [
    location,
    resolvedLocation,
    resolvedProvince,
    selectedLocation,
    locationQuery,
    activity,
    browse,
    locationStatus,
    programs,
    discoveryStatus,
  ]);

  useEffect(() => {
    if (process.env.NEXT_PUBLIC_LOCALPLAY_PUBLIC_DISCOVERY_ENABLED !== "1") return;
    if (discoveryStatus !== "enriching" || !location) return;
    let stopped = false;
    const poll = async () => {
      try {
        const response = await fetch(
          `/api/discover-programs?location=${encodeURIComponent(resolvedLocation)}&province=${encodeURIComponent(resolvedProvince)}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const result: {
          status: "running" | "complete" | "error";
          progress: number;
          programs: Program[];
        } = await response.json();
        if (stopped) return;
        setOnlinePrograms((current) => [
          ...new Map(
            [...current, ...result.programs].map((program) => [
              `${program.url}|${program.title.toLowerCase()}`,
              program,
            ]),
          ).values(),
        ]);
        setDiscoveryProgress(result.progress);
        window.dispatchEvent(new Event("localplay:listings-updated"));
        if (result.status === "complete") setDiscoveryStatus("done");
        else if (result.status === "error") setDiscoveryStatus("error");
      } catch {}
    };
    poll();
    const timer = window.setInterval(poll, 5_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [discoveryStatus, location, resolvedLocation, resolvedProvince]);

  if (!active) {
    const sortedActivities = Object.entries(aggregates.activityCounts).sort(
      ([left], [right]) =>
        left.localeCompare(right, "en-CA", { sensitivity: "base" }),
    );
    const rain = [
      "01011010",
      "11000101",
      "00110110",
      "10101100",
      "01101001",
      "10010110",
      "00101101",
      "11100010",
      "01001101",
      "10110010",
      "00111001",
      "11010010",
    ];
    return (
      <section className="platformOverview shell" id="discovery">
        <div className="matrixRain" aria-hidden="true">
          {rain.map((numbers, index) => (
            <span
              style={
                {
                  "--column": index,
                  "--delay": `${-(index % 6) * 0.75}s`,
                  "--duration": `${5 + (index % 4)}s`,
                } as React.CSSProperties
              }
              key={`${numbers}-${index}`}
            >
              {numbers.split("").map((number, digit) => (
                <i key={digit}>{number}</i>
              ))}
            </span>
          ))}
        </div>
        <div className="overviewContent">
          <div className="overviewIntro">
            <span className="kicker">LOCALPLAY AT A GLANCE</span>
            <h2>Explore activities across Canada.</h2>
            <p>
              Select any number below to view the records behind it, or start
              with an activity and location above.
            </p>
          </div>
          <div className="statGrid">
            <a href="/?browse=programs#discovery">
              <strong>{aggregates.programCount}</strong>
              <span>Program records</span>
            </a>
            <a href="/?browse=listings#discovery">
              <strong>{aggregates.listingCount}</strong>
              <span>Organizer listings</span>
            </a>
            <a href="/?browse=listings#discovery">
              <strong>{aggregates.provinceCount}</strong>
              <span>Provinces represented</span>
            </a>
          </div>
          <div className="breakdownGrid">
            <article>
              <h3>Programs by activity</h3>
              <div
                className={`activityStatList${sortedActivities.length > 10 ? " isScrollable" : ""}`}
                tabIndex={sortedActivities.length > 10 ? 0 : undefined}
                aria-label="Programs by activity. Scroll to see all activities."
              >
                {sortedActivities.map(([name, count]) => (
                    <a
                      className="statRow"
                      href={`/?activity=${encodeURIComponent(name)}#discovery`}
                      key={name}
                    >
                      <span>{name}</span>
                      <b>{count}</b>
                    </a>
                  ))}
              </div>
            </article>
            <article>
              <h3>Listings by province</h3>
              {Object.entries(aggregates.provinceCounts).map(([name, count]) => (
                <a
                  className="statRow"
                  href={`/?province=${encodeURIComponent(name)}&browse=listings#discovery`}
                  key={name}
                >
                  <span>{name}</span>
                  <b>{count}</b>
                </a>
              ))}
            </article>
          </div>
          <p className="honestStats">
            Live totals based on currently published LocalPlay records. Coverage
            will grow as programs are added and verified.
          </p>
        </div>
      </section>
    );
  }

  const resultActivities = catalogFacets.activities;
  const resultLocations = catalogFacets.locations;
  const resultOrganizers = catalogFacets.organizers;
  const listedPrices = visiblePrograms
    .map((program) => numericPrice(program.price))
    .filter((price): price is number => price !== null);
  const minimumCost = catalogFacets.minimumCost || (listedPrices.length ? Math.floor(Math.min(...listedPrices)) : 0);
  const maximumCost = catalogFacets.maximumCost || (listedPrices.length ? Math.ceil(Math.max(...listedPrices)) : 0);
  const filteredPrograms = seniorsFirst(visiblePrograms.filter((program) => {
    if (
      resultActivity &&
      canonicalActivity(program.activity) !== resultActivity
    )
      return false;
    if (resultLocation && locationKey(program) !== resultLocation) return false;
    if (resultOrganizer && program.org !== resultOrganizer) return false;
    if (!matchesAgeBand(program.age, ageBand)) return false;
    const price = numericPrice(program.price);
    if (cost && (price === null || price > Number(cost))) return false;
    if (
      weekDay &&
      !dayTokens[weekDay as keyof typeof dayTokens].test(program.time)
    )
      return false;
    const count = sessionsFor(program);
    if (sessions === "1" && count !== 1) return false;
    if (sessions === "2" && count !== 2) return false;
    if (sessions === "3+" && (count === null || count < 3)) return false;
    if (sessions === "not-listed" && count !== null) return false;
    return true;
  }), ageBand);
  const hasResultFilters = Boolean(
    resultActivity ||
    resultLocation ||
    resultOrganizer ||
    cost ||
    ageBand ||
    weekDay ||
    sessions,
  );
  const nearbyMode = Boolean(location && !hasExactProgramLocation && searchPoint);
  const matchingProgramOrganizers = new Set(
    filteredPrograms.map((program) => program.org),
  ).size;
  const listingBrowse = browse === "listings";
  const organizationResultsParams = new URLSearchParams(params.toString());
  organizationResultsParams.set("browse", "listings");
  const organizationResultsHref = `/?${organizationResultsParams.toString()}#discovery`;
  const awaitingDiscovery = Boolean(
    location &&
    (locationStatus === "loading" ||
      locationStatus === "ambiguous" ||
      discoveryStatus === "loading"),
  );
  return (
    <section className="searchResults shell" id="discovery">
      <div className="resultsHeading">
        <div>
          <span className="kicker">
            {listingBrowse ? "DIRECTORY RESULTS" : "PROGRAM RESULTS"}
          </span>
          <h2>
            {listingBrowse
              ? "Organizer listings"
              : locationStatus === "loading"
                ? "Finding nearby activities…"
                : catalogLoading && programs.length === 0
                  ? "Loading matching programs…"
                  : `${catalogTotal || filteredPrograms.length} matching ${(catalogTotal || filteredPrograms.length) === 1 ? "program" : "programs"}`}
          </h2>
          <p>
            {[activity, location, province, age].filter(Boolean).join(" · ") ||
              (listingBrowse
                ? "All published organizer and facility records"
                : "All published programs")}
            {nearbyMode ? ` · within ${nearbyRadiusKm} km` : ""}
            {filteredPrograms.length > 0 && (
              <>
                {" "}
                · from{" "}
                <a
                  className="organizerResultsLink"
                  href={organizationResultsHref}
                >
                  {matchingProgramOrganizers}{" "}
                  {matchingProgramOrganizers === 1 ? "organizer" : "organizers"}
                </a>
              </>
            )}
          </p>
        </div>
        <a href="/#search">Clear search</a>
      </div>
      {!location && !deviceLocation && deviceLocationStatus === "idle" && (
        <div className="locationPermission">
          <p><strong>Want nearest-first results?</strong> Share your location only if you choose to.</p>
          <button type="button" onClick={requestDeviceLocation}>Use my current location</button>
        </div>
      )}
      {!location && deviceLocationStatus === "denied" && (
        <div className="nearbyNotice error" role="status">
          <strong>Location was not shared.</strong> You can still browse all results or enter a city or town above.
        </div>
      )}
      {nearbyMode && (
        <div className="nearbyNotice">
          <strong>No exact matches in {location}.</strong> Showing the closest
          activities within {nearbyRadiusKm} km.
        </div>
      )}
      {!location && deviceLocationStatus === "loading" && (
        <div className="nearbyNotice" role="status">
          <strong>Finding your location…</strong> Results will be ordered
          nearest first.
        </div>
      )}
      {!location && deviceLocation && (
        <div className="nearbyNotice" role="status">
          <strong>Near {deviceLocation.label}</strong>{" "}
          {listingBrowse ? "Organizer listings" : "Programs"} with location data
          are ordered by increasing distance.
        </div>
      )}
      {locationStatus === "error" && (
        <div className="nearbyNotice error" role="alert">
          <strong>We couldn’t locate “{location}”.</strong> Try a nearby city,
          town, postal code or full address.
        </div>
      )}
      {locationStatus === "ambiguous" && (
        <div
          className="locationChooser"
          role="group"
          aria-label="Choose the intended location"
        >
          <strong>Which {location} did you mean?</strong>
          <p>
            Select the municipality before LocalPlay searches and stores
            activities.
          </p>
          <div>
            {locationCandidates.map((candidate) => (
              <button
                type="button"
                key={`${candidate.label}|${candidate.latitude}|${candidate.longitude}`}
                onClick={() => {
                  setSelectedLocation(candidate);
                  setSearchPoint(candidate);
                  setLocationStatus("ready");
                  setDiscoveryStatus("idle");
                  discoveryQuery.current = "";
                }}
              >
                {[candidate.municipality, candidate.region, candidate.province]
                  .filter(Boolean)
                  .join(", ")}
              </button>
            ))}
          </div>
        </div>
      )}
      {(discoveryStatus === "loading" || discoveryStatus === "enriching") && (
        <div className="discoveryProgress" role="status" aria-live="polite">
          <div className="discoveryProgressHead">
            <strong>
              {discoveryStatus === "loading"
                ? `Starting the search for ${location}…`
                : `Searching all activity categories in ${location}…`}
            </strong>
            <span>{discoveryProgress}%</span>
          </div>
          <div
            className="discoveryProgressTrack"
            role="progressbar"
            aria-label="Program discovery progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={discoveryProgress}
          >
            <span style={{ width: `${discoveryProgress}%` }} />
          </div>
          <p>
            Results may continue to appear below. Search is complete only when
            this reaches 100%.
          </p>
        </div>
      )}
      {discoveryStatus === "done" && onlinePrograms.length > 0 && (
        <div className="nearbyNotice" role="status">
          <strong>New programs found online.</strong> These source-linked
          records were added to LocalPlay; confirm current details with each
          provider.
        </div>
      )}
      {discoveryStatus === "error" && (
        <div className="nearbyNotice error" role="alert">
          <strong>
            No stored or online programs were found for {location}.
          </strong>{" "}
          Try a nearby municipality or a broader activity.
        </div>
      )}
      {!listingBrowse && locationStatus !== "loading" && !awaitingDiscovery && (
        <div className="programResultsWithAds">
          <div className="adRail adRailLeft">
            {filteredPrograms.length > 0 && (
              <SearchResultAd
                community={
                  resolvedLocation || filteredPrograms[0]?.municipality || ""
                }
                province={
                  resolvedProvince || filteredPrograms[0]?.province || ""
                }
                placement="left"
              />
            )}
          </div>
          <div className="filteredResults">
            <aside className="resultFilters">
              <div className="filterTitle">
                <div>
                  <span className="kicker">REFINE RESULTS</span>
                  <h3>Filters</h3>
                </div>
                {hasResultFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setResultActivity("");
                      setResultLocation("");
                      setResultOrganizer("");
                      setCost("");
                      setWeekDay("");
                      setAgeBand("");
                      setSessions("");
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <label>
                <span>Activity</span>
                <select
                  value={resultActivity}
                  onChange={(event) => setResultActivity(event.target.value)}
                >
                  <option value="">All activities</option>
                  {resultActivities.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Age</span>
                <select
                  value={ageBand}
                  onChange={(event) => setAgeBand(event.target.value)}
                >
                  <option value="">Any age</option>
                  {ageBands.map((band) => (
                    <option value={band.value} key={band.value}>
                      {band.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Organizer</span>
                <select
                  value={resultOrganizer}
                  onChange={(event) => setResultOrganizer(event.target.value)}
                >
                  <option value="">All organizers</option>
                  {resultOrganizers.map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Where</span>
                <select
                  value={resultLocation}
                  onChange={(event) => setResultLocation(event.target.value)}
                >
                  <option value="">All locations</option>
                  {resultLocations.map((item) => (
                    <option value={item.key} key={item.key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>Cost {cost ? `— up to $${cost}` : "— any price"}</span>
                <input
                  className="costRange"
                  type="range"
                  min={minimumCost}
                  max={maximumCost || minimumCost + 1}
                  step="1"
                  value={cost || maximumCost}
                  disabled={!listedPrices.length}
                  onChange={(event) => setCost(event.target.value)}
                  aria-label="Maximum program cost"
                />
                <small className="rangeLimits">
                  <span>${minimumCost}</span>
                  <span>${maximumCost}</span>
                </small>
              </label>
              <label>
                <span>Day of week</span>
                <select
                  value={weekDay}
                  onChange={(event) => setWeekDay(event.target.value)}
                >
                  <option value="">Any day</option>
                  {weekDays.map((day) => (
                    <option key={day}>{day}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Number of sessions</span>
                <select
                  value={sessions}
                  onChange={(event) => setSessions(event.target.value)}
                >
                  <option value="">Any number</option>
                  <option value="1">1 session</option>
                  <option value="2">2 sessions</option>
                  <option value="3+">3+ sessions</option>
                  <option value="not-listed">Not listed</option>
                </select>
              </label>
              <small>
                {filteredPrograms.length} of {visiblePrograms.length} programs
                shown
              </small>
            </aside>
            <div
              className={`filteredProgramList${filteredPrograms.length > 10 ? " isScrollable" : ""}`}
              tabIndex={filteredPrograms.length > 10 ? 0 : undefined}
              aria-label={
                filteredPrograms.length > 10
                  ? `${filteredPrograms.length} program results. Scroll to see all programs.`
                  : undefined
              }
            >
              {filteredPrograms.length > 0 ? (
                <>
                  <ProgramComparison
                    key={`${resultActivity}-${resultLocation}-${resultOrganizer}-${cost}-${ageBand}-${weekDay}-${sessions}`}
                    programs={filteredPrograms}
                  />
                  {catalogHasMore && (
                    <button className="catalogLoadMore" type="button" onClick={() => void loadMorePrograms()} disabled={catalogLoading}>
                      {catalogLoading ? "Loading more…" : `Show more programs (${programs.length} of ${catalogTotal})`}
                    </button>
                  )}
                  {catalogError && <p className="catalogError" role="status">Some programs could not be loaded. Please try again.</p>}
                </>
              ) : (
                <div className="noResults">
                  <span>🔎</span>
                  <h3>{catalogError ? "Programs could not be loaded" : "No programs match these filters"}</h3>
                  <p>{catalogError ? "LocalPlay could not reach the catalog. Please try again." : "Clear one or more filters to see more programs."}</p>
                  {catalogError && <button type="button" onClick={() => window.location.reload()}>Try again</button>}
                  {location && (
                    <p className="coverageMessage">
                      <strong>We have almost reached your location.</strong>
                      <span>
                        Please try again shortly as we continue adding nearby
                        activities.
                      </span>
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="adRail adRailRight">
            {filteredPrograms.length > 0 && (
              <SearchResultAd
                community={
                  resolvedLocation || filteredPrograms[0]?.municipality || ""
                }
                province={
                  resolvedProvince || filteredPrograms[0]?.province || ""
                }
                placement="right"
              />
            )}
          </div>
        </div>
      )}
      {!listingBrowse && !targetProgram && searchPoint && !catalogLoading && !catalogError && catalogTotal === 0 && filteredPrograms.length === 0 && !hasResultFilters && (
        <NearbyFallback point={searchPoint} activity={activity} age={age} area={resolvedLocation || location} />
      )}
      {!awaitingDiscovery && (
        <div
          className={
            listingBrowse
              ? "relatedOrganizers relatedOrganizers--standalone"
              : "relatedOrganizers"
          }
        >
          <div className="sectionHead">
            <div>
              <span className="kicker">DIRECTORY RESULTS</span>
              <h2>Matching organizers and places</h2>
              <p className="sectionExplanation">
                These are organization and facility listings—not additional
                programs. Some do not have structured schedules and prices yet.
              </p>
            </div>
            <span className="sourceNote">
              Public information · Confirm details with organizer
            </span>
          </div>
          <PublicListings
            searchPoint={searchPoint}
            deviceLocation={deviceLocation}
            exactLocation={hasExactListingLocation}
            radiusKm={nearbyRadiusKm}
            resolvedLocation={resolvedLocation}
            resolvedProvince={resolvedProvince}
          />
        </div>
      )}
    </section>
  );
}
