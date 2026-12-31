/**
 * The town files are now built by scripts/build-simcoe-programs.ts from the "Check Simcoe programs"
 * workflow. The older refresh scripts write less complete versions of the same files, so they stop
 * here unless they run in GitHub Actions, where the result is discarded, or are explicitly allowed.
 */
export function mayOverwriteTownFiles(env) {
  return env.GITHUB_ACTIONS === "true" || env.LOCALPLAY_ALLOW_LISTING_OVERWRITE === "1";
}

export function stopUnlessAllowed(env = process.env) {
  if (mayOverwriteTownFiles(env)) return;
  console.error("Paused: this older refresh would replace the complete town program files. Nothing was read or changed.");
  process.exit(1);
}
