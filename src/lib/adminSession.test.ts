import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

// The stores resolve data files from the working directory and read the database URL
// at import time, so isolate both before loading any application module.
const originalDirectory = process.cwd();
const accountFile = path.join("data", "admin-auth.json");
let directory = "";
let security: typeof import("./security");
let login: typeof import("../app/api/admin-auth/login/route");

test.before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), "localplay-admin-"));
  await mkdir(path.join(directory, "data"));
  process.chdir(directory);
  for (const name of ["DATABASE_URL_POOLED", "DATABASE_URL", "POSTGRES_URL"]) delete process.env[name];
  process.env.LOCALPLAY_AUTH_SECRET = "test-only-secret-with-more-than-32-characters";
  process.env.LOCALPLAY_ADMIN_USERNAME = "environment-admin";
  process.env.LOCALPLAY_ADMIN_PASSWORD = "Test-Only-Password-1";
  security = await import("./security");
  login = await import("../app/api/admin-auth/login/route");
});
test.after(async () => {
  process.chdir(originalDirectory);
  await rm(directory, { recursive: true, force: true });
});
test.afterEach(() => rm(accountFile, { force: true }));

const requestWith = (cookie?: string) =>
  new Request("http://localhost/admin", { headers: cookie ? { cookie: `localplay_admin=${cookie}` } : {} });

test("sessions are checked against the stored username, not the environment", async () => {
  await writeFile(accountFile, JSON.stringify({ username: "stored-admin", salt: "", passwordHash: "", updatedAt: "" }));
  assert.equal(await security.requireAdmin(requestWith(security.createAdminSession("stored-admin"))), null);
  assert.equal((await security.requireAdmin(requestWith(security.createAdminSession("environment-admin"))))?.status, 401);
});

test("the environment username applies when no account is stored", async () => {
  assert.equal(await security.requireAdmin(requestWith(security.createAdminSession("environment-admin"))), null);
  assert.equal((await security.requireAdmin(requestWith(security.createAdminSession("someone-else"))))?.status, 401);
});

test("missing and tampered sessions are rejected", async () => {
  assert.equal((await security.requireAdmin(requestWith()))?.status, 401);
  assert.equal((await security.requireAdmin(requestWith(`${security.createAdminSession("environment-admin")}x`)))?.status, 401);
});

test("sign-in returns 503 when account storage is unavailable", async () => {
  const response = await login.POST(new Request("http://localhost/api/admin-auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "environment-admin", password: "Test-Only-Password-1" }),
  }));
  assert.equal(response.status, 503);
  assert.match((await response.json()).error, /storage/i);
  assert.equal(response.headers.get("set-cookie"), null);
});
