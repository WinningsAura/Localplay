import { spawn } from "node:child_process";
import process from "node:process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const baseUrl = String(process.env.LOCALPLAY_PLAYWRIGHT_BASE_URL || "http://localhost:3010").replace(/\/$/, "");
let server;

async function reachable() {
  try {
    const response = await fetch(`${baseUrl}/api/geocode?q=Toronto`, { signal: AbortSignal.timeout(2_000) });
    return response.ok;
  } catch { return false; }
}

async function waitForServer() {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (await reachable()) return;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error(`LocalPlay did not become reachable at ${baseUrl}.`);
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("exit", (code, signal) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code ?? signal}.`)));
  });
}

async function stopStartedServer() {
  if (!server?.pid || server.killed) return;
  if (process.platform === "win32") {
    await run("taskkill", ["/pid", String(server.pid), "/t", "/f"], { stdio: "ignore" }).catch(() => undefined);
    return;
  }
  server.kill("SIGTERM");
  await new Promise((resolve) => server.once("exit", resolve));
}

try {
  if (!await reachable()) {
    const nextBin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
    server = spawn(process.execPath, [nextBin, "dev", "-p", "3010", "--webpack"], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, LOCALPLAY_PLAYWRIGHT_ENABLED: "1" },
    });
    await waitForServer();
  }
  await run(process.execPath, ["--env-file=.env.local", "scripts/enrich-search-locations.mjs"], {
    env: { ...process.env, LOCALPLAY_PUBLIC_URL: baseUrl, LOCALPLAY_PLAYWRIGHT_ENABLED: "1" },
  });
} finally {
  await stopStartedServer();
}
