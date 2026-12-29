"use client";

import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { contactTopics } from "../../lib/contactTopics";
import styles from "./contact.module.css";

export default function ContactForm() {
  const privacy = useSearchParams().get("topic") === "privacy";
  const [status, setStatus] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setStatus("sending");
    setError("");
    try {
      const response = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Your message could not be sent. Please try again later.");
      setStatus("done");
    } catch (reason) {
      setStatus("idle");
      setError(reason instanceof Error ? reason.message : "Your message could not be sent. Please try again later.");
    }
  }

  if (status === "done") return <div className={styles.sent} role="status"><h2>Message sent</h2><p>Thank you. We will reply to the email address you gave.</p></div>;

  return <form className={styles.form} onSubmit={submit}>
    <label><span>Topic</span><select name="topic" defaultValue={privacy ? "Privacy request" : contactTopics[0]}>{contactTopics.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
    <label><span>Your name</span><input name="name" autoComplete="name" maxLength={150} required /></label>
    <label><span>Email</span><input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
    <label><span>Message</span><textarea name="message" rows={7} maxLength={4000} required /></label>
    <label className={styles.trap} aria-hidden="true"><span>Website</span><input name="website" tabIndex={-1} autoComplete="off" /></label>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button type="submit" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send message"}</button>
  </form>;
}
