import type { Metadata } from "next";
import HeroMessages from "../components/HeroMessages";
import DiscoveryExperience from "../components/DiscoveryExperience";
import AdBanner from "../components/AdBanner";
import VisitorSearchForm from "../components/VisitorSearchForm";
import SiteHeader from "../components/SiteHeader";
import ReturningVisitorPanel from "../components/ReturningVisitorPanel";
import bundledProgramInterest from "../../data/program-interest.json";
import { Suspense } from "react";
import { getCatalogAggregates, getProgramById } from "../lib/programCatalog";

const activities = [
  { icon: "🥋", name: "Martial arts", detail: "Karate, taekwondo, judo & more", colour: "coral" },
  { icon: "🤸", name: "Gymnastics", detail: "Recreational & competitive", colour: "purple" },
  { icon: "💪", name: "Fitness", detail: "Classes, studios & community programs", colour: "yellow" },
  { icon: "⚽", name: "Team sports", detail: "Soccer, basketball, hockey & more", colour: "blue" },
  { icon: "🏊", name: "Swimming", detail: "Lessons, clubs & open swim", colour: "aqua" },
  { icon: "🎨", name: "More activities", detail: "Dance, camps, recreation & more", colour: "green" },
];

const provinceCodes: Record<string, string> = {
  Alberta: "AB", "British Columbia": "BC", Manitoba: "MB", "New Brunswick": "NB",
  "Newfoundland and Labrador": "NL", "Northwest Territories": "NT", "Nova Scotia": "NS",
  Nunavut: "NU", Ontario: "ON", "Prince Edward Island": "PE", Quebec: "QC",
  Saskatchewan: "SK", Yukon: "YT",
};
// Search links such as /?activity=Gymnastics count as the home page.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Home() {
  const aggregates = getCatalogAggregates();
  const popularPrograms = Object.values(bundledProgramInterest.searches)
    .filter(({ program, count }) => program.title && program.org && count > 0)
    .sort((left, right) => right.count - left.count || left.program.title.localeCompare(right.program.title, "en-CA"))
    .slice(0, 10)
    .map((entry) => ({ ...entry, province: getProgramById(entry.program.id)?.province || "" }));

  return (<main>
      <SiteHeader />

      <section className="hero" id="search">
        <div className="heroBlob one" />
        <div className="heroBlob two" />
        <div className="shell heroInner">
          <HeroMessages />
          <div className="searchPrompt">
            <span>START YOUR SEARCH</span>
            <strong>What would you like to explore nearby?</strong>
          </div>
          <Suspense
            fallback={
              <form className="searchBox" action="/#discovery" method="get">
                <label><span>What</span><input name="activity" aria-label="Activity" placeholder="Try gymnastics, fitness…" /></label>
                <div className="divider" />
                <label><span>Where</span><input name="location" aria-label="Location" placeholder="City, metro, town or municipality" /></label>
                <button type="submit">Find activities <b>→</b></button>
              </form>
            }
          >
            <VisitorSearchForm />
          </Suspense>
          {/* <form className="searchBox" action="/#discovery" method="get">
            <label>
              <span>What</span>
              <input
                name="activity"
                aria-label="Activity"
                placeholder="Try gymnastics, fitness…"
              />
            </label>
            <div className="divider" />
            <label>
              <span>Where</span>
              <input
                name="location"
                aria-label="Location"
                placeholder="City, metro, town or municipality"
              />
            </label>
            <button type="submit">
              Find activities <b>→</b>
            </button>
          </form> */}
        </div>
      </section>

      <AdBanner slot="home-after-hero" />

      <ReturningVisitorPanel />

      {popularPrograms.length > 0 && (
        <section className="popularPrograms section shell" aria-labelledby="popular-programs-title">
          <div className="sectionHead popularProgramsHead">
            <div>
              <span className="kicker">SEARCH RESULT SNAPSHOT</span>
              <h2 id="popular-programs-title">Frequently surfaced programs</h2>
              <p>See which programs have appeared most often in recorded LocalPlay search results.</p>
            </div>
            <div className="popularProgramsLive" aria-label="Search result appearance snapshot">
              <span aria-hidden="true" /> Catalog snapshot
            </div>
          </div>
          <div className="popularProgramTableWrap">
            <table className="popularProgramTable">
              <thead>
                <tr>
                  <th scope="col">Rank</th>
                  <th scope="col">Program</th>
                  <th scope="col">Location</th>
                  <th scope="col">Status</th>
                  <th scope="col">Discovery points</th>
                  <th scope="col"><span className="srOnly">Program link</span></th>
                </tr>
              </thead>
              <tbody>
                {popularPrograms.map(({ program, count, province }, index) => (
                  <tr className={`popularProgramRow popularProgramRowRank${Math.min(index + 1, 4)}`} key={program.id}>
                    <td>
                      <span className="popularProgramRank">
                        {index === 0 ? "🏆" : index === 1 ? "🥈" : index === 2 ? "🥉" : `#${index + 1}`}
                      </span>
                    </td>
                    <th scope="row">
                      <a href={program.url} target="_blank" rel="noreferrer">{program.title}</a>
                      <small>{program.org}</small>
                    </th>
                    <td>
                      <span className="popularProgramPlace">{program.place || "Location varies"}</span>
                      {province && <span className="popularProgramProvince">{provinceCodes[province] || province}</span>}
                    </td>
                    <td>
                      <span className="popularProgramStatus">
                        {index === 0 ? "Most surfaced" : index < 3 ? "Frequently surfaced" : "Recorded"}
                      </span>
                    </td>
                    <td>
                      <div className="popularProgramScore">
                        <strong>{count.toLocaleString("en-CA")}</strong>
                        <span className="popularProgramMeter" aria-hidden="true">
                          <i style={{ width: `${Math.max(12, Math.round((count / popularPrograms[0].count) * 100))}%` }} />
                        </span>
                      </div>
                    </td>
                    <td>
                      <a className="popularProgramCta" href={program.url} target="_blank" rel="noreferrer">
                        View <b aria-hidden="true">↗</b>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="popularProgramsNote">Discovery points count recorded search-result appearances. They do not represent clicks, registrations, endorsements or a real-time ranking.</p>
        </section>
      )}

      <Suspense
        fallback={<div className="adminEmpty shell">Loading LocalPlay…</div>}
      >
        <DiscoveryExperience aggregates={aggregates} />
      </Suspense>

      <section className="section shell" id="explore">
        <div className="sectionHead">
          <div>
            <span className="kicker">EXPLORE YOUR INTERESTS</span>
            <h2>There&apos;s something for everyone.</h2>
          </div>
        </div>
        <div className="activityGrid">
          {activities.map((a) => (
            <a
              className={`activity ${a.colour}`}
              href={`/?activity=${encodeURIComponent(a.name)}#discovery`}
              key={a.name}
            >
              <span className="activityIcon">{a.icon}</span>
              <h3>{a.name}</h3>
              <p>{a.detail}</p>
              <b>Explore →</b>
            </a>
          ))}
        </div>
      </section>

      <AdBanner slot="home-after-categories" />

      <section className="how shell" id="how">
        <span className="kicker">SIMPLE FROM THE START</span>
        <h2>Find your next activity in three steps.</h2>
        <div className="steps">
          <div>
            <b>01</b>
            <h3>Search your way</h3>
            <p>Choose an activity, age group, location, schedule or price.</p>
          </div>
          <div>
            <b>02</b>
            <h3>Compare programs</h3>
            <p>
              Review schedules, prices, ages and locations gathered from
              organizers in one place.
            </p>
          </div>
          <div>
            <b>03</b>
            <h3>Join the fun</h3>
            <p>
              Confirm the latest details and register directly with the
              organizer.
            </p>
          </div>
        </div>
      </section>

      <AdBanner slot="home-before-organizers" />

      <section className="organizer shell" id="organizers">
        <div>
          <span className="kicker light">FOR LOCAL ORGANIZERS</span>
          <h2>Help your community find you.</h2>
          <p>
            Share your programs, schedules and pricing with families and adults
            actively looking for something to do.
          </p>
          <div className="organizerActions">
            <a className="organizerCta" href="/list-your-program">
              <small>New organizers</small>
              List your programs →
            </a>
            <a className="organizerCta organizerCtaSecondary" href="/organizer/login">
              <small>Existing organizers</small>
              Manage existing listings →
            </a>
          </div>
        </div>
        <div className="rings">
          <span>🏅</span>
        </div>
      </section>

      <footer>
        <div className="shell footerInner">
          <a className="brand inverse" href="/">
            <span className="brandMark">L</span>Local<span>Play</span>
          </a>
          <p>Local activities. Stronger communities.</p>
          <a href="/about">About us</a>
          <a href="/faq">FAQ</a>
          <a href="/contact">Contact us</a>
          <a href="/privacy">Privacy</a>
          <small>© 2026 LocalPlay Canada</small>
        </div>
      </footer>
    </main>
  );
}
