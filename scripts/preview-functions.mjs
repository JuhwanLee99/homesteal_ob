import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  symlinkSync,
  existsSync,
} from "node:fs";
import { resolve } from "node:path";
// Stage only the test entry point and its runtime dependencies. No email trigger.
const folder = ".tmp/preview-functions";
mkdirSync(folder + "/lib", { recursive: true });
const pkg = JSON.parse(readFileSync("functions/package.json", "utf8"));
pkg.main = "lib/preview.js";
writeFileSync(folder + "/package.json", JSON.stringify(pkg, null, 2));
copyFileSync("functions/package-lock.json", folder + "/package-lock.json");
for (const file of [
  "model",
  "store",
  "club",
  "ballots",
  "withdrawal",
  "reminders",
  "places",
  "rehearsal",
  "portal",
  "files",
  "preview",
]) {
  copyFileSync(
    "functions/lib/" + file + ".js",
    folder + "/lib/" + file + ".js",
  );
}
const project = process.argv[2];
if (!project || !/^[a-z][a-z0-9-]{4,29}$/.test(project))
  throw new Error("Firebase project ID required");
const file = ".env." + project;
const filtered = readFileSync("functions/" + file + ".local", "utf8")
  .split("\n")
  .filter((line) =>
    /^CLUB_PREVIEW_(ADMIN_HASH|END|BUCKET|ORIGIN)=.+/.test(line),
  );
if (filtered.length !== 4) throw new Error("Check preview configuration");
writeFileSync(folder + "/" + file, filtered.join("\n") + "\n", { mode: 0o600 });
if (!existsSync(folder + "/node_modules"))
  symlinkSync(
    resolve("functions/node_modules"),
    folder + "/node_modules",
    "dir",
  );
