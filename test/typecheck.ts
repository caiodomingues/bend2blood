// Bend's sources do not pass our TypeScript settings, so errors under vendor/
// are left out.
import { spawnSync } from "node:child_process";

const r = spawnSync("bunx", ["tsc", "--noEmit", "--pretty", "false"], { encoding: "utf8" });
const ours = r.stdout.split(/\n(?=\S)/).filter((e) => e.trim() !== "" && !e.startsWith("vendor/"));
if (ours.length > 0) console.error(ours.join("\n"));
process.exitCode = ours.length > 0 || r.error ? 1 : 0;
