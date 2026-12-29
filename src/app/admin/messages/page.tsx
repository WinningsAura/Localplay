"use client";

import { useEffect, useState } from "react";
import AdminNavigation from "../../../components/AdminNavigation";
import type { ContactMessage } from "../../../lib/contactMessageStore";
import styles from "./messages.module.css";

export default function MessagesPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/contact", { cache: "no-store" })
      .then(async (response) => { if (!response.ok) throw new Error(); setMessages((await response.json()).messages); })
      .catch(() => setError("Unable to load messages."))
      .finally(() => setLoading(false));
  }, []);

  async function send(method: "PATCH" | "DELETE", body: object) {
    setError("");
    const response = await fetch("/api/contact", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    if (!response?.ok) setError("The change was not saved. Please try again.");
    return Boolean(response?.ok);
  }
  async function toggle(item: ContactMessage) {
    const status = item.status === "new" ? "done" : "new";
    if (await send("PATCH", { id: item.id, status })) setMessages((items) => items.map((entry) => entry.id === item.id ? { ...entry, status } : entry));
  }
  async function remove(item: ContactMessage) {
    if (!window.confirm(`Permanently delete the message from ${item.name}?`)) return;
    if (await send("DELETE", { id: item.id })) setMessages((items) => items.filter((entry) => entry.id !== item.id));
  }

  return <main className="adminPage"><AdminNavigation active="/admin/messages" /><section className="adminContent">
    <div className="adminTitle"><div><span className="kicker">CONTACT US</span><h1>Messages</h1><p>Sent from the contact page. Privacy requests usually need an answer within 30 days.</p></div></div>
    {error && <div className="adminEmpty" role="alert">{error}</div>}
    {loading ? <div className="adminEmpty">Loading messages…</div> : !messages.length ? !error && <div className="adminEmpty">No messages yet.</div> : <ul className={styles.list}>{messages.map((item) => <li key={item.id} className={item.status === "done" ? styles.done : undefined}>
      <p className={styles.meta}><strong>{item.topic}</strong> · {new Date(item.receivedAt).toLocaleString("en-CA")} · {item.status === "done" ? "Done" : "New"}</p>
      <p className={styles.sender}>{item.name} · <a href={`mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent("Your message to LocalPlay")}`}>{item.email}</a></p>
      <p className={styles.message}>{item.message}</p>
      <div className={styles.actions}><button type="button" onClick={() => toggle(item)}>{item.status === "new" ? "Mark as done" : "Mark as new"}</button><button type="button" onClick={() => remove(item)}>Delete</button></div>
    </li>)}</ul>}
  </section></main>;
}
