"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function LoginForm() {
  const params = useSearchParams();
  const [forgot, setForgot] = useState(false);
  const [username, setUsername] = useState("localplay-admin");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setStatus("");
    const endpoint = forgot ? "/api/admin-auth/forgot-password" : "/api/admin-auth/login";
    const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(forgot ? {} : { username, password }) });
    const data = await response.json(); setBusy(false);
    if (!response.ok) return setStatus(data.error || "Unable to continue.");
    if (forgot) return setStatus(data.message);
    if (data.mustChangePassword) { window.location.href = "/admin/settings?temporary=1"; return; }
    const next = params.get("next"); window.location.href = next?.startsWith("/admin/") ? next : "/admin/watchlists";
  }
  return <div className="loginCard adminLoginCard"><span className="kicker">LOCALPLAY ADMIN</span><h1>{forgot ? "Reset password" : "Admin sign in"}</h1><p>{forgot ? "We’ll send a secure reset link to the configured administrator email." : "Sign in to manage submissions and watchlist analytics."}</p><form onSubmit={submit}>{!forgot && <><label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label></>}<button disabled={busy}>{busy ? "Please wait…" : forgot ? "Send reset link" : "Sign in"}</button>{status && <p className={status.includes("sent") ? "formSuccess" : "formError"} role={status.includes("sent") ? "status" : "alert"}>{status}</p>}<button className="textButton" type="button" onClick={() => { setForgot(!forgot); setStatus(""); }}>{forgot ? "Return to sign in" : "Forgot password?"}</button></form><Link className="backLink" href="/">← Back to LocalPlay</Link></div>;
}
export default function AdminLogin() { return <main className="portalPage"><Suspense><LoginForm /></Suspense></main>; }
