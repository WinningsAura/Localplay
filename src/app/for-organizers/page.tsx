import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";

export const metadata: Metadata = { title: "For organizers", description: "List new programs or manage existing LocalPlay listings.", alternates: { canonical: "/for-organizers" } };

export default function ForOrganizersPage() {
  return (
    <main className="organizerLanding">
      <SiteHeader />

      <section className="organizerLandingHero shell">
        <span className="kicker">FOR LOCAL ORGANIZERS</span>
        <h1>Bring your programs to LocalPlay.</h1>
        <p>Choose the option that matches where you are in your LocalPlay journey.</p>

        <div className="organizerPathGrid">
          <article>
            <span className="pathLabel">NEW ORGANIZERS</span>
            <h2>List your programs</h2>
            <p>Submit your organization, activities, schedules and registration details for review.</p>
            <Link className="organizerPathButton" href="/list-your-program">Get started →</Link>
          </article>
          <article>
            <span className="pathLabel">EXISTING ORGANIZERS</span>
            <h2>Manage existing listings</h2>
            <p>Sign in to update your published organization and program information.</p>
            <Link className="organizerPathButton secondary" href="/organizer/login">Manage listings →</Link>
          </article>
        </div>
      </section>
    </main>
  );
}
