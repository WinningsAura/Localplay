"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AdvertisementManager from "../../../components/AdvertisementManager";
type Listing = {
  id: string;
  name: string;
  programTitle: string;
  activity: string;
  address: string;
  province: string;
  municipality: string;
  postalCode: string;
  phone: string;
  website: string;
  schedule: string;
  age: string;
  price: string;
  availability: string;
};
type Demand = {
  id: string;
  listingId: string | null;
  title: string;
  org: string;
  url: string;
  searchAppearances: number;
  detailClicks: number;
  watchlistAdds: number;
  registrationClicks: number;
};
type GrowthPoint = { year: number; population: number; newResidents: number };
type CommunityGrowth = {
  community: string;
  province: string;
  statisticalArea?: string;
  available: boolean;
  points: GrowthPoint[];
};
type GrowthResponse = {
  communities: CommunityGrowth[];
  source: string;
  sourceUrl: string;
  definition: string;
};
type CommunityTopProgram = Omit<Demand, "url" | "listingId"> & {
  totalActivity: number;
};
type CommunityTopProgramsResponse = {
  communities: {
    community: string;
    province: string;
    programs: CommunityTopProgram[];
  }[];
  definition: string;
};
const websitePrefix = "https://www.";
const emptyListing: Listing = {
  id: "",
  name: "",
  programTitle: "",
  activity: "",
  address: "",
  province: "",
  municipality: "",
  postalCode: "",
  phone: "",
  website: websitePrefix,
  schedule: "",
  age: "",
  price: "",
  availability: "Check organizer",
};

function ListingFields({
  item,
  onChange,
}: {
  item: Listing;
  onChange: (field: keyof Listing, value: string) => void;
}) {
  return (
    <>
      <label>
        Organization name
        <input
          required
          value={item.name}
          onChange={(e) => onChange("name", e.target.value)}
        />
      </label>
      <label>
        Program name
        <input
          required
          value={item.programTitle ?? ""}
          placeholder="e.g. U9 Recreational Basketball"
          onChange={(e) => onChange("programTitle", e.target.value)}
        />
      </label>
      <label>
        Activity — one per listing
        <input
          required
          value={item.activity}
          placeholder="e.g. Basketball"
          onChange={(e) => onChange("activity", e.target.value)}
        />
        <small>
          Enter one primary activity. Create another listing for a different
          activity.
        </small>
      </label>
      <div className="portalRow">
        <label>
          Schedule
          <input
            required
            value={item.schedule ?? ""}
            placeholder="e.g. Tuesdays · 8 weeks"
            onChange={(e) => onChange("schedule", e.target.value)}
          />
        </label>
        <label>
          Age group
          <input
            required
            value={item.age ?? ""}
            placeholder="e.g. Ages 8–10"
            onChange={(e) => onChange("age", e.target.value)}
          />
        </label>
      </div>
      <div className="portalRow">
        <label>
          Price
          <input
            required
            value={item.price ?? ""}
            placeholder="e.g. $200 or Free"
            onChange={(e) => onChange("price", e.target.value)}
          />
        </label>
        <label>
          Availability
          <select
            required
            value={item.availability ?? "Check organizer"}
            onChange={(e) => onChange("availability", e.target.value)}
          >
            <option>Open</option>
            <option>Limited</option>
            <option>Waitlist</option>
            <option>Closed</option>
            <option>Check organizer</option>
          </select>
        </label>
      </div>
      <label>
        Program location / street address
        <input
          required
          value={item.address}
          onChange={(e) => onChange("address", e.target.value)}
        />
      </label>
      <div className="portalRow">
        <label>
          Province or territory
          <input
            required
            value={item.province}
            onChange={(e) => onChange("province", e.target.value)}
          />
        </label>
        <label>
          City or municipality
          <input
            required
            value={item.municipality}
            onChange={(e) => onChange("municipality", e.target.value)}
          />
        </label>
      </div>
      <label>
        Postal code
        <input
          required
          autoComplete="postal-code"
          value={item.postalCode ?? ""}
          placeholder="A1A 1A1"
          pattern="[A-Za-z]\d[A-Za-z][ -]?\d[A-Za-z]\d"
          title="Enter a valid Canadian postal code, such as A1A 1A1"
          onChange={(e) => onChange("postalCode", e.target.value)}
        />
      </label>
      <label>
        Organization phone number
        <input
          required
          type="tel"
          autoComplete="tel"
          value={item.phone ?? ""}
          placeholder="(000) 000-0000"
          onChange={(e) => onChange("phone", e.target.value)}
        />
      </label>
      <label>
        Registration or program page
        <input
          required
          type="url"
          value={item.website || websitePrefix}
          placeholder="https://"
          onChange={(e) => onChange("website", e.target.value)}
        />
      </label>
    </>
  );
}

