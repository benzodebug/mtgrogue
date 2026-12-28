// Backs up the whole project (code, private notes, archive, git history) as one dated zip on another disk, checks that the
// zip opens and holds the important files, and keeps the newest 30. Left out: what can be made again (node_modules, dist,
// test/out). To go back: unzip it anywhere and start Roguewalker.bat.   Run: node scripts/backup.mjs [folder]
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KEEP = 30, NAME = /^roguewalker-\d{4}-\d\d-\d\d-\d{6}\.zip$/;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dir = path.resolve(process.argv[2] ?? "D:/Roguewalker backups");
fs.mkdirSync(dir, { recursive: true });
const d = new Date(), two = (n) => String(n).padStart(2, "0");
const file = path.join(dir, `roguewalker-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.zip`);
const tar = path.join(process.env.SystemRoot ?? "C:/Windows", "System32/tar.exe"); // Windows' own tar writes zips
const base = path.basename(root);
execFileSync(tar, ["-a", "-c", "-f", file + ".part.zip", "--exclude", `${base}/app/node_modules`, "--exclude", `${base}/app/dist`, "--exclude", `${base}/app/test/out`, "-C", path.dirname(root), base], { stdio: "inherit" });
const list = new Set(execFileSync(tar, ["-t", "-f", file + ".part.zip"], { encoding: "utf8", maxBuffer: 1e8 }).split(/\r?\n/));
for (const need of ["Roguewalker.bat", "CLAUDE_MEMORY.md", "PLAN.md", "app/src/main.ts", "app/package-lock.json", "app/src/data/images.json", ".git/HEAD"])
  if (!list.has(`${base}/${need}`)) throw new Error(`The backup is missing ${need}: ${file}.part.zip`);
fs.renameSync(file + ".part.zip", file);
const old = fs.readdirSync(dir).filter((f) => NAME.test(f)).sort().reverse().slice(KEEP);
for (const f of old) fs.unlinkSync(path.join(dir, f));
console.log(`backup: ${file} (${(fs.statSync(file).size / 1e6).toFixed(0)} MB, ${list.size} entries)`);
