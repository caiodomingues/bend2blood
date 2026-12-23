import { type Body, type Local, type Program, type Rhs, test_binds } from "./ir.ts";

type Owned = Body<"owned">;
/** Emptied nodes that no new node has taken yet, by number of fields. */
type Spares = ReadonlyMap<number, readonly Local[]>;

/**
 * Builds new nodes in the memory of nodes of the same size that a match just
 * took apart. A program that rebuilds a tree then leaves it where it is.
 */
export function reuse(p: Program<"owned">): Program<"owned"> {
  let next = 0;
  const words = new Set(p.words);
  const seen = (v: Local) => { next = Math.max(next, v + 1); };
  words.forEach(seen);
  p.defs.forEach((d) => {
    d.params.forEach(seen);
    each_local(d.body, seen);
  });

  const take = (e: Rhs, spares: Spares): [Local | null, Spares] => {
    const n = built(e);
    const have = n === null ? undefined : spares.get(n);
    if (!have || have.length === 0) return [null, spares];
    return [have.at(-1)!, new Map(spares).set(n!, have.slice(0, -1))];
  };

  /** Every path of b uses or drops each spare exactly once. */
  const go = (b: Owned, spares: Spares): Owned => {
    for (const [n, vs] of spares) {
      if (vs.length <= most(b, n)) continue;
      const rest = new Map(spares).set(n, vs.slice(1));
      return { $: "drop", v: vs[0], n, k: go(b, rest) };
    }
    switch (b.$) {
      case "let": {
        const [into, rest] = take(b.e, spares);
        return { ...b, into, k: go(b.k, rest) };
      }
      case "ret": return { ...b, into: take(b.e, spares)[0] };
      case "again":
      case "absurd": return b;
      case "if": {
        const n = b.t.$ === "ctor" && !b.t.packed ? b.t.binds.length : 0;
        const have = spares.get(n) ?? [];
        const no = b.no && go(b.no, spares);
        if (n === 0 || b.how !== "take" || most(b.yes, n) <= have.length) return { ...b, yes: go(b.yes, spares), no };
        const spare = next++;
        words.add(spare);
        return { ...b, spare, yes: go(b.yes, new Map(spares).set(n, [...have, spare])), no };
      }
      default: return { ...b, k: go(b.k, spares) };
    }
  };

  const defs = p.defs.map((d) => ({ ...d, body: go(d.body, new Map()) }));
  return { ...p, defs, words };
}

/** The number of fields of the node that e builds. */
function built(e: Rhs): number | null {
  return ((e.$ === "node" && !e.packed) || e.$ === "clo") && e.xs.length > 0 ? e.xs.length : null;
}

const MOST = new WeakMap<Owned, Map<number, number>>();

/** The most nodes of n fields that one path of b builds. */
function most(b: Owned, n: number): number {
  let memo = MOST.get(b);
  if (!memo) MOST.set(b, memo = new Map());
  const hit = memo.get(n);
  if (hit !== undefined) return hit;
  const here = (b.$ === "let" || b.$ === "ret") && built(b.e) === n ? 1 : 0;
  const rest = "k" in b ? most(b.k, n) : b.$ === "if" ? Math.max(most(b.yes, n), b.no ? most(b.no, n) : 0) : 0;
  memo.set(n, here + rest);
  return here + rest;
}

function each_local(b: Owned, f: (v: Local) => void): void {
  if (b.$ === "let") f(b.v);
  if (b.$ === "lets" || b.$ === "fork") b.vs.forEach(f);
  if (b.$ === "if") {
    test_binds(b.t).forEach(f);
    each_local(b.yes, f);
    if (b.no) each_local(b.no, f);
  }
  if ("k" in b) each_local(b.k, f);
}
