import type { Metadata } from "next";
import SubmissionForm from "./submission-form";
import styles from "./submission.module.css";
import SiteHeader from "../../components/SiteHeader";

export const metadata: Metadata = { title: "List your program", description: "Submit a local activity program for LocalPlay review.", alternates: { canonical: "/list-your-program" } };

export default function ListYourProgram() {
  return <main className={styles.page}>
    <SiteHeader />

    <section className={`${styles.intro} shell`}>
      <div className={styles.introCopy}>
        <span className="kicker">FOR LOCAL ORGANIZERS</span>
        <h1>List one program in a few clear steps.</h1>
        <p>Choose how to add your program, then share the contact, program and location details needed for review.</p>
      </div>
      <div className={styles.discoveryNote}>
        <span aria-hidden="true">i</span>
        <div><h2>Already found on LocalPlay?</h2><p>LocalPlay may independently display program facts found on public websites, with source and verification details. You do not need to use this form unless you want to submit or correct a program.</p></div>
      </div>
    </section>

    <section className={`${styles.flow} shell`} aria-label="Program submission">
      <SubmissionForm />
      <aside className={styles.help}>
        <h2>What you’ll need</h2>
        <ul><li>Organization and contact details</li><li>One program’s activity and details, or its webpage</li><li>The program’s service location</li></ul>
        <p><strong>Website import:</strong> LocalPlay prepares a structured draft from the public page for review. It does not publish automatically.</p>
      </aside>
    </section>
  </main>;
}
