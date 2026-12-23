// Compiles Bend's own test programs and those in test/programs, test/laws and test/libs, runs them, and
// compares the output with the `#|` lines in each file. test/known.tsv lists the programs that do not
// pass yet: any other failure, or a listed program that now passes, is an error.
//
//   bun test/conform.ts [--release] [--update] [--jobs N] [filter ...]
//
// Debug builds find leaks and use after free but never reuse memory; --release
// tests the builds that do.
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseArgs } from "node:util";

const ROOT = path.join(import.meta.dir, "..");
const TESTS = path.join(ROOT, "vendor/bend2/tests");
const KNOWN = path.join(import.meta.dir, "known.tsv");
const SUITES = ["run", "compile", "reg", "base", "eval", "io"];
/** Programs in test/programs run once with each of these numbers of threads. */
const OWN = "programs";
const THREADS = [1, 2, 8];
/** Files in test/laws are compiled with --laws. Their `#|` lines are the laws it skips. */
const LAWS = "laws";
/**
 * Files in test/libs are compiled with --lib and the names in their `#export`
 * line. The Blood file beside each one is a program that calls them.
 */
const LIBS = "libs";
/** Directories here, not in Bend's own tests. */
const HERE = [OWN, LAWS, LIBS];
/** Output of the checker itself, not of a compiled program. */
const CHECKER = /SOME PROOFS|ALL PROOFS|^Error/m;

type Status = "pass" | "skip" | "unsupported" | "rejected" | "crash" | "build" | "leak" | "diff";
type Result = { name: string; status: Status; detail: string };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { release: { type: "boolean" }, update: { type: "boolean" }, jobs: { type: "string" } },
});
const jobs = Number(values.jobs ?? Math.max(1, os.cpus().length - 2));

function run(cmd: string[], cwd: string, seconds: number): Promise<{ code: number; out: string; err: string }> {
  return new Promise((done) => {
    const p = spawn(cmd[0], cmd.slice(1), { cwd, stdio: ["ignore", "pipe", "pipe"], timeout: seconds * 1000, killSignal: "SIGKILL" });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => out += d);
    p.stderr.on("data", (d) => err += d);
    p.on("error", (e) => done({ code: 127, out, err: String(e) }));
    p.on("close", (code, signal) => done({ code: code ?? 128 + os.constants.signals[signal!], out, err }));
  });
}

/** The way Bend's own tests compare output. */
const trimmed = (s: string) => s.replace(/[ \t]+$/gm, "").trim();
const brief = (s: string) => s.trim().split("\n").slice(0, 2).join(" ~ ").replace(/\s+/g, " ").slice(0, 140);

