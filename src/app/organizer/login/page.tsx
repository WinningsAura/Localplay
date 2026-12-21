"use client";

import { FormEvent, useState } from "react";
import SiteHeader from "../../../components/SiteHeader";

export default function OrganizerLogin() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [message, setMessage] = useState("");
  const [devCode, setDevCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/organizer-auth/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to request a login code.");
      setDevCode(data.developmentCode ?? "");
      setStep("code");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Unable to request a login code.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/organizer-auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to sign in.");
      const destination = new URLSearchParams(window.location.search).get("next");
      window.location.href = destination?.startsWith("/organizer/") ? destination : "/organizer/dashboard";
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="portalPage">
      <SiteHeader />
      <section className="loginCard">
        <span className="kicker">ORGANIZER PORTAL</span>
        <h1>Manage your listing</h1>
        <p>Sign in using the email connected to your approved LocalPlay listing.</p>
        {step === "email" ? (
          <form onSubmit={requestCode}>
            <label>Email address<input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@organization.ca" /></label>
            <button disabled={busy}>{busy ? "Sending…" : "Send login code"}</button>
          </form>
        ) : (
          <form onSubmit={verify}>
            <label>Six-digit code<input inputMode="numeric" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" /></label>
            {devCode && <div className="devCode">Local testing code: <strong>{devCode}</strong></div>}
            <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            <button type="button" className="textButton" onClick={() => { setStep("email"); setCode(""); setMessage(""); }}>Use another email</button>
          </form>
        )}
        {message && <p className="formError" role="alert" aria-live="assertive">{message}</p>}
      </section>
    </main>
  );
}
