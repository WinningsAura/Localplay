"use client";

import { useState } from "react";
import AdminNavigation from "../../../components/AdminNavigation";

export default function AdminSettings() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setStatus("");
    const response = await fetch("/api/admin-auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
    const data = await response.json();
    if (!response.ok) return setStatus(data.error);
    window.location.href = "/admin/login?passwordChanged=1";
  }

  async function logout() {
    await fetch("/api/admin-auth/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  return (
    <main className="adminPage">
      <AdminNavigation active="/admin/settings" />
      <section className="adminContent">
        <div className="adminTitle">
          <div>
            <span className="kicker">ADMIN SECURITY</span>
            <h1>Account settings</h1>
            <p>Changing the password signs this browser out.</p>
          </div>
          <button className="adminLogout" onClick={logout}>
            Sign out
          </button>
        </div>
        <form className="adminPasswordForm" onSubmit={submit}>
          <label>
            Current password
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            New password
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </label>
          <label>
            Confirm new password
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              required
            />
          </label>
          <small>
            At least 14 characters with uppercase, lowercase, a number, and a
            symbol.
          </small>
          <button>Change password</button>
          {status && <p className="formError">{status}</p>}
        </form>
      </section>
    </main>
  );
}
