import * as fs from "node:fs";
import * as path from "node:path";
import type { Runtime } from "./rt.ts";

/** What C code can name with CID: a constructor, an effect that the program uses, or any other def. */
export type Named = { $: "ctor"; tag: number; fields: number; packed: boolean } | { $: "effect"; id: number } | { $: "def" };

const BASE_EFFECTS = fs.realpathSync(path.join(import.meta.dir, "../vendor/bend2/bend2/effs")) + path.sep;
/** Effects of Base whose own C file needs nothing that foreign/effects.c lacks. */
const IN_C = new Set(["IO.zone"]);

/** Comments, literals, and the ids to replace. A comment ends only where C ends it, so not at U+2028. */
const TOKENS = /\/\/[^\r\n]*|\/\*[^]*?\*\/|"(?:\\[^]|[^"\\\n])*"|'(?:\\[^]|[^'\\\n])*'|(?<![$\p{ID_Continue}])([CF]ID)\(([\w./~-]+)\)/gu;

const CONTINUATION = /\\[ \t]*(?:\r\n?|\n)/;
/** Lines that continue, with the last one. The empty lines put after them keep the numbers in errors of clang right. */
const CONTINUED = /(?:[^\r\n]*\\[ \t]*(?:\r\n?|\n))+[^\r\n]*(?:\r\n?|\n|$)/g;

/** Names from Bend's own C runtime that have no counterpart here. Those that foreign/effects.c could have, but lacks, are errors of clang. */
const INTERNAL = new RegExp(`(?<![\\w$])(${`
  TERM_HOLE H_(?:BANK|BUMP|CAP|CURSOR|FRONT|GROUPS) ALC_(?:AT|COLD|LEN|OFF) (?:CAP|KEEP)_WORDS NCLS_ALL
  TAG_(?:ARR|BUF|CLO|CTR|PAK|TSK) a32_(?:acq|add|at|cas|cmpx|exch|load|load_acq|store|store_rel|sub|sub_rel|swp)
  bank_(?:at|lock|pack|pop|push)
  blk_(?:at|cls|copy|fill|free|half|keep|loc|new|node|ptr|read|shr|span|wcls|write) cid_arity cls_fit
  corpus_(?:at|eval|grow|lay|map|setup|size) ctr_take err_(?:claim|peek|post|seen|spun|trap)
  fid_(?:arity|nofk|resw) heap_(?:alloc|free|hand) io_(?:busy|jobs|live|park|runs|seal|spawn|step|wake_fd)
  rfc_(?:bump|seal|wrap) spare_free task_(?:deal|deliver|node|tail)
  term_(?:aux|blk|clo|ctr|drop|keep|loc|make|peek|rfc|sink|tag|triv|tsk|word)
`.trim().split(/\s+/).join("|")})(?![\\w$])`);

/** The path of the C file that Bend would use, or null if this effect is rt's to run. */
export function c_file(k: string, imports: string[], rt: Runtime): { path: string } | { error: "none" | "base" | "missing" } | null {
  if (!imports.every((f) => fs.existsSync(f))) return { error: "missing" };
  const base = imports.some((f) => fs.realpathSync(f).startsWith(BASE_EFFECTS));
  if (base && rt.effect(k)) return null;
  const file = imports.find((f) => f.endsWith(".c"));
  if (!file) return { error: "none" };
  return base && !IN_C.has(k) ? { error: "base" } : { path: fs.realpathSync(file) };
}

/** The C files of a program, each with the namespace in which it names things. */
export class CFiles {
  private readonly files = new Map<string, { ns: string; text: string }>();

  constructor(private readonly fail: { rejected: (message: string) => Error; unsupported: (message: string) => Error }) {}

  get empty(): boolean {
    return this.files.size === 0;
  }

  add(file: string, ns: string): void {
    const seen = this.files.get(file);
    if (seen && seen.ns !== ns) throw this.fail.rejected(`Error: ${file} is imported from two namespaces, '${seen.ns}' and '${ns}'`);
    if (seen) return;
    // a backslash continues a line, also inside a comment or a name
    const text = fs.readFileSync(file, "utf8").replace(CONTINUED, (lines) => {
      const parts = lines.split(CONTINUATION);
      return parts.join("") + "\n".repeat(parts.length - 1);
    });
    const code = text.replace(TOKENS, (t, id) => id ? t : " ");
    const internal = code.match(INTERNAL)?.[1] ?? code.match(/(?<![$\p{ID_Continue}])FID\([\w./~-]+\)/u)?.[0];
    if (internal) throw this.fail.unsupported(`${path.basename(file)} uses ${internal}, which only Bend's own runtime has`);
    this.files.set(file, { ns, text });
  }

  /** One C file: foreign/effects.c, then the files of the program. */
  source(prelude: string, effects: number, named: (k: string) => Named | null): string {
    const ids = new Map<string, string>();
    const defines: string[] = [];
    const rows: string[] = [];
    const id = (k: string, x: Named) => {
      const hit = ids.get(k);
      if (hit) return hit;
      const name = `CID_${ids.size}`;
      ids.set(k, name);
      if (x.$ === "ctor") defines.push(`#define ${name} ${rows.push(`{${x.tag}, ${x.fields}, ${x.packed}}`) - 1}`);
      // an effect that the program does not use has no id, which #ifdef can test
      if (x.$ === "effect") defines.push(`#define ${name} ${x.id}`);
      return name;
    };
    const replaced = (text: string, ns: string) => text.replace(TOKENS, (t, kind, k) => {
      if (!kind) return t;
      for (const q of ns === "" ? [k] : [`${ns}:${k}`, k]) {
        const x = named(q);
        if (x) return id(q, x);
      }
      throw this.fail.rejected(`Error: ${kind}(${k}) names no constructor or def`);
    });
    const head = replaced(prelude, "");
    const own = [...this.files].map(([file, { ns, text }]) => `#line 1 ${JSON.stringify(path.basename(file))}\n${replaced(text, ns)}`);
    return `${defines.join("\n")}
#define BEND_CTORS ${rows.join(", ")}
#define BEND_EFFECTS ${effects}

${head}
${own.join("\n")}
`;
  }
}