function validateRequiredField(event: Event) {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  if (!field.validity) return;
  const label =
    field
      .closest("label")
      ?.childNodes[0]?.textContent?.replace(/\s*\*\s*$/, "")
      .trim() || "this field";
  if (field.validity.valueMissing)
    field.setCustomValidity(
      `Please enter ${label.toLowerCase()}. This field is mandatory.`,
    );
  else if (field.validity.typeMismatch)
    field.setCustomValidity(`Please enter a valid ${label.toLowerCase()}.`);
  else if (field.validity.patternMismatch)
    field.setCustomValidity(
      field.title || `Please enter a valid ${label.toLowerCase()}.`,
    );
}

function clearValidationMessage(event: Event) {
  const field = event.target as HTMLInputElement | HTMLSelectElement;
  field.setCustomValidity?.("");
}

function CommunityGrowthChart({ data }: { data: CommunityGrowth }) {
  if (!data.available || !data.points.length)
    return (
      <article className="communityGrowthCard unavailable">
        <div className="communityGrowthTitle">
          <div>
            <span className="kicker">COMMUNITY</span>
            <h3>{data.community}</h3>
            <p>{data.province}</p>
          </div>
        </div>
        <div className="analyticsEmpty">
          Statistics Canada does not have a matching municipal estimate for this
          listing location.
        </div>
      </article>
    );
  const values = data.points.map((point) => point.newResidents);
  const minimum = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  const range = Math.max(1, maximum - minimum);
  const x = (index: number) => 42 + index * 82;
  const y = (value: number) => 145 - ((value - minimum) / range) * 105;
  const line = data.points
    .map(
      (point, index) =>
        `${index ? "L" : "M"} ${x(index)} ${y(point.newResidents)}`,
    )
    .join(" ");
  const total = values.reduce((sum, value) => sum + value, 0);
  return (
    <article className="communityGrowthCard">
      <div className="communityGrowthTitle">
        <div>
          <span className="kicker">ESTIMATED COMMUNITY GROWTH</span>
          <h3>{data.community}</h3>
          <p>
            {data.statisticalArea && data.statisticalArea !== data.community
              ? `${data.statisticalArea} · `
              : ""}
            {data.province}
          </p>
        </div>
        <div>
          <strong>
            {total >= 0 ? "+" : ""}
            {total.toLocaleString("en-CA")}
          </strong>
          <span>
            estimated net new residents
            <br />
            over five years
          </span>
        </div>
      </div>
      <div className="growthChartWrap">
        <svg
          className="growthChart"
          viewBox="0 0 420 205"
          role="img"
          aria-label={`Estimated net new residents in ${data.community} from 2021 to 2025`}
        >
          <defs>
            <linearGradient
              id={`area-${data.community.replace(/\W/g, "")}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0" stopColor="#1842c9" stopOpacity=".24" />
              <stop offset="1" stopColor="#1842c9" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1="30" x2="388" y1={y(0)} y2={y(0)} className="growthZero" />
          <path
            d={`${line} L ${x(4)} 158 L ${x(0)} 158 Z`}
            fill={`url(#area-${data.community.replace(/\W/g, "")})`}
          />
          <path d={line} className="growthLine" />
          {data.points.map((point, index) => (
            <g key={point.year}>
              <circle
                cx={x(index)}
                cy={y(point.newResidents)}
                r="5"
                className={
                  point.newResidents < 0
                    ? "growthPoint negative"
                    : "growthPoint"
                }
              />
              <text
                x={x(index)}
                y={Math.max(17, y(point.newResidents) - 12)}
                className="growthValue"
              >
                {point.newResidents >= 0 ? "+" : ""}
                {point.newResidents.toLocaleString("en-CA")}
              </text>
              <text x={x(index)} y="185" className="growthYear">
                {point.year}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="growthPopulation">
        <span>2025 estimated population</span>
        <strong>
          {data.points.at(-1)?.population.toLocaleString("en-CA")}
        </strong>
      </div>
    </article>
  );
}

export default function OrganizerDashboard() {
  const [items, setItems] = useState<Listing[]>([]);
  const [draft, setDraft] = useState<Listing>(emptyListing);
  const [adding, setAdding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState("");
  const [demand, setDemand] = useState<Demand[]>([]);
  const [growth, setGrowth] = useState<GrowthResponse | null>(null);
  const [communityTopPrograms, setCommunityTopPrograms] =
    useState<CommunityTopProgramsResponse | null>(null);
  const newListingRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    fetch("/api/organizer-portal", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          window.location.href = "/organizer/login";
          return [];
        }
        if (!response.ok) throw new Error("Your listings could not be loaded.");
        return response.json();
      })
      .then(setItems)
      .catch((error) => setLoadError(error instanceof Error ? error.message : "Your listings could not be loaded."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    fetch("/api/organizer-demand", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : []))
      .then(setDemand)
      .catch(() => setDemand([]));
  }, []);
  useEffect(() => {
    fetch("/api/organizer-community-growth", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then(setGrowth)
      .catch(() => setGrowth(null));
  }, []);
  useEffect(() => {
    fetch("/api/organizer-community-top-programs", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then(setCommunityTopPrograms)
      .catch(() => setCommunityTopPrograms(null));
  }, []);
  useEffect(() => {
    if (!adding) return;
    const frame = window.requestAnimationFrame(() => {
      newListingRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
      newListingRef.current
        ?.querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [adding]);
  useEffect(() => {
    if (
      !items.length ||
      !window.location.hash.startsWith("#organizer-listing-")
    )
      return;
    const id = window.location.hash.slice(1);
    const frame = window.requestAnimationFrame(() => {
      const element = document.getElementById(id);
      element?.classList.add("linkedOrganizerListing");
      element?.scrollIntoView({ behavior: "smooth", block: "start" });
      element
        ?.querySelector<HTMLInputElement>("input")
        ?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      document.getElementById(id)?.classList.remove("linkedOrganizerListing");
    };
  }, [items]);
  useEffect(() => {
    const portal = document.querySelector(".portalContent");
    if (!portal) return;
    portal.addEventListener("invalid", validateRequiredField, true);
    portal.addEventListener("input", clearValidationMessage, true);
    return () => {
      portal.removeEventListener("invalid", validateRequiredField, true);
      portal.removeEventListener("input", clearValidationMessage, true);
    };
  }, []);
  function update(id: string, field: keyof Listing, value: string) {
    setItems((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [field]: value } : item,
      ),
    );
  }
  async function save(item: Listing) {
    setBusy(item.id);
    setMessage("");
    const response = await fetch("/api/organizer-portal", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok)
      setItems((current) =>
        current.map((entry) => (entry.id === item.id ? result : entry)),
      );
    setMessage(
      response.ok
        ? "Your listing has been updated."
        : result.error || "The listing could not be updated.",
    );
    setBusy(null);
  }
  async function create() {
    setBusy("new");
    setMessage("");
    const response = await fetch("/api/organizer-portal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
    });
    const result = await response.json().catch(() => ({}));
    if (response.ok) {
      setItems((current) => [result, ...current]);
      setDraft(emptyListing);
      setAdding(false);
      setMessage("Your new listing is now live.");
    } else
      setMessage(
        result.error ||
          "The listing could not be added. Check the required fields.",
      );
    setBusy(null);
  }
  function cancelAdding() {
    setAdding(false);
    setDraft(emptyListing);
    setMessage("");
  }
  async function remove(item: Listing) {
    if (
      !window.confirm(
        `Delete ${item.name}? This will remove it from the public directory.`,
      )
    )
      return;
    setBusy(item.id);
    setMessage("");
    const response = await fetch("/api/organizer-portal", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id }),
    });
    if (response.ok) {
      setItems((current) => current.filter((entry) => entry.id !== item.id));
      setMessage("The listing has been deleted.");
    } else setMessage("The listing could not be deleted.");
    setBusy(null);
  }
  async function logout() {
    setBusy("logout");
    setMessage("");
    try {
      const response = await fetch("/api/organizer-auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      window.location.href = "/organizer/login";
    } catch {
      setMessage("Sign out failed. Please try again.");
      setBusy(null);
    }
  }
  const totals = demand.reduce(
    (summary, program) => ({
      appearances: summary.appearances + program.searchAppearances,
      details: summary.details + program.detailClicks,
      watches: summary.watches + program.watchlistAdds,
      registrations: summary.registrations + program.registrationClicks,
    }),
    { appearances: 0, details: 0, watches: 0, registrations: 0 },
  );
  const engagement = totals.appearances
    ? Math.round(
        ((totals.details + totals.watches + totals.registrations) /
          totals.appearances) *
          100,
      )
    : 0;
  return (
    <main className="portalPage organizerDashboard">
      <header className="nav shell">
        <Link className="brand" href="/">
          <span className="brandMark">L</span>Local<span>Play</span>
        </Link>
        <Link className="backLink" href="/">
          View public website ↗
        </Link>
        <button className="backLink" type="button" disabled={busy === "logout"} onClick={logout}>
          {busy === "logout" ? "Signing out…" : "Sign out"}
        </button>
      </header>
      <section className="portalContent">
        <div className="portalHeading organizerWelcome">
          <div>
            <span className="kicker">ORGANIZER PORTAL</span>
            <h1>Grow your local impact.</h1>
            <p>
              See what families are looking for, understand your communities and
              keep every listing ready to discover.
            </p>
          </div>
          <div className="organizerWelcomeActions">
            <button
              className="addListingButton"
              onClick={() => (adding ? cancelAdding() : setAdding(true))}
            >
              {adding ? "Cancel" : "+ Add a listing"}
            </button>
            <a className="postAdButton" href="#organizer-advertising">
              ★ Post an Ad
            </a>
          </div>
          <span className="welcomeOrb one" />
          <span className="welcomeOrb two" />
        </div>
        <section
          className="organizerKpis"
          aria-label="Program performance overview"
        >
          <article className="visibility">
            <span>◉</span>
            <div>
              <small>SEARCH VISIBILITY</small>
              <strong>{totals.appearances.toLocaleString("en-CA")}</strong>
              <p>times your programs appeared</p>
            </div>
          </article>
          <article className="interest">
            <span>↗</span>
            <div>
              <small>DETAIL INTEREST</small>
              <strong>{totals.details.toLocaleString("en-CA")}</strong>
              <p>program detail visits</p>
            </div>
          </article>
          <article className="saves">
            <span>★</span>
            <div>
              <small>WATCHLIST SAVES</small>
              <strong>{totals.watches.toLocaleString("en-CA")}</strong>
              <p>future participants interested</p>
            </div>
          </article>
          <article className="action">
            <span>✓</span>
            <div>
              <small>REGISTRATION INTENT</small>
              <strong>{totals.registrations.toLocaleString("en-CA")}</strong>
              <p>clicks toward registration</p>
            </div>
          </article>
        </section>
        <section className="analyticsPanel organizerDemand">
          <div className="analyticsPanelHead">
            <div>
              <span className="kicker">PROGRAM DEMAND</span>
              <h2>Your program analytics</h2>
              <p>{engagement}% total engagement per search appearance</p>
            </div>
            <small>{demand.length} programs</small>
          </div>
          {demand.length ? (
            <div className="demandTableWrap">
              <table className="demandTable organizerDemandTable">
                <thead>
                  <tr>
                    <th>Program</th>
                    <th>Search appearances</th>
                    <th>Detail clicks</th>
                    <th>Watchlist additions</th>
                    <th>Registration clicks</th>
                  </tr>
                </thead>
                <tbody>
                  {demand.map((program) => (
                    <tr key={program.id}>
                      <td>
                        <Link
                          className="programListingLink"
                          href={
                            program.listingId
                              ? `/organizer/dashboard#organizer-listing-${program.listingId}`
                              : "/organizer/dashboard#listings"
                          }
                        >
                          <strong>{program.title}</strong>
                          <small>{program.org}</small>
                          <em>View listing ↗</em>
                        </Link>
                      </td>
                      <td>
                        <b className="metricPill blue">
                          {program.searchAppearances}
                        </b>
                      </td>
                      <td>
                        <b className="metricPill purple">
                          {program.detailClicks}
                        </b>
                      </td>
                      <td>
                        <b className="metricPill yellow">
                          {program.watchlistAdds}
                        </b>
                      </td>
                      <td>
                        <b className="metricPill green">
                          {program.registrationClicks}
                        </b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="analyticsEmpty">
              Demand data will appear when visitors find or interact with your
              programs.
            </div>
          )}
        </section>
        {communityTopPrograms &&
          communityTopPrograms.communities.length > 0 && (
            <section className="communityLeadersSection">
              <div className="communityGrowthHead">
                <div>
                  <span className="kicker">COMMUNITY BENCHMARK</span>
                  <h2>Top five programs in your communities</h2>
                  <p>
                    See which local programs are receiving the most attention
                    from LocalPlay visitors.
                  </p>
                </div>
                <small>Live LocalPlay activity</small>
              </div>
              <div className="communityLeadersGrid">
                {communityTopPrograms.communities.map((location) => (
                  <article
                    className="communityLeadersCard"
                    key={`${location.community}-${location.province}`}
                  >
                    <div className="communityLeadersTitle">
                      <div>
                        <span>TOP PROGRAMS</span>
                        <h3>{location.community}</h3>
                        <p>{location.province}</p>
                      </div>
                      <b>{location.programs.length}</b>
                    </div>
                    {location.programs.length ? (
                      <ol className="communityLeaderList">
                        {location.programs.map((program, index) => (
                          <li key={program.id}>
                            <b>{index + 1}</b>
                            <div>
                              <Link
                                href={`/?program=${encodeURIComponent(program.id)}#listing-${program.id}`}
                              >
                                {program.title}
                              </Link>
                              <span>{program.org}</span>
                            </div>
                            <strong>
                              {program.totalActivity.toLocaleString("en-CA")}
                              <small>total activity</small>
                            </strong>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <div className="analyticsEmpty">
                        Community activity will appear as visitors discover
                        local programs.
                      </div>
                    )}
                  </article>
                ))}
              </div>
              <p className="communityGrowthSource">
                {communityTopPrograms.definition}
              </p>
            </section>
          )}
        <div id="organizer-advertising" className="organizerAdvertisingAnchor">
          <AdvertisementManager />
        </div>
        {growth && growth.communities.length > 0 && (
          <section className="communityGrowthSection">
            <div className="communityGrowthHead">
              <div>
                <span className="kicker">YOUR LOCAL MARKET</span>
                <h2>Estimated new residents in your communities</h2>
                <p>
                  Estimated annual net population growth for each community
                  represented by your listing addresses.
                </p>
              </div>
              <small>2021–2025 estimates</small>
            </div>
            <div className="communityGrowthGrid">
              {growth.communities.map((community) => (
                <CommunityGrowthChart
                  key={`${community.community}-${community.province}`}
                  data={community}
                />
              ))}
            </div>
            <p className="communityGrowthSource">
              {growth.definition} Source:{" "}
              <a href={growth.sourceUrl} target="_blank" rel="noreferrer">
                {growth.source} ↗
              </a>
            </p>
          </section>
        )}
        {adding && (
          <form
            ref={newListingRef}
            className="portalEditor portalNew"
            onSubmit={(event) => {
              event.preventDefault();
              create();
            }}
          >
            <h2>Add a listing</h2>
            <ListingFields
              item={draft}
              onChange={(field, value) =>
                setDraft((current) => ({ ...current, [field]: value }))
              }
            />
            <div className="portalActions portalNewActions">
              <button
                className="cancelListingButton"
                type="button"
                disabled={busy === "new"}
                onClick={cancelAdding}
              >
                Cancel
              </button>
              <button type="submit" disabled={busy === "new"}>
                {busy === "new" ? "Adding…" : "Publish listing"}
              </button>
            </div>
          </form>
        )}
        <span id="listings" className="portalAnchor" />
        {loadError ? (
          <div className="adminEmpty" role="alert">{loadError} <button type="button" onClick={() => window.location.reload()}>Try again</button></div>
        ) : loading ? (
          <div className="adminEmpty" role="status">Loading…</div>
        ) : items.length === 0 ? (
          <div className="adminEmpty">
            You have no listings yet. Use “Add a listing” to publish one.
          </div>
        ) : (
          items.map((item) => (
            <form
              id={`organizer-listing-${item.id}`}
              className="portalEditor"
              key={item.id}
              onSubmit={(event) => {
                event.preventDefault();
                save(item);
              }}
            >
              <div className="listingEditorTitle">
                <span>LIVE LISTING</span>
                <h2>{item.name}</h2>
                <p>{item.programTitle}</p>
              </div>
              <ListingFields
                item={item}
                onChange={(field, value) => update(item.id, field, value)}
              />
              <div className="portalActions">
                <button
                  className="deleteListingButton"
                  type="button"
                  disabled={busy === item.id}
                  onClick={() => remove(item)}
                >
                  Delete listing
                </button>
                <button type="submit" disabled={busy === item.id}>
                  {busy === item.id ? "Saving…" : "Save changes"}
                </button>
              </div>
            </form>
          ))
        )}
        {message && (
          <p
            role="status"
            aria-live="polite"
            className={
              message.includes("could not") ? "formError" : "formSuccess"
            }
          >
            {message}
          </p>
        )}
      </section>
    </main>
  );
}
