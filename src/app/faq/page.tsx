import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import SiteHeader from "../../components/SiteHeader";
import styles from "./faq.module.css";

export const metadata: Metadata = { title: "Frequently asked questions", description: "Answers about finding activities, saving programs, email alerts, listing a program and privacy on LocalPlay.", alternates: { canonical: "/faq" } };

const sections: { title: string; questions: { question: string; answer: ReactNode }[] }[] = [
  {
    title: "Finding activities",
    questions: [
      { question: "What is LocalPlay?", answer: <p>LocalPlay helps you find local sports, arts, fitness and community programs in Canada, and compare their schedules, ages, prices and locations in one place. <Link href="/about">Read more about us</Link>.</p> },
      { question: "Does it cost anything to use?", answer: <p>No. Searching, comparing, saving programs and getting email alerts are free. Any program fee is set by the organizer and paid to them, not to LocalPlay.</p> },
      { question: "Can I register for a program on LocalPlay?", answer: <p>No. Use the link on the listing to go to the organizer&rsquo;s official page, and register there.</p> },
      { question: "Which places do you cover?", answer: <p>You can search anywhere in Canada, but most of our listings are in Ontario. Some towns have many programs and others have only a few so far.</p> },
      { question: "Is there a LocalPlay app?", answer: <p>You can add this website to your phone and open it like an app. On an iPhone or iPad, tap your browser&rsquo;s <strong>Share</strong> button, then <strong>Add to Home Screen</strong>. On Android, open the browser menu and tap <strong>Add to Home screen</strong> or <strong>Install app</strong>. It is free. On an iPhone, programs you saved in the browser may not appear in the added version, so save them again there.</p> },
      { question: "What if nothing appears for my town?", answer: <p>We show places nearby, such as clubs, arenas and studios, and check some of their websites for programs. We have not reviewed those results, so confirm them with the place. You can also try a broader activity or a nearby town. If you know a program we are missing, <Link href="/contact">tell us</Link>.</p> },
    ],
  },
  {
    title: "Listings",
    questions: [
      { question: "Where does the information come from?", answer: <p>From public websites, such as town booking pages and organizers&rsquo; own sites, and from organizers who send us their programs. Suggested places nearby come from OpenStreetMap. A listing does not mean the organizer works with LocalPlay or that we recommend the program.</p> },
      { question: "How current are the listings?", answer: <p>Each program shows the date it was last checked, when we have one. Times, prices and spaces can change after that, so confirm on the official page before you register or travel.</p> },
      { question: "Something is wrong. How do I get it fixed?", answer: <p>Use the <Link href="/contact">contact page</Link>, choose <strong>Correct or remove a listing</strong>, and tell us the program and what needs to change.</p> },
    ],
  },
  {
    title: "Saved programs and email alerts",
    questions: [
      { question: "How do I save a program?", answer: <p>Save it from the search results, then find it under <Link href="/watchlist">Saved</Link>. You do not need an account. Saved programs stay in the browser you used, unless you turn on email alerts.</p> },
      { question: "How do email alerts work?", answer: <p>Enter your email on the <Link href="/watchlist">Saved</Link> page and click the link we send you within 30 minutes. We then compare your saved programs with our listings once a day and email you only when something changes. An alert can arrive only after our listing is updated, so do not rely on it for deadlines.</p> },
      { question: "I did not get the confirmation email. What should I do?", answer: <p>Check your spam folder and that your address is spelled correctly, then try again. If it still does not arrive, <Link href="/contact">contact us</Link>.</p> },
      { question: "How do I stop the emails?", answer: <p>Click <strong>Unsubscribe</strong> in any alert, or use the button on the <Link href="/watchlist">Saved</Link> page in the browser where you confirmed your email.</p> },
    ],
  },
  {
    title: "For organizers",
    questions: [
      { question: "How do I add my program?", answer: <p>Fill in the <Link href="/list-your-program">program form</Link>. We review each submission before it appears. There is currently no charge.</p> },
      { question: "My program is already here, but I did not add it. Why?", answer: <p>We list facts that are already on public websites so people can find programs. You can ask us to correct or remove your listing through the <Link href="/contact">contact page</Link>.</p> },
      { question: "How do I update my listing?", answer: <p>Go to <Link href="/organizer/login">Manage existing listings</Link> and sign in with the email connected to your approved listing. We email you a six-digit code, so there is no password. If your listing is not connected to your email, <Link href="/contact">contact us</Link>.</p> },
    ],
  },
  {
    title: "Privacy",
    questions: [
      { question: "Do you track my location?", answer: <p>We use your exact position only if you choose <strong>Use my current location</strong>. Otherwise, we record an approximate city from your internet connection with your search. We do not estimate a city if your connection appears to be in Quebec.</p> },
      { question: "How do I see or delete my information?", answer: <p>Send a <Link href="/contact?topic=privacy">privacy request</Link>. Our <Link href="/privacy">privacy notice</Link> explains what we keep and for how long.</p> },
    ],
  },
];

export default function FaqPage() {
  return <main>
    <SiteHeader />
    <article className="legalPage shell">
      <span className="kicker">HELP</span>
      <h1>Frequently asked questions</h1>
      {sections.map((section) => <section className={styles.section} key={section.title}>
        <h2>{section.title}</h2>
        {section.questions.map(({ question, answer }) => <details className={styles.item} key={question}>
          <summary>{question}</summary>
          {answer}
        </details>)}
      </section>)}
      <p>Still need help? <Link href="/contact">Contact us</Link>.</p>
    </article>
  </main>;
}
