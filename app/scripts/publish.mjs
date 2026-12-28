// Puts the current state live: backup, type check and data check, commit, push, wait for the website, and check that the live
// page is the new one. Stops at the first problem. The browser tests are run before this, by hand.
// Run: node scripts/publish.mjs "What changed"
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "benzodebug/mtgrogue", SITE = "https://benzodebug.github.io/mtgrogue/";
const PRIVATE = /^(CLAUDE_MEMORY|PLAN|REFERENCE_ORIGINAL|RELICS)\.md$|^archive\/|node_modules\/|^app\/dist\/|^app\/test\/out\/|\.env|\.pem$|\.log$/;
const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), root = path.dirname(app);
const message = process.argv[2];
if (!message) { console.error('Say what changed: node scripts/publish.mjs "..."'); process.exit(1); }
const desktop = path.join(process.env.LOCALAPPDATA ?? "", "GitHubDesktop"); // git comes with GitHub Desktop; its folder has the version in it
const apps = fs.existsSync(desktop) ? fs.readdirSync(desktop).filter((f) => f.startsWith("app-")).sort((a, b) => b.localeCompare(a, "en", { numeric: true })) : [];
const GIT = apps.map((a) => path.join(desktop, a, "resources/app/git/cmd/git.exe")).find((p) => fs.existsSync(p)) ?? "git";
const git = (...a) => execFileSync(GIT, a, { cwd: root, encoding: "utf8" }).trim();
const node = (...a) => execFileSync(process.execPath, a, { cwd: app, stdio: ["ignore", "ignore", "inherit"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

node("node_modules/typescript/bin/tsc", "--noEmit");
node("test/plane-check.ts", "100");
git("add", "-A");
const leaks = git("ls-files").split("\n").filter((f) => PRIVATE.test(f));
if (leaks.length) throw new Error("Private files would be published: " + leaks.join(", "));
if (git("status", "--porcelain")) git("commit", "-q", "-m", message);
execFileSync(process.execPath, ["scripts/backup.mjs"], { cwd: app, stdio: "inherit" }); // with the new commit in it
git("-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "origin", "main");
const sha = git("rev-parse", "HEAD");
console.log("pushed", sha.slice(0, 7), message);
let run;
for (let i = 0; i < 100; i++) {
  run = JSON.parse(execFileSync("gh", ["run", "list", "-R", REPO, "--commit", sha, "--json", "status,conclusion,url", "--limit", "1"], { encoding: "utf8" }))[0];
  if (run?.status === "completed") break;
  await sleep(5000);
}
if (run?.conclusion !== "success") throw new Error(`The website wasn't updated: ${run?.conclusion ?? "still running"} ${run?.url ?? ""}`);
const page = await fetch(SITE + "?" + sha);
if (!page.ok) throw new Error("The site answers " + page.status);
console.log("live:", SITE);
