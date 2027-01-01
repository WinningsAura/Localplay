import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "../../components/SiteHeader";

export const metadata: Metadata = { title: "Privacy notice", description: "How LocalPlay handles browser storage, analytics, and account information.", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <main>
      <SiteHeader />
      <article className="legalPage shell">
      <span className="kicker">PRIVACY</span>
      <h1>Privacy notice</h1>
      <p>Last updated January 1, 2027</p>
      <h2>Outbound-link analytics</h2>
      <p>When you select an organizer, program, registration, or advertisement link, LocalPlay counts that outbound click. We use these aggregate counts to understand which listings are useful and to report interest to organizers.</p>
      <p>The outbound-click counter stores the destination URL and domain, link category, LocalPlay listing or advertisement identifier, label, total click count, and the first and most recent click times. It does not intentionally store an IP address, name, email address, account identifier, device identifier, or cookie identifier, and it does not monitor what you do after you leave LocalPlay.</p>
      <h2>Search analytics</h2>
      <p>When you search, LocalPlay may record the activity, place, and age group you entered, the time, whether you typed the search or opened a link, whether the visit looks automated, and the general area you searched from, so we can see where programs are needed. The area is the approximate city of your internet connection, or your town if you choose <strong>Use my current location</strong>. If you are in Quebec, we do not estimate your city, and record your town only if you choose to share it. We do not store your IP address, street address, or coordinates with a search. Search records are deleted after 12 months.</p>
      <h2>Visitor counts</h2>
      <p>We use Vercel Web Analytics to count visits. It records the page you opened, the site that sent you here, your approximate location, and your type of browser and device. It does not use cookies. We remove your search terms from the page address before it is sent, and we do not count admin or organizer pages. This counter stays off if your internet connection appears to be in Quebec.</p>
      <h2>Services that help run LocalPlay</h2>
      <p>To find a place on the map, LocalPlay sends the place you type, or your coordinates if you choose <strong>Use my current location</strong>, to the OpenStreetMap search service. The site is hosted by Vercel, which handles your IP address to deliver pages and estimate your approximate city. Saved records are kept in a hosted database, and emails you ask for are sent through Resend. These providers may process information outside Canada.</p>
      <h2>Recent activity in this browser</h2>
      <p>To help returning visitors continue exploring, LocalPlay can keep up to five submitted searches and eight recently opened programs in this browser for 30 days. This recent activity is not sent to LocalPlay, synchronized to an account, or used to store coordinates, email addresses, phone numbers, authentication details, or administrator data.</p>
      <p>You can remove this history at any time with the <strong>Clear recent activity</strong> button on the home page. Clearing LocalPlay site data in your browser also removes it. If browser storage is blocked or unavailable, the feature quietly remains off.</p>
      <h2>Other LocalPlay features</h2>
      <p>Watchlists can also be stored in your browser. When you open such a list, its programs are sent to LocalPlay to show their latest details, and are not kept. If you choose email notifications or an organizer account, LocalPlay processes the information you provide to operate those separate services. For email notifications, we keep your email address, your saved programs, and their last known details, and the date you confirmed. We compare them with our listings and with the public booking pages of those programs through the day, and never send a booking site your email address. We email you about changes and send a weekly summary. Removing a program stops updates about it. Unsubscribing from all deletes the whole record. A cookie lasting up to one year recognizes each browser where you confirmed your email.</p>
      <p>To measure interest in programs, LocalPlay sets a random identifier in a cookie for up to one year and may keep a copy of your watchlist under it. If you subscribe to email notifications, the identifier is linked to your subscription. We do not set this identifier or keep this copy if your internet connection appears to be in Quebec.</p>
      <h2>Your choices</h2>
      <p>You can use organizer websites directly instead of following a LocalPlay link. You may clear LocalPlay browser storage and cookies using your browser controls, or clear recent search and program activity from the home page without affecting your watchlist.</p>
      <h2>Contact our Privacy Officer</h2>
      <p>LocalPlay&rsquo;s Privacy Officer is responsible for how we handle personal information. Use the <Link href="/contact?topic=privacy">contact page</Link> to ask a question, make a complaint, or ask to see, correct, or delete your information. We keep the name, email address, and message you send so we can answer you, and you can ask us to delete them. If you are not satisfied with our answer, you can contact the Office of the Privacy Commissioner of Canada.</p>
      <p><Link href="/">Return to LocalPlay</Link></p>
      </article>
    </main>
  );
}
