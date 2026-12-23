import { type Atom, type Body, type Call, type Def, type DefId, type Local, type Locals, type Program, free, rhs_atoms } from "./ir.ts";
import { cyclic_groups, walk } from "./opt.ts";

type Raw = Body<"raw">;
/** Borrows that only read. The others write the array, which must be the callee's. */
const READERS = new Set(["array_read", "array_read_word", "array_length"]);

/** What a def does with one parameter and the fields read from it. */
type Use = {
  /** Something needs a reference of its own. */
  owned: boolean;
  /** Parameters that get it. */
  passed: [DefId, number][];
};

/**
 * Finds parameters that a def only reads, and that some caller still needs
 * after the call. Those are lent: the caller keeps its reference and the def
 * counts nothing, so walking a shared tree does not write to it. Other
 * parameters stay owned, because their nodes can then be freed or reused.
 */
export function lend(p: Program<"raw">): Program<"raw"> {
  const key = (f: DefId, i: number) => `${i} ${f}`;
  const defs = new Map(p.defs.map((d) => [d.id, d]));
  const group = cyclic_groups(p);
  // applying a closure would have to come back to sink, and lose the tail call
  const fixed = new Set<DefId>(p.entry.$ === "io" ? [p.entry.main, p.entry.emit] : [p.entry.main, p.entry.show]);
  for (const d of p.defs) {
    walk(d.body, (b) => (b.$ === "let" || b.$ === "ret") && b.e.$ === "clo" && fixed.add(b.e.code));
  }

  const uses = new Map<string, Use>();
  for (const d of p.defs) {
    if (fixed.has(d.id)) continue;
    d.params.forEach((v, i) => !p.locals.is_word(v) && uses.set(key(d.id, i), param_use(d, v, i, p.locals)));
  }
  const shrink = (set: Map<string, Use>, bad: (k: string, u: Use) => boolean): boolean => {
    let any = false;
    for (let changed = true; changed;) {
      changed = false;
      for (const [k, u] of set) if (bad(k, u)) changed = any = set.delete(k);
    }
    return any;
  };
  const unlendable = (_: string, u: Use) => u.owned || u.passed.some(([f, i]) => !uses.has(key(f, i)));
  shrink(uses, unlendable);

  // of those, the ones that some caller shares
  const wanted = new Map<string, Use>();
  const want = (f: DefId, i: number) => {
    const todo: [DefId, number][] = [[f, i]];
    for (let at = todo.pop(); at; at = todo.pop()) {
      const k = key(...at);
      const u = uses.get(k);
      if (!u || wanted.has(k)) continue;
      wanted.set(k, u);
      todo.push(...u.passed);
    }
  };
  for (const d of p.defs) {
    walk(d.body, (b) => {
      const calls = calls_of(b);
      const later = "k" in b ? free(b.k) : new Set<Local>();
      const count = new Map<Local, number>();
      const vars = (c: Call) => c.xs.flatMap((a, i) => a.$ === "var" ? [{ v: a.v, i, f: c.f }] : []);
      calls.flatMap(vars).forEach(({ v }) => count.set(v, (count.get(v) ?? 0) + 1));
      calls.flatMap(vars).forEach(({ v, i, f }) => (later.has(v) || count.get(v)! > 1) && want(f, i));
    });
  }

  // a tail call in a cycle must stay one, so it cannot lend what the caller owns
  for (let changed = true; changed;) {
    changed = false;
    for (const d of p.defs) {
      const has = lent_locals(d, (i) => wanted.has(key(d.id, i)));
      const owns = (a: Atom) => a.$ === "var" && !has.has(a.v) && !p.locals.is_word(a.v);
      walk(d.body, (b) => {
        if (b.$ === "again") b.xs.forEach((a, i) => owns(a) && wanted.delete(key(d.id, i)) && (changed = true));
        if (b.$ !== "ret" || b.e.$ !== "call" || group.get(b.e.f) !== group.get(d.id)) return;
        const { f, xs } = b.e;
        xs.forEach((a, i) => owns(a) && wanted.delete(key(f, i)) && (changed = true));
      });
    }
    changed = shrink(wanted, (_, u) => u.passed.some(([f, i]) => !wanted.has(key(f, i)))) || changed;
  }

  return {
    ...p,
    defs: [...defs.values()].map((d) => ({ ...d, lent: new Set(d.params.flatMap((_, i) => wanted.has(key(d.id, i)) ? [i] : [])) })),
  };
}

const calls_of = (b: Raw): Call[] =>
  b.$ === "fork" ? b.calls : b.$ === "lets" ? [b.e] : (b.$ === "let" || b.$ === "ret") && b.e.$ === "call" ? [b.e] : [];

/** The parameters that `is_lent` picks, and all that matches read from them. */
function lent_locals(d: Def<"raw">, is_lent: (i: number) => boolean): Set<Local> {
  const out = new Set(d.params.filter((_, i) => is_lent(i)));
  walk(d.body, (b) => b.$ === "if" && b.t.$ === "ctor" && out.has(b.s) && b.t.binds.forEach((v) => out.add(v)));
  return out;
}

function param_use(d: Def<"raw">, v: Local, at: number, locals: Locals): Use {
  const from = lent_locals(d, (i) => i === at);
  const ours = (a: Atom) => a.$ === "var" && from.has(a.v) && !locals.is_word(a.v);
  const use: Use = { owned: false, passed: [] };
  walk(d.body, (b) => {
    const calls = calls_of(b);
    for (const c of calls) c.xs.forEach((a, i) => ours(a) && use.passed.push([c.f, i]));
    if (b.$ === "again") b.xs.forEach((a, i) => ours(a) && use.passed.push([d.id, i]));
    if (b.$ === "if" && (b.t.$ === "leaf" || b.t.$ === "halves")) use.owned ||= from.has(b.s);
    if ((b.$ === "let" || b.$ === "ret") && calls.length === 0) {
      const xs = b.e.$ === "borrow" && READERS.has(b.e.op) ? b.e.xs.slice(1) : rhs_atoms(b.e);
      use.owned ||= xs.some(ours);
    }
  });
  return use;
}
