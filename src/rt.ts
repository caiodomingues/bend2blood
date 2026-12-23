import * as fs from "node:fs";
import * as path from "node:path";

export const RT_DIR = path.join(import.meta.dir, "..", "rt");

/** `// bend <def> <hash>` above a function makes it the native version of that def. */
export const NATIVE = /^\/\/ bend (\S+) (\S+)\n(?:@inline )?pub fn (\w+)\(([^)]*)\)/gm;

export type Runtime = {
  /** Throws if the Bend body changed since the native version was written. */
  op(def: string, hash: () => string): string | null;
  effect(def: string): boolean;
  /** The Blood function for an effect. */
  effect_fn(def: string): string;
  /** True when the function takes the heap and the lane before its arguments. */
  uses_heap(fn: string): boolean;
  readonly files: ReadonlyMap<string, string>;
};

export function runtime_read(): Runtime {
  const files = new Map<string, string>();
  for (const entry of fs.readdirSync(RT_DIR, { withFileTypes: true })) {
    const f = entry.name;
    if (entry.isFile() && f.endsWith(".blood") && f !== "package.blood" && !f.endsWith("_tests.blood")) {
      files.set(f, fs.readFileSync(path.join(RT_DIR, f), "utf8"));
    }
  }
  const natives = new Map<string, { fn: string; hash: string }>();
  const heap = new Set<string>();
  for (const text of files.values()) {
    for (const [, def, hash, fn] of text.matchAll(NATIVE)) natives.set(def, { fn, hash });
    for (const [, fn] of text.matchAll(/pub fn (\w+)\(m: Mem, mut l: Lane/g)) heap.add(fn);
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
    uses_heap: (fn) => heap.has(fn),
    files,
  };
}
