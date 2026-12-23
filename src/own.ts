import { type Atom, type Body, type Local, type Program, free, rhs_atoms, test_binds } from "./ir.ts";

/**
 * Makes ownership explicit: parameters and let results arrive owned, and every
 * path consumes each of them exactly once. Extra uses get a keep, and a value
 * is sunk as soon as nothing below reads it.
 */
export function own(p: Program<"raw">): Program<"owned"> {
  const counted = (vs: Iterable<Local>) => [...vs].filter((v) => !p.words.has(v));

  const go = (b: Body<"raw">, owned: Set<Local>): Body<"owned"> => {
    if (b.$ === "absurd") return b;
    const used = free(b);
    const live = new Set([...owned].filter((v) => used.has(v)));
    let out = step(b, live);
    for (const v of owned) if (!used.has(v)) out = { $: "sink", v, k: out };
    return out;
  };

  const keeps = (xs: Atom[], later: ReadonlySet<Local>, k: Body<"owned">): Body<"owned"> => {
    const uses = new Map<Local, number>();
    for (const a of xs) if (a.$ === "var" && !p.words.has(a.v)) uses.set(a.v, (uses.get(a.v) ?? 0) + 1);
    for (const [v, n] of uses) {
      const extra = later.has(v) ? n : n - 1;
      if (extra > 0) k = { $: "keep", v, n: extra, k };
    }
    return k;
  };

  const step = (b: Body<"raw">, live: Set<Local>): Body<"owned"> => {
    switch (b.$) {
      case "let": {
        const xs = b.e.$ === "borrow" ? b.e.xs.slice(1) : rhs_atoms(b.e);
        const later = free(b.k);
        const next = new Set([...live].filter((v) => later.has(v) || !xs.some((a) => a.$ === "var" && a.v === v)));
        if (!p.words.has(b.v)) next.add(b.v);
        return keeps(xs, later, { $: "let", v: b.v, e: b.e, into: null, k: go(b.k, next) });
      }
      case "fork": {
        const xs = b.calls.flatMap((c) => c.xs);
        const later = free(b.k);
        const next = new Set([...live].filter((v) => later.has(v) || !xs.some((a) => a.$ === "var" && a.v === v)));
        counted(b.vs).forEach((v) => next.add(v));
        return keeps(xs, later, { ...b, k: go(b.k, next) });
      }
      case "lets": {
        const later = free(b.k);
        const next = new Set([...live].filter((v) => later.has(v) || !b.e.xs.some((a) => a.$ === "var" && a.v === v)));
        counted(b.vs).forEach((v) => next.add(v));
        return keeps(b.e.xs, later, { ...b, k: go(b.k, next) });
      }
      case "if": {
        const inner = new Set(live);
        counted(test_binds(b.t)).forEach((v) => inner.add(v));
        const again = free(b.yes).has(b.s);
        const consumes = b.t.$ === "ctor" || b.t.$ === "leaf" || b.t.$ === "halves";
        if (consumes && !again) inner.delete(b.s);
        return {
          $: "if", s: b.s, t: b.t,
          yes: go(b.yes, inner),
          no: b.no && go(b.no, new Set(live)),
          spare: null,
          kept: consumes && again && !p.words.has(b.s),
        };
      }
      case "ret":
        return keeps(rhs_atoms(b.e), new Set(), { ...b, into: null });
      case "again":
        return keeps(b.xs, new Set(), b);
      case "absurd":
        return b;
    }
  };

  return { ...p, defs: p.defs.map((d) => ({ ...d, body: go(d.body, new Set(counted(d.params))) })) };
}
