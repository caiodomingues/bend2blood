import { type Atom, type Body, type Call, type Local, type Program, type Rhs, free, rhs_atoms, test_binds } from "./ir.ts";
import { binders } from "./opt.ts";

type Locals = ReadonlySet<Local>;

/**
 * Makes ownership explicit: parameters and let results arrive owned, unless
 * they are lent, and every path consumes each owned one exactly once. Extra
 * uses get a keep, and a value is sunk as soon as nothing below reads it.
 */
export function own(p: Program<"raw">): Program<"owned"> {
  const counted = (vs: Iterable<Local>) => [...vs].filter((v) => !p.words.has(v));
  const lent = new Map(p.defs.map((d) => [d.id, d.lent]));
  let next = 0;
  p.words.forEach((v) => { next = Math.max(next, v + 1); });

  const moved = (e: Rhs): Atom[] =>
    e.$ === "borrow" ? e.xs.slice(1) : e.$ === "call" ? e.xs.filter((_, i) => !lent.get(e.f)!.has(i)) : rhs_atoms(e);
  const lends = (c: Call): Local[] => c.xs.flatMap((a, i) => a.$ === "var" && lent.get(c.f)!.has(i) ? [a.v] : []);

  const go = (b: Body<"raw">, owned: Locals): Body<"owned"> => {
    if (b.$ === "absurd") return b;
    const used = free(b);
    const live = new Set([...owned].filter((v) => used.has(v)));
    let out = step(b, live);
    for (const v of owned) if (!used.has(v)) out = { $: "sink", v, k: out };
    return out;
  };

  const keeps = (xs: Atom[], live: Locals, later: Locals, k: Body<"owned">): Body<"owned"> => {
    const uses = new Map<Local, number>();
    for (const a of xs) if (a.$ === "var" && !p.words.has(a.v)) uses.set(a.v, (uses.get(a.v) ?? 0) + 1);
    for (const [v, n] of uses) {
      const extra = later.has(v) || !live.has(v) ? n : n - 1;
      if (extra > 0) k = { $: "keep", v, n: extra, k };
    }
    return k;
  };

  /** What a binding leaves owned. A value lent to a call is still there after it. */
  const after = (live: Locals, xs: Atom[], lent: Local[], k: Body<"raw">, vs: Local[]): { later: Locals; left: Set<Local> } => {
    const later = new Set([...free(k), ...lent]);
    const left = new Set([...live].filter((v) => later.has(v) || !xs.some((a) => a.$ === "var" && a.v === v)));
    counted(vs).forEach((v) => left.add(v));
    return { later, left };
  };

  const step = (b: Body<"raw">, live: Locals): Body<"owned"> => {
    switch (b.$) {
      case "let": {
        const xs = moved(b.e);
        const { later, left } = after(live, xs, b.e.$ === "call" ? lends(b.e) : [], b.k, [b.v]);
        return keeps(xs, live, later, { $: "let", v: b.v, e: b.e, into: null, k: go(b.k, left) });
      }
      case "lets":
      case "fork": {
        const calls = b.$ === "lets" ? [b.e] : b.calls;
        const xs = calls.flatMap(moved);
        const { later, left } = after(live, xs, calls.flatMap(lends), b.k, b.vs);
        return keeps(xs, live, later, { ...b, k: go(b.k, left) });
      }
      case "if": {
        const inner = new Set(live);
        const takes = b.t.$ === "ctor" || b.t.$ === "leaf" || b.t.$ === "halves";
        const read = takes && !live.has(b.s) && !p.words.has(b.s);
        const again = free(b.yes).has(b.s);
        const packed = b.t.$ === "ctor" && b.t.packed;
        if (!read) counted(test_binds(b.t)).forEach((v) => inner.add(v));
        if (takes && !again) inner.delete(b.s);
        return {
          $: "if", s: b.s, t: b.t,
          yes: go(b.yes, inner),
          no: b.no && go(b.no, live),
          spare: null,
          how: read ? "read" : takes && again && !packed && !p.words.has(b.s) ? "keep" : "take",
        };
      }
      case "ret": {
        const { e } = b;
        // a value lent to the last call must be sunk after it
        if (e.$ === "call" && lends(e).some((v) => live.has(v))) {
          const n = p.defs.find((d) => d.id === e.f)!.many;
          const vs = [...Array(n ?? 1)].map(() => next++);
          const xs = vs.map((v): Atom => ({ $: "var", v }));
          return step(n === null
            ? { $: "let", v: vs[0], e, k: { $: "ret", e: { $: "atom", a: xs[0] } } }
            : { $: "lets", vs, e, k: { $: "ret", e: { $: "many", xs } } }, live);
        }
        return keeps(moved(e), live, new Set(), { ...b, into: null });
      }
      case "again":
        return keeps(b.xs.filter((_, i) => !self.has(i)), live, new Set(), b);
      case "absurd":
        return b;
    }
  };

  let self: ReadonlySet<number> = new Set();
  const defs = p.defs.map((d) => {
    self = d.lent;
    const all = [...d.params, ...binders(d.body)];
    next = all.reduce((n, v) => Math.max(n, v + 1), next);
    return { ...d, body: go(d.body, new Set(counted(d.params.filter((_, i) => !d.lent.has(i))))) };
  });
  return { ...p, defs };
}
