import * as fs from "node:fs";
import * as path from "node:path";
import type { Kind } from "./ir.ts";

export const RT_DIR = path.join(import.meta.dir, "..", "rt");
/** Files that a library has besides those of rt, or instead of them. */
const LIBRARY_DIR = path.join(import.meta.dir, "..", "library");
/** The same for a program that has effects written in C. */
const FOREIGN_DIR = path.join(import.meta.dir, "..", "foreign");
const C_PRELUDE = "effects.c";

/** `// bend <def> <hash>` above a function makes it the native version of that def. */
export const NATIVE = /^\/\/ bend (\S+) (\S+)\n(?:@inline(?:\(always\))? )?pub fn (\w+)\(([^)]*)\)/gm;

/** `// bend ctor <name>` above a constant makes it the tag of that constructor. */
const CTOR = /^\/\/ bend ctor (\S+)\npub const \w+: u64 = (\d+)/gm;

/** How a function of generated code or of the runtime holds a word. */
export type Held = "u64" | Kind;

export type Runtime = {
  /** Throws if the Bend body changed since the native version was written. */
  op(def: string, hash: () => string): string | null;
  effect(def: string): boolean;
  /** The Blood function for an effect. */
  effect_fn(def: string): string;
  /** Tags of Base constructors that the runtime relies on. */
  readonly ctors: ReadonlyMap<string, number>;
  /** True when the function takes the heap and the lane before its arguments. */
  uses_heap(fn: string): boolean;
  /** True when the function takes the words of the heap before its arguments. */
  uses_words(fn: string): boolean;
  /** The types of its arguments after the heap and the lane, and of its answer. */
  types(fn: string): { args: Held[]; ret: Held };
  /** True when the function also takes the event loop, and the continuation last. */
  uses_loop(fn: string): boolean;
  /** C functions that a package with these files must declare. */
  symbols(files: Iterable<string>): string[];
  readonly files: ReadonlyMap<string, string>;
  /** The same for a library. */
  readonly library: ReadonlyMap<string, string>;
  /** The same for a program that has effects written in C. */
  readonly foreign: ReadonlyMap<string, string>;
  /** The C code that such effects build on. */
  readonly c_prelude: string;
};

const read = (dir: string) => fs.readdirSync(dir).map((f) => [f, fs.readFileSync(path.join(dir, f), "utf8")] as const);

export function runtime_read(): Runtime {
  const files = new Map<string, string>();
  for (const entry of fs.readdirSync(RT_DIR, { withFileTypes: true })) {
    const f = entry.name;
    if (entry.isFile() && f.endsWith(".blood") && f !== "package.blood" && !f.endsWith("_tests.blood")) {
      files.set(f, fs.readFileSync(path.join(RT_DIR, f), "utf8"));
    }
  }
  const natives = new Map<string, { fn: string; hash: string }>();
  const ctors = new Map<string, number>();
  const heap = new Map<string, string>();
  const words = new Set<string>();
  const types = new Map<string, { args: Held[]; ret: Held }>();
  for (const text of files.values()) {
    for (const [, def, hash, fn] of text.matchAll(NATIVE)) natives.set(def, { fn, hash });
    for (const [, name, tag] of text.matchAll(CTOR)) ctors.set(name, Number(tag));
    for (const [head, fn] of text.matchAll(/pub fn (\w+)\(_?m: Mem, mut _?l: Lane.*/g)) heap.set(fn, head);
    for (const [, fn] of text.matchAll(/pub fn (\w+)\(w: \[std\.sync\.Atomic<u64>\]/g)) words.add(fn);
    for (const [, fn, args, ret] of text.matchAll(/pub fn (\w+)\(([^)]*)\) -> (u64|u32|f32)\b/g)) {
      types.set(fn, { args: [...args.matchAll(/: (u64|u32|f32)\b/g)].map((x) => x[1] as Held), ret: ret as Held });
    }
  }
  const effect_fn = (def: string) => "eff_" + def.replaceAll(".", "_").toLowerCase();
  return {
    op(def, hash) {
      const n = natives.get(def);
      if (!n) return null;
      if (n.hash !== hash()) {
        throw new Error(`Base changed ${def} since rt.${n.fn} was written: review it, then run "bun run hashes"`);
      }
      return n.fn;
    },
    effect: (def) => heap.has(effect_fn(def)),
    effect_fn,
    ctors,
    uses_heap: (fn) => heap.has(fn),
    uses_words: (fn) => words.has(fn),
    types(fn) {
      const t = types.get(fn);
      if (!t) throw new Error(`rt.${fn} does not answer a word`);
      return t;
    },
    uses_loop: (fn) => heap.get(fn)!.includes("mut io: Loop"),
    symbols: (texts) => [...new Set([...texts].flatMap((text) => [...text.matchAll(/^ +fn .* = "([\w$]+)";$/gm)].map((x) => x[1])))],
    files,
    library: new Map([...files, ...read(LIBRARY_DIR)]),
    foreign: new Map([...files, ...read(FOREIGN_DIR).filter(([f]) => f !== C_PRELUDE)]),
    c_prelude: fs.readFileSync(path.join(FOREIGN_DIR, C_PRELUDE), "utf8"),
  };
}
