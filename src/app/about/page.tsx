import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";

export const metadata: Metadata = { title: "About us", description: "LocalPlay helps people in Canada find and compare local activities, classes and community programs.", alternates: { canonical: "/about" } };

export default function AboutPage() {
  return <main>
    <SiteHeader />
    <article className="legalPage shell">
      <span className="kicker">ABOUT US</span>
      <h1>Local activities. Stronger communities.</h1>
      <p>LocalPlay helps you find something to do close to home. You can search for sports, arts, fitness and community programs, then compare schedules, ages, prices and locations in one place.</p>
      <h2>Why LocalPlay exists</h2>
      <p>Local programs are spread across town booking sites, club pages and community centres, and each one shows its information differently. That makes them hard to find, especially when you are new to a town. LocalPlay brings the details together so you can spend less time searching and more time taking part.</p>
      <h2>Who it is for</h2>
      <p>LocalPlay is for families, adults and newcomers looking for an activity, and for the organizers who run them. We are a Canadian site. Most of our listings are in Ontario, and we are adding more places.</p>
      <h2>How listings work</h2>
      <p>We gather program details from public websites and from organizers who send them to us. Each listing links to an official page, where you confirm the details and register directly with the organizer. LocalPlay does not run the programs, take registrations or handle program fees, and a listing is not a recommendation.</p>
      <h2>Your privacy</h2>
      <p>You can search and save programs without an account. Our <Link href="/privacy">privacy notice</Link> explains what we record and the choices you have.</p>
      <h2>Get involved</h2>
      <p>If you run a program, you can <Link href="/list-your-program">list it on LocalPlay</Link>. If you spot a mistake or have an idea, <Link href="/contact">contact us</Link>. You may also find your answer in our <Link href="/faq">frequently asked questions</Link>.</p>
    </article>
  </main>;
}
