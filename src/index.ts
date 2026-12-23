import * as fs from "node:fs";
import * as path from "node:path";
import { Rejected, Unsupported, load, lower } from "./core.ts";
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
};

export type CompileError =
  /** Bend refused the program; the message is Bend's own. */
  | { kind: "rejected"; message: string }
  /** A valid program that uses something bend2blood cannot compile yet. */
  | { kind: "unsupported"; message: string };

export type Compiled = { ok: true; files: ReadonlyMap<string, string> } | { ok: false; error: CompileError };

export async function compile(file: string, opts: Options = {}): Promise<Compiled> {
  try {
    const rt = runtime_read();
    const owned = own(lend(split(join(flatten(lower(await load(file), rt))))));
    // debug builds never use memory twice, which is how they find mistakes
    const program = opts.debug ? owned : reuse(owned);
    return { ok: true, files: print(program, rt, { package: "app", debug: opts.debug ?? false }) };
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