async function check(name: string, dir: string, flags = values.release ? [] : ["--debug"]): Promise<Result> {
  const own = name.startsWith(OWN + "/");
  const laws = name.startsWith(LAWS + "/");
  const lib = name.startsWith(LIBS + "/");
  const file = path.join(own || laws || lib ? import.meta.dir : TESTS, name + ".bend");
  const text = fs.readFileSync(file, "utf8");
  const lines = text.split("\n").filter((l) => l.startsWith("#|"));
  const want = trimmed(lines.map((l) => l.slice(2)).join("\n"));
  if (CHECKER.test(want)) return { name, status: "skip", detail: "" };
  const result = (status: Status, detail = ""): Result => ({ name, status, detail: brief(detail) });

  const mode = laws ? ["--laws"] : lib ? ["--lib", ...text.match(/^#export (.*)$/m)![1].split(" ").flatMap((x) => ["--export", x])] : [];
  const out = lib ? path.join(dir, path.basename(name)) : dir;
  const c = await run(["bun", path.join(ROOT, "src/cli.ts"), file, "-o", out, ...flags, ...mode], ROOT, 60);
  if (c.code === 3) return result("unsupported", c.err.replace("bend2blood: not supported yet: ", ""));
  if (c.code === 1 && !c.err.includes("Bun v")) return result("rejected", c.err);
  if (c.code !== 0) return result("crash", c.err.match(/^.*[Ee]rror: .*$/m)?.[0] ?? c.err);
  if (laws) {
    const t = await run(["blood", "test", "--all-reaching", "--engine", "native"], dir, 120);
    if (t.code !== 0) return result("diff", t.out + t.err);
    const got = trimmed(c.out.split("\n").slice(1).join("\n"));
    return got === want ? result("pass") : result("diff", `got ${brief(got)}, want ${brief(want)}`);
  }
  if (lib) write_app(dir, path.basename(name), file.replace(/bend$/, "blood"));
  const program = lib ? "./out" : "./" + path.basename(name);
  const b = await run(["blood", "build", ...(lib ? ["app"] : []), "-o", program], dir, 120);
  if (b.code !== 0) return result("build", b.err || b.out);
  for (const args of own ? THREADS.map((n) => ["+RTS", "--threads", String(n)]) : [[]]) {
    // one stream for both outputs, so that their order is kept
    const r = await run(["sh", "-c", 'exec "$0" "$@" 2>&1', program, ...args], dir, 20);
    if (r.out.includes("nodes leaked")) return result("leak", r.out);
    // debug builds never reuse memory, so a long program may need a normal one
    if (r.out.includes("out of memory") && flags.length > 0) return check(name, dir, []);
    const got = trimmed(r.out.trim() + (r.code === 0 ? "" : `\nexit ${r.code}`));
    if (got !== want) return result("diff", [...args, `got ${brief(got)}, want ${brief(want)}`].join(" "));
  }
  return result("pass");
}

/** A workspace with the library and a package that depends on it. */
function write_app(dir: string, lib: string, main: string): void {
  fs.mkdirSync(path.join(dir, "app"));
  fs.copyFileSync(main, path.join(dir, "app/main.blood"));
  fs.writeFileSync(path.join(dir, "workspace.blood"), `Workspace { members: ["app", "${lib}"] }\n`);
  fs.writeFileSync(path.join(dir, "app/package.blood"), `Package {
    name: "app"
    entry: "app.main"
    deps: [Dep { name: "${lib}", allow_ffi: true }]
    ffi: Ffi {}
}
`);
}

const names = [...SUITES, ...HERE].flatMap((s) =>
  fs.readdirSync(path.join(HERE.includes(s) ? import.meta.dir : TESTS, s)).filter((f) => f.endsWith(".bend")).sort().map((f) => `${s}/${f.slice(0, -5)}`)
).filter((n) => positionals.length === 0 || positionals.some((p) => n.includes(p)));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bend2blood-"));
const results: Result[] = [];
let next = 0;
await Promise.all(Array.from({ length: jobs }, async () => {
  while (next < names.length) {
    const i = next++;
    const dir = path.join(tmp, String(i));
    results[i] = await check(names[i], dir);
    fs.rmSync(dir, { recursive: true, force: true });
  }
}));
fs.rmSync(tmp, { recursive: true, force: true });

const counts: Partial<Record<Status, number>> = {};
for (const r of results) counts[r.status] = (counts[r.status] ?? 0) + 1;
console.log(Object.entries(counts).map(([k, n]) => `${n} ${k}`).join(", "));

const known = new Map((fs.existsSync(KNOWN) ? fs.readFileSync(KNOWN, "utf8") : "").split("\n").filter(Boolean).map((l) => {
  const [name, status, ...rest] = l.split("\t");
  return [name, { name, status, detail: rest.join("\t") }] as const;
}));
if (values.update) {
  for (const r of results) {
    if (r.status === "pass" || r.status === "skip") known.delete(r.name);
    else known.set(r.name, r);
  }
  fs.writeFileSync(KNOWN, [...known.values()].map((r) => `${r.name}\t${r.status}\t${r.detail}\n`).sort().join(""));
} else {
  const wrong = results.filter((r) => r.status !== "skip" && r.status !== (known.get(r.name)?.status ?? "pass"));
  for (const r of wrong) console.log(`${r.name}: expected ${known.get(r.name)?.status ?? "pass"}, got ${r.status} ${r.detail}`);
  process.exitCode = wrong.length === 0 ? 0 : 1;
}
