import * as fs from "node:fs";
import * as path from "node:path";
import { BASE, type Goal, Rejected, Unsupported, load, lower } from "./core.ts";
import { own } from "./own.ts";
import { lend } from "./lend.ts";
import { flatten } from "./flat.ts";
import { join } from "./join.ts";
import { blood_name, print } from "./print.ts";
import { reuse } from "./reuse.ts";
import { runtime_read } from "./rt.ts";
import { split } from "./split.ts";

export type Options = {
  /** Checks memory use while the program runs: slower, and it never reuses memory. */
  debug?: boolean;
  /** Compiles the laws of the file as a test, for `blood test`, instead of its main. */
  laws?: boolean;
  /** Compiles these defs as a package for Blood code to call, instead of the main of the file. */
  exports?: string[];
};

export type CompileError =
  /** Bend refused the program; the message is Bend's own. */
  | { kind: "rejected"; message: string }
  /** A valid program that uses something bend2blood cannot compile yet. */
  | { kind: "unsupported"; message: string };

/** What the test covers, and what it leaves out. */
export type Laws = { tested: string[]; skipped: { name: string; why: string }[] };

/** laws: only with the option. */
export type Compiled = { ok: true; files: ReadonlyMap<string, string>; laws: Laws | null } | { ok: false; error: CompileError };

/** The name of a library, from its file. */
export function library_name(file: string): string {
  const name = path.basename(file, ".bend").replace(/\W/g, "_").toLowerCase();
  // generated code has variables of one letter, and Blood would read x.rt as a field of x
  return /^[a-z](?!\d*$)/.test(name) && blood_name(name) === name && !["std", "rt", "app"].includes(name) ? name : `lib_${name}`;
}

export async function compile(file: string, opts: Options = {}): Promise<Compiled> {
  try {
    const exports = opts.exports && [...new Set(opts.exports)];
    const taken = exports?.find((x, i) => blood_name(x) === "Stopped" || exports.findIndex((y) => blood_name(y) === blood_name(x)) < i);
    if (taken) throw new Rejected(`Error: cannot export ${taken}: another part of the library has that name in Blood`);
    const rt = runtime_read();
    const book = await load(file);
    const goal: Goal = exports ? { $: "library", exports }
      : opts.laws ? { $: "laws", base: await load(BASE) } : { $: "main" };
    const owned = own(lend(split(join(flatten(lower(book, rt, goal))))));
    const { entry } = owned;
    const laws = entry.$ === "laws" ? { tested: entry.laws.map((l) => l.name), skipped: entry.skipped } : null;
    // debug builds never use memory twice, which is how they find mistakes
    const program = opts.debug ? owned : reuse(owned);
    return { ok: true, files: print(program, rt, { package: opts.exports ? library_name(file) : "app", debug: opts.debug ?? false }), laws };
  } catch (e) {
    if (e instanceof Rejected) return { ok: false, error: { kind: "rejected", message: e.message } };
    if (e instanceof Unsupported) return { ok: false, error: { kind: "unsupported", message: e.message } };
    throw e;
  }
}

/** Replaces the files it names and leaves the rest of dir alone. */
export function write_package(files: ReadonlyMap<string, string>, dir: string): void {
  for (const [name, text] of files) {
    const at = path.join(dir, name);
    fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, text);
  }
}
