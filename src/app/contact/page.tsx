import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import SiteHeader from "../../components/SiteHeader";
import ContactForm from "./contact-form";
import styles from "./contact.module.css";

export const metadata: Metadata = { title: "Contact us", description: "Ask LocalPlay a question, correct a listing or make a privacy request.", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return <main>
    <SiteHeader />
    <article className="legalPage shell">
      <span className="kicker">CONTACT</span>
      <h1>Contact us</h1>
      <p>Ask a question, tell us about a listing that needs fixing, or make a privacy request. You may find a quick answer in our <Link href="/faq">frequently asked questions</Link>. For program times, fees and registration, please contact the organizer shown on the listing.</p>
      <Suspense><ContactForm /></Suspense>
      <p className={styles.note}>We use your name and email only to answer you. Privacy requests go to LocalPlay&rsquo;s Privacy Officer. See our <Link href="/privacy">privacy notice</Link>.</p>
    </article>
  </main>;
}
