import * as fs from "node:fs";
import * as path from "node:path";
import { BASE, Rejected, Unsupported, load, lower } from "./core.ts";
import { own } from "./own.ts";
import { lend } from "./lend.ts";
import { flatten } from "./flat.ts";
import { join } from "./join.ts";
import { print } from "./print.ts";
import { reuse } from "./reuse.ts";
import { runtime_read } from "./rt.ts";
import { split } from "./split.ts";

export type Options = {
  /** Checks memory use while the program runs: slower, and it never reuses memory. */
  debug?: boolean;
  /** Compiles the laws of the file as a test, for `blood test`, instead of its main. */
  laws?: boolean;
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

export async function compile(file: string, opts: Options = {}): Promise<Compiled> {
  try {
    const rt = runtime_read();
    const book = await load(file);
    const owned = own(lend(split(join(flatten(lower(book, rt, opts.laws ? await load(BASE) : null))))));
    const { entry } = owned;
    const laws = entry.$ === "laws" ? { tested: entry.laws.map((l) => l.name), skipped: entry.skipped } : null;
    // debug builds never use memory twice, which is how they find mistakes
    const program = opts.debug ? owned : reuse(owned);
    return { ok: true, files: print(program, rt, { package: "app", debug: opts.debug ?? false }), laws };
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
