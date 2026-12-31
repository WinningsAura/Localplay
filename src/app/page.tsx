import type { Metadata } from "next";
import InstallApp from "../components/InstallApp";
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

const quickPicks = [
  { icon: "🏊", name: "Swimming" },
  { icon: "⚽", name: "Soccer" },
  { icon: "💃", name: "Dance" },
  { icon: "⛸️", name: "Skating" },
  { icon: "🏒", name: "Hockey" },
  { icon: "🎨", name: "Art" },
  { icon: "🧘", name: "Yoga" },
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
    // One program per organizer, so a single pool does not fill the section.
    .filter(({ program }, index, all) => all.findIndex((other) => other.program.org === program.org) === index)
    .slice(0, 6)
    .map((entry) => {
      const current = getProgramById(entry.program.id);
      return { ...entry, province: current?.province || "", emoji: current?.emoji || "⭐" };
    });

  return (<main>
      <SiteHeader />

      <section className="hero" id="search">
        <div className="heroArt" aria-hidden="true">
          <i className="heroSun" />
          {["⚽", "🏊", "🎨", "🥋", "🏒", "💃"].map((icon, index) => <span className={`sticker sticker${index + 1}`} key={icon}>{icon}</span>)}
          <svg className="heroHills" viewBox="0 0 1440 150" preserveAspectRatio="none">
            <path d="M0 90C220 20 420 30 680 82s520 50 760-22v90H0z" fill="#8fdc8b" />
            <path d="M0 122c260-60 500-46 760-12s470 24 680-26v66H0z" fill="#3fb878" />
          </svg>
        </div>
        <div className="shell heroInner">
          <HeroMessages />
          <div className="searchPrompt">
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
          <nav className="quickPicks" aria-label="Popular activities">
            {quickPicks.map(({ icon, name }) => (
              <a href={`/?activity=${encodeURIComponent(name)}#discovery`} key={name}><span aria-hidden="true">{icon}</span>{name}</a>
            ))}
          </nav>
        </div>
      </section>

      <AdBanner slot="home-after-hero" />

      <ReturningVisitorPanel />

      <section className="section shell" id="explore">
        <div className="sectionHead">
          <div>
            <span className="kicker">SOMETHING FOR EVERYONE</span>
            <h2>Pick something fun.</h2>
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
              <b>Let&apos;s go →</b>
            </a>
          ))}
        </div>
      </section>

      {popularPrograms.length > 0 && (
        <section className="popularPrograms section shell" aria-labelledby="popular-programs-title">
          <div className="sectionHead">
            <div>
              <span className="kicker">OFTEN IN SEARCHES</span>
              <h2 id="popular-programs-title">Programs that keep popping up</h2>
            </div>
          </div>
          <div className="popularGrid">
            {popularPrograms.map(({ program, count, province, emoji }) => (
              <a className="popularCard" href={program.url} target="_blank" rel="noreferrer" key={program.id}>
                <span className="popularEmoji" aria-hidden="true">{emoji}</span>
                <span>
                  <strong>{program.title}</strong>
                  <span>{program.org}</span>
                  <span>{program.place || "Location varies"}{province && `, ${provinceCodes[province] || province}`}</span>
                  <b>In {count.toLocaleString("en-CA")} search results ↗</b>
                </span>
              </a>
            ))}
          </div>
          <p className="popularNote">These programs have appeared most often in LocalPlay search results. It is not a rating or a count of registrations.</p>
        </section>
      )}

      <Suspense
        fallback={<div className="adminEmpty shell">Loading LocalPlay…</div>}
      >
        <DiscoveryExperience aggregates={aggregates} />
      </Suspense>

      <AdBanner slot="home-after-categories" />

      <section className="how shell" id="how">
        <span className="kicker">SIMPLE FROM THE START</span>
        <h2>Find your next activity in three steps.</h2>
        <div className="steps">
          <div>
            <b aria-hidden="true">🔎</b>
            <h3>Search your way</h3>
            <p>Choose an activity, age group, location, schedule or price.</p>
          </div>
          <div>
            <b aria-hidden="true">👀</b>
            <h3>Compare programs</h3>
            <p>
              Review schedules, prices, ages and locations gathered from
              organizers in one place.
            </p>
          </div>
          <div>
            <b aria-hidden="true">🎉</b>
            <h3>Join the fun</h3>
            <p>
              Confirm the latest details and register directly with the
              organizer.
            </p>
          </div>
        </div>
      </section>

      <AdBanner slot="home-before-organizers" />

      <InstallApp />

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
