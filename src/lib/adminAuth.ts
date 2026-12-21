import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { durableStoreConfigured, readDocument, writeDocument } from "./durableStore";

type AdminAuth = { username: string; salt: string; passwordHash: string; mustChangePassword?: boolean; resetHash?: string; resetExpiresAt?: string; updatedAt: string };
const file = path.join(process.cwd(), "data", "admin-auth.json");
const hash = (password: string, salt: string) => pbkdf2Sync(password, salt, 210_000, 32, "sha256").toString("hex");

export async function readAdminAuth(): Promise<AdminAuth | null> {
  return readDocument("admin-auth", async () => {
    if (durableStoreConfigured) return null;
    try { return JSON.parse(await readFile(file, "utf8")); } catch { return null; }
  });
}
export async function writeAdminAuth(auth: AdminAuth) {
  await writeDocument("admin-auth", auth);
}
export async function configuredAdmin(): Promise<AdminAuth | null> {
  const saved = await readAdminAuth();
  if (saved) return saved;
  const username = process.env.LOCALPLAY_ADMIN_USERNAME;
  const password = process.env.LOCALPLAY_ADMIN_PASSWORD;
  if (!username || !password) return null;
  const salt = randomBytes(16).toString("hex");
  const auth: AdminAuth = { username, salt, passwordHash: hash(password, salt), updatedAt: new Date().toISOString() };
  await writeAdminAuth(auth);
  return auth;
}
export async function verifyAdminCredentials(username: string, password: string) {
  const auth = await configuredAdmin();
  if (!auth || username !== auth.username) return false;
  const supplied = Buffer.from(hash(password, auth.salt), "hex");
  const expected = Buffer.from(auth.passwordHash, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
export async function adminMustChangePassword() { return Boolean((await configuredAdmin())?.mustChangePassword); }
export async function changeAdminPassword(currentPassword: string, newPassword: string) {
  const auth = await configuredAdmin();
  if (!auth || !(await verifyAdminCredentials(auth.username, currentPassword))) return false;
  await setAdminPassword(auth, newPassword); return true;
}
export async function setAdminPassword(auth: AdminAuth, password: string) {
  const salt = randomBytes(16).toString("hex");
  auth.salt = salt; auth.passwordHash = hash(password, salt); auth.updatedAt = new Date().toISOString(); delete auth.resetHash; delete auth.resetExpiresAt;
  auth.mustChangePassword = false;
  await writeAdminAuth(auth);
}
export async function createAdminResetToken() {
  const auth = await configuredAdmin(); if (!auth) return null;
  const raw = randomBytes(32).toString("base64url");
  auth.resetHash = hash(raw, auth.salt); auth.resetExpiresAt = new Date(Date.now() + 30 * 60_000).toISOString(); await writeAdminAuth(auth); return raw;
}
export async function resetAdminPassword(raw: string, password: string) {
  const auth = await configuredAdmin();
  if (!auth?.resetHash || !auth.resetExpiresAt || new Date(auth.resetExpiresAt) < new Date()) return false;
  const supplied = Buffer.from(hash(raw, auth.salt), "hex"), expected = Buffer.from(auth.resetHash, "hex");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return false;
  await setAdminPassword(auth, password); return true;
}
export function validNewPassword(value: unknown) {
  const password = typeof value === "string" ? value : "";
  if (password.length < 14 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) throw new Error("Use at least 14 characters with uppercase, lowercase, a number, and a symbol.");
  return password;
}
